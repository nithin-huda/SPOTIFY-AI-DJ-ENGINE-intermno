import { Clock, Heart, Play, Plus } from 'lucide-react';
import { formatDuration } from '../engine/acousticEngine';
import type { HistoryEntry, Track } from '../types/dj';
import { AlbumCover } from './AlbumCover';

interface ListeningHistoryViewProps {
  entries: HistoryEntry[];
  favoriteSet: Set<string>;
  onPlayTrack: (trackId: string, source?: 'deck') => void;
  onAddToQueue: (trackId: string) => void;
  onToggleFavorite: (trackId: string) => void;
  onInspectTrack: (track: Track) => void;
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

const SOURCE_LABELS: Record<HistoryEntry['source'], string> = {
  deck: 'Deck Playback',
  queue: 'Smart Queue',
  search: 'Search Discovery',
  mix: 'Daily Mix',
};

export function ListeningHistoryView({
  entries,
  favoriteSet,
  onPlayTrack,
  onAddToQueue,
  onToggleFavorite,
  onInspectTrack,
}: ListeningHistoryViewProps) {
  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-[#12151A] border border-white/[0.08] p-5 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F4F6F8]">Listening History</h1>
          <p className="text-xs text-[#8B94A3] mt-0.5">
            Recent plays automatically feed the Smart Queue repetition guard and acoustic recommender
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-[#9BA3B0] font-mono tabular-nums shrink-0">
          <Clock className="w-4 h-4 text-[#1DB954]" />
          <span>{entries.length} plays logged</span>
        </div>
      </section>

      <section className="rounded-xl bg-[#12151A] border border-white/[0.08] overflow-hidden">
        {entries.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-[#8B94A3]">
            Start playing any track to record your listening session history.
          </div>
        ) : (
          <ul className="divide-y divide-white/[0.06]" data-testid="history-list">
            {entries.map((entry) => {
              const isLiked = favoriteSet.has(entry.track.id);
              return (
                <li
                  key={entry.id}
                  className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-white/[0.025] transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <AlbumCover track={entry.track} sizeClass="w-10 h-10" roundedClass="rounded" />
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onInspectTrack(entry.track)}
                        className="text-sm font-medium text-[#F4F6F8] hover:underline truncate block text-left"
                      >
                        {entry.track.title}
                      </button>
                      <div className="text-xs text-[#8B94A3] truncate">
                        {entry.track.artist} · {entry.track.bpm} BPM · {entry.track.camelotKey} ·{' '}
                        {SOURCE_LABELS[entry.source]}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden sm:inline font-mono text-xs tabular-nums text-[#737C8A]">
                      {formatRelativeTime(entry.playedAt)} · {formatDuration(entry.track.durationSec)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(entry.track.id)}
                      aria-label={isLiked ? `Unlike ${entry.track.title}` : `Like ${entry.track.title}`}
                      className={`p-2 rounded-md ${
                        isLiked ? 'text-[#1DB954]' : 'text-[#8B94A3] hover:text-white'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddToQueue(entry.track.id)}
                      aria-label={`Add ${entry.track.title} to queue`}
                      className="p-2 rounded-md text-[#9BA3B0] hover:text-white hover:bg-white/[0.06]"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onPlayTrack(entry.track.id, 'deck')}
                      aria-label={`Play ${entry.track.title} again`}
                      className="p-2 rounded-md bg-[#1A1F27] hover:bg-[#1DB954] text-[#F4F6F8] hover:text-[#07120B] transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
