import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { auth, isFirebaseConfigured, firebaseInitError } from '../services/firebase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(isFirebaseConfigured);
  const [authError, setAuthError] = useState(firebaseInitError);
  const [anonBlocked, setAnonBlocked] = useState(false);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthLoading(false);
      return undefined;
    }

    let attemptedAnon = false;

    const unsubscribe = onAuthStateChanged(
      auth,
      async (firebaseUser) => {
        if (firebaseUser) {
          setUser(firebaseUser);
          setAnonBlocked(false);
          setAuthLoading(false);
          return;
        }

        // Automatically sign in anonymously so the dashboard opens directly without a login wall
        // while still satisfying authenticated Firestore security rules.
        if (!attemptedAnon) {
          attemptedAnon = true;
          try {
            await signInAnonymously(auth);
            return;
          } catch (err) {
            if (err?.code === 'auth/admin-restricted-operation' || err?.code === 'auth/operation-not-allowed') {
              setAnonBlocked(true);
              setAuthError(
                'Anonymous Auth is disabled in Firebase Console. Enable Anonymous sign-in (or sign in from Settings) to enable automatic cloud sync.'
              );
            } else {
              setAuthError(err?.message || 'Firebase auto-authentication failed.');
            }
          }
        }
        setUser(null);
        setAuthLoading(false);
      },
      (err) => {
        setAuthError(err?.message || 'Firebase authentication listener error.');
        setAuthLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  const signInWithEmail = async (email, password) => {
    if (!isFirebaseConfigured || !auth) {
      throw new Error('Firebase is not configured. Add VITE_FIREBASE_* keys to .env.');
    }
    setAuthError(null);
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    return cred.user;
  };

  const registerWithEmail = async (email, password, displayName) => {
    if (!isFirebaseConfigured || !auth) {
      throw new Error('Firebase is not configured. Add VITE_FIREBASE_* keys to .env.');
    }
    setAuthError(null);
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (displayName?.trim()) {
      await updateProfile(cred.user, { displayName: displayName.trim() });
    }
    return cred.user;
  };

  const signInWithGoogle = async () => {
    if (!isFirebaseConfigured || !auth) {
      throw new Error('Firebase is not configured. Add VITE_FIREBASE_* keys to .env.');
    }
    setAuthError(null);
    const provider = new GoogleAuthProvider();
    const cred = await signInWithPopup(auth, provider);
    return cred.user;
  };

  const logout = async () => {
    if (auth && user) {
      await signOut(auth);
    }
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authLoading,
        authError,
        anonBlocked,
        isFirebaseConfigured,
        signInWithEmail,
        registerWithEmail,
        signInWithGoogle,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
