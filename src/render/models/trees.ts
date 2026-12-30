import type { TreeKind } from '../../sim/map';
import { type Geo, Kind, type Paint, rand, tone, type V } from '../geo';
import { T } from '../textures';

/** Late autumn. */
const LEAF: Record<string, number[]> = { birch: [0xa8703a, 0x9c5a34, 0x8f7440, 0xa6643a], oak: [0x8c4630, 0x7d5234, 0x9a5230, 0x74502e], pine: [0x31493f, 0x2b453c, 0x3a5142, 0x2d4048], bush: [0x4d5a3a, 0x6a5638, 0x7a4a34, 0x445640] };

/** A crown made of ragged cards, each lit as if it were part of a ball. That is what makes it read as leaves. */
function crown(g: Geo, m: V, r: V, n: number, size: number, c: number, seed: number) {
  for (let i = 0; i < n; i++) {
    // Even points on a sphere, pulled in a little at random.
    const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996 + seed, q = Math.sqrt(1 - y * y), k = 0.62 + rand(seed + i) * 0.38;
    const d: V = [Math.cos(a) * q, y, Math.sin(a) * q], p: V = [m[0] + d[0] * r[0] * k, m[1] + d[1] * r[1] * k, m[2] + d[2] * r[2] * k];
    const t = rand(seed + i * 3) * 3.14, s = size * (0.8 + rand(seed + i * 5) * 0.5), up = 0.75 + rand(seed + i * 7) * 0.25, lean = (rand(seed + i * 11) - 0.5) * 0.9;
    const nn: V = [d[0] * 0.85, d[1] * 0.8 + 0.35, d[2] * 0.85], l = Math.hypot(...nn);
    g.card(p, [Math.cos(t) * s, 0, Math.sin(t) * s], [-Math.sin(t) * s * lean, s * up, Math.cos(t) * s * lean], [nn[0] / l, nn[1] / l, nn[2] / l], { c: tone(c, 0.82 + rand(seed + i * 13) * 0.36), t: T.leaves, k: Kind.leaf });
  }
}

export function tree(g: Geo, kind: TreeKind, n: number) {
  const s = n * 17 + 5;
  if (kind === 'pine') {
    const h = 8.6 + n * 0.8, c = LEAF.pine[n]; g.cyl(0, h * 0.4, 0, 0.26, 0.1, h * 0.8, 6, { c: 0x5a4538, t: T.bark });
    const tiers = 8;
    for (let i = 0; i < tiers; i++) {
      const t = i / (tiers - 1), y = h * (0.2 + 0.76 * t), r = (1 - t) * 1.95 + 0.42, cards = Math.round(8 - t * 3);
      for (let k = 0; k < cards; k++) {
        const a = (k / cards) * 6.283 + i * 0.8 + rand(s + i * 9 + k) * 0.4, dx = Math.sin(a), dz = Math.cos(a), nn: V = [dx * 0.72, 0.69, dz * 0.72], q = 0.8 + rand(s + i + k * 5) * 0.35;
        // Boughs hang: the outer end of each card is lower than the inner.
        g.card([dx * r * 0.5, y - r * 0.2, dz * r * 0.5], [dz * r * 0.62, 0, -dx * r * 0.62], [-dx * r * 0.62 * q, r * 0.52 * q, -dz * r * 0.62 * q], nn, { c: tone(c, 0.78 + t * 0.35 + rand(s + k + i * 3) * 0.2), t: T.needles, k: Kind.leaf });
        if (k % 2) g.card([dx * r * 0.42, y - r * 0.25, dz * r * 0.42], [dx * r * 0.6, 0, dz * r * 0.6], [0, r * 0.5, 0], nn, { c: tone(c, 0.7 + t * 0.3), t: T.needles, k: Kind.leaf });
      }
    }
  } else if (kind === 'birch') {
    const h = 6.4 + n * 0.5, B: Paint = { c: 0xb8b0a4, t: T.birch }, c = LEAF.birch[n], bend = (rand(s) - 0.5) * 0.8;
    g.pole([0, 0, 0], [bend * 0.4, h * 0.5, 0], 0.15, B, 6); g.pole([bend * 0.4, h * 0.5, 0], [bend, h * 0.92, 0.1], 0.1, B, 5);
    for (let i = 0; i < 4; i++) { const a = i * 1.7 + n, y = h * (0.45 + i * 0.1); g.pole([bend * 0.5, y, 0], [bend + Math.sin(a) * 1.1, y + 0.9, Math.cos(a) * 1.1], 0.05, B); }
    crown(g, [bend, h * 0.78, 0], [1.25, h * 0.3, 1.25], 34, 0.62, c, s); crown(g, [bend + 0.5, h * 0.55, 0.3], [0.85, 0.8, 0.85], 11, 0.5, tone(c, 0.9), s + 40);
  } else if (kind === 'oak') {
    const W: Paint = { c: 0x5c483a, t: T.bark }, c = LEAF.oak[n]; g.cyl(0, 1.5, 0, 0.55, 0.36, 3, 8, W);
    for (let i = 0; i < 5; i++) { const a = i * 1.256 + n; g.pole([0, 2.7, 0], [Math.sin(a) * 1.9, 4.4 + rand(s + i), Math.cos(a) * 1.9], 0.15, W, 5); }
    crown(g, [0, 5.4, 0], [2.7, 1.9, 2.7], 62, 0.92, c, s);
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + n * 0.7; crown(g, [Math.sin(a) * 1.9, 4.5 + rand(s + i * 3) * 0.7, Math.cos(a) * 1.9], [1.3, 1, 1.3], 15, 0.75, tone(c, 0.88 + rand(s + i) * 0.25), s + 60 + i * 20); }
  } else if (kind === 'bush') crown(g, [0, 0.45, 0], [0.75, 0.55, 0.75], 18, 0.42, LEAF.bush[n], s);
  else {
    const W: Paint = { c: 0x6e6259, t: T.bark }; g.cyl(0, 1.9, 0, 0.3, 0.14, 3.8, 6, W);
    for (let i = 0; i < 7; i++) { const a = i * 2.4 + n, y = 1.8 + i * 0.36, r = 1.3 - i * 0.1; g.pole([0, y, 0], [Math.sin(a) * r, y + 0.8, Math.cos(a) * r], 0.06, W); g.pole([Math.sin(a) * r * 0.6, y + 0.48, Math.cos(a) * r * 0.6], [Math.sin(a + 0.6) * r, y + 1.35, Math.cos(a + 0.6) * r], 0.035, W); }
  }
}
