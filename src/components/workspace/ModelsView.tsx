import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import type { ModelDescriptor, ModelId, ThinkingLevel } from '../../types/aether.ts';

interface ModelsViewProps {
  models: readonly ModelDescriptor[];
  activeModelId: ModelId;
  thinkingLevel: ThinkingLevel;
  onSelectModel: (modelId: ModelId) => void;
  onChangeThinkingLevel: (level: ThinkingLevel) => void;
}

const THINKING_LABELS: Record<ThinkingLevel, string> = {
  minimal: 'Minimal',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

export function ModelsView({
  models,
  activeModelId,
  thinkingLevel,
  onSelectModel,
  onChangeThinkingLevel,
}: ModelsViewProps) {
  const activeModel = models.find((m) => m.id === activeModelId) ?? models[0];

  return (
    <div className="flex-1 overflow-y-auto px-6 py-8 lg:px-10">
      <div className="mx-auto max-w-4xl">
        <div className="border-b border-zinc-200/80 pb-6 dark:border-zinc-800/80">
          <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-zinc-950 dark:text-white">
            Models
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Select the default intelligence tier routed through the server-side abstraction layer.
          </p>
        </div>

        {/* Hairline model grid — understated tactile selection */}
        <div className="mt-7 grid grid-cols-1 divide-y divide-zinc-200/80 overflow-hidden rounded-xl border border-zinc-200/90 md:grid-cols-3 md:divide-x md:divide-y-0 dark:divide-zinc-800 dark:border-zinc-800">
          {models.map((model) => {
            const isSelected = model.id === activeModelId;
            return (
              <button
                key={model.id}
                type="button"
                onClick={() => onSelectModel(model.id)}
                className={`flex flex-col justify-between p-5 text-left transition-colors ${
                  isSelected
                    ? 'bg-[#F7F7F8] dark:bg-[#13171F]'
                    : 'bg-white hover:bg-zinc-50/80 dark:bg-[#0D1014] dark:hover:bg-[#11151B]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-[15px] font-semibold text-zinc-950 dark:text-zinc-100">
                      {model.name}
                    </span>
                    {isSelected && (
                      <Check className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                    )}
                  </div>
                  <div className="mt-1 text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                    {model.tierLabel} · {model.contextLabel}
                  </div>
                  <p className="mt-3 text-[13px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {model.summary}
                  </p>
                </div>

                <div className="mt-6 border-t border-zinc-200/70 pt-3 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  {model.speedRating} speed · {model.reasoningRating} reasoning
                </div>
              </button>
            );
          })}
        </div>

        {/* Reasoning depth selector */}
        <div className="mt-8 border-y border-zinc-200/80 py-6 dark:border-zinc-800/80">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-zinc-100">
                Reasoning depth
              </h2>
              <p className="mt-1 text-[13px] text-zinc-600 dark:text-zinc-400">
                Adjust thinking budget for {activeModel.name}. Lower reduces latency; higher deepens
                multi-step analysis.
              </p>
            </div>

            <div
              role="group"
              aria-label="Reasoning depth"
              className="inline-flex w-fit items-center gap-0.5 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-900"
            >
              {activeModel.supportedThinkingLevels.map((level) => {
                const active = thinkingLevel === level;
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => onChangeThinkingLevel(level)}
                    className={`relative whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'text-zinc-950 dark:text-zinc-100'
                        : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="reasoningDepthActive"
                        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute inset-0 rounded-md bg-white shadow-xs dark:bg-zinc-800"
                      />
                    )}
                    <span className="relative z-10">{THINKING_LABELS[level]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Capability table */}
        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              <tr>
                <th className="py-2.5 pr-4">Model</th>
                <th className="px-4 py-2.5">Best for</th>
                <th className="px-4 py-2.5">Speed</th>
                <th className="px-4 py-2.5">Reasoning</th>
                <th className="py-2.5 pl-4 text-right">Context</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
              {models.map((m) => (
                <tr key={m.id}>
                  <td className="py-3 pr-4 font-medium text-zinc-950 dark:text-zinc-100">
                    {m.name}
                  </td>
                  <td className="px-4 py-3 text-xs text-zinc-600 dark:text-zinc-400">
                    {m.bestFor}
                  </td>
                  <td className="px-4 py-3 text-xs text-zinc-600 dark:text-zinc-400">
                    {m.speedRating}
                  </td>
                  <td className="px-4 py-3 text-xs text-zinc-600 dark:text-zinc-400">
                    {m.reasoningRating}
                  </td>
                  <td className="py-3 pl-4 text-right font-mono text-xs text-zinc-600 tabular-nums dark:text-zinc-400">
                    {m.contextLabel}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
