'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Square, X } from 'lucide-react';
import { MAX_VOICE_DURATION_SECONDS } from '@/lib/recipes/voice';

interface VoiceRecorderButtonProps {
  idleLabel?: string;
  processingLabel?: string;
  stopLabel?: string;
  processing?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary';
  onAudioCaptured: (blob: Blob, mimeType: string) => void | Promise<void>;
  onError?: (message: string) => void;
}

const PREFERRED_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4',
];

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function createSafeMediaRecorder(stream: MediaStream): MediaRecorder {
  const chosenMime =
    typeof MediaRecorder.isTypeSupported === 'function'
      ? PREFERRED_MIME_TYPES.find((mime) => MediaRecorder.isTypeSupported(mime))
      : undefined;

  if (chosenMime) {
    try {
      return new MediaRecorder(stream, {
        mimeType: chosenMime,
        audioBitsPerSecond: 32000,
      });
    } catch {
      try {
        return new MediaRecorder(stream, { mimeType: chosenMime });
      } catch {
        return new MediaRecorder(stream);
      }
    }
  }

  return new MediaRecorder(stream);
}

export function VoiceRecorderButton({
  idleLabel = 'Speak update',
  processingLabel = 'Listening & updating...',
  stopLabel = 'Stop & Apply',
  processing = false,
  disabled = false,
  variant = 'primary',
  onAudioCaptured,
  onError,
}: VoiceRecorderButtonProps) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const cancelledRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function stopStreamAndTimer() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // ignore
        }
      }
      stopStreamAndTimer();
    };
  }, []);

  async function startRecording() {
    if (disabled || processing || recording) return;

    if (
      typeof window === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      onError?.(
        'Voice recording is not supported in this browser. Try Chrome, Safari, or Edge over HTTPS.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      cancelledRef.current = false;

      const recorder = createSafeMediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const wasCancelled = cancelledRef.current;
        const actualMime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: actualMime });
        chunksRef.current = [];
        mediaRecorderRef.current = null;
        stopStreamAndTimer();
        setRecording(false);
        setElapsed(0);

        if (wasCancelled) return;
        if (blob.size === 0) {
          onError?.('Recording was empty — please speak for a moment before stopping.');
          return;
        }
        void onAudioCaptured(blob, actualMime);
      };

      recorder.start(250);
      setRecording(true);
      setElapsed(0);

      timerRef.current = setInterval(() => {
        setElapsed((prev) => {
          const next = prev + 1;
          if (next >= MAX_VOICE_DURATION_SECONDS) {
            const active = mediaRecorderRef.current;
            if (active && active.state !== 'inactive') {
              active.stop();
            }
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      stopStreamAndTimer();
      setRecording(false);
      const message =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Microphone permission denied. Please allow mic access in your browser settings.'
          : err instanceof Error
            ? err.message
            : 'Could not start microphone recording.';
      onError?.(message);
    }
  }

  function stopRecording() {
    cancelledRef.current = false;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
  }

  function cancelRecording() {
    cancelledRef.current = true;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    } else {
      stopStreamAndTimer();
      setRecording(false);
      setElapsed(0);
    }
  }

  if (processing) {
    return (
      <button
        type="button"
        disabled
        className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--accent)] text-white text-xs font-medium opacity-80 cursor-wait"
      >
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        <span>{processingLabel}</span>
      </button>
    );
  }

  if (recording) {
    return (
      <div className="inline-flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[var(--danger)]/40 bg-[var(--danger-soft)] text-xs font-medium text-[var(--danger)] tabular-nums">
          <span className="w-2 h-2 rounded-full bg-[var(--danger)] animate-pulse" />
          <span>
            {formatTimer(elapsed)} / {formatTimer(MAX_VOICE_DURATION_SECONDS)}
          </span>
        </span>
        <button
          type="button"
          onClick={stopRecording}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium transition cursor-pointer"
        >
          <Square className="w-3 h-3 fill-current" />
          <span>{stopLabel}</span>
        </button>
        <button
          type="button"
          onClick={cancelRecording}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--muted)] hover:text-[var(--text)] transition cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          <span>Cancel</span>
        </button>
      </div>
    );
  }

  const buttonClasses =
    variant === 'primary'
      ? 'inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium transition cursor-pointer disabled:opacity-50'
      : 'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] transition cursor-pointer disabled:opacity-50';

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={startRecording}
      className={buttonClasses}
    >
      <Mic className="w-3.5 h-3.5" />
      <span>{idleLabel}</span>
    </button>
  );
}
