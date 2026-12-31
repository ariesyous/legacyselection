import { describe, expect, it } from 'vitest';
import { able, become, buy, sit, stand } from '../src/sim/act';
import { fell, wreck } from '../src/sim/fight';
import { count, grown, infoOf, lumpsOf } from '../src/sim/land';
import { PLACES } from '../src/sim/map';
import { command, fits } from '../src/sim/orders';
import { route } from '../src/sim/paths';
import { pace, step } from '../src/sim/step';
import { ARMS, DUG, KINDS, kitOf, MATCH, ROLES } from '../src/sim/tuning';
import { type Fighter, type Input, type Kind, REST, type Role, type Team, type World } from '../src/sim/types';
import { newStructure, newWorld, outfit } from '../src/sim/world';

const fresh = (seed = 1, size = 6, team: Team | -1 = -1) => newWorld({ seed, size, level: 'normal', team });
/** An open road with two people on it and nobody else. */
function duel(mine: Role, theirs: Role, gap: number, away = false): { w: World; a: Fighter; b: Fighter; go: (n: number, i: Partial<Input>, j?: Partial<Input>) => void } {
  const w = fresh(3); w.built = w.built.filter((s) => s.kind === 'base'); w.rev++; const t = ROLES[mine].cost || mine === 'skitter' ? 1 : 0, [a, b] = [w.fighters.find((f) => f.team === t)!, w.fighters.find((f) => f.team !== t)!]; w.fighters = [a, b];
  for (const [f, r, z] of [[a, mine, 0], [b, theirs, gap]] as const) { outfit(f, r); f.dead = false; f.x = f.px = 0; f.z = f.pz = 25 + z; f.y = f.py = 60; f.yaw = f.mind.yaw = z && !away ? Math.PI : 0; f.energy = 100; f.bot = false; f.t = 0; f.was = 0; }
  const hand = (f: Fighter, i: Partial<Input>) => { f.bot = true; f.mind.i = { ...REST, ...i }; f.mind.yaw = i.yaw ?? f.yaw; f.mind.pitch = i.pitch ?? 0; f.mind.foe = 0; };
  // Bots are asked again now and then, so their answers are put back before each step.
  const go = (n: number, i: Partial<Input>, j: Partial<Input> = {}) => { for (let k = 0; k < n; k++) { hand(a, i); hand(b, j); const t0 = w.tick; w.you = a.id; step(w, { ...REST, yaw: a.yaw, pitch: 0, ...i }); expect(w.tick).toBe(t0 + 1); } }; go(1, {}); a.y = a.py; for (const f of [a, b]) { f.y = f.py = 0; f.ground = true; } go(30, {}); return { w, a, b, go };
}

describe('a match', () => {
  it('goes the same way every time from the same seed', () => { const run = () => { const w = fresh(5); for (let i = 0; i < 2400; i++) step(w); return JSON.stringify(w); }; expect(run()).toBe(run()); });
  it('goes a different way from another', () => { const run = (s: number) => { const w = fresh(s); for (let i = 0; i < 900; i++) step(w); return w.fighters.map((f) => f.x.toFixed(2)).join(); }; expect(run(5)).not.toBe(run(6)); });
  it('can be put away and picked up again', () => { const w = fresh(8); for (let i = 0; i < 600; i++) step(w); const q = JSON.parse(JSON.stringify(w)) as World; for (let i = 0; i < 600; i++) { step(w); step(q); } expect(JSON.stringify(q)).toBe(JSON.stringify(w)); });
  it('is won by destroying the last base', () => { const w = fresh(2); step(w); w.built.find((s) => s.team === 1 && s.kind === 'base')!.hp = 1; w.time = MATCH.late + 1; for (let i = 0; i < 30 && !w.over; i++) step(w); expect(w.over?.team).toBe(0); expect(w.built.some((s) => s.team === 1)).toBe(false); });
  it('starts with bases that are hard to rush, and wears them down', () => { const hurt = (time: number) => { const w = fresh(2, 12); step(w); w.time = time; const s = w.built.find((q) => q.team === 1 && q.kind === 'base')!, hp = s.hp; wreck(w, s, 100, w.fighters[0]); return hp - s.hp; }; expect(hurt(0)).toBeLessThan(15); expect(hurt(DUG.plain)).toBeCloseTo(100, 0); expect(hurt(DUG.worn)).toBeGreaterThan(200); });
  it('brings a person back in three seconds, whatever the queue and without being asked', () => {
    const w = fresh(2, 12), f = w.fighters[0]; f.bot = false; w.you = f.id; f.ready = true; for (let i = 0; i < 400; i++) step(w); expect(f.dead).toBe(false);
    for (const time of [w.time, 1300]) { w.time = time; for (const q of w.fighters) if (q.team === f.team && !q.dead) fell(w, q, null, 'claws'); w.sides[f.team].queue = 15; let n = 0; while (f.dead && n < 600) { step(w); n++; } expect(n / 60).toBeGreaterThan(2.5); expect(n / 60).toBeLessThan(3.2); expect(w.sides[f.team].queue).toBeGreaterThan(12); }
  });
  it('brings people back more slowly later on', () => { const w = fresh(2), early = pace(w, 0); w.time = MATCH.late; expect(pace(w, 0)).toBeGreaterThan(early * 2.5); });
  it('always ends, even if nobody attacks', () => { const w = fresh(2); w.fighters = []; w.time = MATCH.late; let n = 0; while (!w.over && n++ < 60 * MATCH.fade * 1.2) step(w); expect(w.over).toBeTruthy(); });
  it('has everybody up, busy and inside the valley after two minutes', () => { const w = fresh(4, 10); for (let i = 0; i < 7200; i++) step(w); for (const f of w.fighters) { expect(Math.abs(f.x)).toBeLessThan(320); expect(Math.abs(f.z)).toBeLessThan(320); expect(Number.isFinite(f.y + f.vx + f.vz + f.hp)).toBe(true); expect(f.gone).toBeGreaterThan(80); } expect(count(w, 0, 'well') + count(w, 1, 'well')).toBeGreaterThan(3); });
});
describe('soldiers', () => {
  it('hit what they aim at, and heads count for more', () => { const { b, a, go } = duel('rifle', 'mason', 12); const hp = b.hp; b.vx = 0; const d = Math.hypot(b.x - a.x, b.z - a.z); go(40, { fire: true, alt: true, yaw: Math.atan2(b.x - a.x, b.z - a.z), pitch: Math.atan2(b.y + 0.5 - a.y - 1.64, d) }); expect(b.hp).toBeLessThan(hp); expect(a.mag[0]).toBeLessThan(30); });
  it('run dry and reload', () => { const { a, go } = duel('rifle', 'mason', 60, true); a.mag[0] = 2; go(60, { fire: true, yaw: 1 }); expect(a.mag[0]).toBe(0); expect(a.reload).toBeGreaterThan(0); go(140, { yaw: 1 }); expect(a.mag[0]).toBe(30); });
  it('knock down something that leaps at them, if they are quick', () => { const { a, b, go } = duel('skitter', 'rifle', 3); b.struck = 0; b.yaw = Math.atan2(a.x - b.x, a.z - b.z); a.dash = 0.5; a.vz = 9; a.y = a.py = b.y + 0.3; a.z = a.pz = b.z - 0.9; a.x = a.px = b.x; go(1, { yaw: 0 }, { yaw: Math.PI }); expect(a.stun).toBeGreaterThan(1); expect(b.hp).toBe(ROLES.rifle.hp); });
  it('can only buy what has been researched, beside an armoury, with the points', () => { const w = fresh(1, 6, 0); for (let i = 0; i < 5; i++) step(w); const f = w.fighters.find((q) => q.team === 0 && !q.dead)!, s = w.built.find((q) => q.team === 0 && q.kind === 'base')!; f.points = 100; f.x = s.x + 4; f.z = s.z; expect(buy(w, f, 'launcher')).toMatch(/research/); w.sides[0].tech.push('launcher'); expect(buy(w, f, 'launcher')).toBe(''); expect(kitOf(f)).toContain('launcher'); expect(f.mag[kitOf(f).indexOf('launcher')]).toBe(ARMS.launcher.mag); f.x += 60; expect(buy(w, f, 'vest')).toMatch(/armoury/); });
});
describe('the Seam', () => {
  it('bites what is in front of it', () => { const { a, b, go } = duel('skitter', 'rifle', 1.4); go(30, { fire: true, yaw: Math.atan2(b.x - a.x, b.z - a.z) }, { yaw: 0 }); expect(b.hp).toBeLessThan(ROLES.rifle.hp); expect(a.kills + b.deaths).toBeGreaterThanOrEqual(0); });
  it('turns bullets aside with a Stalker’s blades', () => { const shot = (guard: boolean) => { const { a, b, go } = duel('rifle', 'stalker', 10); const yaw = Math.atan2(b.x - a.x, b.z - a.z); go(70, { fire: true, alt: true, yaw, pitch: -0.02 }, { alt: guard, yaw: yaw + Math.PI }); return ROLES.stalker.hp - b.hp; }; const open = shot(false); expect(open).toBeGreaterThan(20); expect(shot(true)).toBeLessThan(open * 0.5); });
  it('leaps, and it costs', () => { const { a, go } = duel('skitter', 'rifle', 40); const z = a.z; go(20, { alt: true, yaw: 0, pitch: 0.2 }); expect(a.energy).toBeLessThan(95); expect(a.z - z).toBeGreaterThan(2); });
  it('grows into something bigger on growth only, for points, once it has been learned', () => { const w = fresh(1, 6); for (let i = 0; i < 200; i++) step(w); const f = w.fighters.find((q) => q.team === 1 && !q.dead)!, s = w.built.find((q) => q.team === 1 && q.kind === 'base')!; outfit(f, 'skitter'); f.points = 100; f.grow = 0; f.ground = true; f.x = s.x + 6; f.z = s.z; expect(able(w, f, 'stalker')).toMatch(/research/); w.sides[1].tech.push('stalker'); f.x = 0; f.z = 0; expect(grown(w, f.x, f.z)).toBe(false); expect(become(w, f, 'stalker')).toMatch(/growth/); f.x = s.x + 6; f.z = s.z; expect(become(w, f, 'stalker')).toBe(''); expect(f.grow).toBeGreaterThan(0); expect(f.points).toBe(100 - ROLES.stalker.cost); });
});
describe('commanders', () => {
  const ready = () => { const w = fresh(1); for (let i = 0; i < 5; i++) step(w); w.sides[0].supply = w.sides[1].supply = 400; return w; };
  const spot = (w: World, t: Team, k: Kind): [number, number] | null => { const b = w.built.find((s) => s.team === t && s.kind === 'base')!; for (let r = 5; r < 24; r++) for (let a = 0; a < 24; a++) { const x = b.x + Math.sin(a * 0.262) * r, z = b.z + Math.cos(a * 0.262) * r; if (!fits(w, t, k, x, z)) return [x, z]; } return null; };
  it('are told why when something cannot be done, and are not charged for it', () => {
    const w = ready(), at = spot(w, 0, 'tech')!; w.sides[0].supply = 3; expect(command(w, 0, { do: 'place', kind: 'tech', x: at[0], z: at[1] })).toMatch(/Costs/); expect(w.sides[0].supply).toBe(3); w.sides[0].supply = 400;
    const p = w.built.find((s) => s.team === 0)!.place; w.ground[p].power = -1; expect(command(w, 0, { do: 'place', kind: 'tech', x: at[0], z: at[1] })).toMatch(/power/); w.ground[p].power = 400; expect(command(w, 0, { do: 'study', tech: 'arms1' })).toMatch(/armoury/); expect(command(w, 0, { do: 'study', tech: 'stalker' })).toMatch(/side/); const h = w.built.find((s) => s.team === 1 && s.kind === 'base')!; w.ground[h.place].power = 400; expect(command(w, 0, { do: 'place', kind: 'guard', x: h.x + 9, z: h.z })).toMatch(/Growth|room|Too|steep/); expect(command(w, 1, { do: 'place', kind: 'guard', x: 0, z: 25 })).not.toBe('');
    expect(command(w, 0, { do: 'place', kind: 'tech', x: at[0], z: at[1] })).toBe(''); expect(w.sides[0].supply).toBe(400 - KINDS[0].tech.cost); expect(w.built.some((s) => s.kind === 'tech' && s.done === 0)).toBe(true);
  });
  it('can never close off a way through, whatever they build', () => {
    const w = ready(); for (const g of w.ground) g.power = 400; for (const p of PLACES) for (let n = 0, k = 0; k < 260 && n < 9; k++) { const x = p.x + Math.sin(k * 2.4) * (3 + k * 0.1), z = p.z + Math.cos(k * 2.4) * (3 + k * 0.1), kind = (['spawn', 'guard', 'tech'] as const)[k % 3]; if (!fits(w, 0, kind, x, z)) { newStructure(w, 0, kind, x, z, PLACES.indexOf(p), 1); w.rev++; n++; } }
    expect(w.built.length).toBeGreaterThan(70); const lumps = lumpsOf(w); for (const p of PLACES) for (const s of w.built) if (s.place === PLACES.indexOf(p)) { const a = s.x + infoOf(s).r + 1.1; expect(route(a, s.z, p.breaker[0] + 1.6, p.breaker[1], lumps, false, 60000) ?? route(s.x - infoOf(s).r - 1.1, s.z, p.breaker[0] - 1.6, p.breaker[1], lumps, false, 60000), `${s.kind} at ${p.id}`).toBeTruthy(); }
  }, 60000);
  it('give orders that are followed', () => { const w = ready(); const f = w.fighters.find((q) => q.team === 0 && !q.dead)!; const x = f.x + 20, z = f.z + 6; expect(command(w, 0, { do: 'order', who: [f.id], duty: 'move', x, z })).toBe(''); const d = Math.hypot(f.x - x, f.z - z); for (let i = 0; i < 360; i++) step(w); expect(Math.hypot(f.x - x, f.z - z)).toBeLessThan(d * 0.5); expect(command(w, 1, { do: 'order', who: [f.id], duty: 'move', x, z })).toMatch(/Nobody/); });
  it('can sit down and get up, and the bot takes over in between', () => { const w = fresh(1, 6, 0); for (let i = 0; i < 5; i++) step(w); const f = w.fighters[0]; f.dead = false; expect(sit(w, f)).toBe(true); expect(w.sides[0].boss).toBe(f.id); stand(w, f); expect(w.sides[0].boss).toBe(0); expect(f.seat).toBe(false); });
});
