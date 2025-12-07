import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { Platform } from 'react-native';

import type {
  SupportTicketPayload,
  SupportTicketRepository,
} from '../../domain/support/types';
import { getFirebaseFirestore } from '../firebase/app';

async function save(payload: SupportTicketPayload) {
  const firestore = getFirebaseFirestore();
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
