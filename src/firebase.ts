import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  getAuth,
  onAuthStateChanged,
  signInAnonymously,
  signOut,
  User,
} from 'firebase/auth';
import {
  deleteDoc,
  doc,
  Firestore,
  getDoc,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { Language } from './types';

export type SignUpAreaId = 'tnagar' | 'koyambedu' | 'guindy' | 'marina' | 'ennore';

export const SIGNUP_AREAS: ReadonlyArray<{
  id: SignUpAreaId;
  appZoneId: string;
  labelEn: string;
  labelTa: string;
}> = [
  { id: 'tnagar', appZoneId: 't-nagar', labelEn: 'T. Nagar', labelTa: 'தி. நகர்' },
  { id: 'koyambedu', appZoneId: 'koyambedu', labelEn: 'Koyambedu', labelTa: 'கோயம்பேடு' },
  { id: 'guindy', appZoneId: 'guindy', labelEn: 'Guindy', labelTa: 'கிண்டி' },
  { id: 'marina', appZoneId: 'marina', labelEn: 'Marina', labelTa: 'மெரினா' },
  { id: 'ennore', appZoneId: 'ennore', labelEn: 'Ennore', labelTa: 'எண்ணூர்' },
];

export function mapSignUpAreaToAppZone(areaId: SignUpAreaId | string): string {
  const match = SIGNUP_AREAS.find((a) => a.id === areaId);
  return match ? match.appZoneId : 'koyambedu';
}

export function mapAppZoneToSignUpArea(appZoneId: string): SignUpAreaId {
  const match = SIGNUP_AREAS.find((a) => a.appZoneId === appZoneId || a.id === appZoneId);
  return match ? match.id : 'koyambedu';
}

export interface UserProfileDoc {
  name: string;
  phone: string;
  email: string;
  zone: SignUpAreaId;
  lang: Language;
  consent: true;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const ONBOARDING_STORAGE_KEY = 'hg_onboarded_uid';
export const SAVED_LOCATION_STORAGE_KEY = 'hg_saved_location';
export const HEAT_NOTIFY_STORAGE_KEY = 'hg_heat_notify_enabled';

export interface SavedDeviceLocation {
  lat: number;
  lng: number;
  nearestZone: SignUpAreaId;
  savedAt: string;
}

export function getSavedDeviceLocation(): SavedDeviceLocation | null {
  try {
    const raw = localStorage.getItem(SAVED_LOCATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.lat === 'number' &&
      typeof parsed?.lng === 'number' &&
      Number.isFinite(parsed.lat) &&
      Number.isFinite(parsed.lng)
    ) {
      return {
        lat: parsed.lat,
        lng: parsed.lng,
        nearestZone: mapAppZoneToSignUpArea(String(parsed.nearestZone || 'koyambedu')),
        savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function setSavedDeviceLocation(loc: SavedDeviceLocation | null): void {
  try {
    if (!loc) {
      localStorage.removeItem(SAVED_LOCATION_STORAGE_KEY);
    } else {
      localStorage.setItem(SAVED_LOCATION_STORAGE_KEY, JSON.stringify(loc));
    }
  } catch {
    // Ignore storage errors
  }
}

export function getHeatNotifyPreference(): boolean {
  try {
    const raw = localStorage.getItem(HEAT_NOTIFY_STORAGE_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function setHeatNotifyPreference(enabled: boolean): void {
  try {
    localStorage.setItem(HEAT_NOTIFY_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

const firebaseEnvConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY || '').trim(),
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
  projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim(),
  storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '').trim(),
  messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim(),
  appId: (import.meta.env.VITE_FIREBASE_APP_ID || '').trim(),
};

export const isFirebaseConfigured = Boolean(
  firebaseEnvConfig.apiKey &&
    firebaseEnvConfig.authDomain &&
    firebaseEnvConfig.projectId &&
    firebaseEnvConfig.appId
);

const USER_APP_NAME = 'heatguard-users';

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

if (isFirebaseConfigured) {
  const existing = getApps().find((a) => a.name === USER_APP_NAME);
  appInstance = existing || initializeApp(firebaseEnvConfig, USER_APP_NAME);
  authInstance = getAuth(appInstance);
  dbInstance = getFirestore(appInstance);
}

export const app = appInstance;
export const auth = authInstance;
export const db = dbInstance;

function requireFirebase(): { auth: Auth; db: Firestore } {
  if (!authInstance || !dbInstance) {
    throw new Error(
      'Firebase is not configured. Add your VITE_FIREBASE_* values to .env and restart the app.'
    );
  }
  return { auth: authInstance, db: dbInstance };
}

/**
 * Resolves the initial Firebase Auth state and signs the device in anonymously
 * if no user is currently signed in.
 */
export async function ensureAnonymousUser(): Promise<User> {
  const { auth: firebaseAuth } = requireFirebase();

  const existingUser = await new Promise<User | null>((resolve) => {
    const unsub = onAuthStateChanged(firebaseAuth, (user) => {
      unsub();
      resolve(user);
    });
  });

  if (existingUser) {
    return existingUser;
  }

  const cred = await signInAnonymously(firebaseAuth);
  return cred.user;
}

/**
 * Reads ONLY the currently authenticated user's own document at users/{uid}.
 */
export async function getOwnUserProfile(uid: string): Promise<UserProfileDoc | null> {
  const { auth: firebaseAuth, db: firestoreDb } = requireFirebase();
  if (!firebaseAuth.currentUser || firebaseAuth.currentUser.uid !== uid) {
    return null;
  }

  const snap = await getDoc(doc(firestoreDb, 'users', uid));
  if (!snap.exists()) {
    return null;
  }

  const data = snap.data();
  return {
    name: typeof data.name === 'string' ? data.name : '',
    phone: typeof data.phone === 'string' ? data.phone : '',
    email: typeof data.email === 'string' ? data.email : '',
    zone: mapAppZoneToSignUpArea(typeof data.zone === 'string' ? data.zone : 'koyambedu'),
    lang: data.lang === 'ta' ? 'ta' : 'en',
    consent: true,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

/**
 * Creates the signed-in user's profile document at users/{auth.uid}.
 * Never logs phone or email.
 */
export async function saveOwnUserProfile(input: {
  name: string;
  phone: string;
  email: string;
  zone: SignUpAreaId;
  lang: Language;
  consent: true;
}): Promise<{ uid: string; profile: UserProfileDoc }> {
  const user = await ensureAnonymousUser();
  const { db: firestoreDb } = requireFirebase();

  const payload: UserProfileDoc = {
    name: input.name.trim(),
    phone: input.phone,
    email: input.email.trim(),
    zone: input.zone,
    lang: input.lang,
    consent: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(doc(firestoreDb, 'users', user.uid), payload);

  return {
    uid: user.uid,
    profile: {
      name: payload.name,
      phone: payload.phone,
      email: payload.email,
      zone: payload.zone,
      lang: payload.lang,
      consent: true,
    },
  };
}

/**
 * Updates area and language on the signed-in user's own users/{auth.uid} document.
 */
export async function updateOwnUserPreferences(input: {
  zone: SignUpAreaId;
  lang: Language;
}): Promise<void> {
  const { auth: firebaseAuth, db: firestoreDb } = requireFirebase();
  const uid = firebaseAuth.currentUser?.uid;
  if (!uid) {
    throw new Error('Not signed in. Please reload and try again.');
  }

  await updateDoc(doc(firestoreDb, 'users', uid), {
    zone: input.zone,
    lang: input.lang,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Deletes ONLY users/{auth.uid}, signs out Firebase Auth, and clears the local device flag.
 */
export async function deleteOwnUserData(): Promise<void> {
  const { auth: firebaseAuth, db: firestoreDb } = requireFirebase();
  const uid = firebaseAuth.currentUser?.uid;

  if (uid) {
    await deleteDoc(doc(firestoreDb, 'users', uid));
  }

  await signOut(firebaseAuth);
  try {
    localStorage.removeItem(ONBOARDING_STORAGE_KEY);
    localStorage.removeItem(SAVED_LOCATION_STORAGE_KEY);
    localStorage.removeItem(HEAT_NOTIFY_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
