import { Heart, Info, Play, Plus } from 'lucide-react';
import { formatDuration } from '../engine/acousticEngine';
import type { Track, UserProfile } from '../types/dj';
import { AlbumCover } from './AlbumCover';

interface LikedSongsViewProps {
  user: UserProfile;
  tracks: Track[];
  currentTrackId: string;
  onPlayTrack: (trackId: string, source?: 'deck') => void;
  onToggleFavorite: (trackId: string) => void;
  onAddToQueue: (trackId: string) => void;
  onInspectTrack: (track: Track) => void;
  onExploreCatalog: () => void;
}

export function LikedSongsView({
  user,
  tracks,
  currentTrackId,
  onPlayTrack,
  onToggleFavorite,
  onAddToQueue,
  onInspectTrack,
  onExploreCatalog,
}: LikedSongsViewProps) {
  const totalSec = tracks.reduce((sum, t) => sum + t.durationSec, 0);

  return (
    <div className="space-y-6">
      {/* Spotify Liked Songs Hero Header */}
      <section className="rounded-xl bg-gradient-to-b from-[#173624] to-[#12151A] border border-white/[0.08] p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
        <div className="flex items-center gap-5">
          <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-xl bg-gradient-to-br from-[#1DB954] to-[#0D5B2B] flex items-center justify-center shrink-0 shadow-xl">
            <Heart className="w-12 h-12 text-[#07120B] fill-current" />
          </div>
          <div>
            <p className="text-xs font-medium text-[#1DB954]">Playlist</p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#F4F6F8] mt-1">
              Liked Songs
            </h1>
            <div className="mt-2 text-xs text-[#CBD2DC] flex flex-wrap items-center gap-x-2">
              <span className="font-semibold">{user.displayName}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{tracks.length} songs</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[#9BA3B0]">
                {formatDuration(totalSec)} total
              </span>
            </div>
          </div>
        </div>

        {tracks.length > 0 && (
          <button
            type="button"
            onClick={() => onPlayTrack(tracks[0].id, 'deck')}
            className="self-start sm:self-end px-5 py-2.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#07120B] text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Play Liked Songs</span>
          </button>
        )}
      </section>

      {/* Liked Tracklist */}
      <section className="rounded-xl bg-[#12151A] border border-white/[0.08] overflow-hidden">
        {tracks.length === 0 ? (
          <div className="px-6 py-16 text-center space-y-3">
            <p className="text-base font-semibold text-[#F4F6F8]">Songs you like will appear here</p>
            <p className="text-xs text-[#8B94A3]">
              Tap the heart icon on any track to save it and train your AI DJ recommendations.
            </p>
            <button
              type="button"
              onClick={onExploreCatalog}
              className="px-4 py-2 rounded-lg bg-[#1DB954] text-[#07120B] text-xs font-semibold"
            >
              Browse Songs
            </button>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]" data-testid="liked-songs-list">
            {tracks.map((track, idx) => {
              const isActive = track.id === currentTrackId;
              return (
                <div
                  key={track.id}
                  className={`px-5 py-3 flex items-center justify-between gap-4 hover:bg-white/[0.025] transition-colors ${
                    isActive ? 'bg-[#1DB954]/[0.06]' : ''
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="font-mono text-xs tabular-nums text-[#737C8A] w-5 text-right shrink-0">
                      {idx + 1}
                    </span>
                    <AlbumCover track={track} sizeClass="w-10 h-10" roundedClass="rounded" />
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onInspectTrack(track)}
                        className={`text-sm font-medium hover:underline truncate block text-left ${
                          isActive ? 'text-[#1DB954]' : 'text-[#F4F6F8]'
                        }`}
                      >
                        {track.title}
                      </button>
                      <div className="text-xs text-[#8B94A3] truncate">
                        {track.artist} · {track.album} · {track.bpm} BPM · {track.camelotKey}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden sm:inline font-mono text-xs tabular-nums text-[#8B94A3] mr-2">
                      {formatDuration(track.durationSec)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(track.id)}
                      aria-label={`Remove ${track.title} from Liked Songs`}
                      className="p-2 rounded-md text-[#1DB954] hover:bg-white/[0.06]"
                    >
                      <Heart className="w-4 h-4 fill-current" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectTrack(track)}
                      aria-label={`Inspect ${track.title}`}
                      className="p-2 rounded-md text-[#8B94A3] hover:text-white hover:bg-white/[0.06]"
                    >
                      <Info className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddToQueue(track.id)}
                      aria-label={`Queue ${track.title}`}
                      className="p-2 rounded-md text-[#9BA3B0] hover:text-white hover:bg-white/[0.06]"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onPlayTrack(track.id, 'deck')}
                      aria-label={`Play ${track.title}`}
                      className="p-2 rounded-md bg-[#1A1F27] hover:bg-[#1DB954] text-[#F4F6F8] hover:text-[#07120B] transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
