import type {
  AuditLogEntry,
  Chat,
  ChatMessage,
  DailyUsage,
  Project,
  Subscription,
  UserProfile,
  WorkspaceFile,
} from '../types/aether.ts';
import { getUtcDateKey } from './validation.ts';

const NOW = new Date('2026-12-19T18:30:00.000Z').toISOString();
const ONE_HOUR_AGO = new Date('2026-12-19T17:15:00.000Z').toISOString();
const YESTERDAY = new Date('2026-12-18T14:20:00.000Z').toISOString();
const THREE_DAYS_AGO = new Date('2026-12-16T09:40:00.000Z').toISOString();

export const DEMO_USER_ID = 'local-preview';

export const SEED_PROFILE: UserProfile = {
  userId: DEMO_USER_ID,
  displayName: 'Workspace Guest',
  email: 'local@preview.workspace',
  workspaceRole: 'Engineering Lead',
  defaultModelId: 'gemini-helium',
  thinkingLevel: 'medium',
  customSystemPrompt:
    'Prefer concise, structured responses with practical engineering examples and clear trade-offs.',
  themePreference: 'light',
  createdAt: THREE_DAYS_AGO,
  updatedAt: NOW,
};

export const SEED_SUBSCRIPTION: Subscription = {
  userId: DEMO_USER_ID,
  plan: 'free',
  billingCycle: 'monthly',
  status: 'active',
  updatedAt: NOW,
};

export const SEED_PROJECTS: Project[] = [
  {
    id: 'proj_product_spec',
    userId: DEMO_USER_ID,
    name: 'API Architecture Review',
    description: 'Service boundaries, rate limiting budgets, and migration planning for Q1 platform rollout.',
    systemInstruction:
      'Focus on reliability, security invariants, clear interface contracts, and concise architectural trade-offs.',
    accentColor: 'blue',
    createdAt: THREE_DAYS_AGO,
    updatedAt: NOW,
  },
  {
    id: 'proj_editorial_docs',
    userId: DEMO_USER_ID,
    name: 'Customer Documentation',
    description: 'Clear onboarding guides, release notes, and API reference copy written in plain language.',
    systemInstruction:
      'Write crisp, calm technical prose with short paragraphs, concrete examples, and zero marketing filler.',
    accentColor: 'slate',
    createdAt: YESTERDAY,
    updatedAt: ONE_HOUR_AGO,
  },
];

export const SEED_FILES: WorkspaceFile[] = [
  {
    id: 'file_architecture_notes',
    userId: DEMO_USER_ID,
    name: 'service-boundaries.md',
    mimeType: 'text/markdown',
    sizeBytes: 4280,
    projectId: 'proj_product_spec',
    createdAt: THREE_DAYS_AGO,
    excerpt: `# Core Service Boundaries\n\n## Gateway Layer\n- Enforces sliding-window rate limits per authenticated user and IP.\n- Validates request payloads strictly before invoking downstream handlers.\n- Applies security headers and origin checks on state-changing requests.\n\n## Model Abstraction Layer\n- Keeps provider keys strictly server-side.\n- Normalizes streaming SSE events and token accounting across models.\n- Maps upstream errors into predictable, user-safe status codes.\n\n## Data Layer\n- Stores conversations, messages, projects, file metadata, usage totals, and immutable audit logs.\n- Every record is scoped strictly to its owning user ID.`,
  },
  {
    id: 'file_release_checklist',
    userId: DEMO_USER_ID,
    name: 'launch-checklist.txt',
    mimeType: 'text/plain',
    sizeBytes: 1840,
    projectId: 'proj_editorial_docs',
    createdAt: YESTERDAY,
    excerpt: `Production Launch Checklist\n1. Verify authentication flows and session verification.\n2. Confirm API rate limits return HTTP 429 with Retry-After.\n3. Validate empty, loading, and error states across every workspace panel.\n4. Review mobile viewport layout at 390px width for horizontal overflow.\n5. Confirm security rules reject cross-user reads and shadow field writes.`,
  },
];

export const SEED_CHATS: Chat[] = [
  {
    id: 'chat_rate_limiting',
    userId: DEMO_USER_ID,
    title: 'Design a sliding-window rate limiter',
    projectId: 'proj_product_spec',
    modelId: 'gemini-helium',
    pinned: true,
    messageCount: 2,
    tokenCount: 342,
    createdAt: ONE_HOUR_AGO,
    updatedAt: NOW,
  },
  {
    id: 'chat_release_notes',
    userId: DEMO_USER_ID,
    title: 'Draft Q1 platform release notes',
    projectId: 'proj_editorial_docs',
    modelId: 'gemini-3.5-flash-lite',
    pinned: false,
    messageCount: 2,
    tokenCount: 218,
    createdAt: YESTERDAY,
    updatedAt: YESTERDAY,
  },
];

export const SEED_MESSAGES: Record<string, ChatMessage[]> = {
  chat_rate_limiting: [
    {
      id: 'msg_rl_1',
      userId: DEMO_USER_ID,
      chatId: 'chat_rate_limiting',
      role: 'user',
      content: 'Outline a clean sliding-window rate limiter in TypeScript for our API gateway and list key trade-offs.',
      modelId: 'gemini-helium',
      tokenCount: 24,
      createdAt: ONE_HOUR_AGO,
    },
    {
      id: 'msg_rl_2',
      userId: DEMO_USER_ID,
      chatId: 'chat_rate_limiting',
      role: 'assistant',
      content: `A sliding-window limiter avoids burst spikes at minute boundaries by pruning expired timestamps per caller key before admitting a new request.

\`\`\`ts
export class SlidingWindowLimiter {
  private hits = new Map<string, number[]>();

  constructor(private maxRequests: number, private windowMs: number) {}

  allow(key: string, now = Date.now()): boolean {
    const cutoff = now - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= this.maxRequests) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    return true;
  }
}
\`\`\`

### Key trade-offs
- **Single-node memory** gives sub-millisecond checks with zero external latency, but requires periodic key pruning.
- **Multi-region deployments** should move the window log into a shared store (e.g., Redis sorted sets) so limits remain consistent across instances.
- Always return \`HTTP 429\` with a \`Retry-After\` header so clients back off cleanly.`,
      modelId: 'gemini-helium',
      tokenCount: 318,
      createdAt: NOW,
    },
  ],
  chat_release_notes: [
    {
      id: 'msg_rn_1',
      userId: DEMO_USER_ID,
      chatId: 'chat_release_notes',
      role: 'user',
      content: 'Write brief, factual release notes for streaming responses, workspace projects, and audit logging.',
      modelId: 'gemini-3.5-flash-lite',
      tokenCount: 22,
      createdAt: YESTERDAY,
    },
    {
      id: 'msg_rn_2',
      userId: DEMO_USER_ID,
      chatId: 'chat_release_notes',
      role: 'assistant',
      content: `### What changed

- **Streaming conversations**: Responses now stream token by token with an immediate stop control and one-click code copying.
- **Knowledge projects**: Group conversations, reference files, and custom system instructions inside focused project workspaces.
- **Security audit log**: Account sign-ins, model switches, file additions, and workspace changes are recorded in an append-only timeline.`,
      modelId: 'gemini-3.5-flash-lite',
      tokenCount: 196,
      createdAt: YESTERDAY,
    },
  ],
};

export const SEED_USAGE: DailyUsage[] = [
  {
    dateKey: getUtcDateKey(new Date('2026-12-19T00:00:00.000Z')),
    requestsCount: 8,
    promptTokens: 1420,
    completionTokens: 2890,
    totalTokens: 4310,
    updatedAt: NOW,
  },
  {
    dateKey: getUtcDateKey(new Date('2026-12-18T00:00:00.000Z')),
    requestsCount: 5,
    promptTokens: 860,
    completionTokens: 1940,
    totalTokens: 2800,
    updatedAt: YESTERDAY,
  },
  {
    dateKey: getUtcDateKey(new Date('2026-12-17T00:00:00.000Z')),
    requestsCount: 3,
    promptTokens: 540,
    completionTokens: 1120,
    totalTokens: 1660,
    updatedAt: THREE_DAYS_AGO,
  },
];

export const SEED_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: 'log_seed_1',
    userId: DEMO_USER_ID,
    action: 'project.created',
    resourceType: 'project',
    resourceId: 'proj_product_spec',
    summary: 'Created project "API Architecture Review".',
    createdAt: THREE_DAYS_AGO,
  },
  {
    id: 'log_seed_2',
    userId: DEMO_USER_ID,
    action: 'file.attached',
    resourceType: 'file',
    resourceId: 'file_architecture_notes',
    summary: 'Added reference file "service-boundaries.md".',
    createdAt: YESTERDAY,
  },
  {
    id: 'log_seed_3',
    userId: DEMO_USER_ID,
    action: 'model.selected',
    resourceType: 'model',
    resourceId: 'gemini-helium',
    summary: 'Set default model to Aether Standard.',
    createdAt: ONE_HOUR_AGO,
  },
];

export const STARTER_PROMPTS = [
  {
    title: 'Design a system',
    prompt: 'Design an authentication and session lifecycle for a multi-tenant web application, outlining key trade-offs.',
  },
  {
    title: 'Review code',
    prompt: 'Show a concise TypeScript helper that validates webhook signatures using timing-safe comparison.',
  },
  {
    title: 'Summarize a brief',
    prompt: 'Structure a crisp one-page product requirements document for a team knowledge workspace.',
  },
  {
    title: 'Plan a migration',
    prompt: 'Create a low-risk checklist for migrating an Express REST API to strict input validation and rate limiting.',
  },
] as const;
