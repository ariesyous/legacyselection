/** Every texture in the game, painted here one pixel at a time. They hold light and dark only, with mid grey meaning
 *  "leave the colour alone", so one set of planks serves red doors and grey sheds alike. */
import { Constants } from '@babylonjs/core/Engines/constants';
import { RawTexture2DArray } from '@babylonjs/core/Materials/Textures/rawTexture2DArray';
import type { Scene } from '@babylonjs/core/scene';
import { SIGNS } from '../sim/map';

export const SIZE = 128;
/** Pixels to the metre, and how many metres one tile covers. */
export const DENSITY = 24, TILE = SIZE / DENSITY;

export const T = {
  plain: 0, boards: 1, planks: 2, thatch: 3, shingle: 4, stone: 5, plaster: 6, cloth: 7, bark: 8, leaves: 9, needles: 10, tuft: 11,
  grass: 12, mud: 13, dirt: 14, rock: 15, cobble: 16, sand: 17, beam: 18, straw: 19, birch: 20, skin: 21,
  asphalt: 22, concrete: 23, brick: 24, tin: 25, tar: 26, tile: 27, sign: 28, mesh: 29, flesh: 30, plate: 31, siding: 32, shelf: 33, camo: 34, chitin: 35,
} as const;
const LAYERS = 36;

const h2 = (x: number, y: number, s: number) => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };
const mod = (a: number, n: number) => ((a % n) + n) % n;
/** Smooth noise that repeats every `px` by `py` cells, so tiles meet without a seam. */
function soft(x: number, y: number, px: number, py: number, s: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const g = (a: number, b: number) => h2(mod(a, px), mod(b, py), s);
  return (g(ix, iy) * (1 - u) + g(ix + 1, iy) * u) * (1 - v) + (g(ix, iy + 1) * (1 - u) + g(ix + 1, iy + 1) * u) * v;
}
const N = SIZE;
const cloud = (x: number, y: number, c: number, s: number) => soft((x / N) * c, (y / N) * c, c, c, s) * 0.6 + soft((x / N) * c * 2, (y / N) * c * 2, c * 2, c * 2, s + 1) * 0.4;

type Dot = number | [number, number] | [number, number, number, number];
/** Returns brightness from 0 to 1 with 0.5 as neutral, or brightness and cover. */
type Brush = (x: number, y: number) => Dot;

/** Rows of blocks, each with its own shade, a lit top edge and a dark joint. */
function blocks(row: number, wide: number, s: number, vary: number, joint: number): Brush {
  return (x, y) => {
    const r = Math.floor(y / row), n = Math.round(N / wide), off = Math.floor(h2(r, 0, s) * wide);
    const b = mod(Math.floor((x + off) / wide), n), edge = (h2(b, r, s + 1) - 0.5) * wide * 0.4, u = mod(x + off, wide), v = y % row;
    const here = u < edge ? mod(b - 1, n) : b, seam = Math.abs(u - Math.max(0, Math.round(edge))) < 1;
    if (seam || v === 0) return joint;
    return 0.5 + (h2(here, r, s + 2) - 0.5) * vary + (v === row - 1 ? 0.09 : v === 1 ? -0.06 : 0) + (cloud(x, y, 16, s + 3) - 0.5) * 0.2;
  };
}
const boards = (s: number): Brush => (x, y) => {
  const w = 8, b = Math.floor(x / w), u = x % w, end = Math.floor(h2(b, 1, s) * N), v = mod(y - end, N);
  if (u === 0) return 0.27; if (v === 0 || v === 71) return 0.3;
  const half = v < 71 ? 0 : 1, grain = soft(x * 0.9, (y / N) * 9, 1e6, 9, s + b) - 0.5;
  return 0.5 + (h2(b, half, s + 2) - 0.5) * 0.22 + grain * 0.2 + (u === 1 ? 0.07 : 0) + ((v === 2 || v === 69) && (u === 2 || u === 5) ? -0.2 : 0);
};
const swap = (f: Brush): Brush => (x, y) => f(y, x);

/** A clump of leaves: blobs of light and dark in a ragged round shape, drawn big so each leaf is about one screen pixel. */
const clump = (s: number, needle: boolean): Brush => (px, py) => {
  const g = 4, x = Math.floor(px / g), y = Math.floor(py / g), c = N / g / 2, dx = (x + 0.5 - c) / c, dy = (y + 0.5 - c) / c;
  const r = Math.hypot(dx, dy), rag = soft(x * 0.35, y * 0.35, 64, 64, s) * 0.55 + h2(x, y, s) * 0.3;
  const cover = needle ? (1 - Math.abs(dx) * (1.15 - dy * 0.35) - Math.abs(dy) * 0.5 > rag * 0.75 ? 1 : 0) : r + rag * 0.62 < 1.02 ? 1 : 0;
  const lump = soft(x * 0.3, y * 0.3, 64, 64, s + 5);
  return [0.34 + lump * 0.26 + dy * 0.08 + (h2(x, y, s + 9) > 0.72 ? 0.13 : h2(x, y, s + 7) > 0.8 ? -0.12 : 0), cover];
};

/** Capital letters five by seven, one number for each row. */
const FONT: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30], E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16], G: [14, 17, 16, 23, 17, 17, 14], H: [17, 17, 17, 31, 17, 17, 17], I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31], M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17], O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16], Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4], U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 27, 17], X: [17, 17, 10, 4, 10, 17, 17], Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  '9': [14, 17, 17, 15, 1, 2, 12], "'": [4, 4, 0, 0, 0, 0, 0], '-': [0, 0, 0, 14, 0, 0, 0], '&': [12, 18, 20, 8, 21, 18, 13],
};
const BRUSHES: Record<number, Brush> = {
  [T.asphalt]: (x, y) => { const c = cloud(x, y, 5, 161), k = Math.abs(cloud(x, y, 7, 162) - 0.5); return (k < 0.012 ? 0.3 : 0.5) + (c - 0.5) * 0.18 + (h2(x, y, 163) - 0.5) * 0.14; },
  [T.concrete]: (x, y) => { const c = cloud(x, y, 6, 171); if (y % 64 === 0 || x % 64 === 0) return 0.36; return 0.5 + (c - 0.5) * 0.2 + (y % 64 === 63 ? 0.05 : 0) + (cloud(x, y, 20, 172) > 0.7 ? -0.08 : 0) - (c > 0.7 ? 0.08 : 0); },
  [T.brick]: blocks(4, 8, 181, 0.26, 0.34),
  [T.tin]: (x, y) => { const u = x % 8; if (y % 64 === 0) return 0.32; return 0.5 + [0.12, 0.08, 0.02, -0.06, -0.12, -0.1, -0.02, 0.06][u] + (cloud(x, y, 7, 191) > 0.62 ? -0.13 : 0) + (cloud(x, y, 14, 192) - 0.5) * 0.12; },
  [T.tar]: (x, y) => 0.46 + (cloud(x, y, 6, 201) - 0.5) * 0.22 + (h2(x, y, 202) - 0.5) * 0.12 + (x % 43 === 0 ? -0.12 : 0),
  [T.tile]: (x, y) => { if (x % 12 === 0 || y % 12 === 0) return 0.38; return 0.5 + (h2(Math.floor(x / 12), Math.floor(y / 12), 211) - 0.5) * 0.14 + (cloud(x, y, 8, 212) - 0.5) * 0.14; },
  [T.sign]: (x, y) => { const row = 15 - Math.floor(y / 8), v = 7 - (y % 8), word = SIGNS[row] ?? '', i = Math.floor((x - 1) / 6), u = (x - 1) % 6; if (v > 6 || x < 1 || u > 4) return 0.2; const g = FONT[word[i]]; return g && (g[v] >> (4 - u)) & 1 ? 0.95 : 0.2; },
  [T.mesh]: (x, y) => { const a = mod(x + y, 8), b = mod(x - y, 8); return [0.55, a < 1.5 || b < 1.5 || y > 123 ? 1 : 0]; },
  [T.flesh]: (x, y) => { const v = Math.abs(cloud(x, y, 5, 221) - 0.5), w = Math.abs(cloud(x, y, 9, 222) - 0.5); return v < 0.03 ? 0.78 : w < 0.03 ? 0.66 : 0.36 + cloud(x, y, 12, 223) * 0.2; },
  [T.plate]: (x, y) => { const u = x % 32, v = y % 32; if (!u || !v) return 0.32; return 0.5 + (u === 1 || v === 31 ? 0.1 : 0) + ((u === 4 || u === 28) && (v === 4 || v === 28) ? -0.16 : 0) + (cloud(x, y, 8, 231) - 0.5) * 0.14; },
  [T.siding]: (x, y) => { const v = y % 6; return v === 0 ? 0.33 : 0.5 + (v === 5 ? 0.08 : 0) + (h2(Math.floor(y / 6), 3, 241) - 0.5) * 0.08 + (cloud(x, y, 6, 242) > 0.68 ? -0.1 : 0) + (cloud(x, y, 12, 243) - 0.5) * 0.1; },
  // Shelves: rows of packets in every shade of grey.
  [T.shelf]: (x, y) => { const r = Math.floor(y / 11), v = y % 11, b = Math.floor((x + r * 5) / 5); if (v < 2) return 0.62; if (v > 8 - Math.floor(h2(b, r, 251) * 5) || h2(b, r, 252) > 0.72) return 0.18; return 0.35 + h2(b, r, 253) * 0.5; },
  [T.camo]: (x, y) => 0.5 + (cloud(x, y, 9, 261) > 0.56 ? 0.13 : cloud(x, y, 11, 262) > 0.56 ? -0.13 : 0) + ((x + y) % 2 ? 0.02 : -0.02),
  [T.chitin]: (x, y) => { const v = mod(y + Math.round(Math.sin((x / N) * 12.566) * 3), 16); return v < 1 ? 0.24 : 0.42 + v * 0.013 + (cloud(x, y, 9, 271) - 0.5) * 0.24; },
  [T.plain]: (x, y) => 0.5 + (cloud(x, y, 12, 1) - 0.5) * 0.12,
  [T.boards]: boards(3),
  [T.planks]: swap(boards(8)),
  [T.thatch]: (x, y) => {
    const row = 21.34, r = Math.floor(y / row), rag = Math.floor(h2(Math.floor(x / 2), r, 4) * 5), v = y - r * row;
    return 0.5 + (h2(x, Math.floor(y / 5 + h2(x, 0, 1) * 9), 5) - 0.5) * 0.3 + (v < rag ? -0.2 : v < rag + 2 ? 0.12 : 0) + (cloud(x, y, 6, 9) - 0.5) * 0.2;
  },
  [T.shingle]: (x, y) => {
    const row = 8, r = Math.floor(y / row), off = (r % 2) * 4, b = mod(Math.floor((x + off) / 8), 16), u = mod(x + off, 8), v = y % row, jag = h2(b, r, 2) > 0.7 ? 1 : 0;
    if (v <= jag) return 0.25; if (u === 0) return 0.33;
    return 0.5 + (h2(b, r, 6) - 0.5) * 0.28 + (v === jag + 1 ? 0.1 : 0) - (v > 5 ? 0.06 : 0) + (cloud(x, y, 5, 3) - 0.5) * 0.16;
  },
  [T.stone]: blocks(10.667, 16, 11, 0.24, 0.27),
  [T.cobble]: blocks(6.4, 8, 21, 0.26, 0.28),
  [T.plaster]: (x, y) => { const c = cloud(x, y, 5, 31); return 0.5 + (c - 0.5) * 0.16 + (cloud(x, y, 24, 33) > 0.68 ? -0.07 : 0) + (c > 0.72 ? -0.08 : 0); },
  [T.cloth]: (x, y) => 0.5 + (soft((x / N) * 20, (y / N) * 3, 20, 3, 41) - 0.5) * 0.24 + ((x + y) % 2 ? 0.015 : -0.015),
  [T.bark]: (x, y) => { const v = soft((x / N) * 40, (y / N) * 8, 40, 8, 51); return v < 0.3 ? 0.32 : 0.42 + v * 0.22; },
  [T.birch]: (x, y) => (soft((x / N) * 10, (y / N) * 44, 10, 44, 53) > 0.74 ? 0.17 : 0.5 + (cloud(x, y, 10, 54) - 0.5) * 0.14),
  [T.leaves]: clump(61, false),
  [T.needles]: clump(71, true),
  [T.tuft]: (px, py) => {
    // Seven blades, each a leaning line that thins toward the tip.
    const x = Math.floor(px / 5), y = Math.floor(py / 5); let on = 0, v = 0.4;
    for (let i = 0; i < 9; i++) { const tall = 9 + h2(i, 0, 81) * 15, t = y / tall, cx = 4 + i * 2.1 + (h2(i, 1, 81) - 0.5) * 11 * t * t; if (t < 1 && Math.abs(x + 0.5 - cx) < (t < 0.55 ? 0.95 : 0.55)) { on = 1; v = 0.36 + t * 0.26 + (h2(i, 2, 81) - 0.5) * 0.12; } }
    return [v, on];
  },
  [T.grass]: (x, y) => {
    const a = cloud(x, y, 8, 91), blade = h2(x, Math.floor(y / 3 + h2(x, 0, 92) * 3), 93);
    return 0.5 + (a - 0.5) * 0.24 + (blade > 0.86 ? 0.13 : blade < 0.14 ? -0.12 : 0);
  },
  [T.mud]: (x, y) => { const a = cloud(x, y, 7, 101), b = soft((x / N) * 8, (y / N) * 26, 8, 26, 102); return 0.5 + (a - 0.5) * 0.24 + (b > 0.72 ? -0.1 : b < 0.24 ? 0.07 : 0) + (h2(x, y, 103) > 0.975 ? 0.13 : 0); },
  [T.dirt]: (x, y) => { const a = cloud(x, y, 9, 111), q = h2(Math.floor(x / 2), Math.floor(y / 2), 112); return 0.5 + (a - 0.5) * 0.2 + (q > 0.95 ? 0.16 : q < 0.05 ? -0.14 : 0); },
  [T.rock]: (x, y) => { const a = cloud(x, y, 4, 121), b = cloud(x, y, 9, 122), crack = Math.abs(b - 0.5) < 0.022; return crack ? 0.32 : 0.36 + Math.floor(a * 5) * 0.055 + (h2(x, y, 123) - 0.5) * 0.07; },
  [T.sand]: (x, y) => { const q = h2(Math.floor(x / 3), Math.floor(y / 3), 131); return 0.5 + (cloud(x, y, 8, 132) - 0.5) * 0.14 + (q > 0.93 ? 0.12 : q < 0.07 ? -0.16 : 0); },
  [T.beam]: (x, y) => { const g = soft((x / N) * 50, (y / N) * 5, 50, 5, 141); return 0.5 + (g - 0.5) * 0.3 + (g < 0.18 ? -0.12 : 0); },
  [T.straw]: (x, y) => 0.5 + (h2(x + Math.floor(y / 3), Math.floor(y / 4), 151) - 0.5) * 0.4,
  [T.skin]: () => 0.5,
};

export function makeTextures(scene: Scene): RawTexture2DArray {
  const data = new Uint8Array(N * N * 4 * LAYERS);
  for (let l = 0; l < LAYERS; l++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = BRUSHES[l](x, y), i = (l * N * N + y * N + x) * 4;
    // Few tones, as if picked by hand from a short row of paints.
    const v = Math.round(Math.max(0, Math.min(1, typeof d === 'number' ? d : d[0])) * 22) / 22;
    data[i] = data[i + 1] = data[i + 2] = v * 255; data[i + 3] = (typeof d === 'number' ? 1 : d[1]) * 255;
  }
  const t = new RawTexture2DArray(data, N, N, LAYERS, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Constants.TEXTURE_NEAREST_NEAREST_MIPLINEAR);
  t.wrapU = t.wrapV = Constants.TEXTURE_WRAP_ADDRESSMODE;
  t.anisotropicFilteringLevel = 1;
  return t;
}
