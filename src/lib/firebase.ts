import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseExampleConfig from '../../firebase-applet-config.example.json';

type FirebaseAppletConfig = typeof firebaseExampleConfig;

const localConfigModules = import.meta.glob('../../firebase-applet-config.json', {
  eager: true,
  import: 'default',
}) as Record<string, FirebaseAppletConfig>;

const localConfig = Object.values(localConfigModules)[0];

function isValidProjectId(projectId?: string): boolean {
  return Boolean(
    projectId &&
      projectId !== 'YOUR_FIREBASE_PROJECT_ID' &&
      projectId !== 'remixed-project-id',
  );
}

export const isFirebaseConfigured = Boolean(localConfig && isValidProjectId(localConfig.projectId));
const firebaseConfig: FirebaseAppletConfig = isFirebaseConfigured
  ? localConfig
  : firebaseExampleConfig;

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isFirestoreQuotaError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.toLowerCase().includes('quota exceeded') ||
    message.toLowerCase().includes('resource-exhausted')
  );
}

let connectionTested = false;

export async function testConnection(): Promise<void> {
  if (!isFirebaseConfigured || connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function signInWithGoogle(): Promise<User> {
  if (!isFirebaseConfigured) {
    throw new Error(
      'Firebase is not configured yet. Copy firebase-applet-config.example.json to firebase-applet-config.json.',
    );
  }
  const result = await signInWithPopup(auth, googleAuthProvider);
  return result.user;
}

export async function logOut(): Promise<void> {
  if (!isFirebaseConfigured) return;
  await signOut(auth);
}

export async function getOptionalIdToken(): Promise<string | null> {
  if (!isFirebaseConfigured) return null;
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken();
  } catch {
    return null;
  }
}
