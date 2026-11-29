import type { EQSettings, Track } from '../types/dj';

/**
 * Procedural Real-Time Web Audio Synthesizer & Studio Console Mixer.
 * Generates tempo-locked, key-accurate electronic & organic grooves for every
 * catalog track with live 3-band EQ, low-pass filter sweep, crossfade ducking,
 * and real-time AnalyserNode FFT data for the canvas spectrum visualizer.
 */
export class DJAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private duckGain: GainNode | null = null;
  private lowEQ: BiquadFilterNode | null = null;
  private midEQ: BiquadFilterNode | null = null;
  private highEQ: BiquadFilterNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private analyser: AnalyserNode | null = null;

  private activeTrack: Track | null = null;
  private isPlaying = false;
  private volume = 0.72;
  private eq: EQSettings = { lowDb: 0, midDb: 0, highDb: 0, filterHz: 18000 };

  private stepIndex = 0;
  private schedulerId: number | null = null;
  private nextStepTime = 0;
  private noiseBuffer: AudioBuffer | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();

      this.lowEQ = this.ctx.createBiquadFilter();
      this.lowEQ.type = 'lowshelf';
      this.lowEQ.frequency.value = 120;

      this.midEQ = this.ctx.createBiquadFilter();
      this.midEQ.type = 'peaking';
      this.midEQ.frequency.value = 1100;
      this.midEQ.Q.value = 0.9;

      this.highEQ = this.ctx.createBiquadFilter();
      this.highEQ.type = 'highshelf';
      this.highEQ.frequency.value = 4800;

      this.filterNode = this.ctx.createBiquadFilter();
      this.filterNode.type = 'lowpass';
      this.filterNode.frequency.value = this.eq.filterHz;
      this.filterNode.Q.value = 1.2;

      this.duckGain = this.ctx.createGain();
      this.duckGain.gain.value = 1.0;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.78;

      this.lowEQ.connect(this.midEQ);
      this.midEQ.connect(this.highEQ);
      this.highEQ.connect(this.filterNode);
      this.filterNode.connect(this.duckGain);
      this.duckGain.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      // Pre-build short white noise buffer for crisp hi-hats & snares
      const len = this.ctx.sampleRate * 0.25;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
      this.applyEQ(this.eq);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public loadTrack(track: Track, crossfade = false): void {
    this.activeTrack = track;
    if (crossfade && this.ctx && this.duckGain && this.isPlaying) {
      const now = this.ctx.currentTime;
      this.duckGain.gain.cancelScheduledValues(now);
      this.duckGain.gain.setValueAtTime(this.duckGain.gain.value, now);
      this.duckGain.gain.linearRampToValueAtTime(0.28, now + 0.35);
      this.duckGain.gain.linearRampToValueAtTime(1.0, now + 1.15);
    }
  }

  public start(track: Track): void {
    this.activeTrack = track;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.isPlaying = true;
    this.nextStepTime = ctx.currentTime + 0.04;

    if (this.schedulerId === null) {
      this.schedulerId = window.setInterval(() => this.scheduleSteps(), 25);
    }
  }

  public pause(): void {
    this.isPlaying = false;
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
  }

  public applyEQ(settings: EQSettings): void {
    this.eq = { ...settings };
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.lowEQ?.gain.setTargetAtTime(settings.lowDb, now, 0.04);
    this.midEQ?.gain.setTargetAtTime(settings.midDb, now, 0.04);
    this.highEQ?.gain.setTargetAtTime(settings.highDb, now, 0.04);
    this.filterNode?.frequency.setTargetAtTime(settings.filterHz, now, 0.05);
  }

  public setVoiceDucking(active: boolean): void {
    if (!this.ctx || !this.duckGain) return;
    const now = this.ctx.currentTime;
    this.duckGain.gain.setTargetAtTime(active ? 0.25 : 1.0, now, 0.14);
  }

  public getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || !this.isPlaying) {
      return false;
    }
    this.analyser.getByteFrequencyData(target);
    return true;
  }

  public dispose(): void {
    this.pause();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }

  private scheduleSteps(): void {
    if (!this.isPlaying || !this.ctx || !this.activeTrack || !this.lowEQ) return;

    const track = this.activeTrack;
    const sixteenthSec = 60 / track.bpm / 4;

    while (this.nextStepTime < this.ctx.currentTime + 0.12) {
      this.triggerStep(this.stepIndex, this.nextStepTime, track, sixteenthSec);
      this.nextStepTime += sixteenthSec;
      this.stepIndex = (this.stepIndex + 1) % 32;
    }
  }

  private triggerStep(step: number, time: number, track: Track, stepDur: number): void {
    if (!this.ctx || !this.lowEQ) return;
    const { synth, energy } = track;
    const beatPos = step % 4;
    const barPos = step % 16;

    // 1. Punchy Studio Kick on quarter notes (stronger on high-energy genres)
    if (beatPos === 0 && (energy > 0.45 || barPos === 0 || barPos === 10)) {
      this.playKick(time, 0.34 + energy * 0.26);
    }

    // 2. Crisp Hi-hat / shaker groove
    if (beatPos === 2 || (synth.hatDensity > 0.7 && step % 2 === 1)) {
      this.playHat(time, 0.04 + synth.hatDensity * 0.06, beatPos === 2 ? 0.07 : 0.03);
    }

    // 3. Soft Clap/Snare on beats 2 and 4
    if (barPos === 4 || barPos === 12) {
      this.playSnare(time, 0.09 + energy * 0.08);
    }

    // 4. Syncopated Analog Bassline
    if (synth.bassPattern[step % synth.bassPattern.length] === 1) {
      const interval = synth.scaleIntervals[(Math.floor(step / 8) + (step % 3 === 0 ? 1 : 0)) % synth.scaleIntervals.length];
      const freq = synth.rootHz * Math.pow(2, interval / 12);
      this.playBass(time, freq, stepDur * 1.4, synth.waveform, 0.18 + energy * 0.1);
    }

    // 5. Lush Melodic Pad / Arpeggio Chord hits
    if (barPos === 0 || barPos === 6 || barPos === 12) {
      const chordRootIdx = Math.floor(step / 16) === 0 ? 0 : 2;
      const chordIntervals = [
        synth.scaleIntervals[chordRootIdx % synth.scaleIntervals.length],
        synth.scaleIntervals[(chordRootIdx + 1) % synth.scaleIntervals.length],
        synth.scaleIntervals[(chordRootIdx + 2) % synth.scaleIntervals.length],
      ];
      chordIntervals.forEach((semi, idx) => {
        const freq = synth.rootHz * 2 * Math.pow(2, semi / 12);
        this.playPadNote(time + idx * 0.025, freq, stepDur * 5.2, 0.042 * synth.padWarmth);
      });
    }
  }

  private playKick(time: number, amp: number): void {
    if (!this.ctx || !this.lowEQ) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.09);

    gain.gain.setValueAtTime(amp, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.24);

    osc.connect(gain);
    gain.connect(this.lowEQ);
    osc.start(time);
    osc.stop(time + 0.25);
  }

  private playHat(time: number, amp: number, dur: number): void {
    if (!this.ctx || !this.lowEQ || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7200;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(amp, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.lowEQ);
    src.start(time);
    src.stop(time + dur + 0.01);
  }

  private playSnare(time: number, amp: number): void {
    if (!this.ctx || !this.lowEQ || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1900;
    bp.Q.value = 0.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(amp, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.13);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.lowEQ);
    src.start(time);
    src.stop(time + 0.14);
  }

  private playBass(
    time: number,
    freq: number,
    dur: number,
    waveform: OscillatorType,
    amp: number,
  ): void {
    if (!this.ctx || !this.lowEQ) return;
    const osc = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = waveform;
    osc.frequency.setValueAtTime(freq, time);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, time);
    lp.frequency.exponentialRampToValueAtTime(160, time + dur);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(amp, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.lowEQ);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private playPadNote(time: number, freq: number, dur: number, amp: number): void {
    if (!this.ctx || !this.lowEQ) return;
    const osc = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    lp.type = 'lowpass';
    lp.frequency.value = 1400;

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(amp, time + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.lowEQ);
    osc.start(time);
    osc.stop(time + dur + 0.04);
  }
}
