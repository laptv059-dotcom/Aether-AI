import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { ALLOWED_MODELS, isAllowedModelId } from './server/ai/models.ts';
import { AIProviderError, streamAIResponse } from './server/ai/provider.ts';
import {
  requireVerifiedAuth,
  requireVerifiedEmailAuth,
  type AuthenticatedRequest,
} from './server/middleware/auth.ts';
import { securityHeadersMiddleware, verifySameOrigin } from './server/security/headers.ts';
import { SlidingWindowRateLimiter } from './server/security/rateLimiter.ts';
import { forwardErrorEvent } from './server/security/telemetry.ts';
import type { ChatStreamEvent } from './src/types/aether.ts';

const PORT = Number(process.env.PORT ?? 3000);
const isProd = process.env.NODE_ENV === 'production';

const app = express();
app.set('trust proxy', 1);

app.use(securityHeadersMiddleware);
app.use(express.json({ limit: '512kb' }));
app.use('/api', verifySameOrigin);

const apiLimiter = new SlidingWindowRateLimiter(120, 60_000, { maxKeys: 10_000 });
const authFloodLimiter = new SlidingWindowRateLimiter(40, 60_000, { maxKeys: 10_000 });
const aiLimiter = new SlidingWindowRateLimiter(24, 60_000, { maxKeys: 10_000 });
const errorReportLimiter = new SlidingWindowRateLimiter(20, 60_000, { maxKeys: 5_000 });

setInterval(() => {
  apiLimiter.prune();
  authFloodLimiter.prune();
  aiLimiter.prune();
  errorReportLimiter.prune();
}, 120_000).unref();

function getIpKey(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0].trim();
  return `ip:${ip || req.socket.remoteAddress || 'unknown'}`;
}

app.use('/api', (req: Request, res: Response, next) => {
  const decision = apiLimiter.check(getIpKey(req));
  res.setHeader('X-RateLimit-Remaining', String(decision.remaining));
  if (!decision.allowed) {
    res.setHeader('Retry-After', String(Math.ceil(decision.resetMs / 1000)));
    res.status(429).json({ error: 'Too many requests. Please slow down and try again.' });
    return;
  }
  next();
});

const chatRequestSchema = z.object({
  modelId: z.string().refine(isAllowedModelId, 'Unsupported model identifier.'),
  thinkingLevel: z.enum(['minimal', 'low', 'medium', 'high']).optional(),
  systemInstruction: z.string().max(4000).optional(),
  userMessage: z.string().trim().min(1, 'Prompt cannot be empty.').max(16000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(16000),
      }),
    )
    .max(24)
    .default([]),
  fileContexts: z
    .array(
      z.object({
        name: z.string().min(1).max(160),
        excerpt: z.string().max(16000),
      }),
    )
    .max(5)
    .optional(),
});

const errorReportSchema = z.object({
  source: z.string().trim().min(1).max(64),
  message: z.string().trim().min(1).max(400),
  path: z.string().trim().max(160).optional(),
});

const checkoutSchema = z.object({
  plan: z.enum(['pro', 'enterprise']),
  billingCycle: z.enum(['monthly', 'annual']),
});

const BILLING_PLANS = [
  { id: 'free', name: 'Free', monthlyUsd: 0, annualUsd: 0 },
  { id: 'pro', name: 'Pro', monthlyUsd: 20, annualUsd: 16 },
  { id: 'enterprise', name: 'Scale', monthlyUsd: 99, annualUsd: 79 },
] as const;

function writeSseEvent(res: Response, event: ChatStreamEvent): void {
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: 'aether-ai',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/ai/models', (_req: Request, res: Response) => {
  res.json({ models: ALLOWED_MODELS });
});

app.get('/api/billing/plans', (_req: Request, res: Response) => {
  res.json({
    plans: BILLING_PLANS,
    checkoutConfigured: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
  });
});

app.post(
  '/api/billing/checkout',
  requireVerifiedEmailAuth,
  (req: AuthenticatedRequest, res: Response) => {
    const parsed = checkoutSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid billing request.' });
      return;
    }
    if (!process.env.STRIPE_SECRET_KEY?.trim()) {
      res.status(503).json({
        error:
          'Billing checkout is not configured yet. Add STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET on the server to enable upgrades.',
        code: 'BILLING_NOT_CONFIGURED',
      });
      return;
    }
    res.status(501).json({
      error: 'Connect your Stripe price IDs and webhook handler to activate live checkout sessions.',
      code: 'BILLING_SETUP_INCOMPLETE',
    });
  },
);

app.post('/api/errors', async (req: Request, res: Response) => {
  const decision = errorReportLimiter.check(getIpKey(req));
  if (!decision.allowed) {
    res.status(429).json({ error: 'Error report limit exceeded.' });
    return;
  }
  const parsed = errorReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid error report payload.' });
    return;
  }
  await forwardErrorEvent({
    source: parsed.data.source,
    message: parsed.data.message,
    path: parsed.data.path,
    timestamp: new Date().toISOString(),
  });
  res.status(202).json({ received: true });
});

app.get('/api/session/verify', requireVerifiedAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.verifiedUser!;
  res.json({
    verified: true,
    uid: user.uid,
    email: user.email ?? '',
    emailVerified: Boolean(user.email_verified),
  });
});

app.post(
  '/api/ai/chat',
  (req: Request, res: Response, next) => {
    const flood = authFloodLimiter.check(getIpKey(req));
    if (!flood.allowed) {
      res.setHeader('Retry-After', String(Math.ceil(flood.resetMs / 1000)));
      res.status(429).json({
        error: 'Too many AI requests from this address. Please wait a moment.',
        code: 'RATE_LIMITED',
      });
      return;
    }
    next();
  },
  requireVerifiedEmailAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.verifiedUser!.uid;
    const rateDecision = aiLimiter.check(`uid:${uid}`);
    res.setHeader('X-RateLimit-Remaining', String(rateDecision.remaining));
    if (!rateDecision.allowed) {
      res.setHeader('Retry-After', String(Math.ceil(rateDecision.resetMs / 1000)));
      res.status(429).json({
        error: 'AI request limit reached for this minute. Please wait before sending another prompt.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const parsed = chatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid chat request payload.',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    const payload = parsed.data;
    const abortController = new AbortController();

    req.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    writeSseEvent(res, { type: 'start', modelId: payload.modelId });

    try {
      const result = await streamAIResponse(
        {
          modelId: payload.modelId,
          thinkingLevel: payload.thinkingLevel,
          systemInstruction: payload.systemInstruction,
          history: payload.history,
          userMessage: payload.userMessage,
          fileContexts: payload.fileContexts,
          signal: abortController.signal,
        },
        {
          onDelta: (text) => {
            if (!res.writableEnded && !abortController.signal.aborted) {
              writeSseEvent(res, { type: 'delta', text });
            }
          },
        },
      );

      if (!res.writableEnded) {
        writeSseEvent(res, {
          type: 'done',
          modelId: payload.modelId,
          promptTokens: result.promptTokens,
          completionTokens: result.completionTokens,
          totalTokens: result.totalTokens,
        });
        res.end();
      }
    } catch (error) {
      const mapped =
        error instanceof AIProviderError
          ? error
          : new AIProviderError('Unable to process this request right now.', 502, 'INTERNAL_ERROR');
      await forwardErrorEvent({
        source: 'ai_provider',
        message: `${mapped.code}: ${mapped.message}`,
        path: '/api/ai/chat',
        timestamp: new Date().toISOString(),
      });
      if (!res.writableEnded) {
        writeSseEvent(res, {
          type: 'error',
          error: mapped.message,
          code: mapped.code,
        });
        res.end();
      }
    }
  },
);

app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found.' });
});

async function startServer() {
  const rootDir = process.cwd();
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(rootDir, 'dist');
    const indexFile = path.join(distDir, 'index.html');
    const indexHtml = fs.existsSync(indexFile) ? fs.readFileSync(indexFile, 'utf-8') : null;

    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req: Request, res: Response) => {
      if (!indexHtml) {
        res.status(404).send('Build output not found.');
        return;
      }
      const nonce = typeof res.locals.cspNonce === 'string' ? res.locals.cspNonce : '';
      const withNonce = nonce
        ? indexHtml.replace(/<script\b/gi, `<script nonce="${nonce}"`)
        : indexHtml;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(withNonce);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Aether AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Aether AI server:', err);
  process.exit(1);
});
