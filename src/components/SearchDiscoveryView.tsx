import { useMemo, useState, type FormEvent } from 'react';
import { ExternalLink, Globe, Heart, Info, Loader2, Play, Plus, Search, X } from 'lucide-react';
import { acousticMatchScore, formatDuration } from '../engine/acousticEngine';
import type { AcousticProfile, SearchGroundingResult, SonicGenre, Track } from '../types/dj';
import { AlbumCover } from './AlbumCover';
import { VoiceInputButton } from './VoiceInputButton';

interface SearchDiscoveryViewProps {
  catalog: Track[];
  currentTrackId: string;
  queuedIds: Set<string>;
  favoriteSet: Set<string>;
  profile: AcousticProfile;
  onPlayTrack: (trackId: string, source?: 'search') => void;
  onAddToQueue: (trackId: string) => void;
  onToggleFavorite: (trackId: string) => void;
  onInspectTrack: (track: Track) => void;
}

const BROWSE_CARDS: Array<{
  genre: SonicGenre;
  subtitle: string;
  bpmRange: string;
  surface: string;
}> = [
  {
    genre: 'Melodic House',
    subtitle: 'Deep architectural synths & driving 4/4 grooves',
    bpmRange: '122–125 BPM',
    surface: 'from-[#14432B] to-[#0E1814]',
  },
  {
    genre: 'Afro Organic',
    subtitle: 'Warm percussion & sunlit polyrhythmic basslines',
    bpmRange: '120–122 BPM',
    surface: 'from-[#4A351D] to-[#1A1510]',
  },
  {
    genre: 'Midnight Synth',
    subtitle: 'Nocturnal analog arpeggios & coastal highways',
    bpmRange: '114–118 BPM',
    surface: 'from-[#1C304E] to-[#10151F]',
  },
  {
    genre: 'Peak Techno',
    subtitle: 'High-energy warehouse precision & industrial clarity',
    bpmRange: '126–132 BPM',
    surface: 'from-[#2D3542] to-[#13161B]',
  },
  {
    genre: 'Velvet Downtempo',
    subtitle: 'Organic warmth, acoustic textures & calm focus',
    bpmRange: '92–104 BPM',
    surface: 'from-[#422D24] to-[#171312]',
  },
];

export function SearchDiscoveryView({
  catalog,
  currentTrackId,
  queuedIds,
  favoriteSet,
  profile,
  onPlayTrack,
  onAddToQueue,
  onToggleFavorite,
  onInspectTrack,
}: SearchDiscoveryViewProps) {
  const [query, setQuery] = useState('');
  const [genreFilter, setGenreFilter] = useState<SonicGenre | 'All'>('All');
  const [minBpm, setMinBpm] = useState(85);
  const [minEnergy, setMinEnergy] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // Live Google Search Grounding state
  const [webQuery, setWebQuery] = useState('');
  const [webLoading, setWebLoading] = useState(false);
  const [webError, setWebError] = useState<string | null>(null);
  const [webResult, setWebResult] = useState<SearchGroundingResult | null>(null);

  const WEB_PRESETS = [
    'Latest releases & 2026 live tour dates for Ben Bohmer',
    'Trending melodic house & afro house tracks right now',
    'Keinemusik & Black Coffee recent club sets and collaborations',
  ];

  const runLiveWebSearch = async (searchText: string) => {
    const cleaned = searchText.trim();
    if (cleaned.length < 3) {
      setWebError('Enter at least 3 characters to query live Google Search data.');
      return;
    }
    setWebLoading(true);
    setWebError(null);
    try {
      const res = await fetch('/api/search/grounding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: cleaned }),
      });
      const data = (await res.json()) as Partial<SearchGroundingResult> & { error?: string };
      if (!res.ok || !data.answer) {
        setWebError(data.error ?? 'Unable to fetch Google Search music data.');
        return;
      }
      setWebResult({
        query: data.query ?? cleaned,
        answer: data.answer,
        sources: Array.isArray(data.sources) ? data.sources : [],
        searchedAt: data.searchedAt ?? new Date().toISOString(),
      });
    } catch {
      setWebError('Network error while contacting live search intelligence.');
    } finally {
      setWebLoading(false);
    }
  };

  const handleWebSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runLiveWebSearch(webQuery);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog
      .filter((track) => {
        if (genreFilter !== 'All' && track.genre !== genreFilter) return false;
        if (track.bpm < minBpm) return false;
        if (Math.round(track.energy * 100) < minEnergy) return false;
        if (!q) return true;
        return (
          track.title.toLowerCase().includes(q) ||
          track.artist.toLowerCase().includes(q) ||
          track.album.toLowerCase().includes(q) ||
          track.genre.toLowerCase().includes(q) ||
          track.camelotKey.toLowerCase().includes(q)
        );
      })
      .map((track) => ({
        track,
        matchScore: acousticMatchScore(track, profile),
      }))
      .sort((a, b) => b.matchScore - a.matchScore);
  }, [catalog, genreFilter, minBpm, minEnergy, profile, query]);

  const hasFilters = query.trim().length > 0 || genreFilter !== 'All' || minBpm > 85 || minEnergy > 0;

  return (
    <div className="space-y-6">
      {/* Search Header & Acoustic Filters */}
      <section className="rounded-xl bg-[#12151A] border border-white/[0.08] p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#F4F6F8]">Search & Discover</h1>
            <p className="text-xs text-[#8B94A3] mt-0.5">
              Search songs, artists, albums, or Camelot keys and filter by tempo or energy
            </p>
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setGenreFilter('All');
                setMinBpm(85);
                setMinEnergy(0);
              }}
              className="self-start md:self-auto px-3 py-1.5 rounded-lg bg-[#1A1F27] hover:bg-[#242B35] border border-white/10 text-xs font-medium text-[#CBD2DC] flex items-center gap-1.5"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear Filters</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-4 items-center">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#737C8A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  aria-label="Search songs, artists, albums, or Camelot key"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (voiceError) setVoiceError(null);
                  }}
                  placeholder="What do you want to play? (e.g., Ben Bohmer, Techno, 8A)..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#0B0D10] border border-white/12 text-sm text-[#F4F6F8] placeholder:text-[#6B7482] focus:outline-none focus:border-[#1DB954]"
                />
              </div>
              <VoiceInputButton
                compact
                label="Voice"
                ariaLabel="Speak to search catalog"
                onTranscribed={(transcript) => {
                  setVoiceError(null);
                  setQuery(transcript);
                }}
                onError={(msg) => setVoiceError(msg)}
              />
            </div>
            {voiceError && (
              <p role="alert" className="text-xs text-amber-300">
                {voiceError}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <label className="block space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-[#9BA3B0]">Min Tempo</span>
                <span className="font-mono tabular-nums text-[#F4F6F8]">{minBpm} BPM</span>
              </div>
              <input
                type="range"
                aria-label="Minimum BPM filter"
                min={85}
                max={130}
                step={2}
                value={minBpm}
                onChange={(e) => setMinBpm(Number(e.target.value))}
                className="studio-slider w-full"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-[#9BA3B0]">Min Energy</span>
                <span className="font-mono tabular-nums text-[#F4F6F8]">{minEnergy}%</span>
              </div>
              <input
                type="range"
                aria-label="Minimum energy filter"
                min={0}
                max={90}
                step={5}
                value={minEnergy}
                onChange={(e) => setMinEnergy(Number(e.target.value))}
                className="studio-slider w-full"
              />
            </label>
          </div>
        </div>
      </section>

      {/* Live Web Music Intelligence (Google Search Grounding) */}
      <section
        aria-label="Live music intelligence powered by Google Search"
        className="rounded-xl bg-[#12151A] border border-white/[0.08] p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Globe className="w-4 h-4 text-[#1DB954] shrink-0" />
            <div>
              <h2 className="font-display text-base font-semibold text-[#F4F6F8]">
                Live Music Intelligence
              </h2>
              <p className="text-xs text-[#8B94A3]">
                Real-time artist releases, festival lineups, and music trends grounded with Google Search
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleWebSubmit} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              aria-label="Ask Google Search about artists, releases, or tours"
              value={webQuery}
              onChange={(e) => {
                setWebQuery(e.target.value);
                if (webError) setWebError(null);
              }}
              placeholder="Ask about recent releases, tour dates, remix credits, or trending genres..."
              className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/12 text-sm text-[#F4F6F8] placeholder:text-[#6B7482] focus:outline-none focus:border-[#1DB954]"
            />
            <VoiceInputButton
              disabled={webLoading}
              label="Ask by Voice"
              ariaLabel="Speak a live music search question"
              onTranscribed={(transcript) => {
                setWebError(null);
                setWebQuery(transcript);
                void runLiveWebSearch(transcript);
              }}
              onError={(msg) => setWebError(msg)}
            />
            <button
              type="submit"
              disabled={webLoading}
              className="px-4 py-2.5 rounded-lg bg-[#1DB954] hover:bg-[#1ED760] text-[#07120B] text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {webLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Searching Web...</span>
                </>
              ) : (
                <>
                  <Globe className="w-4 h-4" />
                  <span>Search Web</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="text-xs text-[#737C8A]">Try live queries:</span>
            {WEB_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={webLoading}
                onClick={() => {
                  setWebQuery(preset);
                  void runLiveWebSearch(preset);
                }}
                className="text-xs text-[#9BA3B0] hover:text-[#F4F6F8] underline decoration-white/20 hover:decoration-[#1DB954] underline-offset-4 transition-colors disabled:opacity-50 text-left"
              >
                {preset}
              </button>
            ))}
          </div>
        </form>

        {webError && (
          <div
            role="alert"
            className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2"
          >
            {webError}
          </div>
        )}

        {webResult && (
          <div className="rounded-lg bg-[#0E1116] border border-white/[0.08] p-4 space-y-3">
            <div className="text-xs font-medium text-[#1DB954]">
              Google Search Grounded Result · {webResult.query}
            </div>
            <p className="text-sm leading-relaxed text-[#E2E8F0] whitespace-pre-line">
              {webResult.answer}
            </p>
            {webResult.sources.length > 0 && (
              <div className="pt-2.5 border-t border-white/[0.07] space-y-1.5">
                <div className="text-[11px] font-medium text-[#8B94A3]">Sources</div>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                  {webResult.sources.map((src) => (
                    <a
                      key={src.uri}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-[#1DB954] hover:underline inline-flex items-center gap-1.5 max-w-xs truncate"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">{src.title}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Browse All Genre & Mood Cards */}
      <section aria-label="Browse genres" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-[#F4F6F8]">Browse All</h2>
          {genreFilter !== 'All' && (
            <button
              type="button"
              onClick={() => setGenreFilter('All')}
              className="text-xs text-[#1DB954] hover:underline"
            >
              Show All Genres
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {BROWSE_CARDS.map((card) => {
            const active = genreFilter === card.genre;
            return (
              <button
                key={card.genre}
                type="button"
                onClick={() => setGenreFilter(active ? 'All' : card.genre)}
                className={`text-left rounded-xl p-4 bg-gradient-to-br ${card.surface} border transition-colors ${
                  active ? 'border-[#1DB954]' : 'border-white/[0.08] hover:border-white/25'
                }`}
              >
                <div className="font-display text-sm font-bold text-[#F4F6F8]">{card.genre}</div>
                <div className="font-mono text-[11px] tabular-nums text-[#1DB954] mt-1">
                  {card.bpmRange}
                </div>
                <p className="text-xs text-[#CBD2DC]/80 mt-2 line-clamp-2">{card.subtitle}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Matching Songs Table */}
      <section className="rounded-xl bg-[#12151A] border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.07] flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-[#F4F6F8]">
            {hasFilters ? 'Search Results' : 'Complete Studio Library'}
          </h2>
          <span className="font-mono text-xs tabular-nums text-[#8B94A3]">
            {filtered.length} tracks
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2.5">
            <p className="text-sm font-medium text-[#E2E8F0]">No tracks match your current filter</p>
            <p className="text-xs text-[#8B94A3]">
              Try lowering the BPM/Energy threshold or clearing your search query.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.07] text-[11px] font-medium text-[#8B94A3]">
                  <th className="py-3 pl-5 pr-3">Track</th>
                  <th className="py-3 px-3">Album</th>
                  <th className="py-3 px-3 text-right">BPM</th>
                  <th className="py-3 px-3 text-right">Key</th>
                  <th className="py-3 px-3 text-right">Energy</th>
                  <th className="py-3 px-3 text-right">Match</th>
                  <th className="py-3 px-3 text-right">Time</th>
                  <th className="py-3 pl-3 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] text-sm">
                {filtered.map(({ track, matchScore }) => {
                  const isActive = track.id === currentTrackId;
                  const isQueued = queuedIds.has(track.id);
                  const isLiked = favoriteSet.has(track.id);
                  return (
                    <tr
                      key={track.id}
                      className={`hover:bg-white/[0.025] transition-colors ${
                        isActive ? 'bg-[#1DB954]/[0.06]' : ''
                      }`}
                    >
                      <td className="py-2.5 pl-5 pr-3">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <AlbumCover track={track} sizeClass="w-9 h-9" roundedClass="rounded" />
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onInspectTrack(track)}
                              className={`font-medium truncate hover:underline block text-left ${
                                isActive ? 'text-[#1DB954]' : 'text-[#F4F6F8]'
                              }`}
                            >
                              {track.title}
                            </button>
                            <div className="text-xs text-[#8B94A3] truncate">{track.artist}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[#9BA3B0] whitespace-nowrap">
                        {track.album}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums text-[#E2E8F0]">
                        {track.bpm}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums text-[#1DB954]">
                        {track.camelotKey}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums text-[#CBD2DC]">
                        {Math.round(track.energy * 100)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs font-semibold tabular-nums text-[#F4F6F8]">
                        {matchScore}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums text-[#8B94A3]">
                        {formatDuration(track.durationSec)}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(track.id)}
                            aria-label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
                            className={`p-1.5 rounded-md transition-colors ${
                              isLiked
                                ? 'text-[#1DB954]'
                                : 'text-[#8B94A3] hover:text-white'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onInspectTrack(track)}
                            aria-label={`Details for ${track.title}`}
                            className="p-1.5 rounded-md text-[#8B94A3] hover:text-white"
                          >
                            <Info className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onPlayTrack(track.id, 'search')}
                            aria-label={`Play ${track.title}`}
                            className="px-2.5 py-1.5 rounded-md bg-[#1A1F27] hover:bg-[#1DB954] text-[#E2E8F0] hover:text-[#07120B] text-xs font-medium inline-flex items-center gap-1 transition-colors"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>{isActive ? 'Playing' : 'Play'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isActive || isQueued}
                            onClick={() => onAddToQueue(track.id)}
                            aria-label={`Queue ${track.title}`}
                            className="px-2 py-1.5 rounded-md bg-[#1A1F27] hover:bg-[#252D38] border border-white/10 text-xs font-medium text-[#CBD2DC] disabled:opacity-40 inline-flex items-center gap-1 transition-colors"
                          >
                            <Plus className="w-3 h-3" />
                            <span>{isQueued ? 'Queued' : 'Queue'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
