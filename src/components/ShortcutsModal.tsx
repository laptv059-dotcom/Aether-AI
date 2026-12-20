import { X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: 'Ctrl / ⌘ K', label: 'Open command palette' },
  { keys: 'Ctrl / ⌘ N', label: 'Start a new conversation' },
  { keys: 'Ctrl / ⌘ B', label: 'Toggle navigation sidebar' },
  { keys: 'Ctrl / ⌘ /', label: 'Show keyboard shortcuts' },
  { keys: 'Enter', label: 'Send message' },
  { keys: 'Shift + Enter', label: 'Insert new line' },
  { keys: 'Esc', label: 'Close dialog or stop stream' },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 px-4 backdrop-blur-[2px]"
      onMouseDown={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-[#12151B]"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
          <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-100">
            Keyboard shortcuts
          </h2>
          <button
            type="button"
            aria-label="Close keyboard shortcuts"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 divide-y divide-zinc-100 dark:divide-zinc-800/80">
          {SHORTCUTS.map((item) => (
            <div key={item.keys} className="flex items-center justify-between py-2.5 text-sm">
              <span className="text-zinc-700 dark:text-zinc-300">{item.label}</span>
              <kbd className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-xs text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                {item.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
