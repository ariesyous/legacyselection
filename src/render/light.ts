/** What the light is doing at any hour and in any weather. */
import type { Sky } from '../sim/types';
import { clamp, smooth } from '../sim/maths';
import type { V } from './geo';

export interface Light { sunDir: V; sunCol: V; skyCol: V; dirtCol: V; fogCol: V; topCol: V; /** Where haze starts, how thick it is, how much mist lies low, and how deep. */ fogP: [number, number, number, number]; night: number; dull: number; lift: V; gust: number; expose: number }

interface Stop { h: number; sun: V; sky: V; dirt: V; fog: V; top: V }
// Colours are in real light, so 1 is a sunny wall and night is a few hundredths.
const STOPS: Stop[] = [
  { h: 0, sun: [0.17, 0.25, 0.42], sky: [0.070, 0.098, 0.185], dirt: [0.032, 0.036, 0.062], fog: [0.022, 0.034, 0.075], top: [0.006, 0.010, 0.034] },
  { h: 4.6, sun: [0.15, 0.22, 0.38], sky: [0.074, 0.100, 0.185], dirt: [0.034, 0.038, 0.062], fog: [0.036, 0.046, 0.09], top: [0.010, 0.016, 0.050] },
  { h: 6, sun: [0.0, 0.0, 0.0], sky: [0.16, 0.16, 0.24], dirt: [0.07, 0.06, 0.07], fog: [0.40, 0.25, 0.23], top: [0.07, 0.11, 0.24] },
  { h: 7.2, sun: [1.5, 0.82, 0.42], sky: [0.26, 0.29, 0.38], dirt: [0.13, 0.10, 0.09], fog: [0.62, 0.44, 0.33], top: [0.14, 0.25, 0.45] },
  { h: 10, sun: [1.6, 1.3, 0.94], sky: [0.27, 0.33, 0.43], dirt: [0.19, 0.16, 0.13], fog: [0.50, 0.57, 0.62], top: [0.13, 0.29, 0.52] },
  { h: 14, sun: [1.65, 1.32, 0.94], sky: [0.27, 0.33, 0.43], dirt: [0.20, 0.16, 0.13], fog: [0.50, 0.56, 0.60], top: [0.13, 0.28, 0.50] },
  { h: 16.6, sun: [2.5, 1.5, 0.76], sky: [0.27, 0.31, 0.42], dirt: [0.17, 0.13, 0.10], fog: [0.60, 0.46, 0.36], top: [0.13, 0.24, 0.43] },
  { h: 17.6, sun: [1.35, 0.56, 0.22], sky: [0.21, 0.20, 0.31], dirt: [0.11, 0.08, 0.08], fog: [0.55, 0.28, 0.20], top: [0.10, 0.13, 0.29] },
  { h: 18.4, sun: [0.0, 0.0, 0.0], sky: [0.115, 0.110, 0.205], dirt: [0.05, 0.04, 0.06], fog: [0.22, 0.125, 0.165], top: [0.035, 0.045, 0.13] },
  { h: 20, sun: [0.15, 0.22, 0.38], sky: [0.072, 0.098, 0.185], dirt: [0.032, 0.036, 0.062], fog: [0.030, 0.042, 0.088], top: [0.008, 0.013, 0.042] },
  { h: 24, sun: [0.17, 0.25, 0.42], sky: [0.070, 0.098, 0.185], dirt: [0.032, 0.036, 0.062], fog: [0.022, 0.034, 0.075], top: [0.006, 0.010, 0.034] },
];
const mix = (a: V, b: V, k: number): V => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const grey = (c: V, k: number, m = 1): V => { const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; return mix([c[0] * m, c[1] * m, c[2] * m], [l * 0.94 * m, l * 1.0 * m, l * 1.1 * m], k); };

export function lightAt(s: Sky): Light {
  const h = s.hour, i = Math.max(1, STOPS.findIndex((q) => q.h >= h)), a = STOPS[i - 1], b = STOPS[i], k = clamp((h - a.h) / (b.h - a.h), 0, 1);
  const up = h > 6.05 && h < 18.35, t = ((up ? h - 6 : (h + 6) % 24) / 12) * Math.PI;
  // East to west by way of the south. The moon follows the same road twelve hours behind, and never gets very low.
  const d: V = [Math.cos(t) * 0.86, Math.max(0.1, Math.sin(t)) * (up ? 0.95 : 0.8) + (up ? 0.04 : 0.25), -0.5], l = Math.hypot(...d);
  const dull = clamp(s.rain * 0.85 + s.fog * 0.9, 0, 1), night = clamp(1 - smooth(5.4, 7, h) + smooth(17.3, 18.9, h), 0, 1);
  const fog = grey(mix(a.fog, b.fog, k), dull * 0.85, 1 - dull * 0.38 * (1 - night * 0.6));
  // On a clear night the air is clean and the moon is up, so rooftops and roads stand out a long way off.
  const far = night * (1 - dull), moon = up ? 1 : 1 + far * 0.45;
  return {
    sunDir: [d[0] / l, d[1] / l, d[2] / l], sunCol: grey(mix(a.sun, b.sun, k), dull * 0.7, (1 - dull * 0.86) * moon), skyCol: grey(mix(a.sky, b.sky, k), dull * 0.6, 1 + dull * 0.12 + night * 0.3), dirtCol: grey(mix(a.dirt, b.dirt, k), dull * 0.4),
    fogCol: fog, topCol: mix(mix(a.top, b.top, k), fog, dull * 0.75), fogP: [90 - s.fog * 60 - s.rain * 30, 0.0019 + s.fog * 0.0039 + s.rain * 0.0024, 0.1 + s.fog * 0.55 + smooth(4, 6.5, h) * (1 - smooth(7.5, 9.5, h)) * 0.4, 0.9],
    night, dull, lift: night > 0.5 ? [0, 0.25, 1] : [0.35, 0.2, 0.4], gust: 0.6 + s.rain * 1.3 - s.fog * 0.4, expose: 0.92 + night * 0.62 + dull * 0.12,
  };
}

/** How each kind of flame burns: colour, reach in metres, and how much it flutters. */
export const FLAMES: { c: V; reach: number; flutter: number }[] = [
  // Street lamp, indoor tube, fire, the Seam's own glow, then a gun going off, and work lights.
  { c: [2.5, 1.25, 0.42], reach: 17, flutter: 0 }, { c: [1.15, 1.2, 1.1], reach: 12, flutter: 0.03 }, { c: [2.9, 0.85, 0.2], reach: 11, flutter: 0.22 }, { c: [0.42, 0.17, 0.72], reach: 13, flutter: 0.12 }, { c: [5.5, 3.6, 1.8], reach: 15, flutter: 0 }, { c: [2.6, 2.6, 2.4], reach: 22, flutter: 0 },
];
