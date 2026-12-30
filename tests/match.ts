// One whole match played by bots, and what came of it. The sweep runs many of these.
import { count } from '../src/sim/land';
import { PLACES } from '../src/sim/map';
import { step } from '../src/sim/step';
import { MATCH } from '../src/sim/tuning';
import type { Level } from '../src/sim/types';
import { newWorld } from '../src/sim/world';

export interface Result { seed: number; size: number; winner: string; minutes: number; kills: string; wells: string; bases: string; step: number; worst: number }
export function playMatch(seed: number, size: number, level: Level = 'normal'): Result {
  const w = newWorld({ seed, size, level, team: -1 }), held = [0, 0], from = performance.now(); let worst = 0, n = 0;
  while (!w.over && w.time < MATCH.late * 1.6) {
    const a = performance.now(); step(w); worst = Math.max(worst, performance.now() - a);
    if (w.tick % 600 === 0) { n++; held[0] += count(w, 0, 'well'); held[1] += count(w, 1, 'well'); }
  }
  return { seed, size, winner: w.over ? w.over.team ? 'Seam' : 'Company' : 'nobody', minutes: +(w.time / 60).toFixed(1), kills: `${w.sides[0].kills}/${w.sides[1].kills}`, wells: held.map((h) => (h / Math.max(1, n)).toFixed(1)).join('/'), bases: w.built.filter((s) => s.kind === 'base').map((s) => PLACES[s.place].short).join(', '), step: +((performance.now() - from) / w.tick).toFixed(3), worst: +worst.toFixed(1) };
}
