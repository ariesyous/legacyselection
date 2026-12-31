/** The start of a match. */
import { footing, PLACES } from './map';
import { nextRandom, pick, range } from './rng';
import { ARMS, BREAKER, KINDS, MATCH, MONEY, ROLES } from './tuning';
import { type Ev, type EventKind, type Fighter, type Kind, type Level, type Mind, REST, type Role, type Side, type Structure, type Team, type World } from './types';

const PEOPLE = ['Ash', 'Bell', 'Cole', 'Dunn', 'Eddy', 'Finch', 'Grist', 'Hob', 'Ivers', 'Juno', 'Kemp', 'Lark', 'Marlow', 'Nash', 'Orr', 'Pike', 'Quill', 'Rudd', 'Sorrel', 'Tansy', 'Ute', 'Vane', 'Wash', 'Yarrow'];
const THINGS = ['Cinder', 'Drip', 'Gnaw', 'Hollow', 'Itch', 'Knell', 'Lode', 'Maw', 'Nettle', 'Ooze', 'Pith', 'Rasp', 'Shale', 'Silt', 'Slag', 'Spall', 'Splint', 'Tarn', 'Thrum', 'Vein', 'Vug', 'Weep', 'Wick', 'Writhe'];

export interface Setup { seed: number; /** Bodies on each side, you included. */ size: number; level: Level; /** Which side you are on, or -1 to only watch. */ team: Team | -1; /** Where each side starts, or left to chance. */ starts?: [number, number] }
export const say = (w: World, kind: EventKind, x: number, y: number, z: number, who = 0, n = 0, s = '', to: [number, number, number] = [x, y, z]) => { const e: Ev = { kind, x, y, z, who, n, s, tx: to[0], ty: to[1], tz: to[2] }; w.events.push(e); return e; };

const mind = (skill: number): Mind => ({ order: null, foe: 0, lost: 99, fx: 0, fy: 0, fz: 0, on: 0, ex: 0, ey: 0, way: [], wait: 0, sx: 0, sz: 0, stuck: 0, side: 1, turn: 0, skill, plan: 'rifle', yaw: 0, pitch: 0, hold: 0, i: { ...REST }, shy: false, since: 9 });
/** Everything a body of this kind is carrying when it starts. */
export function outfit(f: Fighter, role: Role) { f.role = role; const r = ROLES[role]; f.hp = r.hp; f.armour = 0; f.energy = 100; f.arm = 0; f.mag = r.kit.map((a) => ARMS[a].mag); f.spare = r.kit.map((a) => ARMS[a].spare); f.perks = []; f.next = role; }
/** What everyone turns up as on the first morning: plenty of people who can build. */
const OPENING: Record<Team, Role[]> = { 0: ['rifle', 'engineer', 'rifle', 'engineer', 'breach', 'medic', 'engineer', 'gunner', 'rifle', 'marks'], 1: ['skitter', 'mason', 'skitter', 'skitter', 'mason', 'skitter'] };
export function newFighter(w: World, team: Team, i: number, bot: boolean): Fighter {
  const f: Fighter = {
    id: w.nextId++, team, name: (team ? THINGS : PEOPLE)[(i * 7 + w.seed) % 24], role: team ? 'skitter' : 'rifle', bot, seed: Math.floor(nextRandom(w) * 100), x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, px: 0, py: 0, pz: 0, yaw: 0, pitch: 0, pyaw: 0, ground: true, hp: 0, armour: 0, energy: 100, arm: 0, mag: [], spare: [],
    wait: 0, reload: 0, melee: 0, swap: 0, stun: 0, fired: 9, hurt: 9, struck: 9, bit: 9, air: 0, kick: 0, bloom: 0, crouch: false, aim: false, guard: false, dash: 0, dx: 0, dz: 0, wall: false, gone: 0, speed: 0, was: 0, useT: 0, working: false, dead: true, t: 99, grow: 0, next: team ? 'skitter' : 'rifle', spawn: 0, perks: [], points: MONEY.first, kills: 0, deaths: 0, score: 0, by: 0, gas: 0, seen: [-99, -99], mind: mind(range(w, 0.7, 1.15)), seat: false, ready: bot,
  }; outfit(f, f.role); return f;
}
export function newStructure(w: World, team: Team, kind: Kind, x: number, z: number, place: number, done = 0): Structure {
  const info = KINDS[team][kind], p = PLACES[place], s: Structure = { id: w.nextId++, team, kind, x, y: footing(x, z), z, place, hp: done >= 1 ? info.hp : Math.max(40, info.hp * 0.12), done, reach: done >= 1 ? info.reach * 0.7 : 0, yaw: p && Math.hypot(p.x - x, p.z - z) > 1 ? Math.atan2(p.x - x, p.z - z) : 0, wait: 0, hurt: 99, foe: 0, seen: [0, 0], busy: 0, born: w.time };
  s.seen[team] = 1; w.built.push(s); w.rev++; return s;
}
const side = (): Side => ({ supply: MONEY.start, tech: [], study: null, left: 0, queue: 0, boss: 0, plan: 0, kills: 0, lost: 0, earned: 0 });

export function newWorld(o: Setup): World {
  const w: World = { tick: 0, time: 0, rng: (o.seed * 2654435761) >>> 0 || 1, seed: o.seed, nextId: 1, level: o.level, you: 0, fighters: [], built: [], shells: [], drops: [], clouds: [], ground: PLACES.map(() => ({ power: BREAKER.hp, hurt: 99 })), sides: [side(), side()], sky: { hour: MATCH.hour, rain: 0, fog: 0.05, wet: 0 }, storm: 0, events: [], rev: 0, over: null, feed: [] };
  // The two sides never start next door to each other.
  const sites = PLACES.map((_, i) => i).filter((i) => PLACES[i].base); let a = 0, b = 0; if (o.starts) [a, b] = o.starts; else { a = pick(w, sites); const far = sites.filter((i) => Math.hypot(PLACES[i].x - PLACES[a].x, PLACES[i].z - PLACES[a].z) > 150); b = pick(w, far.length ? far : sites.filter((i) => i !== a)); }
  ([[0, a], [1, b]] as [Team, number][]).forEach(([t, i]) => { const p = PLACES[i]; newStructure(w, t, 'base', p.base![0], p.base![1], i, 1); newStructure(w, t, 'well', p.well[0], p.well[1], i, 1); if (t) w.ground[i].power = -BREAKER.hp; });
  for (const t of [0, 1] as Team[]) for (let i = 0; i < o.size; i++) { const f = newFighter(w, t, i, !(t === o.team && !i)); if (!f.bot) w.you = f.id; else f.next = OPENING[t][i % OPENING[t].length]; w.fighters.push(f); }
  w.storm = range(w, 240, 700); return w;
}
