export type ModelId = 'gemini-helium' | 'gemini-3.5-flash-lite' | 'gemini-4-hydrogen';

export type ThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';

export type ThemePreference = 'light' | 'dark' | 'system';

export type AccentColor = 'blue' | 'slate' | 'emerald' | 'amber' | 'rose';

export type BillingCycle = 'monthly' | 'annual';

export type PlanId = 'free' | 'pro' | 'enterprise';

export type AppRoute = 'landing' | 'workspace';

export type WorkspaceView = 'chat' | 'projects' | 'files' | 'models' | 'settings';

export type SettingsTab = 'profile' | 'preferences' | 'billing' | 'security';

export type AuditResourceType =
  | 'auth'
  | 'chat'
  | 'project'
  | 'file'
  | 'model'
  | 'settings'
  | 'billing';

export interface ModelDescriptor {
  id: ModelId;
  name: string;
  tierLabel: string;
  summary: string;
  bestFor: string;
  contextLabel: string;
  speedRating: 'Instant' | 'Fast' | 'Balanced';
  reasoningRating: 'Focused' | 'Strong' | 'Deep';
  supportedThinkingLevels: ThinkingLevel[];
  defaultThinkingLevel: ThinkingLevel;
  recommendedPlan: PlanId;
}

export interface UserProfile {
  userId: string;
  displayName: string;
  email: string;
  workspaceRole: string;
  defaultModelId: ModelId;
  thinkingLevel: ThinkingLevel;
  customSystemPrompt: string;
  themePreference: ThemePreference;
  createdAt: string;
  updatedAt: string;
}

export interface Chat {
  id: string;
  userId: string;
  title: string;
  projectId: string;
  modelId: ModelId;
  pinned: boolean;
  messageCount: number;
  tokenCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  userId: string;
  chatId: string;
  role: 'user' | 'assistant';
  content: string;
  modelId: ModelId;
  tokenCount: number;
  createdAt: string;
  error?: boolean;
}

export interface Project {
  id: string;
  userId: string;
  name: string;
  description: string;
  systemInstruction: string;
  accentColor: AccentColor;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceFile {
  id: string;
  userId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  excerpt: string;
  projectId: string;
  createdAt: string;
}

export interface DailyUsage {
  dateKey: string;
  requestsCount: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  updatedAt: string;
}

export interface Subscription {
  userId: string;
  plan: PlanId;
  billingCycle: BillingCycle;
  status: 'active' | 'trialing' | 'canceled';
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  userId: string;
  action: string;
  resourceType: AuditResourceType;
  resourceId: string;
  summary: string;
  createdAt: string;
}

export interface ChatStreamEvent {
  type: 'start' | 'delta' | 'done' | 'error';
  text?: string;
  modelId?: ModelId;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  error?: string;
  code?: string;
}
