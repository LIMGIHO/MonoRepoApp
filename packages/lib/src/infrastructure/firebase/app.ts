import { getApps, initializeApp, FirebaseApp, FirebaseOptions } from 'firebase/app';
import { getFirestore, Firestore } from 'firebase/firestore';
import {
  getAuth,
  initializeAuth,
  Auth,
  GoogleAuthProvider,
  signInWithCredential,
  signInAnonymously,
  signOut,
  UserCredential,
} from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
export { GoogleAuthProvider } from 'firebase/auth';

// getReactNativePersistence is not available in Firebase JS SDK v12 typings; require lazily if present.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let getReactNativePersistence: ((storage: typeof AsyncStorage) => any) | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  getReactNativePersistence = require('firebase/auth/react-native').getReactNativePersistence;
} catch {
  getReactNativePersistence = null;
}

// Keep a single Firebase app/Firestore instance across the app.
let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;

/**
 * Initializes the Firebase app with the provided configuration.
 * This should be called at the entry point of the specific application.
 */
export const initializeFirebase = (config: FirebaseOptions): FirebaseApp => {
  if (cachedApp) return cachedApp;

  const existing = getApps();
  cachedApp = existing.length ? existing[0] : initializeApp(config);

  // Ensure Auth is initialized with persistent storage on React Native.
  if (!cachedAuth) {
    try {
      cachedAuth = initializeAuth(
        cachedApp,
        getReactNativePersistence
          ? { persistence: getReactNativePersistence(AsyncStorage) }
          : undefined
      );
    } catch {
      // initializeAuth throws if an auth instance already exists; fall back to the default getter.
      cachedAuth = getAuth(cachedApp);
    }
  }
  return cachedApp;
};

export const getFirebaseApp = (): FirebaseApp => {
  if (cachedApp) return cachedApp;

  const existing = getApps();
  if (existing.length) {
    cachedApp = existing[0];
    return cachedApp;
  }

  throw new Error("Firebase app has not been initialized. Call initializeFirebase(config) first.");
};

export const getFirebaseFirestore = (): Firestore => {
  return getFirestore(getFirebaseApp());
};

export const getFirebaseAuth = (): Auth => {
  if (cachedAuth) return cachedAuth;
  cachedAuth = getAuth(getFirebaseApp());
  return cachedAuth;
};

// Re-export frequently used auth helpers so apps don't import firebase/auth directly.
export const getGoogleAuthProvider = () => new GoogleAuthProvider();
export const firebaseSignInWithCredential = (credential: Parameters<typeof signInWithCredential>[1]): Promise<UserCredential> =>
  signInWithCredential(getFirebaseAuth(), credential);
export const firebaseSignInAnonymously = (): Promise<UserCredential> => signInAnonymously(getFirebaseAuth());
export const firebaseSignOut = (): Promise<void> => signOut(getFirebaseAuth());
