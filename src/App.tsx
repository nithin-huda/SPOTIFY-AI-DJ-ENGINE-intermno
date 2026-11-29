import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, GitMerge, Menu, Radio } from 'lucide-react';
import { DJAudioEngine } from './audio/djAudioEngine';
import { AcousticMatrixView } from './components/AcousticMatrixView';
import { AuthScreen } from './components/AuthScreen';
import { HomeDashboardView } from './components/HomeDashboardView';
import { LikedSongsView } from './components/LikedSongsView';
import { ListeningHistoryView } from './components/ListeningHistoryView';
import { LiveStudioView } from './components/LiveStudioView';
import { ProfilePreferencesView } from './components/ProfilePreferencesView';
import { SearchDiscoveryView } from './components/SearchDiscoveryView';
import { Sidebar, type WorkspaceView } from './components/Sidebar';
import { SongDetailsDrawer } from './components/SongDetailsDrawer';
import { TransitionEngineView } from './components/TransitionEngineView';
import { TransportBar } from './components/TransportBar';
import type {
  AcousticProfile,
  AuthSessionResponse,
  CuratedMix,
  EnergyArc,
  EQSettings,
  SessionState,
  Track,
  UserPreferences,
  UserProfile,
} from './types/dj';

const VIEW_TITLES: Record<WorkspaceView, string> = {
  home: 'Home',
  search: 'Search & Discovery',
  studio: 'AI DJ Live Studio',
  transitions: 'Smart Queue',
  matrix: 'Acoustic Lab',
  liked: 'Liked Songs',
  history: 'Listening History',
  profile: 'Profile & Preferences',
};

export default function App() {
  // Auth token stays strictly in React memory (never persisted to browser storage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [autoStarting, setAutoStarting] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  });

  // Navigation history (Spotify-style back/forward)
  const [navStack, setNavStack] = useState<WorkspaceView[]>(['home']);
  const [navIndex, setNavIndex] = useState(0);
  const activeView = navStack[navIndex] ?? 'home';
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [catalog, setCatalog] = useState<Track[]>([]);
  const [mixes, setMixes] = useState<CuratedMix[]>([]);
  const [session, setSession] = useState<SessionState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [inspectedTrack, setInspectedTrack] = useState<Track | null>(null);

  // Audio playback state
  const audioEngineRef = useRef<DJAudioEngine | null>(null);
  if (!audioEngineRef.current) {
    audioEngineRef.current = new DJAudioEngine();
  }
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(24);
  const [volume, setVolume] = useState(0.72);
  const [eq, setEq] = useState<EQSettings>({
    lowDb: 0,
    midDb: 0,
    highDb: 0,
    filterHz: 18000,
  });

  // Action feedback states
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [optimizing, setOptimizing] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [lastOptimization, setLastOptimization] = useState<{
    avgBefore: number;
    avgAfter: number;
    energyArc: EnergyArc;
  } | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSaveStatus, setProfileSaveStatus] = useState<string | null>(null);
  const [profileSaveError, setProfileSaveError] = useState<string | null>(null);

  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const vibeTimerRef = useRef<number | null>(null);
  const prevTrackIdRef = useRef<string | null>(null);

  const navigateTo = useCallback(
    (view: WorkspaceView) => {
      setProfileSaveStatus(null);
      setNavStack((prev) => {
        if (prev[navIndex] === view) return prev;
        const next = [...prev.slice(0, navIndex + 1), view];
        setNavIndex(next.length - 1);
        return next;
      });
    },
    [navIndex],
  );

  const handleNavBack = useCallback(() => {
    setNavIndex((i) => Math.max(0, i - 1));
  }, []);

  const handleNavForward = useCallback(() => {
    setNavIndex((i) => Math.min(navStack.length - 1, i + 1));
  }, [navStack.length]);

  // Helper that automatically attaches in-memory Bearer token
  const apiFetch = useCallback(
    (url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      if (authToken) {
        headers.set('Authorization', `Bearer ${authToken}`);
      }
      return fetch(url, { ...init, headers });
    },
    [authToken],
  );

  // Support ?autostart=1 for automated test verification
  useEffect(() => {
    if (!autoStarting) return;
    let cancelled = false;
    async function runDemoLogin() {
      try {
        const res = await fetch('/api/auth/demo', { method: 'POST' });
        if (res.ok) {
          const data = (await res.json()) as AuthSessionResponse;
          if (!cancelled) {
            setAuthToken(data.token);
            setUser(data.user);
          }
        }
      } finally {
        if (!cancelled) setAutoStarting(false);
      }
    }
    void runDemoLogin();
    return () => {
      cancelled = true;
    };
  }, [autoStarting]);

  const handleAuthenticated = useCallback((authSession: AuthSessionResponse) => {
    setAuthToken(authSession.token);
    setUser(authSession.user);
    setNavStack(['home']);
    setNavIndex(0);
    setLoadError(null);
  }, []);

  const handleSignOut = useCallback(async () => {
    if (authToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      } catch {
        // Ignore network errors on sign out
      }
    }
    audioEngineRef.current?.pause();
    voiceAudioRef.current?.pause();
    setIsPlaying(false);
    setVoicePlaying(false);
    setAuthToken(null);
    setUser(null);
    setSession(null);
    setInspectedTrack(null);
    setMobileNavOpen(false);
  }, [authToken]);

  // Bootstrap catalog, mixes & user session once authenticated
  useEffect(() => {
    if (!authToken) return;
    let cancelled = false;
    async function bootstrap() {
      try {
        const [catRes, sessRes] = await Promise.all([
          apiFetch('/api/catalog'),
          apiFetch('/api/session'),
        ]);
        if (!catRes.ok || !sessRes.ok) {
          throw new Error('Failed to load Spotify AI DJ Engine state from server.');
        }
        const catJson = (await catRes.json()) as {
          tracks: Track[];
          mixes?: CuratedMix[];
        };
        const sessJson = (await sessRes.json()) as SessionState;
        if (!cancelled) {
          setCatalog(catJson.tracks);
          setMixes(catJson.mixes ?? []);
          setSession(sessJson);
          prevTrackIdRef.current = sessJson.currentTrack.id;
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Unable to connect to DJ Engine.');
        }
      }
    }
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [authToken, apiFetch]);

  // Live SSE real-time recommendation & session stream
  useEffect(() => {
    if (!authToken) return;
    const es = new EventSource('/api/recommendations/stream');
    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);
    es.addEventListener('session', (event) => {
      try {
        const parsed = JSON.parse((event as MessageEvent).data) as {
          session: SessionState;
        };
        if (parsed.session) {
          setSseConnected(true);
          setSession(parsed.session);
        }
      } catch {
        // Ignore malformed frame
      }
    });
    return () => {
      es.close();
      setSseConnected(false);
    };
  }, [authToken]);

  // Sync active track changes to Web Audio engine
  useEffect(() => {
    if (!session) return;
    const engine = audioEngineRef.current;
    if (!engine) return;
    const currentId = session.currentTrack.id;
    if (prevTrackIdRef.current && prevTrackIdRef.current !== currentId) {
      engine.loadTrack(session.currentTrack, true);
      setElapsedSec(0);
      if (isPlaying) {
        engine.start(session.currentTrack);
      }
    } else {
      engine.loadTrack(session.currentTrack, false);
    }
    prevTrackIdRef.current = currentId;
  }, [session?.currentTrack.id, isPlaying]);

  // Cleanup Web Audio on unmount
  useEffect(() => {
    const engine = audioEngineRef.current;
    return () => {
      engine?.dispose();
      voiceAudioRef.current?.pause();
    };
  }, []);

  const handleMixNext = useCallback(async () => {
    try {
      const res = await apiFetch('/api/deck/next', { method: 'POST' });
      if (res.ok) {
        const data = (await res.json()) as SessionState;
        setSession(data);
        setElapsedSec(0);
      }
    } catch {
      // Handled gracefully
    }
  }, [apiFetch]);

  // Playback progress ticker & auto-mix at track end
  useEffect(() => {
    if (!isPlaying || !session) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => {
        if (prev + 1 >= session.currentTrack.durationSec) {
          void handleMixNext();
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying, session?.currentTrack.durationSec, handleMixNext]);

  const handleTogglePlay = useCallback(() => {
    if (!session || !audioEngineRef.current) return;
    if (isPlaying) {
      audioEngineRef.current.pause();
      setIsPlaying(false);
    } else {
      audioEngineRef.current.start(session.currentTrack);
      setIsPlaying(true);
    }
  }, [isPlaying, session]);

  // Spacebar play/pause shortcut outside form inputs
  useEffect(() => {
    if (!authToken) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') {
        return;
      }
      e.preventDefault();
      handleTogglePlay();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authToken, handleTogglePlay]);

  const handlePrevious = useCallback(async () => {
    if (elapsedSec > 8) {
      setElapsedSec(0);
      return;
    }
    const res = await apiFetch('/api/deck/previous', { method: 'POST' });
    if (res.ok) {
      const data = (await res.json()) as SessionState;
      setSession(data);
      setElapsedSec(0);
    }
  }, [elapsedSec, apiFetch]);

  const handlePlayTrack = useCallback(
    async (trackId: string, source: 'deck' | 'queue' | 'search' | 'mix' = 'deck') => {
      const res = await apiFetch('/api/deck/play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackId, source }),
      });
      if (res.ok) {
        const data = (await res.json()) as SessionState;
        setSession(data);
        setElapsedSec(0);
        audioEngineRef.current?.start(data.currentTrack);
        setIsPlaying(true);
      }
    },
    [apiFetch],
  );

  const handlePlayMix = useCallback(
    async (mixId: string) => {
      const res = await apiFetch('/api/mixes/play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mixId }),
      });
      if (res.ok) {
        const data = (await res.json()) as SessionState;
        setSession(data);
        setElapsedSec(0);
        audioEngineRef.current?.start(data.currentTrack);
        setIsPlaying(true);
      }
    },
    [apiFetch],
  );

  const handleToggleFavorite = useCallback(
    async (trackId: string) => {
      const res = await apiFetch('/api/favorites/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackId }),
      });
      if (res.ok) {
        const data = (await res.json()) as { session: SessionState };
        if (data.session) {
          setSession(data.session);
        }
      }
    },
    [apiFetch],
  );

  const handleAddToQueue = useCallback(
    async (trackId: string) => {
      const res = await apiFetch('/api/queue/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackId }),
      });
      if (res.ok) {
        const data = (await res.json()) as SessionState;
        setSession(data);
      }
    },
    [apiFetch],
  );

  const handleRemoveFromQueue = useCallback(
    async (trackId: string) => {
      const res = await apiFetch(`/api/queue/${encodeURIComponent(trackId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        const data = (await res.json()) as SessionState;
        setSession(data);
      }
    },
    [apiFetch],
  );

  const handleReorderQueue = useCallback(
    async (fromIndex: number, toIndex: number) => {
      const res = await apiFetch('/api/queue/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fromIndex, toIndex }),
      });
      if (res.ok) {
        const data = (await res.json()) as SessionState;
        setSession(data);
      }
    },
    [apiFetch],
  );

  const handleOptimizeQueue = useCallback(
    async (arc?: EnergyArc) => {
      setOptimizing(true);
      try {
        const res = await apiFetch('/api/queue/optimize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(arc ? { energyArc: arc } : {}),
        });
        if (res.ok) {
          const data = (await res.json()) as SessionState & {
            optimization?: { avgBefore: number; avgAfter: number; energyArc: EnergyArc };
          };
          setSession(data);
          if (data.optimization) {
            setLastOptimization(data.optimization);
          }
        }
      } finally {
        setOptimizing(false);
      }
    },
    [apiFetch],
  );

  const handleRegenerateQueue = useCallback(async () => {
    setRegenerating(true);
    try {
      const res = await apiFetch('/api/queue/regenerate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ length: 6 }),
      });
      if (res.ok) {
        const data = (await res.json()) as SessionState;
        setSession(data);
      }
    } finally {
      setRegenerating(false);
    }
  }, [apiFetch]);

  const handleUpdateVibe = useCallback(
    (nextProfile: AcousticProfile, nextCrossfade?: number) => {
      setSession((prev) =>
        prev
          ? {
              ...prev,
              profile: nextProfile,
              crossfadeSec: nextCrossfade ?? prev.crossfadeSec,
            }
          : prev,
      );

      if (vibeTimerRef.current !== null) {
        window.clearTimeout(vibeTimerRef.current);
      }
      vibeTimerRef.current = window.setTimeout(async () => {
        const res = await apiFetch('/api/vibe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...nextProfile,
            ...(nextCrossfade !== undefined ? { crossfadeSec: nextCrossfade } : {}),
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as SessionState;
          setSession(data);
        }
      }, 90);
    },
    [apiFetch],
  );

  const handleRefreshStream = useCallback(async () => {
    const res = await apiFetch('/api/recommendations/refresh', { method: 'POST' });
    if (res.ok) {
      const data = (await res.json()) as SessionState;
      setSession(data);
    }
  }, [apiFetch]);

  const handleCuratePrompt = useCallback(
    async (prompt: string) => {
      setAiLoading(true);
      setAiError(null);
      try {
        const res = await apiFetch('/api/dj/curate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt }),
        });
        const data = (await res.json()) as SessionState & { error?: string };
        if (!res.ok) {
          setAiError(data.error ?? 'Unable to reach AI DJ curation engine.');
          return;
        }
        setSession(data);
      } catch {
        setAiError('Network error while contacting AI DJ curation engine.');
      } finally {
        setAiLoading(false);
      }
    },
    [apiFetch],
  );

  const handleSaveProfile = useCallback(
    async (payload: { displayName: string; bio: string; preferences: UserPreferences }) => {
      setProfileSaving(true);
      setProfileSaveError(null);
      setProfileSaveStatus(null);
      try {
        const res = await apiFetch('/api/profile', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as {
          user?: UserProfile;
          session?: SessionState;
          error?: string;
        };
        if (!res.ok || !data.user) {
          setProfileSaveError(data.error ?? 'Could not save preferences.');
          return;
        }
        setUser(data.user);
        if (data.session) {
          setSession(data.session);
        }
        setProfileSaveStatus('Preferences saved to SQLite — recommendations and Smart Queue updated.');
      } catch {
        setProfileSaveError('Network error while saving profile preferences.');
      } finally {
        setProfileSaving(false);
      }
    },
    [apiFetch],
  );

  const handleTriggerVoiceDrop = useCallback(async () => {
    if (!session) return;
    if (voicePlaying && voiceAudioRef.current) {
      voiceAudioRef.current.pause();
      voiceAudioRef.current = null;
      audioEngineRef.current?.setVoiceDucking(false);
      setVoicePlaying(false);
      return;
    }

    setVoiceLoading(true);
    setVoiceError(null);
    try {
      const res = await apiFetch('/api/dj/voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ script: session.commentary.script }),
      });
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        setVoiceError(data.error ?? 'Voice drop synthesis unavailable.');
        return;
      }

      const audio = new Audio(`data:${data.mimeType ?? 'audio/wav'};base64,${data.audioBase64}`);
      voiceAudioRef.current = audio;
      audioEngineRef.current?.setVoiceDucking(true);
      setVoicePlaying(true);

      audio.onended = () => {
        audioEngineRef.current?.setVoiceDucking(false);
        setVoicePlaying(false);
        voiceAudioRef.current = null;
      };
      audio.onerror = () => {
        audioEngineRef.current?.setVoiceDucking(false);
        setVoicePlaying(false);
        setVoiceError('Could not decode synthesized voice audio.');
      };
      await audio.play();
    } catch {
      audioEngineRef.current?.setVoiceDucking(false);
      setVoicePlaying(false);
      setVoiceError('Network error while synthesizing DJ voice drop.');
    } finally {
      setVoiceLoading(false);
    }
  }, [session, voicePlaying, apiFetch]);

  const handleVolumeChange = useCallback((vol: number) => {
    setVolume(vol);
    audioEngineRef.current?.setVolume(vol);
  }, []);

  const handleEqChange = useCallback((nextEq: EQSettings) => {
    setEq(nextEq);
    audioEngineRef.current?.applyEQ(nextEq);
  }, []);

  const effectiveSession = session;
  const savedMixes = effectiveSession?.savedMixes ?? [];

  const queuedIds = useMemo(
    () => new Set((effectiveSession?.queue ?? []).map((t) => t.id)),
    [effectiveSession?.queue],
  );

  const favoriteSet = useMemo(
    () => new Set(effectiveSession?.favoriteIds ?? []),
    [effectiveSession?.favoriteIds],
  );

  const likedTracks = useMemo(
    () => catalog.filter((t) => favoriteSet.has(t.id)),
    [catalog, favoriteSet],
  );

  // Loading state for ?autostart=1
  if (autoStarting) {
    return (
      <div className="min-h-screen bg-[#0B0D10] text-[#F4F6F8] flex items-center justify-center">
        <div className="text-sm text-[#8B94A3]">Starting Spotify AI DJ session...</div>
      </div>
    );
  }

  // Unauthenticated -> Spotify Login & Register Screen
  if (!authToken || !user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-[#0B0D10] text-[#F4F6F8] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl bg-[#12151A] border border-white/10 p-6 space-y-3 text-center">
          <h1 className="font-display text-lg font-bold">Connection Interrupted</h1>
          <p className="text-sm text-[#9BA3B0]">{loadError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-lg bg-[#1DB954] text-[#07120B] text-sm font-semibold"
          >
            Reconnect Studio
          </button>
        </div>
      </div>
    );
  }

  if (!effectiveSession) {
    return (
      <div className="min-h-screen bg-[#0B0D10] text-[#F4F6F8] flex items-center justify-center">
        <div className="text-sm text-[#8B94A3]">Loading Spotify AI DJ Engine...</div>
      </div>
    );
  }

  const userInitials = user.displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div
      className="min-h-screen bg-[#0B0D10] text-[#F4F6F8] flex flex-col"
      data-playing={isPlaying ? 'true' : 'false'}
    >
      <div className="flex flex-1 min-h-0">
        {/* Spotify Left Navigation Rail */}
        <Sidebar
          user={user}
          activeView={activeView}
          onSelectView={navigateTo}
          queueCount={effectiveSession.queue.length}
          favoriteCount={effectiveSession.favoriteIds.length}
          historyCount={effectiveSession.historyEntries.length}
          sseConnected={sseConnected}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
          onSignOut={() => void handleSignOut()}
        />

        {/* Right Workspace Viewport */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Bar: Spotify Back/Forward + Breadcrumb on left, Primary CTA + Account chip on right */}
          <header className="h-14 lg:h-16 px-4 lg:px-8 border-b border-white/[0.07] bg-[#0B0D10]/90 backdrop-blur-sm sticky top-0 z-20 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 rounded-lg text-[#9BA3B0] hover:text-white hover:bg-white/[0.06]"
              >
                <Menu className="w-5 h-5" />
              </button>

              <div className="hidden sm:flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={navIndex <= 0}
                  onClick={handleNavBack}
                  aria-label="Go back"
                  className="p-1.5 rounded-full bg-[#151920] text-[#CBD2DC] hover:text-white disabled:opacity-30 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={navIndex >= navStack.length - 1}
                  onClick={handleNavForward}
                  aria-label="Go forward"
                  className="p-1.5 rounded-full bg-[#151920] text-[#CBD2DC] hover:text-white disabled:opacity-30 transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2 text-sm truncate ml-1">
                <span className="font-display font-semibold text-[#F4F6F8] truncate">
                  {VIEW_TITLES[activeView]}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {activeView === 'studio' || activeView === 'transitions' ? (
                <button
                  type="button"
                  disabled={optimizing || effectiveSession.queue.length < 2}
                  onClick={() => void handleOptimizeQueue()}
                  className="px-3.5 py-2 rounded-lg bg-[#1DB954] hover:bg-[#1ED760] text-[#07120B] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <GitMerge className="w-3.5 h-3.5" />
                  <span>{optimizing ? 'Optimizing...' : 'Optimize Queue'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigateTo('studio')}
                  className="px-3.5 py-2 rounded-lg bg-[#1DB954] hover:bg-[#1ED760] text-[#07120B] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>AI DJ Studio</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => navigateTo('profile')}
                aria-label="Open profile and preferences"
                className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full bg-[#151920] hover:bg-[#1D232C] border border-white/10 transition-colors whitespace-nowrap shrink-0"
              >
                <span className="w-6 h-6 rounded-full bg-[#1DB954] text-[#07120B] font-display text-[11px] font-bold flex items-center justify-center">
                  {userInitials || 'DJ'}
                </span>
                <span className="hidden sm:inline text-xs font-medium text-[#E2E8F0] max-w-[110px] truncate">
                  {user.displayName}
                </span>
              </button>
            </div>
          </header>

          {/* Main View Canvas */}
          <main className="flex-1 px-4 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
            {activeView === 'home' && (
              <HomeDashboardView
                user={user}
                session={effectiveSession}
                mixes={mixes}
                favoriteSet={favoriteSet}
                isPlaying={isPlaying}
                onPlayTrack={(id, src) => void handlePlayTrack(id, src)}
                onPlayMix={(mixId) => void handlePlayMix(mixId)}
                onToggleFavorite={(id) => void handleToggleFavorite(id)}
                onAddToQueue={(id) => void handleAddToQueue(id)}
                onInspectTrack={setInspectedTrack}
                onNavigate={(v) => navigateTo(v)}
              />
            )}

            {activeView === 'search' && (
              <SearchDiscoveryView
                catalog={catalog}
                currentTrackId={effectiveSession.currentTrack.id}
                queuedIds={queuedIds}
                favoriteSet={favoriteSet}
                profile={effectiveSession.profile}
                onPlayTrack={(id, src) => void handlePlayTrack(id, src ?? 'search')}
                onAddToQueue={(id) => void handleAddToQueue(id)}
                onToggleFavorite={(id) => void handleToggleFavorite(id)}
                onInspectTrack={setInspectedTrack}
              />
            )}

            {activeView === 'studio' && (
              <LiveStudioView
                session={effectiveSession}
                savedMixes={savedMixes}
                audioEngine={audioEngineRef.current!}
                isPlaying={isPlaying}
                elapsedSec={elapsedSec}
                aiLoading={aiLoading}
                aiError={aiError}
                voiceLoading={voiceLoading}
                voicePlaying={voicePlaying}
                voiceError={voiceError}
                onTogglePlay={handleTogglePlay}
                onMixNext={() => void handleMixNext()}
                onPlayTrack={(id) => void handlePlayTrack(id, 'queue')}
                onAddToQueue={(id) => void handleAddToQueue(id)}
                onRemoveFromQueue={(id) => void handleRemoveFromQueue(id)}
                onReorderQueue={(from, to) => void handleReorderQueue(from, to)}
                onCuratePrompt={(p) => void handleCuratePrompt(p)}
                onTriggerVoiceDrop={() => void handleTriggerVoiceDrop()}
                onRefreshStream={() => void handleRefreshStream()}
              />
            )}

            {activeView === 'transitions' && (
              <TransitionEngineView
                session={effectiveSession}
                optimizing={optimizing}
                regenerating={regenerating}
                lastOptimization={lastOptimization}
                onOptimizeQueue={(arc) => void handleOptimizeQueue(arc)}
                onRegenerateQueue={() => void handleRegenerateQueue()}
                onPlayTrack={(id) => void handlePlayTrack(id, 'queue')}
                onInspectTrack={setInspectedTrack}
              />
            )}

            {activeView === 'matrix' && (
              <AcousticMatrixView
                catalog={catalog}
                currentTrack={effectiveSession.currentTrack}
                profile={effectiveSession.profile}
                crossfadeSec={effectiveSession.crossfadeSec}
                onUpdateVibe={handleUpdateVibe}
                onPlayTrack={(id) => void handlePlayTrack(id, 'deck')}
                onAddToQueue={(id) => void handleAddToQueue(id)}
              />
            )}

            {activeView === 'liked' && (
              <LikedSongsView
                user={user}
                tracks={likedTracks}
                currentTrackId={effectiveSession.currentTrack.id}
                onPlayTrack={(id) => void handlePlayTrack(id, 'deck')}
                onToggleFavorite={(id) => void handleToggleFavorite(id)}
                onAddToQueue={(id) => void handleAddToQueue(id)}
                onInspectTrack={setInspectedTrack}
                onExploreCatalog={() => navigateTo('search')}
              />
            )}

            {activeView === 'history' && (
              <ListeningHistoryView
                entries={effectiveSession.historyEntries}
                favoriteSet={favoriteSet}
                onPlayTrack={(id) => void handlePlayTrack(id, 'deck')}
                onAddToQueue={(id) => void handleAddToQueue(id)}
                onToggleFavorite={(id) => void handleToggleFavorite(id)}
                onInspectTrack={setInspectedTrack}
              />
            )}

            {activeView === 'profile' && (
              <ProfilePreferencesView
                user={user}
                favoriteCount={effectiveSession.favoriteIds.length}
                historyCount={effectiveSession.historyEntries.length}
                saving={profileSaving}
                saveStatus={profileSaveStatus}
                saveError={profileSaveError}
                onSaveProfile={(payload) => void handleSaveProfile(payload)}
                onSignOut={() => void handleSignOut()}
              />
            )}
          </main>
        </div>
      </div>

      {/* Track Acoustic Inspector Slide-Over */}
      <SongDetailsDrawer
        track={inspectedTrack}
        catalog={catalog}
        currentTrackId={effectiveSession.currentTrack.id}
        favoriteSet={favoriteSet}
        onClose={() => setInspectedTrack(null)}
        onPlayTrack={(id) => void handlePlayTrack(id, 'deck')}
        onAddToQueue={(id) => void handleAddToQueue(id)}
        onToggleFavorite={(id) => void handleToggleFavorite(id)}
        onSelectTrack={setInspectedTrack}
      />

      {/* Master Audio Transport Bar */}
      <TransportBar
        track={effectiveSession.currentTrack}
        isFavorite={favoriteSet.has(effectiveSession.currentTrack.id)}
        isPlaying={isPlaying}
        elapsedSec={elapsedSec}
        volume={volume}
        eq={eq}
        voiceLoading={voiceLoading}
        voicePlaying={voicePlaying}
        onToggleFavorite={(id) => void handleToggleFavorite(id)}
        onInspectTrack={setInspectedTrack}
        onTogglePlay={handleTogglePlay}
        onPrevious={() => void handlePrevious()}
        onMixNext={() => void handleMixNext()}
        onSeek={setElapsedSec}
        onVolumeChange={handleVolumeChange}
        onEqChange={handleEqChange}
        onTriggerVoiceDrop={() => void handleTriggerVoiceDrop()}
      />
    </div>
  );
}
