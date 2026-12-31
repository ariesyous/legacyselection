import { describe, expect, it } from 'vitest';
import { clear, drift, floorAt, ray } from '../src/sim/bodies';
import { BUILDINGS, footing, ground, PLACES, turned, TREES, wading } from '../src/sim/map';
import { ROLES } from '../src/sim/tuning';
import { costAt, distance, heading, route } from '../src/sim/paths';

describe('the valley', () => {
  it('has eleven places, five of which can hold a base, laid out fairly', () => {
    expect(PLACES.length).toBe(11); expect(PLACES.filter((p) => p.base).length).toBe(5);
    for (const p of PLACES) expect(PLACES.some((q) => Math.hypot(q.x + p.x, q.z + p.z) < 12)).toBe(true);
    expect(TREES.length).toBeGreaterThan(400);
  });
  it('has room for a base and a pump where they go, and a breaker you can reach', () => {
    for (const p of PLACES) { expect(clear(p.well[0], p.well[1], 1.5), p.id + ' well').toBe(true); if (p.base) expect(clear(p.base[0], p.base[1], 3.6), p.id + ' base').toBe(true); expect([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => clear(p.breaker[0] + a * 1.3, p.breaker[1] + b * 1.3, 0.4)), p.id + ' breaker').toBe(true); }
  });
  it('can be walked from any place to any other, and it is about as far for both sides', () => {
    PLACES.forEach((p, i) => { for (const q of PLACES) { const d = distance(i, q.well[0], q.well[1]); expect(d, `${q.id} to ${p.id}`).toBeLessThan(480); } });
    const [school, pit] = ['school', 'pit'].map((id) => PLACES.findIndex((p) => p.id === id)); for (const p of PLACES) { const o = PLACES.find((q) => Math.hypot(q.x + p.x, q.z + p.z) < 12)!, a = distance(school, p.x, p.z), b = distance(pit, o.x, o.z); expect(Math.abs(a - b), p.id).toBeLessThan(55); }
  });
  it('is small enough that nobody spends the match running', () => {
    const bases = PLACES.map((p, i) => ({ p, i })).filter((q) => q.p.base), secs = (a: number, b: number) => distance(a, PLACES[b].x, PLACES[b].z) / ROLES.rifle.run;
    for (const a of bases) { const s = bases.filter((b) => b !== a).map((b) => secs(b.i, a.i)); expect(Math.min(...s), a.p.id).toBeGreaterThan(18); expect(Math.min(...s), a.p.id).toBeLessThan(32); expect(Math.max(...s), a.p.id).toBeLessThan(60); }
  });
  it('lets you into every building through a door', () => {
    for (const b of BUILDINGS) { if (b.look === 'canopy') continue; const ok = b.open.filter((o) => !o.window).some((o) => { const [u, v] = o.side === 0 ? [o.at, b.d / 2] : o.side === 2 ? [o.at, -b.d / 2] : o.side === 1 ? [b.w / 2, o.at] : [-b.w / 2, o.at], k = 1 + 1.2 / Math.hypot(u, v), out = turned(b, u * k + (o.side % 2 ? 0 : 0), v * k), way = route(out[0], out[1], b.x, b.z, [], false, 4000); return !!way && Math.hypot(way.at(-1)![0] - b.x, way.at(-1)![1] - b.z) < 4; }); expect(ok, `${b.name} at ${b.x},${b.z}`).toBe(true); }
  });
  it('lets you cross the creek on a bridge without getting wet', () => { expect(wading(-54, 60)).toBe(true); let x = -30, z = 24; const market = PLACES.findIndex((p) => p.id === 'market'); let wet = 0; for (let i = 0; i < 160 && Math.hypot(x - PLACES[market].x, z - PLACES[market].z) > 8; i++) { const h = heading(market, x, z); if (!h) break; const l = Math.hypot(...h) || 1; x += h[0] / l; z += h[1] / l; if (wading(x, z)) wet++; } expect(wet).toBe(0); expect(Math.hypot(x - PLACES[market].x, z - PLACES[market].z)).toBeLessThan(30); });
});
describe('bodies', () => {
  const body = (x: number, z: number, y = footing(x, z)) => ({ x, y, z, vx: 0, vy: 0, vz: 0, ground: true });
  it('stop at walls, stand on roofs, and climb if they can', () => {
    const b = BUILDINGS.find((q) => q.name === 'The gym')!, front = turned(b, 0, b.d / 2 + 3), o = body(...front), way = turned(b, 0, 0), l = Math.hypot(way[0] - o.x, way[1] - o.z), d: [number, number] = [(way[0] - o.x) / l, (way[1] - o.z) / l];
    for (let i = 0; i < 120; i++) { o.vx = d[0] * 5; o.vz = d[1] * 5; drift(o, { r: 0.35, tall: 1.8 }, [], d); } expect(Math.hypot(o.x - b.x, o.z - b.z)).toBeGreaterThan(b.d / 2);
    const c = body(...front); for (let i = 0; i < 220; i++) { c.vx = d[0] * 6; c.vz = d[1] * 6; drift(c, { r: 0.35, tall: 0.8, climb: 5 }, [], d); if (c.y > b.y + b.h && Math.hypot(c.x - b.x, c.z - b.z) < 4) break; } expect(c.y).toBeGreaterThan(b.y + b.h);
  });
  it('fall and land', () => { const o = body(0, 0, ground(0, 0) + 10); o.ground = false; let hit = 0; for (let i = 0; i < 200; i++) hit = Math.max(hit, drift(o, { r: 0.35, tall: 1.8 }, [], [0, 0]).landed); expect(hit).toBeGreaterThan(12); expect(o.y).toBeCloseTo(floorAt(0, 0, o.y), 3); });
  it('rays stop at walls and at the ground, and pass through open windows', () => {
    const b = BUILDINGS.find((q) => q.name === 'The gym')!, w = b.open.find((o) => o.window)!, go = (u: number, y: number) => { const a = turned(b, u, -b.d / 2 - 4), t = turned(b, u, 0), l = Math.hypot(t[0] - a[0], t[1] - a[1]); return ray(a[0], b.y + y, a[1], (t[0] - a[0]) / l, 0, (t[1] - a[1]) / l, l); };
    expect(go(w.at + 4, 1.5)).toBeLessThan(5); expect(go(w.at, 1.6)).toBeGreaterThan(9); expect(ray(0, ground(0, 0) + 5, 0, 0, -1, 0, 50)).toBeLessThan(6);
  });
  it('a path goes round a structure that has been put in the way', () => { const way = route(-7, 25, 7, 25, [{ x: 0, z: 25, y: 0, r: 3, tall: 3 }])!; expect(way).toBeTruthy(); expect(costAt(0, 25)).toBeGreaterThan(0); let px = -7, pz = 25; for (const [x, z] of way) { for (let t = 0; t <= 1; t += 0.05) expect(Math.hypot(px + (x - px) * t, pz + (z - pz) * t - 25)).toBeGreaterThan(2.7); px = x; pz = z; } });
});
