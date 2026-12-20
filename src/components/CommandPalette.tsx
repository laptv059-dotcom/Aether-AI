import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Cpu,
  FileText,
  FolderKanban,
  MessageSquare,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import type { Chat, ModelDescriptor, ModelId, WorkspaceView } from '../types/aether.ts';

interface CommandItem {
  id: string;
  label: string;
  section: string;
  hint?: string;
  icon: typeof Plus;
  action: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  chats: Chat[];
  models: readonly ModelDescriptor[];
  isDark: boolean;
  onNewChat: () => void;
  onSelectChat: (chatId: string) => void;
  onNavigate: (view: WorkspaceView) => void;
  onSelectModel: (modelId: ModelId) => void;
  onToggleTheme: () => void;
}

export function CommandPalette({
  open,
  onClose,
  chats,
  models,
  isDark,
  onNewChat,
  onSelectChat,
  onNavigate,
  onSelectModel,
  onToggleTheme,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const base: CommandItem[] = [
      {
        id: 'new-chat',
        label: 'New conversation',
        section: 'Actions',
        hint: 'Ctrl/⌘ N',
        icon: Plus,
        action: () => {
          onNewChat();
          onClose();
        },
      },
      {
        id: 'toggle-theme',
        label: isDark ? 'Switch to light theme' : 'Switch to dark theme',
        section: 'Actions',
        icon: isDark ? Sun : Moon,
        action: () => {
          onToggleTheme();
          onClose();
        },
      },
      {
        id: 'nav-chat',
        label: 'Go to Conversations',
        section: 'Navigation',
        icon: MessageSquare,
        action: () => {
          onNavigate('chat');
          onClose();
        },
      },
      {
        id: 'nav-projects',
        label: 'Go to Projects',
        section: 'Navigation',
        icon: FolderKanban,
        action: () => {
          onNavigate('projects');
          onClose();
        },
      },
      {
        id: 'nav-files',
        label: 'Go to Files',
        section: 'Navigation',
        icon: FileText,
        action: () => {
          onNavigate('files');
          onClose();
        },
      },
      {
        id: 'nav-models',
        label: 'Go to Models',
        section: 'Navigation',
        icon: Cpu,
        action: () => {
          onNavigate('models');
          onClose();
        },
      },
      {
        id: 'nav-settings',
        label: 'Go to Settings',
        section: 'Navigation',
        icon: Settings,
        action: () => {
          onNavigate('settings');
          onClose();
        },
      },
      ...models.map((m) => ({
        id: `model-${m.id}`,
        label: `Switch model to ${m.name}`,
        section: 'Models',
        hint: m.speedRating,
        icon: Cpu,
        action: () => {
          onSelectModel(m.id);
          onClose();
        },
      })),
      ...chats.slice(0, 10).map((c) => ({
        id: `chat-${c.id}`,
        label: c.title,
        section: 'Recent Conversations',
        icon: MessageSquare,
        action: () => {
          onSelectChat(c.id);
          onClose();
        },
      })),
    ];

    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.section.toLowerCase().includes(q),
    );
  }, [chats, isDark, models, onClose, onNavigate, onNewChat, onSelectChat, onSelectModel, onToggleTheme, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, items.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + Math.max(1, items.length)) % Math.max(1, items.length));
    } else if (e.key === 'Enter' && items[selectedIndex]) {
      e.preventDefault();
      items[selectedIndex].action();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-zinc-950/40 px-4 pt-[12vh] backdrop-blur-[2px]"
      onMouseDown={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-[#12151B]"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <Search className="h-4 w-4 text-zinc-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command or search conversations…"
            aria-label="Search commands"
            className="w-full bg-transparent text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100"
          />
          <button
            type="button"
            onClick={onClose}
            className="aether-kbd transition-colors hover:text-zinc-950 dark:hover:text-white"
          >
            Esc
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
              No matching commands found.
            </div>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={item.action}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                    isSelected
                      ? 'bg-zinc-100 text-zinc-950 dark:bg-zinc-800 dark:text-zinc-100'
                      : 'text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0 text-zinc-400" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="shrink-0 text-xs text-zinc-400">
                    {item.hint || item.section}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
