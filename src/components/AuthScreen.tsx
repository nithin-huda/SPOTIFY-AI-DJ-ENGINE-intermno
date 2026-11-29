import { useState, type FormEvent } from 'react';
import { ArrowRight, Disc3, Lock, Mail, User } from 'lucide-react';
import { TRACK_CATALOG } from '../data/catalog';
import type { AuthSessionResponse } from '../types/dj';

interface AuthScreenProps {
  onAuthenticated: (auth: AuthSessionResponse) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('demo@aidj.studio');
  const [password, setPassword] = useState('spotify-dj-2026');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const featuredArt = [
    TRACK_CATALOG[0],
    TRACK_CATALOG[2],
    TRACK_CATALOG[3],
    TRACK_CATALOG[5],
  ];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter your email address and password.');
      return;
    }
    if (mode === 'register' && displayName.trim().length < 2) {
      setError('Please enter a display name of at least 2 characters.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'register'
          ? { displayName: displayName.trim(), email: trimmedEmail, password }
          : { email: trimmedEmail, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as Partial<AuthSessionResponse> & { error?: string };
      if (!res.ok || !data.token || !data.user) {
        setError(data.error ?? 'Authentication failed. Please check your credentials.');
        return;
      }
      onAuthenticated({ token: data.token, user: data.user });
    } catch {
      setError('Network error while connecting to authentication server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/demo', { method: 'POST' });
      const data = (await res.json()) as Partial<AuthSessionResponse> & { error?: string };
      if (!res.ok || !data.token || !data.user) {
        setError(data.error ?? 'Demo login failed.');
        return;
      }
      onAuthenticated({ token: data.token, user: data.user });
    } catch {
      setError('Network error while opening demo studio session.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0D10] text-[#F4F6F8] flex flex-col">
      {/* Top Bar */}
      <header className="h-16 px-6 lg:px-10 border-b border-white/[0.07] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[#1DB954] text-[#07120B] flex items-center justify-center shrink-0">
            <Disc3 className="w-4 h-4" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
            Spotify AI DJ
          </span>
        </div>
        <button
          type="button"
          onClick={() => void handleDemoLogin()}
          disabled={submitting}
          className="px-4 py-2 rounded-lg bg-[#1A1F27] hover:bg-[#232A35] border border-white/10 text-xs font-medium text-[#F4F6F8] transition-colors whitespace-nowrap shrink-0"
        >
          Instant Demo Session
        </button>
      </header>

      {/* Main Split Auth Layout */}
      <main className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-2 gap-10 items-stretch">
          {/* Left Editorial Showcase */}
          <div className="hidden lg:flex flex-col justify-between rounded-2xl bg-[#12151A] border border-white/[0.08] p-8">
            <div className="space-y-4">
              <p className="text-xs font-medium text-[#1DB954]">
                Real-Time Queue & Acoustic Intelligence
              </p>
              <h1 className="font-display text-4xl font-bold tracking-tight text-[#F4F6F8] leading-tight">
                Your music library, mixed in real time.
              </h1>
              <p className="text-sm leading-relaxed text-[#9BA3B0] max-w-md">
                Sign in to sync your liked songs, listening history, harmonic BPM preferences,
                and personalized AI DJ queues across live sessions.
              </p>
            </div>

            {/* 2x2 Album Art Grid */}
            <div className="grid grid-cols-2 gap-3 my-6">
              {featuredArt.map((track) => (
                <div
                  key={track.id}
                  className="rounded-lg overflow-hidden bg-[#0E1115] border border-white/[0.07] flex items-center gap-3 p-2.5"
                >
                  <img
                    src={track.coverUrl}
                    alt={`${track.title} cover art`}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#F4F6F8] truncate">
                      {track.title}
                    </div>
                    <div className="text-[11px] text-[#8B94A3] truncate">
                      {track.artist} · {track.bpm} BPM
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-white/[0.07] grid grid-cols-3 gap-4 text-xs">
              <div>
                <div className="font-mono text-base font-semibold tabular-nums text-[#F4F6F8]">
                  SQLite DB
                </div>
                <div className="text-[#8B94A3] mt-0.5">Instant local profile & mixes</div>
              </div>
              <div>
                <div className="font-mono text-base font-semibold tabular-nums text-[#F4F6F8]">
                  Voice + Web
                </div>
                <div className="text-[#8B94A3] mt-0.5">Mic requests & live search</div>
              </div>
              <div>
                <div className="font-mono text-base font-semibold tabular-nums text-[#F4F6F8]">
                  Web Audio
                </div>
                <div className="text-[#8B94A3] mt-0.5">Playable synth & 3-band EQ</div>
              </div>
            </div>
          </div>

          {/* Right Spotify-Style Auth Card */}
          <div className="rounded-2xl bg-[#12151A] border border-white/[0.08] p-6 sm:p-8 flex flex-col justify-center">
            <div className="space-y-2 mb-6">
              <h2 className="font-display text-2xl font-bold text-[#F4F6F8]">
                {mode === 'login' ? 'Log in to Spotify AI DJ' : 'Create your studio account'}
              </h2>
              <p className="text-xs text-[#8B94A3]">
                {mode === 'login'
                  ? 'Access your saved library, liked songs, listening history, and acoustic preferences.'
                  : 'Set up your profile to unlock personalized smart queues and listening history.'}
              </p>
            </div>

            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0B0D10] border border-white/[0.07] mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  mode === 'login'
                    ? 'bg-[#1DB954] text-[#07120B]'
                    : 'text-[#9BA3B0] hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setEmail('');
                  setPassword('');
                  setError(null);
                }}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  mode === 'register'
                    ? 'bg-[#1DB954] text-[#07120B]'
                    : 'text-[#9BA3B0] hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-display-name" className="block text-xs font-medium text-[#CBD2DC]">
                    Display Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#737C8A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-display-name"
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g., Maya Chen"
                      className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#0B0D10] border border-white/12 text-sm text-[#F4F6F8] placeholder:text-[#6B7482] focus:outline-none focus:border-[#1DB954]"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="block text-xs font-medium text-[#CBD2DC]">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#737C8A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@studio.fm"
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#0B0D10] border border-white/12 text-sm text-[#F4F6F8] placeholder:text-[#6B7482] focus:outline-none focus:border-[#1DB954]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="auth-password" className="block text-xs font-medium text-[#CBD2DC]">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#737C8A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-password"
                    type="password"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#0B0D10] border border-white/12 text-sm text-[#F4F6F8] placeholder:text-[#6B7482] focus:outline-none focus:border-[#1DB954]"
                  />
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg px-3 py-2"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-lg bg-[#1DB954] hover:bg-[#1ED760] text-[#07120B] text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span>
                  {submitting
                    ? 'Authenticating...'
                    : mode === 'login'
                      ? 'Log In'
                      : 'Create Account & Enter Studio'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="my-5 flex items-center gap-3 text-xs text-[#6B7482]">
              <div className="h-px flex-1 bg-white/[0.08]" />
              <span>or</span>
              <div className="h-px flex-1 bg-white/[0.08]" />
            </div>

            <button
              type="button"
              onClick={() => void handleDemoLogin()}
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#1A1F27] hover:bg-[#232A35] border border-white/10 text-sm font-medium text-[#F4F6F8] transition-colors disabled:opacity-50"
            >
              Continue as Demo Listener (Alex Rivera)
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
