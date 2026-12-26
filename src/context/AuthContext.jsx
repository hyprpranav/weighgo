import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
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
  const [localModeOnly, setLocalModeOnly] = useState(() => {
    return sessionStorage.getItem('weighgo_local_mode') === 'true';
  });

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthLoading(false);
      return undefined;
    }

    const unsubscribe = onAuthStateChanged(
      auth,
      (firebaseUser) => {
        setUser(firebaseUser);
        if (firebaseUser) {
          setLocalModeOnly(false);
          sessionStorage.removeItem('weighgo_local_mode');
        }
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
    sessionStorage.removeItem('weighgo_local_mode');
    setLocalModeOnly(false);
    if (auth && user) {
      await signOut(auth);
    }
    setUser(null);
  };

  const enterLocalHardwareMode = () => {
    sessionStorage.setItem('weighgo_local_mode', 'true');
    setLocalModeOnly(true);
  };

  const exitLocalHardwareMode = () => {
    sessionStorage.removeItem('weighgo_local_mode');
    setLocalModeOnly(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authLoading,
        authError,
        isFirebaseConfigured,
        localModeOnly,
        isAuthenticatedOrLocal: Boolean(user) || localModeOnly,
        signInWithEmail,
        registerWithEmail,
        signInWithGoogle,
        logout,
        enterLocalHardwareMode,
        exitLocalHardwareMode,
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
