/** The commander's view: high up, looking down and north, with the cursor free. */
import { clamp } from '../../sim/maths';
import { footing, HALF } from '../../sim/map';
import type { Shot } from '../shot';
import type { Cam } from './cam';

export class Above {
  x = 0; z = 0; high = 46; private h = 46; private gx = 0; private gz = 0; private y = 0; tilt = 1.02; yaw = 0;
  go(x: number, z: number, now = false) { this.x = clamp(x, -HALF + 20, HALF - 20); this.z = clamp(z, -HALF + 20, HALF - 20); if (now) { this.gx = this.x; this.gz = this.z; this.y = footing(x, z); this.h = this.high; } }
  zoom(n: number) { this.high = clamp(this.high * 1.13 ** n, 20, 95); }
  move(x: number, z: number, dt: number) { const v = this.high * 1.15 * dt; this.go(this.x + x * v, this.z + z * v); }
  cam(dt: number, side: 0 | 1, who: number): Cam { const k = 1 - Math.exp(-dt * 12); this.gx += (this.x - this.gx) * k; this.gz += (this.z - this.gz) * k; this.h += (this.high - this.h) * k; this.y += (footing(this.gx, this.gz) - this.y) * k * 0.5; const reach = this.h / Math.tan(this.tilt); return { x: this.gx - Math.sin(this.yaw) * reach, y: this.y + this.h, z: this.gz - Math.cos(this.yaw) * reach, yaw: this.yaw, pitch: -this.tilt, roll: 0, fov: 0.82, above: true, reach, veil: true, side, who, hands: false }; }
  /** Which bit of ground a point on the screen is over. `sx` and `sy` run from -1 to 1, up being more. */
  under(s: Shot, sx: number, sy: number): [number, number] { const d = [0, 1, 2].map((i) => s.fwd[i] + s.right[i] * sx * s.hx + s.up[i] * sy * s.hy), e = s.eye; let y = this.y; for (let n = 0; n < 5; n++) { const t = (y - e[1]) / Math.min(-0.05, d[1]); y = footing(clamp(e[0] + d[0] * t, -HALF, HALF), clamp(e[2] + d[2] * t, -HALF, HALF)); } const t = (y - e[1]) / Math.min(-0.05, d[1]); return [clamp(e[0] + d[0] * t, -HALF + 2, HALF - 2), clamp(e[2] + d[2] * t, -HALF + 2, HALF - 2)]; }
}
/** Where a point in the world lands on the screen, from 0 to 1 with down being more, or nothing if it is behind. */
export function screen(s: Shot, x: number, y: number, z: number): [number, number, number] | null { const dx = x - s.eye[0], dy = y - s.eye[1], dz = z - s.eye[2], f = dx * s.fwd[0] + dy * s.fwd[1] + dz * s.fwd[2]; if (f < 0.1) return null; return [0.5 + (dx * s.right[0] + dy * s.right[1] + dz * s.right[2]) / (f * s.hx) / 2, 0.5 - (dx * s.up[0] + dy * s.up[1] + dz * s.up[2]) / (f * s.hy) / 2, f]; }
