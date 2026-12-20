# Aether AI — Firestore Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections belongs strictly to `userId` (`request.auth.uid == userId`), and all writes require `request.auth.token.email_verified == true`.
2. PII (`email`, profile metadata) lives solely inside `/users/{userId}` and can only be read by its owner.
3. Messages under `/users/{userId}/chats/{chatId}/messages/{messageId}` require the parent chat document to exist (`exists(...)`) and belong to `userId`, with `chatId` matching the path parameter.
4. `createdAt` is immutable and strictly equals `request.time` on creation; `updatedAt` equals `request.time` on create and update.
5. `auditLogs` are append-only: clients may `create`, `get`, and `list` their own logs, never `update` or `delete` them.
6. Client-created subscription records are locked to `plan == 'free'` to prevent unauthorized billing escalation; plan changes require a verified billing webhook/backend.
7. Every document ID matches `^[a-zA-Z0-9_\-]+$` with length <= 128; every string and integer field enforces strict type and size bounds.

## 2. The "Dirty Dozen" Attack Payloads
1. **Cross-user profile read**: Authenticated user A attempts `get /users/userB`. → `PERMISSION_DENIED`.
2. **Identity spoofing on chat create**: User A creates `/users/userA/chats/c1` with `userId: "userB"`. → `PERMISSION_DENIED`.
3. **Unverified email write**: User with `email_verified: false` creates a project. → `PERMISSION_DENIED`.
4. **Ghost/shadow field injection**: Create chat containing extra key `isAdmin: true`. → `PERMISSION_DENIED`.
5. **Orphaned message write**: Create message inside a nonexistent `/users/userA/chats/ghost/messages/m1`. → `PERMISSION_DENIED`.
6. **ID poisoning**: Create project at `/users/userA/projects/<200-char invalid ID!>`. → `PERMISSION_DENIED`.
7. **Timestamp forgery**: Create chat with client-supplied `createdAt: 2020-01-01T00:00:00Z`. → `PERMISSION_DENIED`.
8. **Immutable field tampering**: Update chat modifying `createdAt` or `userId`. → `PERMISSION_DENIED`.
9. **Audit log deletion/tampering**: Update or delete `/users/userA/auditLogs/log1`. → `PERMISSION_DENIED`.
10. **Billing self-escalation**: Create or update `/users/userA/subscription/current` with `plan: "enterprise"`. → `PERMISSION_DENIED`.
11. **Oversized payload poisoning**: Create file with `excerpt` exceeding 32,000 characters or `sizeBytes` negative. → `PERMISSION_DENIED`.
12. **Blanket list scraping**: Query `/users` or another user's `/users/userB/chats`. → `PERMISSION_DENIED`.
