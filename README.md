# Aether AI

A calm, full-stack AI workspace built with React, TypeScript, Express, and Firebase Firestore. Includes a minimalist landing page with an interactive workspace preview, streaming AI conversations, knowledge projects, document excerpt analysis, usage tracking, and owner-isolated persistence.

## Features

- **Landing Page & Interactive Preview** — Swiss hairline layout, light/dark themes, interactive thread/model/tab preview with replayable streaming, and quick-launch prompt bar.
- **AI Workspace** — Real-time server-sent streaming responses, Markdown rendering with copyable code blocks, model switching (`Aether Fast`, `Aether Standard`, `Aether Deep`), reasoning depth controls, and command palette (`Cmd/Ctrl + K`).
- **Projects & Files** — Scoped project instructions, drag-and-drop file indexing (Markdown, source code, CSV, JSON, plain text, and text-based PDFs up to 32 KB excerpts).
- **Security Architecture** — Server-side AI calls (API keys never reach the browser), nonce-based CSP headers, same-origin CSRF checks, bounded LRU sliding-window rate limiting, Zod validation, PII-redacted error telemetry, and strict Firestore owner-only security rules.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Lucide Icons
- **Backend**: Node.js, Express, TypeScript (`tsx`), Zod, `@google/genai`
- **Database & Auth**: Firebase Authentication (Google Sign-In) & Cloud Firestore

## Getting Started

### 1. Install dependencies

```bash
bun install
# or
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

Required variables:

- `GEMINI_API_KEY` — server-side API key used by Express for Gemini calls.
- `APP_URL` — public origin URL for your deployment (used for origin checks and self-referential links).

Optional variables (for production scaling):

- `REDIS_URL` — shared Redis connection URL for multi-instance rate limiting.
- `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` — enables live billing checkout and webhooks.
- `ERROR_WEBHOOK_URL` — HTTPS endpoint for redacted error telemetry alerts.

### 3. Configure Firebase

Copy the example config and populate it with your own Firebase Web App credentials:

```bash
cp firebase-applet-config.example.json firebase-applet-config.json
```

Enable **Google Sign-In** in Firebase Authentication, create a Cloud Firestore database, and deploy the rules in `firestore.rules`.

### 4. Run locally

```bash
bun run dev
# or
npm run dev
```

The app and API server run together on `http://localhost:3000`.

## Scripts

- `dev` — start the Express + Vite development server
- `build` — build the production frontend bundle
- `start` — start the server (`tsx server.ts`)
- `lint` — run TypeScript type checks (`tsc --noEmit`)
- `clean` — remove build artifacts

Run the included unit tests with Node's built-in test runner:

```bash
node --experimental-strip-types --test src/utils/security.test.ts
```

## Deploying to Vercel

This repository includes `vercel.json` and `api/index.js` (built from `server/vercel.ts`), which run all `/api/*` routes as a Vercel serverless function while serving the React frontend from `dist/`.

Add these **Environment Variables** in Vercel before deploying:

- **Server-side:** `GEMINI_API_KEY`, `FIREBASE_PROJECT_ID` (and optionally `APP_URL` for your custom domain)
- **Public browser Firebase config:** `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_DATABASE_ID` (defaults to `(default)`), `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`

After deploying, add your `*.vercel.app` domain (and any custom domain) to **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In works on the live site.

## Security Notes

- Keep `.env` and `firebase-applet-config.json` private—both are listed in `.gitignore` so personal keys and project IDs are never committed to a public repo.
- Never prefix server secrets (`GEMINI_API_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `ERROR_WEBHOOK_URL`, `FIREBASE_PROJECT_ID`) with `VITE_`.
- See `security_spec.md` and `firestore.rules` for database isolation rules and invariants.

## License

MIT — see [LICENSE](./LICENSE).
