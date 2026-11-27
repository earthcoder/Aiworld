import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  setDoc,
  getDoc,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { HomeZone } from './game/types';

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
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
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export async function signInWithGoogleAccount(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export function subscribeToAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function syncPlayerRecordsToFirestore(
  user: User,
  opts?: { survivorName?: string; tunicColor?: string }
): Promise<void> {
  const nowIso = new Date().toISOString();
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Traveler').slice(0, 48);
  const tunicColor =
    opts?.tunicColor && /^#[0-9a-fA-F]{6}$/.test(opts.tunicColor) ? opts.tunicColor : '#39637a';

  // 1. Public non-PII profile (/playerProfiles/{uid})
  const profilePath = `playerProfiles/${user.uid}`;
  try {
    const profileRef = doc(db, 'playerProfiles', user.uid);
    const existing = await getDoc(profileRef);
    const createdAt =
      existing.exists() && typeof existing.data().createdAt === 'string'
        ? existing.data().createdAt
        : nowIso;
    const payload: Record<string, string> = {
      uid: user.uid,
      displayName,
      tunicColor,
      createdAt,
      updatedAt: nowIso,
    };
    if (opts?.survivorName && opts.survivorName.trim().length > 0) {
      payload.survivorName = opts.survivorName.trim().slice(0, 32);
    } else if (existing.exists() && typeof existing.data().survivorName === 'string') {
      payload.survivorName = existing.data().survivorName;
    }
    await setDoc(profileRef, payload, { merge: false });
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, profilePath);
    } catch {
      // Non-fatal so live WebSocket gameplay continues cleanly
    }
  }

  // 2. Owner-only private email record (/playerPrivate/{uid})
  if (user.email) {
    const privatePath = `playerPrivate/${user.uid}`;
    try {
      await setDoc(
        doc(db, 'playerPrivate', user.uid),
        {
          uid: user.uid,
          email: user.email,
          updatedAt: nowIso,
        },
        { merge: false }
      );
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, privatePath);
      } catch {
        // Non-fatal
      }
    }
  }
}

export async function mirrorHomeZoneToFirestore(user: User, zone: HomeZone): Promise<void> {
  if (zone.ownerUid !== user.uid) return;
  const zonePath = `worldZones/${user.uid}`;
  const nowIso = new Date().toISOString();
  try {
    const ref = doc(db, 'worldZones', user.uid);
    const existing = await getDoc(ref);
    const createdAt =
      existing.exists() && typeof existing.data().createdAt === 'string'
        ? existing.data().createdAt
        : new Date(zone.createdAt || Date.now()).toISOString();
    await setDoc(
      ref,
      {
        id: user.uid,
        ownerUid: user.uid,
        ownerName: zone.ownerName.slice(0, 48),
        label: zone.label.slice(0, 40),
        color: /^#[0-9a-fA-F]{6}$/.test(zone.color) ? zone.color : '#e5a94c',
        x: Math.max(-32, Math.min(32, zone.x)),
        z: Math.max(-32, Math.min(32, zone.z)),
        radius: Math.max(6, Math.min(15, zone.radius)),
        createdAt,
        updatedAt: nowIso,
      },
      { merge: false }
    );
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, zonePath);
    } catch {
      // Non-fatal mirror
    }
  }
}
