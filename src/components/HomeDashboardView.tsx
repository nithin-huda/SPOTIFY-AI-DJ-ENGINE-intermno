import { Heart, Info, Play, Plus, Radio, Sparkles } from 'lucide-react';
import { formatDuration } from '../engine/acousticEngine';
import type { CuratedMix, SessionState, Track, UserProfile } from '../types/dj';
import { AlbumCover } from './AlbumCover';

interface HomeDashboardViewProps {
  user: UserProfile;
  session: SessionState;
  mixes: CuratedMix[];
  favoriteSet: Set<string>;
  isPlaying: boolean;
  onPlayTrack: (trackId: string, source?: 'deck' | 'queue' | 'search' | 'mix') => void;
  onPlayMix: (mixId: string) => void;
  onToggleFavorite: (trackId: string) => void;
  onAddToQueue: (trackId: string) => void;
  onInspectTrack: (track: Track) => void;
  onNavigate: (view: 'studio' | 'liked' | 'history' | 'search' | 'transitions') => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function HomeDashboardView({
  user,
  session,
  mixes,
  favoriteSet,
  isPlaying,
  onPlayTrack,
  onPlayMix,
  onToggleFavorite,
  onAddToQueue,
  onInspectTrack,
  onNavigate,
}: HomeDashboardViewProps) {
  const { currentTrack, recommendations, historyEntries } = session;

  // Deduplicate recent history tracks for Jump Back In shelf
  const recentUnique: Track[] = [];
  const seenRecent = new Set<string>();
  for (const entry of historyEntries) {
    if (!seenRecent.has(entry.track.id)) {
      seenRecent.add(entry.track.id);
      recentUnique.push(entry.track);
    }
    if (recentUnique.length >= 5) break;
  }

  return (
    <div className="space-y-8">
      {/* Greeting & Spotify Quick-Pick 6-Card Grid */}
      <section aria-label="Quick picks" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F6F8]">
              {getGreeting()}, {user.displayName}
            </h1>
            <p className="text-xs text-[#8B94A3] mt-1">
              Tuned to {user.preferences.moodPreference} · {user.preferences.minBpm}–{user.preferences.maxBpm} BPM · {user.preferences.preferredGenres.join(', ')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="px-3.5 py-2 rounded-lg bg-[#1A1F27] hover:bg-[#232A35] border border-white/10 text-xs font-medium text-[#F4F6F8] flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <Radio className="w-3.5 h-3.5 text-[#1DB954]" />
            <span>Open AI DJ Studio</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {/* Liked Songs Quick Tile */}
          <div className="group rounded-lg bg-[#14181F] hover:bg-[#1B2029] border border-white/[0.07] overflow-hidden flex items-center justify-between pr-3 transition-colors">
            <button
              type="button"
              onClick={() => onNavigate('liked')}
              className="flex items-center gap-3.5 flex-1 min-w-0 text-left focus-visible:outline-none"
            >
              <div className="w-16 h-16 shrink-0 bg-gradient-to-br from-[#1DB954] to-[#0D5B2B] flex items-center justify-center">
                <Heart className="w-6 h-6 text-[#07120B] fill-current" />
              </div>
              <div className="min-w-0 py-2">
                <div className="text-sm font-semibold text-[#F4F6F8] truncate">Liked Songs</div>
                <div className="text-xs text-[#8B94A3] tabular-nums">
                  {favoriteSet.size} saved tracks
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('liked')}
              aria-label="Open Liked Songs"
              className="w-10 h-10 rounded-full bg-[#1DB954] text-[#07120B] flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity shadow-lg shrink-0"
            >
              <Play className="w-4 h-4 fill-current ml-0.5" />
            </button>
          </div>

          {/* 5 Curated AI Mix Quick Tiles */}
          {mixes.slice(0, 5).map((mix) => (
            <div
              key={mix.id}
              className="group rounded-lg bg-[#14181F] hover:bg-[#1B2029] border border-white/[0.07] overflow-hidden flex items-center justify-between pr-3 transition-colors"
            >
              <button
                type="button"
                onClick={() => onPlayMix(mix.id)}
                className="flex items-center gap-3.5 flex-1 min-w-0 text-left focus-visible:outline-none"
              >
                <div className="w-16 h-16 shrink-0 overflow-hidden bg-[#0E1115]">
                  <img
                    src={mix.coverUrl}
                    alt={`${mix.title} artwork`}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover ${mix.artZoom ? 'scale-[1.18]' : ''}`}
                  />
                </div>
                <div className="min-w-0 py-2">
                  <div className="text-sm font-semibold text-[#F4F6F8] truncate">{mix.title}</div>
                  <div className="text-xs text-[#8B94A3] truncate">{mix.mood} Mix</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => onPlayMix(mix.id)}
                aria-label={`Play ${mix.title}`}
                className="w-10 h-10 rounded-full bg-[#1DB954] text-[#07120B] flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity shadow-lg shrink-0"
              >
                <Play className="w-4 h-4 fill-current ml-0.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* AI DJ Spotlight Banner */}
      <section
        aria-label="Active AI DJ session spotlight"
        className="rounded-xl bg-[#12151A] border border-white/[0.08] p-5 flex flex-col md:flex-row md:items-center justify-between gap-5"
      >
        <div className="flex items-center gap-4 min-w-0">
          <AlbumCover track={currentTrack} sizeClass="w-16 h-16 sm:w-20 sm:h-20" roundedClass="rounded-lg" />
          <div className="min-w-0">
            <div className="text-xs font-medium text-[#1DB954] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI DJ Session Active · {isPlaying ? 'Playing Live' : 'Ready on Deck A'}</span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#F4F6F8] truncate mt-0.5">
              {session.commentary.headline}
            </h2>
            <p className="text-xs text-[#9BA3B0] line-clamp-2 mt-1 max-w-2xl">
              {session.commentary.script}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onPlayTrack(currentTrack.id, 'deck')}
            className="px-4 py-2.5 rounded-lg bg-[#1DB954] hover:bg-[#1ED760] text-[#07120B] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Play Active Set</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('transitions')}
            className="px-3.5 py-2.5 rounded-lg bg-[#1A1F27] hover:bg-[#232A35] border border-white/10 text-xs font-medium text-[#F4F6F8] whitespace-nowrap shrink-0"
          >
            Smart Queue ({session.queue.length})
          </button>
        </div>
      </section>

      {/* Made For You — Spotify Album Cards Shelf */}
      <section aria-label="Made for you mixes" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-[#F4F6F8]">
            Made For {user.displayName}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('search')}
            className="text-xs font-medium text-[#9BA3B0] hover:text-white transition-colors"
          >
            Explore Catalog
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
          {mixes.map((mix) => (
            <div
              key={mix.id}
              className="group rounded-xl bg-[#12151A] hover:bg-[#191E26] border border-white/[0.07] p-3.5 transition-colors flex flex-col"
            >
              <div className="relative aspect-square rounded-lg overflow-hidden bg-[#0E1115] mb-3">
                <img
                  src={mix.coverUrl}
                  alt={`${mix.title} cover`}
                  referrerPolicy="no-referrer"
                  className={`w-full h-full object-cover ${mix.artZoom ? 'scale-[1.18]' : ''}`}
                />
                <button
                  type="button"
                  onClick={() => onPlayMix(mix.id)}
                  aria-label={`Start ${mix.title}`}
                  className="absolute right-2.5 bottom-2.5 w-11 h-11 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#07120B] flex items-center justify-center shadow-xl translate-y-1 opacity-0 group-hover:opacity-100 group-hover:translate-y-0 focus-visible:opacity-100 transition-all"
                >
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                </button>
              </div>
              <div className="text-sm font-semibold text-[#F4F6F8] truncate">{mix.title}</div>
              <p className="text-xs text-[#8B94A3] line-clamp-2 mt-1 leading-relaxed">
                {mix.subtitle}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Recommended For Your Acoustic Profile */}
      <section aria-label="Recommended for your mood" className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-[#F4F6F8]">
              Recommended For Your Acoustic Profile
            </h2>
            <p className="text-xs text-[#8B94A3] mt-0.5">
              Ranked live from harmonic compatibility, BPM flow, and your saved genre preferences
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="text-xs font-medium text-[#9BA3B0] hover:text-white transition-colors"
          >
            Live Stream
          </button>
        </div>

        <div className="rounded-xl bg-[#12151A] border border-white/[0.08] divide-y divide-white/[0.06]">
          {recommendations.slice(0, 5).map((rec) => {
            const isLiked = favoriteSet.has(rec.track.id);
            return (
              <div
                key={rec.track.id}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.025] transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <AlbumCover track={rec.track} sizeClass="w-11 h-11" roundedClass="rounded" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onInspectTrack(rec.track)}
                        className="text-sm font-medium text-[#F4F6F8] hover:underline truncate text-left"
                      >
                        {rec.track.title}
                      </button>
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#1DB954] shrink-0">
                        {rec.matchScore}%
                      </span>
                    </div>
                    <div className="text-xs text-[#8B94A3] truncate">
                      {rec.track.artist} · {rec.reason} · {formatDuration(rec.track.durationSec)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(rec.track.id)}
                    aria-label={isLiked ? `Remove ${rec.track.title} from liked songs` : `Like ${rec.track.title}`}
                    className={`p-2 rounded-md transition-colors ${
                      isLiked
                        ? 'text-[#1DB954] hover:bg-white/[0.06]'
                        : 'text-[#8B94A3] hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onInspectTrack(rec.track)}
                    aria-label={`Inspect acoustic details for ${rec.track.title}`}
                    className="p-2 rounded-md text-[#8B94A3] hover:text-white hover:bg-white/[0.06] transition-colors"
                  >
                    <Info className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddToQueue(rec.track.id)}
                    aria-label={`Add ${rec.track.title} to smart queue`}
                    className="px-2.5 py-1.5 rounded-md bg-[#1A1F27] hover:bg-[#252D38] border border-white/10 text-xs font-medium text-[#E2E8F0] flex items-center gap-1 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Queue</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlayTrack(rec.track.id, 'deck')}
                    aria-label={`Play ${rec.track.title}`}
                    className="p-2 rounded-md bg-[#1DB954] hover:bg-[#1ED760] text-[#07120B] transition-colors"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Jump Back In — Recently Played */}
      {recentUnique.length > 0 && (
        <section aria-label="Recently played tracks" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-[#F4F6F8]">Jump Back In</h2>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-medium text-[#9BA3B0] hover:text-white transition-colors"
            >
              View Listening History
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-4">
            {recentUnique.map((track) => (
              <div
                key={track.id}
                className="group rounded-xl bg-[#12151A] hover:bg-[#191E26] border border-white/[0.07] p-3.5 transition-colors"
              >
                <div className="relative aspect-square rounded-lg overflow-hidden bg-[#0E1115] mb-3">
                  <img
                    src={track.coverUrl}
                    alt={`${track.title} cover art`}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover ${track.artZoom ? 'scale-[1.18]' : ''}`}
                  />
                  <button
                    type="button"
                    onClick={() => onPlayTrack(track.id, 'deck')}
                    aria-label={`Play ${track.title} again`}
                    className="absolute right-2.5 bottom-2.5 w-10 h-10 rounded-full bg-[#1DB954] text-[#07120B] flex items-center justify-center shadow-xl opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                  >
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onInspectTrack(track)}
                  className="text-sm font-semibold text-[#F4F6F8] hover:underline truncate block w-full text-left"
                >
                  {track.title}
                </button>
                <div className="text-xs text-[#8B94A3] truncate mt-0.5">
                  {track.artist} · {track.bpm} BPM
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
