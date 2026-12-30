/** The Company: contractors in mismatched kit, told apart by outline first and colour second. They face +z with their feet at 0. */
import type { Arm, Soldier } from '../../sim/types';
import { clamp } from '../../sim/maths';
import { type Geo, Kind, type Paint, tone } from '../geo';
import { T } from '../textures';
import { gun } from './guns';
import { type Joints, type Pose, blank, setter, TAU } from './rig';

const [HIPS, TORSO, HEAD, ARM_L, FORE_L, ARM_R, FORE_R, LEG_L, SHIN_L, LEG_R, SHIN_R, MAIN, SIDE, TOOL, LAUNCHER, JUMP, SLUNG] = Array.from({ length: 17 }, (_, i) => i);
export const SOLDIER_JOINTS: Joints = [
  [-1, 0, 0.87, 0], [HIPS, 0, 0.05, 0], [TORSO, 0, 0.53, 0.01], [TORSO, -0.225, 0.45, 0], [ARM_L, 0, -0.29, 0], [TORSO, 0.225, 0.45, 0], [ARM_R, 0, -0.29, 0], [HIPS, -0.105, 0, 0], [LEG_L, 0, -0.41, 0], [HIPS, 0.105, 0, 0], [LEG_R, 0, -0.41, 0],
  // What is in hand hangs from the chest, so that it always points where they look.
  [TORSO, 0.13, 0.33, 0.24], [TORSO, 0.03, 0.4, 0.42], [TORSO, 0.1, 0.3, 0.36], [TORSO, 0.13, 0.33, 0.24], [TORSO, 0, 0.2, -0.16], [TORSO, 0, 0.2, -0.17],
];
interface Kit { cloth: number; vest: number; helm: 'ball' | 'full' | 'cap' | 'hood' | 'bump' | 'visor'; helmC: number; skin: number; pack: 'none' | 'big' | 'med' | 'tools' | 'tubes' | 'belt'; stout: number; main: Arm; tool: Arm; mark: number }
export const KITS: Record<Soldier, Kit> = {
  rifle: { cloth: 0x7d7358, vest: 0x5a5a44, helm: 'ball', helmC: 0x6a664e, skin: 0xb07c58, pack: 'none', stout: 1, main: 'carbine', tool: 'grenade', mark: 0x8aa0a8 },
  breach: { cloth: 0x4a4e54, vest: 0x34363c, helm: 'visor', helmC: 0x2f3238, skin: 0x8a5a3e, pack: 'tubes', stout: 1.14, main: 'shotgun', tool: 'charge', mark: 0xc4643a },
  gunner: { cloth: 0x6f6a56, vest: 0x4c4636, helm: 'full', helmC: 0x57523f, skin: 0x9a6848, pack: 'big', stout: 1.24, main: 'lmg', tool: 'smoke', mark: 0x8f6a50 },
  marks: { cloth: 0x59603f, vest: 0x4a5236, helm: 'hood', helmC: 0x4c5534, skin: 0xc48a62, pack: 'none', stout: 0.94, main: 'sniper', tool: 'smoke', mark: 0x6b8056 },
  medic: { cloth: 0x7a7a70, vest: 0x586860, helm: 'cap', helmC: 0x5a6e66, skin: 0x74492f, pack: 'med', stout: 0.98, main: 'smg', tool: 'medkit', mark: 0xdde4e2 },
  engineer: { cloth: 0x6a5a48, vest: 0xa86a30, helm: 'bump', helmC: 0xc08030, skin: 0xd09a74, pack: 'tools', stout: 1.05, main: 'pdw', tool: 'welder', mark: 0xeea565 },
};

export function soldier(g: Geo, role: Soldier) {
  const l = KITS[role], s = l.stout, on = (b: number) => { g.bone = b; return g; }, C = (c: number, t: number = T.camo): Paint => ({ c, t }), S: Paint = { c: l.skin, t: T.skin }, V = C(l.vest, T.cloth), D: Paint = { c: 0x2a2a2c, t: T.cloth }, M: Paint = { c: 0x74787e, t: T.plate, k: Kind.metal }, B: Paint = { c: 0x2e2622, t: T.skin };
  on(HIPS).tube(0, 0.02, 0, 0.16 * s, 0.12 * s, 0.17 * s, 0.125 * s, 0.2, 8, C(l.cloth)); g.tube(0, 0.1, 0, 0.19 * s, 0.15 * s, 0.19 * s, 0.15 * s, 0.07, 8, D); for (const e of [-1, 1]) g.box(e * 0.17 * s, 0.05, 0.03, 0.07, 0.13, 0.12, V); g.box(0.19 * s, -0.08, 0.02, 0.06, 0.18, 0.09, D);
  on(TORSO).tube(0, 0.23, 0, 0.17 * s, 0.125 * s, 0.225 * s, 0.14 * s, 0.38, 8, C(l.cloth)); g.tube(0, 0.45, 0, 0.22 * s, 0.135 * s, 0.1, 0.09, 0.1, 8, C(l.cloth)); g.tube(0, 0.25, 0.005, 0.195 * s, 0.155 * s, 0.215 * s, 0.17 * s, 0.33, 8, V); g.box(0, 0.24, 0.165 * s, 0.26 * s, 0.25, 0.05, V); for (const x of [-0.08, 0, 0.08]) g.box(x * s, 0.17, 0.2 * s, 0.065, 0.13, 0.045, C(tone(l.vest, 0.85), T.cloth)); g.box(-0.17 * s, 0.42, 0.06, 0.07, 0.09, 0.05, D); g.box(0.11, 0.36, 0.17 * s, 0.06, 0.035, 0.02, { c: l.mark, t: T.skin });
  if (l.pack === 'big') { g.box(0, 0.24, -0.24, 0.4, 0.44, 0.2, C(tone(l.vest, 0.9), T.cloth)); g.box(0, 0.5, -0.24, 0.44, 0.14, 0.16, C(l.cloth)); } if (l.pack === 'med') { g.box(0, 0.24, -0.2, 0.32, 0.36, 0.15, C(0x6a7a70, T.cloth)); g.box(0, 0.26, -0.28, 0.2, 0.06, 0.02, { c: 0xdde4e2 }); g.box(0, 0.26, -0.28, 0.06, 0.2, 0.02, { c: 0xdde4e2 }); }
  if (l.pack === 'tools') { g.box(0, 0.2, -0.2, 0.32, 0.32, 0.14, { c: 0x8a5a2c, t: T.cloth }); g.pole([-0.1, 0.1, -0.3], [-0.12, 0.6, -0.26], 0.02, M); g.cyl(0.09, 0.3, -0.3, 0.06, 0.06, 0.34, 7, { c: 0x4a7078, t: T.skin, k: Kind.metal }); for (const e of [-1, 1]) g.box(e * 0.1, 0.33, 0.18 * s, 0.045, 0.3, 0.02, { c: 0xe8c890, t: T.skin }); } if (l.pack === 'tubes') for (const e of [-1, 1]) g.cyl(e * 0.08, 0.25, -0.2, 0.05, 0.05, 0.36, 7, { c: 0x8a4434, t: T.skin });
  if (role === 'marks') { for (let i = 0; i < 9; i++) { const a = -1.2 + i * 0.3; g.box(Math.sin(a + Math.PI) * 0.22, 0.34 - (i % 3) * 0.1, Math.cos(a + Math.PI) * 0.18, 0.06, 0.26, 0.03, { c: tone(0x5a6440, 0.8 + (i % 3) * 0.16), t: T.leaves }, { ry: a + Math.PI }); } }
  on(HEAD); g.place(0, 0, 0, 0, () => {
    const H = C(l.helmC, l.helm === 'cap' ? T.cloth : T.camo); g.tube(0, 0, 0, 0.06, 0.06, 0.06, 0.06, 0.12, 6, S); g.ball(0, 0.155, 0.01, 0.112, 0.142, 0.122, S, { n: 8 }); g.box(0, 0.14, 0.135, 0.035, 0.05, 0.04, S); for (const e of [-1, 1]) g.box(e * 0.045, 0.172, 0.122, 0.03, 0.026, 0.02, { c: 0x1c1720, t: T.skin }); g.tube(0, 0.05, 0.01, 0.12, 0.11, 0.1, 0.1, 0.1, 8, C(tone(l.cloth, 0.8), T.cloth));
    if (l.helm === 'cap') { g.ball(0, 0.22, -0.01, 0.13, 0.115, 0.135, H, { n: 8 }); g.box(0, 0.215, 0.17, 0.17, 0.02, 0.12, H, { rx: 0.15 }); g.box(0, 0.25, 0.125, 0.05, 0.05, 0.02, { c: 0xdde4e2 }); for (const e of [-1, 1]) g.box(e * 0.125, 0.15, 0, 0.04, 0.09, 0.08, D); }
    else if (l.helm === 'hood') { g.ball(0, 0.18, -0.03, 0.152, 0.165, 0.15, { c: l.helmC, t: T.leaves }, { n: 8 }); g.ball(0, 0.15, 0.052, 0.1, 0.12, 0.09, { c: 0x4a5038, t: T.camo }, { n: 8 }); g.box(0, 0.175, 0.13, 0.16, 0.035, 0.03, S); for (const e of [-1, 1]) g.box(e * 0.045, 0.175, 0.146, 0.03, 0.02, 0.01, { c: 0x1c1720 }); }
    else { g.ball(0, 0.2, -0.01, 0.142, 0.15, 0.152, H, { n: 8 }); g.tube(0, 0.18, -0.01, 0.152, 0.162, 0.142, 0.152, 0.06, 9, H); for (const e of [-1, 1]) g.box(e * 0.13, 0.12, -0.01, 0.04, 0.12, 0.1, D);
      if (l.helm === 'ball' || l.helm === 'full') { g.box(0, 0.255, 0.115, 0.21, 0.055, 0.05, D); for (const e of [-1, 1]) g.box(e * 0.05, 0.255, 0.142, 0.075, 0.04, 0.02, { c: 0x5a7a80, k: Kind.metal }); } if (l.helm === 'full') g.ball(0, 0.09, 0.05, 0.105, 0.08, 0.1, C(0x4a4438, T.cloth), { n: 8 });
      if (l.helm === 'visor') { g.box(0, 0.15, 0.142, 0.23, 0.2, 0.025, { c: 0x4a5a66, t: T.skin, k: Kind.metal }, { rx: -0.1 }); g.ball(0, 0.08, 0.04, 0.115, 0.09, 0.11, D, { n: 8 }); } if (l.helm === 'bump') { g.box(0, 0.32, -0.01, 0.06, 0.03, 0.26, H); g.box(0, 0.19, 0.16, 0.24, 0.02, 0.07, H); g.box(0, 0.26, 0.15, 0.08, 0.06, 0.04, { c: 0xfff2dc, k: Kind.flame }); } }
  }, 1.14);
  for (const [a, f] of [[ARM_L, FORE_L], [ARM_R, FORE_R]]) { on(a).tube(0, -0.13, 0, 0.062 * s, 0.064 * s, 0.08 * s, 0.082 * s, 0.32, 6, C(tone(l.cloth, 0.95))); if (role === 'breach' || role === 'gunner') g.box(0, -0.04, 0, 0.17 * s, 0.15, 0.18 * s, V, { taper: 0.8 }); g.box(0, -0.17, 0, 0.15 * s, 0.05, 0.15 * s, { c: l.mark, t: T.cloth }); on(f).tube(0, -0.11, 0, 0.052, 0.054, 0.06, 0.062, 0.24, 6, C(tone(l.cloth, 0.88))); g.ball(0, -0.27, 0, 0.052, 0.062, 0.057, D, { n: 6 }); }
  for (const [a, f] of [[LEG_L, SHIN_L], [LEG_R, SHIN_R]]) { on(a).tube(0, -0.21, 0, 0.072, 0.078, 0.092 * s, 0.1 * s, 0.46, 6, C(l.cloth)); on(f).tube(0, -0.12, 0, 0.066, 0.07, 0.072, 0.078, 0.26, 6, C(l.cloth)); g.box(0, 0.0, 0.05, 0.13, 0.14, 0.09, V); g.tube(0, -0.33, 0, 0.066, 0.072, 0.08, 0.084, 0.28, 6, B); g.box(0, -0.44, 0.055, 0.125, 0.09, 0.28, B); }
  const all = (_: string, f: () => void) => f(), with_ = (b: number, a: Arm, k: number) => { on(b).place(0, 0, 0, 0, () => gun(g, a, (n, f) => (n === 'mag' && !['shotgun'].includes(a) ? g.place(...magAt(a), 0, f) : all(n, f))), k); };
  with_(MAIN, l.main, 1.18); with_(SIDE, 'pistol', 1.25); with_(TOOL, l.tool, 1.3); with_(LAUNCHER, 'launcher', 1.15);
  on(JUMP).box(0, 0.05, -0.1, 0.34, 0.42, 0.16, { c: 0x5f666c, t: T.plate, k: Kind.metal }); for (const e of [-1, 1]) { g.tube(e * 0.13, 0.02, -0.14, 0.09, 0.09, 0.065, 0.065, 0.42, 8, { c: 0x8a8f94, t: T.plate, k: Kind.metal }); g.tube(e * 0.13, -0.25, -0.14, 0.1, 0.1, 0.05, 0.05, 0.12, 8, { c: 0x34343a, t: T.plate }); }
  on(SLUNG).place(-0.02, 0.05, 0, Math.PI / 2, () => { g.box(0, 0.02, 0.05, 0.05, 0.07, 0.7, { c: 0x34343a, t: T.plate, k: Kind.metal }); });
}
import { MAKES } from './guns';
const magAt = (a: Arm): [number, number, number] => MAKES[a].mag;

export interface Doing { speed: number; gone: number; tick: number; pitch: number; ground: boolean; vy: number; crouch: boolean; aim: boolean; run: boolean; arm: Arm | null; reload: number; melee: number; fired: number; jump: boolean; dead: boolean; t: number; seed: number; back: number; side: number; work: boolean; seat: boolean }
/** Eight drawings to a stride, as if somebody had drawn each one. */
export function soldierPose(d: Doing): Pose {
  const p = blank(SOLDIER_JOINTS.length), set = setter(p), a = d.arm; p.hide = [MAIN, SIDE, TOOL, LAUNCHER, SLUNG, ...(d.jump ? [] : [JUMP])]; const show = (b: number) => { p.hide = p.hide.filter((q) => q !== b); };
  if (d.dead) { const k = clamp(d.t / 0.45, 0, 1), e = k * k, over = d.seed % 2 ? 1 : -1; set(HIPS, over * 1.5 * e, 1.1 * k); set(HEAD, -0.1, 0.7 * k); set(ARM_L, over < 0 ? -0.15 : -2.1 * k, 0, -0.75 * k); set(ARM_R, -0.4, 0, 1 * k); set(FORE_L, -0.4 * k); set(FORE_R, -0.5 * k); set(LEG_L, 0, 0, -0.2 * k); set(LEG_R, over < 0 ? -0.3 * k : 0, 0, 0.1); set(SHIN_R, 0.5 * k); p.y = -0.7 * e; return p; }
  const stride = d.run ? 2.5 : 1.75, at = ((Math.floor((d.gone / stride) * 8) % 8) + 0.5) / 8, s = Math.sin(at * TAU), go = d.speed > 0.5, k = d.run ? 0.85 : clamp(d.speed / 5, 0.25, 0.55), fold = d.run ? 1.35 : 0.75, way = d.back < -0.3 ? -1 : 1, breath = Math.sin(d.tick * 0.05 + d.seed) * 0.012;
  const leg = (l: number, sh: number, q: number, e: number) => { const up = Math.max(0, Math.cos((at + q) * TAU)); set(l, -Math.sin((at + q) * TAU) * k * way, 0, e * 0.03 + d.side * Math.sin((at + q) * TAU) * 0.3); set(sh, 0.12 + up * fold); };
  if (!d.ground) { set(LEG_L, -0.7); set(SHIN_L, 1.1); set(LEG_R, 0.1); set(SHIN_R, 0.7); } else if (go) { leg(LEG_L, SHIN_L, 0, -1); leg(LEG_R, SHIN_R, 0.5, 1); p.y = -Math.abs(s) * 0.045 + 0.01; } else { set(LEG_L, -0.16, 0, -0.09); set(SHIN_L, 0.14); set(LEG_R, 0.14, 0, 0.09); set(SHIN_R, 0.12); p.y = -0.012; }
  if (d.crouch && d.ground) { set(LEG_L, -1.35 + (go ? s * 0.3 : 0), 0, -0.1); set(SHIN_L, 1.5); set(LEG_R, -0.25 - (go ? s * 0.3 : 0), 0, 0.1); set(SHIN_R, 1.75); p.y = -0.36; }
  if (d.seat) { set(LEG_L, -1.5, 0, -0.1); set(SHIN_L, 1.45); set(LEG_R, -1.5, 0, 0.1); set(SHIN_R, 1.45); p.y = -0.36; }
  const lean = d.run && go ? 0.28 : d.crouch ? 0.16 : 0.05, up = -d.pitch * 0.72; set(TORSO, lean + up + breath, 0.18 + (go ? s * 0.05 : 0)); set(HIPS, 0, go ? -s * 0.07 : 0); set(HEAD, -lean - d.pitch * 0.2, -0.18);
  const kick = Math.max(0, 1 - d.fired / 0.09) * 0.09;
  if (a === 'welder' || a === 'medkit' || a === 'grenade' || a === 'smoke' || a === 'charge' || a === 'mine') { show(TOOL); const w = d.work ? Math.sin(d.tick * 0.5) * 0.12 : 0; set(ARM_R, -0.9 + w, -0.2, 0.05); set(FORE_R, -0.75); set(ARM_L, -0.6, 0.3, -0.1); set(FORE_L, -1.1); if (d.fired < 0.35 && !d.work) { const t = d.fired < 0.12 ? 0 : 1; set(ARM_R, t ? -1.1 : -2.8, 0, 0.1); set(FORE_R, t ? -0.2 : -1); p.hide.push(TOOL); } }
  else if (a === 'pistol') { show(SIDE); set(ARM_R, -1.42 - kick, -0.34, 0.02); set(FORE_R, -0.22); set(ARM_L, -1.36 - kick, 0.52, 0); set(FORE_L, -0.35); set(SIDE, -lean - kick * 2, -0.18); }
  else if (a) { const b = a === 'launcher' ? LAUNCHER : MAIN; show(b); set(b, -lean * 0.9 - kick, -0.18); set(ARM_R, -0.62, -0.1, 0.22); set(FORE_R, -1.5, -0.15); set(ARM_L, -1.12, 0.55, 0); set(FORE_L, -0.62);
    if (d.run && go && d.fired > 0.4) { set(b, 0.75, -0.95, 0.1); set(ARM_L, -0.75 + s * 0.08, 0.35); set(FORE_L, -0.95); } }
  if (d.reload > 0) { const u = (d.tick % 26) / 26, q = u < 0.5 ? u * 2 : 2 - u * 2; set(ARM_L, -0.7 - q * 0.4, 0.4, 0); set(FORE_L, -1.4 + q * 0.4); set(MAIN, -0.35, -0.3, 0.25); set(HEAD, 0.25 - d.pitch * 0.2, -0.05); }
  if (d.melee < 0.32) { const q = d.melee < 0.07 ? 0 : d.melee < 0.2 ? 1 : 0.4; set(TORSO, 0.1 + q * 0.25 + up, -0.55 + q * 1.2); set(MAIN, -0.1, -1.1 + q * 0.4, 0.5); set(ARM_R, -0.8 - q * 0.6, 0, 0.3); set(FORE_R, -1.5 + q * 0.9); }
  return p;
}
export const SOLDIER_CHEST = 1.3;
