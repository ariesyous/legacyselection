import { Constants } from '@babylonjs/core/Engines/constants';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { BLOCKS, ground, HALF, LAKE, LOTS, offRoad, PLACES, PROPS, RIVER, riverX, shore, WATER } from '../sim/map';
import { clamp, noise, smooth } from '../sim/maths';

export const SPAN = HALF * 2;
const still = (m: Mesh) => { m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.doNotSyncBoundingInfo = true; return m; };
/** A piece of the valley, and the circle it fits in, so that whoever draws it can leave it out. */
export interface Tile { mesh: Mesh; x: number; z: number; r: number }
const TILES = 16, WIDE = SPAN / TILES;
/** The ground in tiles. Feet stand on squares a metre wide, so where it matters the picture has the same squares. */
export function makeLand(scene: Scene): Tile[] {
  const out: Tile[] = [], e = 1;
  for (let b = 0; b < TILES; b++) for (let a = 0; a < TILES; a++) {
    const x0 = -HALF + a * WIDE, z0 = -HALF + b * WIDE, cx = x0 + WIDE / 2, cz = z0 + WIDE / 2, wild = Math.abs(cx) > 212 || Math.abs(cz) > 205;
    const cuts = wild ? 15 : WIDE, step = WIDE / cuts, n = cuts + 3, pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), idx: number[] = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = clamp(i - 1, 0, cuts), v = clamp(j - 1, 0, cuts), hem = i === 0 || j === 0 || i === n - 1 || j === n - 1, x = x0 + u * step, z = z0 + v * step, k = (j * n + i) * 3, dx = ground(x - e, z) - ground(x + e, z), dz = ground(x, z - e) - ground(x, z + e), l = Math.hypot(dx, 2 * e, dz);
      pos.set([x, ground(x, z) - (hem ? 2.5 : 0), z], k); nor.set([dx / l, (2 * e) / l, dz / l], k); if (i < n - 1 && j < n - 1) { const q = j * n + i; idx.push(q, q + 1, q + n + 1, q, q + n + 1, q + n); }
    }
    const m = new Mesh(`land${a},${b}`, scene), d = new VertexData(); d.positions = pos; d.normals = nor; d.indices = idx; d.applyToMesh(m); out.push({ mesh: still(m), x: cx, z: cz, r: WIDE * 0.71 + 8 });
  }
  return out;
}
/** The creek and the lake it comes out of. */
export function makeWater(scene: Scene): Mesh {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], cols = [-1.35, -0.8, 0, 0.8, 1.35], put = (x: number, y: number, z: number, edge: number) => { pos.push(x, y, z); nor.push(0, 1, 0); col.push(edge, 0, 0, 1); }; let r = 0;
  for (let z = -HALF; z <= LAKE.z - 36; z += 2, r++) for (const c of cols) put(riverX(z) + c * RIVER * 0.82, WATER, z, Math.abs(c) > 1 ? 1 : Math.abs(c) * 0.5); for (let j = 0; j < r - 1; j++) for (let i = 0; i < 4; i++) { const a = j * 5 + i, b = a + 5; idx.push(a, b, b + 1, a, b + 1, a + 1); }
  const at = pos.length / 3, n = 40, rings = [0.3, 0.6, 0.86, 1, 1.12]; put(LAKE.x, WATER + 0.02, LAKE.z, 0); for (const k of rings) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; put(LAKE.x + Math.sin(a) * LAKE.rx * k, WATER + 0.02, LAKE.z + Math.cos(a) * LAKE.rz * k, k > 1 ? 0.9 : k > 0.9 ? 0.7 : k * 0.5); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(at, at + 1 + i, at + 1 + j); for (let k = 0; k < rings.length - 1; k++) { const a = at + 1 + k * n; idx.push(a + i, a + n + i, a + n + j, a + i, a + n + j, a + j); } }
  const m = new Mesh('creek', scene), d = new VertexData(); d.positions = pos; d.normals = nor; d.colors = col; d.indices = idx; d.applyToMesh(m); return still(m);
}
/** What the ground is made of, painted from above: how trodden, how stony, how much of a hollow, and how much tarmac. */
export function makeSplat(scene: Scene): RawTexture {
  const n = 1024, data = new Uint8Array(n * n * 4), worn = new Float32Array(n * n), metre = (i: number) => ((i + 0.5) / n - 0.5) * SPAN, pixel = (v: number) => Math.round((v / SPAN + 0.5) * n);
  const box = (x0: number, x1: number, z0: number, z1: number, far: number, k: (d: number) => number) => { for (let j = Math.max(0, pixel(z0 - far) - 1); j <= Math.min(n - 1, pixel(z1 + far)); j++) for (let i = Math.max(0, pixel(x0 - far) - 1); i <= Math.min(n - 1, pixel(x1 + far)); i++) { const x = metre(i), z = metre(j); worn[j * n + i] = Math.max(worn[j * n + i], k(Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)))); } };
  for (const b of BLOCKS) if (b.hi - b.lo > 1 && !b.roof) box(b.x0, b.x1, b.z0, b.z1, 2.6, (d) => 0.66 * (1 - smooth(0.4, 2.6, d))); for (const p of PROPS) if (!['pole', 'grave', 'boulder'].includes(p.kind)) box(p.x, p.x, p.z, p.z, 3.4, (d) => 0.6 * (1 - smooth(1, 3.4, d)));
  const pit = PLACES[1], yard = PLACES[7];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = metre(i), z = metre(j), at = j * n + i, off = offRoad(x, z), tar = offRoad(x, z, true), lot = Math.max(...LOTS.map((l) => Math.min(x - l.x0, l.x1 - x, z - l.z0, l.z1 - z))), dp = Math.hypot(x - pit.x, z - pit.z), dy = Math.max(Math.abs(x - yard.x) - 36, Math.abs(z - yard.z + 5) - 14);
    const stony = Math.max(smooth(0.68, 0.8, noise(x * 0.045 + 40, z * 0.045)) * 0.7, 0.95 * (1 - smooth(36, 48, dp)), 0.9 * (1 - smooth(-1, 3, dy)), 0.6 * (1 - smooth(RIVER, RIVER + 2.5, shore(x, z)))), hollow = clamp(0.35 + 0.5 * noise(x * 0.16, z * 0.16) + 0.25 * (1 - smooth(-3, -1, off)), 0, 1);
    // The line down the middle of Route 9 is the very top of the scale.
    const road = 0.94 * (1 - smooth(-0.6, 0.7, tar)), line = tar < -2.9 && Math.floor((x + z) / 4) % 2 ? 1 : 0;
    data[at * 4] = Math.max(worn[at], 1 - smooth(-1, 2, off)) * 255; data[at * 4 + 1] = stony * 255; data[at * 4 + 2] = hollow * 255; data[at * 4 + 3] = Math.max(road, line, 0.94 * smooth(-0.8, 0.5, lot)) * 255;
  }
  const t = RawTexture.CreateRGBATexture(data, n, n, scene, false, false, Constants.TEXTURE_BILINEAR_SAMPLINGMODE); t.wrapU = t.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE; return t;
}
