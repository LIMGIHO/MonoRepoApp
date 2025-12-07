import { firebase } from '@packages/lib';
import { firebaseConfig } from './config/firebaseConfig';

// Initialize Firebase as early as possible
firebase.initializeFirebase(firebaseConfig);
