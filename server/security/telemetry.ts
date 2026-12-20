export function redactSensitiveText(input: string, maxLength = 400): string {
  return input
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/\bAIza[0-9A-Za-z\-_]{20,}\b/g, '[REDACTED_KEY]')
    .replace(/\bsk-[A-Za-z0-9\-_]{16,}\b/g, '[REDACTED_KEY]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]')
    .slice(0, maxLength);
}

export function isSafeWebhookUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.endsWith('.local') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

const BENIGN_TELEMETRY_PATTERNS = [
  /websocket closed without opened/i,
  /failed to connect to websocket/i,
  /\[vite\]\s*failed to connect/i,
  /resizeobserver loop/i,
];

export function isBenignTelemetryNoise(message: string): boolean {
  return BENIGN_TELEMETRY_PATTERNS.some((pattern) => pattern.test(message));
}

export interface SanitizedErrorEvent {
  source: string;
  message: string;
  path?: string;
  timestamp: string;
}

export async function forwardErrorEvent(event: SanitizedErrorEvent): Promise<void> {
  if (isBenignTelemetryNoise(event.message)) {
    return;
  }

  const safeEvent: SanitizedErrorEvent = {
    source: redactSensitiveText(event.source, 64),
    message: redactSensitiveText(event.message, 400),
    path: event.path ? redactSensitiveText(event.path, 160) : undefined,
    timestamp: event.timestamp,
  };

  console.error(JSON.stringify({ level: 'error', type: 'app_error', ...safeEvent }));

  const webhookUrl = process.env.ERROR_WEBHOOK_URL?.trim();
  if (!webhookUrl || !isSafeWebhookUrl(webhookUrl)) {
    return;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(safeEvent),
      signal: controller.signal,
    });
    clearTimeout(timer);
  } catch {
    // Do not throw from error forwarding
  }
}
