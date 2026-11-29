import { useEffect, useRef } from 'react';
import type { DJAudioEngine } from '../audio/djAudioEngine';
import type { Track } from '../types/dj';

interface SpectrumVisualizerProps {
  audioEngine: DJAudioEngine;
  track: Track;
  isPlaying: boolean;
  progressRatio: number;
}

export function SpectrumVisualizer({
  audioEngine,
  track,
  isPlaying,
  progressRatio,
}: SpectrumVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ isPlaying, progressRatio, track });
  stateRef.current = { isPlaying, progressRatio, track };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const fftData = new Uint8Array(new ArrayBuffer(64));
    let rafId = 0;
    let phase = 0;

    const draw = () => {
      const { isPlaying: playing, progressRatio: prog, track: active } = stateRef.current;
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));

      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const hasLiveAudio = audioEngine.getFrequencyData(fftData);
      const barCount = 56;
      const gap = 3;
      const barWidth = Math.max(2, (width - gap * (barCount - 1)) / barCount);

      if (playing) {
        phase += 0.045;
      }

      // Subtle reference horizontal centerline
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, height * 0.5);
      ctx.lineTo(width, height * 0.5);
      ctx.stroke();

      // Seeded waveform contour derived from track acoustic features
      const seed = active.bpm * 0.13 + active.energy * 11.7;

      for (let i = 0; i < barCount; i += 1) {
        const normX = i / (barCount - 1);
        const envelope = Math.sin(normX * Math.PI);
        const acousticShape =
          0.32 +
          0.34 * Math.abs(Math.sin(i * 0.42 + seed)) +
          0.22 * active.energy * Math.cos(i * 0.23 - seed * 0.6);

        let amp = acousticShape * (0.35 + 0.65 * envelope);

        if (playing) {
          const bin = Math.min(fftData.length - 1, Math.floor(normX * 36));
          const liveNorm = hasLiveAudio ? fftData[bin] / 255 : 0;
          const pulse = 0.15 * Math.sin(phase * 2.1 + i * 0.35) + 0.15;
          amp = Math.min(0.96, Math.max(0.14, liveNorm * 0.72 + amp * 0.38 + pulse * active.energy));
        } else {
          amp = Math.min(0.76, Math.max(0.12, amp * 0.68));
        }

        const barH = Math.max(4, amp * (height - 14));
        const x = i * (barWidth + gap);
        const y = (height - barH) / 2;
        const isPassed = normX <= prog;

        ctx.fillStyle = isPassed
          ? '#1DB954'
          : playing
            ? 'rgba(244, 246, 248, 0.24)'
            : 'rgba(244, 246, 248, 0.15)';

        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, 2);
        ctx.fill();
      }

      // Playhead vertical line
      const headX = Math.max(1, Math.min(width - 1, prog * width));
      ctx.fillStyle = '#F4F6F8';
      ctx.fillRect(headX - 0.75, 4, 1.5, height - 8);

      if (playing) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [audioEngine, isPlaying, track.id, progressRatio]);

  return (
    <div
      className="w-full h-24 rounded-lg bg-[#0E1116] border border-white/[0.07] px-3 py-2"
      data-testid="spectrum-visualizer"
      data-playing={isPlaying ? 'true' : 'false'}
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full block"
        aria-label={`Live acoustic spectrum for ${track.title}`}
      />
    </div>
  );
}
