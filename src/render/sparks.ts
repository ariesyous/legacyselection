import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { footing } from '../sim/map';
import type { Ev, World } from '../sim/types';
import type { Mark, V } from './geo';

const MOST = 520;
/** Smoke hangs, bits fall, and glow shines whatever the hour. */
const SMOKE = 0, BIT = 1, GLOW = 2;
interface Bit { kind: number; c: V; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; size: number; grow: number; fall: number; drag: number; seed: number; floor: number }
const FIRE: V = [3.4, 1.9, 0.6], PALE: V = [3.2, 2.9, 2.2], BLOOD: V = [0.28, 0.018, 0.014], ICHOR: V = [0.1, 0.05, 0.16], DUST: V = [0.3, 0.26, 0.21], VIOLET: V = [1.3, 0.35, 2.4], GRIT: V = [0.2, 0.19, 0.18], SPLINTER: V = [0.24, 0.16, 0.09], GREEN: V = [0.5, 1.7, 0.9], BLUE: V = [0.8, 1.5, 2.6];
const r = (k = 1) => (Math.random() - 0.5) * 2 * k;

/** Blood, smoke, flashes and dust: things that happen once and are gone. Only for looking at, so chance is welcome here. */
export class Sparks {
  readonly mesh: Mesh; private bits: Bit[] = []; private pos = new Float32Array(MOST * 12); private nor = new Float32Array(MOST * 12); private col = new Float32Array(MOST * 16); private tex = new Float32Array(MOST * 12); private flash: (Mark & { t: number; life: number })[] = [];
  /** Where your own muzzle is, which only the hands know. */ muzzle: V | null = null;
  constructor(scene: Scene) {
    const idx: number[] = []; for (let i = 0; i < MOST; i++) { idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], k) => { this.nor[(i * 4 + k) * 3] = a; this.nor[(i * 4 + k) * 3 + 1] = b; }); }
    const m = (this.mesh = new Mesh('sparks', scene)), d = new VertexData(), e = scene.getEngine(); d.positions = this.pos; d.normals = this.nor; d.indices = idx; d.applyToMesh(m, true);
    m.setVerticesBuffer(new VertexBuffer(e, this.col, 'color', true, false, 4)); m.setVerticesBuffer(new VertexBuffer(e, this.tex, 'tex', true, false, 3)); m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.doNotSyncBoundingInfo = true;
  }
  /** Lamps that are only lit for a moment. */
  get lamps(): Mark[] { return this.flash.map((f) => ({ ...f, k: (f.k ?? 1) * (1 - f.t / f.life) })); }
  add(kind: number, c: V, x: number, y: number, z: number, v: V, life: number, size: number, o: Partial<Bit> = {}) { if (this.bits.length >= MOST) this.bits.shift(); this.bits.push({ kind, c, x, y, z, vx: v[0], vy: v[1], vz: v[2], t: 0, life, size, grow: 0, fall: kind === BIT ? 11 : 0, drag: kind === SMOKE ? 2.6 : 0.6, seed: Math.random() * 7, floor: kind === BIT ? footing(x, z) + 0.02 : -99, ...o }); }
  private light(x: number, y: number, z: number, k: number, life: number, n = 4) { if (this.flash.length > 10) this.flash.shift(); this.flash.push({ kind: 'lamp', x, y, z, n, k, t: 0, life }); }
  private puff(x: number, y: number, z: number, n: number, fast: number, size: number, life: number, grow = 0.4) { for (let i = 0; i < n; i++) this.add(SMOKE, [1, 1, 1], x + r(size), y + r(size * 0.6), z + r(size), [r(fast), Math.random() * fast * 0.6, r(fast)], life * (0.6 + Math.random() * 0.7), size, { grow }); }
  private burst(kind: number, c: V, x: number, y: number, z: number, n: number, fast: number, size: number, life: number, up = 1) { for (let i = 0; i < n; i++) this.add(kind, c, x, y, z, [r(fast), Math.random() * fast * up, r(fast)], life * (0.5 + Math.random() * 0.8), size * (0.6 + Math.random() * 0.8), kind === GLOW ? { fall: 8 } : {}); }

  happen(e: Ev, w: World, me: number, eye: V) {
    const far = Math.hypot(e.x - eye[0], e.z - eye[2]); if (far > 170) return; const { x, y, z } = e;
    switch (e.kind) {
      case 'shot': {
        const mine = e.who === me && this.muzzle, [a, b, c] = mine ? this.muzzle! : [x, y, z], dx = e.tx - a, dy = e.ty - b, dz = e.tz - c, l = Math.hypot(dx, dy, dz) || 1, big = e.s === 'sniper' || e.s === 'shotgun' ? 1.5 : e.s === 'lmg' ? 1.2 : 0.9;
        if (e.s === 'spikes') { for (let i = 0; i < 5; i++) this.add(GLOW, VIOLET, a + (dx * i) / 5, b + (dy * i) / 5, c + (dz * i) / 5, [dx / l * 20, dy / l * 20, dz / l * 20], 0.07, 0.045); break; }
        if (!mine) this.add(GLOW, FIRE, a, b, c, [0, 0, 0], 0.05, 0.2 * big); this.light(a, b, c, 0.5 * big, 0.09); if (far < 40 || mine) for (let i = 0; i < 2 * big; i++) this.add(SMOKE, [1, 1, 1], a, b, c, [(dx / l) * 2 + r(0.4), 0.3, (dz / l) * 2 + r(0.4)], 0.5, 0.05, { grow: 0.3 });
        // A streak now and then, so that you can see where fire is coming from.
        if (e.n % 2 === 0 || e.s === 'sniper') { const s = 190, at = mine ? 2.5 : 1; for (let i = 0; i < 4; i++) this.add(GLOW, [2.6, 1.7, 0.7], a + (dx / l) * (at + i * 0.5), b + (dy / l) * (at + i * 0.5), c + (dz / l) * (at + i * 0.5), [(dx / l) * s, (dy / l) * s, (dz / l) * s], Math.max(0.02, Math.min(0.5, (l - at) / s)), 0.028, { drag: 0 }); } break;
      }
      case 'impact': { if (far > 80) break; this.burst(BIT, e.n === 2 ? SPLINTER : GRIT, x, y, z, 4, 2.2, 0.02, 0.6, 1.3); this.puff(x, y, z, 2, 0.5, 0.05, 0.5, 0.5); if (e.n === 1) this.burst(GLOW, FIRE, x, y, z, 4, 3, 0.018, 0.16); break; }
      case 'splat': this.burst(BIT, e.n ? ICHOR : BLOOD, x, y, z, 7, 2.4, 0.035, 0.9, 1.2); if (e.n) this.burst(GLOW, VIOLET, x, y, z, 2, 2, 0.02, 0.3); break;
      case 'kill': this.burst(BIT, e.n ? ICHOR : BLOOD, x, y + 0.8, z, e.n ? 26 : 18, 3.4, 0.06, 1.6, 1.4); if (e.n) this.puff(x, y + 0.5, z, 4, 0.8, 0.2, 0.9); break;
      case 'chomp': this.burst(BIT, e.n ? GRIT : BLOOD, x, y, z, 8, 2.4, 0.03, 0.8, 1.2); break;
      case 'parry': case 'block': this.add(GLOW, PALE, x, y, z, [0, 0, 0], 0.08, 0.26); this.burst(GLOW, PALE, x, y, z, e.kind === 'parry' ? 14 : 5, 4, 0.02, 0.25); this.light(x, y, z, 0.4, 0.1); break;
      case 'boom': { const k = e.n || 1, seam = e.s === 'spore' || e.s === 'spit'; if (seam) { this.burst(GLOW, VIOLET, x, y, z, 14, 4 * k, 0.05, 0.5); this.puff(x, y, z, 6, 1.4, 0.3, 1.2); this.light(x, y + 0.5, z, 0.8, 0.3, 3); break; }
        this.add(GLOW, PALE, x, y + 0.4, z, [0, 0, 0], 0.09, 2.2 * k); this.add(GLOW, FIRE, x, y + 0.5, z, [0, 0, 0], 0.2, 1.5 * k); this.light(x, y + 1, z, 2.2, 0.35); this.puff(x, y + 0.5, z, 16, 3.6 * k, 0.5, 1.9, 0.9); this.burst(BIT, GRIT, x, y + 0.2, z, 22, 7 * k, 0.07, 1.4, 1.5); this.burst(GLOW, FIRE, x, y + 0.4, z, 18, 9 * k, 0.045, 0.5); break; }
      case 'razed': { this.puff(x, y + 1, z, 22, 2.6, 0.8, 2.4, 0.9); this.burst(BIT, e.n ? ICHOR : GRIT, x, y + 1, z, 40, 6, 0.12, 2, 1.6); this.burst(GLOW, e.n ? VIOLET : FIRE, x, y + 1, z, 20, 7, 0.05, 0.7); this.light(x, y + 1.5, z, 2, 0.5, e.n ? 3 : 4); break; }
      case 'dark': case 'lit': this.burst(GLOW, BLUE, x, y + 1.4, z, 22, 4, 0.03, 0.5); this.light(x, y + 1.5, z, 1.4, 0.3); break;
      case 'work': this.burst(GLOW, e.n ? VIOLET : BLUE, x, y, z, 3, 2.2, 0.02, 0.35); if (Math.random() < 0.3) this.light(x, y, z, 0.35, 0.1, e.n ? 3 : 5); break;
      case 'heal': this.burst(GLOW, e.n ? VIOLET : GREEN, x, y + 0.8, z, 4, 0.8, 0.03, 0.6, 1.5); break;
      case 'built': this.puff(x, y + 0.3, z, 10, 1.6, 0.4, 1); this.burst(GLOW, e.n ? VIOLET : BLUE, x, y + 1, z, 12, 3, 0.04, 0.6); break;
      case 'hatch': case 'grow': this.burst(BIT, ICHOR, x, y + 0.5, z, 16, 3, 0.05, 1); this.burst(GLOW, VIOLET, x, y + 0.5, z, 8, 2.4, 0.03, 0.6); break;
      case 'burrow': this.burst(BIT, DUST, x, y + 0.2, z, 16, 2.6, 0.06, 1, 1.6); this.light(x, y + 0.6, z, 0.9, 0.4, 3); break;
      case 'leap': case 'land': if (far < 50) this.burst(BIT, DUST, x, y + 0.08, z, e.kind === 'land' ? 3 + e.n : 5, 1.4, 0.035, 0.5); break;
      case 'drop': this.puff(x, y + 0.2, z, 6, 1, 0.25, 0.8); this.burst(GLOW, e.n ? VIOLET : BLUE, x, y + 0.6, z, 6, 1.6, 0.03, 0.5); break;
      case 'scan': for (let i = 0; i < 44; i++) { const a = (i / 44) * 6.283; this.add(GLOW, BLUE, x, y + 0.4, z, [Math.sin(a) * 13, 0.2, Math.cos(a) * 13], 1.3, 0.09, { drag: 0.7 }); } break;
      default: break;
    }
  }
  private due = 0;
  update(dt: number, w: World, eye: V) {
    // Clouds are puffs that keep coming, and jump packs and wounds and burning things leave trails.
    if ((this.due -= dt) < 0) {
      this.due = 0.09; const nearBy = (o: { x: number; z: number }) => Math.hypot(o.x - eye[0], o.z - eye[2]) < 90;
      for (const c of w.clouds) if (nearBy(c)) { if (c.kind === 'smoke') for (let i = 0; i < 5; i++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * c.r * 0.85; this.add(SMOKE, [1, 1, 1], c.x + Math.sin(a) * d, c.y + 0.3 + Math.random() * 2.2, c.z + Math.cos(a) * d, [r(0.3), 0.1, r(0.3)], 1.6, 0.9, { grow: 0.4 }); } else if (c.kind === 'spore') for (let i = 0; i < 4; i++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * c.r; this.add(GLOW, [0.7, 0.2, 1.2], c.x + Math.sin(a) * d, c.y + Math.random() * 1.8, c.z + Math.cos(a) * d, [r(0.4), 0.3, r(0.4)], 0.9, 0.05); } }
      for (const s of w.shells) if (nearBy(s) && (s.kind === 'spit' || s.kind === 'spore')) this.add(GLOW, VIOLET, s.x, s.y, s.z, [r(0.3), r(0.3), r(0.3)], 0.4, 0.08); else if (nearBy(s) && s.kind === 'shell') this.add(SMOKE, [1, 1, 1], s.x, s.y, s.z, [r(0.3), 0.2, r(0.3)], 0.9, 0.12, { grow: 0.4 });
      for (const s of w.built) if (s.done >= 1 && nearBy(s) && s.hp < 0.45 * s.reach + 200 && s.hurt < 20) this.add(s.team ? GLOW : SMOKE, s.team ? VIOLET : [1, 1, 1], s.x + r(0.7), s.y + 1.2 + Math.random(), s.z + r(0.7), [r(0.2), 0.7, r(0.2)], 1.3, s.team ? 0.04 : 0.2, { grow: s.team ? 0 : 0.3 });
      for (const f of w.fighters) if (!f.dead && f.air > 0.1 && f.perks.includes('jump') && f.vy > 1 && nearBy(f)) { this.add(GLOW, FIRE, f.x + r(0.15), f.y + 0.9, f.z + r(0.15), [r(0.5), -4, r(0.5)], 0.18, 0.12); this.puff(f.x, f.y + 0.6, f.z, 1, 0.5, 0.12, 0.7); }
    }
    for (const f of this.flash) f.t += dt; this.flash = this.flash.filter((f) => f.t < f.life);
    for (const b of this.bits) {
      b.t += dt; const k = Math.exp(-dt * b.drag); b.vx *= k; b.vz *= k; b.vy = b.vy * k - b.fall * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.size += b.grow * dt; if (b.kind === SMOKE) b.vy += 0.22 * dt;
      if (b.fall && b.kind === BIT && b.y < b.floor) { b.y = b.floor; b.vx = b.vy = b.vz = b.fall = 0; }
    }
    this.bits = this.bits.filter((b) => b.t < b.life);
    for (let i = 0; i < MOST; i++) {
      const b = this.bits[i], life = b ? b.t / b.life : 1, size = b ? (b.kind === GLOW ? b.size * (1 - life * 0.6) : b.size) : 0;
      for (let k = 0; k < 4; k++) { const q = i * 4 + k; this.nor[q * 3 + 2] = size; if (!b) { this.pos[q * 3 + 1] = -999; continue; } this.pos[q * 3] = b.x; this.pos[q * 3 + 1] = b.y; this.pos[q * 3 + 2] = b.z; this.col[q * 4] = b.c[0]; this.col[q * 4 + 1] = b.c[1]; this.col[q * 4 + 2] = b.c[2]; this.col[q * 4 + 3] = 1; this.tex[q * 3] = b.kind; this.tex[q * 3 + 1] = life; this.tex[q * 3 + 2] = b.seed; }
    }
    this.mesh.updateVerticesData('position', this.pos); this.mesh.updateVerticesData('normal', this.nor); this.mesh.updateVerticesData('color', this.col); this.mesh.updateVerticesData('tex', this.tex);
  }
}
