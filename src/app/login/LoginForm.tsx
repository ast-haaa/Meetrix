'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Lock, Mail, User, Zap } from 'lucide-react';
import { MeetrixLogo } from '@/components/brand/MeetrixLogo';

export default function LoginForm({ initialMode }: { initialMode: 'signin' | 'signup' }) {
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'forgot'>(initialMode);
  const [name, setName]       = useState('');
  const [email, setEmail]     = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccessMessage('');

    if (authMode === 'forgot') {
      setTimeout(() => {
        setLoading(false);
        setSuccessMessage(`If an account exists for ${email || 'that email'}, a reset link will be sent shortly.`);
      }, 600);
      return;
    }

    // Client-side validation before hitting the network
    if (authMode === 'signup' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      setLoading(false);
      return;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30_000);

      let res: Response;
      try {
        res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim().toLowerCase(), password, name: name.trim() || undefined, mode: authMode }),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }

      // Handle non-JSON or network-level errors
      const contentType = res.headers.get('content-type') ?? '';
      const data = contentType.includes('application/json')
        ? await res.json()
        : { error: 'Unexpected server response. Please try again.' };

      if (res.status === 503) {
        throw new Error('Authentication service is temporarily unavailable. Please try again in a moment.');
      }
      if (res.status === 409) {
        throw new Error(data.error || 'An account with this email already exists. Try signing in instead.');
      }
      if (res.status === 403) {
        throw new Error(data.error || 'This account is not permitted to sign in.');
      }
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Invalid email or password.');
      }

      window.location.href = data.redirectUrl || '/dashboard';
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setError('The request timed out. Check your connection and try again.');
      } else if (err instanceof TypeError && err.message.toLowerCase().includes('fetch')) {
        setError('Could not reach the server. Check your internet connection.');
      } else {
        setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
      }
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0D17] text-[#F8FAFC] flex flex-col justify-between selection:bg-[#6366F1]/20 selection:text-[#818CF8] relative overflow-hidden">
      {/* Background Radial Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[650px] h-[450px] bg-[#6366F1]/10 rounded-full blur-[130px] pointer-events-none" />

      {/* Top Header Panel */}
      <div className="p-6 max-w-7xl mx-auto w-full z-20 flex items-center justify-between">
        <Link href="/">
          <MeetrixLogo size="md" variant="light" />
        </Link>

      </div>

      {/* Main Login Card Container */}
      <div className="flex-1 flex items-center justify-center p-6 relative z-20">
        <div className="w-full max-w-md nocturne-card rounded-2xl p-8 shadow-2xl relative space-y-6 border border-[#1D2238]">
          {/* Header Title */}
          <div className="space-y-2 text-center">
            <h2 className="text-3xl font-sans font-extrabold text-[#F8FAFC]">
              {authMode === 'forgot'
                ? 'Reset Password'
                : authMode === 'signin'
                ? 'Welcome to Meetrix'
                : 'Create Meetrix Account'}
            </h2>
            <p className="text-xs font-sans text-[#94A3B8]">
              {authMode === 'forgot'
                ? 'Enter your work email to receive a password reset code.'
                : authMode === 'signin'
                ? 'Sign in to access your team decision audit trail and owner index.'
                : 'Get started with autonomous meeting decision tracking in seconds.'}
            </p>
          </div>

          {/* Mode Switcher Pill Bar */}
          {authMode !== 'forgot' && (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F1F3FA]/5 border border-[#1D2238]">
              <button
                onClick={() => setAuthMode('signin')}
                className={`py-2 rounded-lg text-xs font-sans transition ${
                  authMode === 'signin'
                    ? 'bg-white/10 text-white font-bold shadow-sm'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                Sign In
              </button>
              <button
                onClick={() => setAuthMode('signup')}
                className={`py-2 rounded-lg text-xs font-sans transition ${
                  authMode === 'signup'
                    ? 'bg-[#6366F1] text-white font-bold shadow-sm'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-mono">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-mono font-bold">
              {successMessage}
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleLogin} className="space-y-4 font-sans text-xs">

            {/* Full Name – signup only */}
            {authMode === 'signup' && (
              <div className="space-y-1.5">
                <label className="text-[#94A3B8] font-medium">Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Alex Rivera"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-[#0B0D17] border border-[#1D2238] rounded-xl pl-10 pr-4 py-3 text-xs text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none focus:border-[#818CF8] transition"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[#94A3B8] font-medium">Work Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-[#0B0D17] border border-[#1D2238] rounded-xl pl-10 pr-4 py-3 text-xs text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none focus:border-[#818CF8] transition"
                />
              </div>
            </div>

            {authMode !== 'forgot' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[#94A3B8] font-medium">Password</label>
                  <button
                    type="button"
                    onClick={() => { setAuthMode('forgot'); setError(''); setSuccessMessage(''); }}
                    className="text-[11px] text-[#818CF8] hover:underline font-medium"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-[#0B0D17] border border-[#1D2238] rounded-xl pl-10 pr-4 py-3 text-xs text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none focus:border-[#818CF8] transition"
                  />
                </div>
              </div>
            )}

            {/* Submit button */}
            {authMode === 'signup' ? (
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-xl bg-[#6366F1] hover:bg-[#4F51D8] active:bg-[#4347C4] text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 disabled:opacity-60"
              >
                <span>{loading ? 'Creating account...' : 'Create Free Account'}</span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            ) : (
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-xl btn-iris-glow font-bold text-xs transition flex items-center justify-center space-x-2 pt-3"
              >
                <span>
                  {loading
                    ? 'Processing...'
                    : authMode === 'forgot'
                    ? 'Send Reset Link'
                    : 'Sign In'}
                </span>
                <Zap className="w-4 h-4" />
              </button>
            )}

            {authMode === 'forgot' && (
              <button
                type="button"
                onClick={() => setAuthMode('signin')}
                className="w-full text-center text-xs text-[#94A3B8] hover:text-white transition pt-2"
              >
                Back to Sign In
              </button>
            )}
          </form>

          <div className="pt-2 text-center text-xs text-[#94A3B8]">
            <span>Need an enterprise workspace? </span>
            <Link href="/" className="text-[#818CF8] font-semibold hover:underline">
              Contact Sales
            </Link>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="p-6 text-center text-xs font-mono text-[#94A3B8] z-20">
        © 2026 Meetrix AI Inc. Secure Workspace Auth.
      </div>
    </div>
  );
}
