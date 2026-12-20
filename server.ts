import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createApiApp } from './server/app.ts';

const PORT = Number(process.env.PORT ?? 3000);
const isProd = process.env.NODE_ENV === 'production';

const app = createApiApp();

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
