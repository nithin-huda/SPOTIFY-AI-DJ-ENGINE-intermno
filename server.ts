import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import { TRACK_BY_ID, TRACK_CATALOG } from './src/data/catalog';
import { SqliteDJStore, type HydratedUser } from './src/db/sqliteStore';
import {
  analyzeTransitionWithPython,
  getConfiguredServices,
  rankRecommendationsWithPython,
  tryGenerateQueueWithJava,
  tryOptimizeQueueWithJava,
} from './src/services/polyglotBridge';
import {
  buildTransitionChain,
  generateSmartQueue,
  optimizeQueueOrder,
  rankRecommendations,
  scoreQueueCandidate,
} from './src/engine/acousticEngine';
import { validateAdminTrackUpload } from './src/engine/prdEngine';
import { LoungeActionError, LoungeGateway } from './src/services/loungeGateway';
import type {
  AcousticProfile,
  CandidateScoreBreakdown,
  CuratedMix,
  DJCommentary,
  EnergyArc,
  HistoryEntry,
  MoodTag,
  SessionState,
  SonicGenre,
  Track,
  UserPreferences,
  UserProfile,
  UserRole,
} from './src/types/dj';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_GENRES: ReadonlySet<SonicGenre | 'All'> = new Set([
  'All',
  'Melodic House',
  'Midnight Synth',
  'Afro Organic',
  'Velvet Downtempo',
  'Peak Techno',
]);

const SONIC_GENRE_ONLY: ReadonlySet<SonicGenre> = new Set([
  'Melodic House',
  'Midnight Synth',
  'Afro Organic',
  'Velvet Downtempo',
  'Peak Techno',
]);

const VALID_ARCS: ReadonlySet<EnergyArc> = new Set(['steady', 'build', 'peak', 'cooldown']);
const VALID_MOODS: ReadonlySet<MoodTag> = new Set(['Focus', 'Late Night', 'Sunset', 'Workout', 'Chill']);

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Curated Spotify-style Daily Mixes & Mood Collections
const CURATED_MIXES: CuratedMix[] = [
  {
    id: 'mix-late-night',
    title: 'AI DJ Daily Mix 1',
    subtitle: 'Kiasmos, Ben Bohmer, Rival Consoles · Harmonic 8A–9A',
    mood: 'Late Night',
    coverUrl: TRACK_BY_ID['trk-01'].coverUrl,
    trackIds: ['trk-01', 'trk-07', 'trk-02', 'trk-12'],
  },
  {
    id: 'mix-sunset',
    title: 'Golden Dusk Afro House',
    subtitle: 'Black Coffee, Keinemusik, RUFUS DU SOL · 120–122 BPM',
    mood: 'Sunset',
    coverUrl: TRACK_BY_ID['trk-04'].coverUrl,
    trackIds: ['trk-04', 'trk-09', 'trk-14', 'trk-18'],
  },
  {
    id: 'mix-midnight',
    title: 'Coastal Night Drive',
    subtitle: 'Timecop1983, The Midnight, Kavinsky · Analog Synth',
    mood: 'Focus',
    coverUrl: TRACK_BY_ID['trk-03'].coverUrl,
    trackIds: ['trk-03', 'trk-13', 'trk-08', 'trk-01'],
  },
  {
    id: 'mix-peak',
    title: 'Warehouse Peak Telemetry',
    subtitle: 'Stephan Bodzin, Charlotte de Witte, Amelie Lens · 128+ BPM',
    mood: 'Workout',
    coverUrl: TRACK_BY_ID['trk-05'].coverUrl,
    artZoom: true,
    trackIds: ['trk-05', 'trk-15', 'trk-10', 'trk-17'],
  },
  {
    id: 'mix-chill',
    title: 'Velvet Sunroom Cooldown',
    subtitle: 'Bonobo, Tycho, Four Tet · Organic Downtempo',
    mood: 'Chill',
    coverUrl: TRACK_BY_ID['trk-06'].coverUrl,
    trackIds: ['trk-06', 'trk-11', 'trk-16', 'trk-18'],
  },
];

// Persistent local SQLite database (WAL mode, parameterized queries)
const SQLITE_DB_PATH = path.resolve(__dirname, 'data', 'spotify-dj.sqlite');
const store = new SqliteDJStore(SQLITE_DB_PATH);
const loungeGateway = new LoungeGateway(store, true);

interface AuthRequest extends Request {
  authUser?: HydratedUser;
  authToken?: string;
}

function resolveAuthUser(req: Request): { user: HydratedUser; token?: string } {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    if (token) {
      const found = store.resolveSessionToken(token);
      if (found) {
        return { user: found, token };
      }
    }
  }
  return { user: store.getDemoUser() };
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const found = token ? store.resolveSessionToken(token) : null;
  if (!found) {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }
  req.authUser = found;
  req.authToken = token;
  next();
}

function requireRole(...allowed: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowed.includes(user.profile.role)) {
      res.status(403).json({
        error: `Forbidden: requires ${allowed.join(' or ')} role (current role: ${user.profile.role}).`,
      });
      return;
    }
    next();
  };
}

function handleLoungeRouteError(res: Response, err: unknown): void {
  if (err instanceof LoungeActionError) {
    res.status(err.statusCode).json({ error: err.message, code: err.code });
    return;
  }
  res.status(500).json({ error: 'Unexpected DJ Lounge engine error.' });
}

// Live Shared DJ Deck & Queue State
let currentTrack: Track = TRACK_BY_ID['trk-01'];
let queue: Track[] = [
  TRACK_BY_ID['trk-07'],
  TRACK_BY_ID['trk-02'],
  TRACK_BY_ID['trk-09'],
  TRACK_BY_ID['trk-12'],
];
let history: Track[] = [TRACK_BY_ID['trk-04']];
let energyArc: EnergyArc = 'build';
let crossfadeSec = 8;
let streamSequence = 1;

let profile: AcousticProfile = {
  targetBpm: 123,
  energy: 0.76,
  danceability: 0.84,
  valence: 0.5,
  acousticness: 0.18,
  genreFilter: 'All',
};

let commentary: DJCommentary = {
  id: 'intro-01',
  headline: 'Harmonic Opening in A Minor (8A)',
  script:
    'Welcome back to your Spotify AI DJ studio. We are opening inside Glass Atrium at 122 BPM in 8A, then lifting smoothly through Emerald Courtyard and Northbound Mist with harmonic Camelot lock.',
  strategy: 'Adjacent Camelot lock (8A -> 8A -> 9A) with a +0.11 gradual energy ramp.',
  promptUsed: 'Initial Studio Session',
  createdAt: new Date().toISOString(),
  source: 'session',
};

const sseClients = new Set<Response>();

function computeSessionState(user: HydratedUser = store.getDemoUser()): SessionState {
  const allTracks = store.getAllTracks();
  const exclude = new Set<string>([currentTrack.id, ...queue.map((t) => t.id)]);
  const recentIds = new Set<string>(user.historyEntries.slice(0, 6).map((h) => h.track.id));
  const recommendations = rankRecommendations(
    allTracks,
    currentTrack,
    exclude,
    profile,
    6,
    user.profile.preferences,
    user.favoriteIds,
  );
  const transitions = buildTransitionChain(currentTrack, queue);

  const queueBreakdowns: Record<string, CandidateScoreBreakdown> = {};
  let anchor = currentTrack;
  const seenInQueue: Track[] = [];
  for (const item of queue) {
    queueBreakdowns[item.id] = scoreQueueCandidate(
      item,
      anchor,
      user.profile.preferences,
      recentIds,
      user.favoriteIds,
      seenInQueue,
    );
    seenInQueue.push(item);
    anchor = item;
  }

  return {
    currentTrack,
    queue,
    history,
    historyEntries: user.historyEntries.slice(0, 25),
    favoriteIds: Array.from(user.favoriteIds),
    profile,
    preferences: user.profile.preferences,
    energyArc,
    crossfadeSec,
    recommendations,
    transitions,
    queueBreakdowns,
    commentary,
    savedMixes: user.savedMixes,
    streamSequence,
    activeListeners: Math.max(1, sseClients.size),
  };
}

function recordPlayHistory(
  user: HydratedUser,
  track: Track,
  source: HistoryEntry['source'],
): HydratedUser {
  return store.recordPlayHistory(user.profile.id, track, source);
}

function broadcastSession(eventType: string, user: HydratedUser = store.getDemoUser()): void {
  streamSequence += 1;
  const payload = JSON.stringify({
    eventType,
    session: computeSessionState(user),
    timestamp: new Date().toISOString(),
  });
  for (const res of sseClients) {
    res.write(`event: session\ndata: ${payload}\n\n`);
  }
}

function formatGeminiError(err: unknown, featureLabel: string): string {
  const raw = err instanceof Error ? err.message : '';
  if (raw.includes('GEMINI_API_KEY')) {
    return `${featureLabel} requires a configured server API key.`;
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED') || raw.toLowerCase().includes('quota')) {
    return `${featureLabel} is temporarily rate-limited. Please try again in a moment.`;
  }
  if (raw.includes('401') || raw.includes('403') || raw.includes('PERMISSION_DENIED')) {
    return `${featureLabel} could not authenticate with the upstream AI service.`;
  }
  return `${featureLabel} is temporarily unavailable. Please try again shortly.`;
}

async function startServer(): Promise<void> {
  const app = express();

  // Audio transcription route allows larger base64 audio payloads (up to 10MB)
  // while keeping every other API endpoint strictly capped at 256KB.
  const ALLOWED_AUDIO_MIMES = new Set([
    'audio/webm',
    'audio/ogg',
    'audio/mp4',
    'audio/wav',
    'audio/mpeg',
    'audio/mp3',
  ]);

  app.post(
    '/api/audio/transcribe',
    express.json({ limit: '10mb' }),
    async (req: Request, res: Response) => {
      const rawBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
      const rawMime = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : 'audio/webm';
      const normalizedMime = rawMime.split(';')[0].trim();

      if (!rawBase64 || rawBase64.length < 32) {
        res.status(400).json({ error: 'Recorded audio payload is empty. Please speak and try again.' });
        return;
      }
      if (rawBase64.length > 9_000_000) {
        res.status(413).json({ error: 'Audio recording is too large. Keep voice requests under 45 seconds.' });
        return;
      }
      if (!ALLOWED_AUDIO_MIMES.has(normalizedMime)) {
        res.status(400).json({ error: `Unsupported audio format: ${normalizedMime}` });
        return;
      }

      try {
        const ai = createGeminiClient();
        const audioPart = {
          inlineData: {
            mimeType: normalizedMime,
            data: rawBase64,
          },
        };

        const response = await ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              audioPart,
              {
                text: 'Transcribe this audio accurately. Return only the spoken words without extra commentary or markdown.',
              },
            ],
          },
        });

        const transcript = (response.text ?? '').trim();
        if (!transcript) {
          res.status(422).json({ error: 'No clear speech was detected in the recording.' });
          return;
        }

        res.json({
          transcript,
          mimeType: normalizedMime,
          transcribedAt: new Date().toISOString(),
        });
      } catch (err) {
        res.status(503).json({
          error: formatGeminiError(err, 'Audio transcription'),
        });
      }
    },
  );

  app.use(express.json({ limit: '256kb' }));

  // ==================== AUTHENTICATION & USER PROFILE ROUTES ====================

  app.post('/api/auth/register', (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const displayName =
      typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (displayName.length < 2 || displayName.length > 48) {
      res.status(400).json({ error: 'Display name must be between 2 and 48 characters.' });
      return;
    }
    if (password.length < 6 || password.length > 100) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }
    if (store.emailExists(email)) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const created = store.createUser({ email, displayName, password });
    store.recordPlayHistory(created.profile.id, currentTrack, 'deck');
    const token = store.issueSessionToken(created.profile.id);
    res.status(201).json({ token, user: created.profile });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const stored = store.authenticateUser(email, password);
    if (!stored) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = store.issueSessionToken(stored.profile.id);
    res.json({ token, user: stored.profile });
  });

  app.post('/api/auth/demo', (req: Request, res: Response) => {
    const requestedRole = typeof req.body?.role === 'string' ? req.body.role : 'host';
    const roleUserMap: Record<string, string> = {
      host: 'usr-demo-01',
      admin: 'usr-admin-01',
      co_dj: 'usr-codj-01',
      listener: 'usr-listener-01',
    };
    const targetId = roleUserMap[requestedRole] ?? 'usr-demo-01';
    const demo = store.getUserById(targetId) ?? store.getDemoUser();
    const token = store.issueSessionToken(demo.profile.id);
    res.json({ token, user: demo.profile });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthRequest, res: Response) => {
    if (req.authToken) {
      store.revokeSessionToken(req.authToken);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthRequest, res: Response) => {
    res.json({ user: req.authUser!.profile });
  });

  app.put('/api/profile', requireAuth, (req: AuthRequest, res: Response) => {
    const stored = req.authUser!;
    const body = req.body ?? {};

    let nextDisplayName = stored.profile.displayName;
    if (typeof body.displayName === 'string') {
      const trimmed = body.displayName.trim();
      if (trimmed.length < 2 || trimmed.length > 48) {
        res.status(400).json({ error: 'Display name must be between 2 and 48 characters.' });
        return;
      }
      nextDisplayName = trimmed;
    }

    const nextBio =
      typeof body.bio === 'string' ? body.bio.trim().slice(0, 220) : stored.profile.bio;

    let nextPrefs = stored.profile.preferences;
    if (body.preferences && typeof body.preferences === 'object') {
      const p = body.preferences as Partial<UserPreferences>;
      const genres = Array.isArray(p.preferredGenres)
        ? p.preferredGenres.filter((g): g is SonicGenre => SONIC_GENRE_ONLY.has(g as SonicGenre))
        : stored.profile.preferences.preferredGenres;

      const minBpm = Math.round(clamp(p.minBpm, 85, 134, stored.profile.preferences.minBpm));
      const maxBpm = Math.round(
        clamp(p.maxBpm, Math.max(minBpm + 4, 95), 142, stored.profile.preferences.maxBpm),
      );

      nextPrefs = {
        preferredGenres: genres.length > 0 ? genres : stored.profile.preferences.preferredGenres,
        minBpm,
        maxBpm,
        preferredEnergy: Number(
          clamp(p.preferredEnergy, 0.15, 0.98, stored.profile.preferences.preferredEnergy).toFixed(2),
        ),
        moodPreference: VALID_MOODS.has(p.moodPreference as MoodTag)
          ? (p.moodPreference as MoodTag)
          : stored.profile.preferences.moodPreference,
        diversityLevel: Number(
          clamp(p.diversityLevel, 0.0, 1.0, stored.profile.preferences.diversityLevel).toFixed(2),
        ),
      };

      // Synchronize active acoustic target vector with saved preferences
      profile = {
        ...profile,
        targetBpm: Math.round((minBpm + maxBpm) / 2),
        energy: nextPrefs.preferredEnergy,
      };
    }

    const updated =
      store.updateUserProfile(stored.profile.id, {
        displayName: nextDisplayName,
        bio: nextBio,
        preferences: nextPrefs,
      }) ?? stored;

    broadcastSession('profile_updated', updated);
    res.json({
      user: updated.profile,
      session: computeSessionState(updated),
    });
  });

  // ==================== CATALOG, MIXES, FAVORITES & HISTORY ====================

  app.get('/api/catalog', (_req: Request, res: Response) => {
    res.json({ tracks: store.getAllTracks(), mixes: CURATED_MIXES });
  });

  app.get('/api/session', (req: Request, res: Response) => {
    const { user } = resolveAuthUser(req);
    res.json(computeSessionState(user));
  });

  app.post('/api/favorites/toggle', (req: Request, res: Response) => {
    const { user } = resolveAuthUser(req);
    const trackId = typeof req.body?.trackId === 'string' ? req.body.trackId.trim() : '';
    if (!store.getTrackById(trackId)) {
      res.status(400).json({ error: 'Invalid trackId.' });
      return;
    }

    const { isFavorite, user: updatedUser } = store.toggleFavorite(user.profile.id, trackId);
    broadcastSession('favorites:updated', updatedUser);
    res.json({ isFavorite, session: computeSessionState(updatedUser) });
  });

  // ==================== REAL-TIME SSE STREAMING ====================

  app.get('/api/recommendations/stream', (req: Request, res: Response) => {
    const { user } = resolveAuthUser(req);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    sseClients.add(res);

    const initial = JSON.stringify({
      eventType: 'session:join',
      session: computeSessionState(user),
      timestamp: new Date().toISOString(),
    });
    res.write(`event: session\ndata: ${initial}\n\n`);

    const heartbeat = setInterval(() => {
      res.write(
        `event: heartbeat\ndata: ${JSON.stringify({ ts: Date.now(), clients: sseClients.size })}\n\n`,
      );
    }, 20000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  // ==================== DECK, MIXES & SMART QUEUE ROUTES ====================

  app.post('/api/deck/play', (req: Request, res: Response) => {
    const { user } = resolveAuthUser(req);
    const trackId = typeof req.body?.trackId === 'string' ? req.body.trackId.trim() : '';
    const source = (req.body?.source as HistoryEntry['source']) || 'deck';
    const next = store.getTrackById(trackId);
    if (!next) {
      res.status(400).json({ error: 'Invalid or unknown trackId.' });
      return;
    }

    if (currentTrack.id !== next.id) {
      history = [currentTrack, ...history.filter((h) => h.id !== currentTrack.id)].slice(0, 12);
      currentTrack = next;
      queue = queue.filter((q) => q.id !== next.id);
    }
    const updatedUser = recordPlayHistory(user, next, source);

    broadcastSession('song:changed', updatedUser);
    res.json(computeSessionState(updatedUser));
  });

  app.post('/api/mixes/play', (req: Request, res: Response) => {
    const { user } = resolveAuthUser(req);
    const mixId = typeof req.body?.mixId === 'string' ? req.body.mixId.trim() : '';
    const mix = CURATED_MIXES.find((m) => m.id === mixId);
    if (!mix) {
      res.status(400).json({ error: 'Unknown mixId.' });
      return;
    }

    const mixTracks = mix.trackIds
      .map((id) => TRACK_BY_ID[id])
      .filter((t): t is Track => Boolean(t));

    let updatedUser = user;
    if (mixTracks.length > 0) {
      history = [currentTrack, ...history.filter((h) => h.id !== currentTrack.id)].slice(0, 12);
      currentTrack = mixTracks[0];
      queue = mixTracks.slice(1);
      updatedUser = recordPlayHistory(user, currentTrack, 'mix');

      commentary = {
        id: `mix-${Date.now()}`,
        headline: `Loaded ${mix.title}`,
        script: `Transitioning straight into ${mix.title}, starting with ${currentTrack.title} by ${currentTrack.artist} at ${currentTrack.bpm} BPM in ${currentTrack.camelotKey}.`,
        strategy: `${mix.mood} curation · ${mixTracks.length} harmonic tracks queued`,
        promptUsed: mix.title,
        createdAt: new Date().toISOString(),
        source: 'session',
      };
    }

    broadcastSession('song:changed', updatedUser);
    res.json(computeSessionState(updatedUser));
  });

  app.post('/api/deck/next', (req: Request, res: Response) => {
    const { user } = resolveAuthUser(req);
    history = [currentTrack, ...history.filter((h) => h.id !== currentTrack.id)].slice(0, 12);

    if (queue.length > 0) {
      const [nextTrack, ...rest] = queue;
      currentTrack = nextTrack;
      queue = rest;
    } else {
      const exclude = new Set<string>([currentTrack.id]);
      const recs = rankRecommendations(
        TRACK_CATALOG,
        currentTrack,
        exclude,
        profile,
        1,
        user.profile.preferences,
        user.favoriteIds,
      );
      if (recs.length > 0) {
        currentTrack = recs[0].track;
      }
    }

    const updatedUser = recordPlayHistory(user, currentTrack, 'queue');

    if (queue.length < 3) {
      const exclude = new Set<string>([currentTrack.id, ...queue.map((t) => t.id)]);
      const topRec = rankRecommendations(
        TRACK_CATALOG,
        currentTrack,
        exclude,
        profile,
        1,
        updatedUser.profile.preferences,
        updatedUser.favoriteIds,
      )[0];
      if (topRec) {
        queue = [...queue, topRec.track];
      }
    }

    broadcastSession('song:skip', updatedUser);
    res.json(computeSessionState(updatedUser));
  });

  app.post('/api/deck/previous', (req: Request, res: Response) => {
    const { user } = resolveAuthUser(req);
    let updatedUser = user;
    if (history.length > 0) {
      const [prevTrack, ...restHistory] = history;
      queue = [currentTrack, ...queue.filter((t) => t.id !== prevTrack.id)];
      currentTrack = prevTrack;
      history = restHistory;
      updatedUser = recordPlayHistory(user, currentTrack, 'deck');
      broadcastSession('song:changed', updatedUser);
    }
    res.json(computeSessionState(updatedUser));
  });

  app.post('/api/queue/add', (req: Request, res: Response) => {
    const { user } = resolveAuthUser(req);
    const trackId = typeof req.body?.trackId === 'string' ? req.body.trackId.trim() : '';
    const position = req.body?.position === 'next' ? 'next' : 'end';
    const track = store.getTrackById(trackId);

    if (!track) {
      res.status(400).json({ error: 'Invalid or unknown trackId.' });
      return;
    }
    if (track.id === currentTrack.id) {
      res.status(409).json({ error: 'Track is already playing on the active deck.' });
      return;
    }

    const filtered = queue.filter((t) => t.id !== track.id);
    queue = position === 'next' ? [track, ...filtered] : [...filtered, track];

    broadcastSession('queue:updated', user);
    res.json(computeSessionState(user));
  });

  app.delete('/api/queue/:trackId', (req: Request, res: Response) => {
    const { user } = resolveAuthUser(req);
    const rawId = req.params.trackId;
    const trackId = typeof rawId === 'string' ? rawId.trim() : '';
    const prevLen = queue.length;
    queue = queue.filter((t) => t.id !== trackId);
    if (queue.length !== prevLen) {
      broadcastSession('queue:updated', user);
    }
    res.json(computeSessionState(user));
  });

  app.post('/api/queue/reorder', (req: Request, res: Response) => {
    const { user } = resolveAuthUser(req);
    const fromIndex = Number(req.body?.fromIndex);
    const toIndex = Number(req.body?.toIndex);

    if (
      !Number.isInteger(fromIndex) ||
      !Number.isInteger(toIndex) ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= queue.length ||
      toIndex >= queue.length
    ) {
      res.status(400).json({ error: 'Invalid queue indices.' });
      return;
    }

    const updated = [...queue];
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);
    queue = updated;

    broadcastSession('queue:updated', user);
    res.json(computeSessionState(user));
  });

  app.post('/api/queue/regenerate', async (req: Request, res: Response) => {
    const { user } = resolveAuthUser(req);
    const requestedArc = req.body?.energyArc as EnergyArc | undefined;
    if (requestedArc && VALID_ARCS.has(requestedArc)) {
      energyArc = requestedArc;
    }

    const recentIds = new Set<string>(user.historyEntries.slice(0, 5).map((h) => h.track.id));
    const javaQueue = await tryGenerateQueueWithJava({
      catalog: TRACK_CATALOG,
      currentTrack,
      preferences: user.profile.preferences,
      recentTrackIds: Array.from(recentIds),
      favoriteIds: Array.from(user.favoriteIds),
      length: 5,
    });

    queue =
      javaQueue ??
      generateSmartQueue(
        TRACK_CATALOG,
        currentTrack,
        user.profile.preferences,
        recentIds,
        user.favoriteIds,
        energyArc,
        5,
      );

    commentary = {
      id: `regen-${Date.now()}`,
      headline: `Smart Queue Generated for ${user.profile.displayName}`,
      script: `Built a fresh 5-track harmonic queue around ${currentTrack.title}, balancing your ${user.profile.preferences.moodPreference.toLowerCase()} preferences, favourite artists, and repetition guard.`,
      strategy: `Multi-factor ranking · ${energyArc} arc · ${user.profile.preferences.minBpm}–${user.profile.preferences.maxBpm} BPM`,
      promptUsed: 'Smart Queue Regeneration',
      createdAt: new Date().toISOString(),
      source: 'session',
    };

    broadcastSession('queue:refresh', user);
    res.json(computeSessionState(user));
  });

  app.post('/api/queue/optimize', async (req: Request, res: Response) => {
    const { user } = resolveAuthUser(req);
    const requestedArc = req.body?.energyArc as EnergyArc | undefined;
    if (requestedArc && VALID_ARCS.has(requestedArc)) {
      energyArc = requestedArc;
    }

    const javaOpt = await tryOptimizeQueueWithJava({
      currentTrack,
      queue,
      energyArc,
    });
    const { ordered, avgBefore, avgAfter } = javaOpt
      ? {
          ordered: javaOpt.orderedQueue,
          avgBefore: javaOpt.avgBefore,
          avgAfter: javaOpt.avgAfter,
        }
      : optimizeQueueOrder(currentTrack, queue, energyArc);
    queue = ordered;

    commentary = {
      id: `opt-${Date.now()}`,
      headline: `Queue Re-Engineered for ${energyArc.charAt(0).toUpperCase() + energyArc.slice(1)} Arc`,
      script: `Reordered ${queue.length} queued tracks along a ${energyArc} curve, elevating average harmonic transition compatibility from ${avgBefore}% to ${avgAfter}% starting from ${currentTrack.title} (${currentTrack.camelotKey}).`,
      strategy: `Camelot Wheel optimization · Avg match ${avgBefore}% -> ${avgAfter}%`,
      promptUsed: `Optimize (${energyArc})`,
      createdAt: new Date().toISOString(),
      source: 'session',
    };

    broadcastSession('queue:updated', user);
    res.json({
      ...computeSessionState(user),
      optimization: { avgBefore, avgAfter, energyArc },
    });
  });

  // ==================== POLYGLOT INTELLIGENCE ROUTES (PYTHON & JAVA) ====================

  app.get('/api/architecture/services', (_req: Request, res: Response) => {
    const configured = getConfiguredServices();
    res.json({
      gateway: {
        runtime: `Node.js ${process.version}`,
        framework: 'Express + SSE + SQLite (WAL)',
        status: 'active',
      },
      pythonIntelligence: {
        framework: 'Python FastAPI + Acoustic Engine',
        mode: configured.pythonFastApiUrl ? 'http-fastapi' : 'python3-local-bridge',
        path: 'services/python-fastapi',
        status: 'active',
      },
      javaCore: {
        framework: 'Java 21 Spring Boot 3.4 (Maven)',
        mode: configured.springBootUrl ? 'http-spring-boot' : 'docker-compose-ready',
        path: 'services/java-spring-boot',
        status: configured.springBootUrl ? 'active' : 'standby',
      },
    });
  });

  app.post('/api/intelligence/python/transition', async (req: Request, res: Response) => {
    const fromId = typeof req.body?.fromTrackId === 'string' ? req.body.fromTrackId.trim() : '';
    const toId = typeof req.body?.toTrackId === 'string' ? req.body.toTrackId.trim() : '';
    const fromTrack = TRACK_BY_ID[fromId];
    const toTrack = TRACK_BY_ID[toId];
    if (!fromTrack || !toTrack) {
      res.status(400).json({ error: 'Valid fromTrackId and toTrackId are required.' });
      return;
    }

    try {
      const analysis = await analyzeTransitionWithPython(fromTrack, toTrack);
      res.json(analysis);
    } catch {
      res.status(503).json({ error: 'Python acoustic intelligence service unavailable.' });
    }
  });

  app.get('/api/intelligence/python/recommendations', async (_req: Request, res: Response) => {
    try {
      const excludeIds = [currentTrack.id, ...queue.map((t) => t.id)];
      const result = await rankRecommendationsWithPython({
        catalog: TRACK_CATALOG,
        currentTrack,
        profile,
        excludeIds,
        limit: 6,
      });
      res.json(result);
    } catch {
      res.status(503).json({ error: 'Python recommendation intelligence unavailable.' });
    }
  });

  app.post('/api/vibe', (req: Request, res: Response) => {
    const { user } = resolveAuthUser(req);
    const body = req.body ?? {};
    const genreCandidate = typeof body.genreFilter === 'string' ? body.genreFilter : profile.genreFilter;

    profile = {
      targetBpm: Math.round(clamp(body.targetBpm, 85, 140, profile.targetBpm)),
      energy: Number(clamp(body.energy, 0.1, 1.0, profile.energy).toFixed(2)),
      danceability: Number(clamp(body.danceability, 0.2, 1.0, profile.danceability).toFixed(2)),
      valence: Number(clamp(body.valence, 0.05, 1.0, profile.valence).toFixed(2)),
      acousticness: Number(clamp(body.acousticness, 0.0, 1.0, profile.acousticness).toFixed(2)),
      genreFilter: VALID_GENRES.has(genreCandidate as SonicGenre | 'All')
        ? (genreCandidate as SonicGenre | 'All')
        : profile.genreFilter,
    };

    if (body.crossfadeSec !== undefined) {
      crossfadeSec = Math.round(clamp(body.crossfadeSec, 2, 16, crossfadeSec));
    }

    broadcastSession('queue:refresh', user);
    res.json(computeSessionState(user));
  });

  app.post('/api/recommendations/refresh', (req: Request, res: Response) => {
    const { user } = resolveAuthUser(req);
    broadcastSession('queue:refresh', user);
    res.json(computeSessionState(user));
  });

  // ==================== GEMINI SERVER-SIDE AI DJ & VOICE DROP ====================

  app.post('/api/dj/curate', async (req: Request, res: Response) => {
    const { user } = resolveAuthUser(req);
    const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (rawPrompt.length < 3 || rawPrompt.length > 320) {
      res.status(400).json({ error: 'Please enter a DJ vibe prompt between 3 and 320 characters.' });
      return;
    }

    try {
      const ai = createGeminiClient();
      const catalogSummary = TRACK_CATALOG.map((t) => ({
        id: t.id,
        title: t.title,
        artist: t.artist,
        genre: t.genre,
        bpm: t.bpm,
        camelotKey: t.camelotKey,
        energy: t.energy,
        danceability: t.danceability,
        valence: t.valence,
        acousticness: t.acousticness,
      }));

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: JSON.stringify({
          userPrompt: rawPrompt,
          listenerName: user.profile.displayName,
          listenerPreferences: user.profile.preferences,
          currentlyPlaying: {
            id: currentTrack.id,
            title: currentTrack.title,
            artist: currentTrack.artist,
            bpm: currentTrack.bpm,
            camelotKey: currentTrack.camelotKey,
            energy: currentTrack.energy,
          },
          catalog: catalogSummary,
        }),
        config: {
          systemInstruction:
            'You are an elite Spotify AI DJ music director and harmonic mixing specialist. ' +
            'Given the user prompt, listener preferences, currently playing track, and available track catalog, select 4 track IDs ' +
            'from the catalog (excluding the currently playing track ID) that deliver the exact mood with smooth Camelot harmonic and BPM transitions. ' +
            'Also output target acoustic profile parameters, an energyArc ("steady" | "build" | "peak" | "cooldown"), ' +
            'a crisp headline (max 8 words), a brief harmonic mix strategy (max 16 words), and a natural spoken AI DJ host script (2 concise sentences, warm radio DJ cadence, referencing the track names).',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              selectedTrackIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              targetBpm: { type: Type.NUMBER },
              energy: { type: Type.NUMBER },
              danceability: { type: Type.NUMBER },
              valence: { type: Type.NUMBER },
              acousticness: { type: Type.NUMBER },
              energyArc: { type: Type.STRING },
              headline: { type: Type.STRING },
              strategy: { type: Type.STRING },
              djScript: { type: Type.STRING },
            },
            required: [
              'selectedTrackIds',
              'targetBpm',
              'energy',
              'danceability',
              'valence',
              'acousticness',
              'energyArc',
              'headline',
              'strategy',
              'djScript',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'AI DJ returned an empty response. Please try again.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        selectedTrackIds?: string[];
        targetBpm?: number;
        energy?: number;
        danceability?: number;
        valence?: number;
        acousticness?: number;
        energyArc?: string;
        headline?: string;
        strategy?: string;
        djScript?: string;
      };

      const validSelected = (parsed.selectedTrackIds ?? [])
        .filter((id) => typeof id === 'string' && TRACK_BY_ID[id] && id !== currentTrack.id)
        .filter((id, idx, arr) => arr.indexOf(id) === idx)
        .map((id) => TRACK_BY_ID[id]);

      if (validSelected.length > 0) {
        queue = validSelected;
      }

      profile = {
        ...profile,
        targetBpm: Math.round(clamp(parsed.targetBpm, 85, 140, profile.targetBpm)),
        energy: Number(clamp(parsed.energy, 0.1, 1.0, profile.energy).toFixed(2)),
        danceability: Number(clamp(parsed.danceability, 0.2, 1.0, profile.danceability).toFixed(2)),
        valence: Number(clamp(parsed.valence, 0.05, 1.0, profile.valence).toFixed(2)),
        acousticness: Number(clamp(parsed.acousticness, 0.0, 1.0, profile.acousticness).toFixed(2)),
        genreFilter: 'All',
      };

      if (parsed.energyArc && VALID_ARCS.has(parsed.energyArc as EnergyArc)) {
        energyArc = parsed.energyArc as EnergyArc;
      }

      commentary = {
        id: `ai-${Date.now()}`,
        headline: (parsed.headline ?? 'AI DJ Session Updated').slice(0, 90),
        script: (parsed.djScript ?? 'Queue updated for your current sonic direction.').slice(0, 420),
        strategy: (parsed.strategy ?? 'Harmonic transition sequence aligned to prompt.').slice(0, 140),
        promptUsed: rawPrompt,
        createdAt: new Date().toISOString(),
        source: 'gemini',
      };

      const updatedUser = store.saveCuratedMix(
        user.profile.id,
        commentary,
        queue.map((t) => t.id),
      );
      broadcastSession('ai_curated', updatedUser);
      res.json(computeSessionState(updatedUser));
    } catch (err) {
      res.status(503).json({
        error: formatGeminiError(err, 'AI DJ curation'),
      });
    }
  });

  app.post('/api/dj/voice', async (req: Request, res: Response) => {
    const scriptText =
      typeof req.body?.script === 'string' && req.body.script.trim().length > 0
        ? req.body.script.trim().slice(0, 420)
        : commentary.script;

    try {
      const ai = createGeminiClient();
      const ttsResponse = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: scriptText,
                speechMetadata: {
                  style: 'Warm, charismatic late-night radio DJ host with crisp studio diction',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Charon' },
            },
          },
        },
      });

      const base64Audio =
        ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        res.status(502).json({ error: 'Voice synthesizer returned no audio payload.' });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
        script: scriptText,
      });
    } catch (err) {
      res.status(503).json({
        error: formatGeminiError(err, 'AI DJ voice drop'),
      });
    }
  });

  // Live Google Search Grounding for music news, artist releases, tours & track context
  app.post('/api/search/grounding', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    if (rawQuery.length < 3 || rawQuery.length > 260) {
      res.status(400).json({ error: 'Please enter a music search question between 3 and 260 characters.' });
      return;
    }

    const trackContext =
      req.body?.trackContext && typeof req.body.trackContext === 'object'
        ? (req.body.trackContext as { title?: unknown; artist?: unknown; genre?: unknown; bpm?: unknown })
        : null;

    const contextLine =
      trackContext && typeof trackContext.artist === 'string' && typeof trackContext.title === 'string'
        ? `Listener context: currently inspecting "${trackContext.title.slice(0, 80)}" by ${trackContext.artist.slice(0, 80)} (${typeof trackContext.genre === 'string' ? trackContext.genre.slice(0, 40) : 'Electronic'}). `
        : '';

    try {
      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents:
          `${contextLine}Answer this music discovery question with accurate, up-to-date information in 3–5 concise sentences focused on real artists, recent releases, live tours, labels, or sonic influences: ${rawQuery}`,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const answer = (response.text ?? '').trim();
      if (!answer) {
        res.status(502).json({ error: 'Search grounding returned an empty answer. Please try again.' });
        return;
      }

      const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const seenUris = new Set<string>();
      const sources: Array<{ title: string; uri: string }> = [];

      for (const chunk of rawChunks) {
        const web = (chunk as { web?: { uri?: string; title?: string } }).web;
        if (!web?.uri || typeof web.uri !== 'string') continue;
        try {
          const parsedUrl = new URL(web.uri);
          if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') continue;
          const cleanUri = parsedUrl.toString();
          if (seenUris.has(cleanUri)) continue;
          seenUris.add(cleanUri);
          sources.push({
            title: (web.title ?? parsedUrl.hostname).trim().slice(0, 120),
            uri: cleanUri,
          });
        } catch {
          // Ignore malformed URLs
        }
        if (sources.length >= 6) break;
      }

      res.json({
        query: rawQuery,
        answer,
        sources,
        searchedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(503).json({
        error: formatGeminiError(err, 'Live Google Search'),
      });
    }
  });

  // ==================== PRD v1 COLLABORATIVE DJ LOUNGE, RAG, ADMIN & ANALYTICS ====================

  app.get('/api/v1/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'Spotify AI DJ Studio Engine',
      database: 'SQLite WAL',
      websocketPath: '/ws/lounge',
      activeLounges: loungeGateway.listLounges().length,
      wsConnections: loungeGateway.getConnectedSocketCount(),
      catalogTracks: store.getAllTracks().length,
      ts: new Date().toISOString(),
    });
  });

  app.get('/api/v1/tracks/:trackId/acoustic-profile', (req: Request, res: Response) => {
    const rawId = Array.isArray(req.params.trackId) ? req.params.trackId[0] : req.params.trackId;
    const track = store.getTrackById(String(rawId ?? '').trim());
    if (!track) {
      res.status(404).json({ error: 'Track acoustic profile not found.' });
      return;
    }
    res.json({
      trackId: track.id,
      title: track.title,
      artist: track.artist,
      album: track.album,
      genre: track.genre,
      bpm: track.bpm,
      camelotKey: track.camelotKey,
      musicalKey: track.musicalKey,
      energy: track.energy,
      danceability: track.danceability,
      valence: track.valence,
      acousticness: track.acousticness,
      instrumentalness: track.instrumentalness,
      timeline: track.timeline ?? [],
    });
  });

  app.post(
    '/api/v1/admin/tracks',
    requireAuth,
    requireRole('admin'),
    (req: AuthRequest, res: Response) => {
      const newId = `trk-adm-${crypto.randomBytes(3).toString('hex')}`;
      const validation = validateAdminTrackUpload(req.body ?? {}, newId);
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }
      const saved = store.saveCustomTrack(validation.track, req.authUser!.profile.id);
      res.status(201).json({ track: saved, catalogCount: store.getAllTracks().length });
    },
  );

  app.get('/api/v1/lounges', (_req: Request, res: Response) => {
    res.json({ lounges: loungeGateway.listLounges() });
  });

  app.post('/api/v1/lounges', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const lounge = loungeGateway.createLounge(req.authUser!, req.body ?? {});
      res.status(201).json({ lounge });
    } catch (err) {
      handleLoungeRouteError(res, err);
    }
  });

  app.post('/api/v1/lounges/join', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const target =
        typeof req.body?.inviteCode === 'string' && req.body.inviteCode.trim()
          ? req.body.inviteCode.trim()
          : typeof req.body?.loungeId === 'string'
            ? req.body.loungeId.trim()
            : '';
      if (!target) {
        res.status(400).json({ error: 'Provide an inviteCode or loungeId.' });
        return;
      }
      const lounge = loungeGateway.joinLounge(req.authUser!, target);
      res.json({ lounge });
    } catch (err) {
      handleLoungeRouteError(res, err);
    }
  });

  app.get('/api/v1/lounges/:id', (req: Request, res: Response) => {
    const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const lounge = loungeGateway.getLounge(String(rawId ?? '').trim());
    if (!lounge) {
      res.status(404).json({ error: 'DJ Lounge not found.' });
      return;
    }
    res.json({ lounge });
  });

  app.post('/api/v1/lounges/:id/end', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const lounge = loungeGateway.endLounge(String(rawId ?? '').trim(), req.authUser!);
      res.json({ lounge });
    } catch (err) {
      handleLoungeRouteError(res, err);
    }
  });

  app.post('/api/v1/lounges/:id/ai/segue', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = loungeGateway.triggerAiSegue(String(rawId ?? '').trim(), req.authUser!);
      res.json(result);
    } catch (err) {
      handleLoungeRouteError(res, err);
    }
  });

  app.post('/api/v1/lounges/:id/ai/ask', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const question = typeof req.body?.question === 'string' ? req.body.question : '';
      const result = loungeGateway.askGroundedAiDj(
        String(rawId ?? '').trim(),
        req.authUser!,
        question,
      );
      res.json(result);
    } catch (err) {
      handleLoungeRouteError(res, err);
    }
  });

  app.get('/api/v1/analytics/lounges', (req: Request, res: Response) => {
    const { user } = resolveAuthUser(req);
    loungeGateway.flushPendingEvents();
    const analytics = store.getLoungeAnalytics(20);
    const interactionCounts = store.getInteractionTrackCounts(user.profile.id);
    const allTracks = store.getAllTracks();
    const exclude = new Set<string>([currentTrack.id]);
    const contentRecs = rankRecommendations(
      allTracks,
      currentTrack,
      exclude,
      profile,
      6,
      user.profile.preferences,
      user.favoriteIds,
    );

    // Hybrid blend: acoustic match + collaborative interaction signals
    const hybridRecommendations = contentRecs
      .map((rec) => {
        const boost = Math.min(12, (interactionCounts[rec.track.id] ?? 0) * 3);
        return {
          ...rec,
          matchScore: Math.min(99, rec.matchScore + boost),
          interactionSignal: interactionCounts[rec.track.id] ?? 0,
        };
      })
      .sort((a, b) => b.matchScore - a.matchScore);

    res.json({
      analytics,
      hybridRecommendations,
      catalogCount: allTracks.length,
      wsConnections: loungeGateway.getConnectedSocketCount(),
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname, 'dist');

  if (isProd && fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = Number(process.env.PORT) || 3000;
  const httpServer = http.createServer(app);
  loungeGateway.attachWebSocket(httpServer);
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Spotify AI DJ Engine HTTP + WebSocket server listening on http://localhost:${PORT} (ws: /ws/lounge)`,
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
