/**
 * Web Audio mixer. Procedural score and effects, location beds and Mandarin dialogue.
 *
 * Design rules: light horror, never shrill. Everything above ~3 kHz is kept
 * quiet, master level is modest and a compressor guards the output.
 */

import { RoomTone } from './RoomTone';
import { dialogue } from './Dialogue';
import type { Sound } from '../cinema/Direction';

type Surface = 'gravel' | 'wood' | 'metal';

interface ToneOpts {
  type: OscillatorType;
  freq: number;
  freqEnd?: number;
  t: number;
  a: number;
  d: number;
  peak: number;
  dest: AudioNode;
  lp?: number;
  detune?: number;
}

interface NoiseOpts {
  t: number;
  a: number;
  d: number;
  peak: number;
  filter: BiquadFilterType;
  freq: number;
  freqEnd?: number;
  q?: number;
  dest: AudioNode;
}

const MASTER_LEVEL = 0.55;

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export type Room = 'street' | 'interior' | 'alley' | 'platform';

export class AudioEngine {
  private readonly pans: StereoPannerNode[] = [];
  private readonly rooms = new Map<Room, GainNode>();
  private room: Room = 'street';
  private readonly score: GainNode[] = [];
  private tension = -1;
  private lastThreat = -1;

  // Fixed stereo buses preserve concurrent sounds from opposite directions.
  private spatial(pan: number): AudioNode | null {
    return this.pans[Math.round(8 + 8 * Math.max(-1, Math.min(1, pan)))] ?? this.sfxBus;
  }

  private buildRooms(ctx: AudioContext, bus: GainNode) {
    const send = ctx.createGain();
    this.persistent.push(send);
    for (let i = -8; i <= 8; i++) {
      const p = ctx.createStereoPanner();
      p.pan.value = i / 8;
      p.connect(bus); p.connect(send);
      this.pans.push(p); this.persistent.push(p);
    }
    // Early reflection delay and decay differ between the covered workshop,
    // parallel warehouse walls, and the open station canopy.
    for (const [name, delay, duration] of [
      ['interior', 0.011, 0.46], ['alley', 0.029, 0.78], ['platform', 0.052, 1.45],
    ] as const) {
      const ir = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const data = ir.getChannelData(c);
        for (let i = Math.floor(delay * ctx.sampleRate); i < data.length; i++) {
          const t = i / ctx.sampleRate;
          data[i] = (Math.random() * 2 - 1) * Math.exp(-6 * t / duration) * 0.08;
        }
        for (let j = 1; j <= 4; j++) data[Math.floor((delay * j + c * .0017) * ctx.sampleRate)] += .55 / j;
      }
      const reverb = ctx.createConvolver(), gain = ctx.createGain();
      reverb.normalize = false; reverb.buffer = ir; gain.gain.value = 0;
      send.connect(gain); gain.connect(reverb); reverb.connect(bus);
      this.rooms.set(name, gain); this.persistent.push(gain, reverb);
    }
  }

  setRoom(room: Room) {
    if (this.room === room || !this.ctx) return;
    this.room = room;
    this.rooms.forEach((gain, key) => gain.gain.setTargetAtTime(key === room ? 0.14 : 0, this.ctx!.currentTime, 0.22));
  }

  // Two bars on one clock. The tuned relay and the faster answering figure
  // run silently until their respective threat ranges open up.
  private buildScore(ctx: AudioContext, bus: GainNode) {
    const start = ctx.currentTime + .05;
    for (const notes of [
      [46.25,0,0,0,69.3,0,0,0,46.25,0,0,0,54.99,0,0,0],
      [185,0,0,277.18,0,0,220,0,185,0,0,0,164.81,0,0,0],
      [369.99,0,277.18,0,369.99,277.18,0,329.63,369.99,0,277.18,0,220,277.18,0,0],
    ]) {
      const step = .375, layer = this.score.length;
      const buf = ctx.createBuffer(1, ctx.sampleRate * step * notes.length, ctx.sampleRate);
      const data = buf.getChannelData(0);
      notes.forEach((freq, i) => {
        if (!freq) return;
        const offset = Math.round(i * step * ctx.sampleRate);
        for (let j = 0; j < ctx.sampleRate * (layer ? .65 : 1.45) && j + offset < data.length; j++) {
          const t = j / ctx.sampleRate, phase = 2 * Math.PI * freq * t;
          data[offset + j] += (Math.sin(phase) + .23 * Math.sin(phase * 2.013)) *
            Math.min(1, t * (layer ? 130 : 8)) * Math.exp(-t * [5, 11, 22][layer]);
        }
      });
      const src = ctx.createBufferSource(), level = ctx.createGain();
      src.buffer = buf; src.loop = true; level.gain.value = layer ? 0 : .04;
      src.connect(level); level.connect(bus); src.start(start);
      this.loops.push(src); this.persistent.push(level); this.score.push(level);
    }
  }

  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private ambBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;

  private muted = false;
  private disposed = false;

  // Continuous / looping nodes (stopped on dispose)
  private loops: AudioScheduledSourceNode[] = [];
  private persistent: AudioNode[] = [];

  // Rain
  private rainGain: GainNode | null = null;
  // Drone
  private droneOscs: OscillatorNode[] = [];
  private droneBase: number[] = [];
  private droneFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;
  // Threat
  private staticGate: GainNode | null = null;
  private staticLevel: GainNode | null = null;
  private staticFilter: BiquadFilterNode | null = null;
  private threat = 0;
  private nextBeat = 0;

  // Timers
  private tickTimer: number | null = null;
  private dripTimer: number | null = null;
  private eventTimer: number | null = null;
  private tickCount = 0;

  constructor() {
    // Context is created lazily in start() (requires a user gesture).
  }

  /** Must be called from a user gesture (click/touch). Creates AudioContext lazily, starts ambience. Safe to call twice. */
  start(): void {
    if (this.disposed) return;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
      return;
    }
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;

    let ctx: AudioContext;
    try {
      ctx = new Ctor();
    } catch {
      return;
    }
    this.ctx = ctx;

    // iOS unlock: resume + play a silent buffer within the gesture.
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    try {
      const silent = ctx.createBufferSource();
      silent.buffer = ctx.createBuffer(1, 1, 22050);
      silent.connect(ctx.destination);
      silent.onended = () => silent.disconnect();
      silent.start(0);
    } catch {
      /* ignore */
    }

    // Master chain: buses -> master gain -> compressor -> destination
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.005;
    comp.release.value = 0.25;
    comp.connect(ctx.destination);
    this.persistent.push(comp);

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : MASTER_LEVEL * this.volume;
    master.connect(comp);
    this.master = master;

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 1;
    this.sfxBus.connect(master);

    this.ambBus = ctx.createGain();
    this.ambBus.gain.value = 0;
    this.ambBus.gain.setTargetAtTime(1, ctx.currentTime, 1.5); // fade in ambience
    this.ambBus.connect(master);

    // Shared 2 s white-noise buffer
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;

    this.buildRooms(ctx, this.sfxBus);
    this.buildScore(ctx, this.ambBus);
    this.buildRain();
    this.buildDrone();
    this.buildThreat();

    this.tickTimer = window.setInterval(() => this.tick(), 50);
    this.scheduleDrip();
    this.scheduleDistantEvent();
  }

  private volume = 1;

  setMuted(m: boolean): void {
    this.muted = m;
    this.applyLevel();
  }

  /** 0..1 用户音量（与静音独立） */
  setVolume(v: number): void {
    this.volume = clamp01(v);
    this.applyLevel();
  }

  private applyLevel(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    this.master.gain.cancelScheduledValues(ctx.currentTime);
    this.master.gain.setTargetAtTime(this.muted ? 0 : MASTER_LEVEL * this.volume, ctx.currentTime, 0.08);
  }

  /** 0..1 proximity of custodian. Drives radio-static crackle bed + low heartbeat thump (55→120bpm above 0.35). */
  setThreat(v: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.staticLevel || !this.staticFilter) return;
    const t = clamp01(Number.isFinite(v) ? v : 0);
    if (Math.abs(this.lastThreat - t) < 0.005 && t !== 0 || t === this.lastThreat) return;
    this.lastThreat = this.threat = t;
    this.score[0].gain.setTargetAtTime(.04 + t * .055, ctx.currentTime, .6);
    this.score[1].gain.setTargetAtTime(clamp01((t - .22) * 2.5) * .068, ctx.currentTime, .3);
    this.score[2].gain.setTargetAtTime(clamp01((t - .60) * 3) * .046, ctx.currentTime, .22);
    const now = ctx.currentTime;
    this.staticLevel.gain.setTargetAtTime(t * t * 0.16, now, 0.25);
    // static gets a touch brighter/narrower as it nears, still mid-band
    this.staticFilter.frequency.setTargetAtTime(900 + t * 700, now, 0.3);
  }

  /** 0..1 tasks-done fraction; subtly raises the low drone's filter/pitch. */
  setTension(v: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.droneFilter || !this.droneGain) return;
    const t = clamp01(Number.isFinite(v) ? v : 0);
    const now = ctx.currentTime;
    if (this.tension === t) return;
    this.tension = t;
    this.droneFilter.frequency.setTargetAtTime(110 + t * 220, now, 1.2);
    this.droneGain.gain.setTargetAtTime(0.16 + t * 0.08, now, 1.2);
    for (let i = 0; i < this.droneOscs.length; i++) {
      this.droneOscs[i].frequency.setTargetAtTime(this.droneBase[i] * (1 + t * 0.003), now, 1.5);
    }
  }

  /** footstep; heavy=true for custodian (lower, mechanical servo click). vol 0..1 */
  footstep(surface: Surface, heavy: boolean, vol: number, pan = 0): void {
    const ctx = this.ctx;
    const dest = this.spatial(pan);
    if (!ctx || !dest) return;
    const v = clamp01(vol);
    if (v < 0.01) return;
    const t = ctx.currentTime + 0.005;
    const p = heavy ? 0.55 : 1; // pitch scale
    const j = rand(0.9, 1.1); // variation

    switch (surface) {
      case 'gravel': {
        this.noise({ t, a: 0.004, d: 0.09, peak: 0.22 * v, filter: 'bandpass', freq: 900 * p * j, q: 0.7, dest });
        // crunchy grains
        const grains = heavy ? 2 : 3;
        for (let i = 0; i < grains; i++) {
          this.noise({
            t: t + rand(0.005, 0.05),
            a: 0.002,
            d: 0.025,
            peak: 0.1 * v,
            filter: 'bandpass',
            freq: rand(1200, 2000) * p,
            q: 2,
            dest,
          });
        }
        break;
      }
      case 'wood': {
        this.tone({ type: 'sine', freq: 150 * p * j, freqEnd: 80 * p, t, a: 0.004, d: 0.12, peak: 0.3 * v, dest });
        this.noise({ t, a: 0.003, d: 0.05, peak: 0.12 * v, filter: 'bandpass', freq: 600 * p * j, q: 1.5, dest });
        break;
      }
      case 'metal': {
        this.noise({ t, a: 0.002, d: 0.06, peak: 0.12 * v, filter: 'bandpass', freq: 1800 * p * j, q: 6, dest });
        this.tone({ type: 'triangle', freq: 310 * p * j, t, a: 0.003, d: 0.22, peak: 0.07 * v, dest, lp: 1400 });
        this.tone({ type: 'sine', freq: 120 * p, freqEnd: 70 * p, t, a: 0.003, d: 0.08, peak: 0.18 * v, dest });
        break;
      }
    }

    if (heavy) {
      // Deep body thump
      this.tone({ type: 'sine', freq: 70 * j, freqEnd: 38, t, a: 0.006, d: 0.22, peak: 0.42 * v, dest });
      // Servo click (dull square blip, lowpassed)
      this.tone({ type: 'square', freq: 95, t: t + 0.03, a: 0.002, d: 0.03, peak: 0.08 * v, dest, lp: 900 });
      // Servo whine glide, very soft
      this.tone({
        type: 'sawtooth',
        freq: 210 * j,
        freqEnd: 140,
        t: t + 0.06,
        a: 0.03,
        d: 0.14,
        peak: 0.035 * v,
        dest,
        lp: 700,
      });
    }
  }

  /** soft telegraph-key clicking while working at a console */
  taskTick(): void {
    const ctx = this.ctx;
    const dest = this.sfxBus;
    if (!ctx || !dest) return;
    const t = ctx.currentTime + 0.005;
    const clicks = Math.random() < 0.4 ? 2 : 1;
    let off = 0;
    for (let i = 0; i < clicks; i++) {
      const tt = t + off;
      // key down
      this.noise({ t: tt, a: 0.001, d: 0.018, peak: 0.1, filter: 'bandpass', freq: rand(1800, 2400), q: 3, dest });
      this.tone({ type: 'sine', freq: 420, freqEnd: 300, t: tt, a: 0.002, d: 0.03, peak: 0.05, dest });
      // key up, a bit softer
      const up = tt + rand(0.04, 0.08);
      this.noise({ t: up, a: 0.001, d: 0.012, peak: 0.05, filter: 'bandpass', freq: rand(1400, 1900), q: 3, dest });
      off += rand(0.1, 0.13);
    }
  }

  /** task finished: mechanical relay clunk + a soft two-note bell */
  taskDone(pan = 0): void {
    const ctx = this.ctx;
    const dest = this.spatial(pan);
    if (!ctx || !dest) return;
    const t = ctx.currentTime + 0.01;
    // relay clunk
    this.noise({ t, a: 0.002, d: 0.09, peak: 0.25, filter: 'lowpass', freq: 500, q: 1, dest });
    this.tone({ type: 'sine', freq: 110, freqEnd: 55, t, a: 0.003, d: 0.12, peak: 0.3, dest });
    this.noise({ t: t + 0.06, a: 0.001, d: 0.03, peak: 0.08, filter: 'bandpass', freq: 1200, q: 4, dest });
    // soft bell: two notes (C5, E5) with a quiet inharmonic partial
    const notes = [523.25, 659.25];
    notes.forEach((f, i) => {
      const nt = t + 0.18 + i * 0.22;
      this.tone({ type: 'sine', freq: f, t: nt, a: 0.008, d: 1.2, peak: 0.09, dest, lp: 2000 });
      this.tone({ type: 'sine', freq: f * 2.76, t: nt, a: 0.005, d: 0.35, peak: 0.012, dest, lp: 2200 });
      this.tone({ type: 'sine', freq: f * 0.5, t: nt, a: 0.01, d: 0.9, peak: 0.04, dest });
    });
  }

  /** exits powered: low rising electrical hum + distant train-horn-like two-tone */
  exitsOpen(): void {
    const ctx = this.ctx;
    const dest = this.sfxBus;
    if (!ctx || !dest) return;
    const t = ctx.currentTime + 0.02;
    // Rising hum
    const hum = ctx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.setValueAtTime(40, t);
    hum.frequency.exponentialRampToValueAtTime(100, t + 2.5);
    const hum2 = ctx.createOscillator();
    hum2.type = 'sine';
    hum2.frequency.setValueAtTime(80, t);
    hum2.frequency.exponentialRampToValueAtTime(200, t + 2.5);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(200, t);
    lp.frequency.exponentialRampToValueAtTime(650, t + 2.5);
    lp.Q.value = 2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.14, t + 1.8);
    g.gain.setValueAtTime(0.14, t + 2.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 4.2);
    hum.connect(lp);
    hum2.connect(lp);
    lp.connect(g);
    g.connect(dest);
    hum.start(t);
    hum2.start(t);
    hum.stop(t + 4.3);
    hum2.stop(t + 4.3);
    this.cleanup([hum, hum2], [lp, g]);

    // Distant two-tone horn
    this.horn(t + 1.4, dest, 0.07);
  }

  /** civilian hit: dull thud + short filtered noise burst */
  hit(): void {
    const ctx = this.ctx;
    const dest = this.sfxBus;
    if (!ctx || !dest) return;
    const t = ctx.currentTime + 0.005;
    this.tone({ type: 'sine', freq: 95, freqEnd: 38, t, a: 0.004, d: 0.22, peak: 0.55, dest });
    this.tone({ type: 'triangle', freq: 180, freqEnd: 70, t, a: 0.003, d: 0.08, peak: 0.12, dest, lp: 600 });
    this.noise({ t, a: 0.003, d: 0.14, peak: 0.25, filter: 'lowpass', freq: 900, freqEnd: 300, q: 0.8, dest });
  }

  /** civilian downed / restrained: descending muted tone */
  down(): void {
    const ctx = this.ctx;
    const dest = this.sfxBus;
    if (!ctx || !dest) return;
    const t = ctx.currentTime + 0.01;
    this.tone({ type: 'triangle', freq: 330, freqEnd: 110, t, a: 0.05, d: 1.3, peak: 0.16, dest, lp: 700 });
    this.tone({ type: 'sine', freq: 165, freqEnd: 55, t, a: 0.05, d: 1.4, peak: 0.12, dest });
    this.noise({ t, a: 0.2, d: 1.0, peak: 0.03, filter: 'bandpass', freq: 700, freqEnd: 250, q: 2, dest });
  }

  /** civilian escaped: brief warm major chord swell */
  escape(): void {
    const ctx = this.ctx;
    const dest = this.sfxBus;
    if (!ctx || !dest) return;
    const t = ctx.currentTime + 0.01;
    const chord = [261.63, 329.63, 392.0, 523.25];
    chord.forEach((f, i) => {
      this.tone({ type: 'triangle', freq: f, t: t + i * 0.03, a: 0.35, d: 1.6, peak: 0.055, dest, lp: 1600, detune: rand(-6, 6) });
    });
    this.tone({ type: 'sine', freq: 130.81, t, a: 0.35, d: 1.8, peak: 0.08, dest });
  }

  /** custodian 'roll call' scan: sweeping radio sweep */
  scan(pan = 0): void {
    const ctx = this.ctx;
    const dest = this.spatial(pan);
    if (!ctx || !dest || !this.noiseBuf) return;
    const t = ctx.currentTime + 0.01;
    const dur = 1.8;

    const src = this.makeNoiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 6;
    bp.frequency.setValueAtTime(300, t);
    bp.frequency.exponentialRampToValueAtTime(2200, t + dur * 0.5);
    bp.frequency.exponentialRampToValueAtTime(350, t + dur);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.linearRampToValueAtTime(0.22, t + 0.15);
    ng.gain.setValueAtTime(0.22, t + dur - 0.3);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(dest);
    src.start(t, rand(0, 1.5));
    src.stop(t + dur + 0.05);
    this.cleanup([src], [bp, ng]);

    // Tuning sine with a wobble (radio heterodyne), kept low and soft
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(820, t + dur * 0.5);
    osc.frequency.exponentialRampToValueAtTime(200, t + dur);
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 7;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 18;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.linearRampToValueAtTime(0.05, t + 0.2);
    og.gain.setValueAtTime(0.05, t + dur - 0.3);
    og.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(og);
    og.connect(dest);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + dur + 0.05);
    lfo.stop(t + dur + 0.05);
    this.cleanup([osc, lfo], [lfoGain, og]);

    // Low carrier underneath
    this.tone({ type: 'sine', freq: 60, t, a: 0.2, d: dur, peak: 0.12, dest });
  }

  /** custodian lunge/swing whoosh */
  swing(pan = 0): void {
    const ctx = this.ctx;
    const dest = this.spatial(pan);
    if (!ctx || !dest || !this.noiseBuf) return;
    const t = ctx.currentTime + 0.005;
    const dur = 0.4;
    const src = this.makeNoiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(250, t);
    bp.frequency.exponentialRampToValueAtTime(1100, t + dur * 0.45);
    bp.frequency.exponentialRampToValueAtTime(220, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.35, t + dur * 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(t, rand(0, 1.5));
    src.stop(t + dur + 0.05);
    this.cleanup([src], [bp, g]);
    // mechanical servo under the whoosh
    this.tone({ type: 'sawtooth', freq: 90, freqEnd: 140, t, a: 0.05, d: 0.3, peak: 0.05, dest, lp: 500 });
  }

  /** 雷声：volume 0–1（由渲染层的闪电触发）。声音比闪光慢半拍，闪电才显得在远处 */
  thunder(volume: number): void {
    const ctx = this.ctx;
    const dest = this.sfxBus;
    if (!ctx || !dest || !this.noiseBuf) return;
    const v = Math.max(0, Math.min(1, volume));
    if (v < 0.02) return;
    const t = ctx.currentTime + rand(0.25, 1.1);
    // 炸裂：高频噪声迅速下坠
    this.noise({ t, a: 0.01, d: 0.35, peak: 0.3 * v, filter: 'bandpass', freq: 900, freqEnd: 180, q: 0.8, dest });
    // 滚雷：两段重叠的低频噪声，衰减拖得很长
    this.noise({ t: t + 0.05, a: 0.25, d: 2.6, peak: 0.42 * v, filter: 'lowpass', freq: 240, freqEnd: 70, q: 0.7, dest });
    this.noise({ t: t + 0.9, a: 0.5, d: 2.8, peak: 0.26 * v, filter: 'lowpass', freq: 160, freqEnd: 55, q: 0.7, dest });
    this.tone({ type: 'sine', freq: 52, freqEnd: 30, t: t + 0.05, a: 0.2, d: 2.8, peak: 0.3 * v, dest });
  }

  /** 电弧 / 短路：短促的滋啦声，volume 0–1 */
  zap(volume: number, pan = 0): void {
    const ctx = this.ctx;
    const dest = this.spatial(pan);
    if (!ctx || !dest || !this.noiseBuf) return;
    const v = Math.max(0, Math.min(1, volume));
    if (v < 0.02) return;
    const t0 = ctx.currentTime + 0.002;
    // 一串极短的高频噪声，间隔与音量都随机：电弧的不稳定感来自这里
    const n = 4 + ((Math.random() * 4) | 0);
    let t = t0;
    for (let i = 0; i < n; i++) {
      this.noise({ t, a: 0.001, d: rand(0.02, 0.06), peak: 0.22 * v * rand(0.5, 1), filter: 'bandpass', freq: rand(2200, 6200), q: 3, dest });
      t += rand(0.012, 0.045);
    }
    // 底下的嗡鸣
    this.tone({ type: 'sawtooth', freq: 110, freqEnd: 70, t: t0, a: 0.002, d: 0.22, peak: 0.12 * v, dest, lp: 1800 });
    this.tone({ type: 'square', freq: 50, t: t0, a: 0.002, d: 0.3, peak: 0.06 * v, dest, lp: 400 });
  }

  speak(key:string,volume=1,onEnd?:(failed:boolean)=>void){
    if(this.muted||!this.ctx||!this.master||!this.ambBus||this.disposed)return;
    return dialogue(this.ctx,this.master,this.ambBus,key,volume,onEnd);
  }

  filmRoom(){
    if (this.muted||this.volume===0||!this.ctx||!this.ambBus||!this.sfxBus||this.disposed)return;
    return new RoomTone(this.ctx,this.ambBus,this.sfxBus);
  }

  // South Bank effects share the volume, mute and pause buses of the station.
  quay(cue:'splash'|'dial'){
    const ctx=this.ctx,dest=this.sfxBus;
    if(!ctx||!dest)return;
    const t=ctx.currentTime+.004;
    if(cue==='splash'){
      this.noise({t,a:.012,d:.42,peak:.21,filter:'bandpass',freq:240,freqEnd:120,q:.6,dest});
      this.noise({t:t+.04,a:.065,d:.65,peak:.145,filter:'bandpass',freq:3600,freqEnd:530,q:.72,dest});
      for(let i=0;i<9;i++){
        const freq=rand(420,1050);
        this.tone({t:t+.12+i*.039,type:'sine',freq,freqEnd:freq*1.94,a:.005,d:.052,peak:.028,dest});
      }
    }else{
      for(let i=0;i<3;i++)this.noise({t:t+i*.084,a:.003,d:.035,peak:.15,filter:'bandpass',freq:1300,q:2,dest});
      this.tone({t:t+.31,type:'sine',freq:425,a:.015,d:.37,peak:.073,dest});
    }
  }

  chapter(cue:Sound){
    const ctx=this.ctx,dest=this.sfxBus;
    if(!ctx||!dest)return;
    const t=ctx.currentTime+.004;
    if(cue==='paper'||cue==='steam'||cue==='tear'){
      const steam=cue==='steam';
      this.noise({t,a:steam?.18:.017,d:steam?1.85:cue==='tear'?.08:.37,peak:steam?.085:.12,
        filter:'bandpass',freq:steam?1200:2300,freqEnd:steam?450:750,q:1,dest});
      if(steam)this.horn(t+.18,dest,.11);
      return;
    }
    if(cue==='wood'||cue==='knock'||cue==='lock'||cue==='bell'){
      const metal=cue==='bell';
      const count=cue==='wood'?1:cue==='lock'?3:2;
      for(let i=0;i<count;i++){
        const start=t+i*(metal?.26:.21);
        this.noise({t:start,a:.002,d:.055,peak:.085,filter:'bandpass',freq:cue==='lock'?1410:780,q:2,dest});
        this.tone({t:start,type:'sine',freq:metal?1384:275,freqEnd:metal?1384:119,a:.002,d:metal?.97:.1,peak:.094,dest});
        if(metal)this.tone({t:start,type:'sine',freq:1988,a:.003,d:.4,peak:.032,dest});
      }
      return;
    }
    const notes={note:[554,830],school:[466,349,233],radio:[392,523,659],power:[294,220,110]}[cue];
    this.noise({t,a:.01,d:cue==='note'?.12:.46,peak:.04,filter:'bandpass',freq:1600,q:2,dest});
    notes.forEach((freq,i)=>{
      this.tone({type:cue==='school'?'triangle':'sine',freq,t:t+.19*i,a:.008,d:.56,peak:.085,dest});
      this.tone({type:'sine',freq:freq*2.02,t:t+.19*i,a:.01,d:.24,peak:.016,dest});
    });
  }

  /** UI click: small paper/typewriter click */
  uiClick(): void {
    const ctx = this.ctx;
    const dest = this.sfxBus;
    if (!ctx || !dest) return;
    const t = ctx.currentTime + 0.002;
    this.noise({ t, a: 0.001, d: 0.015, peak: 0.09, filter: 'bandpass', freq: 2200, q: 2, dest });
    this.tone({ type: 'sine', freq: 220, freqEnd: 140, t, a: 0.001, d: 0.04, peak: 0.08, dest });
  }

  /** end of match sting: win=true soft resolve, false = low unresolved cluster. */
  endSting(win: boolean): void {
    const ctx = this.ctx;
    const dest = this.sfxBus;
    if (!ctx || !dest) return;
    const t = ctx.currentTime + 0.02;
    if (win) {
      // IV -> I (plagal "amen"), warm and soft
      const chordA = [174.61, 220.0, 261.63, 349.23];
      const chordB = [130.81, 196.0, 261.63, 329.63, 392.0];
      chordA.forEach((f) =>
        this.tone({ type: 'triangle', freq: f, t, a: 0.4, d: 1.4, peak: 0.05, dest, lp: 1500, detune: rand(-5, 5) }),
      );
      chordB.forEach((f) =>
        this.tone({ type: 'triangle', freq: f, t: t + 1.3, a: 0.5, d: 3.0, peak: 0.05, dest, lp: 1500, detune: rand(-5, 5) }),
      );
      this.tone({ type: 'sine', freq: 65.41, t: t + 1.3, a: 0.6, d: 3.0, peak: 0.1, dest });
    } else {
      // Low unresolved cluster swelling then fading, with a distant bell-ish minor second
      const cluster = [65.41, 69.3, 77.78, 92.5];
      cluster.forEach((f) =>
        this.tone({ type: 'sawtooth', freq: f, t, a: 1.0, d: 3.5, peak: 0.07, dest, lp: 320, detune: rand(-8, 8) }),
      );
      this.tone({ type: 'sine', freq: 46.25, t, a: 1.2, d: 3.8, peak: 0.12, dest });
      this.tone({ type: 'sine', freq: 293.66, t: t + 1.0, a: 0.02, d: 2.2, peak: 0.03, dest, lp: 1200 });
      this.tone({ type: 'sine', freq: 311.13, t: t + 1.6, a: 0.02, d: 2.4, peak: 0.025, dest, lp: 1200 });
    }
  }

  dispose(): void {
    this.disposed = true;
    if (this.tickTimer !== null) window.clearInterval(this.tickTimer);
    if (this.dripTimer !== null) window.clearTimeout(this.dripTimer);
    if (this.eventTimer !== null) window.clearTimeout(this.eventTimer);
    this.tickTimer = this.dripTimer = this.eventTimer = null;
    for (const s of this.loops) {
      try {
        s.stop();
      } catch {
        /* already stopped */
      }
      try {
        s.disconnect();
      } catch {
        /* ignore */
      }
    }
    for (const n of this.persistent) {
      try {
        n.disconnect();
      } catch {
        /* ignore */
      }
    }
    this.loops = [];
    this.persistent = [];
    this.rooms.clear(); this.pans.length = this.score.length = 0;
    this.droneOscs = [];
    this.droneBase = [];
    const ctx = this.ctx;
    this.ctx = null;
    this.master = this.sfxBus = this.ambBus = null;
    this.rainGain = this.droneGain = this.staticGate = this.staticLevel = null;
    this.droneFilter = this.staticFilter = null;
    this.noiseBuf = null;
    if (ctx) void ctx.close().catch(() => undefined);
  }

  // ---------------------------------------------------------------------------
  // Ambience construction
  // ---------------------------------------------------------------------------

  private buildRain(): void {
    const ctx = this.ctx;
    const bus = this.ambBus;
    if (!ctx || !bus || !this.noiseBuf) return;
    const src = this.makeNoiseSource();
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 280;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1200;
    lp.Q.value = 0.5;
    const g = ctx.createGain();
    g.gain.value = 0.16;
    src.connect(hp);
    hp.connect(lp);
    lp.connect(g);
    g.connect(bus);
    src.start(0, rand(0, 1.9));
    this.rainGain = g;
    this.loops.push(src);
    this.persistent.push(hp, lp, g);

    // A second, darker rain layer for body (heavier drops on surfaces)
    const src2 = this.makeNoiseSource();
    const lp2 = ctx.createBiquadFilter();
    lp2.type = 'lowpass';
    lp2.frequency.value = 450;
    const g2 = ctx.createGain();
    g2.gain.value = 0.1;
    src2.connect(lp2);
    lp2.connect(g2);
    g2.connect(bus);
    src2.start(0, rand(0, 1.9));
    this.loops.push(src2);
    this.persistent.push(lp2, g2);
  }

  private buildDrone(): void {
    const ctx = this.ctx;
    const bus = this.ambBus;
    if (!ctx || !bus) return;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 110;
    lp.Q.value = 1.5;
    const g = ctx.createGain();
    g.gain.value = 0.16;
    lp.connect(g);
    g.connect(bus);
    this.droneFilter = lp;
    this.droneGain = g;
    this.persistent.push(lp, g);

    const freqs = [46, 54.7];
    for (const f of freqs) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      o.detune.value = rand(-7, 7);
      o.connect(lp);
      o.start();
      this.droneOscs.push(o);
      this.droneBase.push(f);
      this.loops.push(o);
    }
    // faint triangle an octave up gives the bed a bit of grain through the lowpass
    const tri = ctx.createOscillator();
    tri.type = 'triangle';
    tri.frequency.value = 92;
    const tg = ctx.createGain();
    tg.gain.value = 0.25;
    tri.connect(tg);
    tg.connect(lp);
    tri.start();
    this.droneOscs.push(tri);
    this.droneBase.push(92);
    this.loops.push(tri);
    this.persistent.push(tg);

    // Wind: slow band-passed noise
    if (this.noiseBuf) {
      const n = this.makeNoiseSource();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 260;
      bp.Q.value = 0.8;
      const wg = ctx.createGain();
      wg.gain.value = 0.05;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07;
      const lfoAmt = ctx.createGain();
      lfoAmt.gain.value = 120;
      lfo.connect(lfoAmt);
      lfoAmt.connect(bp.frequency);
      n.connect(bp);
      bp.connect(wg);
      wg.connect(bus);
      n.start(0, rand(0, 1.9));
      lfo.start();
      this.loops.push(n, lfo);
      this.persistent.push(bp, wg, lfoAmt);
    }
  }

  private buildThreat(): void {
    const ctx = this.ctx;
    const dest = this.sfxBus;
    if (!ctx || !dest || !this.noiseBuf) return;
    const src = this.makeNoiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 1.3;
    const gate = ctx.createGain();
    gate.gain.value = 0;
    const level = ctx.createGain();
    level.gain.value = 0;
    src.connect(bp);
    bp.connect(gate);
    gate.connect(level);
    level.connect(dest);
    src.start(0, rand(0, 1.9));
    this.staticFilter = bp;
    this.staticGate = gate;
    this.staticLevel = level;
    this.loops.push(src);
    this.persistent.push(bp, gate, level);
    this.nextBeat = ctx.currentTime;
  }

  /** 50 ms housekeeping: static gating, heartbeat scheduling, rain modulation. */
  private tick(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    this.tickCount++;
    const th = this.threat;

    // Static crackle gating
    if (this.staticGate) {
      if (th > 0.01) {
        const open = Math.random() < 0.25 + th * 0.45;
        const target = open ? rand(0.35, 1) : rand(0, 0.08);
        this.staticGate.gain.setTargetAtTime(target, now, open ? 0.006 : 0.02);
      } else {
        this.staticGate.gain.setTargetAtTime(0, now, 0.05);
      }
    }

    // Heartbeat thump
    if (th > 0.35 && this.sfxBus) {
      const k = (th - 0.35) / 0.65;
      const bpm = 55 + k * 65;
      const period = 60 / bpm;
      if (this.nextBeat < now) this.nextBeat = now + 0.02;
      // schedule within a small look-ahead window
      while (this.nextBeat < now + 0.12) {
        this.heartbeat(this.nextBeat, 0.25 + k * 0.35);
        this.nextBeat += period;
      }
    } else {
      this.nextBeat = now;
    }

    // Rain gentle random amplitude modulation, ~ every 0.8 s
    if (this.rainGain && this.tickCount % 16 === 0) {
      this.rainGain.gain.setTargetAtTime(rand(0.12, 0.2), now, 0.9);
    }
  }

  private heartbeat(t: number, level: number): void {
    const dest = this.sfxBus;
    if (!dest) return;
    // lub
    this.tone({ type: 'sine', freq: 62, freqEnd: 40, t, a: 0.008, d: 0.16, peak: 0.5 * level, dest });
    this.noise({ t, a: 0.005, d: 0.06, peak: 0.05 * level, filter: 'lowpass', freq: 180, q: 1, dest });
    // dub
    this.tone({ type: 'sine', freq: 54, freqEnd: 36, t: t + 0.17, a: 0.008, d: 0.14, peak: 0.35 * level, dest });
  }

  private scheduleDrip(): void {
    if (this.disposed) return;
    this.dripTimer = window.setTimeout(() => {
      this.drip();
      this.scheduleDrip();
    }, rand(120, 900));
  }

  private drip(): void {
    const ctx = this.ctx;
    const bus = this.ambBus;
    if (!ctx || !bus || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.01;
    const roof = Math.random() < 0.6;
    if (roof) {
      // patter on tin/wood roof: low-mid filtered tick
      this.noise({ t, a: 0.001, d: rand(0.02, 0.05), peak: rand(0.02, 0.06), filter: 'bandpass', freq: rand(500, 1400), q: rand(2, 5), dest: bus });
    } else {
      // single water drip: tiny pitched blip, soft
      const f = rand(700, 1300);
      this.tone({ type: 'sine', freq: f, freqEnd: f * 1.4, t, a: 0.002, d: 0.06, peak: rand(0.01, 0.025), dest: bus });
    }
  }

  private scheduleDistantEvent(): void {
    if (this.disposed) return;
    this.eventTimer = window.setTimeout(() => {
      this.distantEvent();
      this.scheduleDistantEvent();
    }, rand(40000, 90000));
  }

  private distantEvent(): void {
    const ctx = this.ctx;
    const bus = this.ambBus;
    if (!ctx || !bus || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.05;
    if (Math.random() < 0.55) {
      this.horn(t, bus, 0.035);
    } else {
      // Far-off broadcast tone: a few slow pulses of a filtered sine + hiss
      const f = Math.random() < 0.5 ? 392 : 349.23;
      for (let i = 0; i < 3; i++) {
        this.tone({ type: 'sine', freq: f, t: t + i * 0.9, a: 0.08, d: 0.6, peak: 0.02, dest: bus, lp: 600 });
        this.tone({ type: 'triangle', freq: f / 2, t: t + i * 0.9, a: 0.08, d: 0.6, peak: 0.015, dest: bus, lp: 500 });
      }
      this.noise({ t, a: 0.5, d: 2.8, peak: 0.02, filter: 'bandpass', freq: 800, q: 1.5, dest: bus });
    }
  }

  /** Two-tone, heavily filtered train horn / whistle. */
  private horn(t: number, dest: AudioNode, level: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const pairs: Array<[number, number]> = [
      [233.08, 1.4],
      [277.18, 1.8],
    ];
    let off = 0;
    for (const [f, dur] of pairs) {
      const st = t + off;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 650;
      lp.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(level, st + 0.25);
      g.gain.setValueAtTime(level, st + dur - 0.4);
      g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
      lp.connect(g);
      g.connect(dest);
      const vib = ctx.createOscillator();
      vib.frequency.value = 4.5;
      const vibAmt = ctx.createGain();
      vibAmt.gain.value = 1.2;
      vib.connect(vibAmt);
      const oscs: OscillatorNode[] = [];
      for (const mult of [1, 1.5]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(f * mult * 0.97, st);
        o.frequency.linearRampToValueAtTime(f * mult, st + 0.2);
        o.detune.value = rand(-6, 6);
        vibAmt.connect(o.frequency);
        o.connect(lp);
        o.start(st);
        o.stop(st + dur + 0.05);
        oscs.push(o);
      }
      vib.start(st);
      vib.stop(st + dur + 0.05);
      oscs.push(vib);
      this.cleanup(oscs, [lp, g, vibAmt]);
      off += dur - 0.15;
    }
  }

  // ---------------------------------------------------------------------------
  // Voice helpers
  // ---------------------------------------------------------------------------

  private makeNoiseSource(): AudioBufferSourceNode {
    const ctx = this.ctx as AudioContext;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    return src;
  }

  /** Disconnect sources + helper nodes once all sources have ended. */
  private cleanup(sources: AudioScheduledSourceNode[], nodes: AudioNode[]): void {
    let remaining = sources.length;
    for (const s of sources) {
      s.onended = () => {
        try {
          s.disconnect();
        } catch {
          /* ignore */
        }
        remaining--;
        if (remaining <= 0) {
          for (const n of nodes) {
            try {
              n.disconnect();
            } catch {
              /* ignore */
            }
          }
        }
      };
    }
  }

  private tone(o: ToneOpts): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const peak = Math.max(o.peak, 0.0002);
    const end = o.t + o.a + o.d;
    const osc = ctx.createOscillator();
    osc.type = o.type;
    osc.frequency.setValueAtTime(o.freq, o.t);
    if (o.freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(o.freqEnd, 1), end);
    }
    if (o.detune) osc.detune.value = o.detune;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, o.t);
    g.gain.linearRampToValueAtTime(peak, o.t + o.a);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    const nodes: AudioNode[] = [g];
    if (o.lp !== undefined) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lp;
      osc.connect(f);
      f.connect(g);
      nodes.push(f);
    } else {
      osc.connect(g);
    }
    g.connect(o.dest);
    osc.start(o.t);
    osc.stop(end + 0.02);
    this.cleanup([osc], nodes);
  }

  private noise(o: NoiseOpts): void {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuf) return;
    const peak = Math.max(o.peak, 0.0002);
    const end = o.t + o.a + o.d;
    const src = this.makeNoiseSource();
    const f = ctx.createBiquadFilter();
    f.type = o.filter;
    f.frequency.setValueAtTime(o.freq, o.t);
    if (o.freqEnd !== undefined) {
      f.frequency.exponentialRampToValueAtTime(Math.max(o.freqEnd, 20), end);
    }
    f.Q.value = o.q ?? 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, o.t);
    g.gain.linearRampToValueAtTime(peak, o.t + o.a);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    src.connect(f);
    f.connect(g);
    g.connect(o.dest);
    src.start(o.t, rand(0, 1.8));
    src.stop(end + 0.02);
    this.cleanup([src], [f, g]);
  }
}
