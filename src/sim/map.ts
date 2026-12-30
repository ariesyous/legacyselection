/**
 * Cutpurse Creek as data: the lie of the land, what stands on it, and what you bump into. Units are metres; +x is east, +z is north.
 * Everything solid is a Block or a Post, and blocks are drawn exactly where they stand, so what you see is always what stops you.
 */
import { clamp, noise, smooth, type Spot } from './maths';
import { nextRandom } from './rng';

export type P = [number, number];
/** Half the width of the square that holds the whole map. */
export const HALF = 320;
export const WATER = -1;

// ---- Places
export type PlaceId = 'school' | 'pit' | 'mill' | 'trailers' | 'penny' | 'gas' | 'abbey' | 'yard' | 'dam' | 'drivein' | 'mast' | 'market' | 'church';
export interface Place { id: PlaceId; name: string; short: string; x: number; z: number; y: number; flat: number; edge: number; lift: number; /** Where the main base can stand, if it can. */ base: P | null; well: P; breaker: P }
const at = (id: PlaceId, name: string, short: string, x: number, z: number, base: P | null, well: P, breaker: P, flat = 36, lift = 0, edge = 26): Place => ({ id, name, short, x, z, y: 0, flat, edge, lift, base: base && [x + base[0], z + base[1]], well: [x + well[0], z + well[1]], breaker: [x + breaker[0], z + breaker[1]] });
/** The map is laid out so that a half turn swaps the two sides, which is what keeps it fair. */
export const PLACES: Place[] = [
  at('school', 'Cutpurse County High', 'School', -235, -150, [0, -4], [17, -18], [-20, 9], 42),
  at('pit', 'The Saint Ore Pit', 'Pit', 235, 150, [0, 4], [-17, 18], [20, -9], 42, -3),
  at('mill', 'Coldwater Steel', 'Mill', 150, -150, [-4, 20], [6, -8], [27, 12], 44),
  at('trailers', 'Willow Bend Trailer Park', 'Trailers', -150, 150, [4, -16], [-8, 8], [-27, -12], 40),
  at('penny', 'Penny Street', 'Penny Street', 0, 0, [0, 25], [0, -24], [-14, 21], 48),
  at('gas', 'Route 9 Fuel', 'Fuel stop', -110, -95, null, [-8, -17], [15, -11]),
  at('abbey', 'The Old Abbey', 'Abbey', 110, 95, null, [8, 17], [-15, 11]),
  at('yard', 'Coldwater Rail Yard', 'Rail yard', 60, -200, null, [-6, 9], [20, 13], 36),
  at('dam', 'Tansy Dam', 'Dam', -60, 196, null, [22, -8], [-20, -13], 34),
  at('drivein', 'Starlite Drive-In', 'Drive-in', -250, 20, null, [4, 4], [-4, -22], 36),
  at('mast', 'Hermit Hill Mast', 'Mast', 250, -20, null, [-4, -10], [4, 18], 30, 7, 34),
  at('market', "Hob's Market", 'Market', -95, 65, null, [6, -18], [-19, -12], 34),
  at('church', 'Church of Saint Ore', 'Church', 95, -65, null, [-6, 18], [19, 12], 34),
];
export const place = (id: PlaceId) => PLACES.find((p) => p.id === id)!;

// ---- Water
/** The creek runs from the dam in the north to the south edge. */
export const riverX = (z: number) => -54 + 4 * Math.sin(z * 0.035 + 0.5) + 2 * Math.sin(z * 0.09);
export const RIVER = 5;
export const LAKE = { x: -60, z: 262, rx: 78, rz: 34 };
/** Metres from the middle of the creek, or its like for the lake. Under RIVER is wet. */
export function shore(x: number, z: number): number {
  const off = z > 214 ? 99 : Math.abs(x - riverX(z)); if (z < 180) return off;
  const d = (Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) - 1) * 40; return Math.min(off, Math.max(0, d + RIVER));
}

// ---- Roads. `w` is half the width.
export interface Road { pts: P[]; w: number; paved: boolean }
const road = (w: number, paved: boolean, ...pts: P[]): Road => ({ pts, w, paved });
export const BRIDGES = [{ z: 30, half: 4 }, { z: -48, half: 4 }, { z: -128, half: 3.4 }, { z: 172, half: 3.4 }].map((b) => ({ ...b, x: riverX(b.z), long: 8.5 }));
const over = (i: number): P[] => [[BRIDGES[i].x - 12, BRIDGES[i].z], [BRIDGES[i].x + 12, BRIDGES[i].z]];
const flip = (l: P[]): P[] => [...l].reverse();
export const ROADS: Road[] = [
  // Route 9 comes in past the school, goes down Penny Street and out by the pit.
  road(3.8, true, [-300, -170], [-235, -164], [-196, -136], [-150, -112], [-122, -108], [-84, -84], ...over(1), [-30, -22], [-18, 0], [18, 0], [34, 20], [66, 62], [84, 84], [122, 108], [150, 112], [196, 136], [235, 164], [300, 170]),
  road(3.2, true, [-18, 0], [-32, 22], ...flip(over(0)), [-78, 40], [-95, 45], [-122, 62], [-132, 96], [-146, 130]),
  road(3.2, true, [18, 0], [32, -22], [66, -30], [78, -40], [95, -45], [122, -62], [132, -96], [146, -130]),
  road(2.6, false, [-196, -136], [-222, -96], [-240, -40], [-250, 0], [-244, 48], [-214, 100], [-180, 132], [-146, 130]),
  road(2.6, false, [196, 136], [222, 96], [240, 40], [250, 4], [244, -48], [214, -100], [180, -132], [146, -130]),
  road(2.6, false, [-146, 130], [-118, 164], [-96, 176], ...over(3), [-22, 176], [16, 158], [60, 132], [92, 112], [110, 95]),
  road(2.6, false, [146, -130], [118, -164], [96, -184], [60, -186], [22, -176], [-16, -150], ...flip(over(2)), [-92, -118], [-122, -108]),
  road(2.4, false, [-122, -108], [-134, -60], [-128, -10], [-122, 30], [-122, 62]),
  road(2.4, false, [122, 108], [134, 60], [128, 10], [122, -30], [122, -62]),
];
// Every stretch of road is listed under each square it comes near, so that nobody has to ask about all of them.
const LOT = 16, FAR = 14, lots = new Map<number, number[]>(), lot = (v: number) => Math.floor(v / LOT) + 64;
for (const r of ROADS) for (let i = 1; i < r.pts.length; i++) {
  const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], m = r.w + FAR;
  for (let a = lot(Math.min(ax, bx) - m); a <= lot(Math.max(ax, bx) + m); a++) for (let b = lot(Math.min(az, bz) - m); b <= lot(Math.max(az, bz) + m); b++) { const k = a * 128 + b, l = lots.get(k), q = [ax, az, bx, bz, r.w, r.paved ? 1 : 0]; if (l) l.push(...q); else lots.set(k, q); }
}
/** Metres from a point to the nearest road's edge, as far as fourteen. Below zero is on the road. `paved` asks only about tarmac. */
export function offRoad(x: number, z: number, paved = false): number {
  const l = lots.get(lot(x) * 128 + lot(z)); let best = FAR; if (!l) return best;
  for (let i = 0; i < l.length; i += 6) { if (paved && !l[i + 5]) continue; const ax = l[i], az = l[i + 1], dx = l[i + 2] - ax, dz = l[i + 3] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1); best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t) - l[i + 4]); }
  return best;
}
/** Tarmac that is not road: car parks and forecourts. */
export const LOTS: { x0: number; x1: number; z0: number; z1: number }[] = [
  { x0: -262, x1: -210, z0: -170, z1: -138 }, { x0: -124, x1: -92, z0: -106, z1: -86 }, { x0: -118, x1: -70, z0: 36, z1: 53 }, { x0: 118, x1: 176, z0: -138, z1: -122 }, { x0: -14, x1: 14, z0: 14, z1: 36 }, { x0: -13, x1: 13, z0: -34, z1: -15 }, { x0: 82, x1: 108, z0: -52, z1: -36 },
];

// ---- The shape of the ground
/** How far past the edge of the playing field a point is, less than nothing being inside. */
export const beyond = (x: number, z: number) => Math.hypot(Math.max(Math.abs(x) - 238, 0), Math.max(Math.abs(z) - 188, 0)) - 60;
function hills(x: number, z: number): number {
  const off = shore(x, z); let h = 15 * noise(x * 0.0125 + 30, z * 0.0125 + 12) + 4 * noise(x * 0.034 + 5, z * 0.034) - 4;
  h = h * smooth(RIVER + 1, 46, off) + (noise(x * 0.09, z * 0.09) - 0.5) * 0.7 * smooth(8, 20, off);
  return h + smooth(-8, 46, beyond(x, z)) * 34 * (0.45 + 0.9 * noise(x * 0.024 + 2, z * 0.024 + 7));
}
for (const p of PLACES) p.y = hills(p.x, p.z) + p.lift;
place('dam').y = 0.3; place('market').y = place('penny').y = 0.4;
/** Houses out along the roads: where, which way they face, and what colour. The ground is levelled for each. */
const HOUSES = [[-182, -90, 0, 0x9aa4a8], [182, 90, 2, 0xa89a80], [-212, 60, 1, 0xa88a7a], [214, -62, 3, 0x8f9a8a], [-150, 12, 1, 0xb0a898], [150, -12, 3, 0x9aa0a6], [30, 128, 2, 0xa89a80], [-24, -126, 0, 0x9aa4a8], [34, 78, 1, 0x8f9a8a], [-32, -80, 3, 0xa88a7a], [44, -100, 2, 0xb0a898], [-26, 104, 0, 0x9aa0a6], [176, 34, 3, 0xa88a7a], [-176, -34, 1, 0x8f9a8a]] as number[][];
const PADS = HOUSES.map(([x, z]) => ({ x, z, y: hills(x, z) }));
function shape(x: number, z: number): number {
  let h = hills(x, z);
  for (const p of PADS) { const d = Math.hypot(x - p.x, z - p.z); if (d < 18) h += (p.y - h) * (1 - smooth(8.5, 18, d)); }
  for (const p of PLACES) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.flat + p.edge) h += (p.y - h) * (1 - smooth(p.flat, p.flat + p.edge, d)); }
  // The pit is a bowl with two benches cut in it.
  { const p = place('pit'), d = Math.hypot(x - p.x, z - p.z); if (d < 44) h += 2.2 * smooth(27, 31, d) + 1.6 * smooth(36, 41, d); }
  // Roads and river banks are smoothed by hand, or a truck would have trouble.
  return h - 1.95 * (1 - smooth(RIVER - 2.2, RIVER + 2.4, shore(x, z)));
}
/** Heights once a metre, worked out while loading. Everything asks this and not the sum above, so that feet and pictures always agree. */
const N = HALF * 2 + 1, HEIGHTS = new Float32Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) HEIGHTS[j * N + i] = shape(i - HALF, j - HALF);
export function ground(x: number, z: number): number {
  const u = clamp(x + HALF, 0, N - 1.001), v = clamp(z + HALF, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i;
  return (HEIGHTS[k] * (1 - a) + HEIGHTS[k + 1] * a) * (1 - b) + (HEIGHTS[k + N] * (1 - a) + HEIGHTS[k + N + 1] * a) * b;
}

// ---- Things to bump into
/** What a block is made of, for whoever draws it. `none` is only there to be stood on, because something nicer is drawn instead. */
export type Mat = 'brick' | 'concrete' | 'siding' | 'steel' | 'stone' | 'wood' | 'roof' | 'tin' | 'shelf' | 'tile' | 'plaster' | 'mesh' | 'none';
/** A box in the world, by its real heights. `roof` ones can be lifted off so that a commander can see in. */
export interface Block { x0: number; x1: number; z0: number; z1: number; lo: number; hi: number; m: Mat; c: number; roof?: boolean; /** Thin enough to see and shoot through. */ thin?: boolean }
export interface Post { x: number; z: number; r: number; lo: number; hi: number }
export const BLOCKS: Block[] = [], POSTS: Post[] = [];
/** Floors over water, which count as ground. */
export const DECKS: { x0: number; x1: number; z0: number; z1: number; y: number }[] = BRIDGES.map((b) => ({ x0: b.x - b.long, x1: b.x + b.long, z0: b.z - b.half, z1: b.z + b.half, y: Math.max(ground(b.x - b.long, b.z), ground(b.x + b.long, b.z)) + 0.08 }));
for (const [i, b] of BRIDGES.entries()) { const y = DECKS[i].y; for (const s of [-1, 1]) BLOCKS.push({ x0: b.x - b.long, x1: b.x + b.long, z0: b.z + s * b.half - 0.15, z1: b.z + s * b.half + 0.15, lo: y - 0.4, hi: y + 0.9, m: 'steel', c: 0x4f5a58 }); }
/** The height of whatever counts as the ground here: earth, or a bridge. */
export function footing(x: number, z: number): number { for (const d of DECKS) if (x > d.x0 && x < d.x1 && z > d.z0 && z < d.z1) return d.y; return ground(x, z); }
export const wading = (x: number, z: number) => footing(x, z) < WATER - 0.35;

// ---- Buildings
export type Side = 0 | 1 | 2 | 3; // front, right, back, left, looking at the front from inside
export interface Opening { side: Side; at: number; w: number; /** A window starts a metre up. */ window?: boolean; h?: number }
export interface Building { name: string; look: 'shop' | 'box' | 'shed' | 'house' | 'trailer' | 'church' | 'hut' | 'ruin' | 'canopy'; x: number; z: number; w: number; d: number; h: number; face: number; wall: Mat; c: number; roof: 'flat' | 'gable' | 'none' | 'tin'; rise: number; open: Opening[]; /** Words over the door: a row of the sign texture. */ sign: number; y: number; seed: number }
export const BUILDINGS: Building[] = [];
/** Turn something from a building's own corner of the world, where its front looks along +z, to the real one. */
export const turned = (b: { x: number; z: number; face: number }, u: number, v: number): P => { const s = [0, 1, 0, -1][b.face], c = [1, 0, -1, 0][b.face]; return [b.x + u * c + v * s, b.z + v * c - u * s]; };
/** Add a box in a building's own space: middle, size, and heights above its floor. */
function part(b: Building, u: number, v: number, w: number, d: number, lo: number, hi: number, m: Mat, c: number, more: Partial<Block> = {}) {
  const [x, z] = turned(b, u, v), [a, e] = b.face % 2 ? [d, w] : [w, d]; BLOCKS.push({ x0: x - a / 2, x1: x + a / 2, z0: z - e / 2, z1: z + e / 2, lo: b.y + lo, hi: b.y + hi, m, c, ...more });
}
const WALL = 0.32;
function raise(o: Partial<Building> & { x: number; z: number; w: number; d: number; h: number }): Building {
  const b: Building = { name: '', look: 'box', face: 0, wall: 'brick', c: 0x8a5a48, roof: 'flat', rise: 2, open: [], sign: -1, y: 0, seed: BUILDINGS.length, ...o }; b.y = o.y ?? ground(b.x, b.z); BUILDINGS.push(b);
  const { w, d, h } = b;
  if (b.look !== 'canopy') part(b, 0, 0, w, d, -1.4, 0.12, 'tile', b.look === 'trailer' || b.look === 'house' ? 0x7a6452 : 0x8b8780);
  for (const side of [0, 1, 2, 3] as Side[]) {
    if (b.look === 'canopy') break;
    // Work along one wall, and leave gaps in it.
    const long = side % 2 ? d : w, off = (side % 2 ? w : d) / 2 - WALL / 2, put = (a0: number, a1: number, lo: number, hi: number) => {
      if (a1 - a0 < 0.02 || hi - lo < 0.02) return; const m = (a0 + a1) / 2, l = a1 - a0;
      if (side === 0) part(b, m, off, l, WALL, lo, hi, b.wall, b.c); else if (side === 2) part(b, m, -off, l, WALL, lo, hi, b.wall, b.c); else part(b, side === 1 ? off : -off, m, WALL, l, lo, hi, b.wall, b.c);
    };
    let from = -long / 2; for (const q of b.open.filter((k) => k.side === side).sort((a, c) => a.at - c.at)) {
      const a0 = q.at - q.w / 2, a1 = q.at + q.w / 2, top = Math.min(h, q.h ?? (q.window ? 2.25 : 2.5)); put(from, a0, 0, h); if (q.window) put(a0, a1, 0, 1.05); put(a0, a1, top, h); from = a1;
    }
    put(from, long / 2, 0, h);
  }
  if (b.roof === 'flat' || b.roof === 'tin') {
    part(b, 0, 0, w + (b.roof === 'tin' ? 0.8 : 0), d + (b.roof === 'tin' ? 0.8 : 0), h, h + 0.28, b.roof === 'tin' ? 'tin' : 'roof', b.roof === 'tin' ? 0x7a5a4a : 0x4a4a50, { roof: true });
    // A low wall round a flat roof, which is somewhere to hide.
    if (b.roof === 'flat' && b.look !== 'canopy' && w > 7) for (const s of [-1, 1]) { part(b, 0, s * (d / 2 - 0.15), w, 0.3, h + 0.28, h + 0.85, b.wall, b.c, { roof: true }); part(b, s * (w / 2 - 0.15), 0, 0.3, d - 0.6, h + 0.28, h + 0.85, b.wall, b.c, { roof: true }); }
  } else if (b.roof === 'gable') {
    // Drawn as two slopes, and stood on as a flight of steps. The ridge runs along the front.
    part(b, 0, 0, w, d, h, h + 0.2, 'plaster', 0x8a8074, { roof: true }); const n = Math.ceil(b.rise / 0.42); for (let i = 0; i < n; i++) part(b, 0, 0, w + 0.6, (d + 0.9) * (1 - (i + 0.5) / n), h + 0.2 + (b.rise * i) / n, h + 0.2 + (b.rise * (i + 1)) / n, 'none', 0, { roof: true });
  }
  return b;
}
const door = (side: Side, at: number, w = 2, h?: number): Opening => ({ side, at, w: Math.max(2, w), h }), win = (side: Side, at: number, w = 1.8): Opening => ({ side, at, w, window: true });

// ---- Props. Those that stand square to the world are blocks; the rest are round.
export type PropKind = 'car' | 'pickup' | 'wreck' | 'bus' | 'truck' | 'boxcar' | 'container' | 'lamp' | 'pole' | 'barrier' | 'dumpster' | 'crate' | 'drum' | 'pump' | 'tank' | 'boulder' | 'stump' | 'grave' | 'tyres' | 'sandbags' | 'bench' | 'speaker' | 'goal' | 'digger' | 'spoil' | 'mast' | 'dish' | 'stack' | 'vat' | 'hydrant' | 'post' | 'statue' | 'silo' | 'tower' | 'cart' | 'bigsign' | 'bleacher' | 'floodlight' | 'pew' | 'breaker';
/** `turn` is in radians, with 0 facing +z like everything else. `n` picks a variation. */
export interface Prop { kind: PropKind; x: number; z: number; turn: number; n: number; y: number }
export const PROPS: Prop[] = [];
/** How wide and tall the round ones are. More than one circle makes a long thing: [radius, height, circles, metres between]. */
const ROUND: Partial<Record<PropKind, [number, number, number?, number?]>> = { car: [0.95, 1.4, 3, 1.35], pickup: [0.98, 1.5, 3, 1.5], wreck: [0.95, 1.2, 3, 1.35], lamp: [0.16, 7], pole: [0.17, 9], barrier: [0.42, 0.95, 4, 0.55], dumpster: [0.85, 1.45, 2, 0.9], crate: [0.6, 1.05], drum: [0.38, 1.05], pump: [0.5, 1.7], tank: [0.75, 1.5, 3, 0.9], boulder: [1.1, 1.5], stump: [0.4, 0.5], grave: [0.32, 0.95], tyres: [0.6, 1], sandbags: [0.5, 1, 4, 0.62], bench: [0.4, 0.5, 2, 0.8], speaker: [0.12, 1.3], goal: [0.2, 3], spoil: [2.4, 2.4], dish: [1, 2.4], stack: [1.9, 30], vat: [2.1, 3.6], hydrant: [0.22, 0.8], post: [0.18, 2.6], statue: [0.8, 3.4], silo: [2.6, 11], cart: [0.4, 1], bigsign: [0.3, 9], floodlight: [0.25, 6], breaker: [0.62, 2.1] };
/** The square ones: across, along, and tall. They only turn by quarters. */
const SQUARE: Partial<Record<PropKind, [number, number, number]>> = { bus: [2.6, 10.6, 3], truck: [2.7, 9, 3.4], boxcar: [3, 12.5, 4], container: [2.5, 6.1, 2.6], digger: [4.4, 6.4, 4.2], bleacher: [14, 3.2, 1.6], pew: [3, 0.6, 0.9] };
function prop(kind: PropKind, x: number, z: number, turn = 0, n = 0, y?: number) {
  const p: Prop = { kind, x, z, turn, n, y: y ?? ground(x, z) }; PROPS.push(p); const r = ROUND[kind], s = SQUARE[kind];
  if (r) { const k = r[2] ?? 1; for (let i = 0; i < k; i++) { const d = (i - (k - 1) / 2) * (r[3] ?? 0), long = kind === 'car' || kind === 'pickup' || kind === 'wreck'; POSTS.push({ x: x + (long ? Math.sin(turn) : Math.cos(turn)) * d, z: z + (long ? Math.cos(turn) : -Math.sin(turn)) * d, r: r[0], lo: p.y - 0.5, hi: p.y + r[1] }); } }
  if (s) { const q = Math.abs(Math.round(turn / (Math.PI / 2))) % 2, [w, d] = q ? [s[1], s[0]] : [s[0], s[1]]; BLOCKS.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, lo: p.y - 0.5, hi: p.y + s[2], m: 'none', c: 0 }); }
  if (kind === 'mast') for (const a of [-1, 1]) for (const b of [-1, 1]) POSTS.push({ x: x + a * 1.1, z: z + b * 1.1, r: 0.2, lo: p.y, hi: p.y + 30 });
  if (kind === 'tower') for (const a of [-1, 1]) for (const b of [-1, 1]) POSTS.push({ x: x + a * 2.4, z: z + b * 2.4, r: 0.28, lo: p.y, hi: p.y + 13 });
}
const Q = Math.PI / 2;
/** A run of chain-link fence, square to the world. */
function fence(x0: number, z0: number, x1: number, z1: number) { const y = Math.min(ground(x0, z0), ground(x1, z1)); BLOCKS.push({ x0: Math.min(x0, x1) - 0.06, x1: Math.max(x0, x1) + 0.06, z0: Math.min(z0, z1) - 0.06, z1: Math.max(z0, z1) + 0.06, lo: y - 0.8, hi: y + 2.3, m: 'mesh', c: 0x8a9298, thin: true }); }
function wallRun(x: number, z: number, w: number, d: number, h: number, m: Mat, c: number, lo = -1) { const y = ground(x, z); BLOCKS.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, lo: y + lo, hi: y + h, m, c }); }

// ======== Building it. Each place is written in its own metres, from its middle.
/** Rows of the sign texture, in order. See `textures.ts`. */
export const SIGNS = ['CUTPURSE COUNTY HIGH', 'HOME OF THE DIGGERS', 'ROUTE 9 FUEL', "HOB'S MARKET", 'THE HONEST SCALE', 'PENNY DINER', 'TANSY MOTEL', 'ASSAY PAWN & LOAN', 'FINCH HARDWARE', 'FIRST ORE BANK', 'COLDWATER STEEL', 'STARLITE DRIVE-IN', 'WASH & DRY', 'KEEP OUT', 'SAINT ORE MINING CO', 'CLOSED TIL FURTHER'];
{ // School: the gym, a classroom wing, the car park and half a football field.
  const { x, z } = place('school');
  raise({ name: 'The gym', x: x - 6, z: z + 24, w: 26, d: 17, h: 7, face: 2, wall: 'brick', c: 0x9a5a44, sign: 1, open: [door(0, -7, 2.6), door(0, 7, 2.6), door(1, 0, 2.4), door(3, 3, 2.4), win(2, -8, 2.4), win(2, 0, 2.4), win(2, 8, 2.4)] });
  raise({ name: 'Classrooms', x: x - 33, z: z - 4, w: 26, d: 9, h: 3.6, face: 1, wall: 'brick', c: 0xa86a50, sign: 0, open: [door(0, -8), door(0, 6), door(2, 0), win(0, -3, 2.6), win(0, 1.5, 2.6), win(0, 10, 2), win(2, -8, 2.6), win(2, 8, 2.6)] });
  prop('bus', x + 12, z + 8, 0, 0); prop('bus', x + 17, z + 7, 0, 1); prop('car', x - 14, z - 14, 0.1, 0); prop('car', x - 9, z - 24, 1.5, 1); prop('pickup', x + 6, z - 26, 1.65, 2);
  prop('bleacher', x + 27, z - 28, 0); prop('goal', x + 36, z - 6, Q); prop('floodlight', x + 32, z + 13, -2.2); prop('floodlight', x - 22, z - 20, 0.8); prop('lamp', x - 8, z + 11, Math.PI); prop('lamp', x + 9, z - 13, 0.4);
  for (const [a, b, t] of [[-7, -15, 0], [8, -11, 0.5], [24, 4, Q], [23, -8, Q + 0.2]]) prop('sandbags', x + a, z + b, t); for (const [a, b] of [[4, 12], [5.3, 12.4], [4.6, 13.7], [-13, 6]]) prop('crate', x + a, z + b, a); prop('container', x - 18, z - 30, Q, 0); prop('barrier', x + 30, z + 20, 0.5); prop('barrier', x + 27.4, z + 22, 0.7);
}
{ // The pit: sheds, a digger nobody drives, spoil, and the way down.
  const { x, z } = place('pit');
  raise({ name: 'Ore shed', x: x + 6, z: z - 24, w: 24, d: 13, h: 6.4, face: 0, wall: 'tin', c: 0x8a6a58, roof: 'tin', sign: 14, open: [door(0, -6, 4.5, 4), door(0, 6, 4.5, 4), door(1, 0, 2.6), door(3, 0, 2.6), door(2, 0, 3, 3)] });
  raise({ name: 'Site office', x: x + 33, z: z + 4, w: 12, d: 6, h: 2.9, face: 3, wall: 'siding', c: 0x9aa09a, look: 'trailer', open: [door(0, -3, 1.8), door(2, 3, 1.8), win(0, 2), win(2, -2)] });
  // The mouth of the old mine: rock with a hole in it, and nowhere further to go.
  for (const s of [-1, 1]) wallRun(x + s * 5.6, z + 34, 7, 9, 7, 'stone', 0x6e6862); wallRun(x, z + 34, 5, 9, 7.6, 'stone', 0x645e5a, 3.4); wallRun(x, z + 37.6, 5, 2, 4, 'stone', 0x1a1718);
  prop('digger', x - 12, z - 8, 0, 0); prop('truck', x + 13, z - 7, 0, 1); for (const [a, b, n] of [[-24, 8, 0], [-27, -4, 1], [-22, -18, 2], [24, 24, 3], [-10, 28, 4]]) prop('spoil', x + a, z + b, n, n); for (const [a, b] of [[14, 14], [-8, 15], [21, 10], [-15, -26]]) prop('boulder', x + a, z + b, a);
  prop('floodlight', x + 14, z + 20, 3.6); prop('floodlight', x - 14, z - 20, 0.7); prop('drum', x + 7, z + 13); prop('drum', x + 7.9, z + 13.4); prop('crate', x + 22, z - 14, 0.3); prop('tyres', x - 5, z - 13); prop('tyres', x - 6.3, z - 13.3); prop('silo', x + 30, z - 14);
}
{ // The mill: one enormous shed that you can go right through.
  const { x, z } = place('mill');
  raise({ name: 'The rolling floor', x, z: z - 8, w: 50, d: 26, h: 11, face: 0, wall: 'tin', c: 0x76685e, roof: 'tin', sign: 10, look: 'shed', open: [door(0, -16, 5, 4.6), door(0, 0, 4, 4), door(0, 16, 5, 4.6), door(1, 4, 4, 4), door(3, -3, 4, 4), door(2, -10, 4, 4), door(2, 12, 4, 4), win(0, -8, 3), win(0, 8, 3), win(2, 2, 3)] });
  for (const a of [-14, 0, 14]) for (const b of [-15, -2]) { BLOCKS.push({ x0: x + a - 0.35, x1: x + a + 0.35, z0: z + b - 0.35, z1: z + b + 0.35, lo: ground(x, z) - 0.2, hi: ground(x, z) + 11, m: 'steel', c: 0x5a5048 }); }
  prop('vat', x - 19, z - 15); prop('vat', x - 8, z - 16); prop('vat', x + 19, z - 6); prop('crate', x + 10, z - 16, 0.2); prop('crate', x + 11.4, z - 15.6, 0.7); prop('crate', x - 4, z + 1, 0.1); prop('drum', x + 4, z - 2.4); prop('drum', x - 18, z - 2); prop('drum', x - 17.2, z - 2.5);
  wallRun(x - 9, z - 6, 9, 1.3, 1.1, 'steel', 0x6a4a3a); wallRun(x + 8, z - 13, 1.3, 8, 1.1, 'steel', 0x6a4a3a);
  prop('stack', x + 32, z - 14); prop('stack', x + 32, z - 22); prop('container', x - 26, z + 15, 0, 1); prop('container', x - 23, z + 22, Q, 2); prop('container', x + 20, z + 26, 0, 0); prop('truck', x + 14, z + 14, Q, 0); prop('barrier', x + 6, z + 30, 0); prop('barrier', x - 9, z + 31, 0.1); prop('floodlight', x - 14, z + 9, 0.3); prop('floodlight', x + 25, z + 20, -1.6); prop('spoil', x - 34, z + 2, 0, 5);
  raise({ name: 'The gatehouse', x: x - 34, z: z + 24, w: 8, d: 6, h: 3.2, face: 1, wall: 'brick', c: 0x8a5a48, open: [door(0, 0, 1.8), door(2, 1, 1.8), win(1, 0), win(3, 0)] });
}
{ // The trailer park.
  const { x, z } = place('trailers');
  ([[-22, 4, 1, 0x8fa09a], [-20, 21, 0, 0xb0a48c], [-2, 26, 2, 0x7d92a0], [16, 25, 2, 0xa88a78], [27, 9, 3, 0x9a9f8a], [27, -9, 3, 0xb8ac98], [-24, -26, 0, 0x8a94a4], [12, 4, 1, 0xa0785e], [-9, -7, 0, 0x9aa0a6]] as [number, number, number, number][]).forEach(([a, b, f, c], i) => raise({ name: i === 8 ? 'The laundry' : 'A trailer', look: 'trailer', x: x + a, z: z + b, w: 11, d: 4.4, h: 2.8, face: f, wall: 'siding', c, open: [door(0, -1.5, 1.7, 2.2), door(2, 3, 1.7, 2.2), win(0, 2.8, 1.8), win(2, -2.5, 1.8), win(1, 0, 1.4)], sign: i === 8 ? 12 : -1 }));
  prop('pickup', x + 2, z + 14, 0.4, 0); prop('car', x - 13, z + 13, 1.9, 2); prop('wreck', x + 18, z - 24, 0.9, 1); prop('car', x + 17, z + 14, 2.9, 0); for (const [a, b] of [[-14, 0], [21, 17], [6, -28]]) prop('tank', x + a, z + b, a * 0.3);
  prop('lamp', x + 8, z - 4, 0.6); prop('lamp', x - 12, z + 18, 2.2); prop('dumpster', x + 20, z - 17, Q); prop('tyres', x - 15, z - 19); prop('tyres', x - 16.2, z - 18.6); prop('tower', x + 34, z + 30); prop('barrier', x - 5, z - 30, 0.05); prop('barrier', x + 15, z - 31, -0.1); prop('crate', x - 13, z - 12, 0.5); prop('bench', x + 5, z + 8, 1.2); fence(x - 34, z + 34, x + 20, z + 34); fence(x - 34, z - 10, x - 34, z + 34);
}
{ // Penny Street, both sides, with the square behind the north side and a car park behind the south.
  const { x, z } = place('penny');
  const shop = (name: string, a: number, w: number, d: number, h: number, north: boolean, c: number, sign: number, wall: Mat = 'brick') => raise({ name, look: 'shop', x: x + a, z: z + (north ? 1 : -1) * (7.2 + d / 2), w, d, h, face: north ? 2 : 0, wall, c, sign, open: [door(0, w * 0.22, 2.1), win(0, -w * 0.2, w * 0.36), door(2, -w * 0.15, 1.9), ...(w > 11 ? [win(2, w * 0.3)] : [])] });
  shop('The Honest Scale', -31, 13, 9, 7.2, true, 0x8a4a3c, 4); shop('Finch Hardware', -20, 8.6, 9, 4.2, true, 0x7a7a6a, 8, 'siding'); shop('Penny Diner', 20, 9, 9, 3.8, true, 0xa8a49a, 5, 'tile'); shop('Assay Pawn & Loan', 31, 12, 9, 7, true, 0x9a6a4a, 7);
  shop('First Ore Bank', -31, 13, 10, 6.4, false, 0xa09888, 9, 'stone'); shop('Wash & Dry', -20, 8.6, 9, 4, false, 0x8aa09a, 12, 'siding'); shop('Tansy Motel', 20, 9, 9, 7, false, 0xa87a5a, 6); shop('A shut shop', 31, 12, 9, 4.4, false, 0x8a6a5a, 15);
  for (const [a, b, t] of [[-26, 5.6, 0], [-9, 5.6, 0], [9, 5.6, 0], [26, 5.6, 0], [-17, -5.6, Math.PI], [0, -5.6, Math.PI], [17, -5.6, Math.PI]]) prop('lamp', x + a, z + b, t + Math.PI);
  prop('car', x - 13, z + 3.4, Q, 0); prop('pickup', x + 12, z - 3.2, Q + 0.05, 1); prop('wreck', x + 1, z + 2, 0.6, 0); prop('car', x + 28, z + 3.5, Q, 2); prop('car', x - 29, z - 3.6, Q - 0.03, 1); prop('hydrant', x - 14.5, z + 6.2); prop('hydrant', x + 15, z - 6.3);
  prop('statue', x, z + 37, Math.PI); for (const [a, b, t] of [[-11, 30, 1.6], [11, 30, -1.6], [-9, 14, 0.2], [9, 14, -0.1]]) prop('bench', x + a, z + b, t); prop('dumpster', x - 20, z + 19.5, 0); prop('dumpster', x + 22, z - 19.5, 0); prop('car', x + 9, z - 28, 0.1, 0); prop('car', x - 10, z - 28, 3, 1); prop('crate', x + 26, z + 20, 0.4); prop('crate', x - 27, z - 21, 0.9);
  prop('sandbags', x - 5.5, z + 8.5, 0.1); prop('sandbags', x + 6, z - 9, 0); prop('barrier', x + 38, z + 1, Q); prop('barrier', x - 40, z - 2, Q);
  raise({ name: 'A house', look: 'house', x: x - 24, z: z + 33, w: 9, d: 8, h: 3.1, face: 1, wall: 'siding', c: 0x9aa4a8, roof: 'gable', rise: 2.5, open: [door(0, 1.5, 1.8), door(2, -2, 1.8), win(0, -2), win(1, 0), win(3, 0)] }); raise({ name: 'A house', look: 'house', x: x + 26, z: z - 33, w: 9, d: 8, h: 3.1, face: 3, wall: 'siding', c: 0xa89a80, roof: 'gable', rise: 2.5, open: [door(0, 1.5, 1.8), door(2, -2, 1.8), win(0, -2), win(1, 0), win(3, 0)] });
}
{ // Fuel stop.
  const { x, z } = place('gas');
  raise({ name: 'The fuel shop', look: 'shop', x: x + 1, z: z - 12, w: 15, d: 9, h: 3.8, face: 0, wall: 'tile', c: 0xb0aca0, sign: 2, open: [door(0, 2, 2.4), win(0, -4, 4), win(0, 6, 1.6), door(3, 0, 1.9), door(2, 5, 1.9)] });
  raise({ name: 'The pumps', look: 'canopy', x: x + 1, z: z + 4, w: 17, d: 9, h: 4.8, face: 0, wall: 'none', c: 0xa04030, roof: 'flat' });
  for (const a of [-6, 8]) { POSTS.push({ x: x + a, z: z + 4, r: 0.25, lo: ground(x, z), hi: ground(x, z) + 4.8 }); } for (const [a, b] of [[-3, 4], [1, 4], [5, 4]]) prop('pump', x + a, z + b);
  prop('car', x - 2, z + 7.4, Q, 1); prop('truck', x - 20, z + 6, 0, 0); prop('bigsign', x + 19, z + 14, 0.6); prop('tank', x - 14, z - 12, 0.2); prop('dumpster', x + 13, z - 19, Q); prop('wreck', x + 14, z + 2, 0.8, 1); prop('tyres', x - 9, z - 9); prop('tyres', x - 10.2, z - 8.8); prop('barrier', x - 7, z + 17, 0.2); prop('barrier', x + 24, z - 4, Q); prop('lamp', x + 12, z + 11, 2.6); prop('drum', x + 10.4, z - 11); prop('crate', x - 9.4, z - 13, 0.3); prop('boulder', x + 26, z + 20); prop('boulder', x - 27, z - 18);
}
{ // The abbey, five hundred years after anybody last mended it.
  const { x, z } = place('abbey');
  for (const [a, b, w, d, h] of [[-10, -8, 0.9, 9, 5], [-10, 6, 0.9, 6, 2.2], [10, -9, 0.9, 7, 3.4], [10, 4, 0.9, 10, 6], [0, -15, 8, 0.9, 6.5], [-7.5, -14.6, 4, 0.9, 1], [7.4, 12, 5, 0.9, 1.1], [-6, 12, 4, 0.9, 4]]) wallRun(x + a, z + b, w, d, h, 'stone', 0x7f7a72);
  for (const [a, b] of [[-5, -8], [5, -8], [-5, -1], [5, -1], [-5, 6], [5, 6]]) BLOCKS.push({ x0: x + a - 0.55, x1: x + a + 0.55, z0: z + b - 0.55, z1: z + b + 0.55, lo: ground(x, z) - 0.5, hi: ground(x, z) + (a * b > 0 ? 4.6 : 2), m: 'stone', c: 0x86807a });
  raise({ name: 'The chapter house', x: x - 22, z: z - 4, w: 11, d: 8, h: 4, face: 1, wall: 'stone', c: 0x837d74, look: 'ruin', roof: 'gable', rise: 3, open: [door(0, 0, 2), door(2, -3, 2), win(1, 0), win(3, 0), win(0, 3.6, 1.4)] });
  for (let i = 0; i < 12; i++) prop('grave', x + 17 + (i % 3) * 2.6, z - 12 + Math.floor(i / 3) * 3.6 + (i % 2) * 0.3, Q + (i % 5) * 0.05, i); for (const [a, b] of [[0, 20], [-14, 20], [20, 22], [-26, 14]]) prop('boulder', x + a, z + b, b); prop('lamp', x - 14, z - 13, 1); prop('lamp', x + 14, z + 14, -2); prop('pickup', x - 18, z - 18, 0.8, 2); prop('crate', x - 1, z - 11, 0.5); prop('crate', x + 3, z + 3, 0.1);
}
{ // Rail yard: three tracks of boxcars to fight between.
  const { x, z } = place('yard');
  ([[-24, 0, 0], [-8, 0, 1], [12, 0, 2], [27, 0, 0], [-16, -7, 1], [4, -7, 0], [20, -7, 1], [-26, -14, 2], [-4, -14, 0], [14, -14, 2]] as number[][]).forEach(([a, b, n]) => prop('boxcar', x + a, z + b, Q, n));
  raise({ name: 'Goods shed', x: x - 18, z: z + 22, w: 18, d: 9, h: 4.6, face: 2, wall: 'tin', c: 0x6a7a80, roof: 'tin', open: [door(0, -5, 3.4, 3.4), door(0, 5, 3.4, 3.4), door(1, 0, 2.2), door(3, 0, 2.2), win(2, 0, 3)] });
  raise({ name: 'Signal box', x: x + 26, z: z + 8, w: 5, d: 5, h: 3, face: 2, wall: 'brick', c: 0x8a5a48, open: [door(0, 0, 1.8), win(1, 0), win(3, 0), win(2, 0)] });
  prop('container', x + 10, z + 20, Q, 1); prop('container', x + 14, z + 24, Q, 0); prop('drum', x - 1, z + 14); prop('drum', x - 0.2, z + 14.6); prop('crate', x + 3, z + 10, 0.3); prop('floodlight', x - 30, z + 9, 1.4); prop('floodlight', x + 20, z + 18, -2.6); prop('lamp', x - 3, z + 18, Math.PI); prop('barrier', x + 34, z + 2, Q); prop('tyres', x - 12, z + 12); prop('crate', x - 33, z - 4, 0.6);
}
{ // The dam, with a walk along the top and a pump house under it.
  const { x, z } = place('dam'), y = 0.3;
  BLOCKS.push({ x0: x - 44, x1: x + 44, z0: z + 24, z1: z + 28, lo: -4, hi: y + 4.2, m: 'concrete', c: 0x8f8d86 }); for (const s of [-1, 1]) for (let i = 0; i < 9; i++) BLOCKS.push({ x0: s > 0 ? x + 30 - i * 0.9 : x - 30 + (i - 1) * 0.9, x1: s > 0 ? x + 30 - (i - 1) * 0.9 : x - 30 + i * 0.9, z0: z + 20.6, z1: z + 24, lo: -2, hi: y + 0.46 * (i + 1), m: 'concrete', c: 0x9a978e });
  for (const a of [-36, -12, 12, 36]) wallRun(x + a, z + 22.6, 2.4, 3, 3.6, 'concrete', 0x85837c);
  raise({ name: 'The pump house', x: x - 21, z: z + 3, w: 13, d: 9, h: 4.4, face: 1, wall: 'concrete', c: 0x98948a, open: [door(0, 0, 2.2), door(1, 1, 2), door(2, -3, 2), win(0, 4.4), win(3, 0)] });
  raise({ name: "The keeper's house", look: 'house', x: x + 24, z: z + 8, w: 9, d: 8, h: 3.1, face: 3, wall: 'siding', c: 0x8f9a8a, roof: 'gable', rise: 2.5, open: [door(0, 1.5, 1.8), door(2, -2, 1.8), win(0, -2), win(1, 0), win(3, 0)] });
  prop('pickup', x + 12, z - 2, 0.5, 1); prop('drum', x - 12, z + 9); prop('drum', x - 11, z + 9.4); prop('crate', x - 12.4, z - 3, 0.2); prop('tank', x + 14, z + 14, 0); prop('lamp', x - 10, z - 6, 0.5); prop('lamp', x + 15, z - 10, -0.6); prop('boulder', x + 30, z - 14); prop('boulder', x - 32, z - 6); prop('barrier', x + 2, z - 30, 0); prop('container', x + 26, z - 20, 0, 2);
}
{ // The drive-in.
  const { x, z } = place('drivein');
  BLOCKS.push({ x0: x - 12, x1: x + 12, z0: z + 27.4, z1: z + 28.6, lo: ground(x, z) + 2.6, hi: ground(x, z) + 13, m: 'plaster', c: 0xc4c0b4 }); for (const a of [-10, 0, 10]) wallRun(x + a, z + 28, 0.7, 0.7, 2.8, 'steel', 0x5a5048);
  for (let j = 0; j < 3; j++) for (let i = -2; i <= 2; i++) if ((i + j) % 2 === 0) prop('speaker', x + i * 7 + j * 2 - 3, z + 14 - j * 8); prop('car', x - 11, z + 11, 0, 0); prop('car', x + 5, z + 13, 0.05, 1); prop('wreck', x + 14, z + 6, -0.1, 0); prop('pickup', x - 6, z - 2, 0.1, 2); prop('car', x + 10, z - 5, 0, 2); prop('car', x - 17, z + 3, 0.1, 1);
  raise({ name: 'The projection hut', x: x + 2, z: z - 17, w: 12, d: 7, h: 3.4, face: 0, wall: 'plaster', c: 0xa85a48, sign: 11, open: [door(0, 3, 1.9), win(0, -2, 3), door(1, 0, 1.9), door(3, 0, 1.9), win(2, 0)] });
  prop('lamp', x + 20, z - 12, -1); prop('lamp', x - 16, z - 14, 1); prop('dumpster', x + 11, z - 19, 0.1); prop('barrier', x - 22, z - 6, Q); prop('barrier', x + 24, z + 16, Q); prop('boulder', x - 28, z + 18); fence(x - 30, z + 32, x + 24, z + 32);
}
{ // The mast on the hill.
  const { x, z } = place('mast');
  prop('mast', x, z + 2); for (const [a, b, w, f] of [[-13, 6, 8, 1], [11, -12, 8, 3]] as number[][]) raise({ name: 'Transmitter hut', x: x + a, z: z + b, w, d: 6, h: 3.2, face: f, wall: 'concrete', c: 0x9a988e, open: [door(0, 0, 1.9), door(2, 1, 1.9), win(1, 0), win(3, 0)], sign: 13 });
  prop('dish', x + 9, z + 7, 0.6); prop('dish', x + 13, z + 3, 0.9); prop('dish', x - 9, z - 10, 2.4); prop('tank', x - 14, z - 4, Q); prop('truck', x + 3, z - 18, Q, 1); prop('crate', x - 4, z - 4, 0.3); prop('crate', x + 5, z + 13, 0.3); prop('lamp', x - 8, z + 14, 2.4); prop('lamp', x + 8, z - 6, -0.8); for (const [a, b] of [[22, 12], [-22, -14], [18, -20], [-20, 18], [2, 24]]) prop('boulder', x + a, z + b, a); fence(x - 19, z + 24, x - 4, z + 24); fence(x + 8, z - 24, x + 20, z - 24);
}
{ // The supermarket: a big box full of shelves.
  const { x, z } = place('market');
  raise({ name: "Hob's Market", x: x - 1, z: z + 9, w: 36, d: 22, h: 5.6, face: 2, wall: 'tile', c: 0xa8a294, sign: 3, open: [door(0, -5, 3.4, 3), door(0, 7, 3.4, 3), win(0, -13, 4), win(0, 14, 4), door(1, 4, 2.4), door(2, -10, 3.4, 3.4), door(2, 9, 2.4), door(3, -3, 2.4)] });
  const y = ground(x, z); for (const a of [-13, -8.5, -4, 0.5, 5, 9.5]) for (const b of [5, 13.5]) BLOCKS.push({ x0: x + a - 0.5, x1: x + a + 0.5, z0: z + b - 3, z1: z + b + 3, lo: y, hi: y + 1.95, m: 'shelf', c: 0x7d8288 });
  prop('car', x - 14, z - 14, 0, 0); prop('car', x - 6, z - 14, 0.04, 2); prop('pickup', x + 14, z - 12, 0.02, 1); prop('wreck', x + 1, z - 26, 1.4, 1); for (const [a, b] of [[-2, -7], [-1.2, -7.4], [10, -8], [18, -5]]) prop('cart', x + a, z + b, a); prop('lamp', x - 10, z - 19, 0.2); prop('lamp', x + 10, z - 19, -0.3); prop('dumpster', x + 20, z + 12, Q); prop('truck', x - 11, z + 25, Q, 0); prop('barrier', x + 22, z - 18, 1); prop('crate', x + 19.6, z + 2, 0.4);
}
{ // The church, and the graves that have been filling up since Legacy Gold.
  const { x, z } = place('church');
  raise({ name: 'Church of Saint Ore', look: 'church', x: x + 1, z: z - 9, w: 22, d: 11, h: 5.4, face: 0, wall: 'plaster', c: 0xc0bcb0, roof: 'gable', rise: 4.4, open: [door(0, -6, 2.4, 3), door(1, 0, 2.2), door(3, 0, 2.6, 3), win(0, 0, 1.4), win(0, 6, 1.4), win(2, -6, 1.4), win(2, 0, 1.4), win(2, 6, 1.4)] });
  const y = ground(x, z); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) BLOCKS.push({ x0: x - 3 + i * 2.6, x1: x - 2.4 + i * 2.6, z0: z - 9 + s * 2.8 - 1.4, z1: z - 9 + s * 2.8 + 1.4, lo: y, hi: y + 0.95, m: 'wood', c: 0x6a4a34 });
  BLOCKS.push({ x0: x - 14.4, x1: x - 10.4, z0: z - 6.6, z1: z - 2.6, lo: y - 1, hi: y + 11, m: 'plaster', c: 0xc0bcb0 });
  for (let i = 0; i < 16; i++) prop('grave', x + 6 + (i % 4) * 2.7, z + 4 + Math.floor(i / 4) * 3.4 + (i % 3) * 0.2, 0.05 * (i % 4), i); raise({ name: 'The parsonage', look: 'house', x: x - 21, z: z + 10, w: 9, d: 8, h: 3.1, face: 1, wall: 'siding', c: 0xb0a898, roof: 'gable', rise: 2.5, open: [door(0, 1.5, 1.8), door(2, -2, 1.8), win(0, -2), win(1, 0), win(3, 0)] });
  prop('car', x - 4, z + 24, Q, 0); prop('pickup', x + 8, z + 24, Q, 0); prop('bench', x - 2, z + 1, 0); prop('lamp', x - 9, z + 6, 1); prop('lamp', x + 4, z + 20, 2.9); prop('boulder', x + 26, z - 16); prop('barrier', x - 22, z - 14, 1.2); prop('statue', x + 22, z - 4, -1);
}
// Along the roads: wrecks to hide behind, a few empty houses, and poles.
for (const [x, z, t, n] of [[-168, -116, 1.1, 0], [168, 116, 1.1, 1], [-76, -76, 0.9, 1], [70, 71, 0.8, 0], [-226, -72, 0.3, 0], [226, 72, 0.4, 1], [-226, 78, 0.6, 1], [230, -72, 0.4, 0], [-133, -34, 0.1, 0], [132, 36, 0.1, 1], [2, 166, 1.8, 0], [-4, -160, 1.7, 1], [54, -28, 1.7, 0], [-128, 78, 0.4, 1], [128, -78, 0.4, 0], [58, 50, 0.9, 1], [-116, 168, 1.2, 0], [114, -170, 1.2, 1]] as number[][]) prop(n ? 'wreck' : 'car', x, z, t, Math.abs(x) % 3 | 0);
for (const [x, z, f, c] of HOUSES)
  raise({ name: 'A house', look: 'house', x, z, w: 9.5, d: 8, h: 3.1, face: f, wall: 'siding', c, roof: 'gable', rise: 2.6, open: [door(0, 1.5, 1.8), door(2, -2, 1.8), win(0, -2), win(1, 0), win(3, 0)] });
for (const r of ROADS.slice(0, 3)) { let walked = 0; for (let i = 1; i < r.pts.length; i++) { const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l; for (let d = 30 - (walked % 30); d < l; d += 30) { const x = ax + ux * d + uz * (r.w + 2.2), z = az + uz * d - ux * (r.w + 2.2); if (PLACES.every((p) => Math.hypot(p.x - x, p.z - z) > p.flat - 4) && shore(x, z) > 12) prop('pole', x, z, Math.atan2(ux, uz)); } walked += l; } }
for (const p of PLACES) prop('breaker', p.breaker[0], p.breaker[1], Math.atan2(p.x - p.breaker[0], p.z - p.breaker[1]));

// ---- Woods
export type TreeKind = 'pine' | 'birch' | 'oak' | 'bush' | 'dead';
export interface Tree { kind: TreeKind; x: number; z: number; size: number; turn: number; n: number }
export const TREES: Tree[] = [];
{
  const s = { rng: 1849 }, r = () => nextRandom(s), near = new Map<string, Tree[]>(), key = (x: number, z: number) => `${Math.floor(x / 6)},${Math.floor(z / 6)}`;
  const crowded = (x: number, z: number, gap: number) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const t of near.get(key(x + a * 6, z + b * 6)) ?? []) if (Math.hypot(t.x - x, t.z - z) < gap) return true; return false; };
  const shut = (x: number, z: number, gap: number) => BLOCKS.some((b) => x > b.x0 - gap && x < b.x1 + gap && z > b.z0 - gap && z < b.z1 + gap) || POSTS.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + gap) || LOTS.some((b) => x > b.x0 - 1 && x < b.x1 + 1 && z > b.z0 - 1 && z < b.z1 + 1);
  for (let i = 0; i < 9000 && TREES.length < 1900; i++) {
    const x = (r() - 0.5) * 630, z = (r() - 0.5) * 560, roll = r(), size = 0.8 + r() * 0.65, turn = r() * 6.28, n = Math.floor(r() * 4), luck = r(), out = beyond(x, z); if (out > 34 || offRoad(x, z) < 3 || shore(x, z) < RIVER + 2) continue;
    const p = PLACES.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b)), d = Math.hypot(p.x - x, p.z - z), wood = noise(x * 0.018 + 50, z * 0.018 + 20), wild = smooth(p.flat - 8, p.flat + 12, d);
    if (luck > (smooth(0.32, 0.6, wood) * 0.8 + 0.08 + (out > -6 ? 0.4 : 0)) * wild + 0.02 || crowded(x, z, 3.2) || shut(x, z, 1.8)) continue;
    if (Math.hypot(p.well[0] - x, p.well[1] - z) < 6 || (p.base && Math.hypot(p.base[0] - x, p.base[1] - z) < 15)) continue;
    const high = ground(x, z), wet = shore(x, z) < 26, t: Tree = { kind: roll < 0.13 ? 'bush' : roll < 0.17 ? 'dead' : wet ? (roll < 0.8 ? 'birch' : 'oak') : roll < (high > 8 ? 0.88 : 0.55) ? 'pine' : roll < 0.8 ? 'birch' : 'oak', x, z, size, turn, n }; TREES.push(t); const k = key(x, z); near.set(k, [...(near.get(k) ?? []), t]);
    if (t.kind !== 'bush') POSTS.push({ x, z, r: t.kind === 'oak' ? 0.5 * size : 0.3 * size, lo: high - 1, hi: high + 6 });
  }
}

/** What people would call this spot. */
export function whereabouts(x: number, z: number): string {
  let best = PLACES[0], d = 1e9; for (const p of PLACES) { const q = Math.hypot(p.x - x, p.z - z); if (q < d) { d = q; best = p; } }
  if (d < best.flat + 6) return best.name; for (const b of BUILDINGS) if (Math.abs(b.x - x) < 6 && Math.abs(b.z - z) < 6) return b.name;
  if (shore(x, z) < 9) return 'Cutpurse Creek'; if (offRoad(x, z, true) < 2) return 'Route 9'; return d < best.flat + 34 ? `Outside ${best.short}` : 'The woods';
}
/** The place nearest to a point, by number. */
export function nearestPlace(x: number, z: number): number { let best = 0, d = 1e9; PLACES.forEach((p, i) => { const q = Math.hypot(p.x - x, p.z - z); if (q < d) { d = q; best = i; } }); return best; }
export const inPlace = (x: number, z: number) => { const i = nearestPlace(x, z), p = PLACES[i]; return Math.hypot(p.x - x, p.z - z) < p.flat + 8 ? i : -1; };
export type { Spot };
