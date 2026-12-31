/** How bodies get about: standing on things, bumping into them, climbing them, and what a straight line would hit. */
import { BLOCKS, type Block, FIELD, footing, ground, HALF, POSTS, type Post } from './map';
import { beyond } from './map';
import { clamp, STEP } from './maths';

/** How high a thing can be and still be walked straight up. */
export const TREAD = 0.5;
const CELL = 8, ACROSS = (HALF * 2) / CELL + 2, cells: { b: Block[]; p: Post[] }[] = Array.from({ length: ACROSS * ACROSS }, () => ({ b: [], p: [] })), NONE = { b: [] as Block[], p: [] as Post[] };
const slot = (v: number) => Math.floor((v + HALF) / CELL) + 1;
const cellAt = (i: number, j: number) => (i < 0 || j < 0 || i >= ACROSS || j >= ACROSS ? NONE : cells[j * ACROSS + i]);
/** Everything solid within a square and a bit of here. */
export const near = (x: number, z: number) => cellAt(slot(x), slot(z));
function put(x0: number, x1: number, z0: number, z1: number, f: (c: { b: Block[]; p: Post[] }) => void) { for (let i = slot(x0 - 1.2); i <= slot(x1 + 1.2); i++) for (let j = slot(z0 - 1.2); j <= slot(z1 + 1.2); j++) { const c = cellAt(i, j); if (c !== NONE) f(c); } }
for (const b of BLOCKS) put(b.x0, b.x1, b.z0, b.z1, (c) => c.b.push(b));
for (const q of POSTS) put(q.x - q.r, q.x + q.r, q.z - q.r, q.z + q.r, (c) => c.p.push(q));

/** The highest thing under somebody at `y` that they could be standing on. */
export function floorAt(x: number, z: number, y: number): number {
  let h = footing(x, z); const c = near(x, z), over = y + TREAD;
  for (const b of c.b) if (b.hi <= over && b.hi > h && x > b.x0 - 0.12 && x < b.x1 + 0.12 && z > b.z0 - 0.12 && z < b.z1 + 0.12) h = b.hi;
  for (const q of c.p) if (q.hi <= over && q.hi > h && Math.hypot(x - q.x, z - q.z) < q.r + 0.1) h = q.hi;
  return h;
}
/** The lowest ceiling above somebody. */
export function roofAt(x: number, z: number, y: number): number { let h = 1e3; for (const b of near(x, z).b) if (b.lo >= y && b.lo < h && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) h = b.lo; return h; }

/** Something that was built and can be knocked down again. */
export interface Lump { x: number; z: number; y: number; r: number; tall: number }
export interface Mover { x: number; y: number; z: number; vx: number; vy: number; vz: number; ground: boolean }

/** Push a body out of whatever it has walked into, apart from anything it can step on to or is under. Returns how it was pushed, for climbing. */
export function settle(o: { x: number; y: number; z: number }, r: number, tall: number, lumps: Lump[] = []): [number, number] | null {
  let hx = 0, hz = 0, hit = false; const over = o.y + TREAD, top = o.y + tall;
  for (let pass = 0; pass < 2; pass++) {
    const c = near(o.x, o.z);
    for (const b of c.b) {
      if (b.hi <= over || b.lo >= top) continue;
      const cx = clamp(o.x, b.x0, b.x1), cz = clamp(o.z, b.z0, b.z1), dx = o.x - cx, dz = o.z - cz, d = Math.hypot(dx, dz); if (d >= r) continue; hit = true;
      if (d > 1e-6) { o.x = cx + (dx / d) * r; o.z = cz + (dz / d) * r; hx += dx / d; hz += dz / d; continue; }
      // Right inside: leave by the nearest wall.
      const a = o.x - b.x0, e = b.x1 - o.x, f = o.z - b.z0, g = b.z1 - o.z, m = Math.min(a, e, f, g);
      if (m === a) { o.x = b.x0 - r; hx--; } else if (m === e) { o.x = b.x1 + r; hx++; } else if (m === f) { o.z = b.z0 - r; hz--; } else { o.z = b.z1 + r; hz++; }
    }
    for (const q of c.p) {
      if (q.hi <= over || q.lo >= top) continue; const dx = o.x - q.x, dz = o.z - q.z, d = Math.hypot(dx, dz), m = r + q.r; if (d >= m) continue; hit = true;
      if (d > 1e-6) { o.x = q.x + (dx / d) * m; o.z = q.z + (dz / d) * m; hx += dx / d; hz += dz / d; } else o.x = q.x + m;
    }
    for (const q of lumps) { if (q.y + q.tall <= over || q.y >= top) continue; const dx = o.x - q.x, dz = o.z - q.z, d = Math.hypot(dx, dz), m = r + q.r; if (d < m && d > 1e-6) { hit = true; o.x = q.x + (dx / d) * m; o.z = q.z + (dz / d) * m; hx += dx / d; hz += dz / d; } }
  }
  const out = beyond(o.x, o.z); if (out > 0) { const sx = Math.max(Math.abs(o.x) - FIELD.x, 0) * Math.sign(o.x), sz = Math.max(Math.abs(o.z) - FIELD.z, 0) * Math.sign(o.z), l = Math.hypot(sx, sz) || 1; o.x -= (sx / l) * out; o.z -= (sz / l) * out; }
  return hit ? [hx, hz] : null;
}

/** What a mover is like. `climb` is metres a second up a wall, `fly` keeps it off the ground without falling hard. */
export interface Frame { r: number; tall: number; climb?: number; fly?: boolean }
export const GRAVITY = 17;
/** Move somebody one step by their own speed. Returns how fast they were falling if they have just landed, or 0. `cling` is whether they are pushing on. */
export function drift(o: Mover, f: Frame, lumps: Lump[], push: [number, number]): { landed: number; wall: [number, number] | null } {
  // Quick things are moved in parts, so that nothing is ever jumped through.
  const quick = Math.hypot(o.vx, o.vz) * STEP, parts = Math.max(1, Math.ceil(quick / (f.r * 0.8))); let wall: [number, number] | null = null;
  for (let i = 0; i < parts; i++) { o.x += (o.vx * STEP) / parts; o.z += (o.vz * STEP) / parts; const w = settle(o, f.r, f.tall, lumps); if (w) wall = w; }
  let landed = 0; const under = floorAt(o.x, o.z, o.y);
  if (f.climb && wall && (push[0] || push[1])) { const l = Math.hypot(wall[0], wall[1]) || 1; if ((push[0] * wall[0] + push[1] * wall[1]) / l < -0.35) { o.vy = Math.max(o.vy, f.climb); o.ground = false; } }
  if (o.ground && o.vy <= 0) { // Following the ground down as well as up.
    if (under >= o.y - 0.55) { o.y = under; o.vy = 0; return { landed, wall }; } o.ground = false; o.vy = 0;
  }
  o.vy -= (f.fly ? 6 : GRAVITY) * STEP; if (f.fly) o.vy = Math.max(o.vy, -3.2); o.y += o.vy * STEP;
  if (o.vy > 0) { const roof = roofAt(o.x, o.z, o.y + 0.2); if (o.y + f.tall > roof) { o.y = roof - f.tall; o.vy = 0; } }
  const rest = floorAt(o.x, o.z, o.y); if (o.y <= rest && o.vy <= 0) { landed = -o.vy; o.y = rest; o.vy = 0; o.ground = true; } else o.ground = false;
  return { landed, wall };
}

/** Whether somebody could stand here, at the height of the ground. */
export function clear(x: number, z: number, r: number, tall = 1.8): boolean {
  if (beyond(x, z) > -1) return false; const y = floorAt(x, z, footing(x, z)), c = near(x, z);
  return !c.b.some((b) => b.hi > y + TREAD && b.lo < y + tall && Math.hypot(x - clamp(x, b.x0, b.x1), z - clamp(z, b.z0, b.z1)) < r) && !c.p.some((q) => q.hi > y + TREAD && q.lo < y + tall && Math.hypot(x - q.x, z - q.z) < r + q.r);
}

/** How far a straight line gets before it meets something that never moves. The direction must be one long. */
export function ray(x: number, y: number, z: number, dx: number, dy: number, dz: number, far: number, sees = false): number {
  let best = far, seen = 0;
  // The ground, in strides that shorten as it comes close.
  for (let t = 0; t < best; ) { const h = y + dy * t - ground(x + dx * t, z + dz * t); if (h < 0) { best = Math.max(0, t - 0.4); break; } t += clamp(h * 0.7, 0.5, 6); }
  const flat = Math.hypot(dx, dz); if (flat < 1e-5) { for (const b of near(x, z).b) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) { const t = ((dy > 0 ? b.lo : b.hi) - y) / dy; if (t > 0 && t < best) best = t; } return best; }
  // Then every square it passes through, in order.
  let i = slot(x), j = slot(z); const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, edge = (n: number, s: number) => (n - 1 + (s > 0 ? 1 : 0)) * CELL - HALF;
  let ti = dx ? (edge(i, si) - x) / dx : 1e9, tj = dz ? (edge(j, sj) - z) / dz : 1e9; const di = dx ? CELL / Math.abs(dx) : 1e9, dj = dz ? CELL / Math.abs(dz) : 1e9;
  for (; seen < best; ) {
    const c = cellAt(i, j);
    for (const b of c.b) {
      if ((sees && b.thin) || (b.thin && !sees)) continue; let t0 = 0, t1 = best;
      if (Math.abs(dx) > 1e-9) { const p = (b.x0 - x) / dx, q = (b.x1 - x) / dx; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); } else if (x < b.x0 || x > b.x1) continue;
      if (Math.abs(dz) > 1e-9) { const p = (b.z0 - z) / dz, q = (b.z1 - z) / dz; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); } else if (z < b.z0 || z > b.z1) continue;
      if (Math.abs(dy) > 1e-9) { const p = (b.lo - y) / dy, q = (b.hi - y) / dy; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); } else if (y < b.lo || y > b.hi) continue;
      if (t0 < t1) best = t0;
    }
    for (const q of c.p) {
      const ox = q.x - x, oz = q.z - z, m = (ox * dx + oz * dz) / (flat * flat), px = ox - dx * m, pz = oz - dz * m, d2 = px * px + pz * pz; if (d2 > q.r * q.r) continue; const t = Math.max(0, m - Math.sqrt(q.r * q.r - d2) / flat); if (t >= best || m < 0) continue; const h = y + dy * t; if (h < q.hi && h > q.lo) best = t;
    }
    if (ti < tj) { seen = ti; ti += di; i += si; } else { seen = tj; tj += dj; j += sj; }
    if (i < 0 || j < 0 || i >= ACROSS || j >= ACROSS) break;
  }
  return best;
}
export interface Point { x: number; y: number; z: number }
/** Nothing solid between two points. */
export function open(a: Point, b: Point): boolean { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz); return d < 0.05 || ray(a.x, a.y, a.z, dx / d, dy / d, dz / d, d, true) >= d - 0.05; }
