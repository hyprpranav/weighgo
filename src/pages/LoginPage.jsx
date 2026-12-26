import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Cable, Lock, Scale, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const navigate = useNavigate();
  const {
    signInWithEmail,
    registerWithEmail,
    signInWithGoogle,
    enterLocalHardwareMode,
    isFirebaseConfigured,
    authError,
  } = useAuth();

  const [isSignUp, setIsSignUp] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      if (isSignUp) {
        await registerWithEmail(email, password, displayName);
      } else {
        await signInWithEmail(email, password);
      }
      navigate('/serial-manager');
    } catch (err) {
      setFormError(err?.message || 'Authentication failed. Check your credentials and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setFormError('');
    setSubmitting(true);
    try {
      await signInWithGoogle();
      navigate('/serial-manager');
    } catch (err) {
      setFormError(err?.message || 'Google sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLocalHardwareMode = () => {
    enterLocalHardwareMode();
    navigate('/serial-manager');
  };

  return (
    <div className="min-h-screen bg-[#F3F5F4] flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        {/* WEIGHGO Identity Header */}
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-lg bg-[#0F3D2E] text-white">
            <Scale className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F3D2E]">
            WEIGHGO
          </h1>
          <p className="mt-1 text-sm font-medium text-[#4B5563]">
            Smart Weighbridge Communication &amp; Monitoring System
          </p>
        </div>

        <div className="wg-card p-6 sm:p-8 shadow-xs">
          <h2 className="text-lg font-semibold text-[#111827]">
            {isSignUp ? 'Create Operator Account' : 'Operator Sign In'}
          </h2>
          <p className="mt-1 text-xs text-[#4B5563]">
            Sign in with Firebase Authentication to sync weighbridge tickets, hardware readings, and device diagnostics logs.
          </p>

          {!isFirebaseConfigured && (
            <div role="status" className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
              <strong>Firebase Environment Not Configured:</strong> Set <code>VITE_FIREBASE_*</code> variables in <code>.env</code> or Vercel settings to enable cloud login and Firestore sync. You can still test physical serial hardware below.
            </div>
          )}

          {(formError || authError) && (
            <div role="alert" className="mt-4 flex items-start gap-2 rounded-md border border-red-300 bg-red-50 p-3 text-xs text-red-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
              <span>{formError || authError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {isSignUp && (
              <div>
                <label htmlFor="operator-name" className="block text-sm font-medium text-[#111827]">
                  Operator Name
                </label>
                <input
                  id="operator-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  minLength={2}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="mt-1 block w-full min-h-[44px] rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-base"
                  placeholder="e.g. Weighbridge Operator"
                />
              </div>
            )}

            <div>
              <label htmlFor="operator-email" className="block text-sm font-medium text-[#111827]">
                Email Address
              </label>
              <input
                id="operator-email"
                name="email"
                type="email"
                autoComplete="username"
                autocorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 block w-full min-h-[44px] rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-base"
                placeholder="operator@college.edu"
              />
            </div>

            <div>
              <label htmlFor="operator-password" className="block text-sm font-medium text-[#111827]">
                Password
              </label>
              <input
                id="operator-password"
                name="password"
                type="password"
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                minLength={6}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 block w-full min-h-[44px] rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-base"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !isFirebaseConfigured}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-[#0F3D2E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#14532D] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Authenticating...' : isSignUp ? 'Create Account' : 'Sign In to WEIGHGO'}
            </button>
          </form>

          {isFirebaseConfigured && (
            <div className="mt-3">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={submitting}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md border border-[#D7DEDA] bg-white px-4 py-2 text-sm font-semibold text-[#111827] hover:bg-[#F3F5F4] disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4 text-[#0F3D2E]" aria-hidden="true" />
                Sign In with Google
              </button>
            </div>
          )}

          <div className="mt-4 flex items-center justify-between text-xs text-[#4B5563]">
            <button
              type="button"
              onClick={() => {
                setIsSignUp((v) => !v);
                setFormError('');
              }}
              className="font-semibold text-[#0F3D2E] underline-offset-2 hover:underline"
            >
              {isSignUp ? 'Already have an operator account? Sign In' : 'Register new operator account'}
            </button>
          </div>

          <div className="mt-6 border-t border-[#E5E7EB] pt-5">
            <p className="mb-2 text-xs font-medium text-[#4B5563]">
              Hardware Testing on College Windows PC (Serial Device Manager):
            </p>
            <button
              type="button"
              onClick={handleLocalHardwareMode}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md border border-[#0F3D2E] bg-[#F2F8F5] px-4 py-2.5 text-sm font-semibold text-[#0F3D2E] hover:bg-[#E6F2EC]"
            >
              <Cable className="h-4 w-4" aria-hidden="true" />
              Continue to Serial Device Manager (Local Mode)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
