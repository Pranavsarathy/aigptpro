/**
 * Frontend Multimodal Utilities
 * - Smart canvas image compression & resizing (preserving OCR clarity)
 * - Multilingual TTS language detection (English, Indian English, Tamil, Hindi, Telugu, Malayalam)
 * - Hybrid Voice Recognition Manager (Real-time SpeechRecognition + Noise-Suppressed MediaRecorder + VAD + Groq Whisper)
 */

export async function compressImageFile(file, { maxDim = 1600, quality = 0.86 } = {}) {
  if (!file || !file.type?.startsWith('image/')) return file;
  // Keep already-compact files (< 450 KB) untouched to preserve pixel-exact PNG screenshots
  if (file.size <= 450 * 1024 && file.type !== 'image/heic') {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);

      const outputMime = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file);
            return;
          }
          const ext = outputMime === 'image/webp' ? 'webp' : 'jpg';
          const baseName = file.name.replace(/\.[^.]+$/, '');
          resolve(new File([blob], `${baseName}.${ext}`, { type: outputMime }));
        },
        outputMime,
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

export function detectSpeechLanguage(text) {
  if (!text) return 'en-US';
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta-IN'; // Tamil
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN'; // Hindi / Devanagari
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te-IN'; // Telugu
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml-IN'; // Malayalam
  return 'en-IN';
}

export class VoiceSessionManager {
  constructor({ onInterimText, onFinalText, onStatusChange, onError }) {
    this.onInterimText = onInterimText || (() => {});
    this.onFinalText = onFinalText || (() => {});
    this.onStatusChange = onStatusChange || (() => {});
    this.onError = onError || (() => {});

    this.stream = null;
    this.mediaRecorder = null;
    this.chunks = [];
    this.recognition = null;
    this.audioCtx = null;
    this.vadTimer = null;
    this.maxTimer = null;
    this.isActive = false;
    this.hasSpoken = false;
    this.lastSpeechAt = 0;
    this.liveTranscript = '';
    this.cancelled = false;
  }

  async start() {
    if (this.isActive) {
      this.stop(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      this.startFallbackSpeechOnly();
      return;
    }

    try {
      this.cancelled = false;
      this.hasSpoken = false;
      this.liveTranscript = '';
      this.chunks = [];

      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1
        }
      });

      this.isActive = true;
      this.onStatusChange('listening');

      // 1. Start background noise-suppressed audio recording for Groq Whisper
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

      this.mediaRecorder = preferredMime
        ? new MediaRecorder(this.stream, { mimeType: preferredMime })
        : new MediaRecorder(this.stream);

      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          this.chunks.push(e.data);
        }
      };

      this.mediaRecorder.onstop = () => {
        this.finalizeAudio();
      };

      this.mediaRecorder.start(250);

      // 2. Start real-time Web Speech API preview (continuous + interim results)
      this.startLivePreview();

      // 3. Start AudioContext Voice Activity Detection (VAD) & Silence Detection
      this.startVadMonitor();

      // Safety cap at 2 minutes per utterance
      this.maxTimer = setTimeout(() => {
        if (this.isActive) this.stop(false);
      }, 120000);
    } catch (err) {
      console.error('Microphone error:', err);
      this.cleanup();
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        this.onError('Microphone permission was denied. Please allow microphone access in your browser.');
      } else {
        this.startFallbackSpeechOnly();
      }
    }
  }

  startLivePreview() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    try {
      const rec = new SpeechRecognition();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = navigator.language || 'en-IN';

      rec.onresult = (event) => {
        let finalSeg = '';
        let interimSeg = '';
        for (let i = 0; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalSeg += piece + ' ';
          } else {
            interimSeg += piece;
          }
        }
        const combined = (finalSeg + interimSeg).trim();
        if (combined) {
          this.hasSpoken = true;
          this.lastSpeechAt = performance.now();
          this.liveTranscript = combined;
          this.onInterimText(combined);
        }
      };

      rec.onerror = () => {};
      rec.start();
      this.recognition = rec;
    } catch {
      // MediaRecorder + Whisper will still transcribe reliably
    }
  }

  startVadMonitor() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx || !this.stream) return;

      this.audioCtx = new AudioCtx();
      const source = this.audioCtx.createMediaStreamSource(this.stream);
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const startTime = performance.now();
      this.lastSpeechAt = startTime;

      this.vadTimer = setInterval(() => {
        if (!this.isActive) return;
        analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i++) {
          const norm = (data[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / data.length);
        const now = performance.now();

        if (rms > 0.025) {
          this.hasSpoken = true;
          this.lastSpeechAt = now;
        } else if (this.hasSpoken && now - this.lastSpeechAt > 2000) {
          // Natural 2.0s pause after speech triggers transcription
          this.stop(false);
        } else if (!this.hasSpoken && now - startTime > 10000) {
          // Stop cleanly if 10s of initial silence
          this.stop(true);
        }
      }, 150);
    } catch {
      // Ignore if AudioContext blocked
    }
  }

  startFallbackSpeechOnly() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      this.onError('Speech recognition and microphone recording are not supported in this browser.');
      return;
    }

    this.isActive = true;
    this.onStatusChange('listening');
    this.liveTranscript = '';

    const rec = new SpeechRecognition();
    rec.lang = navigator.language || 'en-IN';
    rec.interimResults = true;
    rec.continuous = true;

    rec.onresult = (event) => {
      let text = '';
      for (let i = 0; i < event.results.length; i++) {
        text += (event.results[i][0]?.transcript || '') + ' ';
      }
      this.liveTranscript = text.trim();
      this.onInterimText(this.liveTranscript);
    };

    rec.onerror = (e) => {
      this.isActive = false;
      this.onStatusChange('idle');
      if (e.error !== 'aborted') {
        this.onError(`Voice recognition error: ${e.error}`);
      }
    };

    rec.onend = () => {
      const finalTxt = this.liveTranscript.trim();
      this.isActive = false;
      this.onStatusChange('idle');
      if (finalTxt && !this.cancelled) {
        this.onFinalText(finalTxt, 'auto');
      }
    };

    this.recognition = rec;
    rec.start();
  }

  stop(cancel = false) {
    this.cancelled = cancel;
    if (!this.isActive) return;
    this.isActive = false;

    clearInterval(this.vadTimer);
    clearTimeout(this.maxTimer);

    if (this.recognition) {
      try { this.recognition.stop(); } catch {}
      this.recognition = null;
    }

    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch {
        this.finalizeAudio();
      }
    } else {
      this.cleanup();
      this.onStatusChange('idle');
    }
  }

  async finalizeAudio() {
    const recordedChunks = [...this.chunks];
    const mimeType = this.mediaRecorder?.mimeType || 'audio/webm';
    const fallbackText = this.liveTranscript.trim();
    const wasCancelled = this.cancelled;

    this.cleanup();

    if (wasCancelled || recordedChunks.length === 0) {
      this.onStatusChange('idle');
      if (!wasCancelled && fallbackText) {
        this.onFinalText(fallbackText, 'auto');
      }
      return;
    }

    const blob = new Blob(recordedChunks, { type: mimeType });
    if (blob.size < 1200) {
      this.onStatusChange('idle');
      if (fallbackText) this.onFinalText(fallbackText, 'auto');
      return;
    }

    this.onStatusChange('transcribing');
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);

    try {
      const formData = new FormData();
      const ext = mimeType.includes('mp4') ? 'm4a' : 'webm';
      formData.append('audio', blob, `voice-input.${ext}`);
      formData.append('language', 'auto');

      const res = await fetch('/api/voice/transcribe', {
        method: 'POST',
        body: formData,
        signal: controller.signal
      });

      if (res.ok) {
        const data = await res.json();
        const whisperText = (data.text || '').trim();
        this.onStatusChange('idle');
        if (whisperText) {
          this.onFinalText(whisperText, data.language || 'auto');
          return;
        }
      }
    } catch (err) {
      console.warn('Whisper fallback to browser transcript:', err.message);
    } finally {
      clearTimeout(timeoutId);
    }

    this.onStatusChange('idle');
    if (fallbackText) {
      this.onFinalText(fallbackText, 'auto');
    }
  }

  cleanup() {
    clearInterval(this.vadTimer);
    clearTimeout(this.maxTimer);
    if (this.recognition) {
      try { this.recognition.stop(); } catch {}
      this.recognition = null;
    }
    if (this.audioCtx) {
      try { this.audioCtx.close(); } catch {}
      this.audioCtx = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.mediaRecorder = null;
  }
}
