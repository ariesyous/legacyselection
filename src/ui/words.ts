/** What things are called on the screen. */
import { ARMS, KINDS, PERKS, ROLES, SEAM_WORDS, TECHS } from '../sim/tuning';
import type { Role, Team, Tech, World } from '../sim/types';
import { PLACES } from '../sim/map';

export const SIDES: Record<Team, string> = { 0: 'The Company', 1: 'The Seam' };
export const techName = (t: Tech, side: Team) => (side === 1 && SEAM_WORDS[t]) || TECHS[t].name;
/** What did it, for the list of who killed whom. */
export function cause(how: string): string { const more: Record<string, string> = { leap: 'Leap', charge: 'Charge', parry: 'Parry', melee: 'Rifle butt', shell: 'Launcher', spore: 'Spores', spit: 'Bile', turret: 'Turret', thorn: 'Thorn', fall: 'Fall', welder: 'Welder', blades: 'Blades', grenade: 'Grenade' }; return more[how] ?? ARMS[how as 'carbine']?.name ?? how; }
/** Something your whole side should hear about. */
export function news(e: { kind: string; n: number; s: string; x: number; z: number; who: number }, w: World, side: Team | -1): { text: string; bad?: boolean; big?: boolean } | null {
  const where = (id: number) => PLACES[w.built.find((q) => q.id === id)?.place ?? 0]?.short ?? 'the valley', close = (): string => { let b = 0, d = 1e9; PLACES.forEach((p, i) => { const q = Math.hypot(p.x - e.x, p.z - e.z); if (q < d) { d = q; b = i; } }); return PLACES[b].short; }; if (side < 0) return null;
  switch (e.kind) {
    case 'alarm': return e.n === side ? { text: `${KINDS[side as Team][e.s as 'base'].name} under attack at ${where(e.who)}`, bad: true, big: e.s === 'base' } : null;
    case 'razed': return e.s === 'scrap' ? null : e.n === side ? { text: `We lost the ${KINDS[e.n as Team][e.s as 'base'].name.toLowerCase()} at ${close()}`, bad: true, big: e.s === 'base' } : { text: `Their ${KINDS[e.n as Team][e.s as 'base'].name.toLowerCase()} at ${close()} is gone`, big: e.s === 'base' };
    case 'built': return e.n === side && (e.s === 'well' || e.s === 'base' || e.s === 'tech' || e.s === 'forward') ? { text: `${KINDS[side as Team][e.s].name} ready at ${close()}` } : null;
    case 'studied': return e.n === side ? { text: `${techName(e.s as Tech, side as Team)}: ${TECHS[e.s as Tech].says.toLowerCase()}` } : null;
    case 'dark': return side === 0 ? { text: `Power is out at ${PLACES[e.n].short}`, bad: true } : { text: `${PLACES[e.n].short} has gone dark` };
    case 'lit': return side === 0 ? { text: `Power is back at ${PLACES[e.n].short}` } : null; default: return null;
  }
}
export { PERKS, ROLES }; export type { Role };
