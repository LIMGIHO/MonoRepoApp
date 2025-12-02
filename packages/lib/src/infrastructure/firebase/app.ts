import { getApps, initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyDoCIRSVL7r4mvW9TgcKgv9Y-RgI1btilo',
  authDomain: 'merblfilter.firebaseapp.com',
  projectId: 'merblfilter',
  appId: '1:293351787524:android:4eee7c2aecc543fc663951',
};

// Keep a single Firebase app/Firestore instance across the app.
let cachedApp: ReturnType<typeof initializeApp> | null = null;

export const getFirebaseApp = () => {
  if (cachedApp) return cachedApp;

  const existing = getApps();
  cachedApp = existing.length ? existing[0] : initializeApp(firebaseConfig);
  return cachedApp;
};

export const getFirebaseFirestore = () => {
  return getFirestore(getFirebaseApp());
};
