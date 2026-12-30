/**
 * Finding the way. The valley is cut into squares a metre wide once, while loading. For a long journey there is a table for each place
 * that says which way to go from anywhere. For the last stretch, or anywhere else, people look for the cheapest line across the squares.
 */
import { clear, floorAt, type Lump } from './bodies';
import { DECKS, footing, HALF, offRoad, PLACES, wading } from './map';
import { clamp } from './maths';

export const N = HALF * 2;
/** What it costs to cross each square: 0 means shut, and roads are easiest. */
const COST = new Uint8Array(N * N), WIDE = new Uint8Array(N * N), SLIM = COST;
const cell = (v: number) => clamp(Math.floor(v + HALF), 1, N - 2), metre = (i: number) => i - HALF + 0.5;
{
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const x = metre(i), z = metre(j); if (!clear(x, z, 0.38)) continue; COST[j * N + i] = wading(x, z) ? 26 : offRoad(x, z) < 0 ? 9 : 11; if (clear(x, z, 0.95, 2.4)) WIDE[j * N + i] = COST[j * N + i]; }
  // Steps too tall to climb between two squares are shut as well.
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (!COST[k]) continue; const x = metre(i), z = metre(j), y = floorAt(x, z, footing(x, z)); let bad = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (Math.abs(floorAt(x + a, z + b, footing(x + a, z + b)) - y) > 1.15) bad++; if (bad > 1) COST[k] = WIDE[k] = 0; }
}
export const costAt = (x: number, z: number) => COST[cell(z) * N + cell(x)];
const STEPS: [number, number, number, number][] = [[1, 10, 1, 0], [-1, 10, -1, 0], [N, 10, 0, 1], [-N, 10, 0, -1], [N + 1, 14, 1, 1], [N - 1, 14, -1, 1], [-N + 1, 14, 1, -1], [-N - 1, 14, -1, -1]];

/** The nearest open square to a point. */
function nearest(x: number, z: number, map: Uint8Array): number {
  const i = cell(x), j = cell(z); let best = -1, far = 1e9;
  for (let r = 0; r < 9 && best < 0; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const p = i + a, q = j + b; if (p < 1 || q < 1 || p >= N - 1 || q >= N - 1 || !map[q * N + p]) continue; const d = Math.hypot(metre(p) - x, metre(q) - z); if (d < far) { far = d; best = q * N + p; } }
  return best;
}
/** For every square, how far it is to a place, spread outward from it like water. */
function flood(x: number, z: number, map: Uint8Array): Uint32Array {
  const far = new Uint32Array(N * N).fill(0xffffffff), start = nearest(x, z, map), pots: number[][] = [[start]]; far[start] = 0;
  for (let d = 0; d < pots.length; d++) { const pot = pots[d]; if (!pot) continue; for (let n = 0; n < pot.length; n++) { const c = pot[n]; if (far[c] !== d) continue; for (let k = 0; k < 8; k++) { const [s, l, a, b] = STEPS[k], q = c + s; if (!map[q] || (k > 3 && (!map[c + a] || !map[c + b * N]))) continue; const v = d + ((l * map[q]) / 10 | 0); if (v < far[q]) { far[q] = v; (pots[v] ??= []).push(q); } } } delete pots[d]; }
  return far;
}
export const TABLES = PLACES.map((p) => flood(p.x + (p.base ? p.base[0] - p.x : 0), p.z + (p.base ? p.base[1] - p.z : 0) , COST));
/** The same for the widest bodies, made the first time one of them wants to go there. */
const BROAD: (Uint32Array | undefined)[] = [];
const broad = (place: number) => (BROAD[place] ??= flood(PLACES[place].x + (PLACES[place].base ? PLACES[place].base![0] - PLACES[place].x : 0), PLACES[place].z + (PLACES[place].base ? PLACES[place].base![1] - PLACES[place].z : 0), WIDE));
/** Make one of the wide tables if any are missing, so that they are ready before they are wanted. */
export function warm() { const i = PLACES.findIndex((_, n) => !BROAD[n]); if (i >= 0) broad(i); }
/** Roughly how many metres of walking it is to a place, or Infinity if there is no way. */
export const distance = (place: number, x: number, z: number) => { const c = nearest(x, z, COST), v = c < 0 ? 0xffffffff : TABLES[place][c]; return v === 0xffffffff ? Infinity : v / 10; };
/** Which way to go from here to get to a place, looking a few squares ahead so that nobody walks like a chess piece. */
export function heading(place: number, x: number, z: number, side = 0, wide = false): [number, number] | null {
  const COST = wide ? WIDE : SLIM, t = wide ? broad(place) : TABLES[place]; let c = cell(z) * N + cell(x); if (!COST[c]) { c = nearest(x, z, COST); if (c < 0) return null; if (t[c] === 0xffffffff) return null; return [metre(c % N) - x, metre((c / N) | 0) - z]; } if (t[c] === 0xffffffff) return null;
  let far = c; for (let n = 0; n < 7; n++) { let best = far, v = t[far]; for (let k = 0; k < 8; k++) { const [s, , a, b] = STEPS[(k + side) % 8], q = far + s; if (t[q] < v && COST[q] && (!a || !b || (COST[far + a] && COST[far + b * N]))) { v = t[q]; best = q; } } if (best === far) break; if (n > 1 && !straight(c, best, COST)) break; far = best; }
  return [metre(far % N) - x, metre((far / N) | 0) - z];
}
/** Whether every square on the line between two is open. */
function straight(a: number, b: number, map: Uint8Array): boolean {
  const x0 = a % N, y0 = (a / N) | 0, dx = (b % N) - x0, dy = ((b / N) | 0) - y0, n = Math.max(Math.abs(dx), Math.abs(dy)) * 2; for (let i = 0; i <= n; i++) if (!map[Math.round(y0 + (dy * i) / n) * N + Math.round(x0 + (dx * i) / n)]) return false; return true;
}
export const plain = (x: number, z: number, tx: number, tz: number, wide = false) => straight(cell(z) * N + cell(x), cell(tz) * N + cell(tx), wide ? WIDE : COST);

const g = new Float32Array(N * N), from = new Int32Array(N * N), mark = new Uint32Array(N * N), shut = new Uint32Array(N * N); let run = 0;
const heapAt: number[] = [], heapF: number[] = [];
function push(at: number, f: number) { let i = heapAt.length; heapAt.push(at); heapF.push(f); while (i > 0) { const p = (i - 1) >> 1; if (heapF[p] <= f) break; heapAt[i] = heapAt[p]; heapF[i] = heapF[p]; i = p; } heapAt[i] = at; heapF[i] = f; }
function pop() { const top = heapAt[0], at = heapAt.pop()!, f = heapF.pop()!, n = heapAt.length; if (!n) return top; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && heapF[c + 1] < heapF[c]) c++; if (heapF[c] >= f) break; heapAt[i] = heapAt[c]; heapF[i] = heapF[c]; i = c; } heapAt[i] = at; heapF[i] = f; return top; }

/** The turns to take from one place to another, or null if there is no way within reach. `lumps` are structures to go round. */
export function route(x: number, z: number, tx: number, tz: number, lumps: Lump[] = [], wide = false, most = 9000): [number, number][] | null {
  lumps = lumps.filter((l) => Math.hypot(l.x - tx, l.z - tz) > l.r + 0.3); const map = wide ? WIDE : COST, a = nearest(x, z, map), b = nearest(tx, tz, map); if (a < 0 || b < 0) return null; const end: [number, number] = COST[cell(tz) * N + cell(tx)] ? [tx, tz] : [metre(b % N), metre((b / N) | 0)]; if (a === b) return [end];
  // Squares under a structure are shut for this search only. Whatever stands on the goal is what they came for, so it does not count.
  run++; for (const l of lumps) { const r = l.r + (wide ? 0.9 : 0.35), n = Math.ceil(r); for (let q = -n; q <= n; q++) for (let p = -n; p <= n; p++) { const i = cell(l.x + p), j = cell(l.z + q); if (Math.hypot(metre(i) - l.x, metre(j) - l.z) < r && j * N + i !== a && j * N + i !== b) shut[j * N + i] = run; } }
  const bx = b % N, by = (b / N) | 0, guess = (c: number) => { const dx = Math.abs((c % N) - bx), dy = Math.abs(((c / N) | 0) - by); return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy); };
  heapAt.length = heapF.length = 0; g[a] = 0; mark[a] = run; from[a] = -1; push(a, guess(a)); let found = false, looked = 0;
  while (heapAt.length && looked++ < most) {
    const c = pop(); if (c === b) { found = true; break; } if (shut[c] === run) continue; shut[c] = run;
    for (let k = 0; k < 8; k++) { const [s, l, p, q] = STEPS[k], n = c + s; if (!map[n] || shut[n] === run) continue; if (k > 3 && (!map[c + p] || !map[c + q * N])) continue; const v = g[c] + (l * map[n]) / 100; if (mark[n] === run && v >= g[n]) continue; g[n] = v; mark[n] = run; from[n] = c; push(n, v + guess(n)); }
  }
  if (!found) return null; const line: number[] = []; for (let c = b; c >= 0; c = from[c]) line.push(c); line.reverse();
  const out: [number, number][] = []; let i = 0; const blocked = (p: number, q: number) => lumps.some((l) => { const ax = metre(p % N), az = metre((p / N) | 0), dx = metre(q % N) - ax, dz = metre((q / N) | 0) - az, t = clamp(((l.x - ax) * dx + (l.z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(ax + dx * t - l.x, az + dz * t - l.z) < l.r + (wide ? 0.95 : 0.45); });
  while (i < line.length - 1) { let j = i + 1; for (let hop = Math.min(line.length - 1, i + 40); hop > j; hop -= hop - i > 12 ? 4 : 1) if (straight(line[i], line[hop], map) && !blocked(line[i], line[hop])) { j = hop; break; } i = j; out.push([metre(line[i] % N), metre((line[i] / N) | 0)]); }
  out[out.length - 1] = end; return out;
}
export { DECKS };
