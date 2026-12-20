let installed = false;
let sentCount = 0;
const MAX_REPORTS_PER_SESSION = 10;

function redactClientMessage(raw: string): string {
  return raw
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/\bAIza[0-9A-Za-z\-_]{20,}\b/g, '[REDACTED_KEY]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]')
    .slice(0, 360);
}

const IGNORED_ERROR_PATTERNS = [
  /websocket closed without opened/i,
  /failed to connect to websocket/i,
  /\[vite\]\s*failed to connect/i,
  /resizeobserver loop/i,
];

export function shouldIgnoreClientError(message: string): boolean {
  return IGNORED_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

export function reportClientError(source: string, error: unknown): void {
  if (typeof window === 'undefined' || sentCount >= MAX_REPORTS_PER_SESSION) {
    return;
  }
  const rawMessage = error instanceof Error ? error.message : String(error ?? 'Unknown error');
  if (!rawMessage.trim() || shouldIgnoreClientError(rawMessage)) {
    return;
  }
  sentCount += 1;
  const payload = {
    source: source.slice(0, 60),
    message: redactClientMessage(rawMessage),
    path: window.location.pathname.slice(0, 140),
  };

  try {
    void fetch('/api/errors', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'AetherWeb',
      },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {
      // Never cascade error reporting failures
    });
  } catch {
    // Ignore synchronous transport failures
  }
}

export function installGlobalErrorReporting(): () => void {
  if (typeof window === 'undefined' || installed) {
    return () => {};
  }
  installed = true;

  const onError = (event: ErrorEvent) => {
    reportClientError('window.error', event.error ?? event.message);
  };

  const onRejection = (event: PromiseRejectionEvent) => {
    reportClientError('unhandledrejection', event.reason);
  };

  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);

  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
    installed = false;
  };
}
