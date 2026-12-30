import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { T, TILE } from './textures';

export type V = [number, number, number];
/** What a surface is, as far as light is concerned. Travels to the shader in vertex alpha. */
export const Kind = { plain: 8, mesh: 7, metal: 6, grass: 5, leaf: 4, glow: 3, flame: 2, window: 1, sign: 0 } as const;
/** A coat of paint: a colour, a texture to put it on with, and what kind of thing it is. */
export interface Paint { c: number; t?: number; k?: number }
export interface Opts { rx?: number; ry?: number; rz?: number; /** Turn the texture's grain a quarter. */ turn?: boolean; /** Shade as if curved. */ round?: boolean }

const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** The same roll every time for the same number. For scenery, where nothing depends on it. */
export const rand = (n: number) => { const s = Math.sin(n * 127.1 + 3.3) * 43758.5453; return s - Math.floor(s); };
/** Lighten or darken a colour. */
export const tone = (c: number, k: number) => { const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k))); return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255); };

/** Somewhere that burns, smokes or glows, noted while building so that lights and effects can be put there later. */
export interface Mark { kind: 'smoke' | 'flame' | 'lamp' | 'window'; x: number; y: number; z: number; n: number; /** Dimmer than most, if set. */ k?: number }

/** Collects textured convex shapes into one mesh. `place` moves and turns everything built inside it. */
export class Geo {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private tex: number[] = []; private bon: number[] = []; private idx: number[] = [];
  private stack: { x: number; y: number; z: number; s: number; c: number; k: number }[] = [];
  readonly marks: Mark[] = [];
  /** Which bone new shapes hang from, and whose. Only people and animals use it. */
  bone = 0; row = 0;
  private count = 0;
  get empty() { return !this.idx.length; }

  place(x: number, y: number, z: number, yaw: number, f: (g: this) => void, k = 1) {
    this.stack.push({ x, y, z, s: Math.sin(yaw), c: Math.cos(yaw), k }); f(this); this.stack.pop(); return this;
  }
  private out(p: V, way = false): V {
    let [x, y, z] = p;
    for (let i = this.stack.length - 1; i >= 0; i--) {
      const q = this.stack[i], k = way ? 1 : q.k; [x, z] = [(x * q.c + z * q.s) * k, (z * q.c - x * q.s) * k]; y *= k;
      if (!way) { x += q.x; y += q.y; z += q.z; }
    }
    return [x, y, z];
  }
  mark(kind: Mark['kind'], x: number, y: number, z: number, n = 0) { const [a, b, c] = this.out([x, y, z]); this.marks.push({ kind, x: a, y: b, z: c, n }); return this; }

  private rgba(p: Paint) { return [((p.c >> 16) & 255) / 255, ((p.c >> 8) & 255) / 255, (p.c & 255) / 255, (p.k ?? Kind.plain) / 8]; }
  private tri(v: V[], n: V[], uv: [number, number][], p: Paint, face: V) {
    // Babylon treats (a-b)x(c-b) as the front side.
    const flip = dot(cross(sub(v[0], v[1]), sub(v[2], v[1])), face) < 0, c = this.rgba(p), k = this.pos.length / 3;
    for (const i of flip ? [0, 2, 1] : [0, 1, 2]) {
      this.pos.push(...this.out(v[i])); this.nor.push(...this.out(n[i], true)); this.col.push(...c); this.tex.push(uv[i][0], uv[i][1], p.t ?? T.plain); this.bon.push(this.bone, this.row);
    }
    this.idx.push(k, k + 1, k + 2);
  }

  convex(verts: V[], faces: number[][], at: V, p: Paint, o: Opts = {}) {
    const { rx = 0, ry = 0, rz = 0 } = o;
    const [sx, cx, sy, cy, sz, cz] = [Math.sin(rx), Math.cos(rx), Math.sin(ry), Math.cos(ry), Math.sin(rz), Math.cos(rz)];
    const spin = ([x, y, z]: V): V => { [x, y] = [x * cz - y * sz, x * sz + y * cz]; [y, z] = [y * cx - z * sx, y * sx + z * cx]; return [x * cy + z * sy, y, z * cy - x * sy]; };
    const mid = verts.reduce<V>((m, v) => [m[0] + v[0] / verts.length, m[1] + v[1] / verts.length, m[2] + v[2] / verts.length], [0, 0, 0]);
    const vs = verts.map((v): V => { const q = spin(v); return [q[0] + at[0], q[1] + at[1], q[2] + at[2]]; });
    const flat = faces.map((f) => { let n = unit(cross(sub(verts[f[1]], verts[f[0]]), sub(verts[f[2]], verts[f[0]]))); if (dot(n, sub(verts[f[0]], mid)) < 0) n = [-n[0], -n[1], -n[2]]; return n; });
    const soft = verts.map((_, i): V => unit(faces.reduce<V>((s, f, k) => (f.includes(i) ? [s[0] + flat[k][0], s[1] + flat[k][1], s[2] + flat[k][2]] : s), [0, 0, 0])));
    // Every part starts at a different place in its texture, or a row of beams would all have the same knot.
    const ou = Math.floor(rand(++this.count) * 128) / 128, ov = Math.floor(rand(this.count + 0.5) * 128) / 128;
    faces.forEach((f, k) => {
      const n = flat[k], along = Math.abs(n[1]) > 0.98 ? ([1, 0, 0] as V) : unit(cross([0, 1, 0], n)), up = Math.abs(n[1]) > 0.98 ? ([0, 0, 1] as V) : cross(n, along);
      const uv = f.map((i): [number, number] => { const a = dot(verts[i], along) / TILE, b = dot(verts[i], up) / TILE; return o.turn ? [b + ou, a + ov] : [a + ou, b + ov]; });
      const ns = f.map((i) => spin(o.round ? unit([soft[i][0] + n[0] * 0.3, soft[i][1] + n[1] * 0.3, soft[i][2] + n[2] * 0.3]) : n)), fn = spin(n);
      for (let i = 1; i < f.length - 1; i++) this.tri([vs[f[0]], vs[f[i]], vs[f[i + 1]]], [ns[0], ns[i], ns[i + 1]], [uv[0], uv[i], uv[i + 1]], p, fn);
    });
    return this;
  }

  /** Box centred at x,y,z. `taper` shrinks the top. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, p: Paint, o: Opts & { taper?: number } = {}) {
    const a = w / 2, b = h / 2, c = d / 2, t = o.taper ?? 1;
    return this.convex(
      [[-a, -b, -c], [a, -b, -c], [a, -b, c], [-a, -b, c], [-a * t, b, -c * t], [a * t, b, -c * t], [a * t, b, c * t], [-a * t, b, c * t]],
      [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], [x, y, z], p, o);
  }
  /** Upright tube centred at x,y,z, oval if you like: bottom radii, then top radii. */
  tube(x: number, y: number, z: number, ax: number, az: number, bx: number, bz: number, h: number, n: number, p: Paint, o: Opts = {}) {
    const vs: V[] = [], low: number[] = [], high: number[] = [], faces: number[][] = [];
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2, j = (i + 1) % n;
      vs.push([Math.sin(a) * ax, -h / 2, Math.cos(a) * az], [Math.sin(a) * bx, h / 2, Math.cos(a) * bz]);
      low.push(i * 2); high.push(i * 2 + 1); faces.push([i * 2, j * 2, j * 2 + 1, i * 2 + 1]);
    }
    return this.convex(vs, [low, high, ...faces], [x, y, z], p, { round: true, ...o });
  }
  cyl(x: number, y: number, z: number, r0: number, r1: number, h: number, n: number, p: Paint, o: Opts = {}) { return this.tube(x, y, z, r0, r0, r1, r1, h, n, p, o); }
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, p: Paint, o: Opts & { n?: number; rough?: number } = {}) {
    const n = o.n ?? 8, m = Math.max(3, Math.floor(n / 2)), vs: V[] = [[0, ry, 0], [0, -ry, 0]], faces: number[][] = [];
    for (let j = 1; j < m; j++) for (let i = 0; i < n; i++) {
      const q = (j / m) * Math.PI, a = (i / n) * Math.PI * 2, k = 1 + (o.rough ? (rand(i * 7 + j * 31 + x * 3 + z) - 0.5) * o.rough : 0);
      vs.push([Math.sin(q) * Math.sin(a) * rx * k, Math.cos(q) * ry * k, Math.sin(q) * Math.cos(a) * rz * k]);
    }
    const at = (j: number, i: number) => 2 + (j - 1) * n + (i % n);
    for (let i = 0; i < n; i++) {
      faces.push([0, at(1, i), at(1, i + 1)], [1, at(m - 1, i), at(m - 1, i + 1)]);
      for (let j = 1; j < m - 1; j++) faces.push([at(j, i), at(j, i + 1), at(j + 1, i + 1), at(j + 1, i)]);
    }
    return this.convex(vs, faces, [x, y, z], p, { round: !o.rough, ...o });
  }
  /** A straight pole between two points. */
  pole(a: V, b: V, r: number, p: Paint, n = 4) {
    const d = sub(b, a), h = Math.hypot(...d), yaw = Math.atan2(d[0], d[2]), lean = Math.acos(Math.max(-1, Math.min(1, d[1] / h)));
    return this.tube((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r, r, r, r, h, n, p, { rx: lean, ry: yaw, round: n > 4 });
  }
  /** One flat sheet: a middle, half its width and half its height as arrows, and the way it should catch the light. */
  card(m: V, r: V, u: V, n: V, p: Paint, uv: [number, number, number, number] = [0, 0, 1, 1]) {
    const at = (a: number, b: number): V => [m[0] + r[0] * a + u[0] * b, m[1] + r[1] * a + u[1] * b, m[2] + r[2] * a + u[2] * b], face = cross(u, r);
    const q = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], t: [number, number][] = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]];
    this.tri([q[0], q[1], q[2]], [n, n, n], [t[0], t[1], t[2]], p, face); this.tri([q[0], q[2], q[3]], [n, n, n], [t[0], t[2], t[3]], p, face);
    return this;
  }
  /** One triangle with its own normals, for the ground. */
  sheet(v: V[], n: V[]) { this.tri(v, n, [[0, 0], [0, 0], [0, 0]], { c: 0xffffff }, [0, 1, 0]); return this; }

  build(name: string, scene: Scene): Mesh {
    const m = new Mesh(name, scene), d = new VertexData(), e = scene.getEngine();
    d.positions = this.pos; d.normals = this.nor; d.colors = this.col; d.indices = this.idx;
    d.applyToMesh(m);
    m.setVerticesBuffer(new VertexBuffer(e, this.tex, 'tex', false, false, 3));
    m.setVerticesBuffer(new VertexBuffer(e, this.bon, 'bone', false, false, 2));
    m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.doNotSyncBoundingInfo = true;
    return m;
  }
}
