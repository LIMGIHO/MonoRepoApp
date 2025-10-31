import { getApps, initializeApp } from 'firebase/app';
import { addDoc, collection, getFirestore, serverTimestamp } from 'firebase/firestore';
import { Platform } from 'react-native';

import type {
  SupportTicketPayload,
  SupportTicketRepository,
} from '../../domain/support/types';

const firebaseConfig = {
  apiKey: 'AIzaSyDoCIRSVL7r4mvW9TgcKgv9Y-RgI1btilo',
  authDomain: 'merblfilter.firebaseapp.com',
  projectId: 'merblfilter',
  appId: '1:293351787524:android:4eee7c2aecc543fc663951',
};

const firebaseApp = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const firestore = getFirestore(firebaseApp);

async function save(payload: SupportTicketPayload) {
  const docRef = await addDoc(collection(firestore, 'tickets'), {
    email: payload.email.trim(),
    content: payload.content.trim(),
    appName: payload.appName ?? null,
    appVersion: payload.appVersion ?? null,
    platform: Platform.OS,
    createdAt: serverTimestamp(),
  });

  return docRef.id;
}

export const firebaseSupportRepository: SupportTicketRepository = {
  save,
};

export async function saveSupportTicket(payload: SupportTicketPayload) {
  return firebaseSupportRepository.save(payload);
}
