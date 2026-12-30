/** What a side wants: who should be what, who should go where, and, when nobody human is in the chair, what to build. */
import { become, buy, store } from '../act';
import { alive, count, grown, infoOf, placeAt, working } from '../land';
import { nearestPlace, PLACES } from '../map';
import { command, fits } from '../orders';
import { distance } from '../paths';
import { nextRandom, range } from '../rng';
import { BREAKER, KINDS, MATCH, PERKS, ROLES, TECHS } from '../tuning';
import { type Duty, type Fighter, type Kind, other, type Role, type Soldier, type Structure, type Team, type Tech, type World } from '../types';

interface Goal { duty: Duty; x: number; z: number; target: number; place: number; worth: number; want: number; have: number; hands: boolean }
const homeOf = (w: World, t: Team): Structure | undefined => w.built.filter((s) => s.team === t && s.kind === 'base').sort((a, b) => b.done - a.done || a.born - b.born)[0];
/** How far a place is to walk to from a side's nearest base. */
export const reachOf = (w: World, t: Team, i: number) => { let d = 1e9; for (const s of w.built) if (s.team === t && s.kind === 'base') d = Math.min(d, distance(i, s.x, s.z)); return d; };
const strength = (w: World, t: Team) => { let n = 0; for (const f of w.fighters) if (f.team === t && alive(f)) n += f.team ? 1 + ROLES[f.role].cost / 14 : 1.55 + (f.armour > 0 ? 0.3 : 0) + (f.perks.includes('launcher') ? 0.5 : 0); return n * (1 + w.sides[t].tech.filter((q) => /arms|hide/.test(q)).length * 0.08); };

function goals(w: World, t: Team): Goal[] {
  const out: Goal[] = [], e = other(t), add = (duty: Duty, x: number, z: number, place: number, worth: number, want: number, target = 0, hands = false) => out.push({ duty, x, z, target, place, worth, want, have: 0, hands }); const mine = count(w, t, 'well', false), theirs = count(w, e, 'well', false), size = w.fighters.filter((f) => f.team === t).length;
  for (const s of w.built) {
    if (s.team === t) { const hot = s.hurt < 9 && w.fighters.some((f) => f.team === e && alive(f) && Math.hypot(f.x - s.x, f.z - s.z) < 45); if (hot) add('defend', s.x, s.z, s.place, s.kind === 'base' ? 24 : s.kind === 'guard' ? 6 : 10, s.kind === 'base' ? size * 0.7 : 4, s.id); if (s.done < 1) add('build', s.x, s.z, s.place, s.kind === 'base' ? 11 : 9, t ? 1 : 2, s.id, true); else if (s.hp < infoOf(s).hp * 0.7 && (s.kind !== 'base' || w.time < MATCH.mend)) add('build', s.x, s.z, s.place, 5, 1, s.id, true); }
    else if (s.seen[t]) { if (s.kind === 'well') add('attack', s.x, s.z, s.place, 7.5, 4, s.id); else if (s.kind === 'forward') add('attack', s.x, s.z, s.place, 7, 3, s.id); else if (s.kind !== 'base') add('attack', s.x, s.z, s.place, 4.5, 3, s.id); }
  }
  // The other side's base is worth more the better things are going, and in the end it is all there is.
  const edge = strength(w, t) / Math.max(1, strength(w, e)), press = (mine - theirs) * 1.1 + (edge - 1) * 5 + Math.max(0, w.time - 480) / 100 - Math.max(0, 420 - w.time) / 25 + Math.max(0, w.time - 1000) / 60; for (const s of w.built) if (s.team === e && s.kind === 'base') { const weak = 1 - s.hp / infoOf(s).hp; add('attack', s.x, s.z, s.place, Math.max(0, 2 + press + weak * 12), press > 3 || weak > 0.25 ? size * 0.75 : 2, s.id); }
  PLACES.forEach((p, i) => {
    const held = w.built.some((s) => s.kind === 'well' && s.place === i), near = reachOf(w, t, i), far = reachOf(w, e, i), ours = w.built.some((s) => s.team === t && s.place === i);
    if (!held) add('capture', p.well[0], p.well[1], i, 6.5 + (near < far ? 2 : 0), 2); else if (ours && Math.abs(near - far) < 160) add('defend', p.well[0], p.well[1], i, 3.2, 1);
    if (t === 0 && w.ground[i].power <= 0 && !grown(w, p.breaker[0], p.breaker[1]) && (near < far + 120 || ours)) add('power', p.breaker[0], p.breaker[1], i, ours ? 9 : 6, 1, 0, true); if (t === 1 && w.ground[i].power > 0 && w.built.some((s) => s.team === 0 && s.place === i && s.kind !== 'base')) add('raid', p.breaker[0], p.breaker[1], i, 6, 2);
  });
  return out;
}
const over = (w: World, f: Fighter): boolean => {
  const o = f.mind.order!; if (o.target) { const s = w.built.find((q) => q.id === o.target); if (!s) return true; if (o.duty === 'build' && s.done >= 1 && s.hp >= infoOf(s).hp * 0.98) return true; if (o.duty === 'defend' && !o.hand && s.hurt > 14) return true; }
  if (o.duty === 'power') return w.ground[o.place]?.power > BREAKER.hp * 0.9; if (o.duty === 'raid') return w.ground[o.place]?.power <= 0; if (o.hand) return (o.duty === 'move' || o.duty === 'attack') && !o.target && Math.hypot(o.x - f.x, o.z - f.z) < 5 && f.mind.since > 25; return false;
};
function assign(w: World, t: Team) {
  // A person is given the same suggestions as everyone else, and is free to ignore them.
  const list = goals(w, t), mine = w.fighters.filter((f) => f.team === t && !f.dead && !f.seat);
  for (const f of mine) { const o = f.mind.order; f.mind.since++; if (o && (over(w, f) || (!o.hand && f.mind.since > (f.bot ? 16 : 45)))) f.mind.order = null; }
  for (const f of mine) { const o = f.mind.order; if (o && !o.hand) { const g = list.find((q) => q.duty === o.duty && q.target === o.target && q.place === o.place); if (g) g.have++; else f.mind.order = null; } }
  for (const f of mine) {
    if (f.mind.order) continue; const hands = f.role === 'engineer' || f.role === 'mason'; let best: Goal | null = null, top = -1e9;
    for (const g of list) {
      if (g.hands && t === 1 && !hands) continue; const d = g.place >= 0 ? distance(g.place, f.x, f.z) : Math.hypot(g.x - f.x, g.z - f.z); let s = g.worth * (g.have < g.want ? 1 : 0.35 / (1 + g.have - g.want)) - d / 62;
      if (g.hands) s += hands ? 7 : g.have ? -6 : -1.5; else if (hands) s -= g.duty === 'attack' ? 4 : 1.5; if (f.role === 'brute' || f.role === 'breach') s += g.duty === 'attack' ? 2 : 0; if (f.role === 'marks') s += g.duty === 'defend' ? 1.5 : 0; if (f.role === 'medic') s += g.have > 1 ? 2 : -1; if (g.duty === 'attack' && g.have > 0 && g.have < g.want) s += 1.4; s += ((f.id * 31 + (w.tick / 60 | 0) * 7) % 10) * 0.14; if (s > top) { top = s; best = g; }
    }
    if (best) { best.have++; f.mind.order = { duty: best.duty, x: best.x, z: best.z, target: best.target, place: best.place, hand: false }; f.mind.since = 0; f.mind.way = []; }
  }
}

/** What a bot comes back as, and what it spends its points on. */
function careers(w: World, t: Team) {
  const all = w.fighters.filter((f) => f.team === t), size = all.length, tech = w.sides[t].tech, have: Partial<Record<Role, number>> = {}; for (const f of all) { const r = f.dead || f.grow > 0 ? f.next : f.role; have[r] = (have[r] ?? 0) + 1; }
  if (t === 0) {
    const want: Record<Soldier, number> = { rifle: 0.3, breach: 0.16, gunner: 0.11, marks: 0.1, medic: 0.14, engineer: w.time < 200 ? 0.25 : 0.18 };
    for (const f of all) {
      if (!f.bot) continue; if (f.dead && f.t < 0.99 + 1 && f.t >= 0.9) { let best: Soldier = 'rifle', gap = -1e9; for (const r of Object.keys(want) as Soldier[]) { const n = (have[r] ?? 0) - (f.next === r ? 1 : 0), g = want[r] * size - n + nextRandom(w) * 0.7; if (g > gap) { gap = g; best = r; } } have[f.next] = (have[f.next] ?? 1) - 1; f.next = best; have[best] = (have[best] ?? 0) + 1; }
      // Come back at whichever door is nearest the trouble.
      if (f.dead) f.spawn = door(w, t, f); else if (!f.mind.foe && store(w, f)) { if (f.points > 40 && tech.includes('launcher') && !f.perks.includes('launcher') && f.role !== 'engineer' && f.role !== 'marks') buy(w, f, 'launcher'); else if (f.points > PERKS.vest.cost + 4 && f.armour <= 0) buy(w, f, 'vest'); else if (f.points > 55 && tech.includes('jump') && !f.perks.includes('jump') && f.role === 'breach') buy(w, f, 'jump'); }
    } return;
  }
  for (const f of all) {
    if (!f.bot) continue; if (f.dead) f.spawn = door(w, t, f); const n = (r: Role) => (have[r] ?? 0) / size, can = (r: Role) => f.points >= ROLES[r].cost && (!ROLES[r].needs || tech.includes(ROLES[r].needs!)); let want: Role = 'skitter';
    if (can('mason') && n('mason') < (w.time < 90 ? 0.17 : 0.13)) want = 'mason'; else if (can('brute') && n('brute') < 0.2) want = 'brute'; else if (can('stalker') && n('stalker') < 0.42 && !(tech.includes('brute') && n('brute') < 0.1 && f.points > 44 && f.id % 3 === 0)) want = 'stalker'; else if (can('kite') && n('kite') < 0.17 && (f.id % 4 === 1 || !tech.includes('stalker'))) want = 'kite';
    if (f.dead) { if (f.next !== want) { have[f.next] = (have[f.next] ?? 1) - 1; f.next = want; have[want] = (have[want] ?? 0) + 1; } }
    else if (f.role === 'skitter' && want !== 'skitter' && f.grow <= 0 && !f.mind.foe && f.hurt > 4 && grown(w, f.x, f.z) && !become(w, f, want)) have[want] = (have[want] ?? 0) + 1;
  }
}
function door(w: World, t: Team, f: Fighter): number {
  let hot: { x: number; z: number } | null = null; for (const s of w.built) if (s.team === t && s.hurt < 8) { hot = s; if (s.kind === 'base') break; } const e = w.built.find((s) => s.team !== t && s.kind === 'base'), to = hot ?? (f.id % 3 ? e : null); if (!to) return 0; let best = 0, far = 1e9; for (const s of w.built) if (s.team === t && (s.kind === 'base' || s.kind === 'forward' || s.kind === 'spawn') && working(w, s)) { const d = Math.hypot(s.x - to.x, s.z - to.z); if (d < far) { far = d; best = s.id; } } return best;
}

/** Somewhere at a place for something to stand, or nothing if a couple of dozen tries find nowhere. */
export function room(w: World, t: Team, kind: Kind, place: number, x: number, z: number, wide: number): [number, number] | null { for (let n = 0; n < 22; n++) { const a = nextRandom(w) * 6.283, r = 4 + nextRandom(w) * wide, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (nearestPlace(px, pz) === place && !fits(w, t, kind, px, pz)) return [px, pz]; } return null; }
const STUDY: Record<Team, Tech[]> = { 0: ['arms1', 'hide1', 'launcher', 'arms2', 'hide2', 'jump', 'mines', 'arms3', 'hide3'], 1: ['stalker', 'hide1', 'arms1', 'brute', 'mend', 'hide2', 'arms2', 'hide3', 'arms3'] };
/** The bot in the chair. Spends on the first thing on its list that it needs and can afford, and otherwise saves. */
function rule(w: World, t: Team) {
  const side = w.sides[t], home = homeOf(w, t); if (!home) return; const e = other(t), cost = (k: Kind) => KINDS[t][k].cost, wells = count(w, t, 'well'), young = w.built.filter((s) => s.team === t && s.done < 1), n = (k: Kind) => count(w, t, k, false), safe = (i: number) => !w.fighters.some((f) => f.team === e && alive(f) && w.time - f.seen[t] < 6 && Math.hypot(f.x - PLACES[i].x, f.z - PLACES[i].z) < 40);
  // Help for those who are in it now.
  if (side.supply > 14) { const hurt = w.fighters.find((f) => f.team === t && alive(f) && f.hurt < 3 && f.hp < ROLES[f.role].hp * 0.45 && f.hp > 0 && (t === 0 || ROLES[f.role].cost > 20)); if (hurt && nextRandom(w) < 0.55) command(w, t, { do: 'drop', what: t ? 'bloom' : 'med', x: hurt.x, z: hurt.z }); const dry = t === 0 ? w.fighters.find((f) => f.team === 0 && alive(f) && f.spare[0] < 20 && f.role !== 'engineer') : null; if (dry && nextRandom(w) < 0.4) command(w, t, { do: 'drop', what: 'ammo', x: dry.x, z: dry.z }); }
  const put = (k: Kind, i: number, x = PLACES[i].x, z = PLACES[i].z, wide = 26): boolean => { if (side.supply < cost(k)) return true; const at = room(w, t, k, i, x, z, wide); if (!at) return false; return !command(w, t, { do: 'place', kind: k, x: at[0], z: at[1] }); };
  // Another base, if the last one is failing or there is plenty to spare.
  const bases = n('base'), frail = home.hp < infoOf(home).hp * 0.5; if ((side.supply > (frail ? 62 : 150)) && bases < 3) { const site = PLACES.map((_, i) => i).filter((i) => PLACES[i].base && !w.built.some((s) => s.kind === 'base' && s.place === i) && (t === 1 || w.ground[i].power > 0) && reachOf(w, t, i) < reachOf(w, e, i) * 1.2 && safe(i)).sort((a, b) => reachOf(w, t, a) - reachOf(w, t, b))[0]; if (site !== undefined && !command(w, t, { do: 'place', kind: 'base', x: PLACES[site].base![0], z: PLACES[site].base![1] })) return; }
  if (wells >= 2 && n('tech') < 1 && put('tech', home.place, home.x, home.z, 22)) return;
  if (young.filter((s) => s.kind === 'well').length < 2) { const free = PLACES.map((_, i) => i).filter((i) => !w.built.some((s) => s.kind === 'well' && s.place === i) && (t === 1 || w.ground[i].power > 0) && safe(i)).sort((a, b) => reachOf(w, t, a) - reachOf(w, e, a) * 0.35 - (reachOf(w, t, b) - reachOf(w, e, b) * 0.35)); for (const i of free) if (reachOf(w, t, i) < reachOf(w, e, i) * 1.5 || w.fighters.some((f) => f.team === t && alive(f) && placeAt(f.x, f.z) === i)) { if (side.supply < cost('well')) return; if (!command(w, t, { do: 'place', kind: 'well', x: PLACES[i].well[0], z: PLACES[i].well[1] })) return; } }
  if (!side.study && count(w, t, 'tech')) { const next = STUDY[t].find((q) => !side.tech.includes(q) && (!TECHS[q].needs || side.tech.includes(TECHS[q].needs!))); if (next) { if (side.supply >= TECHS[next].cost) { command(w, t, { do: 'study', tech: next }); return; } if (nextRandom(w) < 0.7) return; } }
  if (young.length > 2) return; const mine = w.built.filter((s) => s.team === t && s.kind === 'well' && s.done >= 1);
  if (wells >= 3 && n('spawn') < (wells >= 6 ? 3 : wells >= 4 ? 2 : 1) && put('spawn', home.place, home.x, home.z, 24)) return;
  if (wells >= 3 && n('forward') < 3) { const foe = homeOf(w, e), front = mine.filter((s) => !w.built.some((q) => q.team === t && q.place === s.place && (q.kind === 'forward' || q.kind === 'base'))).sort((a, b) => Math.hypot(a.x - (foe?.x ?? 0), a.z - (foe?.z ?? 0)) - Math.hypot(b.x - (foe?.x ?? 0), b.z - (foe?.z ?? 0)))[0]; if (front && safe(front.place) && put('forward', front.place, front.x, front.z, 14)) return; }
  const bare = mine.filter((s) => s.place !== home.place && w.built.filter((q) => q.team === t && q.kind === 'guard' && q.place === s.place).length < 1)[0]; if (bare && n('guard') < 9 && put('guard', bare.place, bare.x, bare.z, 9)) return; if (w.built.filter((q) => q.team === t && q.kind === 'guard' && q.place === home.place).length < 2 && wells >= 3) put('guard', home.place, home.x, home.z, 11);
  if (side.supply > 70 && nextRandom(w) < 0.1) { const foe = homeOf(w, e); if (foe) command(w, t, { do: 'drop', what: 'scan', x: foe.x, z: foe.z }); }
}

/** Once a second for each side. */
export function planSide(w: World, t: Team) { if (w.over) return; careers(w, t); assign(w, t); const side = w.sides[t]; if (!side.boss) { side.plan -= 1; if (side.plan <= 0) { side.plan = range(w, 1.5, 3.5); rule(w, t); } } }
