import { GoogleGenAI } from '@google/genai';
import type { ModelId, ThinkingLevel } from '../../src/types/aether.ts';
import { getModelById, resolveThinkingLevel } from './models.ts';

export interface HistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface GenerateStreamParams {
  modelId: ModelId;
  thinkingLevel?: ThinkingLevel;
  systemInstruction?: string;
  history: HistoryTurn[];
  userMessage: string;
  fileContexts?: Array<{ name: string; excerpt: string }>;
  signal?: AbortSignal;
}

export interface StreamCallbacks {
  onDelta: (text: string) => void;
}

export interface StreamResult {
  fullText: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export class AIProviderError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 502, code = 'PROVIDER_ERROR') {
    super(message);
    this.name = 'AIProviderError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

function createClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new AIProviderError(
      'No AI API key is configured on the server yet. Add GEMINI_API_KEY in Settings > Secrets to enable live responses.',
      503,
      'API_KEY_MISSING',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildInputSteps(params: GenerateStreamParams) {
  const steps: Array<{
    type: 'user_input' | 'model_output';
    content: Array<{ type: 'text'; text: string }>;
  }> = [];

  for (const turn of params.history.slice(-16)) {
    const trimmed = turn.content.trim();
    if (!trimmed) continue;
    steps.push({
      type: turn.role === 'user' ? 'user_input' : 'model_output',
      content: [{ type: 'text', text: trimmed.slice(0, 12000) }],
    });
  }

  let finalUserText = params.userMessage.trim();
  if (params.fileContexts && params.fileContexts.length > 0) {
    const contextBlock = params.fileContexts
      .map(
        (file) =>
          `--- Attached File: ${file.name} ---\n${file.excerpt.slice(0, 12000)}\n--- End File ---`,
      )
      .join('\n\n');
    finalUserText = `${contextBlock}\n\nUser Request:\n${finalUserText}`;
  }

  if (steps.length === 0) {
    return { input: finalUserText, serializedPrompt: finalUserText };
  }

  steps.push({
    type: 'user_input',
    content: [{ type: 'text', text: finalUserText }],
  });

  const serializedPrompt = steps
    .map((s) => s.content.map((c) => c.text).join(''))
    .join('\n');

  return { input: steps, serializedPrompt };
}

function mapProviderError(error: unknown): AIProviderError {
  if (error instanceof AIProviderError) {
    return error;
  }
  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('api key not valid') || lower.includes('401')) {
    return new AIProviderError(
      'The configured AI API key was rejected. Please verify GEMINI_API_KEY in Settings > Secrets.',
      400,
      'API_KEY_INVALID',
    );
  }
  if (lower.includes('permission_denied') || lower.includes('403')) {
    return new AIProviderError(
      'Access to this model was denied for the current key. Check your key permissions in Settings > Secrets.',
      403,
      'PERMISSION_DENIED',
    );
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return new AIProviderError(
      'Rate limit or quota reached for this model. Wait a moment or switch to Aether Fast.',
      429,
      'QUOTA_EXCEEDED',
    );
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return new AIProviderError(
      'The selected model is currently unavailable. Please switch to Aether Standard.',
      404,
      'MODEL_NOT_FOUND',
    );
  }
  return new AIProviderError(
    'Unable to generate a response right now. Please try again in a moment.',
    502,
    'UPSTREAM_ERROR',
  );
}

const DEFAULT_SYSTEM_INSTRUCTION =
  'You are Aether AI, a calm, precise, and reliable intelligence workspace assistant. Give clear, direct, well-structured answers using clean Markdown when helpful. Avoid fluff, hype, or filler.';

export async function streamAIResponse(
  params: GenerateStreamParams,
  callbacks: StreamCallbacks,
): Promise<StreamResult> {
  const ai = createClient();
  const model = getModelById(params.modelId);
  const thinkingLevel = resolveThinkingLevel(model.id, params.thinkingLevel);
  const { input, serializedPrompt } = buildInputSteps(params);

  const systemInstruction = params.systemInstruction?.trim()
    ? `${DEFAULT_SYSTEM_INSTRUCTION}\n\nWorkspace Context:\n${params.systemInstruction.trim().slice(0, 4000)}`
    : DEFAULT_SYSTEM_INSTRUCTION;

  let fullText = '';
  try {
    const stream = await ai.interactions.create({
      model: model.id,
      input,
      system_instruction: systemInstruction,
      generation_config: {
        thinking_level: thinkingLevel,
      },
      store: false,
      stream: true,
    });

    for await (const event of stream) {
      if (params.signal?.aborted) {
        break;
      }
      if (
        event.event_type === 'step.delta' &&
        event.delta &&
        event.delta.type === 'text' &&
        event.delta.text
      ) {
        fullText += event.delta.text;
        callbacks.onDelta(event.delta.text);
      }
    }
  } catch (error) {
    if (params.signal?.aborted) {
      const promptTokens = estimateTokens(systemInstruction + '\n' + serializedPrompt);
      const completionTokens = estimateTokens(fullText);
      return {
        fullText,
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
      };
    }
    throw mapProviderError(error);
  }

  const promptTokens = estimateTokens(systemInstruction + '\n' + serializedPrompt);
  const completionTokens = estimateTokens(fullText);

  return {
    fullText,
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
  };
}
