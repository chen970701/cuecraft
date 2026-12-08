import type { PhysicsEvent } from '../core/physics';

/**
 * 音效系统：全部由 WebAudio 实时合成，由物理事件触发。
 * - 音量随碰撞速度变化；
 * - 同类音效有最小触发间隔，避免连续碰撞时声音糊成一片；
 * - 滚动声由当前台面上球的最大速度驱动。
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private rollGain: GainNode | null = null;
  private rollSource: AudioBufferSourceNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volume = 0.7;
  private muted = false;
  private lastPlayed: Record<string, number> = {};

  /** 必须在用户手势中调用一次，浏览器才允许发声 */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor =
      typeof window !== 'undefined'
        ? window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(this.ctx.destination);
    this.noiseBuffer = this.createNoiseBuffer();
    this.startRollingLoop();
  }

  setVolume(v: number): void {
    this.volume = Math.min(1, Math.max(0, v));
    this.applyGain();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    this.applyGain();
  }

  private applyGain(): void {
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  private createNoiseBuffer(): AudioBuffer {
    const ctx = this.ctx!;
    const length = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // 固定种子的伪随机，保证测试可复现
    let seed = 1234567;
    for (let i = 0; i < length; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      data[i] = (seed / 0x7fffffff) * 2 - 1;
    }
    return buffer;
  }

  private startRollingLoop(): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 260;
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master!);
    src.start();
    this.rollSource = src;
    this.rollGain = gain;
  }

  private throttle(key: string, minIntervalMs: number): boolean {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const last = this.lastPlayed[key] ?? -Infinity;
    if (now - last < minIntervalMs) return false;
    this.lastPlayed[key] = now;
    return true;
  }

  /** 根据物理事件触发音效 */
  handleEvents(events: PhysicsEvent[]): void {
    for (const ev of events) {
      switch (ev.kind) {
        case 'ball-ball':
          this.ballBall(ev.speed);
          break;
        case 'ball-cushion':
          this.cushion(ev.speed);
          break;
        case 'pocket':
          this.pocket();
          break;
        default:
          break;
      }
    }
  }

  ballBall(speed: number): void {
    if (!this.ctx || !this.master || !this.throttle('ball', 18)) return;
    const g = Math.min(1, speed / 4);
    if (g < 0.01) return;
    this.playTone(2100 + 900 * g, 0.035, 0.32 * g, 'sine');
    this.playNoise(0.02, 0.22 * g, 4200);
  }

  cushion(speed: number): void {
    if (!this.ctx || !this.master || !this.throttle('cushion', 35)) return;
    const g = Math.min(1, speed / 4);
    if (g < 0.02) return;
    this.playTone(180 + 60 * g, 0.09, 0.42 * g, 'sine');
    this.playNoise(0.05, 0.12 * g, 900);
  }

  cueHit(speed: number): void {
    if (!this.ctx || !this.master) return;
    const g = Math.min(1, speed / 8);
    this.playTone(900 + 500 * g, 0.05, 0.3 + 0.35 * g, 'triangle');
    this.playNoise(0.03, 0.25 + 0.25 * g, 2600);
  }

  pocket(): void {
    if (!this.ctx || !this.master || !this.throttle('pocket', 60)) return;
    this.playTone(120, 0.22, 0.5, 'sine');
    this.playNoise(0.18, 0.3, 500);
  }

  /** 滚动声：level 为 0~1 的归一化速度 */
  updateRolling(level: number): void {
    if (!this.ctx || !this.rollGain) return;
    const target = Math.min(0.22, Math.max(0, level) * 0.22);
    this.rollGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
  }

  private playTone(freq: number, duration: number, gain: number, type: OscillatorType): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = ctx.createGain();
    const t0 = ctx.currentTime;
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + duration);
    osc.connect(g);
    g.connect(this.master!);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  private playNoise(duration: number, gain: number, filterFreq: number): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.2;
    const g = ctx.createGain();
    const t0 = ctx.currentTime;
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master!);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + duration + 0.02);
  }

  dispose(): void {
    this.rollSource?.stop();
    void this.ctx?.close();
    this.ctx = null;
  }
}

export const sound = new SoundEngine();
