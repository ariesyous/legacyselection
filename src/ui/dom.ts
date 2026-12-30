/** Small helpers for building the parts of the screen that are not the picture, and the little drawings used on them. */
import type { Kind, Role } from '../sim/types';

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', into?: HTMLElement | null, text = ''): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; into?.append(e); return e; }
/** Only touch the page when something has changed. */
export const put = (e: HTMLElement, s: string) => { if (e.textContent !== s) e.textContent = s; };
export const bar = (e: HTMLElement, k: number) => { const s = `scaleX(${Math.max(0, Math.min(1, k)).toFixed(3)})`; if (e.style.transform !== s) e.style.transform = s; };
export const button = (into: HTMLElement, text: string, go: () => void, cls = '') => { const b = el('button', cls, into, text); b.type = 'button'; b.addEventListener('click', () => { go(); b.blur(); }); return b; };

type Mark = Role | Kind | 'power' | 'med' | 'ammo' | 'bloom' | 'scan' | 'skull' | 'chair';
const ART: Record<Mark, string> = {
  rifle: '......... .......#. ########. .####.... ..#.#.... ..#...... ......... ......... .........', breach: '......... ######### ######### ..##.###. .....##.. ......... ......... ......... .........', gunner: '......... ..######. ######### ..#####.. ..####... ..####... .#....#.. ......... .........', marks: '....#.... ..#####.. .#..#..#. .#.....#. ###.#.### .#.....#. .#..#..#. ..#####.. ....#....', medic: '......... ...###... ...###... .#######. .#######. .#######. ...###... ...###... .........', engineer: '.##...... ..##..... #.###.... #####.... .######.. ...#####. ....##### .....###. ......#..',
  skitter: '......... #.......# .#.###.#. ..#####.. ######### ..#####.. .#.###.#. #..#.#..# .........', mason: '......... ...###... ..#####.. .#######. #.#####.# .#######. #.#####.# .#.#.#.#. .........', kite: '......... #.......# ##.....## ####.#### .#######. ..#####.. ...###... ....#.... .........', stalker: '#.......# #...#...# ##.###.## .#.###.#. .#######. ...###... ...#.#... ..##.##.. ..#...#..', brute: '..#...#.. .##.#.##. .#######. ######### ######### ######### .#######. .##...##. .##...##.',
  base: '....#.... ...###... ..#####.. .#######. ######### .#######. .##.#.##. .##.#.##. .........', well: '..#####.. ..#...#.. ...###... ....#.... .#######. .#.....#. .#.###.#. .#######. .........', spawn: '......... .##...##. .##...##. ...###... ..#####.. .#######. .#..#..#. ....#.... .........', tech: '....##... ...##.... ..##..... .#######. ....##... ...##.... ..##..... .##...... .........', guard: '......... ...##.### ..######. ..######. ...##.### ....#.... ...###... ..#...#.. .........', forward: '#..#.#..# #.#.#.#.# #..###..# ....#.... ....#.... ...###... ...#.#... ..#...#.. .........',
  power: '.....#... ....##... ...##.... ..##..... .######.. ....##... ...##.... ..##..... ..#......', med: '......... .#######. .##...##. .#..#..#. .#.###.#. .#..#..#. .##...##. .#######. .........', ammo: '......... .#..#..#. .#..#..#. ##.##.##. ##.##.##. ##.##.##. ##.##.##. ......... .........', bloom: '...#.#... ..##.##.. .##.#.##. #..###..# ..#####.. #..###..# .##.#.##. ..##.##.. ...#.#...', scan: '..#####.. .#.....#. #..###..# #.#...#.# #.#.#.#.# #.#...#.# #..###..# .#.....#. ..#####..', skull: '..#####.. .#######. .#..#..#. .#..#..#. .###.###. ..#####.. ..#.#.#.. ..#.#.#.. .........', chair: '.##...... .##...... .##...... .######.. .######.. .#....#.. .#....#.. ......... .........',
};
const made = new Map<string, HTMLCanvasElement>();
/** One of the drawings above in some colour, nine pixels square. */
export function art(m: Mark, colour: string): HTMLCanvasElement { const key = m + colour, had = made.get(key); if (had) return had; const c = document.createElement('canvas'); c.width = c.height = 9; const g = c.getContext('2d')!; g.fillStyle = colour; ART[m].split(' ').forEach((row, y) => { for (let x = 0; x < 9; x++) if (row[x] === '#') g.fillRect(x, y, 1, 1); }); made.set(key, c); return c; }
/** The same, to be put on a button. */
export function icon(into: HTMLElement, m: Mark, colour: string, size = 27) { const c = document.createElement('canvas'); c.width = c.height = 9; c.getContext('2d')!.drawImage(art(m, colour), 0, 0); c.style.width = c.style.height = size + 'px'; c.className = 'icon'; c.setAttribute('aria-hidden', 'true'); into.append(c); return c; }
/** Amber for the Company and violet for the Seam. */
export const HUE: Record<0 | 1, string> = { 0: '#f2a93b', 1: '#b678ff' };
