import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  FileText,
  Paperclip,
  RotateCcw,
  Square,
  X,
} from 'lucide-react';
import { AetherLogoMark } from '../AetherLogo.tsx';
import { MarkdownContent } from '../MarkdownContent.tsx';
import type {
  Chat,
  ChatMessage,
  ModelDescriptor,
  Project,
  WorkspaceFile,
} from '../../types/aether.ts';
import { STARTER_PROMPTS } from '../../utils/seedData.ts';

interface ChatViewProps {
  chat: Chat | null;
  messages: ChatMessage[];
  activeProject: Project | null;
  activeModel: ModelDescriptor;
  files: WorkspaceFile[];
  attachedFileIds: string[];
  onToggleAttachFile: (fileId: string) => void;
  isStreaming: boolean;
  streamError: string | null;
  onDismissError: () => void;
  onSendMessage: (content: string) => void;
  onStopStreaming: () => void;
  onRegenerateLast: () => void;
  isSignedIn: boolean;
  onOpenAuth: () => void;
  initialDraft?: string;
  onConsumeInitialDraft?: () => void;
}

export function ChatView({
  chat,
  messages,
  activeProject,
  activeModel,
  files,
  attachedFileIds,
  onToggleAttachFile,
  isStreaming,
  streamError,
  onDismissError,
  onSendMessage,
  onStopStreaming,
  onRegenerateLast,
  isSignedIn,
  onOpenAuth,
  initialDraft,
  onConsumeInitialDraft,
}: ChatViewProps) {
  const [draft, setDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [filePickerOpen, setFilePickerOpen] = useState(false);

  useEffect(() => {
    if (initialDraft && initialDraft.trim()) {
      setDraft(initialDraft);
      onConsumeInitialDraft?.();
      window.setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          textareaRef.current.style.height = 'auto';
          textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
        }
      }, 20);
    }
  }, [initialDraft, onConsumeInitialDraft]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const prevChatIdRef = useRef<string | null>(chat?.id ?? null);
  const prevMsgCountRef = useRef<number>(messages.length);

  useEffect(() => {
    const chatChanged = prevChatIdRef.current !== (chat?.id ?? null);
    const messageAppended = messages.length > prevMsgCountRef.current;
    prevChatIdRef.current = chat?.id ?? null;
    prevMsgCountRef.current = messages.length;

    if (!chatChanged && (isStreaming || messageAppended)) {
      bottomRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
    }
  }, [chat?.id, messages.length, isStreaming]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isStreaming) return;
    if (!isSignedIn) {
      onOpenAuth();
      return;
    }
    setDraft('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    onSendMessage(trimmed);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleTextareaChange = (value: string) => {
    setDraft(value);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
    }
  };

  const attachedFiles = files.filter((f) => attachedFileIds.includes(f.id));
  const lastAssistantIdx = (() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'assistant') return i;
    }
    return -1;
  })();

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Scrollable conversation transcript */}
      <div className="flex-1 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-3xl flex-col justify-center px-6 py-12">
            <div className="flex items-center gap-2.5 text-zinc-950 dark:text-zinc-100">
              <AetherLogoMark className="h-6 w-6" />
              <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                How can I help today?
              </h1>
            </div>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              {activeProject
                ? `Scoped to "${activeProject.name}". Project instructions and linked context apply automatically.`
                : `Using ${activeModel.name}. Start with a question below, or attach a file from your workspace.`}
            </p>

            <div className="mt-10 grid grid-cols-1 divide-y divide-zinc-200/80 border-y border-zinc-200/80 sm:grid-cols-2 sm:divide-y-0 dark:divide-zinc-800/80 dark:border-zinc-800/80">
              {STARTER_PROMPTS.map((item, idx) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => {
                    if (!isSignedIn) {
                      setDraft(item.prompt);
                      onOpenAuth();
                      return;
                    }
                    onSendMessage(item.prompt);
                  }}
                  className={`group flex flex-col justify-between p-5 text-left transition-colors hover:bg-[#F7F7F8] dark:hover:bg-[#12161D] ${
                    idx % 2 === 0 ? 'sm:border-r sm:border-zinc-200/80 dark:sm:border-zinc-800/80' : ''
                  } ${idx < 2 ? 'sm:border-b sm:border-zinc-200/80 dark:sm:border-zinc-800/80' : ''}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                        {item.title}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-zinc-300 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-zinc-700 dark:text-zinc-600 dark:group-hover:text-zinc-300" />
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                      {item.prompt}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
            {messages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              const isLastAssistant = idx === lastAssistantIdx;

              if (isUser) {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl bg-zinc-100 px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap text-zinc-950 sm:max-w-[75%] dark:bg-zinc-800 dark:text-zinc-100">
                      {msg.content}
                    </div>
                  </div>
                );
              }

              return (
                <article key={msg.id} className="group flex items-start gap-3.5">
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-950 dark:border-zinc-800 dark:bg-[#12151B] dark:text-zinc-100">
                    <AetherLogoMark className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    {msg.content ? (
                      <MarkdownContent content={msg.content} />
                    ) : isStreaming && isLastAssistant ? (
                      <div className="flex items-center gap-2 py-1 text-sm text-zinc-500 dark:text-zinc-400">
                        <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-blue-600 dark:bg-blue-400" />
                        <span>Thinking…</span>
                      </div>
                    ) : null}

                    {/* Message metadata & actions */}
                    {msg.content && !(isStreaming && isLastAssistant) && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                        <button
                          type="button"
                          onClick={() => handleCopy(msg.id, msg.content)}
                          aria-label="Copy response"
                          className="inline-flex items-center gap-1 rounded px-1.5 py-1 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Copy
                            </>
                          )}
                        </button>

                        {isLastAssistant && (
                          <button
                            type="button"
                            onClick={onRegenerateLast}
                            disabled={isStreaming}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-1 transition-colors hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Regenerate
                          </button>
                        )}

                        <span className="tabular-nums text-zinc-400 dark:text-zinc-500">
                          {msg.tokenCount} tokens
                        </span>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}

            {streamError && (
              <div
                role="alert"
                className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200"
              >
                <div className="space-y-1">
                  <div className="font-medium">Could not complete response</div>
                  <p className="text-xs leading-relaxed opacity-90">{streamError}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {lastAssistantIdx >= 0 && (
                    <button
                      type="button"
                      onClick={onRegenerateLast}
                      className="rounded-md border border-red-300 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
                    >
                      Retry
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Dismiss error"
                    onClick={onDismissError}
                    className="rounded p-1 text-red-600 hover:bg-red-100 dark:text-red-300 dark:hover:bg-red-900/50"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="border-t border-zinc-200/80 bg-white px-4 py-3 sm:px-6 dark:border-zinc-800/80 dark:bg-[#0B0D10]">
        <div className="mx-auto max-w-3xl">
          {!isSignedIn && (
            <div className="mb-2 flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-[#12151B] dark:text-zinc-400">
              <span>Sign in with Google to send live AI prompts and sync your workspace.</span>
              <button
                type="button"
                onClick={onOpenAuth}
                className="shrink-0 font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                Sign in
              </button>
            </div>
          )}

          {/* Attached files strip */}
          {attachedFiles.length > 0 && (
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
              {attachedFiles.map((file) => (
                <span
                  key={file.id}
                  className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-zinc-700 dark:border-zinc-800 dark:bg-[#12151B] dark:text-zinc-300"
                >
                  <FileText className="h-3.5 w-3.5 text-zinc-400" />
                  <span className="max-w-[160px] truncate font-mono">{file.name}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${file.name} from prompt`}
                    onClick={() => onToggleAttachFile(file.id)}
                    className="text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* File attachment popover */}
          {filePickerOpen && (
            <div className="mb-2 rounded-xl border border-zinc-200 bg-white p-3 shadow-sm dark:border-zinc-800 dark:bg-[#12151B]">
              <div className="flex items-center justify-between pb-2">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Attach workspace file context
                </span>
                <button
                  type="button"
                  onClick={() => setFilePickerOpen(false)}
                  className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                  aria-label="Close file picker"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              {files.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  No files in your workspace yet. Add text or Markdown files in the Files tab.
                </p>
              ) : (
                <div className="max-h-36 space-y-1 overflow-y-auto">
                  {files.map((file) => {
                    const selected = attachedFileIds.includes(file.id);
                    return (
                      <button
                        key={file.id}
                        type="button"
                        onClick={() => onToggleAttachFile(file.id)}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                          selected
                            ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                            : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <span className="truncate font-mono">{file.name}</span>
                        <span>{selected ? 'Attached' : 'Attach'}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-zinc-200/90 bg-white p-2 shadow-[0_6px_24px_-12px_rgba(9,9,11,0.08)] transition-colors focus-within:border-zinc-400 dark:border-zinc-800 dark:bg-[#11151B] dark:shadow-none dark:focus-within:border-zinc-600"
          >
            <textarea
              ref={textareaRef}
              rows={1}
              value={draft}
              onChange={(e) => handleTextareaChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={
                chat
                  ? `Message ${activeModel.name}…`
                  : 'Ask anything, paste code, or draft a document…'
              }
              aria-label="Message prompt"
              className="max-h-[180px] w-full resize-none bg-transparent px-2 py-1.5 text-[15px] text-zinc-950 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100"
            />
            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setFilePickerOpen((v) => !v)}
                  aria-label="Attach file context"
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                >
                  <Paperclip className="h-3.5 w-3.5" />
                  <span>Attach file</span>
                </button>
              </div>

              {isStreaming ? (
                <button
                  type="button"
                  onClick={onStopStreaming}
                  aria-label="Stop generating"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Square className="h-3 w-3 fill-current" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  aria-label="Send message"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-950 text-white transition-colors hover:bg-zinc-800 disabled:bg-zinc-300 disabled:text-zinc-500 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-500"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              )}
            </div>
          </form>

          <div className="mt-2 flex items-center justify-center text-[11px] text-zinc-500 sm:justify-between dark:text-zinc-500">
            <span className="hidden sm:inline">Enter to send · Shift + Enter for new line</span>
            <span>Verify important technical and legal outputs.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
