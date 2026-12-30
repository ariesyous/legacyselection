/** Every sound is made here out of noise and simple waves. Nothing is recorded, and nothing is downloaded. */
import { footing, PLACES, wading } from '../sim/map';
import { roofAt } from '../sim/bodies';
import { ROLES } from '../sim/tuning';
import { type Arm, clamp, type Ev, type Fighter, type World } from '../sim/types';

interface Ears { x: number; y: number; z: number; yaw: number; me: number; team: 0 | 1 | -1; above: boolean }
/** How each gun barks: pitch of the crack, of the thump, how long, how loud, and how far it carries. */
const GUNS: Partial<Record<Arm | 'turret', [number, number, number, number, number]>> = { carbine: [2600, 150, 0.16, 0.5, 210], shotgun: [1500, 90, 0.3, 0.75, 190], lmg: [2000, 120, 0.17, 0.55, 230], sniper: [2300, 70, 0.55, 0.9, 420], smg: [3000, 190, 0.11, 0.38, 140], pdw: [3300, 210, 0.1, 0.36, 130], pistol: [2700, 170, 0.15, 0.45, 150], turret: [2100, 130, 0.12, 0.35, 160], spikes: [5200, 900, 0.07, 0.2, 70] };

export class Audio {
  volume = 0.8; music = 0.6;
  private c: AudioContext | null = null; private out!: GainNode; private wet!: GainNode; private tune!: GainNode; private hiss!: AudioBuffer; private beds: Record<string, { g: GainNode; p: StereoPannerNode }> = {}; private ears: Ears = { x: 0, y: 0, z: 0, yaw: 0, me: 0, team: -1, above: false }; private busy = 0; private beat = 0; private bar = 0; private heat = 0; private heart = 0;

  /** Browsers only allow sound after somebody has touched something. */
  constructor() { const wake = () => { try { this.start(); void this.c?.resume(); } catch { /* no sound on this machine */ } }; for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, wake); document.addEventListener('visibilitychange', () => { if (document.hidden) void this.c?.suspend(); else void this.c?.resume(); }); }
  set(volume: number, music: number) { this.volume = volume; this.music = music; if (this.c) { this.out.gain.setTargetAtTime(volume, this.c.currentTime, 0.05); this.tune.gain.setTargetAtTime(music * 0.5, this.c.currentTime, 0.1); } }

  private start() {
    if (this.c) return; const c = (this.c = new AudioContext()), squash = c.createDynamicsCompressor(); squash.threshold.value = -20; squash.ratio.value = 5; this.out = c.createGain(); this.out.gain.value = this.volume; this.out.connect(squash).connect(c.destination); this.tune = c.createGain(); this.tune.gain.value = this.music * 0.5; this.tune.connect(this.out);
    this.hiss = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // The far side of the valley answers back.
    const echo = c.createDelay(1), back = c.createGain(), dull = c.createBiquadFilter(); echo.delayTime.value = 0.31; back.gain.value = 0.34; dull.type = 'lowpass'; dull.frequency.value = 900; this.wet = c.createGain(); this.wet.gain.value = 0.32; this.wet.connect(echo).connect(dull).connect(back).connect(echo); dull.connect(this.out);
    const bed = (name: string, type: BiquadFilterType, f: number, q: number) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.hiss; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(p).connect(this.out); s.start(0, Math.random() * 2); this.beds[name] = { g, p }; return b; };
    const wind = bed('wind', 'lowpass', 320, 0.6), lfo = c.createOscillator(), depth = c.createGain(); lfo.frequency.value = 0.09; depth.gain.value = 170; lfo.connect(depth).connect(wind.frequency); lfo.start(); bed('rain', 'highpass', 1500, 0.4); bed('roof', 'bandpass', 520, 0.7); bed('creek', 'bandpass', 760, 0.8);
    // The Seam's own hum, and the sixty cycles of a place with its lights on.
    const drone = (name: string, freqs: number[], type: OscillatorType, cut: number) => { const g = c.createGain(), p = c.createStereoPanner(), b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = cut; g.gain.value = 0; for (const f of freqs) { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.connect(b); o.start(); } b.connect(g).connect(p).connect(this.out); this.beds[name] = { g, p }; }; drone('seam', [41, 41.7, 62.3], 'sawtooth', 170); drone('mains', [120, 240.3], 'triangle', 500);
  }
  /** How loud something is from here, and on which side. */
  private place(x: number, y: number, z: number, far: number) { const e = this.ears, dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz, (y - e.y) * 0.7); return { k: clamp(1 - d / far, 0, 1) ** 2, p: d < 0.6 ? 0 : clamp((dx * Math.cos(e.yaw) - dz * Math.sin(e.yaw)) / Math.max(d, 3), -1, 1) * 0.8, d }; }
  private to(k: number, p: number, wet = false) { const c = this.c!, g = c.createGain(), s = c.createStereoPanner(); g.gain.value = k; s.pan.value = p; g.connect(s).connect(this.out); if (wet) s.connect(this.wet); return g; }
  /** A wave that slides from one pitch to another and dies away. */
  private tone(to: AudioNode, type: OscillatorType, f0: number, f1: number, secs: number, k: number, at = 0, soft = 0.004) { const c = this.c!, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + secs); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k, t + soft); g.gain.exponentialRampToValueAtTime(0.0008, t + secs); o.connect(g).connect(to); o.start(t); o.stop(t + secs + 0.02); }
  private puff(to: AudioNode, type: BiquadFilterType, f0: number, f1: number, secs: number, k: number, at = 0, q = 0.8) { const c = this.c!, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.hiss; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + secs); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0008, t + secs); s.connect(b).connect(g).connect(to); s.start(t, Math.random() * 1.5, secs + 0.05); }
  private get on() { return !!this.c && this.c.state === 'running' && this.volume > 0; }
  /** For buttons and the like. */
  ui(n: 'move' | 'ok' | 'no' | 'order') { if (!this.on) return; const g = this.to(0.16, 0); if (n === 'move') this.tone(g, 'square', 520, 500, 0.03, 0.25); else if (n === 'ok') { this.tone(g, 'triangle', 440, 440, 0.07, 0.8); this.tone(g, 'triangle', 660, 660, 0.12, 0.8, 0.06); } else if (n === 'order') { this.tone(g, 'triangle', 330, 330, 0.06, 0.8); this.tone(g, 'triangle', 392, 392, 0.09, 0.7, 0.05); } else { this.tone(g, 'square', 150, 120, 0.12, 0.6); this.tone(g, 'square', 150, 110, 0.14, 0.6, 0.13); } }
  private bell(notes: number[], gap = 0.12, k = 0.22, type: OscillatorType = 'triangle') { const g = this.to(k, 0, true); notes.forEach((f, i) => { this.tone(g, type, f, f * 0.998, 0.8, 0.8, i * gap, 0.004); this.tone(g, 'sine', f * 2, f * 2, 0.4, 0.25, i * gap); }); }

  /** Something happened. */
  hear(e: Ev, w: World) {
    if (!this.on) return; const me = this.ears.me, mine = e.who === me && me > 0, my = this.ears.team, v = Math.random(), r = 0.93 + v * 0.14;
    // What happens to your whole side is heard wherever you are.
    if (e.kind === 'studied' && e.n === my) { this.bell([392, 523, 659]); return; } if (e.kind === 'win') { this.bell(e.n === my || my < 0 ? [262, 330, 392, 523, 659] : [330, 262, 220, 165], 0.2, 0.3); return; }
    if (e.kind === 'alarm' && e.n === my) { const g = this.to(0.2, 0); for (const t of [0, 0.22, 0.44]) this.tone(g, my ? 'sawtooth' : 'square', my ? 220 : 740, my ? 150 : 740, 0.13, 0.5, t); return; } if (e.kind === 'alarm') return;
    if (e.kind === 'headshot' || e.kind === 'hit') { if (mine) { const g = this.to(e.kind === 'headshot' ? 0.3 : 0.17, 0); this.tone(g, 'square', e.kind === 'headshot' ? 1500 : 980, e.kind === 'headshot' ? 1500 : 900, 0.045, 0.6); } else if (e.tx === me) { const g = this.to(0.5, 0); this.puff(g, 'lowpass', 900, 150, 0.16, 0.9); this.tone(g, 'sine', 130 * r, 60, 0.16, 0.9); } return; }
    if (e.kind === 'kill' && mine) { const g = this.to(0.26, 0); this.tone(g, 'triangle', 520, 520, 0.08, 0.8, 0.03); this.tone(g, 'triangle', 780, 780, 0.16, 0.8, 0.1); }
    const FAR: Partial<Record<Ev['kind'], number>> = { boom: 330, razed: 260, step: 26, land: 24, leap: 45, kill: 60, reload: 14, ready: 14, empty: 14, switch: 8, swing: 22, chomp: 34, parry: 45, block: 45, work: 24, heal: 18, impact: 30, splat: 26, flap: 32, built: 60, dark: 170, lit: 150, turret: 45, beep: 28, spawn: 35, hatch: 40, grow: 35, hiss: 40, throw: 14, drop: 70, burrow: 40, revive: 40, jump: 14 };
    const gun = e.kind === 'shot' ? GUNS[e.s as Arm] : null, far = gun ? gun[4] : FAR[e.kind]; if (!far) return; const { k, p, d } = this.place(e.x, e.y, e.z, far * (this.ears.above ? 1.3 : 1)); if (k < 0.003 || (this.busy > 26 && !mine && k < 0.25)) return; this.busy++; setTimeout(() => { this.busy--; }, 180); const loud = mine ? 1 : k;
    switch (e.kind) {
      case 'shot': { if (!gun) break; const g = this.to(loud * gun[3] * (mine ? 0.8 : 1), mine ? 0 : p, d > 16 || mine), dull = clamp(1 - d / 90, 0.12, 1); if (e.s === 'spikes') { this.puff(g, 'bandpass', gun[0] * r, 1800, gun[2], 0.8, 0, 2); this.tone(g, 'sawtooth', gun[1] * r, 300, 0.05, 0.4); break; } this.puff(g, 'lowpass', gun[0] * 2.4 * dull * r, 260, gun[2], 1); if (d < 60) this.puff(g, 'highpass', 3200, 1700, 0.035, 0.7); this.tone(g, 'sine', gun[1] * r, gun[1] * 0.35, gun[2] * 0.8, 1); if (e.s === 'shotgun' && d < 25) { this.puff(g, 'bandpass', 1500, 1100, 0.05, 0.4, 0.3, 4); this.puff(g, 'bandpass', 2000, 1500, 0.05, 0.4, 0.42, 4); } if (e.s === 'sniper' && d < 25) this.puff(g, 'bandpass', 2300, 1500, 0.07, 0.3, 0.55, 5); break; }
      case 'boom': { const big = e.n, g = this.to(Math.min(1.2, k * 1.5 + (d < 12 ? 0.3 : 0)), p, true); if (e.s === 'spit' || e.s === 'spore') { this.puff(g, 'lowpass', 1500, 200, 0.28, 0.5); this.tone(g, 'sine', 240 * r, 70, 0.2, 0.4); break; } this.puff(g, 'lowpass', 2600 * clamp(1 - d / 160, 0.15, 1), 60, 0.9 * big, 1.1); this.tone(g, 'sine', 95 * r, 26, 0.7 * big, 1.3); this.puff(g, 'highpass', 2500, 900, 0.09, 0.5); break; }
      case 'razed': { const g = this.to(k * 1.1, p, true); this.puff(g, 'lowpass', 1700, 60, 1.4, 1); this.tone(g, 'sine', 80, 24, 1.1, 1.2); for (let i = 0; i < 5; i++) this.puff(g, 'bandpass', 500 + Math.random() * 1500, 300, 0.12, 0.5, 0.15 + i * 0.13, 3); if (e.n) this.tone(g, 'sawtooth', 330, 60, 1.2, 0.4, 0.05); break; }
      case 'step': { const f = w.fighters.find((q) => q.id === e.who); if (!f) break; const heavy = f.role === 'brute' ? 2.6 : f.team ? 0.5 : f.role === 'gunner' ? 1.2 : 0.8, g = this.to((mine ? 0.09 : k * 0.3) * heavy * (f.crouch ? 0.25 : 1), mine ? 0 : p); if (wading(e.x, e.z) && f.y < -1) { this.puff(g, 'bandpass', 900 * r, 400, 0.16, 0.9); break; } if (f.role === 'brute') { this.tone(g, 'sine', 70 * r, 30, 0.2, 1); this.puff(g, 'lowpass', 300, 90, 0.16, 0.8); } else if (f.team) for (const t of [0, 0.045, 0.1]) this.puff(g, 'bandpass', 2400 * r, 1500, 0.025, 0.6, t, 3); else { this.puff(g, 'lowpass', 520 * r, 180, 0.09, 1); this.puff(g, 'bandpass', 2200 * r, 1200, 0.03, 0.18, 0.02); } break; }
      case 'land': { const g = this.to(loud * 0.3 * (0.4 + e.n * 0.2), p); this.puff(g, 'lowpass', 420, 120, 0.12, 1); this.tone(g, 'sine', 100, 45, 0.1, 0.7); break; }
      case 'leap': { const g = this.to(loud * (e.n === 3 ? 0.8 : 0.42), p, e.n === 3); if (e.n === 3) { this.tone(g, 'sawtooth', 95 * r, 48, 0.9, 1, 0, 0.05); this.puff(g, 'bandpass', 420, 190, 0.8, 0.9, 0, 2); } else if (e.n === 2) this.puff(g, 'bandpass', 3000, 600, 0.22, 0.9, 0, 1.6); else { this.tone(g, 'sawtooth', 680 * r, 1100, 0.13, 0.4); this.puff(g, 'bandpass', 1800, 700, 0.2, 0.7); } break; }
      case 'kill': { const f = w.fighters.find((q) => q.id === e.tx), g = this.to(k * 0.6, p); if (!f?.team) { this.tone(g, 'sawtooth', 165 * r, 80, 0.4, 0.35, 0, 0.03); this.puff(g, 'bandpass', 700, 380, 0.35, 0.5, 0, 2); this.puff(g, 'lowpass', 400, 90, 0.2, 0.8, 0.45); } else if (f.role === 'brute') { this.tone(g, 'sawtooth', 120, 30, 1.5, 1, 0, 0.04); this.puff(g, 'bandpass', 380, 90, 1.4, 1, 0, 1.4); } else { this.tone(g, 'sawtooth', 900 * r, 190, 0.45, 0.4); this.tone(g, 'square', 1240 * r, 260, 0.4, 0.14, 0.03); this.puff(g, 'bandpass', 1300, 300, 0.4, 0.6, 0, 2); } break; }
      case 'swing': { const g = this.to(loud * 0.2, p); this.puff(g, 'bandpass', e.n ? 1500 * r : 900, e.n ? 520 : 380, 0.14, 1, 0, 1.4); break; }
      case 'chomp': { const g = this.to(loud * 0.5, p); if (e.n) { this.puff(g, 'bandpass', 1900 * r, 700, 0.1, 0.8, 0, 3); this.tone(g, 'square', 240 * r, 110, 0.09, 0.3); } else { this.puff(g, 'lowpass', 1300 * r, 260, 0.13, 1); this.puff(g, 'bandpass', 2600, 1400, 0.05, 0.5, 0.02, 2); } break; }
      case 'parry': case 'block': { const g = this.to(loud * (e.kind === 'parry' ? 0.6 : 0.28), p); this.tone(g, 'square', 1900 * r, 1700, 0.16, 0.3); this.tone(g, 'triangle', 2850 * r, 2750, 0.24, 0.5); this.puff(g, 'highpass', 4000, 2500, 0.05, 0.6); break; }
      case 'reload': { const g = this.to(mine ? 0.3 : k * 0.4, p); [0.16, 0.62, 0.85].forEach((t, i) => { this.puff(g, 'bandpass', [1500, 1100, 2100][i], 700, 0.05, 0.8, t * (e.s === 'lmg' || e.s === 'launcher' ? 4 : e.s === 'shotgun' ? 2.7 : 1.9), 4); }); break; }
      case 'empty': case 'switch': { const g = this.to(loud * 0.2, p); this.puff(g, 'bandpass', 2600, 1900, 0.03, 0.9, 0, 5); if (e.kind === 'switch') this.puff(g, 'bandpass', 1200, 800, 0.05, 0.7, 0.1, 3); break; }
      case 'work': { const g = this.to(loud * 0.17, p); if (e.n) { this.tone(g, 'sine', 210 * r, 330, 0.16, 0.6, 0, 0.04); this.puff(g, 'bandpass', 600, 1000, 0.15, 0.4, 0, 3); } else { this.puff(g, 'highpass', 3600 * r, 2600, 0.13, 0.9); this.tone(g, 'sawtooth', 120, 118, 0.14, 0.25); } break; }
      case 'heal': { const g = this.to(loud * 0.12, p); this.tone(g, 'sine', 660 * r, 880, 0.16, 0.7, 0, 0.03); break; }
      case 'impact': { const g = this.to(k * 0.22, p); if (e.n === 1) { this.tone(g, 'triangle', 2100 * r, 1300, 0.09, 0.5); this.puff(g, 'highpass', 3500, 2000, 0.04, 0.7); } else this.puff(g, 'bandpass', 1300 * r, 420, 0.07, 1); break; }
      case 'splat': { const g = this.to(k * 0.24, p); this.puff(g, 'lowpass', 1100 * r, 240, 0.09, 1); break; }
      case 'flap': { const g = this.to(loud * 0.2, p); this.puff(g, 'lowpass', 500, 160, 0.17, 1); break; }
      case 'built': { if (e.n !== my && my >= 0) { const g = this.to(k * 0.3, p); this.tone(g, 'sine', 180, 90, 0.4, 0.7); break; } const g = this.to(Math.max(0.05, k * 0.4), p); this.tone(g, 'triangle', 330, 330, 0.12, 0.8); this.tone(g, 'triangle', 495, 495, 0.24, 0.8, 0.1); break; }
      case 'dark': { const g = this.to(k * 0.7, p, true); this.tone(g, 'sawtooth', 120, 28, 1.4, 0.7); this.puff(g, 'highpass', 3000, 900, 0.3, 0.8); break; }
      case 'lit': { const g = this.to(k * 0.6, p, true); this.tone(g, 'sawtooth', 40, 120, 0.8, 0.5, 0, 0.1); this.puff(g, 'bandpass', 1800, 900, 0.08, 0.9, 0, 3); break; }
      case 'turret': case 'beep': { const g = this.to(k * 0.35, p); this.tone(g, 'square', e.kind === 'beep' ? 1700 : 880, e.kind === 'beep' ? 1700 : 1100, 0.06, 0.4); break; }
      case 'spawn': { const g = this.to(loud * 0.25, p); if (e.n) this.puff(g, 'lowpass', 900, 200, 0.35, 0.9); else this.puff(g, 'bandpass', 800, 400, 0.12, 0.8, 0, 2); break; }
      case 'hatch': case 'grow': { const g = this.to(loud * 0.45, p); this.puff(g, 'lowpass', 1400, 220, 0.5, 0.9); this.tone(g, 'sine', e.kind === 'grow' ? 260 : 120, e.kind === 'grow' ? 90 : 300, 0.5, 0.6, 0, 0.05); break; }
      case 'hiss': { const g = this.to(loud * 0.25, p); this.puff(g, 'highpass', 2600, 1400, e.s === 'smoke' ? 1.2 : 0.25, 0.8); break; }
      case 'throw': case 'jump': { const g = this.to(loud * 0.12, p); this.puff(g, 'bandpass', 800, 400, 0.1, 0.9); break; }
      case 'drop': { const g = this.to(k * 0.4, p); this.puff(g, 'lowpass', 600, 150, 0.2, 1); this.tone(g, 'triangle', 600, 600, 0.09, 0.4, 0.08); break; }
      case 'burrow': { const g = this.to(loud * 0.5, p); this.puff(g, 'lowpass', 500, 70, 0.7, 1); break; }
      case 'revive': { const g = this.to(k * 0.35, p); [330, 440, 660].forEach((f, i) => this.tone(g, 'triangle', f, f, 0.2, 0.7, i * 0.09)); break; }
      default: break;
    }
  }

  /** The valley itself, and a slow tune that wakes up when there is trouble. */
  around(w: World, ears: Ears, dt: number, me: Fighter | null, title: boolean) {
    this.ears = ears; if (!this.c) return; const t = this.c.currentTime, set = (n: string, k: number, p = 0) => { const b = this.beds[n]; b.g.gain.setTargetAtTime(k, t, 0.3); b.p.pan.setTargetAtTime(p, t, 0.2); }, indoors = !ears.above && roofAt(ears.x, ears.z, ears.y) < 60, sky = w.sky;
    set('wind', (0.05 + sky.rain * 0.09 + (ears.above ? 0.05 : 0)) * (indoors ? 0.4 : 1)); set('rain', sky.rain * (indoors ? 0.015 : 0.07)); set('roof', indoors ? sky.rain * 0.16 : 0); let wet = 40, wx = 0; for (let i = -8; i <= 8; i++) if (wading(ears.x + i * 3, ears.z) && Math.abs(i * 3) < wet) { wet = Math.abs(i * 3); wx = i; } set('creek', clamp(1 - wet / 24, 0, 1) ** 2 * 0.07, clamp(wx / 4, -1, 1) * Math.cos(ears.yaw) * 0.6);
    let hum = 0, hp = 0; for (const s of w.built) if (s.team === 1 && s.done >= 1) { const q = this.place(s.x, footing(s.x, s.z), s.z, s.kind === 'base' ? 55 : 20); if (q.k > hum) { hum = q.k; hp = q.p; } } set('seam', hum * 0.16, hp); let mains = 0; PLACES.forEach((p, i) => { if (w.ground[i].power > 0) mains = Math.max(mains, this.place(p.breaker[0], ears.y, p.breaker[1], 12).k); }); set('mains', mains * 0.022);
    if (!this.on) return; if (me && !me.dead && me.hp < ROLES[me.role].hp * 0.32) { this.heart -= dt; if (this.heart <= 0) { this.heart = 0.85; const g = this.to(0.4, 0); this.tone(g, 'sine', 62, 38, 0.13, 1); this.tone(g, 'sine', 55, 34, 0.15, 0.8, 0.19); } }
    const near = w.fighters.some((f) => !f.dead && f.fired < 1.5 && Math.hypot(f.x - ears.x, f.z - ears.z) < 45), hot = title ? 0 : near || (me && me.hurt < 4) ? 1 : 0; this.heat += (hot - this.heat) * Math.min(1, dt * (hot ? 0.9 : 0.12)); if (this.music > 0) this.play(title, ears.team === 1);
  }
  /** Bars are written a little ahead of time. Two chords of drone and a bass line that only comes in when it is needed. */
  private play(title: boolean, seam: boolean) {
    const now = this.c!.currentTime; if (this.beat < now - 1) this.beat = now + 0.1; if (this.beat > now + 0.25) return; const roots = seam ? [36.7, 36.7, 38.9, 34.6] : [55, 55, 43.65, 49], bpm = title ? 66 : 84, q = 60 / bpm, at = this.beat - now, root = roots[(this.bar >> 1) % 4], g = this.tune;
    if (this.bar % 2 === 0 && (title || this.heat < 0.6 || this.bar % 4 === 0)) for (const [m, k] of [[2, 0.1], [3, 0.07], [seam ? 4.24 : 4.8, 0.045]] as const) this.tone(g, 'triangle', root * m, root * m * 0.997, q * 8.5, k * (title ? 1.5 : 0.8), at, q * 2);
    if (title && this.bar % 2 === 1) [6, 7.2, 8, 9][this.bar % 4 === 1 ? 0 : 2] && [8, 7.2, 6].forEach((m, i) => this.tone(g, 'triangle', root * m, root * m * 0.998, q * 2, 0.07, at + i * q, 0.01));
    const h = this.heat; if (h > 0.15) for (let i = 0; i < 8; i++) { const s = at + (i * q) / 2; if (i % 2 === 0 || i === 7 || i === 3) this.tone(g, 'sawtooth', root * (i === 7 ? 1.19 : i === 3 ? 1.5 : 1), root, q * 0.42, 0.11 * h, s, 0.006); if (i % 4 === 0) this.tone(g, 'sine', 120, 40, 0.18, 0.5 * h, s); if (i % 4 === 2) this.puff(g, 'bandpass', 1700, 900, 0.12, 0.22 * h, s, 0.9); this.puff(g, 'highpass', 6500, 6000, 0.03, 0.06 * h, s); }
    this.beat += q * 4; this.bar++;
  }
}
