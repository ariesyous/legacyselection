/** Bones: how a body is hung together, and where each part has got to. */
import { clamp } from '../../sim/maths';

/** Each bone's parent and where it joins on. */
export type Joints = [number, number, number, number][];
/** Three turns a bone, how far the whole body has risen and slid, and which bones are put away. */
export interface Pose { r: number[]; y: number; z: number; hide: number[] }
export const blank = (n: number): Pose => ({ r: new Array(n * 3).fill(0), y: 0, z: 0, hide: [] });
export const setter = (p: Pose) => (b: number, x: number, y = 0, z = 0) => { p.r[b * 3] = x; p.r[b * 3 + 1] = y; p.r[b * 3 + 2] = z; };

/** Works out where every bone ends up and writes it as three rows of a matrix each. */
export function solve(out: Float32Array, at: number, p: Pose, tall: number, joints: Joints, moved?: Record<number, [number, number, number]>) {
  const m: number[][] = [];
  for (let b = 0; b < joints.length; b++) {
    if (p.hide.includes(b) || (joints[b][0] >= 0 && !m[joints[b][0]].length)) { m.push([]); out.fill(0, at + b * 12, at + b * 12 + 12); continue; }
    const [parent, jx, jy, jz] = joints[b], q0 = moved?.[b], ox = jx + (q0?.[0] ?? 0), oy = jy + (q0?.[1] ?? 0), oz = jz + (q0?.[2] ?? 0), rx = p.r[b * 3], ry = p.r[b * 3 + 1], rz = p.r[b * 3 + 2];
    const sx = Math.sin(rx), cx = Math.cos(rx), sy = Math.sin(ry), cy = Math.cos(ry), sz = Math.sin(rz), cz = Math.cos(rz);
    // Turn about z, then x, then y, the same order the shape builder uses.
    const l = [cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx, ox, cx * sz, cx * cz, -sx, oy + (b === 0 ? p.y : 0), -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx, oz + (b === 0 ? p.z : 0)];
    const q = parent < 0 ? [tall, 0, 0, 0, 0, tall, 0, 0, 0, 0, tall, 0] : m[parent], o: number[] = new Array(12);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) o[i * 4 + j] = q[i * 4] * l[j] + q[i * 4 + 1] * l[4 + j] + q[i * 4 + 2] * l[8 + j] + (j === 3 ? q[i * 4 + 3] : 0);
    m.push(o); for (let i = 0; i < 12; i++) out[at + b * 12 + i] = o[i];
  }
}
/** 0 to 1 and back, for one thing done once. */
export const arc = (t: number, up: number, down: number) => (t < up ? t / up : clamp(1 - (t - up) / down, 0, 1));
export const TAU = Math.PI * 2;
