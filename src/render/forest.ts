import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Mesh as BMesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { BLOCKS, ground, LOTS, offRoad, PLACES, RIVER, shore, TREES, type TreeKind } from '../sim/map';
import { noise } from '../sim/maths';
import { Geo, Kind, rand } from './geo';
import { tree } from './models/trees';
import { T } from './textures';

const KINDS: TreeKind[] = ['pine', 'birch', 'oak', 'bush', 'dead'], EACH = 4;
export interface Stand { kind: TreeKind; solid: Mesh; flat: Mesh; /** Every one of them, how many of those are close enough to cast a shadow, and where those are written. */ all: Float32Array; near: number; some: Float32Array; cell: [number, number, number, number] }
/** The sheet the trees are photographed onto, and pixels to the metre on it. */
export const PLATE = { w: 2048, h: 1024, per: 24 };
const CELL: Record<TreeKind, [number, number]> = { pine: [190, 320], birch: [150, 250], oak: [230, 240], bush: [70, 60], dead: [110, 170] };

const place = (x: number, y: number, z: number, turn: number, k: number) => { const s = Math.sin(turn) * k, c = Math.cos(turn) * k; return [c, 0, -s, 0, 0, k, 0, 0, s, 0, c, 0, x, y, z, 1]; };
/** A square whose corners run from 0 to 1. The shader stands it up and turns it to the camera. */
export function square(name: string, scene: Scene): Mesh {
  const m = new BMesh(name, scene), d = new VertexData(); d.positions = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]; d.normals = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]; d.indices = [0, 1, 2, 0, 2, 3]; d.applyToMesh(m);
  m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.doNotSyncBoundingInfo = true; return m;
}

export function makeForest(scene: Scene): Stand[] {
  const out: Stand[] = []; let x = 0, y = 0, row = 0;
  for (const kind of KINDS) for (let n = 0; n < EACH; n++) {
    const [w, h] = CELL[kind]; if (x + w > PLATE.w) { x = 0; y += row; row = 0; } row = Math.max(row, h);
    const g = new Geo(); tree(g, kind, n);
    const solid = g.build(kind + n, scene), flat = square('flat-' + kind + n, scene), at = TREES.filter((t) => t.kind === kind && t.n === n);
    const spots = new Float32Array(at.flatMap((t) => place(t.x, ground(t.x, t.z) - 0.1, t.z, t.turn, t.size)));
    flat.thinInstanceSetBuffer('matrix', spots, 16, true); const some = new Float32Array(Math.max(16, spots.length)); solid.thinInstanceSetBuffer('matrix', some, 16, false);
    out.push({ kind, solid, flat, all: spots, near: 0, some, cell: [x, y, w, h] }); x += w;
  }
  return out;
}

/** Solid trees are only for casting shadows, so only the ones round here are kept up to date. */
export function gather(stands: Stand[], x: number, z: number, far = 140) {
  for (const s of stands) {
    let n = 0; for (let i = 0; i < s.all.length; i += 16) if (Math.abs(s.all[i + 12] - x) < far && Math.abs(s.all[i + 14] - z) < far) { s.some.set(s.all.subarray(i, i + 16), n * 16); n++; }
    // With none at all Babylon would draw one without a place, so whoever asks has to look at `near`.
    s.near = n; if (n) { s.solid.thinInstanceCount = n; s.solid.thinInstanceBufferUpdated('matrix'); }
  }
}

/** Grass where nobody walks, sown a square at a time as you come near. Each tuft is two crossed sheets that take the colour of the ground they stand on. */
export class Grass {
  readonly mesh: Mesh; count = 0;
  private lots = new Map<string, Float32Array>(); private at = new Float32Array(9000 * 16); private here = ''; private owed: [number, number][] = [];
  constructor(scene: Scene) {
    const g = new Geo(), up: [number, number, number] = [0, 1, 0];
    for (const a of [0.4, 1.97]) g.card([0, 0.26, 0], [Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36], [0, 0.28, 0], up, { c: 0x626640, t: T.tuft, k: Kind.grass });
    this.mesh = g.build('grass', scene); this.mesh.thinInstanceSetBuffer('matrix', this.at, 16, false);
  }
  private sow(a: number, b: number): Float32Array {
    const x0 = a * LOT, z0 = b * LOT, seed = a * 991 + b * 37 + 5000, out: number[] = [];
    const walls = BLOCKS.filter((q) => q.x1 > x0 - 1 && q.x0 < x0 + LOT + 1 && q.z1 > z0 - 1 && q.z0 < z0 + LOT + 1), lots = LOTS.filter((q) => q.x1 > x0 - 1 && q.x0 < x0 + LOT + 1 && q.z1 > z0 - 1 && q.z0 < z0 + LOT + 1);
    for (let i = 0; i < 210; i++) {
      const k = seed * 211 + i, x = x0 + rand(k) * LOT, z = z0 + rand(k + 0.37) * LOT;
      if (noise(x * 0.11, z * 0.11) * 0.8 + noise(x * 0.5, z * 0.5) * 0.3 < 0.42 + rand(k + 0.7) * 0.2 || offRoad(x, z) < 1.6 || shore(x, z) < RIVER + 0.6) continue;
      if (walls.some((q) => x > q.x0 - 0.7 && x < q.x1 + 0.7 && z > q.z0 - 0.7 && z < q.z1 + 0.7) || lots.some((q) => x > q.x0 - 0.5 && x < q.x1 + 0.5 && z > q.z0 - 0.5 && z < q.z1 + 0.5) || PLACES.some((p) => Math.hypot(p.x - x, p.z - z) < p.flat * 0.6 && rand(k + 0.9) < 0.6)) continue;
      out.push(...place(x, ground(x, z) - 0.03, z, rand(k + 0.11) * 6.28, 0.75 + rand(k + 0.23) * 0.7));
    }
    return new Float32Array(out);
  }
  /** Call every frame. New squares are sown one at a time, so that nobody feels it. */
  update(x: number, z: number, all = false) {
    const a = Math.floor(x / LOT), b = Math.floor(z / LOT), key = `${a},${b}`; let changed = all;
    if (key !== this.here) {
      this.here = key; changed = true; this.owed = []; for (let i = -REACH; i <= REACH; i++) for (let j = -REACH; j <= REACH; j++) if (Math.hypot(i, j) <= REACH + 0.3 && !this.lots.has(`${a + i},${b + j}`)) this.owed.push([a + i, b + j]);
      this.owed.sort((p, q) => Math.hypot(p[0] - a, p[1] - b) - Math.hypot(q[0] - a, q[1] - b)); if (this.lots.size > 260) for (const k of this.lots.keys()) { const [i, j] = k.split(',').map(Number); if (Math.hypot(i - a, j - b) > REACH + 3) this.lots.delete(k); }
    }
    for (let n = all ? 999 : 1; n > 0 && this.owed.length; n--) { const [i, j] = this.owed.shift()!; this.lots.set(`${i},${j}`, this.sow(i, j)); changed = true; }
    if (!changed || (this.owed.length % 4 && !all)) return; let n = 0;
    for (let i = -REACH; i <= REACH; i++) for (let j = -REACH; j <= REACH; j++) { const l = this.lots.get(`${a + i},${b + j}`); if (l && l.length && n + l.length <= this.at.length) { this.at.set(l, n); n += l.length; } }
    this.count = n / 16; if (this.count) { this.mesh.thinInstanceCount = this.count; this.mesh.thinInstanceBufferUpdated('matrix'); }
  }
}
const LOT = 20, REACH = 4;
