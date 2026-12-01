import type { WeatherType } from './types';

const VOLUME_STORAGE_KEY = 'hearthvale_sound_volume';
const MUTED_STORAGE_KEY = 'hearthvale_sound_muted';

function loadSavedVolume(): number {
  try {
    const raw = window.localStorage.getItem(VOLUME_STORAGE_KEY);
    if (raw !== null) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) return Math.max(0, Math.min(1, parsed));
    }
  } catch {
    // Ignore storage restriction
  }
  return 0.7;
}

function loadSavedMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = typeof window !== 'undefined' ? loadSavedMuted() : false;
  private volume = typeof window !== 'undefined' ? loadSavedVolume() : 0.7;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private started = false;

  public unlock() {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
      this.started = true;
      this.setupAmbientNoise();
    } catch {
      // AudioContext unavailable in headless or restricted context
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getVolume(): number {
    return this.volume;
  }

  public setMuted(mute: boolean) {
    this.muted = mute;
    try {
      window.localStorage.setItem(MUTED_STORAGE_KEY, mute ? '1' : '0');
    } catch {
      // ignore
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : this.volume, this.ctx.currentTime, 0.08);
    }
  }

  public setVolume(nextVol: number) {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(nextVol) ? nextVol : 0.7));
    this.volume = clamped;
    if (clamped > 0 && this.muted) {
      this.muted = false;
      try {
        window.localStorage.setItem(MUTED_STORAGE_KEY, '0');
      } catch {
        // ignore
      }
    }
    try {
      window.localStorage.setItem(VOLUME_STORAGE_KEY, clamped.toFixed(2));
    } catch {
      // ignore
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : clamped, this.ctx.currentTime, 0.06);
    }
  }

  private getOutputNode(): AudioNode | null {
    return this.masterGain ?? this.ctx?.destination ?? null;
  }

  private setupAmbientNoise() {
    if (!this.ctx) return;
    const out = this.getOutputNode();
    if (!out) return;
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 3.0;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 500;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start();

    this.ambientFilter = filter;
    this.ambientGain = gain;
  }

  public updateWeatherAmbience(weather: WeatherType, paused: boolean) {
    if (!this.ctx || !this.ambientGain || !this.ambientFilter) return;
    const now = this.ctx.currentTime;
    if (this.muted || this.volume <= 0.001 || paused) {
      this.ambientGain.gain.setTargetAtTime(0, now, 0.25);
      return;
    }
    if (weather === 'clear') {
      this.ambientFilter.frequency.setTargetAtTime(340, now, 0.5);
      this.ambientGain.gain.setTargetAtTime(0.012, now, 0.5);
    } else if (weather === 'rain') {
      this.ambientFilter.frequency.setTargetAtTime(1450, now, 0.4);
      this.ambientGain.gain.setTargetAtTime(0.045, now, 0.4);
    } else if (weather === 'storm') {
      this.ambientFilter.frequency.setTargetAtTime(1900, now, 0.35);
      this.ambientGain.gain.setTargetAtTime(0.072, now, 0.35);
    } else if (weather === 'icy') {
      this.ambientFilter.frequency.setTargetAtTime(880, now, 0.45);
      this.ambientGain.gain.setTargetAtTime(0.038, now, 0.45);
    } else {
      this.ambientFilter.frequency.setTargetAtTime(620, now, 0.5);
      this.ambientGain.gain.setTargetAtTime(0.032, now, 0.5);
    }
  }

  public playBless(pitch = 1.0) {
    if (this.muted || this.volume <= 0.001 || !this.ctx) return;
    const out = this.getOutputNode();
    if (!out) return;
    const now = this.ctx.currentTime;
    const notes = [523.25 * pitch, 659.25 * pitch, 783.99 * pitch];
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.045);
      gain.gain.setValueAtTime(0.001, now + idx * 0.045);
      gain.gain.linearRampToValueAtTime(0.065, now + idx * 0.045 + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.045 + 0.32);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.35);
    });
  }

  public playChop() {
    if (this.muted || this.volume <= 0.001 || !this.ctx) return;
    const out = this.getOutputNode();
    if (!out) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(185 + Math.random() * 35, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.09);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playBuildComplete() {
    if (this.muted || this.volume <= 0.001 || !this.ctx) return;
    const out = this.getOutputNode();
    if (!out) return;
    const now = this.ctx.currentTime;
    const chord = [392.0, 493.88, 587.33, 783.99];
    chord.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      gain.gain.setValueAtTime(0.001, now + i * 0.055);
      gain.gain.linearRampToValueAtTime(0.055, now + i * 0.055 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + i * 0.055 + 0.48);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.5);
    });
  }

  public playSmite(heavy = false) {
    if (this.muted || this.volume <= 0.001 || !this.ctx) return;
    const out = this.getOutputNode();
    if (!out) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(heavy ? 110 : 145, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + (heavy ? 0.72 : 0.46));
    oscGain.gain.setValueAtTime(heavy ? 0.16 : 0.12, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.76 : 0.5));
    osc.connect(oscGain);
    oscGain.connect(out);
    osc.start(now);
    osc.stop(now + (heavy ? 0.78 : 0.52));

    const len = Math.floor(this.ctx.sampleRate * (heavy ? 0.55 : 0.35));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 1.8);
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = heavy ? 520 : 1200;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(heavy ? 0.18 : 0.13, now);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    noise.start(now);
  }

  public dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
