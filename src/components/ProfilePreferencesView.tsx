import { useEffect, useState, type FormEvent } from 'react';
import { Check, LogOut, Save, Sliders, User } from 'lucide-react';
import type { MoodTag, SonicGenre, UserPreferences, UserProfile } from '../types/dj';

interface ProfilePreferencesViewProps {
  user: UserProfile;
  favoriteCount: number;
  historyCount: number;
  saving: boolean;
  saveStatus: string | null;
  saveError: string | null;
  onSaveProfile: (payload: {
    displayName: string;
    bio: string;
    preferences: UserPreferences;
  }) => void;
  onSignOut: () => void;
}

const ALL_GENRES: SonicGenre[] = [
  'Melodic House',
  'Afro Organic',
  'Midnight Synth',
  'Peak Techno',
  'Velvet Downtempo',
];

const MOOD_OPTIONS: Array<{ id: MoodTag; desc: string }> = [
  { id: 'Focus', desc: 'Clean steady pulse & low vocal distraction' },
  { id: 'Late Night', desc: 'Deep nocturnal analog textures' },
  { id: 'Sunset', desc: 'Warm organic rhythm & sunlit chords' },
  { id: 'Workout', desc: 'High energy & driving percussion' },
  { id: 'Chill', desc: 'Relaxed downtempo & acoustic warmth' },
];

export function ProfilePreferencesView({
  user,
  favoriteCount,
  historyCount,
  saving,
  saveStatus,
  saveError,
  onSaveProfile,
  onSignOut,
}: ProfilePreferencesViewProps) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [bio, setBio] = useState(user.bio);
  const [preferredGenres, setPreferredGenres] = useState<SonicGenre[]>(
    user.preferences.preferredGenres,
  );
  const [minBpm, setMinBpm] = useState(user.preferences.minBpm);
  const [maxBpm, setMaxBpm] = useState(user.preferences.maxBpm);
  const [preferredEnergy, setPreferredEnergy] = useState(user.preferences.preferredEnergy);
  const [moodPreference, setMoodPreference] = useState<MoodTag>(user.preferences.moodPreference);
  const [diversityLevel, setDiversityLevel] = useState(user.preferences.diversityLevel);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(user.displayName);
    setBio(user.bio);
    setPreferredGenres(user.preferences.preferredGenres);
    setMinBpm(user.preferences.minBpm);
    setMaxBpm(user.preferences.maxBpm);
    setPreferredEnergy(user.preferences.preferredEnergy);
    setMoodPreference(user.preferences.moodPreference);
    setDiversityLevel(user.preferences.diversityLevel);
  }, [user]);

  const toggleGenre = (genre: SonicGenre) => {
    setLocalError(null);
    setPreferredGenres((prev) => {
      if (prev.includes(genre)) {
        if (prev.length === 1) {
          setLocalError('Select at least one preferred genre.');
          return prev;
        }
        return prev.filter((g) => g !== genre);
      }
      return [...prev, genre];
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const trimmedName = displayName.trim();
    if (trimmedName.length < 2) {
      setLocalError('Display name must be at least 2 characters.');
      return;
    }
    if (preferredGenres.length === 0) {
      setLocalError('Select at least one preferred genre.');
      return;
    }
    const safeMin = Math.min(minBpm, maxBpm - 4);
    const safeMax = Math.max(maxBpm, safeMin + 4);

    onSaveProfile({
      displayName: trimmedName,
      bio: bio.trim(),
      preferences: {
        preferredGenres,
        minBpm: safeMin,
        maxBpm: safeMax,
        preferredEnergy,
        moodPreference,
        diversityLevel,
      },
    });
  };

  const initials = user.displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const joinedLabel = new Date(user.createdAt).toLocaleDateString(undefined, {
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="space-y-6">
      {/* Spotify Profile Banner */}
      <section className="rounded-xl bg-gradient-to-b from-[#1A242D] to-[#12151A] border border-white/[0.08] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#1DB954] text-[#07120B] font-display text-2xl font-bold flex items-center justify-center shrink-0">
            {initials || <User className="w-8 h-8" />}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#1DB954]">{user.planLabel}</p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F6F8] truncate">
              {user.displayName}
            </h1>
            <div className="mt-1 text-xs text-[#9BA3B0] flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{user.email}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{favoriteCount} liked songs</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{historyCount} plays</span>
              <span aria-hidden="true">·</span>
              <span>Member since {joinedLabel}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="self-start sm:self-auto px-4 py-2 rounded-lg bg-[#1A1F27] hover:bg-rose-500/15 border border-white/10 hover:border-rose-400/40 text-xs font-medium text-[#CBD2DC] hover:text-rose-300 flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </section>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-[1fr_1.25fr] gap-6 items-start">
        {/* Left: Listener Identity */}
        <section className="rounded-xl bg-[#12151A] border border-white/[0.08] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-[#1DB954]" />
            <h2 className="font-display text-base font-semibold text-[#F4F6F8]">
              Listener Profile
            </h2>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-display-name" className="block text-xs font-medium text-[#CBD2DC]">
              Display Name
            </label>
            <input
              id="profile-display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={48}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/12 text-sm text-[#F4F6F8] focus:outline-none focus:border-[#1DB954]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-bio" className="block text-xs font-medium text-[#CBD2DC]">
              DJ Bio & Sonic Taste
            </label>
            <textarea
              id="profile-bio"
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={220}
              placeholder="Describe the moods, tempos, or club sounds you enjoy..."
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/12 text-sm text-[#F4F6F8] placeholder:text-[#6B7482] focus:outline-none focus:border-[#1DB954] resize-none"
            />
          </div>

          <div className="pt-2 border-t border-white/[0.07] space-y-2">
            <div className="text-xs font-medium text-[#CBD2DC]">Default Listening Mood</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {MOOD_OPTIONS.map((m) => {
                const active = moodPreference === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMoodPreference(m.id)}
                    className={`text-left px-3 py-2.5 rounded-lg border transition-colors ${
                      active
                        ? 'bg-[#1DB954]/12 border-[#1DB954]/50 text-[#F4F6F8]'
                        : 'bg-[#0E1116] border-white/[0.07] text-[#9BA3B0] hover:border-white/20 hover:text-white'
                    }`}
                  >
                    <div className="text-xs font-semibold">{m.id}</div>
                    <div className="text-[11px] text-[#8B94A3] mt-0.5">{m.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right: Acoustic Engine Preferences */}
        <section className="rounded-xl bg-[#12151A] border border-white/[0.08] p-5 space-y-5">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#1DB954]" />
            <div>
              <h2 className="font-display text-base font-semibold text-[#F4F6F8]">
                Acoustic & Smart Queue Preferences
              </h2>
              <p className="text-xs text-[#8B94A3]">
                Saving immediately recalibrates your live recommendations and queue ranking weights
              </p>
            </div>
          </div>

          {/* Preferred Genres */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-[#CBD2DC]">Preferred Genres</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {ALL_GENRES.map((genre) => {
                const selected = preferredGenres.includes(genre);
                return (
                  <button
                    key={genre}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleGenre(genre)}
                    className={`px-3 py-2 rounded-lg border text-xs font-medium flex items-center justify-between gap-2 transition-colors whitespace-nowrap ${
                      selected
                        ? 'bg-[#1DB954]/15 border-[#1DB954]/50 text-[#F4F6F8]'
                        : 'bg-[#0E1116] border-white/[0.07] text-[#9BA3B0] hover:text-white hover:border-white/20'
                    }`}
                  >
                    <span className="truncate">{genre}</span>
                    {selected && <Check className="w-3.5 h-3.5 text-[#1DB954] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tempo Window */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/[0.07]">
            <label className="block space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-[#9BA3B0]">Minimum Tempo</span>
                <span className="font-mono tabular-nums text-[#F4F6F8]">{minBpm} BPM</span>
              </div>
              <input
                type="range"
                min={85}
                max={130}
                step={1}
                value={minBpm}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setMinBpm(v);
                  if (v >= maxBpm - 4) setMaxBpm(Math.min(145, v + 4));
                }}
                className="studio-slider w-full"
              />
            </label>

            <label className="block space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-[#9BA3B0]">Maximum Tempo</span>
                <span className="font-mono tabular-nums text-[#F4F6F8]">{maxBpm} BPM</span>
              </div>
              <input
                type="range"
                min={100}
                max={145}
                step={1}
                value={maxBpm}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setMaxBpm(v);
                  if (v <= minBpm + 4) setMinBpm(Math.max(85, v - 4));
                }}
                className="studio-slider w-full"
              />
            </label>
          </div>

          {/* Energy & Diversity Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-[#9BA3B0]">Preferred Energy</span>
                <span className="font-mono tabular-nums text-[#1DB954]">
                  {Math.round(preferredEnergy * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.2}
                max={0.98}
                step={0.02}
                value={preferredEnergy}
                onChange={(e) => setPreferredEnergy(Number(e.target.value))}
                className="studio-slider w-full"
              />
            </label>

            <label className="block space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-[#9BA3B0]">Artist & Genre Diversity</span>
                <span className="font-mono tabular-nums text-[#F4F6F8]">
                  {Math.round(diversityLevel * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={diversityLevel}
                onChange={(e) => setDiversityLevel(Number(e.target.value))}
                className="studio-slider w-full"
              />
            </label>
          </div>

          {/* Status & Save Action */}
          {(localError || saveError) && (
            <div
              role="alert"
              className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg px-3 py-2"
            >
              {localError ?? saveError}
            </div>
          )}

          {saveStatus && !localError && !saveError && (
            <div
              role="status"
              className="text-xs text-[#1DB954] bg-[#1DB954]/10 border border-[#1DB954]/25 rounded-lg px-3 py-2 flex items-center gap-2"
            >
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{saveStatus}</span>
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-lg bg-[#1DB954] hover:bg-[#1ED760] text-[#07120B] text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving Preferences...' : 'Save Preferences'}</span>
            </button>
          </div>
        </section>
      </form>
    </div>
  );
}
