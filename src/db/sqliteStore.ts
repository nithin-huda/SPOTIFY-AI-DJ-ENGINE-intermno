import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { TRACK_BY_ID } from '../data/catalog';
import type {
  DJCommentary,
  HistoryEntry,
  MoodTag,
  SavedMixRecord,
  SonicGenre,
  Track,
  UserPreferences,
  UserProfile,
} from '../types/dj';

const VALID_GENRES: ReadonlySet<SonicGenre> = new Set([
  'Melodic House',
  'Midnight Synth',
  'Afro Organic',
  'Velvet Downtempo',
  'Peak Techno',
]);

const VALID_MOODS: ReadonlySet<MoodTag> = new Set([
  'Focus',
  'Late Night',
  'Sunset',
  'Workout',
  'Chill',
]);

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  preferredGenres: ['Melodic House', 'Afro Organic', 'Midnight Synth'],
  minBpm: 116,
  maxBpm: 128,
  preferredEnergy: 0.74,
  moodPreference: 'Late Night',
  diversityLevel: 0.6,
};

export interface HydratedUser {
  profile: UserProfile;
  favoriteIds: Set<string>;
  historyEntries: HistoryEntry[];
  savedMixes: SavedMixRecord[];
}

interface UserRow {
  id: string;
  email: string;
  display_name: string;
  bio: string;
  plan_label: string;
  password_hash: string;
  preferred_genres_json: string;
  min_bpm: number;
  max_bpm: number;
  preferred_energy: number;
  mood_preference: string;
  diversity_level: number;
  created_at: string;
}

interface HistoryRow {
  id: string;
  track_id: string;
  source: string;
  played_at: string;
}

interface SavedMixRow {
  id: string;
  headline: string;
  prompt_used: string;
  script: string;
  track_ids_json: string;
  created_at: string;
}

interface SessionRow {
  user_id: string;
  expires_at: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function parseGenres(rawJson: string): SonicGenre[] {
  try {
    const parsed = JSON.parse(rawJson);
    if (Array.isArray(parsed)) {
      const valid = parsed.filter((g): g is SonicGenre => VALID_GENRES.has(g as SonicGenre));
      if (valid.length > 0) return valid;
    }
  } catch {
    // Fallback to default genres
  }
  return [...DEFAULT_USER_PREFERENCES.preferredGenres];
}

function parseTrackIds(rawJson: string): string[] {
  try {
    const parsed = JSON.parse(rawJson);
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is string => typeof id === 'string' && Boolean(TRACK_BY_ID[id]));
    }
  } catch {
    // Fallback empty
  }
  return [];
}

function rowToProfile(row: UserRow): UserProfile {
  const mood = VALID_MOODS.has(row.mood_preference as MoodTag)
    ? (row.mood_preference as MoodTag)
    : DEFAULT_USER_PREFERENCES.moodPreference;
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    bio: row.bio,
    planLabel: row.plan_label,
    createdAt: row.created_at,
    preferences: {
      preferredGenres: parseGenres(row.preferred_genres_json),
      minBpm: row.min_bpm,
      maxBpm: row.max_bpm,
      preferredEnergy: row.preferred_energy,
      moodPreference: mood,
      diversityLevel: row.diversity_level,
    },
  };
}

export class SqliteDJStore {
  private readonly db: DatabaseSync;
  public readonly dbPath: string;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
    if (dbPath !== ':memory:') {
      const dir = path.dirname(dbPath);
      fs.mkdirSync(dir, { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        display_name TEXT NOT NULL,
        bio TEXT NOT NULL DEFAULT '',
        plan_label TEXT NOT NULL DEFAULT 'AI DJ Studio',
        password_hash TEXT NOT NULL,
        preferred_genres_json TEXT NOT NULL,
        min_bpm INTEGER NOT NULL DEFAULT 116,
        max_bpm INTEGER NOT NULL DEFAULT 128,
        preferred_energy REAL NOT NULL DEFAULT 0.74,
        mood_preference TEXT NOT NULL DEFAULT 'Late Night',
        diversity_level REAL NOT NULL DEFAULT 0.6,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS auth_sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);

      CREATE TABLE IF NOT EXISTS user_favorites (
        user_id TEXT NOT NULL,
        track_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (user_id, track_id),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS listening_history (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        track_id TEXT NOT NULL,
        source TEXT NOT NULL,
        played_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_history_user_time ON listening_history(user_id, played_at DESC);

      CREATE TABLE IF NOT EXISTS saved_mixes (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        headline TEXT NOT NULL,
        prompt_used TEXT NOT NULL,
        script TEXT NOT NULL,
        track_ids_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_saved_mixes_user_time ON saved_mixes(user_id, created_at DESC);
    `);

    this.ensureDemoUser();
  }

  private ensureDemoUser(): void {
    const existing = this.db
      .prepare('SELECT id FROM users WHERE id = ?')
      .get('usr-demo-01') as { id: string } | undefined;
    if (existing) return;

    const now = Date.now();
    const createdAt = new Date(now - 1000 * 60 * 60 * 24 * 14).toISOString();
    const updatedAt = new Date(now).toISOString();

    this.db
      .prepare(
        `INSERT INTO users (
          id, email, display_name, bio, plan_label, password_hash,
          preferred_genres_json, min_bpm, max_bpm, preferred_energy,
          mood_preference, diversity_level, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        'usr-demo-01',
        'demo@aidj.studio',
        'Alex Rivera',
        'Curating late-night melodic house, organic sunset grooves, and harmonic warehouse sets.',
        'AI DJ SQLite Studio',
        hashPassword('spotify-dj-2026'),
        JSON.stringify(DEFAULT_USER_PREFERENCES.preferredGenres),
        DEFAULT_USER_PREFERENCES.minBpm,
        DEFAULT_USER_PREFERENCES.maxBpm,
        DEFAULT_USER_PREFERENCES.preferredEnergy,
        DEFAULT_USER_PREFERENCES.moodPreference,
        DEFAULT_USER_PREFERENCES.diversityLevel,
        createdAt,
        updatedAt,
      );

    const insertFav = this.db.prepare(
      'INSERT OR IGNORE INTO user_favorites (user_id, track_id, created_at) VALUES (?, ?, ?)',
    );
    for (const trackId of ['trk-01', 'trk-04', 'trk-07', 'trk-09', 'trk-03']) {
      insertFav.run('usr-demo-01', trackId, updatedAt);
    }

    const insertHist = this.db.prepare(
      'INSERT OR IGNORE INTO listening_history (id, user_id, track_id, source, played_at) VALUES (?, ?, ?, ?, ?)',
    );
    insertHist.run(
      'hist-seed-1',
      'usr-demo-01',
      'trk-04',
      'mix',
      new Date(now - 1000 * 60 * 14).toISOString(),
    );
    insertHist.run(
      'hist-seed-2',
      'usr-demo-01',
      'trk-03',
      'deck',
      new Date(now - 1000 * 60 * 28).toISOString(),
    );
    insertHist.run(
      'hist-seed-3',
      'usr-demo-01',
      'trk-18',
      'queue',
      new Date(now - 1000 * 60 * 47).toISOString(),
    );
  }

  private hydrateUserRow(row: UserRow): HydratedUser {
    const favRows = this.db
      .prepare('SELECT track_id FROM user_favorites WHERE user_id = ? ORDER BY created_at DESC')
      .all(row.id) as unknown as Array<{ track_id: string }>;

    const histRows = this.db
      .prepare(
        `SELECT id, track_id, source, played_at
         FROM listening_history
         WHERE user_id = ?
         ORDER BY played_at DESC
         LIMIT 40`,
      )
      .all(row.id) as unknown as HistoryRow[];

    const historyEntries: HistoryEntry[] = [];
    for (const h of histRows) {
      const track = TRACK_BY_ID[h.track_id];
      if (!track) continue;
      const source = (
        ['deck', 'queue', 'search', 'mix'].includes(h.source) ? h.source : 'deck'
      ) as HistoryEntry['source'];
      historyEntries.push({
        id: h.id,
        track,
        playedAt: h.played_at,
        source,
      });
    }

    const mixRows = this.db
      .prepare(
        `SELECT id, headline, prompt_used, script, track_ids_json, created_at
         FROM saved_mixes
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 10`,
      )
      .all(row.id) as unknown as SavedMixRow[];

    const savedMixes: SavedMixRecord[] = mixRows.map((m) => ({
      id: m.id,
      headline: m.headline,
      promptUsed: m.prompt_used,
      script: m.script,
      trackIds: parseTrackIds(m.track_ids_json),
      createdAt: m.created_at,
    }));

    return {
      profile: rowToProfile(row),
      favoriteIds: new Set(favRows.map((r) => r.track_id).filter((id) => Boolean(TRACK_BY_ID[id]))),
      historyEntries,
      savedMixes,
    };
  }

  getDemoUser(): HydratedUser {
    const user = this.getUserById('usr-demo-01');
    if (!user) {
      this.ensureDemoUser();
      const reseeded = this.getUserById('usr-demo-01');
      if (!reseeded) {
        throw new Error('Failed to initialize demo listener in SQLite.');
      }
      return reseeded;
    }
    return user;
  }

  getUserById(userId: string): HydratedUser | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(userId) as unknown as UserRow | undefined;
    return row ? this.hydrateUserRow(row) : null;
  }

  emailExists(email: string): boolean {
    const row = this.db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(email.trim().toLowerCase()) as { id: string } | undefined;
    return Boolean(row);
  }

  createUser(params: { email: string; displayName: string; password: string }): HydratedUser {
    const id = `usr-${crypto.randomUUID().slice(0, 8)}`;
    const normalizedEmail = params.email.trim().toLowerCase();
    const nowIso = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO users (
          id, email, display_name, bio, plan_label, password_hash,
          preferred_genres_json, min_bpm, max_bpm, preferred_energy,
          mood_preference, diversity_level, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        normalizedEmail,
        params.displayName.trim(),
        'Building personalized acoustic journeys with Spotify AI DJ Engine.',
        'AI DJ SQLite Studio',
        hashPassword(params.password),
        JSON.stringify(DEFAULT_USER_PREFERENCES.preferredGenres),
        DEFAULT_USER_PREFERENCES.minBpm,
        DEFAULT_USER_PREFERENCES.maxBpm,
        DEFAULT_USER_PREFERENCES.preferredEnergy,
        DEFAULT_USER_PREFERENCES.moodPreference,
        DEFAULT_USER_PREFERENCES.diversityLevel,
        nowIso,
        nowIso,
      );

    const insertFav = this.db.prepare(
      'INSERT OR IGNORE INTO user_favorites (user_id, track_id, created_at) VALUES (?, ?, ?)',
    );
    insertFav.run(id, 'trk-01', nowIso);
    insertFav.run(id, 'trk-07', nowIso);

    const created = this.getUserById(id);
    if (!created) {
      throw new Error('Failed to read newly created SQLite user.');
    }
    return created;
  }

  authenticateUser(email: string, password: string): HydratedUser | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(email.trim().toLowerCase()) as unknown as UserRow | undefined;
    if (!row) return null;
    if (!verifyPassword(password, row.password_hash)) return null;
    return this.hydrateUserRow(row);
  }

  issueSessionToken(userId: string, ttlMs = 1000 * 60 * 60 * 24): string {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashSessionToken(rawToken);
    const expiresAt = Date.now() + ttlMs;
    const nowIso = new Date().toISOString();

    // Opportunistically prune expired sessions
    this.db.prepare('DELETE FROM auth_sessions WHERE expires_at <= ?').run(Date.now());
    this.db
      .prepare(
        'INSERT INTO auth_sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
      )
      .run(tokenHash, userId, expiresAt, nowIso);
    return rawToken;
  }

  resolveSessionToken(rawToken: string): HydratedUser | null {
    const tokenHash = hashSessionToken(rawToken);
    const session = this.db
      .prepare('SELECT user_id, expires_at FROM auth_sessions WHERE token_hash = ?')
      .get(tokenHash) as unknown as SessionRow | undefined;

    if (!session) return null;
    if (session.expires_at <= Date.now()) {
      this.db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(tokenHash);
      return null;
    }
    return this.getUserById(session.user_id);
  }

  revokeSessionToken(rawToken: string): void {
    const tokenHash = hashSessionToken(rawToken);
    this.db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(tokenHash);
  }

  updateUserProfile(
    userId: string,
    payload: { displayName: string; bio: string; preferences: UserPreferences },
  ): HydratedUser | null {
    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(
        `UPDATE users
         SET display_name = ?,
             bio = ?,
             preferred_genres_json = ?,
             min_bpm = ?,
             max_bpm = ?,
             preferred_energy = ?,
             mood_preference = ?,
             diversity_level = ?,
             updated_at = ?
         WHERE id = ?`,
      )
      .run(
        payload.displayName,
        payload.bio,
        JSON.stringify(payload.preferences.preferredGenres),
        payload.preferences.minBpm,
        payload.preferences.maxBpm,
        payload.preferences.preferredEnergy,
        payload.preferences.moodPreference,
        payload.preferences.diversityLevel,
        nowIso,
        userId,
      );
    if (res.changes === 0) return null;
    return this.getUserById(userId);
  }

  toggleFavorite(userId: string, trackId: string): { isFavorite: boolean; user: HydratedUser } {
    const existing = this.db
      .prepare('SELECT 1 AS found FROM user_favorites WHERE user_id = ? AND track_id = ?')
      .get(userId, trackId) as { found: number } | undefined;

    let isFavorite: boolean;
    if (existing) {
      this.db
        .prepare('DELETE FROM user_favorites WHERE user_id = ? AND track_id = ?')
        .run(userId, trackId);
      isFavorite = false;
    } else {
      this.db
        .prepare('INSERT INTO user_favorites (user_id, track_id, created_at) VALUES (?, ?, ?)')
        .run(userId, trackId, new Date().toISOString());
      isFavorite = true;
    }

    const updated = this.getUserById(userId) ?? this.getDemoUser();
    return { isFavorite, user: updated };
  }

  recordPlayHistory(
    userId: string,
    track: Track,
    source: HistoryEntry['source'],
  ): HydratedUser {
    const id = `hist-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const playedAt = new Date().toISOString();
    this.db
      .prepare(
        'INSERT INTO listening_history (id, user_id, track_id, source, played_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run(id, userId, track.id, source, playedAt);

    // Keep latest 60 rows per user to keep SQLite compact and fast
    this.db
      .prepare(
        `DELETE FROM listening_history
         WHERE user_id = ?
           AND id NOT IN (
             SELECT id FROM listening_history
             WHERE user_id = ?
             ORDER BY played_at DESC
             LIMIT 60
           )`,
      )
      .run(userId, userId);

    return this.getUserById(userId) ?? this.getDemoUser();
  }

  saveCuratedMix(
    userId: string,
    commentary: DJCommentary,
    trackIds: string[],
  ): HydratedUser {
    const safeTrackIds = trackIds
      .filter((id) => typeof id === 'string' && Boolean(TRACK_BY_ID[id]))
      .slice(0, 20);
    if (safeTrackIds.length === 0) {
      return this.getUserById(userId) ?? this.getDemoUser();
    }

    const id = `mix-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const createdAt = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO saved_mixes (id, user_id, headline, prompt_used, script, track_ids_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        userId,
        commentary.headline.trim().slice(0, 100) || 'AI DJ Session',
        commentary.promptUsed.trim().slice(0, 320) || 'AI DJ Curation',
        commentary.script.trim().slice(0, 500) || 'Session curated.',
        JSON.stringify(safeTrackIds),
        createdAt,
      );

    // Retain latest 15 curated mixes per user
    this.db
      .prepare(
        `DELETE FROM saved_mixes
         WHERE user_id = ?
           AND id NOT IN (
             SELECT id FROM saved_mixes
             WHERE user_id = ?
             ORDER BY created_at DESC
             LIMIT 15
           )`,
      )
      .run(userId, userId);

    return this.getUserById(userId) ?? this.getDemoUser();
  }

  close(): void {
    this.db.close();
  }
}
