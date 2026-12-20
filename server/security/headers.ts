import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

export function generateCspNonce(): string {
  return crypto.randomBytes(16).toString('base64');
}

export function buildCspHeader(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' https://apis.google.com https://www.gstatic.com`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://*.googleusercontent.com",
    "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com",
    "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
    "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.run.app",
    "form-action 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    'upgrade-insecure-requests',
  ].join('; ');
}

export function securityHeadersMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  const nonce = generateCspNonce();
  res.locals.cspNonce = nonce;

  res.removeHeader('X-Powered-By');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('X-XSS-Protection', '0');

  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    res.setHeader('Content-Security-Policy', buildCspHeader(nonce));
  }
  next();
}

export function collectExpectedHosts(hostHeader?: string | string[], appUrl?: string): Set<string> {
  const expected = new Set<string>(['localhost:3000', '127.0.0.1:3000']);
  const rawHost = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
  if (rawHost) {
    const primary = rawHost.split(',')[0].trim().toLowerCase();
    if (primary) expected.add(primary);
  }
  if (appUrl) {
    try {
      expected.add(new URL(appUrl).host.toLowerCase());
    } catch {
      // Ignore malformed APP_URL
    }
  }
  return expected;
}

export function isAllowedOrigin(origin: string, expectedHosts: Set<string>): boolean {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    return expectedHosts.has(parsed.host.toLowerCase());
  } catch {
    return false;
  }
}

export interface CsrfCheckInput {
  method: string;
  origin?: string;
  referer?: string;
  requestedWith?: string;
  expectedHosts: Set<string>;
}

export interface CsrfCheckResult {
  allowed: boolean;
  reason?: string;
}

export function evaluateCsrfRequest(input: CsrfCheckInput): CsrfCheckResult {
  const method = input.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return { allowed: true };
  }

  if (input.origin) {
    if (isAllowedOrigin(input.origin, input.expectedHosts)) {
      return { allowed: true };
    }
    return { allowed: false, reason: 'Cross-origin request rejected.' };
  }

  if (input.referer) {
    if (isAllowedOrigin(input.referer, input.expectedHosts)) {
      return { allowed: true };
    }
    return { allowed: false, reason: 'Invalid request referer.' };
  }

  // Missing Origin and Referer: require explicit custom header (browsers cannot send this in simple cross-site requests)
  if (input.requestedWith === 'AetherWeb') {
    return { allowed: true };
  }

  return { allowed: false, reason: 'Missing origin verification header.' };
}

export function verifySameOrigin(req: Request, res: Response, next: NextFunction): void {
  const fallbackAppUrl =
    process.env.APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined);
  const expectedHosts = collectExpectedHosts(
    req.headers['x-forwarded-host'] ?? req.headers.host,
    fallbackAppUrl,
  );

  const requestedWithHeader = req.headers['x-requested-with'];
  const requestedWith = Array.isArray(requestedWithHeader)
    ? requestedWithHeader[0]
    : requestedWithHeader;

  const refererHeader = req.headers.referer;
  const referer = Array.isArray(refererHeader) ? refererHeader[0] : refererHeader;

  const decision = evaluateCsrfRequest({
    method: req.method,
    origin: req.headers.origin,
    referer,
    requestedWith,
    expectedHosts,
  });

  if (!decision.allowed) {
    res.status(403).json({ error: decision.reason ?? 'Cross-origin request rejected.' });
    return;
  }

  next();
}
