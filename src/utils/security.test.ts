import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  buildCspHeader,
  collectExpectedHosts,
  evaluateCsrfRequest,
  generateCspNonce,
  isAllowedOrigin,
} from '../../server/security/headers.ts';
import { SlidingWindowRateLimiter } from '../../server/security/rateLimiter.ts';
import {
  isBenignTelemetryNoise,
  isSafeWebhookUrl,
  redactSensitiveText,
} from '../../server/security/telemetry.ts';
import { verifyFirebaseIdTokenWithCerts } from '../../server/middleware/auth.ts';
import { extractPdfTextFromLatin1 } from './fileParser.ts';

describe('Content Security Policy headers', () => {
  it('generates distinct nonces and builds strict script-src without unsafe-inline', () => {
    const n1 = generateCspNonce();
    const n2 = generateCspNonce();
    assert.notEqual(n1, n2);
    assert.ok(n1.length >= 16);

    const csp = buildCspHeader(n1);
    const directives = csp.split(';').map((d) => d.trim());
    const scriptSrc = directives.find((d) => d.startsWith('script-src '));
    assert.ok(scriptSrc, 'CSP must define script-src');
    assert.ok(scriptSrc.includes(`'nonce-${n1}'`));
    assert.ok(!scriptSrc.includes("'unsafe-inline'"), 'script-src must not allow unsafe-inline');
    assert.ok(directives.some((d) => d.startsWith('frame-ancestors ')));
    assert.ok(directives.includes("object-src 'none'"));
    assert.ok(directives.includes("form-action 'self'"));
    assert.ok(directives.includes('upgrade-insecure-requests'));
  });
});

describe('CSRF and Origin validation', () => {
  const expectedHosts = collectExpectedHosts('app.aether.test', 'https://preview.aether.test');

  it('allows matching origins and rejects foreign or malformed origins', () => {
    assert.equal(isAllowedOrigin('https://app.aether.test', expectedHosts), true);
    assert.equal(isAllowedOrigin('https://preview.aether.test', expectedHosts), true);
    assert.equal(isAllowedOrigin('http://localhost:3000', expectedHosts), true);
    assert.equal(isAllowedOrigin('https://evil.example', expectedHosts), false);
    assert.equal(isAllowedOrigin('javascript:alert(1)', expectedHosts), false);
    assert.equal(isAllowedOrigin('not-a-url', expectedHosts), false);
  });

  it('allows safe methods unconditionally', () => {
    assert.equal(evaluateCsrfRequest({ method: 'GET', expectedHosts }).allowed, true);
    assert.equal(evaluateCsrfRequest({ method: 'HEAD', expectedHosts }).allowed, true);
    assert.equal(evaluateCsrfRequest({ method: 'OPTIONS', expectedHosts }).allowed, true);
  });

  it('rejects cross-origin POST and missing-header POST without X-Requested-With', () => {
    assert.equal(
      evaluateCsrfRequest({
        method: 'POST',
        origin: 'https://evil.example',
        expectedHosts,
      }).allowed,
      false,
    );
    assert.equal(
      evaluateCsrfRequest({
        method: 'POST',
        referer: 'https://evil.example/form',
        expectedHosts,
      }).allowed,
      false,
    );
    assert.equal(
      evaluateCsrfRequest({
        method: 'POST',
        expectedHosts,
      }).allowed,
      false,
    );
  });

  it('allows same-origin POST and POST carrying X-Requested-With: AetherWeb', () => {
    assert.equal(
      evaluateCsrfRequest({
        method: 'POST',
        origin: 'https://app.aether.test',
        expectedHosts,
      }).allowed,
      true,
    );
    assert.equal(
      evaluateCsrfRequest({
        method: 'POST',
        requestedWith: 'AetherWeb',
        expectedHosts,
      }).allowed,
      true,
    );
  });
});

describe('SlidingWindowRateLimiter LRU bounds', () => {
  it('enforces maxKeys by evicting the least recently used entry', () => {
    const limiter = new SlidingWindowRateLimiter(5, 60_000, { maxKeys: 3 });
    limiter.check('ip:a', 1000);
    limiter.check('ip:b', 1001);
    limiter.check('ip:c', 1002);
    assert.equal(limiter.size(), 3);

    // Touch ip:a so ip:b becomes least recently used
    limiter.check('ip:a', 1003);
    limiter.check('ip:d', 1004);
    assert.equal(limiter.size(), 3);

    // ip:a should still have 2 hits recorded (3 remaining out of 5)
    const decisionA = limiter.check('ip:a', 1005);
    assert.equal(decisionA.allowed, true);
    assert.equal(decisionA.remaining, 2);

    // ip:b was evicted, so its next hit starts fresh (4 remaining out of 5)
    const decisionB = limiter.check('ip:b', 1006);
    assert.equal(decisionB.allowed, true);
    assert.equal(decisionB.remaining, 4);
  });
});

describe('Telemetry PII redaction and webhook SSRF guards', () => {
  it('redacts Bearer tokens, API keys, and email addresses', () => {
    const fakeJwt = ['eyJhbGciOiJIUzI1NiJ9', 'abc', 'def'].join('.');
    const fakeGoogleKey = ['AIza', 'SyABCDEFGHIJKLMNOPQRSTUVWXYZ1234'].join('');
    const fakeSkKey = ['sk', '1234567890abcdefghij'].join('-');
    const raw = `Auth failed Bearer ${fakeJwt} key=${fakeGoogleKey} ${fakeSkKey} user=alice@example.com`;
    const safe = redactSensitiveText(raw);
    assert.ok(!safe.includes(fakeJwt));
    assert.ok(!safe.includes(fakeGoogleKey));
    assert.ok(!safe.includes(fakeSkKey));
    assert.ok(!safe.includes('alice@example.com'));
    assert.ok(safe.includes('Bearer [REDACTED]'));
    assert.ok(safe.includes('[REDACTED_KEY]'));
    assert.ok(safe.includes('[REDACTED_EMAIL]'));
  });

  it('blocks non-HTTPS and internal/metadata webhook URLs', () => {
    assert.equal(isSafeWebhookUrl('https://hooks.example.com/errors'), true);
    assert.equal(isSafeWebhookUrl('http://hooks.example.com/errors'), false);
    assert.equal(isSafeWebhookUrl('https://localhost/hook'), false);
    assert.equal(isSafeWebhookUrl('https://127.0.0.1/hook'), false);
    assert.equal(isSafeWebhookUrl('https://169.254.169.254/latest/meta-data'), false);
    assert.equal(isSafeWebhookUrl('https://10.0.0.5/hook'), false);
    assert.equal(isSafeWebhookUrl('https://192.168.1.10/hook'), false);
    assert.equal(isSafeWebhookUrl('https://172.16.0.1/hook'), false);
    assert.equal(isSafeWebhookUrl('https://printer.local/hook'), false);
  });

  it('ignores benign Vite HMR WebSocket noise without suppressing real errors', () => {
    assert.equal(isBenignTelemetryNoise('WebSocket closed without opened.'), true);
    assert.equal(isBenignTelemetryNoise('failed to connect to websocket'), true);
    assert.equal(isBenignTelemetryNoise('[vite] failed to connect to websocket'), true);
    assert.equal(isBenignTelemetryNoise('ResizeObserver loop limit exceeded'), true);
    assert.equal(isBenignTelemetryNoise('TypeError: Cannot read properties of undefined'), false);
  });
});

describe('PDF text stream extractor', () => {
  it('extracts readable strings from BT...ET blocks, strips control chars, and enforces maxLength', () => {
    const samplePdf =
      '%PDF-1.4\n1 0 obj <<>> stream\nBT /F1 12 Tf (Hello\\(Aether\\)) Tj (World\x00\x07!) Tj ET\nendstream';
    const extracted = extractPdfTextFromLatin1(samplePdf, 200);
    assert.ok(extracted.includes('Hello(Aether)'));
    assert.ok(extracted.includes('World'));
    assert.ok(!extracted.includes('\x00'));
    assert.ok(!extracted.includes('\x07'));

    const capped = extractPdfTextFromLatin1(samplePdf, 10);
    assert.ok(capped.length <= 10);
  });
});

describe('Firestore security rules static invariants', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf-8');

  it('enforces default deny, verified ownership, schema keys, server timestamps, plan lock, and immutable audit logs', () => {
    assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
    assert.ok(rules.includes('request.auth.token.email_verified == true'));
    assert.ok(rules.includes('isValidId('));
    assert.ok(rules.includes('isVerifiedOwner('));
    assert.ok(rules.includes('incoming().keys().hasAll('));
    assert.ok(rules.includes('incoming().keys().hasOnly('));
    assert.ok(rules.includes('request.time'));
    assert.ok(rules.includes("data.plan == 'free'"));
    assert.match(
      rules,
      /match \/auditLogs\/\{logId\}[\s\S]*?allow update: if false;[\s\S]*?allow delete: if false;/,
    );
    assert.ok(!/allow\s+list:\s*if\s+isSignedIn\(\);/.test(rules));
  });
});

describe('Firebase ID token cryptographic verification', () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const projectId = 'aether-test-project';
  const nowSec = 1_750_000_000;
  const kid = 'test-key-1';

  const toB64Url = (input: string | Buffer) =>
    Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

  const signToken = (
    header: Record<string, unknown>,
    payload: Record<string, unknown>,
    key = privateKey,
  ) => {
    const h = toB64Url(JSON.stringify(header));
    const p = toB64Url(JSON.stringify(payload));
    const sig = crypto.sign('RSA-SHA256', Buffer.from(`${h}.${p}`, 'utf-8'), key);
    return `${h}.${p}.${toB64Url(sig)}`;
  };

  const basePayload = {
    aud: projectId,
    iss: `https://securetoken.google.com/${projectId}`,
    sub: 'user-123',
    email: 'dev@example.com',
    email_verified: true,
    iat: nowSec - 60,
    exp: nowSec + 3600,
    auth_time: nowSec - 60,
  };

  it('accepts a valid RS256 Firebase ID token and extracts verified claims', () => {
    const token = signToken({ alg: 'RS256', kid }, basePayload);
    const verified = verifyFirebaseIdTokenWithCerts(token, {
      projectId,
      certs: { [kid]: publicPem },
      nowSeconds: nowSec,
    });
    assert.equal(verified.uid, 'user-123');
    assert.equal(verified.email, 'dev@example.com');
    assert.equal(verified.email_verified, true);
  });

  it('rejects wrong algorithm, expired token, wrong audience, wrong issuer, and tampered signature', () => {
    const certs = { [kid]: publicPem };
    assert.throws(() =>
      verifyFirebaseIdTokenWithCerts(signToken({ alg: 'HS256', kid }, basePayload), {
        projectId,
        certs,
        nowSeconds: nowSec,
      }),
    );
    assert.throws(() =>
      verifyFirebaseIdTokenWithCerts(
        signToken({ alg: 'RS256', kid }, { ...basePayload, exp: nowSec - 1 }),
        { projectId, certs, nowSeconds: nowSec },
      ),
    );
    assert.throws(() =>
      verifyFirebaseIdTokenWithCerts(
        signToken({ alg: 'RS256', kid }, { ...basePayload, aud: 'other-project' }),
        { projectId, certs, nowSeconds: nowSec },
      ),
    );
    assert.throws(() =>
      verifyFirebaseIdTokenWithCerts(
        signToken({ alg: 'RS256', kid }, { ...basePayload, iss: 'https://evil.example' }),
        { projectId, certs, nowSeconds: nowSec },
      ),
    );
    const otherKey = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
    assert.throws(() =>
      verifyFirebaseIdTokenWithCerts(signToken({ alg: 'RS256', kid }, basePayload, otherKey), {
        projectId,
        certs,
        nowSeconds: nowSec,
      }),
    );
  });
});

