import type { ModelDescriptor, ModelId, ThinkingLevel } from '../../src/types/aether.ts';

export const ALLOWED_MODELS: readonly ModelDescriptor[] = [
  {
    id: 'gemini-helium',
    name: 'Aether Standard',
    tierLabel: 'Recommended',
    summary:
      'Balanced speed and reasoning for everyday writing, coding, synthesis, and analytical problem solving.',
    bestFor: 'General intelligence, software engineering, and structured analysis',
    contextLabel: '1M tokens',
    speedRating: 'Fast',
    reasoningRating: 'Strong',
    supportedThinkingLevels: ['minimal', 'low', 'medium', 'high'],
    defaultThinkingLevel: 'medium',
    recommendedPlan: 'free',
  },
  {
    id: 'gemini-3.5-flash-lite',
    name: 'Aether Fast',
    tierLabel: 'Low latency',
    summary:
      'Lightweight, responsive model tuned for quick summaries, drafting, edits, and high-frequency lookups.',
    bestFor: 'Rapid edits, summarization, classification, and quick Q&A',
    contextLabel: '1M tokens',
    speedRating: 'Instant',
    reasoningRating: 'Focused',
    supportedThinkingLevels: ['minimal', 'low'],
    defaultThinkingLevel: 'minimal',
    recommendedPlan: 'free',
  },
  {
    id: 'gemini-4-hydrogen',
    name: 'Aether Deep',
    tierLabel: 'Complex tasks',
    summary:
      'Higher reasoning capacity designed for system architecture, multi-document research, and root-cause debugging.',
    bestFor: 'Architecture reviews, deep research, math, and multi-step debugging',
    contextLabel: '1M tokens',
    speedRating: 'Balanced',
    reasoningRating: 'Deep',
    supportedThinkingLevels: ['low', 'medium', 'high'],
    defaultThinkingLevel: 'high',
    recommendedPlan: 'pro',
  },
] as const;

export const ALLOWED_MODEL_IDS = new Set<ModelId>(ALLOWED_MODELS.map((m) => m.id));

export const DEFAULT_MODEL_ID: ModelId = 'gemini-helium';

export function getModelById(id: string | undefined): ModelDescriptor {
  const match = ALLOWED_MODELS.find((m) => m.id === id);
  return match ?? ALLOWED_MODELS[0];
}

export function isAllowedModelId(id: string): id is ModelId {
  return ALLOWED_MODEL_IDS.has(id as ModelId);
}

export function resolveThinkingLevel(modelId: ModelId, requested?: string): ThinkingLevel {
  const model = getModelById(modelId);
  if (requested && model.supportedThinkingLevels.includes(requested as ThinkingLevel)) {
    return requested as ThinkingLevel;
  }
  return model.defaultThinkingLevel;
}
