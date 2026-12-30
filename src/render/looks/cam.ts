import type { V } from '../geo';
/** Where the picture is taken from. Up is a pitch of more than nothing. */
export interface Cam {
  x: number; y: number; z: number; yaw: number; pitch: number; roll: number; /** Up and down, in radians. */ fov: number;
  /** Looking down on it all, with roofs and leaves out of the way, and how far ahead the middle of the picture is. */ above: boolean; reach?: number;
  /** Grey out whatever your side cannot see. */ veil?: boolean; torch?: { at: V; way: V; k: number } | null; /** Under a roof, so no rain in the eyes. */ inside?: boolean; /** Somewhere else entirely since last time. */ jumped?: boolean;
  /** Whose eyes these are, so that they are not drawn from inside. */ who: number; /** Whose side may be shown what, when looking down. */ side?: 0 | 1; /** What they are holding: a bone table row filled in by the hands. */ hands: boolean;
}
