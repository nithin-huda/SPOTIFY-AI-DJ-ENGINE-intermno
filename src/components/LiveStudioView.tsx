import { useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Mic,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Send,
  SkipForward,
  Trash2,
} from 'lucide-react';
import type { DJAudioEngine } from '../audio/djAudioEngine';
import { formatDuration } from '../engine/acousticEngine';
import type { SavedMixRecord, SessionState, Track } from '../types/dj';
import { AlbumCover } from './AlbumCover';
import { SpectrumVisualizer } from './SpectrumVisualizer';
import { VoiceInputButton } from './VoiceInputButton';

interface LiveStudioViewProps {
  session: SessionState;
  savedMixes?: SavedMixRecord[];
  audioEngine: DJAudioEngine;
  isPlaying: boolean;
  elapsedSec: number;
  aiLoading: boolean;
  aiError: string | null;
  voiceLoading: boolean;
  voicePlaying: boolean;
  voiceError: string | null;
  onTogglePlay: () => void;
  onMixNext: () => void;
  onPlayTrack: (trackId: string) => void;
  onAddToQueue: (trackId: string) => void;
  onRemoveFromQueue: (trackId: string) => void;
  onReorderQueue: (fromIndex: number, toIndex: number) => void;
  onCuratePrompt: (prompt: string) => void;
  onTriggerVoiceDrop: () => void;
  onRefreshStream: () => void;
}

const QUICK_PROMPTS = [
  'Lift into hypnotic Berlin melodic techno around 126 BPM',
  'Warm sunset Afro-organic groove with high danceability',
  'Smooth late-night velvet downtempo cooldown',
];

export function LiveStudioView({
  session,
  savedMixes = [],
  audioEngine,
  isPlaying,
  elapsedSec,
  aiLoading,
  aiError,
  voiceLoading,
  voicePlaying,
  voiceError,
  onTogglePlay,
  onMixNext,
  onPlayTrack,
  onAddToQueue,
  onRemoveFromQueue,
  onReorderQueue,
  onCuratePrompt,
  onTriggerVoiceDrop,
  onRefreshStream,
}: LiveStudioViewProps) {
  const [promptInput, setPromptInput] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [transcriptNotice, setTranscriptNotice] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);

  const { currentTrack, queue, recommendations, transitions, commentary } = session;
  const progressRatio = currentTrack.durationSec > 0
    ? Math.min(1, elapsedSec / currentTrack.durationSec)
    : 0;

  const avgTransitionScore = transitions.length > 0
    ? Math.round(transitions.reduce((sum, t) => sum + t.overallScore, 0) / transitions.length)
    : 100;

  const handleSubmitPrompt = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = promptInput.trim();
    if (cleaned.length < 3) {
      setValidationError('Enter at least 3 characters to direct the AI DJ.');
      return;
    }
    setValidationError(null);
    onCuratePrompt(cleaned);
  };

  const renderAcousticBar = (label: string, value: number) => (
    <div key={label} className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#8B94A3]">{label}</span>
        <span className="font-mono tabular-nums text-[#E2E8F0]">
          {Math.round(value * 100)}%
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
        <div
          className="h-full rounded-full bg-[#1DB954] transition-all duration-300"
          style={{ width: `${Math.round(value * 100)}%` }}
        />
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Focal Anchor: Active Deck Console */}
      <section
        aria-label="Active audio deck"
        className="rounded-xl bg-[#12151A] border border-white/[0.08] p-5 lg:p-6"
      >
        <div className="grid grid-cols-1 lg:grid-cols-[200px_minmax(0,1fr)] gap-6 items-start">
          {/* Album Art & Deck Controls */}
          <div className="flex flex-col gap-3 w-full">
            <div className="flex items-center gap-4 lg:block">
              <AlbumCover
                track={currentTrack}
                sizeClass="w-24 h-24 sm:w-32 sm:h-32 lg:w-[200px] lg:h-[200px]"
                roundedClass="rounded-lg"
              />
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 lg:mt-3">
                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="w-full px-4 py-2.5 rounded-lg bg-[#1DB954] hover:bg-[#1ED760] text-[#07120B] text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-4 h-4 fill-current" />
                      <span>Pause Deck</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      <span>Play Deck</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onMixNext}
                  aria-label="Crossfade to next track"
                  className="w-full px-4 py-2.5 rounded-lg bg-[#1A1F27] hover:bg-[#232A35] border border-white/10 text-[#F4F6F8] text-sm font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954]"
                >
                  <SkipForward className="w-4 h-4" />
                  <span>Mix Next</span>
                </button>
              </div>
            </div>
          </div>

          {/* Track Intelligence & Live Spectrum */}
          <div className="min-w-0 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#1DB954] mb-1">
                  Now Playing on Deck A
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F6F8] truncate">
                  {currentTrack.title}
                </h1>
                <div className="mt-1 text-sm text-[#9BA3B0] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-[#D4DAE3] font-medium">{currentTrack.artist}</span>
                  <span aria-hidden="true">·</span>
                  <span>{currentTrack.album}</span>
                  <span aria-hidden="true">·</span>
                  <span>{currentTrack.genre}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{currentTrack.year}</span>
                </div>
              </div>

              {/* Tabular Acoustic KPIs */}
              <div className="flex items-center gap-6 pt-1">
                <div>
                  <div className="text-[11px] text-[#8B94A3]">Tempo</div>
                  <div className="font-mono text-lg font-semibold tabular-nums text-[#F4F6F8]">
                    {currentTrack.bpm} <span className="text-xs font-normal text-[#8B94A3]">BPM</span>
                  </div>
                </div>
                <div className="h-8 w-px bg-white/[0.08]" aria-hidden="true" />
                <div>
                  <div className="text-[11px] text-[#8B94A3]">Camelot Key</div>
                  <div className="font-mono text-lg font-semibold tabular-nums text-[#1DB954]">
                    {currentTrack.camelotKey}{' '}
                    <span className="text-xs font-normal text-[#9BA3B0]">
                      {currentTrack.musicalKey}
                    </span>
                  </div>
                </div>
                <div className="hidden sm:block h-8 w-px bg-white/[0.08]" aria-hidden="true" />
                <div className="hidden sm:block">
                  <div className="text-[11px] text-[#8B94A3]">Queue Fit</div>
                  <div className="font-mono text-lg font-semibold tabular-nums text-[#F4F6F8]">
                    {avgTransitionScore}%
                  </div>
                </div>
              </div>
            </div>

            {/* Real-Time Canvas FFT Spectrum */}
            <SpectrumVisualizer
              audioEngine={audioEngine}
              track={currentTrack}
              isPlaying={isPlaying}
              progressRatio={progressRatio}
            />

            {/* Acoustic Feature Fingerprint */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1">
              {renderAcousticBar('Energy', currentTrack.energy)}
              {renderAcousticBar('Danceability', currentTrack.danceability)}
              {renderAcousticBar('Valence', currentTrack.valence)}
              {renderAcousticBar('Acousticness', currentTrack.acousticness)}
            </div>
          </div>
        </div>
      </section>

      {/* AI DJ Director Prompt & Host Commentary */}
      <section
        aria-label="AI DJ Curation Director"
        className="rounded-xl bg-[#12151A] border border-white/[0.08] p-5 space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#F4F6F8]">
              {commentary.headline}
            </h2>
            <p className="text-xs text-[#8B94A3] mt-0.5">
              {commentary.strategy}
            </p>
          </div>
          <button
            type="button"
            onClick={onTriggerVoiceDrop}
            disabled={voiceLoading}
            className="self-start md:self-auto px-3.5 py-2 rounded-lg bg-[#1A1F27] hover:bg-[#232A35] border border-white/10 text-xs font-medium text-[#F4F6F8] flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954]"
          >
            <Mic className={`w-3.5 h-3.5 ${voicePlaying ? 'text-[#1DB954]' : 'text-[#9BA3B0]'}`} />
            <span>
              {voiceLoading
                ? 'Generating Voice Drop...'
                : voicePlaying
                  ? 'Playing Voice Drop'
                  : 'Play Host Voice Drop'}
            </span>
          </button>
        </div>

        <p className="text-sm leading-relaxed text-[#CBD2DC] max-w-4xl">
          “{commentary.script}”
        </p>

        {voiceError && (
          <div
            role="alert"
            className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2"
          >
            {voiceError}
          </div>
        )}

        <form onSubmit={handleSubmitPrompt} className="pt-2 border-t border-white/[0.07] space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <label htmlFor="dj-prompt-input" className="sr-only">
              Direct the AI DJ mood, tempo, or genre transition
            </label>
            <input
              id="dj-prompt-input"
              type="text"
              value={promptInput}
              onChange={(e) => {
                setPromptInput(e.target.value);
                if (validationError) setValidationError(null);
                if (transcriptNotice) setTranscriptNotice(null);
              }}
              placeholder="Type or speak to direct the AI DJ (e.g., Shift into hypnotic 126 BPM melodic techno)..."
              className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#0B0D10] border border-white/12 text-sm text-[#F4F6F8] placeholder:text-[#6B7482] focus:outline-none focus:border-[#1DB954]"
            />
            <VoiceInputButton
              disabled={aiLoading}
              label="Speak Request"
              ariaLabel="Record voice request for AI DJ"
              onTranscribed={(transcript) => {
                setMicError(null);
                setValidationError(null);
                setPromptInput(transcript);
                setTranscriptNotice(`Transcribed: "${transcript}"`);
                if (transcript.trim().length >= 3) {
                  onCuratePrompt(transcript.trim());
                }
              }}
              onError={(msg) => {
                setTranscriptNotice(null);
                setMicError(msg);
              }}
            />
            <button
              type="submit"
              disabled={aiLoading}
              className="px-4 py-2.5 rounded-lg bg-[#1DB954] hover:bg-[#1ED760] text-[#07120B] text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{aiLoading ? 'Curating Set...' : 'Curate Set'}</span>
            </button>
          </div>

          {transcriptNotice && !micError && (
            <p role="status" className="text-xs text-[#1DB954]">
              {transcriptNotice}
            </p>
          )}
          {micError && (
            <div
              role="alert"
              className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2"
            >
              {micError}
            </div>
          )}
          {validationError && (
            <p role="alert" className="text-xs text-rose-400">
              {validationError}
            </p>
          )}
          {aiError && (
            <div
              role="alert"
              className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2"
            >
              {aiError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#737C8A]">Quick directions:</span>
            {QUICK_PROMPTS.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={aiLoading}
                onClick={() => {
                  setPromptInput(preset);
                  setValidationError(null);
                  setMicError(null);
                  setTranscriptNotice(null);
                  onCuratePrompt(preset);
                }}
                className="text-xs text-[#9BA3B0] hover:text-[#F4F6F8] underline decoration-white/20 hover:decoration-[#1DB954] underline-offset-4 transition-colors disabled:opacity-50"
              >
                {preset}
              </button>
            ))}
          </div>

          {savedMixes.length > 0 && (
            <div className="pt-3 border-t border-white/[0.06] space-y-2">
              <div className="text-xs font-medium text-[#8B94A3]">
                Saved Mix Directions ({savedMixes.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {savedMixes.slice(0, 4).map((mix) => (
                  <button
                    key={mix.id}
                    type="button"
                    disabled={aiLoading}
                    onClick={() => {
                      setPromptInput(mix.promptUsed);
                      onCuratePrompt(mix.promptUsed);
                    }}
                    className="px-2.5 py-1.5 rounded-md bg-[#0E1116] hover:bg-[#191F28] border border-white/[0.08] text-xs text-[#CBD2DC] hover:text-white transition-colors truncate max-w-xs"
                  >
                    {mix.headline}
                  </button>
                ))}
              </div>
            </div>
          )}
        </form>
      </section>

      {/* Two-Column Balanced Workspace: Active Queue + Live SSE Recommendation Stream */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        {/* Left: Live Transition Queue */}
        <section
          aria-label="Up next queue"
          className="rounded-xl bg-[#12151A] border border-white/[0.08] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F4F6F8]">
                Up Next Queue
              </h2>
              <p className="text-xs text-[#8B94A3] mt-0.5 tabular-nums">
                {queue.length} queued · {session.energyArc} arc · {session.crossfadeSec}s crossfade
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-[#1DB954]">
              Avg Match {avgTransitionScore}%
            </span>
          </div>

          {queue.length === 0 ? (
            <div className="px-5 py-10 text-center space-y-2">
              <p className="text-sm font-medium text-[#CBD2DC]">Queue is empty</p>
              <p className="text-xs text-[#8B94A3]">
                Add tracks from the live recommendation stream or catalog to build your next mix.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-white/[0.06]" data-testid="queue-list">
              {queue.map((track: Track, index: number) => {
                const transition = transitions[index];
                return (
                  <li
                    key={track.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.025] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-xs tabular-nums text-[#737C8A] w-4 text-right shrink-0">
                        {index + 1}
                      </span>
                      <AlbumCover track={track} sizeClass="w-10 h-10" roundedClass="rounded" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-[#F4F6F8] truncate">
                            {track.title}
                          </span>
                          {transition && (
                            <span className="font-mono text-xs tabular-nums text-[#1DB954] shrink-0">
                              {transition.overallScore}%
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#8B94A3] truncate flex items-center gap-1.5">
                          <span className="truncate">{track.artist}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-[#CBD2DC] shrink-0">
                            {track.bpm} BPM
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-[#CBD2DC] shrink-0">
                            {track.camelotKey}
                          </span>
                          {transition && (
                            <>
                              <span aria-hidden="true" className="hidden sm:inline">·</span>
                              <span className="hidden sm:inline truncate">
                                {transition.technique}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onPlayTrack(track.id)}
                        aria-label={`Play ${track.title} now`}
                        className="p-2 rounded-md text-[#9BA3B0] hover:text-[#1DB954] hover:bg-white/[0.06] transition-colors"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                      </button>
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => onReorderQueue(index, index - 1)}
                        aria-label={`Move ${track.title} up in queue`}
                        className="p-2 rounded-md text-[#9BA3B0] hover:text-white hover:bg-white/[0.06] disabled:opacity-30 transition-colors"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={index === queue.length - 1}
                        onClick={() => onReorderQueue(index, index + 1)}
                        aria-label={`Move ${track.title} down in queue`}
                        className="p-2 rounded-md text-[#9BA3B0] hover:text-white hover:bg-white/[0.06] disabled:opacity-30 transition-colors"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveFromQueue(track.id)}
                        aria-label={`Remove ${track.title} from queue`}
                        className="p-2 rounded-md text-[#8B94A3] hover:text-rose-400 hover:bg-white/[0.06] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Right: Real-Time SSE Adaptive Recommendation Stream */}
        <section
          aria-label="Live recommendation stream"
          className="rounded-xl bg-[#12151A] border border-white/[0.08] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F4F6F8]">
                Live Recommendation Stream
              </h2>
              <p className="text-xs text-[#8B94A3] mt-0.5 tabular-nums">
                Target {session.profile.targetBpm} BPM · Energy {Math.round(session.profile.energy * 100)}% · Seq #{session.streamSequence}
              </p>
            </div>
            <button
              type="button"
              onClick={onRefreshStream}
              aria-label="Refresh recommendation stream"
              className="px-3 py-1.5 rounded-lg bg-[#1A1F27] hover:bg-[#232A35] border border-white/10 text-xs font-medium text-[#CBD2DC] hover:text-white flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>

          <ul className="divide-y divide-white/[0.06]" data-testid="recommendations-list">
            {recommendations.map((rec) => (
              <li
                key={rec.track.id}
                className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.025] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <AlbumCover track={rec.track} sizeClass="w-10 h-10" roundedClass="rounded" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-[#F4F6F8] truncate">
                        {rec.track.title}
                      </span>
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
                    onClick={() => onAddToQueue(rec.track.id)}
                    aria-label={`Add ${rec.track.title} to queue`}
                    className="px-2.5 py-1.5 rounded-md bg-[#1A1F27] hover:bg-[#252D38] border border-white/10 text-xs font-medium text-[#E2E8F0] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Queue</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlayTrack(rec.track.id)}
                    aria-label={`Play ${rec.track.title} immediately`}
                    className="p-2 rounded-md text-[#9BA3B0] hover:text-[#1DB954] hover:bg-white/[0.06] transition-colors"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
