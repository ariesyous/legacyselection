import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { footing, PLACES } from '../sim/map';
import type { Kind, Structure, World } from '../sim/types';
import { KINDS, SEEN } from '../sim/tuning';
import { Geo, type Mark } from './geo';
import type { Cam } from './looks/cam';
import { bit, head, work } from './models/works';
import type { Shot } from './shot';

const ORDER: Kind[] = ['base', 'well', 'spawn', 'tech', 'guard', 'forward'];
/** One shape, and everywhere it is wanted this frame. */
class Flock {
  private at: Float32Array; n = 0;
  constructor(readonly mesh: Mesh, most: number) { this.at = new Float32Array(most * 16); mesh.thinInstanceSetBuffer('matrix', this.at, 16, false); }
  put(x: number, y: number, z: number, yaw: number, sx: number, sy = sx, pitch = 0) { const i = this.n * 16, a = this.at; if (i >= a.length) return; const s = Math.sin(yaw), c = Math.cos(yaw), p = Math.sin(pitch), q = Math.cos(pitch); a.set([c * sx, 0, -s * sx, 0, s * p * sy, q * sy, c * p * sy, 0, s * q * sx, -p * sx, c * q * sx, 0, x, y, z, 1], i); this.n++; }
  done() { if (this.n) { this.mesh.thinInstanceCount = this.n; this.mesh.thinInstanceBufferUpdated('matrix'); } }
}
/** Something the commander wants drawn on the ground. */
export interface Ring { x: number; z: number; r: number; c: 0 | 1 | 2 | 3 }

/** Structures, and everything small that comes and goes. */
export class Works {
  private flocks: Record<string, Flock> = {}; readonly meshes: Mesh[] = []; shown: Mesh[] = []; lamps: Mark[] = []; rings: Ring[] = []; ghost: { team: 0 | 1; kind: Kind; x: number; z: number; yaw: number } | null = null;
  constructor(scene: Scene, solid: ShaderMaterial) {
    const add = (key: string, most: number, f: (g: Geo) => void) => { const g = new Geo(); f(g); const m = g.build('work-' + key, scene); m.material = solid; this.flocks[key] = new Flock(m, most); this.meshes.push(m); };
    for (const t of [0, 1] as const) { for (const k of ORDER) add(t + k, 20, (g) => work(g, t, k)); add(t + 'head', 20, (g) => head(g, t)); }
    for (const k of ['cap', 'cocoon', 'grenade', 'shell', 'smoke', 'charge', 'mine', 'spit', 'spore', 'med', 'ammo', 'bloom', 'ring0', 'ring1', 'ring2', 'ring3', 'frame']) add(k, 64, (g) => bit(g, k));
  }
  update(w: World, time: number, k: number, s: Shot, cam: Cam) {
    const F = this.flocks; for (const q in F) F[q].n = 0; this.lamps = [];
    const known = (b: Structure) => !cam.above || cam.side === undefined || b.team === cam.side || b.seen[cam.side] > 0;
    for (const b of w.built) {
      if (!known(b) || Math.hypot(b.x - s.eye[0], b.z - s.eye[2]) > 330) continue; const info = KINDS[b.team][b.kind], d = b.done, seam = b.team === 1, pulse = seam && d >= 1 ? 1 + Math.sin(Math.floor(time * 10) / 10 * 2.4 + b.id) * 0.022 : 1, wide = seam ? 0.3 + 0.7 * d : 1, high = seam ? wide * pulse : 0.12 + 0.88 * d;
      F[b.team + b.kind].put(b.x, b.y, b.z, b.yaw, wide * (2 - pulse), high); if (!seam && d < 1) F.frame.put(b.x, b.y, b.z, b.yaw, info.r * 0.95, info.tall);
      if (b.kind === 'guard' && d >= 1) { const foe = w.fighters.find((f) => f.id === b.foe && !f.dead), dx = foe ? foe.x - b.x : Math.sin(b.yaw + Math.sin(time * 0.4 + b.id) * 1.2), dz = foe ? foe.z - b.z : Math.cos(b.yaw + Math.sin(time * 0.4 + b.id) * 1.2), dy = foe ? foe.y + 0.8 - b.y - 1.15 : 0; F[b.team + 'head'].put(b.x, b.y + 1.15, b.z, Math.atan2(dx, dz), 1, 1, foe ? -Math.atan2(dy, Math.hypot(dx, dz)) : 0); }
      if (d > 0.4) { if (seam) this.lamps.push({ kind: 'lamp', x: b.x, y: b.y + 1.6, z: b.z, n: 3, k: (b.kind === 'base' ? 1.3 : 0.75) * (cam.above ? 0.4 : 1) }); else if (b.kind === 'base' || b.kind === 'spawn' || b.kind === 'tech') this.lamps.push({ kind: 'lamp', x: b.x + Math.sin(b.yaw) * 2.3, y: b.y + 3.1, z: b.z + Math.cos(b.yaw) * 2.3, n: 5, k: 0.6 }); }
    }
    PLACES.forEach((p, i) => { if (!w.built.some((b) => b.kind === 'well' && b.place === i && known(b))) F.cap.put(p.well[0], footing(p.well[0], p.well[1]), p.well[1], i, 1); });
    for (const q of w.shells) F[q.kind].put(q.x + (q.stuck ? 0 : (q.vx * k) / 60), q.y + (q.stuck ? 0 : (q.vy * k) / 60), q.z + (q.stuck ? 0 : (q.vz * k) / 60), q.stuck ? q.id : Math.atan2(q.vx, q.vz), 1, 1, q.stuck || q.kind === 'spit' || q.kind === 'spore' || q.kind === 'shell' ? 0 : time * 9 + q.id);
    for (const q of w.drops) { F[q.kind].put(q.x, q.y + 0.08 + Math.sin(time * 2.5 + q.id) * 0.05, q.z, time * 0.8 + q.id, 1); }
    for (const f of w.fighters) if (f.grow > 0 && !f.dead && f.id !== cam.who) { F.cocoon.put(f.x, f.y, f.z, f.seed, 1 + Math.sin(time * 5 + f.id) * 0.03); this.lamps.push({ kind: 'lamp', x: f.x, y: f.y + 1, z: f.z, n: 3, k: 0.5 }); }
    for (const c of w.clouds) if (c.kind === 'spore') this.lamps.push({ kind: 'lamp', x: c.x, y: c.y + 1.2, z: c.z, n: 3, k: 0.6 });
    for (const r of this.rings) F['ring' + r.c].put(r.x, footing(r.x, r.z) + 0.12, r.z, 0, r.r, 1);
    if (this.ghost) { const g = this.ghost, y = footing(g.x, g.z); F[g.team + g.kind].put(g.x, y, g.z, g.yaw, 1); if (g.kind === 'guard') F[g.team + 'head'].put(g.x, y + 1.15, g.z, g.yaw, 1); }
    this.shown = []; for (const q in F) if (F[q].n) { F[q].done(); this.shown.push(F[q].mesh); }
  }
}
export { SEEN };
