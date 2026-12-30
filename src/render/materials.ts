import './shaders';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Matrix, Vector2, Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import type { Scene } from '@babylonjs/core/scene';
import type { V } from './geo';

const UNIFORMS = ['world', 'VP', 'sunVP', 'eye', 'fwd', 'right', 'up', 'focus', 'persp', 'sunDir', 'sunCol', 'skyCol', 'dirtCol', 'fogCol', 'topCol', 'fogP', 'lampP', 'lampC', 'time', 'gust', 'wet', 'rain', 'night', 'dull', 'above', 'power', 'torchP', 'torchD', 'anchor', 'sheet', 'cell', 'tilt', 'span', 'clean'];
const SAMPLERS = ['tiles', 'splat', 'sunMap', 'bones', 'look', 'shape', 'growth'];
export type Value = number | V | [number, number] | [number, number, number, number] | Matrix;

/** One shader and the numbers it is fed. Most numbers are the same for every material, so they are set on a whole list at once. */
export function material(scene: Scene, name: string, shader = name, twoSided = false): ShaderMaterial {
  const m = new ShaderMaterial(name, scene, shader, { attributes: ['position', 'normal', 'color', 'tex', 'bone', ...(['figure', 'figshade'].includes(shader) ? ['who'] : [])], uniforms: UNIFORMS, samplers: SAMPLERS });
  m.backFaceCulling = !twoSided;
  return m;
}
export function feed(list: ShaderMaterial[], values: Record<string, Value>) {
  for (const k in values) {
    const v = values[k];
    if (typeof v === 'number') for (const m of list) m.setFloat(k, v);
    else if (v instanceof Matrix) for (const m of list) m.setMatrix(k, v);
    else if (v.length === 2) { const q = new Vector2(v[0], v[1]); for (const m of list) m.setVector2(k, q); }
    else if (v.length === 3) { const q = new Vector3(v[0], v[1], v[2]); for (const m of list) m.setVector3(k, q); }
    else { const q = new Vector4(v[0], v[1], v[2], v[3]); for (const m of list) m.setVector4(k, q); }
  }
}
export const wire = (list: ShaderMaterial[], textures: Record<string, BaseTexture>) => { for (const m of list) for (const k in textures) m.setTexture(k, textures[k]); };
