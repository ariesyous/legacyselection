/** A few words at the moment they are useful, each one only ever shown a couple of times. */
import { offer } from '../sim/act';
import { count, grown, placeAt } from '../sim/land';
import { ROLES } from '../sim/tuning';
import { type Fighter, type Team, type World } from '../sim/types';

const KEEP = 'legacy-selection-tips';
interface Tip { id: string; team?: Team; when: (w: World, f: Fighter) => boolean; says: string }
const TIPS: Tip[] = [
  { id: 'go', when: (_, f) => !f.dead && f.t > 2 && f.t < 30, says: 'The white mark is where your side could use you. Follow it, or go where you like. M is the map.' },
  { id: 'sit', when: (w, f) => offer(w, f)?.what === 'sit' && w.time > 8, says: 'Press E here to take command: look down on the valley, give orders and decide what gets built. E again gets you up.' },
  { id: 'build', team: 0, when: (w, f) => offer(w, f)?.what === 'build', says: 'Hold E to help build. Any soldier can, and an Engineer with the welder is twice as fast.' },
  { id: 'power', team: 0, when: (w, f) => { const i = placeAt(f.x, f.z); return i >= 0 && w.ground[i].power <= 0; }, says: 'No power here. Find the yellow breaker box and hold E to mend it, or nothing can be built.' },
  { id: 'parry', team: 0, when: (w, f) => w.fighters.some((v) => v.role === 'skitter' && !v.dead && Math.hypot(v.x - f.x, v.z - f.z) < 9), says: 'Skitters leap. Press F just as one comes at you and it lands flat on its back.' },
  { id: 'climb', team: 1, when: (_, f) => f.role === 'skitter' && f.t > 6, says: 'Alt fire leaps where you are looking. Run into a wall and keep pushing to climb it.' },
  { id: 'grow', team: 1, when: (w, f) => f.role === 'skitter' && f.points >= ROLES.mason.cost && grown(w, f.x, f.z), says: 'You have points to spend. Press B while standing on growth to become something else.' },
  { id: 'hurt', team: 1, when: (w, f) => f.hp < ROLES[f.role].hp * 0.4 && !grown(w, f.x, f.z), says: 'Growth heals you. Run back to it, wait, then come again from somewhere they are not looking.' },
  { id: 'guard', team: 1, when: (_, f) => f.role === 'stalker', says: 'Hold alt fire to turn bullets aside from the front. Shift dashes. Close the last few metres that way.' },
  { id: 'kit', team: 0, when: (w, f) => f.points > 22 && count(w, 0, 'tech') > 0, says: 'You have points. Press B at an armoury or the command post to buy a vest or, once it is researched, something louder.' },
];
export class Tips {
  private seen: Record<string, number> = {}; private now_: Tip | null = null; private left = 0; private rest = 3; private team: Team = 0;
  constructor() { try { this.seen = JSON.parse(localStorage.getItem(KEEP) ?? '{}') as Record<string, number>; } catch { /* as it comes */ } }
  begin(t: Team) { this.team = t; this.now_ = null; this.left = 0; this.rest = 3; }
  now(w: World, f: Fighter, dt: number, seated: boolean): string {
    if (seated) return ''; if (this.now_) { this.left -= dt; if (this.left > 0) return this.now_.says; this.now_ = null; this.rest = 6; return ''; } if ((this.rest -= dt) > 0 || f.dead) return '';
    this.rest = 0.5; for (const t of TIPS) if (t.says && (t.team === undefined || t.team === this.team) && (this.seen[t.id] ?? 0) < 2 && t.when(w, f)) { this.now_ = t; this.left = 9; this.seen[t.id] = (this.seen[t.id] ?? 0) + 1; try { localStorage.setItem(KEEP, JSON.stringify(this.seen)); } catch { /* next time, then */ } return t.says; } return '';
  }
}
