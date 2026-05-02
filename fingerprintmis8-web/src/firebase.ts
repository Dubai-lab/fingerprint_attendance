import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';

const firebaseConfig = {
  apiKey: 'AIzaSyCxs7rl0SbqPr3JhycIObVJmRkJfxsuK_U',
  appId: '1:576307212775:web:76fc6707ef5a4fa88c4d42',
  messagingSenderId: '576307212775',
  projectId: 'fingerprintmis8',
  authDomain: 'fingerprintmis8.firebaseapp.com',
  storageBucket: 'fingerprintmis8.firebasestorage.app',
  measurementId: 'G-P3CGLM8Y64',
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const functions = getFunctions(app);

export default app;
