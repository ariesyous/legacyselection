/** Paints how far the Seam has grown, and what one side can see, into the little picture the shaders read. */
import type { World } from '../sim/types';
import { HALF } from '../sim/map';
import { MAPPED } from './view';

const CELL = (HALF * 2) / MAPPED, soft = new Float32Array(MAPPED * MAPPED);
export function cover(w: World, side: 0 | 1 | null, into: Uint8Array, dt: number) {
  const n = MAPPED, grow = new Float32Array(n * n), seen = new Uint8Array(n * n), each = (x: number, z: number, r: number, put: (i: number, d: number) => void) => { const x0 = Math.max(0, Math.floor((x - r) / CELL + n / 2)), x1 = Math.min(n - 1, Math.ceil((x + r) / CELL + n / 2)), z0 = Math.max(0, Math.floor((z - r) / CELL + n / 2)), z1 = Math.min(n - 1, Math.ceil((z + r) / CELL + n / 2)); for (let b = z0; b <= z1; b++) for (let a = x0; a <= x1; a++) { const d = Math.hypot((a + 0.5 - n / 2) * CELL - x, (b + 0.5 - n / 2) * CELL - z); if (d < r) put(b * n + a, d); } };
  for (const s of w.built) if (s.team === 1 && s.done >= 1) each(s.x, s.z, s.reach + 5, (i, d) => { grow[i] = Math.max(grow[i], Math.min(1, 0.5 + (s.reach - d) / 9)); });
  if (side !== null) { for (const f of w.fighters) if (f.team === side && !f.dead) each(f.x, f.z, f.team ? 34 : 40, (i) => { seen[i] = 1; }); for (const s of w.built) if (s.team === side && s.done >= 1) each(s.x, s.z, 24, (i) => { seen[i] = 1; }); for (const c of w.clouds) if (c.kind === 'scan' && c.team === side) each(c.x, c.z, c.r, (i) => { seen[i] = 1; }); if (side === 1) for (let i = 0; i < n * n; i++) if (grow[i] >= 0.5) seen[i] = 1; }
  const k = 1 - Math.exp(-dt * 5); for (let i = 0; i < n * n; i++) { soft[i] += ((side === null ? 1 : seen[i]) - soft[i]) * k; into[i * 4] = grow[i] * 255; into[i * 4 + 1] = soft[i] * 255; into[i * 4 + 3] = 255; }
}
