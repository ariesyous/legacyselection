import { Matrix } from '@babylonjs/core/Maths/math.vector';
import type { V } from './geo';

const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot3 = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** A point of view, with or without perspective. The sun has one too. Kept as plain arrows so that shaders can walk it both ways. */
export class Shot {
  eye: V = [0, 0, 0]; right: V = [1, 0, 0]; up: V = [0, 1, 0]; fwd: V = [0, 0, 1];
  /** Half the picture's width and height: metres without perspective, or metres at one metre away with it. */
  hx = 1; hy = 1; persp = false; near = 0.3; far = 200;
  readonly m = new Matrix();

  aim(yaw: number, pitch: number) {
    this.fwd = [Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
    this.right = [Math.cos(yaw), 0, -Math.sin(yaw)]; this.up = cross(this.fwd, this.right);
  }
  /** Fill in the matrix. Call it once everything else is set. */
  settle() {
    const { eye: e, right: r, up: u, fwd: f, near: n, far: q } = this, d = dot3(f, e);
    const [a, b] = this.persp ? [(q + n) / (q - n), (-2 * q * n) / (q - n)] : [2 / (q - n), -(q + n) / (q - n)];
    const x = [r[0] / this.hx, r[1] / this.hx, r[2] / this.hx, -dot3(r, e) / this.hx], y = [u[0] / this.hy, u[1] / this.hy, u[2] / this.hy, -dot3(u, e) / this.hy];
    const z = [f[0] * a, f[1] * a, f[2] * a, -d * a + b], w = this.persp ? [f[0], f[1], f[2], -d] : [0, 0, 0, 1];
    Matrix.FromValuesToRef(x[0], y[0], z[0], w[0], x[1], y[1], z[1], w[1], x[2], y[2], z[2], w[2], x[3], y[3], z[3], w[3], this.m);
    return this;
  }
  /** World to picture, each way from -1 to 1, with depth. */
  project(p: V): { x: number; y: number; d: number } {
    const o: V = [p[0] - this.eye[0], p[1] - this.eye[1], p[2] - this.eye[2]], d = dot3(o, this.fwd), k = this.persp ? Math.max(0.01, d) : 1;
    return { x: dot3(o, this.right) / this.hx / k, y: dot3(o, this.up) / this.hy / k, d };
  }
}
