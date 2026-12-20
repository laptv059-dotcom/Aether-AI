import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  AccentColor,
  AuditLogEntry,
  AuditResourceType,
  BillingCycle,
  Chat,
  ChatMessage,
  DailyUsage,
  ModelId,
  Project,
  Subscription,
  ThemePreference,
  ThinkingLevel,
  UserProfile,
  WorkspaceFile,
} from '../types/aether.ts';
import {
  LIMITS,
  clampText,
  generateSafeId,
  getUtcDateKey,
  sanitizeDocumentId,
} from '../utils/validation.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';

function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return new Date().toISOString();
}

export interface HydratedWorkspaceData {
  profile: UserProfile;
  chats: Chat[];
  projects: Project[];
  files: WorkspaceFile[];
  usage: DailyUsage[];
  subscription: Subscription;
  auditLogs: AuditLogEntry[];
}

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  email: string,
): Promise<UserProfile> {
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data();
      return {
        userId: String(data.userId ?? uid),
        displayName: String(data.displayName ?? displayName),
        email: String(data.email ?? email),
        workspaceRole: String(data.workspaceRole ?? 'Product Builder'),
        defaultModelId: (data.defaultModelId as ModelId) ?? 'gemini-helium',
        thinkingLevel: (data.thinkingLevel as ThinkingLevel) ?? 'medium',
        customSystemPrompt: String(data.customSystemPrompt ?? ''),
        themePreference: (data.themePreference as ThemePreference) ?? 'system',
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const safeName = clampText(displayName.trim() || 'Aether Member', LIMITS.DISPLAY_NAME_MAX);
  const safeEmail = clampText(email.trim() || 'member@aether.local', LIMITS.EMAIL_MAX);

  const payload = {
    userId: uid,
    displayName: safeName,
    email: safeEmail,
    workspaceRole: 'Product Builder',
    defaultModelId: 'gemini-helium' as ModelId,
    thinkingLevel: 'medium' as ThinkingLevel,
    customSystemPrompt: '',
    themePreference: 'system' as ThemePreference,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(userRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, userPath);
  }

  const now = new Date().toISOString();
  return {
    userId: uid,
    displayName: safeName,
    email: safeEmail,
    workspaceRole: 'Product Builder',
    defaultModelId: 'gemini-helium',
    thinkingLevel: 'medium',
    customSystemPrompt: '',
    themePreference: 'system',
    createdAt: now,
    updatedAt: now,
  };
}

export async function updateUserProfileRecord(
  uid: string,
  updates: {
    displayName: string;
    workspaceRole: string;
    defaultModelId: ModelId;
    thinkingLevel: ThinkingLevel;
    customSystemPrompt: string;
    themePreference: ThemePreference;
  },
): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clampText(updates.displayName.trim() || 'Aether Member', LIMITS.DISPLAY_NAME_MAX),
      workspaceRole: clampText(updates.workspaceRole.trim() || 'Product Builder', LIMITS.ROLE_MAX),
      defaultModelId: updates.defaultModelId,
      thinkingLevel: updates.thinkingLevel,
      customSystemPrompt: clampText(updates.customSystemPrompt, LIMITS.CUSTOM_PROMPT_MAX),
      themePreference: updates.themePreference,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function ensureSubscription(uid: string): Promise<Subscription> {
  const subPath = `users/${uid}/subscription/current`;
  const subRef = doc(db, 'users', uid, 'subscription', 'current');
  try {
    const snap = await getDoc(subRef);
    if (snap.exists()) {
      const data = snap.data();
      return {
        userId: String(data.userId ?? uid),
        plan: 'free',
        billingCycle: data.billingCycle === 'annual' ? 'annual' : 'monthly',
        status: 'active',
        updatedAt: toIsoString(data.updatedAt),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, subPath);
  }

  try {
    await setDoc(subRef, {
      userId: uid,
      plan: 'free',
      billingCycle: 'monthly',
      status: 'active',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, subPath);
  }

  return {
    userId: uid,
    plan: 'free',
    billingCycle: 'monthly',
    status: 'active',
    updatedAt: new Date().toISOString(),
  };
}

export async function updateBillingCycleRecord(uid: string, billingCycle: BillingCycle): Promise<void> {
  const subPath = `users/${uid}/subscription/current`;
  try {
    await updateDoc(doc(db, 'users', uid, 'subscription', 'current'), {
      billingCycle,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, subPath);
  }
}

export async function hydrateWorkspace(
  uid: string,
  displayName: string,
  email: string,
): Promise<HydratedWorkspaceData> {
  const profile = await ensureUserProfile(uid, displayName, email);
  const subscription = await ensureSubscription(uid);

  const chatsPath = `users/${uid}/chats`;
  const projectsPath = `users/${uid}/projects`;
  const filesPath = `users/${uid}/files`;
  const usagePath = `users/${uid}/usage`;
  const logsPath = `users/${uid}/auditLogs`;

  const [chatsSnap, projectsSnap, filesSnap, usageSnap, logsSnap] = await Promise.all([
    getDocs(
      query(
        collection(db, 'users', uid, 'chats'),
        where('userId', '==', uid),
        orderBy('updatedAt', 'desc'),
        limit(50),
      ),
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, chatsPath)),
    getDocs(
      query(
        collection(db, 'users', uid, 'projects'),
        where('userId', '==', uid),
        orderBy('updatedAt', 'desc'),
        limit(30),
      ),
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, projectsPath)),
    getDocs(
      query(
        collection(db, 'users', uid, 'files'),
        where('userId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(40),
      ),
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, filesPath)),
    getDocs(
      query(
        collection(db, 'users', uid, 'usage'),
        where('userId', '==', uid),
        orderBy('dateKey', 'desc'),
        limit(14),
      ),
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, usagePath)),
    getDocs(
      query(
        collection(db, 'users', uid, 'auditLogs'),
        where('userId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(40),
      ),
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, logsPath)),
  ]);

  const chats: Chat[] = chatsSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      userId: String(data.userId),
      title: String(data.title),
      projectId: String(data.projectId ?? ''),
      modelId: (data.modelId as ModelId) ?? 'gemini-helium',
      pinned: Boolean(data.pinned),
      messageCount: Number(data.messageCount ?? 0),
      tokenCount: Number(data.tokenCount ?? 0),
      createdAt: toIsoString(data.createdAt),
      updatedAt: toIsoString(data.updatedAt),
    };
  });

  const projects: Project[] = projectsSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      userId: String(data.userId),
      name: String(data.name),
      description: String(data.description ?? ''),
      systemInstruction: String(data.systemInstruction ?? ''),
      accentColor: (data.accentColor as AccentColor) ?? 'blue',
      createdAt: toIsoString(data.createdAt),
      updatedAt: toIsoString(data.updatedAt),
    };
  });

  const files: WorkspaceFile[] = filesSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      userId: String(data.userId),
      name: String(data.name),
      mimeType: String(data.mimeType),
      sizeBytes: Number(data.sizeBytes ?? 0),
      excerpt: String(data.excerpt ?? ''),
      projectId: String(data.projectId ?? ''),
      createdAt: toIsoString(data.createdAt),
    };
  });

  const usage: DailyUsage[] = usageSnap.docs.map((d) => {
    const data = d.data();
    return {
      dateKey: String(data.dateKey ?? d.id),
      requestsCount: Number(data.requestsCount ?? 0),
      promptTokens: Number(data.promptTokens ?? 0),
      completionTokens: Number(data.completionTokens ?? 0),
      totalTokens: Number(data.totalTokens ?? 0),
      updatedAt: toIsoString(data.updatedAt),
    };
  });

  const auditLogs: AuditLogEntry[] = logsSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      userId: String(data.userId),
      action: String(data.action),
      resourceType: data.resourceType as AuditResourceType,
      resourceId: String(data.resourceId ?? ''),
      summary: String(data.summary),
      createdAt: toIsoString(data.createdAt),
    };
  });

  return { profile, chats, projects, files, usage, subscription, auditLogs };
}

export async function fetchMessagesForChat(uid: string, chatId: string): Promise<ChatMessage[]> {
  const safeChatId = sanitizeDocumentId(chatId);
  const path = `users/${uid}/chats/${safeChatId}/messages`;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users', uid, 'chats', safeChatId, 'messages'),
        where('userId', '==', uid),
        orderBy('createdAt', 'asc'),
        limit(100),
      ),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId),
        chatId: String(data.chatId),
        role: data.role === 'assistant' ? 'assistant' : 'user',
        content: String(data.content),
        modelId: (data.modelId as ModelId) ?? 'gemini-helium',
        tokenCount: Number(data.tokenCount ?? 0),
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createChatRecord(uid: string, chat: Chat): Promise<void> {
  const path = `users/${uid}/chats/${chat.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'chats', chat.id), {
      userId: uid,
      title: clampText(chat.title, LIMITS.CHAT_TITLE_MAX),
      projectId: chat.projectId ? sanitizeDocumentId(chat.projectId) : '',
      modelId: chat.modelId,
      pinned: chat.pinned,
      messageCount: Math.max(0, Math.floor(chat.messageCount)),
      tokenCount: Math.max(0, Math.floor(chat.tokenCount)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateChatFields(
  uid: string,
  chatId: string,
  fields: Partial<Pick<Chat, 'title' | 'pinned' | 'modelId' | 'projectId' | 'messageCount' | 'tokenCount'>>,
): Promise<void> {
  const path = `users/${uid}/chats/${chatId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (fields.title !== undefined) payload.title = clampText(fields.title, LIMITS.CHAT_TITLE_MAX);
  if (fields.pinned !== undefined) payload.pinned = Boolean(fields.pinned);
  if (fields.modelId !== undefined) payload.modelId = fields.modelId;
  if (fields.projectId !== undefined) {
    payload.projectId = fields.projectId ? sanitizeDocumentId(fields.projectId) : '';
  }
  if (fields.messageCount !== undefined) payload.messageCount = Math.max(0, Math.floor(fields.messageCount));
  if (fields.tokenCount !== undefined) payload.tokenCount = Math.max(0, Math.floor(fields.tokenCount));

  try {
    await updateDoc(doc(db, 'users', uid, 'chats', chatId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteChatRecord(uid: string, chatId: string): Promise<void> {
  const path = `users/${uid}/chats/${chatId}`;
  try {
    const msgs = await getDocs(
      query(
        collection(db, 'users', uid, 'chats', chatId, 'messages'),
        where('userId', '==', uid),
        limit(100),
      ),
    );
    const batch = writeBatch(db);
    for (const msgDoc of msgs.docs) {
      batch.delete(msgDoc.ref);
    }
    batch.delete(doc(db, 'users', uid, 'chats', chatId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveMessageRecord(uid: string, message: ChatMessage): Promise<void> {
  const path = `users/${uid}/chats/${message.chatId}/messages/${message.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'chats', message.chatId, 'messages', message.id), {
      userId: uid,
      chatId: message.chatId,
      role: message.role,
      content: clampText(message.content, LIMITS.MESSAGE_CONTENT_MAX),
      modelId: message.modelId,
      tokenCount: Math.max(0, Math.floor(message.tokenCount)),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createProjectRecord(uid: string, project: Project): Promise<void> {
  const path = `users/${uid}/projects/${project.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'projects', project.id), {
      userId: uid,
      name: clampText(project.name, LIMITS.PROJECT_NAME_MAX),
      description: clampText(project.description, LIMITS.PROJECT_DESC_MAX),
      systemInstruction: clampText(project.systemInstruction, LIMITS.PROJECT_INSTRUCTION_MAX),
      accentColor: project.accentColor,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProjectRecord(uid: string, project: Project): Promise<void> {
  const path = `users/${uid}/projects/${project.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'projects', project.id), {
      name: clampText(project.name, LIMITS.PROJECT_NAME_MAX),
      description: clampText(project.description, LIMITS.PROJECT_DESC_MAX),
      systemInstruction: clampText(project.systemInstruction, LIMITS.PROJECT_INSTRUCTION_MAX),
      accentColor: project.accentColor,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProjectRecord(uid: string, projectId: string): Promise<void> {
  const path = `users/${uid}/projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createFileRecord(uid: string, file: WorkspaceFile): Promise<void> {
  const path = `users/${uid}/files/${file.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'files', file.id), {
      userId: uid,
      name: clampText(file.name, LIMITS.FILE_NAME_MAX),
      mimeType: clampText(file.mimeType || 'text/plain', LIMITS.MIME_TYPE_MAX),
      sizeBytes: Math.max(0, Math.min(LIMITS.FILE_SIZE_MAX, Math.floor(file.sizeBytes))),
      excerpt: clampText(file.excerpt, LIMITS.FILE_EXCERPT_MAX),
      projectId: file.projectId ? sanitizeDocumentId(file.projectId) : '',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteFileRecord(uid: string, fileId: string): Promise<void> {
  const path = `users/${uid}/files/${fileId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'files', fileId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function incrementDailyUsageRecord(
  uid: string,
  promptTokens: number,
  completionTokens: number,
): Promise<DailyUsage> {
  const dateKey = getUtcDateKey();
  const path = `users/${uid}/usage/${dateKey}`;
  const ref = doc(db, 'users', uid, 'usage', dateKey);

  const safePrompt = Math.max(0, Math.floor(promptTokens));
  const safeCompletion = Math.max(0, Math.floor(completionTokens));

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      const total = safePrompt + safeCompletion;
      await setDoc(ref, {
        userId: uid,
        dateKey,
        requestsCount: 1,
        promptTokens: safePrompt,
        completionTokens: safeCompletion,
        totalTokens: total,
        updatedAt: serverTimestamp(),
      });
      return {
        dateKey,
        requestsCount: 1,
        promptTokens: safePrompt,
        completionTokens: safeCompletion,
        totalTokens: total,
        updatedAt: new Date().toISOString(),
      };
    }

    const prev = existingSnap.data();
    const nextRequests = Number(prev.requestsCount ?? 0) + 1;
    const nextPrompt = Number(prev.promptTokens ?? 0) + safePrompt;
    const nextCompletion = Number(prev.completionTokens ?? 0) + safeCompletion;
    const nextTotal = nextPrompt + nextCompletion;

    await updateDoc(ref, {
      requestsCount: nextRequests,
      promptTokens: nextPrompt,
      completionTokens: nextCompletion,
      totalTokens: nextTotal,
      updatedAt: serverTimestamp(),
    });

    return {
      dateKey,
      requestsCount: nextRequests,
      promptTokens: nextPrompt,
      completionTokens: nextCompletion,
      totalTokens: nextTotal,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function appendAuditLogRecord(
  uid: string,
  action: string,
  resourceType: AuditResourceType,
  resourceId: string,
  summary: string,
): Promise<AuditLogEntry> {
  const id = generateSafeId('log');
  const path = `users/${uid}/auditLogs/${id}`;
  const safeSummary = clampText(summary, LIMITS.AUDIT_SUMMARY_MAX);
  const safeAction = clampText(action, LIMITS.AUDIT_ACTION_MAX);
  const safeRef = resourceId ? sanitizeDocumentId(resourceId) : '';

  try {
    await setDoc(doc(db, 'users', uid, 'auditLogs', id), {
      userId: uid,
      action: safeAction,
      resourceType,
      resourceId: safeRef,
      summary: safeSummary,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    id,
    userId: uid,
    action: safeAction,
    resourceType,
    resourceId: safeRef,
    summary: safeSummary,
    createdAt: new Date().toISOString(),
  };
}
