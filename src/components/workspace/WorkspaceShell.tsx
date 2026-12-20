import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Keyboard,
  Menu,
  Moon,
  PanelLeft,
  Sun,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  ALLOWED_MODELS,
  DEFAULT_MODEL_ID,
  getModelById,
  resolveThinkingLevel,
} from '../../../server/ai/models.ts';
import { getOptionalIdToken } from '../../lib/firebase.ts';
import {
  appendAuditLogRecord,
  createChatRecord,
  createFileRecord,
  createProjectRecord,
  deleteChatRecord,
  deleteFileRecord,
  deleteProjectRecord,
  fetchMessagesForChat,
  hydrateWorkspace,
  incrementDailyUsageRecord,
  saveMessageRecord,
  updateBillingCycleRecord,
  updateChatFields,
  updateProjectRecord,
  updateUserProfileRecord,
} from '../../lib/firestoreStore.ts';
import type {
  AccentColor,
  AuditLogEntry,
  AuditResourceType,
  BillingCycle,
  Chat,
  ChatMessage,
  ChatStreamEvent,
  DailyUsage,
  ModelId,
  Project,
  SettingsTab,
  Subscription,
  ThemePreference,
  ThinkingLevel,
  UserProfile,
  WorkspaceFile,
  WorkspaceView,
} from '../../types/aether.ts';
import {
  DEMO_USER_ID,
  SEED_AUDIT_LOGS,
  SEED_CHATS,
  SEED_FILES,
  SEED_MESSAGES,
  SEED_PROFILE,
  SEED_PROJECTS,
  SEED_SUBSCRIPTION,
  SEED_USAGE,
} from '../../utils/seedData.ts';
import {
  deriveChatTitle,
  estimateTokenCount,
  generateSafeId,
  getUtcDateKey,
} from '../../utils/validation.ts';
import { CommandPalette } from '../CommandPalette.tsx';
import { ShortcutsModal } from '../ShortcutsModal.tsx';
import { ChatView } from './ChatView.tsx';
import { FilesView } from './FilesView.tsx';
import { ModelsView } from './ModelsView.tsx';
import { ProjectsView } from './ProjectsView.tsx';
import { SettingsView } from './SettingsView.tsx';
import { Sidebar } from './Sidebar.tsx';

interface WorkspaceShellProps {
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  onApplyThemePreference: (pref: ThemePreference) => void;
  onGoLanding: () => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  initialSettingsTab?: SettingsTab;
  initialPrompt?: string;
  onConsumeInitialPrompt?: () => void;
}

export function WorkspaceShell({
  firebaseUser,
  authReady,
  isDark,
  onToggleTheme,
  onApplyThemePreference,
  onGoLanding,
  onOpenAuth,
  onSignOut,
  initialSettingsTab = 'profile',
  initialPrompt,
  onConsumeInitialPrompt,
}: WorkspaceShellProps) {
  const isSignedIn = Boolean(firebaseUser);
  const activeUid = firebaseUser?.uid ?? DEMO_USER_ID;

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeView, setActiveView] = useState<WorkspaceView>(
    initialPrompt ? 'chat' : initialSettingsTab !== 'profile' ? 'settings' : 'chat',
  );
  const [settingsTab, setSettingsTab] = useState<SettingsTab>(initialSettingsTab);
  const [commandOpen, setCommandOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);

  const [hydrating, setHydrating] = useState(false);
  const [profile, setProfile] = useState<UserProfile>(SEED_PROFILE);
  const [chats, setChats] = useState<Chat[]>(SEED_CHATS);
  const [messagesByChat, setMessagesByChat] = useState<Record<string, ChatMessage[]>>(SEED_MESSAGES);
  const [projects, setProjects] = useState<Project[]>(SEED_PROJECTS);
  const [files, setFiles] = useState<WorkspaceFile[]>(SEED_FILES);
  const [usage, setUsage] = useState<DailyUsage[]>(SEED_USAGE);
  const [subscription, setSubscription] = useState<Subscription>(SEED_SUBSCRIPTION);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(SEED_AUDIT_LOGS);

  const [activeChatId, setActiveChatId] = useState<string | null>(
    initialPrompt ? null : SEED_CHATS[0].id,
  );
  const launchedWithPromptRef = useRef(Boolean(initialPrompt));
  const [draftProjectId, setDraftProjectId] = useState<string>('');
  const [attachedFileIds, setAttachedFileIds] = useState<string[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const guestStashRef = useRef<{ projects: Project[]; files: WorkspaceFile[] }>({
    projects: [],
    files: [],
  });
  const [pendingImport, setPendingImport] = useState<{
    projects: Project[];
    files: WorkspaceFile[];
  } | null>(null);
  const [importingGuest, setImportingGuest] = useState(false);

  // Hydrate from Firestore when signed in; reset to clean preview seed when signed out
  useEffect(() => {
    if (!authReady) return;
    if (!firebaseUser) {
      setProfile(SEED_PROFILE);
      setChats(SEED_CHATS);
      setMessagesByChat(SEED_MESSAGES);
      setProjects(SEED_PROJECTS);
      setFiles(SEED_FILES);
      setUsage(SEED_USAGE);
      setSubscription(SEED_SUBSCRIPTION);
      setAuditLogs(SEED_AUDIT_LOGS);
      if (launchedWithPromptRef.current) {
        launchedWithPromptRef.current = false;
        setActiveChatId(null);
      } else {
        setActiveChatId(SEED_CHATS[0].id);
      }
      setPendingImport(null);
      return;
    }

    let cancelled = false;
    setHydrating(true);
    hydrateWorkspace(
      firebaseUser.uid,
      firebaseUser.displayName || 'Aether Member',
      firebaseUser.email || '',
    )
      .then((data) => {
        if (cancelled) return;
        setProfile(data.profile);
        setChats(data.chats);
        setProjects(data.projects);
        setFiles(data.files);
        setUsage(data.usage);
        setSubscription(data.subscription);
        setAuditLogs(data.auditLogs);
        setMessagesByChat({});
        setActiveChatId(data.chats[0]?.id ?? null);
        onApplyThemePreference(data.profile.themePreference);

        if (firebaseUser.emailVerified) {
          const stash = guestStashRef.current;
          if (stash.projects.length > 0 || stash.files.length > 0) {
            setPendingImport({
              projects: [...stash.projects],
              files: [...stash.files],
            });
          } else {
            setPendingImport(null);
          }

          void appendAuditLogRecord(
            firebaseUser.uid,
            'auth.session',
            'auth',
            firebaseUser.uid,
            'Signed in to workspace session.',
          ).then((entry) => {
            if (!cancelled) {
              setAuditLogs((prev) => [entry, ...prev].slice(0, 40));
            }
          });
        }
      })
      .catch((error) => {
        console.error('Failed to hydrate workspace:', error);
        if (!cancelled) {
          setStreamError('Unable to sync workspace data from cloud storage. Please retry.');
        }
      })
      .finally(() => {
        if (!cancelled) setHydrating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser, onApplyThemePreference]);

  // Load messages for selected Firestore chat on demand
  useEffect(() => {
    if (!firebaseUser || !activeChatId) return;
    if (messagesByChat[activeChatId] !== undefined) return;
    let cancelled = false;
    fetchMessagesForChat(firebaseUser.uid, activeChatId)
      .then((msgs) => {
        if (!cancelled) {
          setMessagesByChat((prev) => ({ ...prev, [activeChatId]: msgs }));
        }
      })
      .catch((err) => {
        console.error('Failed to fetch chat messages:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [activeChatId, firebaseUser, messagesByChat]);

  const recordAudit = useCallback(
    (action: string, resourceType: AuditResourceType, resourceId: string, summary: string) => {
      const localEntry: AuditLogEntry = {
        id: generateSafeId('log'),
        userId: activeUid,
        action,
        resourceType,
        resourceId,
        summary,
        createdAt: new Date().toISOString(),
      };
      setAuditLogs((prev) => [localEntry, ...prev].slice(0, 40));
      if (firebaseUser && firebaseUser.emailVerified) {
        void appendAuditLogRecord(firebaseUser.uid, action, resourceType, resourceId, summary);
      }
    },
    [activeUid, firebaseUser],
  );

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) ?? null,
    [activeChatId, chats],
  );

  const activeMessages = useMemo(
    () => (activeChatId ? messagesByChat[activeChatId] ?? [] : []),
    [activeChatId, messagesByChat],
  );

  const activeProject = useMemo(() => {
    const projectId = activeChat?.projectId || draftProjectId;
    return projects.find((p) => p.id === projectId) ?? null;
  }, [activeChat?.projectId, draftProjectId, projects]);

  const activeModel = useMemo(
    () => getModelById(activeChat?.modelId ?? profile.defaultModelId ?? DEFAULT_MODEL_ID),
    [activeChat?.modelId, profile.defaultModelId],
  );

  const handleNewChat = useCallback((projectId = '') => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setStreamError(null);
    setActiveChatId(null);
    setDraftProjectId(projectId);
    setActiveView('chat');
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
      } else if (mod && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleNewChat();
      } else if (mod && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarOpen((v) => !v);
      } else if (mod && e.key === '/') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      } else if (e.key === 'Escape') {
        if (modelMenuOpen) setModelMenuOpen(false);
        else if (commandOpen) setCommandOpen(false);
        else if (shortcutsOpen) setShortcutsOpen(false);
        else if (isStreaming) abortRef.current?.abort();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandOpen, handleNewChat, isStreaming, modelMenuOpen, shortcutsOpen]);

  const updateLocalUsage = (promptTokens: number, completionTokens: number) => {
    const dateKey = getUtcDateKey();
    setUsage((prev) => {
      const existing = prev.find((d) => d.dateKey === dateKey);
      if (!existing) {
        return [
          {
            dateKey,
            requestsCount: 1,
            promptTokens,
            completionTokens,
            totalTokens: promptTokens + completionTokens,
            updatedAt: new Date().toISOString(),
          },
          ...prev,
        ];
      }
      return prev.map((d) =>
        d.dateKey === dateKey
          ? {
              ...d,
              requestsCount: d.requestsCount + 1,
              promptTokens: d.promptTokens + promptTokens,
              completionTokens: d.completionTokens + completionTokens,
              totalTokens: d.totalTokens + promptTokens + completionTokens,
              updatedAt: new Date().toISOString(),
            }
          : d,
      );
    });
  };

  const executeStream = async (params: {
    chat: Chat;
    priorMessages: ChatMessage[];
    userMessageText: string;
    assistantMessageId: string;
  }) => {
    const { chat, priorMessages, userMessageText, assistantMessageId } = params;
    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);
    setStreamError(null);

    const attachedContexts = files
      .filter((f) => attachedFileIds.includes(f.id))
      .map((f) => ({ name: f.name, excerpt: f.excerpt }));

    const combinedSystem = [
      profile.customSystemPrompt.trim(),
      activeProject?.systemInstruction?.trim() ?? '',
    ]
      .filter(Boolean)
      .join('\n\n');

    let accumulatedText = '';
    let finalPromptTokens = estimateTokenCount(userMessageText);
    let finalCompletionTokens = 0;

    try {
      const token = firebaseUser ? await getOptionalIdToken() : null;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'AetherWeb',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          modelId: chat.modelId,
          thinkingLevel: resolveThinkingLevel(chat.modelId, profile.thinkingLevel),
          systemInstruction: combinedSystem || undefined,
          userMessage: userMessageText,
          history: priorMessages
            .filter((m) => !m.error && m.content.trim())
            .slice(-16)
            .map((m) => ({ role: m.role, content: m.content })),
          fileContexts: attachedContexts.length > 0 ? attachedContexts : undefined,
        }),
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || `Request failed with status ${response.status}.`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('Streaming response unavailable.');
      }

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n\n');
        buffer = lines.pop() ?? '';

        for (const chunk of lines) {
          const line = chunk.trim();
          if (!line.startsWith('data:')) continue;
          const rawJson = line.slice(5).trim();
          if (!rawJson) continue;
          const event = JSON.parse(rawJson) as ChatStreamEvent;

          if (event.type === 'delta' && event.text) {
            accumulatedText += event.text;
            setMessagesByChat((prev) => ({
              ...prev,
              [chat.id]: (prev[chat.id] ?? []).map((m) =>
                m.id === assistantMessageId
                  ? {
                      ...m,
                      content: accumulatedText,
                      tokenCount: estimateTokenCount(accumulatedText),
                    }
                  : m,
              ),
            }));
          } else if (event.type === 'done') {
            finalPromptTokens = event.promptTokens ?? finalPromptTokens;
            finalCompletionTokens = event.completionTokens ?? estimateTokenCount(accumulatedText);
          } else if (event.type === 'error') {
            throw new Error(event.error || 'AI provider returned an error.');
          }
        }
      }

      const finalTokens = finalCompletionTokens || estimateTokenCount(accumulatedText);
      const totalChatTokens = chat.tokenCount + finalPromptTokens + finalTokens;

      setChats((prev) =>
        prev.map((c) =>
          c.id === chat.id
            ? {
                ...c,
                messageCount: priorMessages.length + 1,
                tokenCount: totalChatTokens,
                updatedAt: new Date().toISOString(),
              }
            : c,
        ),
      );
      updateLocalUsage(finalPromptTokens, finalTokens);

      if (firebaseUser && firebaseUser.emailVerified && accumulatedText.trim()) {
        const assistantRecord: ChatMessage = {
          id: assistantMessageId,
          userId: firebaseUser.uid,
          chatId: chat.id,
          role: 'assistant',
          content: accumulatedText,
          modelId: chat.modelId,
          tokenCount: finalTokens,
          createdAt: new Date().toISOString(),
        };
        await Promise.allSettled([
          saveMessageRecord(firebaseUser.uid, assistantRecord),
          updateChatFields(firebaseUser.uid, chat.id, {
            messageCount: priorMessages.length + 1,
            tokenCount: totalChatTokens,
          }),
          incrementDailyUsageRecord(firebaseUser.uid, finalPromptTokens, finalTokens),
        ]);
      }
    } catch (error) {
      if (controller.signal.aborted) {
        return;
      }
      const message =
        error instanceof Error ? error.message : 'Unable to reach Aether AI backend.';
      setStreamError(message);
      if (!accumulatedText) {
        setMessagesByChat((prev) => ({
          ...prev,
          [chat.id]: (prev[chat.id] ?? []).filter((m) => m.id !== assistantMessageId),
        }));
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsStreaming(false);
    }
  };

  const handleSendMessage = async (content: string) => {
    if (!content.trim() || isStreaming) return;
    if (!firebaseUser) {
      setStreamError('Sign in with Google to send live AI prompts.');
      onOpenAuth();
      return;
    }
    const now = new Date().toISOString();
    const userTokens = estimateTokenCount(content);

    let targetChat = activeChat;
    let priorMessages = activeMessages;

    if (!targetChat) {
      const newChat: Chat = {
        id: generateSafeId('chat'),
        userId: activeUid,
        title: deriveChatTitle(content),
        projectId: draftProjectId,
        modelId: profile.defaultModelId,
        pinned: false,
        messageCount: 0,
        tokenCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      targetChat = newChat;
      priorMessages = [];
      setChats((prev) => [newChat, ...prev]);
      setActiveChatId(newChat.id);
      setMessagesByChat((prev) => ({ ...prev, [newChat.id]: [] }));
      recordAudit('chat.created', 'chat', newChat.id, `Started "${newChat.title}".`);
      if (firebaseUser && firebaseUser.emailVerified) {
        await createChatRecord(firebaseUser.uid, newChat).catch((err) =>
          console.error('Failed to persist new chat:', err),
        );
      }
    }

    const userMessage: ChatMessage = {
      id: generateSafeId('msg'),
      userId: activeUid,
      chatId: targetChat.id,
      role: 'user',
      content,
      modelId: targetChat.modelId,
      tokenCount: userTokens,
      createdAt: now,
    };

    const assistantMessageId = generateSafeId('msg');
    const placeholderAssistant: ChatMessage = {
      id: assistantMessageId,
      userId: activeUid,
      chatId: targetChat.id,
      role: 'assistant',
      content: '',
      modelId: targetChat.modelId,
      tokenCount: 0,
      createdAt: now,
    };

    setMessagesByChat((prev) => ({
      ...prev,
      [targetChat!.id]: [...(prev[targetChat!.id] ?? []), userMessage, placeholderAssistant],
    }));

    setChats((prev) =>
      prev.map((c) =>
        c.id === targetChat!.id
          ? {
              ...c,
              messageCount: priorMessages.length + 1,
              updatedAt: now,
            }
          : c,
      ),
    );

    if (firebaseUser && firebaseUser.emailVerified) {
      void saveMessageRecord(firebaseUser.uid, userMessage).catch((err) =>
        console.error('Failed to save user message:', err),
      );
    }

    await executeStream({
      chat: targetChat,
      priorMessages: [...priorMessages, userMessage],
      userMessageText: content,
      assistantMessageId,
    });
  };

  const handleRegenerateLast = async () => {
    if (!activeChat || isStreaming) return;
    if (!firebaseUser) {
      setStreamError('Sign in with Google to regenerate AI responses.');
      onOpenAuth();
      return;
    }
    const msgs = messagesByChat[activeChat.id] ?? [];
    let lastUserIdx = -1;
    for (let i = msgs.length - 1; i >= 0; i -= 1) {
      if (msgs[i].role === 'user') {
        lastUserIdx = i;
        break;
      }
    }
    if (lastUserIdx < 0) return;

    const lastUserMessage = msgs[lastUserIdx];
    const kept = msgs.slice(0, lastUserIdx + 1);
    const assistantMessageId = generateSafeId('msg');
    const placeholderAssistant: ChatMessage = {
      id: assistantMessageId,
      userId: activeUid,
      chatId: activeChat.id,
      role: 'assistant',
      content: '',
      modelId: activeChat.modelId,
      tokenCount: 0,
      createdAt: new Date().toISOString(),
    };

    setMessagesByChat((prev) => ({
      ...prev,
      [activeChat.id]: [...kept, placeholderAssistant],
    }));

    await executeStream({
      chat: activeChat,
      priorMessages: kept,
      userMessageText: lastUserMessage.content,
      assistantMessageId,
    });
  };

  const handleSelectModel = (modelId: ModelId) => {
    const model = getModelById(modelId);
    setModelMenuOpen(false);
    setProfile((prev) => ({
      ...prev,
      defaultModelId: modelId,
      thinkingLevel: resolveThinkingLevel(modelId, prev.thinkingLevel),
      updatedAt: new Date().toISOString(),
    }));
    if (activeChat) {
      setChats((prev) =>
        prev.map((c) => (c.id === activeChat.id ? { ...c, modelId } : c)),
      );
      if (firebaseUser && firebaseUser.emailVerified) {
        void updateChatFields(firebaseUser.uid, activeChat.id, { modelId });
      }
    }
    if (firebaseUser && firebaseUser.emailVerified) {
      void updateUserProfileRecord(firebaseUser.uid, {
        displayName: profile.displayName,
        workspaceRole: profile.workspaceRole,
        defaultModelId: modelId,
        thinkingLevel: resolveThinkingLevel(modelId, profile.thinkingLevel),
        customSystemPrompt: profile.customSystemPrompt,
        themePreference: profile.themePreference,
      });
    }
    recordAudit('model.selected', 'model', modelId, `Switched active model to ${model.name}.`);
  };

  const handleRenameChat = (chatId: string, title: string) => {
    setChats((prev) =>
      prev.map((c) => (c.id === chatId ? { ...c, title, updatedAt: new Date().toISOString() } : c)),
    );
    if (firebaseUser && firebaseUser.emailVerified) {
      void updateChatFields(firebaseUser.uid, chatId, { title });
    }
    recordAudit('chat.renamed', 'chat', chatId, `Renamed conversation to "${title}".`);
  };

  const handleTogglePinChat = (chatId: string) => {
    const target = chats.find((c) => c.id === chatId);
    if (!target) return;
    const nextPinned = !target.pinned;
    setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, pinned: nextPinned } : c)));
    if (firebaseUser && firebaseUser.emailVerified) {
      void updateChatFields(firebaseUser.uid, chatId, { pinned: nextPinned });
    }
  };

  const handleDeleteChat = (chatId: string) => {
    const target = chats.find((c) => c.id === chatId);
    setChats((prev) => prev.filter((c) => c.id !== chatId));
    setMessagesByChat((prev) => {
      const next = { ...prev };
      delete next[chatId];
      return next;
    });
    if (activeChatId === chatId) {
      setActiveChatId(null);
    }
    if (firebaseUser && firebaseUser.emailVerified) {
      void deleteChatRecord(firebaseUser.uid, chatId);
    }
    if (target) {
      recordAudit('chat.deleted', 'chat', chatId, `Deleted conversation "${target.title}".`);
    }
  };

  const handleCreateProject = (data: {
    name: string;
    description: string;
    systemInstruction: string;
    accentColor: AccentColor;
  }) => {
    const now = new Date().toISOString();
    const project: Project = {
      id: generateSafeId('proj'),
      userId: activeUid,
      ...data,
      createdAt: now,
      updatedAt: now,
    };
    setProjects((prev) => [project, ...prev]);
    if (firebaseUser && firebaseUser.emailVerified) {
      void createProjectRecord(firebaseUser.uid, project);
    } else if (!firebaseUser) {
      guestStashRef.current.projects = [project, ...guestStashRef.current.projects];
    }
    recordAudit('project.created', 'project', project.id, `Created project "${project.name}".`);
  };

  const handleUpdateProject = (project: Project) => {
    setProjects((prev) => prev.map((p) => (p.id === project.id ? project : p)));
    if (firebaseUser && firebaseUser.emailVerified) {
      void updateProjectRecord(firebaseUser.uid, project);
    } else if (!firebaseUser) {
      guestStashRef.current.projects = guestStashRef.current.projects.map((p) =>
        p.id === project.id ? project : p,
      );
    }
    recordAudit('project.updated', 'project', project.id, `Updated project "${project.name}".`);
  };

  const handleDeleteProject = (projectId: string) => {
    const target = projects.find((p) => p.id === projectId);
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    if (draftProjectId === projectId) setDraftProjectId('');
    if (firebaseUser && firebaseUser.emailVerified) {
      void deleteProjectRecord(firebaseUser.uid, projectId);
    } else if (!firebaseUser) {
      guestStashRef.current.projects = guestStashRef.current.projects.filter(
        (p) => p.id !== projectId,
      );
    }
    if (target) {
      recordAudit('project.deleted', 'project', projectId, `Deleted project "${target.name}".`);
    }
  };

  const handleAddFile = (data: {
    name: string;
    mimeType: string;
    sizeBytes: number;
    excerpt: string;
    projectId: string;
  }) => {
    const file: WorkspaceFile = {
      id: generateSafeId('file'),
      userId: activeUid,
      ...data,
      createdAt: new Date().toISOString(),
    };
    setFiles((prev) => [file, ...prev]);
    if (firebaseUser && firebaseUser.emailVerified) {
      void createFileRecord(firebaseUser.uid, file);
    } else if (!firebaseUser) {
      guestStashRef.current.files = [file, ...guestStashRef.current.files];
    }
    recordAudit('file.attached', 'file', file.id, `Added file "${file.name}".`);
  };

  const handleDeleteFile = (fileId: string) => {
    const target = files.find((f) => f.id === fileId);
    setFiles((prev) => prev.filter((f) => f.id !== fileId));
    setAttachedFileIds((prev) => prev.filter((id) => id !== fileId));
    if (firebaseUser && firebaseUser.emailVerified) {
      void deleteFileRecord(firebaseUser.uid, fileId);
    } else if (!firebaseUser) {
      guestStashRef.current.files = guestStashRef.current.files.filter((f) => f.id !== fileId);
    }
    if (target) {
      recordAudit('file.deleted', 'file', fileId, `Removed file "${target.name}".`);
    }
  };

  const handleImportGuestItems = async () => {
    if (!firebaseUser || !firebaseUser.emailVerified || !pendingImport || importingGuest) return;
    setImportingGuest(true);
    try {
      const importedProjects: Project[] = [];
      const importedFiles: WorkspaceFile[] = [];

      for (const proj of pendingImport.projects) {
        const record: Project = { ...proj, userId: firebaseUser.uid };
        await createProjectRecord(firebaseUser.uid, record);
        importedProjects.push(record);
      }

      for (const file of pendingImport.files) {
        const record: WorkspaceFile = { ...file, userId: firebaseUser.uid };
        await createFileRecord(firebaseUser.uid, record);
        importedFiles.push(record);
      }

      if (importedProjects.length > 0) {
        setProjects((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          return [...importedProjects.filter((p) => !existingIds.has(p.id)), ...prev];
        });
      }
      if (importedFiles.length > 0) {
        setFiles((prev) => {
          const existingIds = new Set(prev.map((f) => f.id));
          return [...importedFiles.filter((f) => !existingIds.has(f.id)), ...prev];
        });
      }

      recordAudit(
        'workspace.imported',
        'settings',
        firebaseUser.uid,
        `Imported ${importedProjects.length} project(s) and ${importedFiles.length} file(s) from guest preview.`,
      );
      guestStashRef.current = { projects: [], files: [] };
      setPendingImport(null);
    } catch (error) {
      console.error('Failed to import guest items:', error);
      setStreamError('Could not import all guest items. Please try again.');
    } finally {
      setImportingGuest(false);
    }
  };

  const handleDismissGuestImport = () => {
    guestStashRef.current = { projects: [], files: [] };
    setPendingImport(null);
  };

  const handleSaveProfile = (updates: {
    displayName: string;
    workspaceRole: string;
    defaultModelId: ModelId;
    thinkingLevel: ThinkingLevel;
    customSystemPrompt: string;
    themePreference: ThemePreference;
  }) => {
    setProfile((prev) => ({ ...prev, ...updates, updatedAt: new Date().toISOString() }));
    onApplyThemePreference(updates.themePreference);
    if (firebaseUser && firebaseUser.emailVerified) {
      void updateUserProfileRecord(firebaseUser.uid, updates);
    }
    recordAudit('settings.updated', 'settings', activeUid, 'Updated workspace profile and preferences.');
  };

  const handleChangeBillingCycle = (billingCycle: BillingCycle) => {
    setSubscription((prev) => ({ ...prev, billingCycle, updatedAt: new Date().toISOString() }));
    if (firebaseUser && firebaseUser.emailVerified) {
      void updateBillingCycleRecord(firebaseUser.uid, billingCycle);
    }
    recordAudit('billing.cycle_updated', 'billing', 'current', `Set billing cadence preference to ${billingCycle}.`);
  };

  const viewTitle =
    activeView === 'chat'
      ? activeChat?.title || 'New Conversation'
      : activeView.charAt(0).toUpperCase() + activeView.slice(1);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-white text-zinc-950 dark:bg-[#0B0D10] dark:text-zinc-100">
      <Sidebar
        open={sidebarOpen}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        activeView={activeView}
        onSelectView={setActiveView}
        chats={chats}
        activeChatId={activeChatId}
        onSelectChat={(id) => {
          setActiveChatId(id);
          setActiveView('chat');
          setStreamError(null);
        }}
        onNewChat={() => handleNewChat()}
        onRenameChat={handleRenameChat}
        onTogglePinChat={handleTogglePinChat}
        onDeleteChat={handleDeleteChat}
        onOpenCommandPalette={() => setCommandOpen(true)}
        onGoLanding={onGoLanding}
        isSignedIn={isSignedIn}
        userEmail={profile.email}
        userDisplayName={profile.displayName}
        onOpenAuth={onOpenAuth}
        onSignOut={onSignOut}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Workspace Header */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-zinc-200 px-4 dark:border-zinc-800">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100 md:hidden dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
            <button
              type="button"
              aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
              onClick={() => setSidebarOpen((v) => !v)}
              className="hidden rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100 md:inline-flex dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <PanelLeft className="h-4.5 w-4.5" />
            </button>

            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="truncate font-medium text-zinc-950 dark:text-zinc-100">
                {viewTitle}
              </span>
              {activeView === 'chat' && activeProject && (
                <span className="hidden truncate text-xs text-zinc-500 sm:inline dark:text-zinc-400">
                  · {activeProject.name}
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Model selector dropdown */}
            {activeView === 'chat' && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setModelMenuOpen((v) => !v)}
                  aria-expanded={modelMenuOpen}
                  aria-label="Select AI model"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#12151B] dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <span>{activeModel.name}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
                </button>

                {modelMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full z-30 mt-1.5 w-64 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-lg dark:border-zinc-800 dark:bg-[#12151B]"
                  >
                    {ALLOWED_MODELS.map((model) => (
                      <button
                        key={model.id}
                        type="button"
                        role="menuitem"
                        onClick={() => handleSelectModel(model.id)}
                        className={`flex w-full flex-col rounded-lg px-3 py-2 text-left transition-colors ${
                          model.id === activeModel.id
                            ? 'bg-zinc-100 dark:bg-zinc-800'
                            : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-semibold text-zinc-950 dark:text-zinc-100">
                          <span>{model.name}</span>
                          <span className="font-normal text-zinc-500">{model.speedRating}</span>
                        </div>
                        <span className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                          {model.tierLabel} · {model.contextLabel}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              aria-label="Show keyboard shortcuts"
              onClick={() => setShortcutsOpen(true)}
              className="hidden rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 sm:inline-flex dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <Keyboard className="h-4 w-4" />
            </button>

            <button
              type="button"
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              onClick={onToggleTheme}
              className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Syncing indicator when hydrating signed-in workspace */}
        {hydrating ? (
          <div className="flex flex-1 items-center justify-center text-sm text-zinc-500 dark:text-zinc-400">
            Loading your workspace…
          </div>
        ) : (
          <>
            {pendingImport && (pendingImport.projects.length > 0 || pendingImport.files.length > 0) && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-blue-50/70 px-4 py-2.5 text-xs text-zinc-800 dark:border-zinc-800 dark:bg-blue-950/30 dark:text-zinc-200">
                <span>
                  You created {pendingImport.projects.length} project(s) and{' '}
                  {pendingImport.files.length} file(s) before signing in. Import them to your
                  account?
                </span>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={importingGuest}
                    onClick={() => void handleImportGuestItems()}
                    className="rounded-md bg-zinc-950 px-2.5 py-1 font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
                  >
                    {importingGuest ? 'Importing…' : 'Import guest items'}
                  </button>
                  <button
                    type="button"
                    disabled={importingGuest}
                    onClick={handleDismissGuestImport}
                    className="rounded-md px-2 py-1 text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {activeView === 'chat' && (
              <ChatView
                chat={activeChat}
                messages={activeMessages}
                activeProject={activeProject}
                activeModel={activeModel}
                files={files}
                attachedFileIds={attachedFileIds}
                onToggleAttachFile={(fileId) =>
                  setAttachedFileIds((prev) =>
                    prev.includes(fileId) ? prev.filter((id) => id !== fileId) : [...prev, fileId],
                  )
                }
                isStreaming={isStreaming}
                streamError={streamError}
                onDismissError={() => setStreamError(null)}
                onSendMessage={(text) => void handleSendMessage(text)}
                onStopStreaming={() => abortRef.current?.abort()}
                onRegenerateLast={() => void handleRegenerateLast()}
                isSignedIn={isSignedIn}
                onOpenAuth={onOpenAuth}
                initialDraft={initialPrompt}
                onConsumeInitialDraft={onConsumeInitialPrompt}
              />
            )}

            {activeView === 'projects' && (
              <ProjectsView
                projects={projects}
                chats={chats}
                files={files}
                onCreateProject={handleCreateProject}
                onUpdateProject={handleUpdateProject}
                onDeleteProject={handleDeleteProject}
                onStartProjectChat={(projectId) => handleNewChat(projectId)}
              />
            )}

            {activeView === 'files' && (
              <FilesView
                files={files}
                projects={projects}
                onAddFile={handleAddFile}
                onDeleteFile={handleDeleteFile}
                onUseFileInChat={(fileId) => {
                  setAttachedFileIds((prev) => (prev.includes(fileId) ? prev : [...prev, fileId]));
                  setActiveView('chat');
                }}
              />
            )}

            {activeView === 'models' && (
              <ModelsView
                models={ALLOWED_MODELS}
                activeModelId={activeModel.id}
                thinkingLevel={resolveThinkingLevel(activeModel.id, profile.thinkingLevel)}
                onSelectModel={handleSelectModel}
                onChangeThinkingLevel={(level) => {
                  setProfile((prev) => ({ ...prev, thinkingLevel: level }));
                  if (firebaseUser && firebaseUser.emailVerified) {
                    void updateUserProfileRecord(firebaseUser.uid, {
                      ...profile,
                      thinkingLevel: level,
                    });
                  }
                }}
              />
            )}

            {activeView === 'settings' && (
              <SettingsView
                activeTab={settingsTab}
                onChangeTab={setSettingsTab}
                profile={profile}
                models={ALLOWED_MODELS}
                usage={usage}
                subscription={subscription}
                auditLogs={auditLogs}
                isSignedIn={isSignedIn}
                onSaveProfile={handleSaveProfile}
                onChangeBillingCycle={handleChangeBillingCycle}
                onOpenAuth={onOpenAuth}
              />
            )}
          </>
        )}
      </div>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        chats={chats}
        models={ALLOWED_MODELS}
        isDark={isDark}
        onNewChat={() => handleNewChat()}
        onSelectChat={(id) => {
          setActiveChatId(id);
          setActiveView('chat');
        }}
        onNavigate={setActiveView}
        onSelectModel={handleSelectModel}
        onToggleTheme={onToggleTheme}
      />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
