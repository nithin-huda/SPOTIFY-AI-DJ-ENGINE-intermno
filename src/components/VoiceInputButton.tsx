import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Square } from 'lucide-react';
import type { TranscribeResult } from '../types/dj';

interface VoiceInputButtonProps {
  onTranscribed: (transcript: string) => void;
  onError?: (message: string) => void;
  disabled?: boolean;
  label?: string;
  compact?: boolean;
  ariaLabel?: string;
}

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return 'audio/webm';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Failed to encode audio recording.'));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(new Error('Unable to read recorded audio blob.'));
    reader.readAsDataURL(blob);
  });
}

export function VoiceInputButton({
  onTranscribed,
  onError,
  disabled = false,
  label = 'Voice Input',
  compact = false,
  ariaLabel = 'Record voice input from microphone',
}: VoiceInputButtonProps) {
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);

  const stopMediaTracks = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore teardown errors
        }
      }
      stopMediaTracks();
    };
  }, []);

  const submitRecording = async (blob: Blob, mimeType: string) => {
    if (blob.size < 128) {
      onError?.('Recording was too short. Hold and speak clearly for at least 1 second.');
      return;
    }
    setTranscribing(true);
    try {
      const audioBase64 = await blobToBase64(blob);
      const res = await fetch('/api/audio/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioBase64, mimeType }),
      });
      const data = (await res.json()) as Partial<TranscribeResult> & { error?: string };
      if (!res.ok || !data.transcript) {
        onError?.(data.error ?? 'Could not transcribe audio recording.');
        return;
      }
      onTranscribed(data.transcript);
    } catch {
      onError?.('Network error while sending audio for transcription.');
    } finally {
      setTranscribing(false);
    }
  };

  const handleToggle = async () => {
    if (transcribing || disabled) return;

    if (recording && mediaRecorderRef.current) {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        stopMediaTracks();
        setRecording(false);
      }
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onError?.('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = pickSupportedMimeType();
      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const recordedMime = recorder.mimeType || mimeType;
        const blob = new Blob(chunksRef.current, { type: recordedMime });
        chunksRef.current = [];
        stopMediaTracks();
        setRecording(false);
        setElapsedSec(0);
        void submitRecording(blob, recordedMime);
      };

      recorder.onerror = () => {
        stopMediaTracks();
        setRecording(false);
        setElapsedSec(0);
        onError?.('Microphone recording encountered an error.');
      };

      recorder.start();
      setRecording(true);
      setElapsedSec(0);
      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => {
          if (prev + 1 >= 30) {
            // Auto-stop at 30 seconds to keep audio payload crisp
            try {
              recorder.stop();
            } catch {
              // Ignore
            }
            return 30;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      stopMediaTracks();
      setRecording(false);
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Microphone access was blocked. Allow microphone permission in your browser to transcribe speech.'
          : 'Could not access microphone. Check that an audio input device is connected.';
      onError?.(msg);
    }
  };

  const formatTimer = (sec: number) => `0:${String(sec).padStart(2, '0')}`;

  if (compact) {
    return (
      <button
        type="button"
        onClick={() => void handleToggle()}
        disabled={disabled || transcribing}
        aria-label={recording ? 'Stop recording and transcribe' : ariaLabel}
        title={recording ? 'Stop recording & transcribe' : label}
        className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954] ${
          recording
            ? 'bg-rose-500/20 border border-rose-400/50 text-rose-300'
            : transcribing
              ? 'bg-[#1A1F27] border border-[#1DB954]/40 text-[#1DB954]'
              : 'bg-[#1A1F27] hover:bg-[#242C37] border border-white/10 text-[#CBD2DC] hover:text-white'
        } disabled:opacity-50`}
      >
        {transcribing ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Transcribing...</span>
          </>
        ) : recording ? (
          <>
            <Square className="w-3 h-3 fill-current" />
            <span className="font-mono tabular-nums">{formatTimer(elapsedSec)}</span>
          </>
        ) : (
          <>
            <Mic className="w-3.5 h-3.5 text-[#1DB954]" />
            <span className="hidden sm:inline">{label}</span>
          </>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void handleToggle()}
      disabled={disabled || transcribing}
      aria-label={recording ? 'Stop recording and transcribe' : ariaLabel}
      className={`px-3.5 py-2.5 rounded-lg text-sm font-medium border flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954] ${
        recording
          ? 'bg-rose-500/20 border-rose-400/60 text-rose-200 hover:bg-rose-500/30'
          : transcribing
            ? 'bg-[#1A1F27] border-[#1DB954]/40 text-[#1DB954]'
            : 'bg-[#1A1F27] hover:bg-[#232A35] border-white/12 text-[#F4F6F8]'
      } disabled:opacity-50`}
    >
      {transcribing ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Transcribing...</span>
        </>
      ) : recording ? (
        <>
          <Square className="w-3.5 h-3.5 fill-current text-rose-400" />
          <span className="font-mono tabular-nums">Stop ({formatTimer(elapsedSec)})</span>
        </>
      ) : (
        <>
          <Mic className="w-4 h-4 text-[#1DB954]" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}
