/** The view from inside somebody's head. */
import { floorAt, ray, roofAt } from '../../sim/bodies';
import { clamp, wrap } from '../../sim/maths';
import { eyeOf } from '../../sim/fight';
import { footing } from '../../sim/map';
import { ARMS, isForm, kitOf, ROLES } from '../../sim/tuning';
import type { Fighter, World } from '../../sim/types';
import type { Hold } from '../models/hands';
import type { Cam } from './cam';

const ease = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt));
export class Eyes {
  /** How far out to zoom overall, chosen in the settings. */ wide = 1; /** Whether the head moves with the feet. */ bob = 1; hold: Hold | null = null; private aim = 0; private run = 0; private guard = 0; private air = 0; private eye = 1.6; private roll = 0; private fov = 1.13; private pace = 0; private jolt = 0; private dip = 0; private who = 0; private role = ''; private fell = 0; private lamp = 0;
  /** Something shook the ground: how hard, from 0 to 1. */ shake(n: number) { this.jolt = Math.min(1, this.jolt + n); }
  land(n: number) { this.dip = Math.min(0.3, n * 0.04); }

  update(w: World, f: Fighter, k: number, dt: number, time: number, yaw: number, pitch: number, swing: [number, number], night: number): Cam {
    const info = ROLES[f.role], seam = isForm(f.role), jumped = this.who !== f.id || Math.hypot(f.x - f.px, f.z - f.pz) > 3 || (this.fell > 0 && !f.dead); this.who = f.id; if (this.role !== f.role) { this.role = f.role; this.eye = info.eye; this.fov = info.fov; }
    const x = f.px + (f.x - f.px) * k, z = f.pz + (f.z - f.pz) * k; let y = f.py + (f.y - f.py) * k; const kit = kitOf(f), arm = kit[f.arm] ?? kit[0], a = ARMS[arm]; this.jolt = Math.max(0, this.jolt - dt * 1.9); this.dip = ease(this.dip, 0, 8, dt);
    if (f.dead) { // Looking down at where you were, from a little way up.
      this.fell = Math.min(1, this.fell + dt * 0.5); const up = 1 + this.fell * 3.4, back = this.fell * 2.6, gx = x - Math.sin(yaw) * back, gz = z - Math.cos(yaw) * back, roof = roofAt(x, z, y + 1), cy = Math.min(y + up, roof - 0.4); this.hold = null; const free = ray(x, cy, z, -Math.sin(yaw), 0, -Math.cos(yaw), back + 0.3) - 0.3, q = clamp(free / Math.max(0.01, back), 0, 1); return { x: x + (gx - x) * q, y: Math.max(cy, footing(gx, gz) + 0.6), z: z + (gz - z) * q, yaw, pitch: -0.35 - this.fell * 0.45, roll: 0, fov: 1.13 * this.wide, above: false, who: f.id, hands: false, jumped };
    }
    this.fell = 0; const lean = Math.min(1, f.speed / Math.max(4, info.walk)); this.pace = ease(this.pace, f.ground || f.wall ? lean : 0, 9, dt); this.aim = ease(this.aim, f.aim ? 1 : 0, 16, dt); this.run = ease(this.run, f.speed > info.walk * 1.15 && !f.aim ? 1 : 0, 9, dt); this.guard = ease(this.guard, f.guard ? 1 : 0, 18, dt); this.air = ease(this.air, f.ground || f.wall ? 0 : clamp(f.vy / 6, -1, 1), 7, dt); this.eye = ease(this.eye, eyeOf(f), 12, dt);
    const step = (f.gone / (seam ? 1.5 : 1.7)) * Math.PI, bob = this.bob * this.pace * (1 - this.aim * 0.8) * (info.fly ? 0.2 : 1), up = Math.abs(Math.cos(step)) * 0.045 * bob * (seam ? 0.7 : 1);
    // Going up a wall tips the head towards it.
    let want = 0; if (f.wall) { const s = Math.sin(yaw), c = Math.cos(yaw), left = ray(x, y + 0.5, z, -c, 0, s, 1.4), right = ray(x, y + 0.5, z, c, 0, -s, 1.4); want = left < right && left < 1.3 ? 0.42 : right < 1.3 ? -0.42 : 0; } else if (info.fly) want = clamp(wrap(swing[0]) * -2.2 - (f.vx * Math.cos(yaw) - f.vz * Math.sin(yaw)) * 0.012, -0.3, 0.3); this.roll = ease(this.roll, want + Math.sin(step) * 0.004 * bob, 8, dt);
    const zoom = 1 + ((f.role === 'gunner' ? 1.2 : a.zoom) - 1) * this.aim, dash = f.dash > 0 ? 1.12 : 1 + this.run * 0.045; this.fov = ease(this.fov, info.fov * dash, 9, dt); const fov = 2 * Math.atan(Math.tan((this.fov * this.wide) / 2) / zoom), j = this.jolt * this.jolt, n = (q: number) => Math.sin(time * q) * Math.cos(time * q * 0.63 + q);
    y += this.eye + up - this.dip; const over = roofAt(x, z, f.y + 0.4); y = Math.min(y, over - 0.12); y = Math.max(y, floorAt(x, z, f.y + 0.5) + 0.2); const flinch = f.hurt < 0.3 ? Math.sin((f.hurt / 0.3) * Math.PI) * 0.012 : 0, tilt = pitch + f.kick * (0.32 + this.aim * 0.14) + n(47) * j * 0.05 + flinch, q = yaw + Math.sin(step * 0.5) * 0;
    const s = Math.sin(q), c = Math.cos(q), inside = over < f.y + 30; this.lamp = ease(this.lamp, clamp(night * 1.4 + (inside ? 0.45 : 0) - 0.15, 0, 1), 3, dt);
    this.hold = f.grow > 0 ? null : { role: f.role, arm, fired: f.fired, bit: f.bit, struck: f.struck, reload: f.reload > 0 ? 1 - f.reload / a.reload : -1, swap: f.swap / 0.42, aim: this.aim, run: this.run, guard: this.guard, dash: f.dash > 0 ? 1 : 0, air: this.air, step, pace: this.pace * (0.4 + this.run * 0.6), sway: [clamp(-swing[0] * 2.2, -1, 1), clamp(swing[1] * 2.2, -1, 1)], kick: clamp(f.kick * 9, 0, 1), time, work: f.working, swing: Math.floor(w.time * 1.7) + f.kills, hurt: f.hurt };
    const cp = Math.cos(tilt);
    return { x, y, z, yaw: q + n(39) * j * 0.04, pitch: tilt, roll: this.roll + n(31) * j * 0.05, fov, above: false, who: f.id, hands: !(this.aim > 0.8 && arm === 'sniper') && !!this.hold, jumped, inside, torch: this.lamp > 0.02 ? { at: [x + c * 0.2, y - 0.1, z - s * 0.2], way: [s * cp, Math.sin(tilt), c * cp], k: this.lamp * (seam ? 0.55 : 1) } : null };
  }
}
