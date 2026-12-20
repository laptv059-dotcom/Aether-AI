import { useState } from 'react';
import {
  Cpu,
  FileText,
  FolderKanban,
  LogOut,
  MessageSquare,
  Pencil,
  Pin,
  Plus,
  Search,
  Settings,
  Trash2,
  User,
  X,
  Check,
} from 'lucide-react';
import { AetherLogoMark } from '../AetherLogo.tsx';
import type { Chat, WorkspaceView } from '../../types/aether.ts';
import { filterByQuery } from '../../utils/validation.ts';

interface SidebarProps {
  open: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  chats: Chat[];
  activeChatId: string | null;
  onSelectChat: (chatId: string) => void;
  onNewChat: () => void;
  onRenameChat: (chatId: string, title: string) => void;
  onTogglePinChat: (chatId: string) => void;
  onDeleteChat: (chatId: string) => void;
  onOpenCommandPalette: () => void;
  onGoLanding: () => void;
  isSignedIn: boolean;
  userEmail: string;
  userDisplayName: string;
  onOpenAuth: () => void;
  onSignOut: () => void;
}

const NAV_ITEMS: Array<{ id: WorkspaceView; label: string; icon: typeof MessageSquare }> = [
  { id: 'chat', label: 'Conversations', icon: MessageSquare },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'files', label: 'Files', icon: FileText },
  { id: 'models', label: 'Models', icon: Cpu },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({
  open,
  mobileOpen,
  onCloseMobile,
  activeView,
  onSelectView,
  chats,
  activeChatId,
  onSelectChat,
  onNewChat,
  onRenameChat,
  onTogglePinChat,
  onDeleteChat,
  onOpenCommandPalette,
  onGoLanding,
  isSignedIn,
  userEmail,
  userDisplayName,
  onOpenAuth,
  onSignOut,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  const filteredChats = filterByQuery(chats, searchQuery, (c) => c.title);
  const pinnedChats = filteredChats.filter((c) => c.pinned);
  const recentChats = filteredChats.filter((c) => !c.pinned);

  const startRename = (chat: Chat) => {
    setEditingChatId(chat.id);
    setEditingTitle(chat.title);
  };

  const commitRename = (chatId: string) => {
    const trimmed = editingTitle.trim();
    if (trimmed) {
      onRenameChat(chatId, trimmed);
    }
    setEditingChatId(null);
  };

  const renderChatRow = (chat: Chat) => {
    const isActive = activeView === 'chat' && activeChatId === chat.id;
    const isEditing = editingChatId === chat.id;

    return (
      <div
        key={chat.id}
        className={`group flex items-center justify-between gap-1 rounded-lg px-2.5 py-1.5 text-sm transition-colors ${
          isActive
            ? 'bg-white text-zinc-950 shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-zinc-200/80 dark:bg-zinc-800/80 dark:text-zinc-100 dark:ring-zinc-700/60'
            : 'text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100'
        }`}
      >
        {isEditing ? (
          <form
            className="flex min-w-0 flex-1 items-center gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              commitRename(chat.id);
            }}
          >
            <input
              type="text"
              autoFocus
              value={editingTitle}
              maxLength={120}
              onChange={(e) => setEditingTitle(e.target.value)}
              onBlur={() => commitRename(chat.id)}
              aria-label="Rename conversation"
              className="w-full rounded bg-white px-1.5 py-0.5 text-xs text-zinc-950 focus:outline-none focus:ring-1 focus:ring-blue-600 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <button
              type="submit"
              aria-label="Save conversation name"
              className="p-0.5 text-blue-600 dark:text-blue-400"
            >
              <Check className="h-3.5 w-3.5" />
            </button>
          </form>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                onSelectChat(chat.id);
                onCloseMobile();
              }}
              className="min-w-0 flex-1 truncate text-left text-[13px] font-medium"
            >
              {chat.title}
            </button>
            <div className="flex shrink-0 items-center gap-0.5 md:hidden md:group-hover:flex md:group-focus-within:flex">
              <button
                type="button"
                aria-label={chat.pinned ? `Unpin ${chat.title}` : `Pin ${chat.title}`}
                onClick={() => onTogglePinChat(chat.id)}
                className="rounded p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-800 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
              >
                <Pin className={`h-3 w-3 ${chat.pinned ? 'text-blue-600 dark:text-blue-400' : ''}`} />
              </button>
              <button
                type="button"
                aria-label={`Rename ${chat.title}`}
                onClick={() => startRename(chat)}
                className="rounded p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-800 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
              >
                <Pencil className="h-3 w-3" />
              </button>
              <button
                type="button"
                aria-label={`Delete ${chat.title}`}
                onClick={() => onDeleteChat(chat.id)}
                className="rounded p-1 text-zinc-400 hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-950/60 dark:hover:text-red-400"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </>
        )}
      </div>
    );
  };

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-zinc-200/80 bg-[#F7F7F8] dark:border-zinc-800/80 dark:bg-[#0A0C0F]">
      {/* Brand header */}
      <div className="flex h-14 items-center justify-between px-4">
        <button
          type="button"
          onClick={onGoLanding}
          className="inline-flex items-center gap-2 font-display text-sm font-semibold tracking-tight text-zinc-950 dark:text-zinc-100"
        >
          <AetherLogoMark className="h-4.5 w-4.5 text-zinc-950 dark:text-zinc-100" />
          <span>Aether AI</span>
        </button>
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={onCloseMobile}
          className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-200 md:hidden dark:hover:bg-zinc-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Primary New Chat + Search */}
      <div className="space-y-2 px-3 pb-3">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
        >
          <Plus className="h-4 w-4" />
          <span>New Chat</span>
        </button>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="flex w-full items-center justify-between rounded-lg border border-zinc-200/90 bg-white px-2.5 py-1.5 text-xs text-zinc-500 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#11141A] dark:text-zinc-400 dark:hover:border-zinc-700"
        >
          <span className="inline-flex items-center gap-2">
            <Search className="h-3.5 w-3.5" />
            <span>Search commands…</span>
          </span>
          <span className="inline-flex items-center gap-0.5">
            <kbd className="aether-kbd">⌘</kbd>
            <kbd className="aether-kbd">K</kbd>
          </span>
        </button>
      </div>

      {/* Main section navigation */}
      <nav aria-label="Workspace navigation" className="space-y-0.5 px-2.5 pb-3">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectView(item.id);
                onCloseMobile();
              }}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
                active
                  ? 'bg-white text-zinc-950 shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-zinc-200/80 dark:bg-zinc-800/80 dark:text-zinc-100 dark:ring-zinc-700/60'
                  : 'text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Filter & Conversations list */}
      <div className="flex min-h-0 flex-1 flex-col border-t border-zinc-200/80 pt-3 dark:border-zinc-800/80">
        <div className="px-3 pb-2">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter chats…"
            aria-label="Filter conversations"
            className="w-full rounded-md bg-zinc-200/50 px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-zinc-300 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:bg-zinc-950 dark:focus:ring-zinc-700"
          />
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-2 pb-3">
          {pinnedChats.length > 0 && (
            <div>
              <div className="px-2 pb-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Pinned
              </div>
              <div className="space-y-0.5">{pinnedChats.map(renderChatRow)}</div>
            </div>
          )}

          <div>
            <div className="px-2 pb-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Recent
            </div>
            {recentChats.length === 0 && pinnedChats.length === 0 ? (
              <div className="px-2 py-4 text-xs text-zinc-500 dark:text-zinc-400">
                {searchQuery ? 'No matching conversations.' : 'No conversations yet.'}
              </div>
            ) : (
              <div className="space-y-0.5">{recentChats.map(renderChatRow)}</div>
            )}
          </div>
        </div>
      </div>

      {/* Account footer */}
      <div className="border-t border-zinc-200 p-3 dark:border-zinc-800">
        {isSignedIn ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-zinc-950 dark:text-zinc-100">
                {userDisplayName}
              </div>
              <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                {userEmail}
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign out"
              className="shrink-0 rounded-lg p-2 text-zinc-500 transition-colors hover:bg-zinc-200 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="flex w-full items-center gap-2.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-left text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#12151B] dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <User className="h-4 w-4 shrink-0 text-zinc-500" />
            <span className="truncate">Sign in to sync workspace</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={`hidden shrink-0 transition-[width] duration-200 md:block ${
          open ? 'w-[260px]' : 'w-0 overflow-hidden'
        }`}
      >
        <div className="h-full w-[260px]">{sidebarContent}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full w-[272px] max-w-[85vw]">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
