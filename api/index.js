// server/app.ts
import express from "express";
import { z } from "zod";

// server/ai/models.ts
var ALLOWED_MODELS = [
  {
    id: "gemini-helium",
    name: "Aether Standard",
    tierLabel: "Recommended",
    summary: "Balanced speed and reasoning for everyday writing, coding, synthesis, and analytical problem solving.",
    bestFor: "General intelligence, software engineering, and structured analysis",
    contextLabel: "1M tokens",
    speedRating: "Fast",
    reasoningRating: "Strong",
    supportedThinkingLevels: ["minimal", "low", "medium", "high"],
    defaultThinkingLevel: "medium",
    recommendedPlan: "free"
  },
  {
    id: "gemini-3.5-flash-lite",
    name: "Aether Fast",
    tierLabel: "Low latency",
    summary: "Lightweight, responsive model tuned for quick summaries, drafting, edits, and high-frequency lookups.",
    bestFor: "Rapid edits, summarization, classification, and quick Q&A",
    contextLabel: "1M tokens",
    speedRating: "Instant",
    reasoningRating: "Focused",
    supportedThinkingLevels: ["minimal", "low"],
    defaultThinkingLevel: "minimal",
    recommendedPlan: "free"
  },
  {
    id: "gemini-4-hydrogen",
    name: "Aether Deep",
    tierLabel: "Complex tasks",
    summary: "Higher reasoning capacity designed for system architecture, multi-document research, and root-cause debugging.",
    bestFor: "Architecture reviews, deep research, math, and multi-step debugging",
    contextLabel: "1M tokens",
    speedRating: "Balanced",
    reasoningRating: "Deep",
    supportedThinkingLevels: ["low", "medium", "high"],
    defaultThinkingLevel: "high",
    recommendedPlan: "pro"
  }
];
var ALLOWED_MODEL_IDS = new Set(ALLOWED_MODELS.map((m) => m.id));
function getModelById(id) {
  const match = ALLOWED_MODELS.find((m) => m.id === id);
  return match ?? ALLOWED_MODELS[0];
}
function isAllowedModelId(id) {
  return ALLOWED_MODEL_IDS.has(id);
}
function resolveThinkingLevel(modelId, requested) {
  const model = getModelById(modelId);
  if (requested && model.supportedThinkingLevels.includes(requested)) {
    return requested;
  }
  return model.defaultThinkingLevel;
}

// server/ai/provider.ts
import { GoogleGenAI } from "@google/genai";
var AIProviderError = class extends Error {
  constructor(message, statusCode = 502, code = "PROVIDER_ERROR") {
    super(message);
    this.name = "AIProviderError";
    this.statusCode = statusCode;
    this.code = code;
  }
};
function estimateTokens(text) {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}
function createClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new AIProviderError(
      "No AI API key is configured on the server yet. Add GEMINI_API_KEY in Settings > Secrets to enable live responses.",
      503,
      "API_KEY_MISSING"
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}
function buildInputSteps(params) {
  const steps = [];
  for (const turn of params.history.slice(-16)) {
    const trimmed = turn.content.trim();
    if (!trimmed) continue;
    steps.push({
      type: turn.role === "user" ? "user_input" : "model_output",
      content: [{ type: "text", text: trimmed.slice(0, 12e3) }]
    });
  }
  let finalUserText = params.userMessage.trim();
  if (params.fileContexts && params.fileContexts.length > 0) {
    const contextBlock = params.fileContexts.map(
      (file) => `--- Attached File: ${file.name} ---
${file.excerpt.slice(0, 12e3)}
--- End File ---`
    ).join("\n\n");
    finalUserText = `${contextBlock}

User Request:
${finalUserText}`;
  }
  if (steps.length === 0) {
    return { input: finalUserText, serializedPrompt: finalUserText };
  }
  steps.push({
    type: "user_input",
    content: [{ type: "text", text: finalUserText }]
  });
  const serializedPrompt = steps.map((s) => s.content.map((c) => c.text).join("")).join("\n");
  return { input: steps, serializedPrompt };
}
function mapProviderError(error) {
  if (error instanceof AIProviderError) {
    return error;
  }
  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();
  if (lower.includes("api_key_invalid") || lower.includes("api key not valid") || lower.includes("401")) {
    return new AIProviderError(
      "The configured AI API key was rejected. Please verify GEMINI_API_KEY in Settings > Secrets.",
      400,
      "API_KEY_INVALID"
    );
  }
  if (lower.includes("permission_denied") || lower.includes("403")) {
    return new AIProviderError(
      "Access to this model was denied for the current key. Check your key permissions in Settings > Secrets.",
      403,
      "PERMISSION_DENIED"
    );
  }
  if (lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota")) {
    return new AIProviderError(
      "Rate limit or quota reached for this model. Wait a moment or switch to Aether Fast.",
      429,
      "QUOTA_EXCEEDED"
    );
  }
  if (lower.includes("not_found") || lower.includes("404")) {
    return new AIProviderError(
      "The selected model is currently unavailable. Please switch to Aether Standard.",
      404,
      "MODEL_NOT_FOUND"
    );
  }
  return new AIProviderError(
    "Unable to generate a response right now. Please try again in a moment.",
    502,
    "UPSTREAM_ERROR"
  );
}
var DEFAULT_SYSTEM_INSTRUCTION = "You are Aether AI, a calm, precise, and reliable intelligence workspace assistant. Give clear, direct, well-structured answers using clean Markdown when helpful. Avoid fluff, hype, or filler.";
async function streamAIResponse(params, callbacks) {
  const ai = createClient();
  const model = getModelById(params.modelId);
  const thinkingLevel = resolveThinkingLevel(model.id, params.thinkingLevel);
  const { input, serializedPrompt } = buildInputSteps(params);
  const systemInstruction = params.systemInstruction?.trim() ? `${DEFAULT_SYSTEM_INSTRUCTION}

Workspace Context:
${params.systemInstruction.trim().slice(0, 4e3)}` : DEFAULT_SYSTEM_INSTRUCTION;
  let fullText = "";
  try {
    const stream = await ai.interactions.create({
      model: model.id,
      input,
      system_instruction: systemInstruction,
      generation_config: {
        thinking_level: thinkingLevel
      },
      store: false,
      stream: true
    });
    for await (const event of stream) {
      if (params.signal?.aborted) {
        break;
      }
      if (event.event_type === "step.delta" && event.delta && event.delta.type === "text" && event.delta.text) {
        fullText += event.delta.text;
        callbacks.onDelta(event.delta.text);
      }
    }
  } catch (error) {
    if (params.signal?.aborted) {
      const promptTokens2 = estimateTokens(systemInstruction + "\n" + serializedPrompt);
      const completionTokens2 = estimateTokens(fullText);
      return {
        fullText,
        promptTokens: promptTokens2,
        completionTokens: completionTokens2,
        totalTokens: promptTokens2 + completionTokens2
      };
    }
    throw mapProviderError(error);
  }
  const promptTokens = estimateTokens(systemInstruction + "\n" + serializedPrompt);
  const completionTokens = estimateTokens(fullText);
  return {
    fullText,
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens
  };
}

// server/middleware/auth.ts
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
var GOOGLE_CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
var CLOCK_SKEW_SECONDS = 300;
var DEFAULT_CACHE_MS = 60 * 60 * 1e3;
function resolveFirebaseProjectId() {
  const envProjectId = process.env.FIREBASE_PROJECT_ID?.trim();
  if (envProjectId) return envProjectId;
  const configPath = path.resolve(process.cwd(), "firebase-applet-config.json");
  if (!fs.existsSync(configPath)) return "";
  try {
    const parsed = JSON.parse(fs.readFileSync(configPath, "utf-8"));
    return typeof parsed.projectId === "string" ? parsed.projectId.trim() : "";
  } catch {
    return "";
  }
}
var configuredProjectId = resolveFirebaseProjectId();
var isConfigured = Boolean(configuredProjectId) && configuredProjectId !== "remixed-project-id" && configuredProjectId !== "YOUR_FIREBASE_PROJECT_ID";
var cachedCerts = {};
var certsExpiresAt = 0;
function parseMaxAgeMs(cacheControl) {
  if (!cacheControl) return DEFAULT_CACHE_MS;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return DEFAULT_CACHE_MS;
  const seconds = Number(match[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) return DEFAULT_CACHE_MS;
  return Math.min(seconds * 1e3, 24 * 60 * 60 * 1e3);
}
async function getGooglePublicCerts(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && certsExpiresAt > now && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const response = await fetch(GOOGLE_CERTS_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch Google signing certificates (${response.status}).`);
  }
  const body = await response.json();
  const certs = {};
  for (const [kid, cert] of Object.entries(body)) {
    if (typeof cert === "string" && cert.includes("BEGIN CERTIFICATE")) {
      certs[kid] = cert;
    }
  }
  if (Object.keys(certs).length === 0) {
    throw new Error("No valid Google signing certificates returned.");
  }
  cachedCerts = certs;
  certsExpiresAt = now + parseMaxAgeMs(response.headers.get("cache-control"));
  return certs;
}
function decodeBase64UrlJson(segment) {
  const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  return JSON.parse(Buffer.from(padded, "base64").toString("utf-8"));
}
function decodeBase64UrlBuffer(segment) {
  const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  return Buffer.from(padded, "base64");
}
function verifyFirebaseIdTokenWithCerts(token, options) {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error("Malformed token.");
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson(headerB64);
  if (header.alg !== "RS256") {
    throw new Error("Unsupported token algorithm.");
  }
  if (typeof header.kid !== "string" || !header.kid) {
    throw new Error("Missing token key ID.");
  }
  const cert = options.certs[header.kid];
  if (!cert) {
    throw new Error("Unknown token signing key.");
  }
  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, "utf-8");
  const signature = decodeBase64UrlBuffer(signatureB64);
  const publicKey = crypto.createPublicKey(cert);
  const isValidSignature = crypto.verify("RSA-SHA256", signingInput, publicKey, signature);
  if (!isValidSignature) {
    throw new Error("Invalid token signature.");
  }
  const payload = decodeBase64UrlJson(payloadB64);
  const nowSec = options.nowSeconds ?? Math.floor(Date.now() / 1e3);
  const expectedIssuer = `https://securetoken.google.com/${options.projectId}`;
  if (payload.aud !== options.projectId) {
    throw new Error("Invalid token audience.");
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error("Invalid token issuer.");
  }
  if (typeof payload.sub !== "string" || payload.sub.length < 1 || payload.sub.length > 128) {
    throw new Error("Invalid token subject.");
  }
  if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp) || payload.exp <= nowSec) {
    throw new Error("Token expired.");
  }
  if (typeof payload.iat !== "number" || !Number.isFinite(payload.iat) || payload.iat > nowSec + CLOCK_SKEW_SECONDS) {
    throw new Error("Invalid token issued-at time.");
  }
  if (payload.auth_time !== void 0 && (typeof payload.auth_time !== "number" || !Number.isFinite(payload.auth_time) || payload.auth_time > nowSec + CLOCK_SKEW_SECONDS)) {
    throw new Error("Invalid token auth time.");
  }
  return {
    uid: payload.sub,
    sub: payload.sub,
    aud: payload.aud,
    iss: payload.iss,
    iat: payload.iat,
    exp: payload.exp,
    auth_time: typeof payload.auth_time === "number" ? payload.auth_time : void 0,
    email: typeof payload.email === "string" ? payload.email : void 0,
    email_verified: typeof payload.email_verified === "boolean" ? payload.email_verified : void 0
  };
}
async function verifyFirebaseIdToken(token, projectId) {
  let certs = await getGooglePublicCerts(false);
  try {
    return verifyFirebaseIdTokenWithCerts(token, { projectId, certs });
  } catch (err) {
    if (err instanceof Error && err.message === "Unknown token signing key.") {
      certs = await getGooglePublicCerts(true);
      return verifyFirebaseIdTokenWithCerts(token, { projectId, certs });
    }
    throw err;
  }
}
async function requireVerifiedAuth(req, res, next) {
  if (!isConfigured) {
    res.status(503).json({
      error: "Authentication service is not configured.",
      code: "AUTH_UNAVAILABLE"
    });
    return;
  }
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    res.status(401).json({
      error: "Please sign in with Google to use live AI responses.",
      code: "AUTH_REQUIRED"
    });
    return;
  }
  const token = header.slice("Bearer ".length).trim();
  if (!token) {
    res.status(401).json({
      error: "Please sign in with Google to use live AI responses.",
      code: "AUTH_REQUIRED"
    });
    return;
  }
  try {
    req.verifiedUser = await verifyFirebaseIdToken(token, configuredProjectId);
    next();
  } catch {
    res.status(401).json({
      error: "Your session has expired. Please sign in again.",
      code: "AUTH_INVALID"
    });
  }
}
async function requireVerifiedEmailAuth(req, res, next) {
  await requireVerifiedAuth(req, res, () => {
    if (!req.verifiedUser?.email_verified) {
      res.status(403).json({
        error: "A verified email account is required to perform this action.",
        code: "EMAIL_NOT_VERIFIED"
      });
      return;
    }
    next();
  });
}

// server/security/headers.ts
import crypto2 from "node:crypto";
function generateCspNonce() {
  return crypto2.randomBytes(16).toString("base64");
}
function buildCspHeader(nonce) {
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
    "upgrade-insecure-requests"
  ].join("; ");
}
function securityHeadersMiddleware(_req, res, next) {
  const nonce = generateCspNonce();
  res.locals.cspNonce = nonce;
  res.removeHeader("X-Powered-By");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  res.setHeader("X-XSS-Protection", "0");
  if (process.env.NODE_ENV === "production") {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    res.setHeader("Content-Security-Policy", buildCspHeader(nonce));
  }
  next();
}
function collectExpectedHosts(hostHeader, appUrl) {
  const expected = /* @__PURE__ */ new Set(["localhost:3000", "127.0.0.1:3000"]);
  const rawHost = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
  if (rawHost) {
    const primary = rawHost.split(",")[0].trim().toLowerCase();
    if (primary) expected.add(primary);
  }
  if (appUrl) {
    try {
      expected.add(new URL(appUrl).host.toLowerCase());
    } catch {
    }
  }
  return expected;
}
function isAllowedOrigin(origin, expectedHosts) {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    return expectedHosts.has(parsed.host.toLowerCase());
  } catch {
    return false;
  }
}
function evaluateCsrfRequest(input) {
  const method = input.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return { allowed: true };
  }
  if (input.origin) {
    if (isAllowedOrigin(input.origin, input.expectedHosts)) {
      return { allowed: true };
    }
    return { allowed: false, reason: "Cross-origin request rejected." };
  }
  if (input.referer) {
    if (isAllowedOrigin(input.referer, input.expectedHosts)) {
      return { allowed: true };
    }
    return { allowed: false, reason: "Invalid request referer." };
  }
  if (input.requestedWith === "AetherWeb") {
    return { allowed: true };
  }
  return { allowed: false, reason: "Missing origin verification header." };
}
function verifySameOrigin(req, res, next) {
  const fallbackAppUrl = process.env.APP_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : void 0);
  const expectedHosts = collectExpectedHosts(
    req.headers["x-forwarded-host"] ?? req.headers.host,
    fallbackAppUrl
  );
  const requestedWithHeader = req.headers["x-requested-with"];
  const requestedWith = Array.isArray(requestedWithHeader) ? requestedWithHeader[0] : requestedWithHeader;
  const refererHeader = req.headers.referer;
  const referer = Array.isArray(refererHeader) ? refererHeader[0] : refererHeader;
  const decision = evaluateCsrfRequest({
    method: req.method,
    origin: req.headers.origin,
    referer,
    requestedWith,
    expectedHosts
  });
  if (!decision.allowed) {
    res.status(403).json({ error: decision.reason ?? "Cross-origin request rejected." });
    return;
  }
  next();
}

// server/security/rateLimiter.ts
var BoundedMemoryRateLimitStore = class {
  constructor(maxKeys = 1e4) {
    this.hits = /* @__PURE__ */ new Map();
    this.maxKeys = maxKeys;
  }
  getTimestamps(key) {
    const val = this.hits.get(key);
    if (!val) return [];
    this.hits.delete(key);
    this.hits.set(key, val);
    return val;
  }
  setTimestamps(key, timestamps) {
    if (this.hits.has(key)) {
      this.hits.delete(key);
    } else if (this.hits.size >= this.maxKeys) {
      const oldestKey = this.hits.keys().next().value;
      if (oldestKey !== void 0) {
        this.hits.delete(oldestKey);
      }
    }
    this.hits.set(key, timestamps);
  }
  deleteKey(key) {
    this.hits.delete(key);
  }
  keys() {
    return this.hits.keys();
  }
  size() {
    return this.hits.size;
  }
};
var SlidingWindowRateLimiter = class {
  constructor(maxRequests, windowMs, options) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.store = options?.store ?? new BoundedMemoryRateLimitStore(options?.maxKeys ?? 1e4);
  }
  check(key, nowMs = Date.now()) {
    const cutoff = nowMs - this.windowMs;
    const existing = this.store.getTimestamps(key);
    const active = existing.filter((ts) => ts > cutoff);
    if (active.length >= this.maxRequests) {
      const oldest = active[0];
      this.store.setTimestamps(key, active);
      return {
        allowed: false,
        remaining: 0,
        resetMs: Math.max(0, oldest + this.windowMs - nowMs)
      };
    }
    active.push(nowMs);
    this.store.setTimestamps(key, active);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - active.length),
      resetMs: this.windowMs
    };
  }
  prune(nowMs = Date.now()) {
    const cutoff = nowMs - this.windowMs;
    const allKeys = Array.from(this.store.keys());
    let removed = 0;
    for (const key of allKeys) {
      const active = this.store.getTimestamps(key).filter((ts) => ts > cutoff);
      if (active.length === 0) {
        this.store.deleteKey(key);
        removed += 1;
      } else {
        this.store.setTimestamps(key, active);
      }
    }
    return removed;
  }
  size() {
    return this.store.size();
  }
};

// server/security/telemetry.ts
function redactSensitiveText(input, maxLength = 400) {
  return input.replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]").replace(/\bAIza[0-9A-Za-z\-_]{20,}\b/g, "[REDACTED_KEY]").replace(/\bsk-[A-Za-z0-9\-_]{16,}\b/g, "[REDACTED_KEY]").replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[REDACTED_EMAIL]").slice(0, maxLength);
}
function isSafeWebhookUrl(raw) {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "169.254.169.254" || host.endsWith(".local") || /^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
var BENIGN_TELEMETRY_PATTERNS = [
  /websocket closed without opened/i,
  /failed to connect to websocket/i,
  /\[vite\]\s*failed to connect/i,
  /resizeobserver loop/i
];
function isBenignTelemetryNoise(message) {
  return BENIGN_TELEMETRY_PATTERNS.some((pattern) => pattern.test(message));
}
async function forwardErrorEvent(event) {
  if (isBenignTelemetryNoise(event.message)) {
    return;
  }
  const safeEvent = {
    source: redactSensitiveText(event.source, 64),
    message: redactSensitiveText(event.message, 400),
    path: event.path ? redactSensitiveText(event.path, 160) : void 0,
    timestamp: event.timestamp
  };
  console.error(JSON.stringify({ level: "error", type: "app_error", ...safeEvent }));
  const webhookUrl = process.env.ERROR_WEBHOOK_URL?.trim();
  if (!webhookUrl || !isSafeWebhookUrl(webhookUrl)) {
    return;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3e3);
    await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(safeEvent),
      signal: controller.signal
    });
    clearTimeout(timer);
  } catch {
  }
}

// server/app.ts
var chatRequestSchema = z.object({
  modelId: z.string().refine(isAllowedModelId, "Unsupported model identifier."),
  thinkingLevel: z.enum(["minimal", "low", "medium", "high"]).optional(),
  systemInstruction: z.string().max(4e3).optional(),
  userMessage: z.string().trim().min(1, "Prompt cannot be empty.").max(16e3),
  history: z.array(
    z.object({
      role: z.enum(["user", "assistant"]),
      content: z.string().max(16e3)
    })
  ).max(24).default([]),
  fileContexts: z.array(
    z.object({
      name: z.string().min(1).max(160),
      excerpt: z.string().max(16e3)
    })
  ).max(5).optional()
});
var errorReportSchema = z.object({
  source: z.string().trim().min(1).max(64),
  message: z.string().trim().min(1).max(400),
  path: z.string().trim().max(160).optional()
});
var checkoutSchema = z.object({
  plan: z.enum(["pro", "enterprise"]),
  billingCycle: z.enum(["monthly", "annual"])
});
var BILLING_PLANS = [
  { id: "free", name: "Free", monthlyUsd: 0, annualUsd: 0 },
  { id: "pro", name: "Pro", monthlyUsd: 20, annualUsd: 16 },
  { id: "enterprise", name: "Scale", monthlyUsd: 99, annualUsd: 79 }
];
function getIpKey(req) {
  const forwarded = req.headers["x-forwarded-for"];
  const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(",")[0].trim();
  return `ip:${ip || req.socket.remoteAddress || "unknown"}`;
}
function writeSseEvent(res, event) {
  res.write(`data: ${JSON.stringify(event)}

`);
}
function createApiApp(options = {}) {
  const app2 = express();
  app2.set("trust proxy", 1);
  app2.use(securityHeadersMiddleware);
  app2.use(express.json({ limit: "512kb" }));
  app2.use("/api", verifySameOrigin);
  const apiLimiter = new SlidingWindowRateLimiter(120, 6e4, { maxKeys: 1e4 });
  const authFloodLimiter = new SlidingWindowRateLimiter(40, 6e4, { maxKeys: 1e4 });
  const aiLimiter = new SlidingWindowRateLimiter(24, 6e4, { maxKeys: 1e4 });
  const errorReportLimiter = new SlidingWindowRateLimiter(20, 6e4, { maxKeys: 5e3 });
  setInterval(() => {
    apiLimiter.prune();
    authFloodLimiter.prune();
    aiLimiter.prune();
    errorReportLimiter.prune();
  }, 12e4).unref();
  app2.use("/api", (req, res, next) => {
    const decision = apiLimiter.check(getIpKey(req));
    res.setHeader("X-RateLimit-Remaining", String(decision.remaining));
    if (!decision.allowed) {
      res.setHeader("Retry-After", String(Math.ceil(decision.resetMs / 1e3)));
      res.status(429).json({ error: "Too many requests. Please slow down and try again." });
      return;
    }
    next();
  });
  app2.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "aether-ai",
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  app2.get("/api/ai/models", (_req, res) => {
    res.json({ models: ALLOWED_MODELS });
  });
  app2.get("/api/billing/plans", (_req, res) => {
    res.json({
      plans: BILLING_PLANS,
      checkoutConfigured: Boolean(process.env.STRIPE_SECRET_KEY?.trim())
    });
  });
  app2.post(
    "/api/billing/checkout",
    requireVerifiedEmailAuth,
    (req, res) => {
      const parsed = checkoutSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid billing request." });
        return;
      }
      if (!process.env.STRIPE_SECRET_KEY?.trim()) {
        res.status(503).json({
          error: "Billing checkout is not configured yet. Add STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET on the server to enable upgrades.",
          code: "BILLING_NOT_CONFIGURED"
        });
        return;
      }
      res.status(501).json({
        error: "Connect your Stripe price IDs and webhook handler to activate live checkout sessions.",
        code: "BILLING_SETUP_INCOMPLETE"
      });
    }
  );
  app2.post("/api/errors", async (req, res) => {
    const decision = errorReportLimiter.check(getIpKey(req));
    if (!decision.allowed) {
      res.status(429).json({ error: "Error report limit exceeded." });
      return;
    }
    const parsed = errorReportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid error report payload." });
      return;
    }
    await forwardErrorEvent({
      source: parsed.data.source,
      message: parsed.data.message,
      path: parsed.data.path,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
    res.status(202).json({ received: true });
  });
  app2.get("/api/session/verify", requireVerifiedAuth, (req, res) => {
    const user = req.verifiedUser;
    res.json({
      verified: true,
      uid: user.uid,
      email: user.email ?? "",
      emailVerified: Boolean(user.email_verified)
    });
  });
  app2.post(
    "/api/ai/chat",
    (req, res, next) => {
      const flood = authFloodLimiter.check(getIpKey(req));
      if (!flood.allowed) {
        res.setHeader("Retry-After", String(Math.ceil(flood.resetMs / 1e3)));
        res.status(429).json({
          error: "Too many AI requests from this address. Please wait a moment.",
          code: "RATE_LIMITED"
        });
        return;
      }
      next();
    },
    requireVerifiedEmailAuth,
    async (req, res) => {
      const uid = req.verifiedUser.uid;
      const rateDecision = aiLimiter.check(`uid:${uid}`);
      res.setHeader("X-RateLimit-Remaining", String(rateDecision.remaining));
      if (!rateDecision.allowed) {
        res.setHeader("Retry-After", String(Math.ceil(rateDecision.resetMs / 1e3)));
        res.status(429).json({
          error: "AI request limit reached for this minute. Please wait before sending another prompt.",
          code: "RATE_LIMITED"
        });
        return;
      }
      const parsed = chatRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? "Invalid chat request payload.",
          code: "VALIDATION_ERROR"
        });
        return;
      }
      const payload = parsed.data;
      const abortController = new AbortController();
      req.on("close", () => {
        if (!res.writableEnded) {
          abortController.abort();
        }
      });
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      res.flushHeaders();
      writeSseEvent(res, { type: "start", modelId: payload.modelId });
      try {
        const result = await streamAIResponse(
          {
            modelId: payload.modelId,
            thinkingLevel: payload.thinkingLevel,
            systemInstruction: payload.systemInstruction,
            history: payload.history,
            userMessage: payload.userMessage,
            fileContexts: payload.fileContexts,
            signal: abortController.signal
          },
          {
            onDelta: (text) => {
              if (!res.writableEnded && !abortController.signal.aborted) {
                writeSseEvent(res, { type: "delta", text });
              }
            }
          }
        );
        if (!res.writableEnded) {
          writeSseEvent(res, {
            type: "done",
            modelId: payload.modelId,
            promptTokens: result.promptTokens,
            completionTokens: result.completionTokens,
            totalTokens: result.totalTokens
          });
          res.end();
        }
      } catch (error) {
        const mapped = error instanceof AIProviderError ? error : new AIProviderError("Unable to process this request right now.", 502, "INTERNAL_ERROR");
        await forwardErrorEvent({
          source: "ai_provider",
          message: `${mapped.code}: ${mapped.message}`,
          path: "/api/ai/chat",
          timestamp: (/* @__PURE__ */ new Date()).toISOString()
        });
        if (!res.writableEnded) {
          writeSseEvent(res, {
            type: "error",
            error: mapped.message,
            code: mapped.code
          });
          res.end();
        }
      }
    }
  );
  if (options.includeApiNotFound !== false) {
    app2.use("/api", (_req, res) => {
      res.status(404).json({ error: "API route not found." });
    });
  }
  return app2;
}

// server/vercel.ts
var app = createApiApp();
var vercel_default = app;
export {
  vercel_default as default
};
