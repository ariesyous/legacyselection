/** Everything a commander can do. People and bots both come through here, so neither can do what the other cannot. */
import { clear } from './bodies';
import { count, grown, infoOf, lumpsOf, working } from './land';
import { footing, nearestPlace, PLACES, wading } from './map';
import { BUILD, DROPS, KINDS, MATCH, ROLES, TECHS } from './tuning';
import type { Duty, Kind, Team, Tech, World } from './types';
import { newStructure, say } from './world';

export type Command =
  | { do: 'place'; kind: Kind; x: number; z: number } | { do: 'study'; tech: Tech } | { do: 'drop'; what: 'med' | 'ammo' | 'bloom' | 'scan'; x: number; z: number }
  | { do: 'order'; who: number[]; duty: Duty; x: number; z: number; target?: number } | { do: 'free'; who: number[] } | { do: 'scrap'; id: number };

/** Wells and bases only fit in one spot, so being close is good enough. */
export function snap(kind: Kind, x: number, z: number): [number, number] { if (kind === 'well') for (const p of PLACES) if (Math.hypot(p.well[0] - x, p.well[1] - z) < 8) return [...p.well]; if (kind === 'base') for (const p of PLACES) if (p.base && Math.hypot(p.base[0] - x, p.base[1] - z) < 12) return [...p.base]; return [x, z]; }
/** Why something cannot stand here, or nothing if it can. */
export function fits(w: World, team: Team, kind: Kind, x: number, z: number): string {
  const info = KINDS[team][kind], i = nearestPlace(x, z), p = PLACES[i];
  if (kind === 'well') { if (Math.hypot(p.well[0] - x, p.well[1] - z) > 0.5) return 'Goes on a well'; if (w.built.some((s) => s.kind === 'well' && s.place === i)) return 'Something is on that well already'; }
  else if (kind === 'base') { if (w.time > MATCH.late) return 'Too late for another'; if (!p.base || Math.hypot(p.base[0] - x, p.base[1] - z) > 0.5) return 'Only the five big sites have room'; if (w.built.some((s) => s.kind === 'base' && s.place === i)) return 'There is one here already'; }
  else {
    if (Math.hypot(p.x - x, p.z - z) > p.edge) return 'Too far from anywhere'; if (wading(x, z)) return 'Not in the water'; const y = footing(x, z); for (let a = 0; a < 6; a++) if (Math.abs(footing(x + Math.sin(a * 1.047) * info.r, z + Math.cos(a * 1.047) * info.r) - y) > 0.7) return 'The ground is too steep';
    // A gap is always left all the way round, so nothing that is built can ever close a way through.
    if (!clear(x, z, info.r + BUILD.gap * 0.8, info.tall)) return 'Not enough room'; if (Math.hypot(p.breaker[0] - x, p.breaker[1] - z) < info.r + 1.9) return 'Too close to the breaker'; if (Math.hypot(p.well[0] - x, p.well[1] - z) < info.r + 3) return 'Leave room for the well'; if (p.base && Math.hypot(p.base[0] - x, p.base[1] - z) < info.r + 4.4) return 'Leave room for a base';
  }
  if (w.built.some((s) => s.kind !== kind || (kind !== 'well' && kind !== 'base') ? Math.hypot(s.x - x, s.z - z) < infoOf(s).r + info.r + BUILD.gap : false)) return 'Too close to something else';
  if (team === 0) { if (grown(w, x, z)) return 'Growth is in the way. Kill what it comes from'; if (kind !== 'base' && kind !== 'forward' && w.ground[i].power <= 0) return 'No power here. Mend the breaker first'; }
  else { if ((kind === 'spawn' || kind === 'tech' || kind === 'guard') && !grown(w, x, z)) return 'Goes on growth'; if (w.built.some((s) => s.team === 0 && s.done >= 1 && Math.hypot(s.x - x, s.z - z) < 9)) return 'Too close to the Company'; }
  return '';
}
/** Do it, or say why not. */
export function command(w: World, team: Team, c: Command): string {
  const side = w.sides[team], poor = (n: number) => (side.supply < n ? `Costs ${n} supply` : '');
  switch (c.do) {
    case 'place': { const info = KINDS[team][c.kind], [x, z] = snap(c.kind, c.x, c.z), no = (count(w, team, c.kind, false) >= info.most ? `${info.most} is the most there can be` : '') || (c.kind === 'guard' && w.built.filter((s) => s.team === team && s.kind === 'guard' && s.place === nearestPlace(x, z)).length >= 4 ? 'Four is enough for one place' : '') || fits(w, team, c.kind, x, z) || poor(info.cost); if (no) return no; side.supply -= info.cost; const s = newStructure(w, team, c.kind, x, z, nearestPlace(x, z)); say(w, 'placed', s.x, s.y, s.z, s.id, team, c.kind); return ''; }
    case 'study': { const t = TECHS[c.tech]; if (t.team !== -1 && t.team !== team) return 'Wrong side'; if (side.tech.includes(c.tech)) return 'Done already'; if (side.study) return 'One thing at a time'; if (t.needs && !side.tech.includes(t.needs)) return `Needs ${TECHS[t.needs].name.toLowerCase()} first`; if (!count(w, team, 'tech')) return `Needs ${team ? 'a crucible' : 'an armoury with power'}`; const no = poor(t.cost); if (no) return no; side.supply -= t.cost; side.study = c.tech; side.left = t.secs; return ''; }
    case 'drop': {
      if ((c.what === 'bloom') !== (team === 1) && c.what !== 'scan') return 'Wrong side'; const cost = DROPS[c.what].cost, no = poor(cost); if (no) return no;
      if (c.what === 'scan') { side.supply -= cost; w.clouds.push({ id: w.nextId++, kind: 'scan', team, by: 0, x: c.x, y: footing(c.x, c.z), z: c.z, r: DROPS.scan.r, t: DROPS.scan.secs }); say(w, 'scan', c.x, footing(c.x, c.z), c.z, 0, team); return ''; }
      if (!w.fighters.some((f) => f.team === team && !f.dead && Math.hypot(f.x - c.x, f.z - c.z) < 25) && !w.built.some((s) => s.team === team && Math.hypot(s.x - c.x, s.z - c.z) < 20)) return 'Too far from your own'; side.supply -= cost; w.drops.push({ id: w.nextId++, kind: c.what, team, x: c.x, y: footing(c.x, c.z), z: c.z, t: 0 }); say(w, 'drop', c.x, footing(c.x, c.z), c.z, 0, team, c.what); return '';
    }
    case 'order': { let n = 0; for (const id of c.who) { const f = w.fighters.find((q) => q.id === id); if (!f || f.team !== team || f.seat) continue; f.mind.order = { duty: c.duty, x: c.x, z: c.z, target: c.target ?? 0, place: -1, hand: true }; f.mind.way = []; f.mind.wait = 0; n++; } return n ? '' : 'Nobody to tell'; }
    case 'free': for (const id of c.who) { const f = w.fighters.find((q) => q.id === id); if (f && f.team === team) f.mind.order = null; } return '';
    case 'scrap': { const s = w.built.find((q) => q.id === c.id && q.team === team); if (!s) return 'Nothing there'; if (s.kind === 'base' && s.done >= 1) return 'Not that'; const back = s.done < 1 ? KINDS[team][s.kind].cost : KINDS[team][s.kind].cost * 0.4 * (s.hp / infoOf(s).hp); side.supply += back; w.built = w.built.filter((q) => q !== s); w.rev++; say(w, 'razed', s.x, s.y, s.z, 0, team, 'scrap'); return ''; }
  }
}
export { lumpsOf, ROLES, working };
