import '@babylonjs/core/Meshes/thinInstanceMesh';
import { Constants } from '@babylonjs/core/Engines/constants';
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { type Arm, type Fighter, FORMS, type Form, type Role, SOLDIERS, type World, wrap } from '../sim/types';
import { isForm, ROLES, SEEN } from '../sim/tuning';
import { BONES } from './bones';
import { Geo } from './geo';
import type { Cam } from './looks/cam';
import { feed } from './materials';
import { hands, HAND_JOINTS, handPose, type Hold, muzzleAt } from './models/hands';
import { solve } from './models/rig';
import { creature, creaturePose, SEAM_JOINTS, SEAM_TALL } from './models/seam';
import { soldier, SOLDIER_JOINTS, soldierPose } from './models/soldiers';
import { BONE_W } from './shaders';
import type { Shot } from './shot';

/** Rows in the table of bones. The last is for your own hands. */
const ROWS = 96, MINE = ROWS - 1, ALL: Role[] = [...SOLDIERS, ...FORMS];
interface Crowd { mesh: Mesh; who: Float32Array; n: number }

/** Everyone alive, and the newly dead: one mesh for each kind of body, drawn once for each row of bones that wants it. */
export class Bodies {
  readonly bones: RawTexture; readonly meshes: Mesh[] = []; shown: Mesh[] = []; held: Mesh | null = null; /** Picked out by the commander. */ picked = new Set<number>(); hold: Hold | null = null;
  private data = new Float32Array(BONE_W * ROWS * 4); private crowds = {} as Record<Role, Crowd>; private inHand = new Map<string, Mesh>(); private muzzle: [number, number, number] | null = null;
  constructor(private scene: Scene, figure: ShaderMaterial, private hand: ShaderMaterial) {
    for (const r of ALL) {
      const g = new Geo(); if (isForm(r)) creature(g, r); else soldier(g, r); const mesh = g.build('body-' + r, scene), who = new Float32Array(ROWS), at = new Float32Array(ROWS * 16); mesh.material = figure; for (let i = 0; i < ROWS; i++) at[i * 16] = at[i * 16 + 5] = at[i * 16 + 10] = at[i * 16 + 15] = 1;
      mesh.thinInstanceSetBuffer('matrix', at, 16, true); mesh.thinInstanceSetBuffer('who', who, 1, false); this.crowds[r] = { mesh, who, n: 0 }; this.meshes.push(mesh);
    }
    this.bones = new RawTexture(this.data, BONE_W, ROWS, Constants.TEXTUREFORMAT_RGBA, scene, false, false, Constants.TEXTURE_NEAREST_SAMPLINGMODE, Constants.TEXTURETYPE_FLOAT);
  }
  /** Your own hands are only built the first time you pick something up. */
  private grip(role: Role, arm: Arm) { const key = isForm(role) ? role : `${role}-${arm}`; let m = this.inHand.get(key); if (!m) { const g = new Geo(); hands(g, role, arm); m = g.build('hand-' + key, this.scene); m.material = this.hand; this.inHand.set(key, m); } return m; }

  /** `k` is how far we are between the last step and this one. */
  update(w: World, k: number, time: number, _dt: number, s: Shot, cam: Cam) {
    for (const r of ALL) this.crowds[r].n = 0; const tick = Math.floor(w.tick + k); let row = 0;
    for (const f of w.fighters) {
      if (row >= MINE) break; if (f.id === cam.who && !f.dead) continue; if (f.dead && f.t > 9) continue; if (f.grow > 0) continue;
      const x = f.px + (f.x - f.px) * k, y = f.py + (f.y - f.py) * k, z = f.pz + (f.z - f.pz) * k, d = Math.hypot(x - s.eye[0], z - s.eye[2]); if (d > 240) continue; if (cam.above && cam.side !== undefined && f.team !== cam.side && w.time - f.seen[cam.side] > SEEN) continue;
      const yaw = f.pyaw + wrap(f.yaw - f.pyaw) * k, info = ROLES[f.role], base = row * BONE_W * 4;
      if (isForm(f.role)) solve(this.data, base, creaturePose(f.role, { speed: f.speed, gone: f.gone, tick: tick + f.id * 13, pitch: f.pitch, ground: f.ground, vy: f.vy, bit: f.bit, swing: f.kills + Math.floor(w.time * 1.7), dash: f.dash > 0, guard: f.guard, wall: f.wall, dead: f.dead, t: f.t, seed: f.seed, work: f.working, crouch: f.crouch }), SEAM_TALL[f.role as Form], SEAM_JOINTS[f.role as Form]);
      else { const sp = f.speed || 1, fx = Math.sin(yaw), fz = Math.cos(yaw); solve(this.data, base, soldierPose({ speed: f.speed, gone: f.gone, tick: tick + f.id * 13, pitch: f.pitch, ground: f.ground, vy: f.vy, crouch: f.crouch, aim: f.aim, run: f.speed > info.walk * 1.15, arm: info.kit[f.arm] ?? (f.perks.includes('launcher') ? 'launcher' : 'mine'), reload: f.reload, melee: f.struck, fired: f.fired, jump: f.perks.includes('jump'), dead: f.dead, t: f.t, seed: f.seed, back: (f.vx * fx + f.vz * fz) / sp, side: (f.vx * fz - f.vz * fx) / sp, work: f.working, seat: false }), 1, SOLDIER_JOINTS); }
      const at = base + BONES * 12, fade = f.dead ? Math.max(0, (f.t - 6) / 3) : w.time - f.t < 0 ? 0 : 0; this.data[at] = x; this.data[at + 1] = y; this.data[at + 2] = z; this.data[at + 3] = yaw; this.data[at + 4] = Math.max(0, 1 - f.hurt / 0.18); this.data[at + 5] = fade; this.data[at + 6] = this.picked.has(f.id) ? 0.9 : cam.above ? 0.35 : 0; this.data[at + 7] = 0;
      const c = this.crowds[f.role]; c.who[c.n++] = row++;
    }
    this.shown = []; for (const r of ALL) { const c = this.crowds[r]; if (!c.n) continue; c.mesh.thinInstanceCount = c.n; c.mesh.thinInstanceBufferUpdated('who'); this.shown.push(c.mesh); }
    // Then your own.
    this.held = null; this.muzzle = null; const h = this.hold; if (cam.hands && h) { this.held = this.grip(h.role, h.arm); const { pose, moved } = handPose({ ...h, time }); solve(this.data, MINE * BONE_W * 4, pose, 1, HAND_JOINTS, moved); if (!isForm(h.role)) { const m = muzzleAt(h, moved, pose), e = s.eye, r = s.right, u = s.up, v = s.fwd; this.muzzle = [0, 1, 2].map((i) => e[i] + r[i] * m[0] + u[i] * m[1] + v[i] * m[2]) as [number, number, number]; } }
    this.bones.update(this.data);
  }
  /** Where your own gun ends, if you have one. */ get tip() { return this.muzzle; }
  /** The hands need to know which row is theirs, and how far the picture has been drawn in. */
  dress(narrow = 1) { feed([this.hand], { cell: [MINE, narrow, 0, 0] }); }
}
export type { Fighter };
