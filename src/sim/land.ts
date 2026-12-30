/** Who holds the ground: growth, power, and what is standing on it. */
import type { Lump } from './bodies';
import { nearestPlace, PLACES } from './map';
import { KINDS } from './tuning';
import type { Fighter, Kind, Structure, Team, World } from './types';

/** Whether the Seam has grown over this spot. */
export const grown = (w: World, x: number, z: number): boolean => { for (const s of w.built) if (s.team === 1 && s.done >= 1 && Math.hypot(s.x - x, s.z - z) < s.reach) return true; return false; };
/** Whether a structure is doing its job. Company work needs its breaker, apart from what brought its own battery. */
export const working = (w: World, s: Structure): boolean => s.done >= 1 && (s.team === 1 || s.kind === 'base' || s.kind === 'forward' || w.ground[s.place].power > 0);
export const count = (w: World, team: Team, kind: Kind, only = true) => { let n = 0; for (const s of w.built) if (s.team === team && s.kind === kind && (!only || working(w, s))) n++; return n; };
export const infoOf = (s: Structure) => KINDS[s.team][s.kind];
export const alive = (f: Fighter) => !f.dead && !f.seat;
/** Which place somebody is standing in, or -1 out on the road. */
export const placeAt = (x: number, z: number) => { const i = nearestPlace(x, z), p = PLACES[i]; return Math.hypot(p.x - x, p.z - z) < p.edge ? i : -1; };

const lists = new WeakMap<World, { rev: number; all: Lump[] }>();
/** Structures as things to bump into. Made again only when one comes or goes. You can walk straight over a burrow. */
export function lumpsOf(w: World): Lump[] {
  const had = lists.get(w); if (had && had.rev === w.rev) return had.all;
  const all = w.built.filter((s) => !(s.team === 1 && s.kind === 'forward')).map((s) => ({ x: s.x, z: s.z, y: s.y, r: infoOf(s).r, tall: infoOf(s).tall })); lists.set(w, { rev: w.rev, all }); return all;
}
/** Smoke between two points. */
export function smoky(w: World, ax: number, az: number, bx: number, bz: number): boolean {
  for (const c of w.clouds) { if (c.kind !== 'smoke') continue; const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((c.x - ax) * dx + (c.z - az) * dz) / l)); if (Math.hypot(ax + dx * t - c.x, az + dz * t - c.z) < c.r * 0.75) return true; } return false;
}
