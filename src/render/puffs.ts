import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { type Mark, rand } from './geo';

/** Smoke, flames and embers. Each is a square that knows where it came from and when it was born; the shader does the rest. */
export function makePuffs(scene: Scene, marks: Mark[]): Mesh {
  const pos: number[] = [], nor: number[] = [], tex: number[] = [], idx: number[] = []; let n = 0;
  const add = (m: Mark, kind: number, seed: number, spread: number) => {
    const x = m.x + (rand(n) - 0.5) * spread, z = m.z + (rand(n + 0.5) - 0.5) * spread;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x, m.y, z); nor.push(a, b, seed); tex.push(kind, 0, 0); }
    idx.push(n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3); n++;
  };
  marks.forEach((m, k) => {
    if (m.kind === 'smoke') for (let i = 0; i < 16; i++) add(m, 0, (i + rand(k)) / 16, 0.2);
    if (m.kind === 'flame') { for (let i = 0; i < 11; i++) add(m, 1, (i + rand(k)) / 11, 0.42); for (let i = 0; i < 7; i++) add(m, 2, (i + rand(k)) / 7, 0.5); }
  });
  const m = new Mesh('puffs', scene), d = new VertexData(); d.positions = pos; d.normals = nor; d.indices = idx; d.applyToMesh(m);
  m.setVerticesBuffer(new VertexBuffer(scene.getEngine(), tex, 'tex', false, false, 3)); m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.doNotSyncBoundingInfo = true; return m;
}
