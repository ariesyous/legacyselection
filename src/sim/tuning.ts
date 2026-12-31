/** Every number that decides who wins. Change it here and nowhere else. */
import type { Arm, Form, Kind, Level, Perk, Role, Soldier, Team, Tech } from './types';

/** A ball that stands for part of a body: how far forward, how high, how wide, and whether it is the head. */
export interface Ball { f: number; y: number; r: number; head?: boolean }
export interface RoleInfo { name: string; says: string; hp: number; walk: number; run: number; jump: number; r: number; tall: number; eye: number; fov: number; kit: Arm[]; cost: number; grow: number; balls: Ball[]; climb?: number; fly?: boolean; needs?: Tech }
const MAN: Ball[] = [{ f: 0, y: 0.32, r: 0.27 }, { f: 0, y: 0.78, r: 0.3 }, { f: 0.02, y: 1.22, r: 0.33 }, { f: 0.04, y: 1.66, r: 0.2, head: true }];
const man = (o: Partial<RoleInfo> & Pick<RoleInfo, 'name' | 'says' | 'kit'>): RoleInfo => ({ hp: 100, walk: 4.6, run: 6.7, jump: 5.7, r: 0.36, tall: 1.82, eye: 1.64, fov: 1.13, cost: 0, grow: 0, balls: MAN, ...o });
export const ROLES: Record<Role, RoleInfo> = {
  rifle: man({ name: 'Rifleman', says: 'Good at every range, with grenades. Start here.', hp: 110, kit: ['carbine', 'pistol', 'grenade'] }),
  breach: man({ name: 'Breacher', says: 'Shotgun up close, and charges that bring down anything the Seam grows.', hp: 135, walk: 4.5, run: 6.5, kit: ['shotgun', 'pistol', 'charge'] }),
  gunner: man({ name: 'Gunner', says: 'Slow and heavy. Hold aim to brace, and nothing gets down that road.', hp: 150, walk: 3.9, run: 5.7, kit: ['lmg', 'pistol', 'smoke'] }),
  marks: man({ name: 'Marksman', says: 'One round, long way. Whatever you see through the scope, your side sees too.', hp: 90, kit: ['sniper', 'pistol', 'smoke'] }),
  medic: man({ name: 'Medic', says: 'Heals with the bag, and gets the fallen back on their feet. Hold Use beside them.', hp: 105, walk: 4.9, run: 7.1, kit: ['smg', 'medkit', 'smoke'] }),
  engineer: man({ name: 'Engineer', says: 'Builds what the commander plans, mends the power, and lays mines.', hp: 105, kit: ['pdw', 'welder', 'mine'] }),
  skitter: { name: 'Skitter', says: 'Small, fast and free. Runs up walls, leaps on people and bites.', hp: 90, walk: 6.3, run: 8.6, jump: 6.4, r: 0.4, tall: 0.85, eye: 0.62, fov: 1.35, kit: ['bite'], cost: 0, grow: 1.5, climb: 6, balls: [{ f: 0, y: 0.5, r: 0.31 }, { f: -0.36, y: 0.5, r: 0.24 }, { f: 0.52, y: 0.56, r: 0.23, head: true }] },
  mason: { name: 'Mason', says: 'Grows and mends whatever the Seam builds, and spits bile that eats steel.', hp: 150, walk: 4.8, run: 6, jump: 5.2, r: 0.46, tall: 0.95, eye: 0.7, fov: 1.25, kit: ['spit'], cost: 8, grow: 3, balls: [{ f: 0, y: 0.5, r: 0.42 }, { f: -0.45, y: 0.5, r: 0.32 }, { f: 0.52, y: 0.48, r: 0.24, head: true }] },
  kite: { name: 'Kite', says: 'Flies. Spikes from above, and a cloud of spores for anyone who holds still.', hp: 115, walk: 7.5, run: 9.7, jump: 5, r: 0.45, tall: 0.8, eye: 0.62, fov: 1.3, kit: ['spikes'], cost: 16, grow: 4, fly: true, balls: [{ f: 0, y: 0.55, r: 0.32 }, { f: -0.4, y: 0.55, r: 0.2 }, { f: 0.45, y: 0.58, r: 0.2, head: true }] },
  stalker: { name: 'Stalker', says: 'Two long blades that turn bullets aside, and a dash to get them where they are needed.', hp: 232, walk: 6.5, run: 6.5, jump: 6.6, r: 0.42, tall: 1.95, eye: 1.78, fov: 1.25, kit: ['blades'], cost: 34, grow: 5, needs: 'stalker', balls: [{ f: 0, y: 0.45, r: 0.28 }, { f: 0, y: 1.0, r: 0.34 }, { f: 0.05, y: 1.45, r: 0.38 }, { f: 0.3, y: 1.85, r: 0.22, head: true }] },
  brute: { name: 'Brute', says: 'A walking rockfall. Breaks turrets, breakers and command posts, and charges through people.', hp: 760, walk: 4.5, run: 4.5, jump: 5, r: 0.95, tall: 2.3, eye: 1.95, fov: 1.2, kit: ['gore'], cost: 55, grow: 8, needs: 'brute', balls: [{ f: 0.2, y: 1.35, r: 0.82 }, { f: -0.7, y: 1.2, r: 0.68 }, { f: 0.3, y: 0.55, r: 0.55 }, { f: 1.35, y: 1.35, r: 0.42, head: true }] },
};

export interface ArmInfo { name: string; how: 'ray' | 'throw' | 'bite' | 'tool'; dmg: number; /** Seconds from one to the next. */ rate: number; mag: number; spare: number; reload: number; /** Radians off true, from the hip and when aiming. */ hip: number; aim: number; /** What each round adds to that, and the most it can add. */ bloom: number; kick: number; pellets: number; /** Full strength to here, and 45% of it by there. */ near: number; far: number; /** Holding the trigger keeps it going. */ auto: boolean; /** Against things that were built. */ wreck: number; head: number; zoom: number; /** Seam weapons cost energy instead of rounds. */ energy?: number; /** For teeth: how far, and how wide in radians. */ reach?: number; wide?: number; /** For what flies: metres a second, and how wide it bursts. */ speed?: number; burst?: number }
const ray = (o: Partial<ArmInfo> & Pick<ArmInfo, 'name' | 'dmg' | 'rate' | 'mag' | 'spare'>): ArmInfo => ({ how: 'ray', reload: 2, hip: 0.024, aim: 0.004, bloom: 0.0035, kick: 0.012, pellets: 1, near: 30, far: 80, auto: true, wreck: 0.66, head: 1.7, zoom: 1.35, ...o });
const thrown = (name: string, dmg: number, mag: number, o: Partial<ArmInfo> = {}): ArmInfo => ({ ...ray({ name, dmg, rate: 0.9, mag, spare: 0 }), how: 'throw', auto: false, wreck: 1.2, speed: 15, burst: 5, zoom: 1, ...o });
const teeth = (name: string, dmg: number, rate: number, energy: number, reach: number, wide: number, wreck: number): ArmInfo => ({ ...ray({ name, dmg, rate, mag: 0, spare: 0 }), how: 'bite', energy, reach, wide, wreck, zoom: 1 });
export const ARMS: Record<Arm, ArmInfo> = {
  carbine: ray({ name: 'Carbine', dmg: 12, rate: 0.105, mag: 30, spare: 180, reload: 2.1 }),
  shotgun: ray({ name: 'Pump shotgun', dmg: 11, rate: 0.78, mag: 8, spare: 48, reload: 3, hip: 0.055, aim: 0.042, pellets: 9, bloom: 0, kick: 0.06, near: 9, far: 26, auto: false, head: 1.3, zoom: 1.15 }),
  lmg: ray({ name: 'Machine gun', dmg: 11, rate: 0.072, mag: 100, spare: 300, reload: 4.6, hip: 0.05, aim: 0.009, bloom: 0.0022, kick: 0.009, near: 34, far: 90, zoom: 1.2 }),
  sniper: ray({ name: 'Long rifle', dmg: 88, rate: 1.35, mag: 5, spare: 35, reload: 2.8, hip: 0.07, aim: 0.0004, bloom: 0, kick: 0.07, near: 200, far: 300, auto: false, head: 2.1, zoom: 4, wreck: 0.4 }),
  smg: ray({ name: 'Submachine gun', dmg: 9, rate: 0.07, mag: 32, spare: 192, reload: 1.8, hip: 0.026, aim: 0.01, kick: 0.009, near: 16, far: 45 }),
  pdw: ray({ name: 'Compact', dmg: 9, rate: 0.074, mag: 40, spare: 160, reload: 2, hip: 0.028, aim: 0.01, kick: 0.009, near: 16, far: 45 }),
  pistol: ray({ name: 'Sidearm', dmg: 20, rate: 0.16, mag: 12, spare: 60, reload: 1.4, hip: 0.018, aim: 0.005, bloom: 0.01, kick: 0.022, near: 18, far: 45, auto: false }),
  launcher: thrown('Launcher', 100, 6, { rate: 0.85, spare: 12, reload: 4.2, speed: 34, burst: 4.4, wreck: 2.6, kick: 0.05, zoom: 1.25 }),
  grenade: thrown('Grenade', 115, 2, { burst: 5.6, wreck: 1.6 }), charge: thrown('Charge', 150, 2, { burst: 5.2, wreck: 5, speed: 8 }), smoke: thrown('Smoke', 0, 2, { burst: 0 }), mine: thrown('Mine', 135, 3, { burst: 4.2, speed: 5, wreck: 1 }),
  welder: { ...ray({ name: 'Welder', dmg: 7, rate: 0.12, mag: 0, spare: 0 }), how: 'tool', reach: 2.6, wide: 0.9, zoom: 1 }, medkit: { ...ray({ name: 'Medical bag', dmg: 0, rate: 0.12, mag: 0, spare: 0 }), how: 'tool', reach: 3.2, wide: 0.8, zoom: 1 },
  bite: teeth('Bite', 28, 0.42, 4, 1.75, 0.75, 1), blades: teeth('Blades', 62, 0.56, 6, 2.3, 1, 0.9), gore: teeth('Gore', 82, 0.82, 0, 2.6, 1.05, 3.1),
  spikes: ray({ name: 'Spikes', dmg: 9, rate: 0.1, mag: 0, spare: 0, energy: 3, hip: 0.02, near: 14, far: 40, kick: 0.003, wreck: 0.6, zoom: 1, head: 1.4 }),
  spit: thrown('Bile', 26, 0, { rate: 0.7, energy: 13, speed: 20, burst: 2.2, wreck: 3, auto: true }),
};
export const MELEE = { dmg: 32, wait: 0.75, reach: 2, parry: 0.3, stun: 1.3 };
export const LEAP = { energy: 28, speed: 13.5, lift: 3.2, secs: 0.75, dmg: 22, wait: 0.55 };
export const DASH = { energy: 27, speed: 19, secs: 0.19, wait: 0.5 };
export const CHARGE = { speed: 11.5, energy: 32, dmg: 58, wreck: 180, secs: 2.8 };
export const SPORES = { energy: 38, r: 3.4, secs: 6, dmg: 9 };
export const GUARDING = { energy: 5, keep: 0.12, back: 0.35 };
export const ENERGY = { rest: 20, grown: 1.35, breath: 15, sprint: 9, jet: 46 };
export const HEAL = { bag: 26, mist: 15, self: 0.018, grown: 0.03, revive: 3.2, corpse: 14 };
export const ARMOUR = { vest: 60, stops: 0.55 };
export const PERKS: Record<Perk, { name: string; says: string; cost: number; needs?: Tech }> = {
  vest: { name: 'Heavy vest', says: 'Takes the worst of the next few hits.', cost: 12 }, mines: { name: 'Spare mines', says: 'Three mines for anybody.', cost: 10, needs: 'mines' }, launcher: { name: 'Launcher', says: 'Six rounds of something loud.', cost: 28, needs: 'launcher' }, jump: { name: 'Jump pack', says: 'Hold jump to go over it.', cost: 22, needs: 'jump' },
};

export interface KindInfo { name: string; says: string; cost: number; hp: number; r: number; tall: number; /** How long it takes one builder. */ secs: number; most: number; /** How far growth spreads from it. */ reach: number }
export const KINDS: Record<Team, Record<Kind, KindInfo>> = {
  0: {
    base: { name: 'Command post', says: 'Lose the last of these and the valley is lost. Goes only where there is room for it.', cost: 60, hp: 4200, r: 2.7, tall: 3.2, secs: 34, most: 5, reach: 0 },
    well: { name: 'Pump', says: 'Sits on a well and earns supply for the side and points for everyone on it.', cost: 10, hp: 620, r: 1.2, tall: 2.6, secs: 10, most: 11, reach: 0 },
    spawn: { name: 'Barracks', says: 'Gets people back into the fight sooner.', cost: 18, hp: 800, r: 2, tall: 2.6, secs: 12, most: 4, reach: 0 },
    tech: { name: 'Armoury', says: 'Research happens here, and soldiers can refill and buy things beside it.', cost: 20, hp: 850, r: 1.7, tall: 2.5, secs: 14, most: 3, reach: 0 },
    guard: { name: 'Turret', says: 'Shoots what it can see, as long as the power is on.', cost: 12, hp: 420, r: 0.65, tall: 1.4, secs: 8, most: 14, reach: 0 },
    forward: { name: 'Relay', says: 'Soldiers can come back here instead of at the post. Runs on its own battery.', cost: 16, hp: 480, r: 0.95, tall: 3, secs: 10, most: 4, reach: 0 },
  },
  1: {
    base: { name: 'Heart', says: 'Kill the last of these and the Seam goes back to sleep.', cost: 60, hp: 4600, r: 2.4, tall: 4, secs: 44, most: 5, reach: 25 },
    well: { name: 'Root', says: 'Drinks from a well: supply for the side and points for everyone in it.', cost: 10, hp: 640, r: 1.1, tall: 2.6, secs: 14, most: 11, reach: 13 },
    spawn: { name: 'Eggs', says: 'More of us, sooner.', cost: 16, hp: 560, r: 1.6, tall: 1.6, secs: 14, most: 4, reach: 11 },
    tech: { name: 'Crucible', says: 'Where the Seam learns new shapes.', cost: 20, hp: 760, r: 1.4, tall: 3, secs: 18, most: 3, reach: 11 },
    guard: { name: 'Thorn', says: 'Spits spines at anyone it can feel walking.', cost: 12, hp: 400, r: 0.65, tall: 1.4, secs: 10, most: 14, reach: 7 },
    forward: { name: 'Burrow', says: 'Creatures can come up here, or go down one and out of another.', cost: 15, hp: 480, r: 1.1, tall: 0.7, secs: 12, most: 4, reach: 12 },
  },
};
/** The post's own guns and the thorn's spines. */
export const GUARD: Record<Team, { dmg: number; rate: number; range: number }> = { 0: { dmg: 8, rate: 0.17, range: 26 }, 1: { dmg: 14, rate: 0.36, range: 24 } };
/** How fast things go up: seconds of work a second, from each kind of hand. The Seam's own grow slowly by themselves. */
export const BUILD = { engineer: 1.6, soldier: 0.7, mason: 1.3, alone: 0.33, mend: 42, gap: 1.6 };
export const BREAKER = { hp: 600, mend: 60 };

export interface TechInfo { name: string; says: string; team: Team | -1; cost: number; secs: number; needs?: Tech }
export const TECHS: Record<Tech, TechInfo> = {
  arms1: { name: 'Better rounds', says: '10% more damage', team: -1, cost: 20, secs: 40 }, arms2: { name: 'Better still', says: '20% more damage', team: -1, cost: 30, secs: 55, needs: 'arms1' }, arms3: { name: 'Best there are', says: '30% more damage', team: -1, cost: 40, secs: 70, needs: 'arms2' },
  hide1: { name: 'Plates', says: '8% less damage taken', team: -1, cost: 20, secs: 40 }, hide2: { name: 'Thicker plates', says: '16% less damage taken', team: -1, cost: 30, secs: 55, needs: 'hide1' }, hide3: { name: 'Thickest', says: '24% less damage taken', team: -1, cost: 40, secs: 70, needs: 'hide2' },
  mines: { name: 'Mines for all', says: 'Anyone can buy mines', team: 0, cost: 12, secs: 25 }, launcher: { name: 'Launchers', says: 'Anyone can buy a launcher', team: 0, cost: 28, secs: 45 }, jump: { name: 'Jump packs', says: 'Anyone can buy a jump pack', team: 0, cost: 28, secs: 45 },
  stalker: { name: 'Stalker', says: 'Creatures can grow into Stalkers', team: 1, cost: 26, secs: 45 }, brute: { name: 'Brute', says: 'Creatures can grow into Brutes', team: 1, cost: 40, secs: 75, needs: 'stalker' }, mend: { name: 'Rich growth', says: 'Growth heals twice as fast', team: 1, cost: 18, secs: 35 },
};
/** The Seam has its own words for the ones both sides share. */
export const SEAM_WORDS: Partial<Record<Tech, string>> = { arms1: 'Sharper', arms2: 'Sharper still', arms3: 'Sharpest', hide1: 'Harder', hide2: 'Harder still', hide3: 'Hardest' };
/** Guns gain more from numbers, and from good aim, than teeth do. So creatures take less from each hit in a big match, and more in a small one: `at` is the size where it evens out, and `hide` how steeply it goes.
 *  Supply, turrets, building and what buildings can take are all set for twelve a side, so `earn`, `guard`, `grow` and `tough` shrink or stretch them to fit. */
export const CROWD = { at: 6.62, hide: 0.369, /** The most a creature takes from each hit, however few are playing. */ most: 0.93, /** Above twelve a side it takes more again, because quicker returns help whoever dies most. */ swarm: 0.157, earn: 0.6, guard: 0.7, grow: 0.7, tough: 0.7, /** In place of `tough` above twelve a side, where a whole pack grows up at once and falls on one base. */ pack: 1.3, /** How much faster people come back above twelve a side. One at a time is not enough for twenty: a side that lost a fight had nobody left at home. */ back: 1 };
export const crowd = (fighters: number, by: number) => (Math.max(2, fighters) / 24) ** by;
export const RANKS = { arms: 0.1, hide: 0.08 };

/** What a commander can throw in from above. */
export const DROPS = { med: { cost: 3, heal: 55 }, ammo: { cost: 2 }, bloom: { cost: 3, heal: 70 }, scan: { cost: 6, r: 24, secs: 9 } };
export const MONEY = { start: 45, /** Seconds for a base, and for each well, to earn one. */ base: 5, well: 5.5, points: 13, first: 12, most: 100, kill: 2, share: 0.012, wreck: 4, build: 3, capture: 3 };
export const SPAWN = { /** Seconds a person is out for. They never queue, because waiting is no fun, but their side's next body comes that much later. */ you: 3, /** And the least a bot is, before it queues. */ wait: 5, base: 6.5, each: 0.55, safe: 1.5, /** How many times longer it takes by the end, so that a fight won late is worth something. Begins at `slow` seconds. */ late: 3, slow: 600 };
/** A match runs from afternoon into night, and after this many seconds everything starts to fail. */
export const MATCH = { hour: 15.2, rate: 6.2 / 1500, late: 1500, fade: 230, /** After this nobody can mend a base, so every blow counts. */ mend: 1020 };
/** Bases shrug off this many times less at the start, wear down to ordinary, and go on wearing. So nobody loses to a rush, and nobody hides for ever. */
export const DUG = { first: 16, plain: 900, last: 0.4, worn: 1360 };
export const dug = (time: number) => time < DUG.plain ? DUG.first + (1 - DUG.first) * (time / DUG.plain) ** 2 : Math.max(DUG.last, 1 + (DUG.last - 1) * ((time - DUG.plain) / (DUG.worn - DUG.plain)));
/** Radians its aim is off by, how fast that settles, seconds before it notices, how far it sees, and how well it thinks, and `soft`, what creatures take from each hit. */
export const LEVELS: Record<Level, { off: number; settle: number; notice: number; sight: number; skill: number; hurt: number; soft: number }> = { easy: { off: 0.12, settle: 1.1, notice: 0.75, sight: 42, skill: 0.25, hurt: 0.7, soft: 1.5 }, normal: { off: 0.075, settle: 1.9, notice: 0.42, sight: 55, skill: 0.6, hurt: 1, soft: 1 }, hard: { off: 0.045, settle: 3, notice: 0.22, sight: 68, skill: 1, hurt: 1, soft: 0.87 } };
/** Forgets it saw you after this long. */
export const SEEN = 2.5;
export const isForm = (r: Role): r is Form => r === 'skitter' || r === 'mason' || r === 'kite' || r === 'stalker' || r === 'brute';
/** Everything in somebody's hands and pockets, in the order they are numbered. */
export const kitOf = (f: { role: Role; perks: Perk[] }): Arm[] => [...ROLES[f.role].kit, ...(f.perks.includes('launcher') ? ['launcher' as const] : []), ...(f.perks.includes('mines') ? ['mine' as const] : [])];
export type { Soldier };
