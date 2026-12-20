// Synchronized verbatim with firebase-blueprint.json constraints
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const DATE_KEY_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

export const LIMITS = {
  ID_MAX: 128,
  DISPLAY_NAME_MAX: 80,
  EMAIL_MAX: 254,
  ROLE_MAX: 60,
  CUSTOM_PROMPT_MAX: 2000,
  CHAT_TITLE_MAX: 120,
  MESSAGE_CONTENT_MAX: 32000,
  PROJECT_NAME_MAX: 80,
  PROJECT_DESC_MAX: 400,
  PROJECT_INSTRUCTION_MAX: 4000,
  FILE_NAME_MAX: 160,
  MIME_TYPE_MAX: 120,
  FILE_SIZE_MAX: 52428800,
  FILE_EXCERPT_MAX: 32000,
  AUDIT_ACTION_MAX: 80,
  AUDIT_SUMMARY_MAX: 240,
} as const;

export function isValidId(id: string): boolean {
  return id.length >= 1 && id.length <= LIMITS.ID_MAX && ID_PATTERN.test(id);
}

export function sanitizeDocumentId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, LIMITS.ID_MAX);
  return cleaned || 'item';
}

export function generateSafeId(prefix = 'id'): string {
  const cleanPrefix = sanitizeDocumentId(prefix).slice(0, 16);
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return `${cleanPrefix}_${rand}`.slice(0, LIMITS.ID_MAX);
}

export function clampText(input: string, maxLength: number): string {
  if (input.length <= maxLength) return input;
  return input.slice(0, maxLength);
}

export function estimateTokenCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.max(1, Math.ceil(trimmed.length / 4));
}

export function deriveChatTitle(prompt: string): string {
  const cleaned = prompt
    .replace(/\s+/g, ' ')
    .replace(/^[#>*`\-_\s]+/, '')
    .trim();
  if (!cleaned) return 'New Conversation';
  if (cleaned.length <= 52) return cleaned;
  const sliced = cleaned.slice(0, 52);
  const lastSpace = sliced.lastIndexOf(' ');
  const trimmed = lastSpace > 24 ? sliced.slice(0, lastSpace) : sliced;
  return `${trimmed.trim()}…`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getUtcDateKey(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isSafeHref(raw: string | undefined): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (trimmed.startsWith('#') || trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

export function filterByQuery<T>(
  items: readonly T[],
  query: string,
  getText: (item: T) => string,
): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...items];
  return items.filter((item) => getText(item).toLowerCase().includes(q));
}

export function formatRelativeDate(iso: string, nowMs: number = Date.now()): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return 'Recently';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 86400 * 7) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function validateProjectInput(name: string, description: string, systemInstruction: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Project name is required.';
  if (trimmed.length > LIMITS.PROJECT_NAME_MAX) {
    return `Project name must be ${LIMITS.PROJECT_NAME_MAX} characters or fewer.`;
  }
  if (description.length > LIMITS.PROJECT_DESC_MAX) {
    return `Description must be ${LIMITS.PROJECT_DESC_MAX} characters or fewer.`;
  }
  if (systemInstruction.length > LIMITS.PROJECT_INSTRUCTION_MAX) {
    return `System instruction must be ${LIMITS.PROJECT_INSTRUCTION_MAX} characters or fewer.`;
  }
  return null;
}

export function formatCompactNumber(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(value);
}
