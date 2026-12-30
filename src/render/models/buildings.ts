/** Everything square: walls and roofs drawn exactly where the simulation keeps them, and then dressed so that nobody notices they are boxes. */
import { type Block, BLOCKS, BRIDGES, type Building, BUILDINGS, DECKS, ground, LOTS, type Mat, nearestPlace, SIGNS } from '../../sim/map';
import { type Geo, Kind, type Paint, rand, tone } from '../geo';
import { T, TILE } from '../textures';

const TEX: Record<Mat, number> = { brick: T.brick, concrete: T.concrete, siding: T.siding, steel: T.plate, stone: T.stone, wood: T.planks, roof: T.tar, tin: T.tin, shelf: T.shelf, tile: T.tile, plaster: T.plaster, mesh: T.mesh, none: T.plain };
const FRAME: Paint = { c: 0x4a4744, t: T.beam }, STEEL: Paint = { c: 0x6a6f74, t: T.plate, k: Kind.metal }, GLASS: Paint = { c: 0x2c3a44, t: T.skin, k: Kind.window };

function block(g: Geo, b: Block) {
  if (b.m === 'none') return; const w = b.x1 - b.x0, d = b.z1 - b.z0, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2;
  if (b.m === 'mesh') { const along = w > d, l = Math.max(w, d), h = b.hi - b.lo; for (let i = 0; i < Math.ceil(l / 5); i++) { const a = -l / 2 + i * 5, e = Math.min(5, l / 2 - a), m = a + e / 2; g.card([x + (along ? m : 0), b.lo + h / 2, z + (along ? 0 : m)], along ? [e / 2, 0, 0] : [0, 0, e / 2], [0, h / 2, 0], along ? [0, 0.3, 1] : [1, 0.3, 0], { c: b.c, t: T.mesh, k: Kind.mesh }, [0, 0, e / 2.6, h / 2.6]); g.pole([x + (along ? a : 0), b.lo, z + (along ? 0 : a)], [x + (along ? a : 0), b.hi + 0.06, z + (along ? 0 : a)], 0.045, STEEL, 5); } g.pole([x - (along ? l / 2 : 0), b.hi, z - (along ? 0 : l / 2)], [x + (along ? l / 2 : 0), b.hi, z + (along ? 0 : l / 2)], 0.03, STEEL, 4); return; }
  g.box(x, (b.lo + b.hi) / 2, z, w, b.hi - b.lo, d, { c: b.c, t: TEX[b.m], k: b.m === 'steel' ? Kind.metal : undefined });
}
/** A sheet with words on it, chunky enough to read from across the street. */
export function words(g: Geo, row: number, u: number, y: number, z: number, high: number, c: number, wide = 99) {
  const n = SIGNS[row].length * 6 + 2, w = Math.min(wide, (high * n) / 8), h = (w * 8) / n, v = (15 - row) * 8; g.box(u, y, z - 0.07, w + 0.24, h + 0.2, 0.1, { c: tone(c, 0.5), t: T.plate });
  g.card([u, y, z], [w / 2, 0, 0], [0, h / 2, 0], [0, 0, 1], { c, t: T.sign, k: Kind.sign }, [0, v / 128 + 0.002, n / 128, (v + 8) / 128 - 0.002]);
}
/** What a building wears, working in its own space: front along +z. */
function dress(g: Geo, r: Geo, b: Building) {
  const { w, d, h } = b, wallC = b.c;
  for (const o of b.open) {
    const [u, v, a] = o.side === 0 ? [o.at, d / 2, 0] : o.side === 2 ? [o.at, -d / 2, Math.PI] : o.side === 1 ? [w / 2, o.at, Math.PI / 2] : [-w / 2, o.at, -Math.PI / 2], top = Math.min(h, o.h ?? (o.window ? 2.25 : 2.5)), low = o.window ? 1.05 : 0.12;
    g.place(u, 0, v, a, () => { for (const s of [-1, 1]) g.box((s * o.w) / 2, (low + top) / 2, -0.12, 0.12, top - low, 0.42, FRAME); g.box(0, top, -0.12, o.w + 0.2, 0.14, 0.44, FRAME); if (o.window) { g.box(0, low, -0.1, o.w + 0.24, 0.1, 0.5, { c: 0x8a857c, t: T.concrete }); if (rand(b.seed * 7 + u + v) > 0.55) g.box(0, 1.66, -0.16, o.w * 0.94, 0.34, 0.05, { c: 0x7a5f48, t: T.boards }, { rz: 0.06, turn: true }); } else if (o.w < 3 && rand(b.seed * 3 + u * 2 + v) > 0.35) g.place(-o.w / 2 + 0.06, 0, -0.05, -1.9 - rand(b.seed + u), () => g.box(o.w * 0.24, 1.25, 0, o.w * 0.48, 2.2, 0.07, { c: [0x7a4438, 0x4a5a60, 0x6a6a5e, 0x5a4a3c][b.seed % 4], t: b.look === 'house' ? T.boards : T.plate })); });
  }
  // Dark glass on the floors nobody can get to.
  if (h > 6 && b.look !== 'shed') for (const s of [0, 2]) { const n = Math.floor(w / 3); for (let i = 0; i < n; i++) g.place(((i + 0.5) / n - 0.5) * w * 0.94, 0, s ? -d / 2 : d / 2, s ? Math.PI : 0, () => { g.box(0, 5, 0.02, 1.4, 1.7, 0.1, FRAME); g.box(0, 5, 0.06, 1.16, 1.46, 0.07, GLASS); g.box(0, 5, 0.1, 1.2, 0.06, 0.05, FRAME); }); }
  if (b.look === 'shop' || b.look === 'box') { r.box(0, h + 0.72, d / 2 + 0.02, w + 0.1, 0.34, 0.16, { c: tone(wallC, 0.72), t: T.concrete }); if (w > 8) { r.box(w * 0.22, h + 0.9, -d * 0.18, 1.8, 1.1, 1.4, STEEL); r.cyl(-w * 0.26, h + 0.8, d * 0.1, 0.24, 0.24, 1, 7, STEEL); } }
  if (b.look === 'shop') { const c = [0x7a3a30, 0x3a5a52, 0x5a5a62, 0x8a6a3a][b.seed % 4]; g.box(0, 2.95, d / 2 + 0.75, w * 0.96, 0.08, 1.6, { c, t: T.boards }, { rx: 0.24 }); for (const s of [-1, 1]) g.pole([s * w * 0.47, 3.1, d / 2], [s * w * 0.47, 2.72, d / 2 + 1.5], 0.03, STEEL); }
  if (b.sign >= 0) words(g, b.sign, 0, b.look === 'shed' ? 8.2 : b.name === 'The gym' ? 5.4 : b.look === 'trailer' ? 2.55 : h > 6 ? 3.78 : Math.max(3.42, h - 0.42), d / 2 + 0.16, b.look === 'shed' ? 2 : b.name === "Hob's Market" ? 1.7 : 0.8, [0xb8b4a8, 0xb06a4a, 0x8aa8a0, 0xa8a088][b.sign % 4], w * 0.92);
  if (b.roof === 'gable') {
    const over = 0.5, run = d / 2 + over, slope = Math.atan2(b.rise, d / 2), dropBy = over * Math.tan(slope), len = Math.hypot(run, b.rise + dropBy), tile: Paint = { c: b.look === 'church' || b.look === 'ruin' ? 0x545a68 : [0x5a4a44, 0x4c525c, 0x6a4a3c][b.seed % 3], t: T.shingle };
    for (const s of [-1, 1]) r.box(0, h + 0.2 + (b.rise - dropBy) / 2 + 0.07, (s * run) / 2, w + 0.9, 0.16, len, tile, { rx: s * slope }); r.box(0, h + b.rise + 0.32, 0, w + 0.95, 0.14, 0.4, { ...tile, c: tone(tile.c, 0.8) });
    for (const e of [-1, 1]) r.convex([[-0.1, 0, -d / 2], [-0.1, 0, d / 2], [-0.1, b.rise, 0], [0.1, 0, -d / 2], [0.1, 0, d / 2], [0.1, b.rise, 0]], [[0, 1, 2], [3, 4, 5], [0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5]], [e * (w / 2 - 0.12), h + 0.2, 0], { c: wallC, t: TEX[b.wall] });
    if (b.look === 'house') { r.box(w * 0.28, h + b.rise * 0.8, -d * 0.18, 0.8, b.rise * 1.3, 0.8, { c: 0x8a5a48, t: T.brick }); g.box(-w * 0.1, 0.02, d / 2 + 0.9, 3.4, 0.24, 1.7, { c: 0x8a857c, t: T.concrete }); }
    if (b.look === 'church') { // Tall coloured windows, and a spire on the tower beside it.
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) g.box(-6 + i * 6 + (s < 0 ? 0 : 3), 3.8, s * (d / 2 + 0.02), 0.9, 1.9, 0.12, GLASS); r.convex([[-2.4, 0, -2.4], [2.4, 0, -2.4], [2.4, 0, 2.4], [-2.4, 0, 2.4], [0, 8, 0]], [[0, 1, 2, 3], [0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]], [-13.4, 10.9, 4.4], { c: 0x4c525c, t: T.shingle }); for (const [u, v] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) r.box(-13.4 + u * 2.02, 8.8, 4.4 + v * 2.02, u ? 0.1 : 1.3, 2, u ? 1.3 : 0.1, { c: 0x2a2a30 }); r.pole([-13.4, 18.8, 4.4], [-13.4, 20.4, 4.4], 0.07, STEEL); r.box(-13.4, 19.9, 4.4, 0.9, 0.12, 0.12, STEEL);
    }
  }
  if (b.look === 'canopy') { r.box(0, h + 0.05, d / 2 + 0.02, w + 0.2, 0.7, 0.14, { c: 0xb04a34, t: T.plate, k: Kind.sign }); r.box(0, h + 0.05, -d / 2 - 0.02, w + 0.2, 0.7, 0.14, { c: 0xb04a34, t: T.plate, k: Kind.sign }); for (const s of [-1, 1]) { r.box(s * (w / 2 + 0.02), h + 0.05, 0, 0.14, 0.7, d, { c: 0xb04a34, t: T.plate, k: Kind.sign }); g.box(s * w * 0.41, h / 2, 0, 0.44, h, 0.44, STEEL); g.box(s * 4, h - 0.06, 0, 1, 0.06, 2.4, { c: 0xffeecc, k: Kind.flame }); } g.mark('lamp', 0, h - 0.8, 0, 0); return; }
  // Lights along the ceiling, which go out with the breaker.
  const nx = Math.max(1, Math.round(w / 13)), nz = Math.max(1, Math.round(d / 14)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const u = ((i + 0.5) / nx - 0.5) * w, v = ((j + 0.5) / nz - 0.5) * d, y = Math.min(h - 0.16, 7); g.box(u, y, v, 1.5, 0.09, 0.2, { c: 0xfff2dc, k: Kind.flame }); g.mark('lamp', u, y - 0.5, v, 1); if (y < h - 1) g.pole([u, y, v], [u, h, v], 0.02, STEEL); }
}

/** All the building work, sorted by which place it belongs to, with roofs kept apart. */
export function raiseAll(make: () => Geo): { walls: Geo[]; roofs: Geo[] } {
  const walls: Geo[] = Array.from({ length: 13 }, make), roofs: Geo[] = Array.from({ length: 13 }, make);
  for (const b of BLOCKS) block((b.roof ? roofs : walls)[nearestPlace((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2)], b);
  for (const b of BUILDINGS) { const k = nearestPlace(b.x, b.z), a = [0, Math.PI / 2, Math.PI, -Math.PI / 2][b.face]; roofs[k].place(b.x, b.y, b.z, a, (r) => walls[k].place(b.x, b.y, b.z, a, (g) => dress(g, r, b))); }
  BRIDGES.forEach((b, i) => { const g = walls[nearestPlace(b.x, b.z)], y = DECKS[i].y, W: Paint = { c: 0x6b6a68, t: T.asphalt }; g.box(b.x, y - 0.16, b.z, b.long * 2, 0.32, b.half * 2, W); for (const u of [-3, 3]) g.box(b.x + u, y - 1.4, b.z, 0.9, 2.4, b.half * 1.8, { c: 0x8a877e, t: T.concrete }); for (const s of [-1, 1]) for (let q = 0; q < 6; q++) g.box(b.x - b.long + 1.4 + q * 2.8, y + 0.5, b.z + s * b.half, 0.16, 1.2, 0.36, { c: 0x4f5a58, t: T.plate }); });
  // White lines in the car parks.
  for (const l of LOTS) { const g = walls[nearestPlace((l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2)], n = Math.floor((l.x1 - l.x0) / 3); if ((l.z1 - l.z0) < 15) for (let i = 1; i < n; i++) { const x = l.x0 + i * 3, z = l.z1 - 3; g.box(x, ground(x, z) - 0.03, z, 0.12, 0.1, 4.6, { c: 0xa09c92 }); } }
  return { walls, roofs };
}
export { TILE };
