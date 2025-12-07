import { getApps, initializeApp, FirebaseApp, FirebaseOptions } from 'firebase/app';
import { getFirestore, Firestore } from 'firebase/firestore';

// Keep a single Firebase app/Firestore instance across the app.
let cachedApp: FirebaseApp | null = null;

/**
 * Initializes the Firebase app with the provided configuration.
 * This should be called at the entry point of the specific application.
 */
export const initializeFirebase = (config: FirebaseOptions): FirebaseApp => {
  if (cachedApp) return cachedApp;

  const existing = getApps();
  cachedApp = existing.length ? existing[0] : initializeApp(config);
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
