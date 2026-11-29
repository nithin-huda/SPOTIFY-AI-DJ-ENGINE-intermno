import { ArrowRight, GitMerge, Play, Sparkles } from 'lucide-react';
import { formatDuration } from '../engine/acousticEngine';
import type { EnergyArc, SessionState, Track } from '../types/dj';
import { AlbumCover } from './AlbumCover';

interface TransitionEngineViewProps {
  session: SessionState;
  optimizing: boolean;
  regenerating: boolean;
  lastOptimization: { avgBefore: number; avgAfter: number; energyArc: EnergyArc } | null;
  onOptimizeQueue: (arc: EnergyArc) => void;
  onRegenerateQueue: () => void;
  onPlayTrack: (trackId: string) => void;
  onInspectTrack: (track: Track) => void;
}

const ARC_OPTIONS: Array<{ id: EnergyArc; label: string; desc: string }> = [
  { id: 'steady', label: 'Steady Groove', desc: 'Hold consistent room energy' },
  { id: 'build', label: 'Progressive Build', desc: 'Gradually lift tempo and intensity' },
  { id: 'peak', label: 'Peak Time', desc: 'Front-load highest energy records' },
  { id: 'cooldown', label: 'Cooldown', desc: 'De-escalate into warm downtempo' },
];

export function TransitionEngineView({
  session,
  optimizing,
  regenerating,
  lastOptimization,
  onOptimizeQueue,
  onRegenerateQueue,
  onPlayTrack,
  onInspectTrack,
}: TransitionEngineViewProps) {
  const { currentTrack, queue, transitions, energyArc, queueBreakdowns } = session;
  const chainTracks = [currentTrack, ...queue];

  const totalSec = chainTracks.reduce((acc, t) => acc + t.durationSec, 0);
  const avgScore = transitions.length > 0
    ? Math.round(transitions.reduce((acc, t) => acc + t.overallScore, 0) / transitions.length)
    : 100;
  const harmonicLockedCount = transitions.filter((t) => t.harmonicScore >= 90).length;

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <section className="rounded-xl bg-[#12151A] border border-white/[0.08] p-5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-bold text-[#F4F6F8]">
              Smart Queue & Transition Engine
            </h1>
            <p className="text-xs text-[#8B94A3] mt-0.5">
              Multi-factor ranking (BPM, Camelot harmony, user taste, artist diversity, repetition guard) & energy-arc pathfinding
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
            <button
              type="button"
              disabled={regenerating}
              onClick={onRegenerateQueue}
              className="px-4 py-2.5 rounded-lg bg-[#1A1F27] hover:bg-[#232A35] border border-white/10 text-[#F4F6F8] text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954]"
            >
              <Sparkles className="w-4 h-4 text-[#1DB954]" />
              <span>{regenerating ? 'Building Queue...' : 'Regenerate Smart Queue'}</span>
            </button>

            <button
              type="button"
              disabled={optimizing || queue.length < 2}
              onClick={() => onOptimizeQueue(energyArc)}
              className="px-4 py-2.5 rounded-lg bg-[#1DB954] hover:bg-[#1ED760] text-[#07120B] text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <GitMerge className="w-4 h-4" />
              <span>{optimizing ? 'Optimizing...' : 'Optimize Mix Order'}</span>
            </button>
          </div>
        </div>

        {/* Energy Arc Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {ARC_OPTIONS.map((arc) => {
            const active = energyArc === arc.id;
            return (
              <button
                key={arc.id}
                type="button"
                onClick={() => onOptimizeQueue(arc.id)}
                className={`text-left px-3.5 py-3 rounded-lg border transition-colors ${
                  active
                    ? 'bg-[#1DB954]/12 border-[#1DB954]/50 text-[#F4F6F8]'
                    : 'bg-[#0E1116] border-white/[0.07] text-[#9BA3B0] hover:border-white/20 hover:text-white'
                }`}
              >
                <div className="text-sm font-semibold">{arc.label}</div>
                <div className="text-xs text-[#8B94A3] mt-0.5">{arc.desc}</div>
              </button>
            );
          })}
        </div>

        {/* Compact Summary Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-white/[0.07]">
          <div>
            <div className="text-xs text-[#8B94A3]">Avg Transition Score</div>
            <div className="font-mono text-xl font-semibold tabular-nums text-[#1DB954] mt-0.5">
              {avgScore}%
            </div>
          </div>
          <div>
            <div className="text-xs text-[#8B94A3]">Harmonic Locks</div>
            <div className="font-mono text-xl font-semibold tabular-nums text-[#F4F6F8] mt-0.5">
              {harmonicLockedCount} / {transitions.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#8B94A3]">Continuous Set Runtime</div>
            <div className="font-mono text-xl font-semibold tabular-nums text-[#F4F6F8] mt-0.5">
              {formatDuration(totalSec)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#8B94A3]">Last Optimization</div>
            <div className="font-mono text-sm font-medium tabular-nums text-[#CBD2DC] mt-1.5">
              {lastOptimization
                ? `${lastOptimization.avgBefore}% → ${lastOptimization.avgAfter}%`
                : 'Ready to run'}
            </div>
          </div>
        </div>
      </section>

      {/* Transition Chain Table */}
      <section className="rounded-xl bg-[#12151A] border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.07]">
          <h2 className="font-display text-base font-semibold text-[#F4F6F8]">
            Scheduled Mix Transitions & Multi-Factor Scores
          </h2>
        </div>

        {transitions.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-[#8B94A3]">
            Add at least one track to the queue or click Regenerate Smart Queue to inspect harmonic transition diagnostics.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {transitions.map((t, idx) => {
              const fromTrack = chainTracks[idx];
              const toTrack = chainTracks[idx + 1];
              if (!fromTrack || !toTrack) return null;

              const breakdown = queueBreakdowns?.[toTrack.id];
              const scoreColor =
                t.overallScore >= 88
                  ? 'text-[#1DB954]'
                  : t.overallScore >= 72
                    ? 'text-amber-400'
                    : 'text-rose-400';

              return (
                <div
                  key={`${fromTrack.id}-${toTrack.id}`}
                  className="p-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1.1fr)_auto] gap-4 items-center"
                >
                  {/* Pair Identity */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AlbumCover track={fromTrack} sizeClass="w-10 h-10" roundedClass="rounded" />
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onInspectTrack(fromTrack)}
                          className="text-sm font-medium text-[#F4F6F8] hover:underline truncate block max-w-full text-left"
                        >
                          {fromTrack.title}
                        </button>
                        <div className="font-mono text-xs tabular-nums text-[#8B94A3]">
                          {fromTrack.bpm} BPM · {fromTrack.camelotKey}
                        </div>
                      </div>
                    </div>

                    <ArrowRight className="w-4 h-4 text-[#737C8A] shrink-0 hidden sm:block" />

                    <div className="flex items-center gap-2.5 min-w-0">
                      <AlbumCover track={toTrack} sizeClass="w-10 h-10" roundedClass="rounded" />
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onInspectTrack(toTrack)}
                          className="text-sm font-medium text-[#F4F6F8] hover:underline truncate block max-w-full text-left"
                        >
                          {toTrack.title}
                        </button>
                        <div className="font-mono text-xs tabular-nums text-[#8B94A3]">
                          {toTrack.bpm} BPM · {toTrack.camelotKey}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Mix Strategy, Cue Note & Smart Queue Score Breakdown */}
                  <div className="space-y-1.5 min-w-0">
                    <div className="text-xs font-medium text-[#E2E8F0] flex flex-wrap items-center gap-x-2">
                      <span>{t.technique}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#9BA3B0]">{t.harmonicRelation}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-[#9BA3B0]">
                        {t.bpmDelta > 0 ? `+${t.bpmDelta}` : t.bpmDelta} BPM
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-[#9BA3B0]">
                        {t.recommendedCrossfadeSec}s fade
                      </span>
                    </div>
                    <p className="text-xs text-[#8B94A3]">{t.cueNote}</p>
                    {breakdown && (
                      <div className="font-mono text-[11px] tabular-nums text-[#9BA3B0] flex flex-wrap items-center gap-x-2.5 pt-0.5">
                        <span>BPM {breakdown.bpmScore}</span>
                        <span aria-hidden="true">·</span>
                        <span>Harmony {breakdown.harmonicScore}</span>
                        <span aria-hidden="true">·</span>
                        <span>Taste {breakdown.preferenceScore}</span>
                        <span aria-hidden="true">·</span>
                        <span>Diversity +{breakdown.diversityBonus}</span>
                        {breakdown.repetitionPenalty > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-400">
                              Rep -{breakdown.repetitionPenalty}
                            </span>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Match Score + Cue Play */}
                  <div className="flex items-center justify-between lg:justify-end gap-4 shrink-0">
                    <div className="text-right">
                      <div className={`font-mono text-lg font-semibold tabular-nums ${scoreColor}`}>
                        {t.overallScore}%
                      </div>
                      <div className="text-[11px] text-[#8B94A3]">Mix Fit</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onPlayTrack(toTrack.id)}
                      aria-label={`Jump deck to ${toTrack.title}`}
                      className="p-2 rounded-lg bg-[#1A1F27] hover:bg-[#1DB954] text-[#CBD2DC] hover:text-[#07120B] transition-colors"
                    >
                      <Play className="w-4 h-4 fill-current" />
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
