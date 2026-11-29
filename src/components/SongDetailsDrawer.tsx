import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Globe, Heart, Loader2, Play, Plus, X } from 'lucide-react';
import { computeTransitionAnalysis, formatDuration } from '../engine/acousticEngine';
import type { SearchGroundingResult, Track } from '../types/dj';
import { AlbumCover } from './AlbumCover';

interface SongDetailsDrawerProps {
  track: Track | null;
  catalog: Track[];
  currentTrackId: string;
  favoriteSet: Set<string>;
  onClose: () => void;
  onPlayTrack: (trackId: string) => void;
  onAddToQueue: (trackId: string) => void;
  onToggleFavorite: (trackId: string) => void;
  onSelectTrack: (track: Track) => void;
}

export function SongDetailsDrawer({
  track,
  catalog,
  currentTrackId,
  favoriteSet,
  onClose,
  onPlayTrack,
  onAddToQueue,
  onToggleFavorite,
  onSelectTrack,
}: SongDetailsDrawerProps) {
  const [webLoading, setWebLoading] = useState(false);
  const [webError, setWebError] = useState<string | null>(null);
  const [webContext, setWebContext] = useState<SearchGroundingResult | null>(null);

  useEffect(() => {
    setWebContext(null);
    setWebError(null);
    setWebLoading(false);
  }, [track?.id]);

  useEffect(() => {
    if (!track) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [track, onClose]);

  const similarTracks = useMemo(() => {
    if (!track) return [];
    return catalog
      .filter((candidate) => candidate.id !== track.id)
      .map((candidate) => ({
        track: candidate,
        analysis: computeTransitionAnalysis(track, candidate),
      }))
      .sort((a, b) => b.analysis.overallScore - a.analysis.overallScore)
      .slice(0, 5);
  }, [track, catalog]);

  if (!track) return null;

  const isLiked = favoriteSet.has(track.id);
  const isCurrent = track.id === currentTrackId;

  const handleFetchWebContext = async () => {
    setWebLoading(true);
    setWebError(null);
    try {
      const res = await fetch('/api/search/grounding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: `Latest music news, recent releases, labels, and live tour updates for ${track.artist} in ${track.genre}`,
          trackContext: {
            title: track.title,
            artist: track.artist,
            genre: track.genre,
            bpm: track.bpm,
          },
        }),
      });
      const data = (await res.json()) as Partial<SearchGroundingResult> & { error?: string };
      if (!res.ok || !data.answer) {
        setWebError(data.error ?? 'Could not fetch live artist context.');
        return;
      }
      setWebContext({
        query: data.query ?? track.artist,
        answer: data.answer,
        sources: Array.isArray(data.sources) ? data.sources : [],
        searchedAt: data.searchedAt ?? new Date().toISOString(),
      });
    } catch {
      setWebError('Network error while fetching live web context.');
    } finally {
      setWebLoading(false);
    }
  };

  const featureRows = [
    { label: 'Energy', value: track.energy },
    { label: 'Danceability', value: track.danceability },
    { label: 'Valence (Mood)', value: track.valence },
    { label: 'Acousticness', value: track.acousticness },
    { label: 'Instrumentalness', value: track.instrumentalness },
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Track acoustic details for ${track.title}`}
        className="relative z-10 w-full max-w-md bg-[#12151A] border-l border-white/[0.1] h-full overflow-y-auto flex flex-col"
      >
        <div className="sticky top-0 z-10 bg-[#12151A]/95 backdrop-blur-sm px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-[#1DB954] font-medium">Track Acoustic Inspector</p>
            <h2 className="font-display text-base font-bold text-[#F4F6F8] truncate">
              {track.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close track details"
            className="p-2 rounded-lg text-[#9BA3B0] hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-6 flex-1">
          {/* Artwork & Primary Actions */}
          <div className="flex items-start gap-4">
            <AlbumCover track={track} sizeClass="w-24 h-24" roundedClass="rounded-lg" />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-lg font-display font-bold text-[#F4F6F8] leading-snug">
                {track.title}
              </div>
              <div className="text-sm text-[#CBD2DC]">{track.artist}</div>
              <div className="text-xs text-[#8B94A3]">
                {track.album} · {track.genre} · {track.year}
              </div>
              <div className="font-mono text-xs tabular-nums text-[#9BA3B0] pt-1">
                {formatDuration(track.durationSec)} · {track.loudnessDb} dBFS
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onPlayTrack(track.id)}
              className="flex-1 px-4 py-2.5 rounded-lg bg-[#1DB954] hover:bg-[#1ED760] text-[#07120B] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{isCurrent ? 'Playing on Deck' : 'Play Now'}</span>
            </button>
            <button
              type="button"
              onClick={() => onAddToQueue(track.id)}
              className="px-3.5 py-2.5 rounded-lg bg-[#1A1F27] hover:bg-[#232A35] border border-white/10 text-xs font-medium text-[#F4F6F8] flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Queue</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleFavorite(track.id)}
              aria-label={isLiked ? `Remove ${track.title} from Liked Songs` : `Save ${track.title} to Liked Songs`}
              className={`p-2.5 rounded-lg border transition-colors ${
                isLiked
                  ? 'bg-[#1DB954]/15 border-[#1DB954]/40 text-[#1DB954]'
                  : 'bg-[#1A1F27] border-white/10 text-[#9BA3B0] hover:text-white'
              }`}
            >
              <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
            </button>
          </div>

          {/* Tempo & Harmonic Identity */}
          <div className="grid grid-cols-3 gap-3 p-3.5 rounded-lg bg-[#0E1116] border border-white/[0.07]">
            <div>
              <div className="text-[11px] text-[#8B94A3]">Tempo</div>
              <div className="font-mono text-base font-semibold tabular-nums text-[#F4F6F8] mt-0.5">
                {track.bpm} BPM
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#8B94A3]">Camelot Key</div>
              <div className="font-mono text-base font-semibold tabular-nums text-[#1DB954] mt-0.5">
                {track.camelotKey}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#8B94A3]">Musical Key</div>
              <div className="font-mono text-base font-semibold tabular-nums text-[#CBD2DC] mt-0.5">
                {track.musicalKey}
              </div>
            </div>
          </div>

          {/* Live Artist & Release Intel (Google Search Grounding) */}
          <div className="rounded-xl bg-[#0E1116] border border-white/[0.08] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Globe className="w-4 h-4 text-[#1DB954] shrink-0" />
                <span className="text-xs font-semibold text-[#F4F6F8] truncate">
                  Live Artist & Release Brief
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleFetchWebContext()}
                disabled={webLoading}
                className="px-2.5 py-1 rounded-md bg-[#181D24] hover:bg-[#222933] border border-white/10 text-[11px] font-medium text-[#E2E8F0] flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {webLoading ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Searching...</span>
                  </>
                ) : (
                  <span>{webContext ? 'Refresh Web Intel' : 'Fetch Google Search Intel'}</span>
                )}
              </button>
            </div>

            {webError && (
              <p role="alert" className="text-xs text-amber-300">
                {webError}
              </p>
            )}

            {webContext ? (
              <div className="space-y-2.5">
                <p className="text-xs leading-relaxed text-[#CBD2DC]">{webContext.answer}</p>
                {webContext.sources.length > 0 && (
                  <div className="pt-2 border-t border-white/[0.06] space-y-1">
                    <div className="text-[11px] text-[#8B94A3]">Verified Web Sources</div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      {webContext.sources.map((src) => (
                        <a
                          key={src.uri}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-[#1DB954] hover:underline inline-flex items-center gap-1 max-w-full truncate"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">{src.title}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#8B94A3]">
                Pull up-to-date tour dates, label releases, and artist notes grounded in Google Search.
              </p>
            )}
          </div>

          {/* Acoustic Feature Bars */}
          <div className="space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#F4F6F8]">
              Acoustic Feature Vector
            </h3>
            {featureRows.map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-[#9BA3B0]">{row.label}</span>
                  <span className="font-mono tabular-nums text-[#F4F6F8]">
                    {Math.round(row.value * 100)}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#1DB954]"
                    style={{ width: `${Math.round(row.value * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Similar Songs / Harmonic Matches */}
          <div className="space-y-3 pt-2 border-t border-white/[0.07]">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#F4F6F8]">
                Harmonically Similar Tracks
              </h3>
              <p className="text-xs text-[#8B94A3] mt-0.5">
                Ranked by Camelot wheel compatibility, BPM lock, and energy flow
              </p>
            </div>
            <ul className="space-y-2">
              {similarTracks.map(({ track: sim, analysis }) => (
                <li
                  key={sim.id}
                  className="p-2.5 rounded-lg bg-[#0E1116] border border-white/[0.06] flex items-center justify-between gap-2.5"
                >
                  <button
                    type="button"
                    onClick={() => onSelectTrack(sim)}
                    className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                  >
                    <AlbumCover track={sim} sizeClass="w-9 h-9" roundedClass="rounded" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#F4F6F8] truncate hover:underline">
                        {sim.title}
                      </div>
                      <div className="text-[11px] text-[#8B94A3] truncate">
                        {sim.artist} · {analysis.harmonicRelation} · {sim.bpm} BPM
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#1DB954]">
                      {analysis.overallScore}%
                    </span>
                    <button
                      type="button"
                      onClick={() => onAddToQueue(sim.id)}
                      aria-label={`Queue ${sim.title}`}
                      className="p-1.5 rounded bg-[#181D24] hover:bg-white/10 text-[#CBD2DC]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </aside>
    </div>
  );
}
