import { useState } from 'react';
import {
  Heart,
  Mic,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatDuration } from '../engine/acousticEngine';
import type { EQSettings, Track } from '../types/dj';
import { AlbumCover } from './AlbumCover';

interface TransportBarProps {
  track: Track;
  isFavorite: boolean;
  isPlaying: boolean;
  elapsedSec: number;
  volume: number;
  eq: EQSettings;
  voiceLoading: boolean;
  voicePlaying: boolean;
  onToggleFavorite: (trackId: string) => void;
  onInspectTrack: (track: Track) => void;
  onTogglePlay: () => void;
  onPrevious: () => void;
  onMixNext: () => void;
  onSeek: (seconds: number) => void;
  onVolumeChange: (vol: number) => void;
  onEqChange: (eq: EQSettings) => void;
  onTriggerVoiceDrop: () => void;
}

export function TransportBar({
  track,
  isFavorite,
  isPlaying,
  elapsedSec,
  volume,
  eq,
  voiceLoading,
  voicePlaying,
  onToggleFavorite,
  onInspectTrack,
  onTogglePlay,
  onPrevious,
  onMixNext,
  onSeek,
  onVolumeChange,
  onEqChange,
  onTriggerVoiceDrop,
}: TransportBarProps) {
  const [showEq, setShowEq] = useState(false);
  const [prevVolume, setPrevVolume] = useState(0.72);

  const toggleMute = () => {
    if (volume > 0) {
      setPrevVolume(volume);
      onVolumeChange(0);
    } else {
      onVolumeChange(prevVolume > 0 ? prevVolume : 0.72);
    }
  };

  return (
    <footer
      aria-label="Master audio transport"
      className="sticky bottom-0 z-30 bg-[#0E1115]/95 backdrop-blur-md border-t border-white/[0.08] px-4 lg:px-6 py-2 md:py-2.5"
    >
      {/* Mobile Compact Transport (< md) */}
      <div className="md:hidden flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => onInspectTrack(track)}
          className="flex items-center gap-2.5 min-w-0 text-left flex-1"
        >
          <AlbumCover track={track} sizeClass="w-10 h-10" roundedClass="rounded" />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#F4F6F8] truncate">
              {track.title}
            </div>
            <div className="text-xs text-[#9BA3B0] truncate flex items-center gap-1.5">
              <span className="truncate">{track.artist}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[#1DB954] shrink-0">
                {track.camelotKey}
              </span>
            </div>
          </div>
        </button>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onToggleFavorite(track.id)}
            aria-label={isFavorite ? `Remove ${track.title} from Liked Songs` : `Like ${track.title}`}
            className={`p-2 rounded-full transition-colors ${
              isFavorite ? 'text-[#1DB954]' : 'text-[#9BA3B0] hover:text-white'
            }`}
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause audio deck mobile' : 'Play audio deck mobile'}
            className="w-9 h-9 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#08120B] flex items-center justify-center"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onMixNext}
            aria-label="Mix next queued track mobile"
            className="p-2 rounded-full text-[#9BA3B0] hover:text-white"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Desktop Master Console (>= md) */}
      <div className="hidden md:grid max-w-[1440px] mx-auto grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)] items-center gap-6">
        {/* Left: Active Deck Track Identity + Heart */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onInspectTrack(track)}
            aria-label={`Inspect acoustic details for ${track.title}`}
            className="shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954]"
          >
            <AlbumCover track={track} sizeClass="w-11 h-11" roundedClass="rounded-md" />
          </button>
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => onInspectTrack(track)}
              className="text-sm font-semibold text-[#F4F6F8] hover:underline truncate block max-w-full text-left"
            >
              {track.title}
            </button>
            <div className="text-xs text-[#9BA3B0] truncate flex items-center gap-1.5">
              <span className="truncate">{track.artist}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[#CBD2DC] shrink-0">
                {track.bpm} BPM
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[#1DB954] shrink-0">
                {track.camelotKey}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onToggleFavorite(track.id)}
            aria-label={
              isFavorite ? `Remove ${track.title} from Liked Songs` : `Save ${track.title} to Liked Songs`
            }
            className={`p-1.5 rounded-full transition-colors shrink-0 ${
              isFavorite
                ? 'text-[#1DB954]'
                : 'text-[#8B94A3] hover:text-white'
            }`}
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
          </button>
        </div>

        {/* Center: Playback Controls & Timeline */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onPrevious}
              aria-label="Previous track"
              className="p-2 rounded-full text-[#9BA3B0] hover:text-white hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954]"
            >
              <SkipBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause audio deck' : 'Play audio deck'}
              className="w-10 h-10 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#08120B] flex items-center justify-center transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onMixNext}
              aria-label="Mix next queued track"
              className="p-2 rounded-full text-[#9BA3B0] hover:text-white hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954]"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          <div className="w-full max-w-md flex items-center gap-2.5">
            <span className="font-mono text-[11px] tabular-nums text-[#8B94A3] w-9 text-right">
              {formatDuration(elapsedSec)}
            </span>
            <input
              type="range"
              aria-label="Track playback position"
              min={0}
              max={track.durationSec}
              step={1}
              value={Math.min(track.durationSec, Math.floor(elapsedSec))}
              onChange={(e) => onSeek(Number(e.target.value))}
              className="studio-slider flex-1"
            />
            <span className="font-mono text-[11px] tabular-nums text-[#8B94A3] w-9">
              {formatDuration(track.durationSec)}
            </span>
          </div>
        </div>

        {/* Right: DJ Voice Drop, 3-Band EQ & Master Volume */}
        <div className="flex items-center justify-end gap-3 relative">
          <button
            type="button"
            onClick={onTriggerVoiceDrop}
            disabled={voiceLoading}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954] ${
              voicePlaying
                ? 'bg-[#1DB954]/15 border-[#1DB954]/40 text-[#1DB954]'
                : 'bg-[#151920] border-white/10 text-[#CBD2DC] hover:text-white hover:border-white/20'
            } disabled:opacity-50`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>
              {voiceLoading ? 'Synthesizing...' : voicePlaying ? 'DJ On Mic' : 'DJ Voice Drop'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowEq((prev) => !prev)}
            aria-expanded={showEq}
            aria-label="Toggle 3-band equalizer"
            className={`p-2 rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954] ${
              showEq
                ? 'bg-[#181D24] border-[#1DB954]/50 text-[#1DB954]'
                : 'bg-transparent border-white/10 text-[#9BA3B0] hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 w-28">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={volume === 0 ? 'Unmute audio' : 'Mute audio'}
              className="text-[#9BA3B0] hover:text-white transition-colors"
            >
              {volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              aria-label="Master volume"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              className="studio-slider w-full"
            />
          </div>

          {/* 3-Band EQ Popover */}
          {showEq && (
            <div
              role="dialog"
              aria-label="3-Band Master Equalizer"
              className="absolute bottom-12 right-0 w-72 rounded-xl bg-[#151920] border border-white/12 p-4 shadow-2xl space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#F4F6F8]">Master 3-Band EQ</span>
                <button
                  type="button"
                  onClick={() =>
                    onEqChange({ lowDb: 0, midDb: 0, highDb: 0, filterHz: 18000 })
                  }
                  className="text-xs text-[#9BA3B0] hover:text-white"
                >
                  Reset
                </button>
              </div>

              {(
                [
                  { label: 'Low (120 Hz)', key: 'lowDb', min: -12, max: 12, unit: 'dB' },
                  { label: 'Mid (1.1 kHz)', key: 'midDb', min: -12, max: 12, unit: 'dB' },
                  { label: 'High (4.8 kHz)', key: 'highDb', min: -12, max: 12, unit: 'dB' },
                ] as const
              ).map((band) => (
                <label key={band.key} className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#9BA3B0]">{band.label}</span>
                    <span className="font-mono tabular-nums text-[#F4F6F8]">
                      {eq[band.key] > 0 ? `+${eq[band.key]}` : eq[band.key]} {band.unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={band.min}
                    max={band.max}
                    step={1}
                    value={eq[band.key]}
                    onChange={(e) =>
                      onEqChange({ ...eq, [band.key]: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </label>
              ))}

              <label className="block space-y-1 pt-1 border-t border-white/[0.07]">
                <div className="flex justify-between text-xs">
                  <span className="text-[#9BA3B0]">Low-Pass Filter</span>
                  <span className="font-mono tabular-nums text-[#F4F6F8]">
                    {eq.filterHz >= 1000
                      ? `${(eq.filterHz / 1000).toFixed(1)} kHz`
                      : `${eq.filterHz} Hz`}
                  </span>
                </div>
                <input
                  type="range"
                  min={400}
                  max={18000}
                  step={200}
                  value={eq.filterHz}
                  onChange={(e) =>
                    onEqChange({ ...eq, filterHz: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </label>
            </div>
          )}
        </div>
      </div>
    </footer>
  );
}
