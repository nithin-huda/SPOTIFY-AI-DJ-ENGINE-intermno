import { useState } from 'react';
import { Play, Plus, RotateCcw } from 'lucide-react';
import { acousticMatchScore, camelotCompatibility } from '../engine/acousticEngine';
import type { AcousticProfile, SonicGenre, Track } from '../types/dj';
import { AlbumCover } from './AlbumCover';

interface AcousticMatrixViewProps {
  catalog: Track[];
  currentTrack: Track;
  profile: AcousticProfile;
  crossfadeSec: number;
  onUpdateVibe: (profile: AcousticProfile, crossfadeSec?: number) => void;
  onPlayTrack: (trackId: string) => void;
  onAddToQueue: (trackId: string) => void;
}

const GENRE_FILTERS: Array<SonicGenre | 'All'> = [
  'All',
  'Melodic House',
  'Midnight Synth',
  'Afro Organic',
  'Velvet Downtempo',
  'Peak Techno',
];

export function AcousticMatrixView({
  catalog,
  currentTrack,
  profile,
  crossfadeSec,
  onUpdateVibe,
  onPlayTrack,
  onAddToQueue,
}: AcousticMatrixViewProps) {
  const [selectedTrackId, setSelectedTrackId] = useState<string>(currentTrack.id);
  const selectedTrack = catalog.find((t) => t.id === selectedTrackId) ?? currentTrack;

  const selectedMatch = acousticMatchScore(selectedTrack, profile);
  const selectedHarmonic = camelotCompatibility(currentTrack.camelotKey, selectedTrack.camelotKey);

  const resetDefaults = () => {
    onUpdateVibe(
      {
        targetBpm: 122,
        energy: 0.74,
        danceability: 0.82,
        valence: 0.52,
        acousticness: 0.2,
        genreFilter: 'All',
      },
      8,
    );
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.45fr)_380px] gap-6 items-start">
      {/* Left: Interactive 2D Acoustic Coordinate Space */}
      <section
        aria-label="Acoustic valence and energy coordinate matrix"
        className="rounded-xl bg-[#12151A] border border-white/[0.08] p-5 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold text-[#F4F6F8]">
              Acoustic Feature Matrix
            </h1>
            <p className="text-xs text-[#8B94A3] mt-0.5">
              Valence (Mood) vs. Energy coordinate space · Click any track node to inspect compatibility
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-[#9BA3B0]">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#1DB954]" aria-hidden="true" />
              Active / High Fit
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full border border-white/60" aria-hidden="true" />
              Target Crosshair
            </span>
          </div>
        </div>

        {/* SVG Acoustic Coordinate Plot */}
        <div className="w-full rounded-lg bg-[#0B0D10] border border-white/[0.07] p-3">
          <svg
            viewBox="0 0 640 380"
            role="img"
            aria-label="Interactive scatter plot of catalog tracks by valence and energy"
            className="w-full h-auto block"
          >
            {/* Grid Lines */}
            {[0.25, 0.5, 0.75].map((tick) => {
              const x = 52 + tick * 556;
              const y = 336 - tick * 296;
              return (
                <g key={tick}>
                  <line
                    x1={x}
                    y1={40}
                    x2={x}
                    y2={336}
                    stroke="rgba(255,255,255,0.06)"
                    strokeDasharray="3 4"
                  />
                  <line
                    x1={52}
                    y1={y}
                    x2={608}
                    y2={y}
                    stroke="rgba(255,255,255,0.06)"
                    strokeDasharray="3 4"
                  />
                </g>
              );
            })}

            {/* Axes */}
            <line x1={52} y1={336} x2={608} y2={336} stroke="rgba(255,255,255,0.16)" />
            <line x1={52} y1={40} x2={52} y2={336} stroke="rgba(255,255,255,0.16)" />

            {/* Quadrant Labels */}
            <text x={64} y={56} fill="#6B7482" fontSize="10" fontFamily="DM Sans, sans-serif">
              Dark · High Energy
            </text>
            <text x={508} y={56} fill="#6B7482" fontSize="10" fontFamily="DM Sans, sans-serif">
              Euphoric · Peak
            </text>
            <text x={64} y={326} fill="#6B7482" fontSize="10" fontFamily="DM Sans, sans-serif">
              Introspective · Deep
            </text>
            <text x={500} y={326} fill="#6B7482" fontSize="10" fontFamily="DM Sans, sans-serif">
              Warm · Downtempo
            </text>

            {/* Axis Titles */}
            <text
              x={330}
              y={366}
              textAnchor="middle"
              fill="#8B94A3"
              fontSize="11"
              fontFamily="JetBrains Mono, monospace"
            >
              VALENCE (MOOD BRIGHTNESS) →
            </text>
            <text
              x={16}
              y={188}
              textAnchor="middle"
              fill="#8B94A3"
              fontSize="11"
              fontFamily="JetBrains Mono, monospace"
              transform="rotate(-90 16 188)"
            >
              ENERGY →
            </text>

            {/* Target Acoustic Profile Crosshair */}
            {(() => {
              const tx = 52 + profile.valence * 556;
              const ty = 336 - profile.energy * 296;
              return (
                <g>
                  <circle
                    cx={tx}
                    cy={ty}
                    r={34}
                    fill="rgba(29,185,84,0.07)"
                    stroke="rgba(29,185,84,0.45)"
                    strokeDasharray="4 4"
                  />
                  <line x1={tx - 10} y1={ty} x2={tx + 10} y2={ty} stroke="#1DB954" strokeWidth={1.5} />
                  <line x1={tx} y1={ty - 10} x2={tx} y2={ty + 10} stroke="#1DB954" strokeWidth={1.5} />
                </g>
              );
            })()}

            {/* Track Nodes */}
            {catalog.map((track) => {
              const cx = 52 + track.valence * 556;
              const cy = 336 - track.energy * 296;
              const match = acousticMatchScore(track, profile);
              const isCurrent = track.id === currentTrack.id;
              const isSelected = track.id === selectedTrack.id;
              const radius = isCurrent ? 9 : isSelected ? 8 : 6;

              return (
                <g
                  key={track.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Inspect ${track.title} by ${track.artist}, ${track.bpm} BPM, ${match}% match`}
                  onClick={() => setSelectedTrackId(track.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedTrackId(track.id);
                    }
                  }}
                  className="cursor-pointer focus:outline-none"
                >
                  {isSelected && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={radius + 5}
                      fill="none"
                      stroke="#F4F6F8"
                      strokeWidth={1.5}
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={radius}
                    fill={
                      isCurrent
                        ? '#1DB954'
                        : match >= 82
                          ? '#26C962'
                          : match >= 68
                            ? '#8B9BB0'
                            : '#495261'
                    }
                    stroke="#0B0D10"
                    strokeWidth={1.5}
                  />
                  {(isCurrent || isSelected) && (
                    <text
                      x={cx + 12}
                      y={cy + 4}
                      fill="#F4F6F8"
                      stroke="#0B0D10"
                      strokeWidth={3.5}
                      style={{ paintOrder: 'stroke' }}
                      fontSize="11"
                      fontWeight={600}
                      fontFamily="DM Sans, sans-serif"
                    >
                      {track.title}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Node Inspector */}
        <div className="pt-2 border-t border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <AlbumCover track={selectedTrack} sizeClass="w-12 h-12" roundedClass="rounded-md" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-[#F4F6F8] truncate">
                  {selectedTrack.title}
                </span>
                <span className="font-mono text-xs font-semibold tabular-nums text-[#1DB954] shrink-0">
                  {selectedMatch}% Fit
                </span>
              </div>
              <div className="text-xs text-[#9BA3B0] flex flex-wrap items-center gap-x-2">
                <span>{selectedTrack.artist}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{selectedTrack.bpm} BPM</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[#CBD2DC]">
                  {selectedTrack.camelotKey}
                </span>
                <span aria-hidden="true">·</span>
                <span>{selectedHarmonic.relation}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onPlayTrack(selectedTrack.id)}
              className="px-3.5 py-2 rounded-lg bg-[#1DB954] hover:bg-[#1ED760] text-[#07120B] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Play Now</span>
            </button>
            <button
              type="button"
              onClick={() => onAddToQueue(selectedTrack.id)}
              disabled={selectedTrack.id === currentTrack.id}
              className="px-3.5 py-2 rounded-lg bg-[#1A1F27] hover:bg-[#232A35] border border-white/10 text-xs font-medium text-[#E2E8F0] flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add to Queue</span>
            </button>
          </div>
        </div>
      </section>

      {/* Right: Real-Time Vibe Profile Target Controls */}
      <section
        aria-label="Target acoustic profile sliders"
        className="rounded-xl bg-[#12151A] border border-white/[0.08] p-5 space-y-5"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#F4F6F8]">
              Target Acoustic Vector
            </h2>
            <p className="text-xs text-[#8B94A3] mt-0.5">
              Updates live SSE recommendation stream in real time
            </p>
          </div>
          <button
            type="button"
            onClick={resetDefaults}
            aria-label="Reset acoustic targets"
            className="p-2 rounded-lg text-[#8B94A3] hover:text-white hover:bg-white/[0.06] transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        {/* Sliders */}
        <div className="space-y-4">
          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-[#CBD2DC]">Target Tempo</span>
              <span className="font-mono tabular-nums text-[#1DB954] font-semibold">
                {profile.targetBpm} BPM
              </span>
            </div>
            <input
              type="range"
              aria-label="Target tempo BPM"
              min={90}
              max={136}
              step={1}
              value={profile.targetBpm}
              onChange={(e) =>
                onUpdateVibe({ ...profile, targetBpm: Number(e.target.value) })
              }
              className="studio-slider w-full"
            />
          </label>

          {(
            [
              { label: 'Energy Intensity', key: 'energy', min: 0.15, max: 0.98 },
              { label: 'Danceability', key: 'danceability', min: 0.35, max: 0.98 },
              { label: 'Valence (Mood)', key: 'valence', min: 0.1, max: 0.95 },
              { label: 'Acousticness', key: 'acousticness', min: 0.0, max: 0.85 },
            ] as const
          ).map((ctrl) => (
            <label key={ctrl.key} className="block space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[#CBD2DC]">{ctrl.label}</span>
                <span className="font-mono tabular-nums text-[#F4F6F8]">
                  {Math.round(profile[ctrl.key] * 100)}%
                </span>
              </div>
              <input
                type="range"
                aria-label={ctrl.label}
                min={ctrl.min}
                max={ctrl.max}
                step={0.02}
                value={profile[ctrl.key]}
                onChange={(e) =>
                  onUpdateVibe({ ...profile, [ctrl.key]: Number(e.target.value) })
                }
                className="studio-slider w-full"
              />
            </label>
          ))}

          <label className="block space-y-1.5 pt-2 border-t border-white/[0.07]">
            <div className="flex justify-between text-xs">
              <span className="text-[#CBD2DC]">Crossfade Window</span>
              <span className="font-mono tabular-nums text-[#F4F6F8]">{crossfadeSec}s</span>
            </div>
            <input
              type="range"
              aria-label="Crossfade duration seconds"
              min={2}
              max={16}
              step={1}
              value={crossfadeSec}
              onChange={(e) => onUpdateVibe(profile, Number(e.target.value))}
              className="studio-slider w-full"
            />
          </label>
        </div>

        {/* Genre Focus Segmented Controls */}
        <div className="space-y-2 pt-2 border-t border-white/[0.07]">
          <div className="text-xs text-[#9BA3B0]">Sonic Family Focus</div>
          <div className="flex flex-wrap gap-1.5">
            {GENRE_FILTERS.map((genre) => {
              const active = profile.genreFilter === genre;
              return (
                <button
                  key={genre}
                  type="button"
                  onClick={() => onUpdateVibe({ ...profile, genreFilter: genre })}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#1DB954] text-[#07120B]'
                      : 'bg-[#1A1F27] text-[#9BA3B0] hover:text-white'
                  }`}
                >
                  {genre}
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
