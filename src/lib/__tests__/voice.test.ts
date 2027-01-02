import { describe, expect, it } from 'vitest';
import { normalizeAudioMimeType } from '../recipes/voice';

describe('voice audio MIME normalization', () => {
  it('normalizes browser MediaRecorder MIME strings to Gemini-supported audio types', () => {
    expect(normalizeAudioMimeType('audio/webm;codecs=opus')).toBe('audio/webm');
    expect(normalizeAudioMimeType('video/webm;codecs=vp8,opus')).toBe('audio/webm');
    expect(normalizeAudioMimeType('audio/mp4')).toBe('audio/m4a');
    expect(normalizeAudioMimeType('audio/mp4;codecs=mp4a.40.2')).toBe('audio/m4a');
    expect(normalizeAudioMimeType('audio/x-m4a')).toBe('audio/m4a');
    expect(normalizeAudioMimeType('audio/ogg;codecs=opus')).toBe('audio/ogg');
    expect(normalizeAudioMimeType('audio/x-wav')).toBe('audio/wav');
    expect(normalizeAudioMimeType('audio/wave')).toBe('audio/wav');
    expect(normalizeAudioMimeType('audio/mpeg')).toBe('audio/mpeg');
    expect(normalizeAudioMimeType('')).toBe('audio/webm');
    expect(normalizeAudioMimeType('   ')).toBe('audio/webm');
  });

  it('rejects unsupported non-audio MIME types', () => {
    expect(normalizeAudioMimeType('image/png')).toBeNull();
    expect(normalizeAudioMimeType('text/plain')).toBeNull();
    expect(normalizeAudioMimeType('application/pdf')).toBeNull();
  });
});
