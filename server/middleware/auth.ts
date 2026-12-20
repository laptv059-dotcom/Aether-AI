import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response, NextFunction } from 'express';
import { getApps, getApp, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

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

const projectId = resolveFirebaseProjectId();
const isConfigured =
  Boolean(projectId) &&
  projectId !== 'remixed-project-id' &&
  projectId !== 'YOUR_FIREBASE_PROJECT_ID';

const adminApp = isConfigured
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId })
  : null;

const adminAuth = adminApp ? getAuth(adminApp) : null;

export interface AuthenticatedRequest extends Request {
  verifiedUser?: DecodedIdToken;
}

export async function requireVerifiedAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (!adminAuth) {
    res.status(503).json({ error: 'Authentication service is not configured.', code: 'AUTH_UNAVAILABLE' });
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
    req.verifiedUser = await adminAuth.verifyIdToken(token);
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
