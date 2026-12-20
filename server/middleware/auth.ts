import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response, NextFunction } from 'express';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const CLOCK_SKEW_SECONDS = 300;
const DEFAULT_CACHE_MS = 60 * 60 * 1000;

export interface VerifiedFirebaseToken {
  uid: string;
  email?: string;
  email_verified?: boolean;
  aud: string;
  iss: string;
  sub: string;
  iat: number;
  exp: number;
  auth_time?: number;
}

export interface AuthenticatedRequest extends Request {
  verifiedUser?: VerifiedFirebaseToken;
}

function resolveFirebaseProjectId(): string {
  const envProjectId = process.env.FIREBASE_PROJECT_ID?.trim();
  if (envProjectId) return envProjectId;

  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) return '';

  try {
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as { projectId?: unknown };
    return typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '';
  } catch {
    return '';
  }
}

const configuredProjectId = resolveFirebaseProjectId();
const isConfigured =
  Boolean(configuredProjectId) &&
  configuredProjectId !== 'remixed-project-id' &&
  configuredProjectId !== 'YOUR_FIREBASE_PROJECT_ID';

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

function parseMaxAgeMs(cacheControl: string | null): number {
  if (!cacheControl) return DEFAULT_CACHE_MS;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return DEFAULT_CACHE_MS;
  const seconds = Number(match[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) return DEFAULT_CACHE_MS;
  return Math.min(seconds * 1000, 24 * 60 * 60 * 1000);
}

async function getGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certsExpiresAt > now && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }

  const response = await fetch(GOOGLE_CERTS_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch Google signing certificates (${response.status}).`);
  }

  const body = (await response.json()) as Record<string, unknown>;
  const certs: Record<string, string> = {};
  for (const [kid, cert] of Object.entries(body)) {
    if (typeof cert === 'string' && cert.includes('BEGIN CERTIFICATE')) {
      certs[kid] = cert;
    }
  }
  if (Object.keys(certs).length === 0) {
    throw new Error('No valid Google signing certificates returned.');
  }

  cachedCerts = certs;
  certsExpiresAt = now + parseMaxAgeMs(response.headers.get('cache-control'));
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf-8')) as T;
}

function decodeBase64UrlBuffer(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

export interface VerifyTokenOptions {
  projectId: string;
  certs: Record<string, string>;
  nowSeconds?: number;
}

export function verifyFirebaseIdTokenWithCerts(
  token: string,
  options: VerifyTokenOptions,
): VerifiedFirebaseToken {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error('Malformed token.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: unknown; kid?: unknown }>(headerB64);

  if (header.alg !== 'RS256') {
    throw new Error('Unsupported token algorithm.');
  }
  if (typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Missing token key ID.');
  }

  const cert = options.certs[header.kid];
  if (!cert) {
    throw new Error('Unknown token signing key.');
  }

  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf-8');
  const signature = decodeBase64UrlBuffer(signatureB64);
  const publicKey = crypto.createPublicKey(cert);
  const isValidSignature = crypto.verify('RSA-SHA256', signingInput, publicKey, signature);
  if (!isValidSignature) {
    throw new Error('Invalid token signature.');
  }

  const payload = decodeBase64UrlJson<Record<string, unknown>>(payloadB64);
  const nowSec = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${options.projectId}`;

  if (payload.aud !== options.projectId) {
    throw new Error('Invalid token audience.');
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error('Invalid token issuer.');
  }
  if (typeof payload.sub !== 'string' || payload.sub.length < 1 || payload.sub.length > 128) {
    throw new Error('Invalid token subject.');
  }
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= nowSec) {
    throw new Error('Token expired.');
  }
  if (
    typeof payload.iat !== 'number' ||
    !Number.isFinite(payload.iat) ||
    payload.iat > nowSec + CLOCK_SKEW_SECONDS
  ) {
    throw new Error('Invalid token issued-at time.');
  }
  if (
    payload.auth_time !== undefined &&
    (typeof payload.auth_time !== 'number' ||
      !Number.isFinite(payload.auth_time) ||
      payload.auth_time > nowSec + CLOCK_SKEW_SECONDS)
  ) {
    throw new Error('Invalid token auth time.');
  }

  return {
    uid: payload.sub,
    sub: payload.sub,
    aud: payload.aud,
    iss: payload.iss,
    iat: payload.iat,
    exp: payload.exp,
    auth_time: typeof payload.auth_time === 'number' ? payload.auth_time : undefined,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    email_verified: typeof payload.email_verified === 'boolean' ? payload.email_verified : undefined,
  };
}

async function verifyFirebaseIdToken(token: string, projectId: string): Promise<VerifiedFirebaseToken> {
  let certs = await getGooglePublicCerts(false);
  try {
    return verifyFirebaseIdTokenWithCerts(token, { projectId, certs });
  } catch (err) {
    // Handle Google key rotation once if kid was not found in cached certificates.
    if (err instanceof Error && err.message === 'Unknown token signing key.') {
      certs = await getGooglePublicCerts(true);
      return verifyFirebaseIdTokenWithCerts(token, { projectId, certs });
    }
    throw err;
  }
}

export async function requireVerifiedAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (!isConfigured) {
    res.status(503).json({
      error: 'Authentication service is not configured.',
      code: 'AUTH_UNAVAILABLE',
    });
    return;
  }

  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Please sign in with Google to use live AI responses.',
      code: 'AUTH_REQUIRED',
    });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({
      error: 'Please sign in with Google to use live AI responses.',
      code: 'AUTH_REQUIRED',
    });
    return;
  }

  try {
    req.verifiedUser = await verifyFirebaseIdToken(token, configuredProjectId);
    next();
  } catch {
    res.status(401).json({
      error: 'Your session has expired. Please sign in again.',
      code: 'AUTH_INVALID',
    });
  }
}

export async function requireVerifiedEmailAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  await requireVerifiedAuth(req, res, () => {
    if (!req.verifiedUser?.email_verified) {
      res.status(403).json({
        error: 'A verified email account is required to perform this action.',
        code: 'EMAIL_NOT_VERIFIED',
      });
      return;
    }
    next();
  });
}
