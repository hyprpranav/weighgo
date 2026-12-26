import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// Public Firebase Web SDK client configuration (safe for frontend; access is enforced by firestore.rules).
// Environment variables (VITE_FIREBASE_*) override these defaults when provided.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyCwHD3_6JoVZ4q41M-S5Zk1Csp7G1jHdIw',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'weighgo.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'weighgo',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'weighgo.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '584902851116',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:584902851116:web:b0faea5bdf81e817eb2f89',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId
);

let app = null;
let auth = null;
let db = null;
let firebaseInitError = null;

if (isFirebaseConfigured) {
  try {
    app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
  } catch (err) {
    firebaseInitError = err?.message || 'Failed to initialize Firebase SDK.';
  }
}

export { app, auth, db, firebaseConfig, firebaseInitError };
