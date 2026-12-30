/** Everything a match is made of. All of it is plain data that survives being turned into text and back. */
import type { PlaceId } from './map';

export * from './maths';
/** 0 is the Company, who are people. 1 is the Seam, which is not. */
export type Team = 0 | 1;
export const other = (t: Team): Team => (t ? 0 : 1);
export type Soldier = 'rifle' | 'breach' | 'gunner' | 'marks' | 'medic' | 'engineer';
export type Form = 'skitter' | 'mason' | 'kite' | 'stalker' | 'brute';
export type Role = Soldier | Form;
export type Arm = 'carbine' | 'shotgun' | 'lmg' | 'sniper' | 'smg' | 'pdw' | 'pistol' | 'welder' | 'medkit' | 'grenade' | 'charge' | 'smoke' | 'mine' | 'launcher' | 'bite' | 'spit' | 'spikes' | 'blades' | 'gore';

/** What somebody wants to do this step. Bots and people fill in the same one, so neither can do anything the other cannot. */
export interface Input {
  /** Which way to go, in the world, no longer than one. */ mx: number; mz: number;
  /** Where the eyes point. Up is more than nothing. */ yaw: number; pitch: number;
  fire: boolean; alt: boolean; jump: boolean; run: boolean; crouch: boolean; use: boolean; melee: boolean; reload: boolean;
  /** Which thing to hold, or -1 to keep what is in hand. */ pick: number;
}
export const REST: Input = { mx: 0, mz: 0, yaw: 0, pitch: 0, fire: false, alt: false, jump: false, run: false, crouch: false, use: false, melee: false, reload: false, pick: -1 };

export type Perk = 'vest' | 'jump' | 'launcher' | 'mines';
/** What somebody has been told to do. */
export type Duty = 'move' | 'attack' | 'defend' | 'build' | 'capture' | 'power' | 'heal' | 'raid';
export interface Order { duty: Duty; x: number; z: number; /** A structure, or nothing. */ target: number; /** Which place it is at, or -1. */ place: number; /** Given by a person, who should not be second-guessed. */ hand: boolean }

/** What a bot has on its mind. */
export interface Mind {
  order: Order | null; /** Whom it is fighting, by id. */ foe: number; /** Seconds since it last saw them, and where. */ lost: number; fx: number; fy: number; fz: number;
  /** Seconds it has had them in its sights, which is how its aim settles. */ on: number; /** Where its aim is off, in radians. */ ex: number; ey: number;
  way: [number, number][]; /** Until it may look for a way again. */ wait: number; /** Where it was, to tell when it is stuck. */ sx: number; sz: number; stuck: number; /** Which side it strafes to, and for how long. */ side: number; turn: number; /** 0 to 1. */ skill: number;
  /** What it means to be next time. */ plan: Role; yaw: number; pitch: number; /** Holding something to throw, for this much longer. */ hold: number; /** What it last decided to do. */ i: Input; /** Hurt enough to have gone home for a while. */ shy: boolean; /** Since its orders were last looked at. */ since: number;
}

export interface Fighter {
  id: number; team: Team; name: string; role: Role; bot: boolean; seed: number;
  x: number; y: number; z: number; vx: number; vy: number; vz: number; px: number; py: number; pz: number; yaw: number; pitch: number; pyaw: number; ground: boolean;
  hp: number; armour: number; /** Leaps, dashes, sprints and flight all come out of this. 0 to 100. */ energy: number;
  arm: number; /** Rounds in each thing carried, and rounds to spare. */ mag: number[]; spare: number[];
  /** Seconds until each of these is over. */ wait: number; reload: number; melee: number; swap: number; stun: number;
  /** Seconds since the last of each. */ fired: number; hurt: number; struck: number; bit: number; air: number;
  /** Kick still to be worked off, in radians, and how far aim has opened up. */ kick: number; bloom: number;
  crouch: boolean; aim: boolean; guard: boolean; /** Charging or dashing, and for how much longer. */ dash: number; dx: number; dz: number; /** On a wall. */ wall: boolean; gone: number; speed: number; /** Which buttons were already down, one bit each. */ was: number; /** Seconds Use has been held. */ useT: number; working: boolean;
  dead: boolean; /** Seconds dead, or since growing began. */ t: number; /** In a cocoon, turning into something: seconds left. */ grow: number; next: Role; /** Which forward base to come back at, or 0 for the main one. */ spawn: number;
  perks: Perk[]; points: number; kills: number; deaths: number; score: number; /** Who did it. */ by: number; /** Bitten or gassed: seconds of it left. */ gas: number;
  /** When each side last knew where this was. */ seen: [number, number]; mind: Mind; /** Sitting in the commander's chair. */ seat: boolean; /** Has chosen, and may come back as soon as there is room. */ ready: boolean;
}

export type Kind = 'base' | 'well' | 'spawn' | 'tech' | 'guard' | 'forward';
export interface Structure { id: number; team: Team; kind: Kind; x: number; y: number; z: number; place: number; hp: number; /** 0 to 1. It does nothing until it is 1. */ done: number; /** How far growth has reached, in metres. */ reach: number; yaw: number; wait: number; hurt: number; foe: number; seen: [number, number]; /** Until it can be used again. */ busy: number; born: number }
export type Shotkind = 'grenade' | 'charge' | 'smoke' | 'mine' | 'spit' | 'spore' | 'shell';
export interface Shell { id: number; kind: Shotkind; team: Team; by: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; stuck: boolean }
export interface Drop { id: number; kind: 'med' | 'ammo' | 'bloom'; team: Team; x: number; y: number; z: number; t: number }
/** A patch of something in the air: smoke, spores, or a commander's mist or scan. */
export interface Cloud { id: number; kind: 'smoke' | 'spore' | 'scan'; team: Team; by: number; x: number; y: number; z: number; r: number; t: number }

export type Tech = 'arms1' | 'arms2' | 'arms3' | 'hide1' | 'hide2' | 'hide3' | 'jump' | 'launcher' | 'mines' | 'stalker' | 'brute' | 'mend';
export interface Side { supply: number; tech: Tech[]; /** What is being worked on, and for how much longer. */ study: Tech | null; left: number; /** Seconds until the next body is ready. */ queue: number; /** The person giving orders, or 0 for the bot. */ boss: number; plan: number; kills: number; lost: number; /** Everything it has ever earned, for the final page. */ earned: number }
/** What each place is up to. `power` is the strength left in its breaker. At 0 or less it is dark, and has that far to be mended. */
export interface Ground { power: number; hurt: number }

export type EventKind =
  | 'shot' | 'impact' | 'splat' | 'hit' | 'headshot' | 'kill' | 'spawn' | 'step' | 'land' | 'jump' | 'leap' | 'reload' | 'ready' | 'empty' | 'swing' | 'chomp' | 'parry' | 'block' | 'boom' | 'throw' | 'hiss' | 'flap' | 'heal' | 'work' | 'built' | 'placed' | 'razed' | 'dark' | 'lit' | 'studied' | 'drop' | 'took' | 'alarm' | 'grow' | 'hatch' | 'revive' | 'turret' | 'beep' | 'burrow' | 'win' | 'say' | 'scan' | 'switch';
export interface Ev { kind: EventKind; x: number; y: number; z: number; who: number; n: number; s: string; /** Where it ended, for things that fly. */ tx: number; ty: number; tz: number }
export interface Sky { hour: number; rain: number; fog: number; wet: number }
export type Level = 'easy' | 'normal' | 'hard';
export interface World {
  tick: number; time: number; rng: number; seed: number; nextId: number; /** How good the bots are, and which side is made worse by it. */ level: Level; you: number;
  fighters: Fighter[]; built: Structure[]; shells: Shell[]; drops: Drop[]; clouds: Cloud[]; ground: Ground[]; sides: [Side, Side]; sky: Sky; storm: number;
  events: Ev[]; /** Goes up whenever a structure comes or goes, so that whoever keeps a list knows to make it again. */ rev: number; over: { team: Team; t: number } | null; /** Who was killed by whom lately. */ feed: { a: number; b: number; how: string; t: number }[];
}
export type { PlaceId };
export const SOLDIERS: Soldier[] = ['rifle', 'breach', 'gunner', 'marks', 'medic', 'engineer'];
export const FORMS: Form[] = ['skitter', 'mason', 'kite', 'stalker', 'brute'];
