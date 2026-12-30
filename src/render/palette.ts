import { Constants } from '@babylonjs/core/Engines/constants';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import type { Scene } from '@babylonjs/core/scene';

/** Sixty-four colours for the whole game: tarmac, pine, slate and rust. The four at the end are violet, and nothing but the Seam comes near them. */
export const PALETTE = [
  // night to daylight, blue side
  '07070d', '0e0f1a', '151827', '1c2236', '252f49', '31405e', '425675', '58708d', '748ca3', '95a9b8', 'b9c8cf', 'dde4e2',
  // smoke and stone
  '121013', '1f1c20', '2d2a2f', '3d3a40', '504d52', '656266', '7d797b', '979392', 'b2ada8', 'cdc7bd', 'e6e0d2',
  // mud and timber
  '1a1112', '291a18', '3a2620', '4c3329', '604234', '775541', '8f6a50', 'a78263', 'bf9d7c', 'd6ba99', 'ead7b9',
  // pine and moss
  '0d1715', '152420', '1e332b', '2a4436', '3a5742', '506b4b', '6b8056', 'a9af84',
  // rust, blood and firelight
  '2b0f14', '471a1c', '672823', '86382a', 'a64c30', 'c4643a', 'dc8248', 'eea565', 'f8c890',
  // creek water and dusk
  '123038', '1d4a50', '35696b', '5b8c88', '2a2230', '43363f', '685058', '91706c', 'b8948a',
  // the Seam
  '4a1f78', '8232c8', 'b86cff', 'ecc8ff',
];

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** To a space where equal steps look equal, so that "nearest colour" agrees with the eye. */
function lab(r: number, g: number, b: number): [number, number, number] {
  [r, g, b] = [linear(r), linear(g), linear(b)];
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.026 * l + 0.7828 * m - 0.8087 * s];
}

/** A table from any colour to its nearest in the palette: 32 squares of 32 by 32, side by side. */
export function paletteTable(scene: Scene): RawTexture {
  const rgb = PALETTE.map((h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16))), labs = rgb.map(([r, g, b]) => lab(r / 255, g / 255, b / 255)), seam = PALETTE.length - 4;
  const data = new Uint8Array(1024 * 32 * 4);
  for (let b = 0; b < 32; b++) for (let g = 0; g < 32; g++) for (let r = 0; r < 32; r++) {
    const [l, a, c] = lab(r / 31, g / 31, b / 31); let best = 0, near = 1e9;
    labs.forEach((q, i) => {
      // Hue counts for more than brightness, and violet has to be earned.
      const d = (l - q[0]) ** 2 + 2.4 * ((a - q[1]) ** 2 + (c - q[2]) ** 2) + (i >= seam ? 0.006 : 0);
      if (d < near) { near = d; best = i; }
    });
    const o = (g * 1024 + b * 32 + r) * 4; data.set(rgb[best], o); data[o + 3] = 255;
  }
  const t = RawTexture.CreateRGBATexture(data, 1024, 32, scene, false, false, Constants.TEXTURE_NEAREST_SAMPLINGMODE);
  t.wrapU = t.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE; return t;
}
