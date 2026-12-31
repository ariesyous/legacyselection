/** The map of the valley, small in the corner, large on a key, or as something to click on. */
import { alive, infoOf, working } from '../sim/land';
import { BRIDGES, BUILDINGS, beyond, ground, HALF, LOTS, offRoad, PLACES, TREES, WATER } from '../sim/map';
import { clamp } from '../sim/maths';
import { SEEN } from '../sim/tuning';
import type { Fighter, World } from '../sim/types';
import { art, HUE } from './dom';

const SIZE = HALF; let paper: HTMLCanvasElement | null = null;
/** The land itself never changes, so it is only drawn once: two metres to a dot, lit from the north-west. */
function land(): HTMLCanvasElement {
  if (paper) return paper; const c = (paper = document.createElement('canvas')); c.width = c.height = SIZE; const g = c.getContext('2d')!, im = g.createImageData(SIZE, SIZE), h = new Float32Array(SIZE * SIZE), at = (i: number) => (i + 0.5) * 2 - HALF; for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) h[j * SIZE + i] = ground(at(i), -at(j));
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const x = at(i), z = -at(j), y = h[j * SIZE + i], lit = clamp((y - h[Math.max(0, j - 1) * SIZE + Math.max(0, i - 1)]) * 0.35, -1, 1), out = beyond(x, z), road = offRoad(x, z), paved = road < 1 && offRoad(x, z, true) < 0.6, lot = LOTS.some((l) => x > l.x0 && x < l.x1 && z > l.z0 && z < l.z1); let col = [44, 50, 47]; if (y < WATER) col = [38, 62, 84]; else if (paved) col = [96, 98, 108]; else if (road < 0.6) col = [96, 80, 66]; else if (lot) col = [74, 76, 84];
    // Heights in steps, like the rings on a paper map.
    const ring = y >= WATER && Math.floor(y / 3) !== Math.floor(h[j * SIZE + Math.min(SIZE - 1, i + 1)] / 3) ? 9 : 0, k = (1 + lit * 0.5) * (out > 12 ? 0.62 : 1), p = (j * SIZE + i) * 4; for (let q = 0; q < 3; q++) im.data[p + q] = clamp(col[q] * k + ring, 0, 255); im.data[p + 3] = 255;
  }
  g.putImageData(im, 0, 0); g.fillStyle = '#263a33'; for (const t of TREES) g.fillRect(Math.round((t.x + HALF) / 2) - 1, Math.round((HALF - t.z) / 2) - 1, 2, 2); g.fillStyle = '#8a7f76'; for (const b of BRIDGES) g.fillRect((b.x - b.long + HALF) / 2, (HALF - b.z - b.half) / 2, b.long, b.half);
  for (const b of BUILDINGS) { g.save(); g.translate((b.x + HALF) / 2, (HALF - b.z) / 2); g.rotate(b.face); g.fillStyle = b.look === 'ruin' ? '#6d6a72' : '#b9b0a2'; g.fillRect(-b.w / 4, -b.d / 4, b.w / 2, b.d / 2); g.restore(); } return c;
}
export interface Look { /** Middle of the map and how many metres across it is. */ x: number; z: number; across: number; side: 0 | 1 | -1; me?: Fighter | null; yaw?: number; words?: boolean; /** What the commander is looking at. */ frame?: [number, number][]; picked?: Set<number>; /** A ring round one structure, for choosing where to come back. */ ring?: number }

export class Chart {
  private g: CanvasRenderingContext2D; private n = 0; private last: Look | null = null; constructor(readonly canvas: HTMLCanvasElement, size: number) { this.g = canvas.getContext('2d')!; this.resize(size); }
  resize(size: number) { const n = Math.round(size); if (n === this.n) return; this.n = n; this.canvas.width = this.canvas.height = n; this.canvas.style.width = this.canvas.style.height = n + 'px'; }
  /** Metres to dots, and back. */
  private to(x: number, z: number): [number, number] { const q = this.last!; return [((x - q.x) / q.across + 0.5) * this.n, (0.5 - (z - q.z) / q.across) * this.n]; }
  from(px: number, py: number): [number, number] { const q = this.last!; return [(px / this.n - 0.5) * q.across + q.x, (0.5 - py / this.n) * q.across + q.z]; }
  draw(w: World, q: Look) {
    this.last = q; const g = this.g, n = this.n, scale = n / q.across; g.imageSmoothingEnabled = false; g.fillStyle = '#10111a'; g.fillRect(0, 0, n, n); const [x0, y0] = this.to(-HALF, HALF); g.drawImage(land(), x0, y0, HALF * 2 * scale, HALF * 2 * scale);
    g.globalAlpha = 0.34; g.fillStyle = '#7b3fc4'; g.beginPath(); for (const s of w.built) if (s.team === 1 && s.done >= 1 && (q.side !== 0 || s.seen[0])) { const [x, y] = this.to(s.x, s.z); g.moveTo(x + s.reach * scale, y); g.arc(x, y, s.reach * scale, 0, 7); } g.fill(); g.globalAlpha = 1; const small = clamp(n / 26, 9, 18), px = Math.max(1, Math.round(small / 9)) * 9;
    PLACES.forEach((p, i) => { const [x, y] = this.to(p.well[0], p.well[1]); if (!w.built.some((s) => s.kind === 'well' && s.place === i && (s.team === q.side || q.side < 0 || s.seen[q.side as 0]))) { g.strokeStyle = '#d8d2c6'; g.lineWidth = 2; g.strokeRect(Math.round(x) - 3, Math.round(y) - 3, 6, 6); } if (p.base && q.words) { const [bx, by] = this.to(p.base[0], p.base[1]); g.strokeStyle = 'rgba(230,224,210,.4)'; g.setLineDash([3, 3]); g.beginPath(); g.arc(bx, by, 9, 0, 7); g.stroke(); g.setLineDash([]); } if (q.words) { const [tx, ty] = this.to(p.x, p.z), on = w.ground[i].power > 0; g.font = "17px 'Jersey 15', monospace"; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#0d0a12'; const down = ty + Math.max(18, 12 * scale) + 8; g.strokeText(p.short, tx, down); g.fillStyle = on ? '#ffe2ad' : '#8d93a8'; g.fillText(p.short, tx, down); } });
    for (const s of w.built) { if (q.side >= 0 && s.team !== q.side && !s.seen[q.side as 0]) continue; const [x, y] = this.to(s.x, s.z), k = s.kind === 'base' ? px * 1.4 : px, col = s.hurt < 1.2 && w.tick % 24 < 12 ? '#ffffff' : HUE[s.team]; g.globalAlpha = s.done < 1 ? 0.55 : working(w, s) ? 1 : 0.6; g.fillStyle = '#0d0a12'; g.fillRect(Math.round(x - k / 2) - 1, Math.round(y - k / 2) - 1, k + 2, k + 2); g.drawImage(art(s.kind, col), Math.round(x - k / 2), Math.round(y - k / 2), k, k); g.globalAlpha = 1; if (q.ring === s.id) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(Math.round(x - k / 2) - 4, Math.round(y - k / 2) - 4, k + 8, k + 8); } if (s.hp < infoOf(s).hp * 0.98 && s.done >= 1) { g.fillStyle = '#0d0a12'; g.fillRect(x - k / 2, y + k / 2 + 1, k, 3); g.fillStyle = '#e05a3c'; g.fillRect(x - k / 2, y + k / 2 + 1, (k * s.hp) / infoOf(s).hp, 3); } }
    for (const f of w.fighters) { if (!alive(f) || (q.side >= 0 && f.team !== q.side && w.time - f.seen[q.side as 0] > SEEN) || f === q.me) continue; const [x, y] = this.to(f.x, f.z), r = n > 300 ? 3 : 2; g.fillStyle = '#0d0a12'; g.fillRect(Math.round(x) - r - 1, Math.round(y) - r - 1, r * 2 + 2, r * 2 + 2); g.fillStyle = q.picked?.has(f.id) ? '#fff' : q.side >= 0 && f.team !== q.side ? '#ff5b45' : HUE[f.team]; g.fillRect(Math.round(x) - r, Math.round(y) - r, r * 2, r * 2); }
    if (q.frame) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); q.frame.forEach(([a, b], i) => { const [x, y] = this.to(a, b); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); g.stroke(); }
    if (q.me) { const o = q.me.mind.order; if (o) { const [x, y] = this.to(o.x, o.z); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 6 + (w.tick % 60) / 20, 0, 7); g.stroke(); } const [x, y] = this.to(q.me.x, q.me.z), a = q.yaw ?? q.me.yaw; g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#fff'; g.strokeStyle = '#0d0a12'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -8); g.lineTo(5.5, 6); g.lineTo(0, 3); g.lineTo(-5.5, 6); g.closePath(); g.stroke(); g.fill(); g.restore(); }
  }
}
