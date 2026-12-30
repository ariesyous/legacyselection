/** Keyboard, mouse and gamepad, whichever was touched last, turned into the one form the match understands. */
import { type Input, REST } from '../sim/types';
import { clamp } from '../sim/maths';

const MOUSE = 0.0021, KEEP = 'legacy-selection-input', dead = (v: number) => (Math.abs(v) < 0.17 ? 0 : v);
/** Every key that means something on the ground. Escape is the browser's own, so it is not in here. */
const PICKS: Record<string, number> = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4 };
export type Menu = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back';

export class Hands {
  /** Somebody pressed a key, or a pad button that has no other job. */ onKey: (code: string) => void = () => {};
  /** The pad is moving about a menu. */ onMenu: (m: Menu) => void = () => {};
  /** The cursor got away, which is how people ask for a rest. */ onLost: () => void = () => {};
  speed = 1; flip = false; /** Hold to crouch and aim, or press once for each. */ sticky = false; /** Ground, from above, or neither. */ mode: 'ground' | 'above' | 'menu' = 'menu'; /** The last thing touched was a gamepad. */ pad = false; locked = false; refused = false;
  /** How much slower to turn while aiming. */ steady = 1;
  yaw = 0; pitch = 0; /** How far the view has just swung, for the gun to lag behind. */ swing: [number, number] = [0, 0];
  /** Where the cursor is, in pixels, for the view from above. */ at = { x: 0, y: 0, inside: false }; private down = new Set<string>(); private keys = new Set<string>(); private once = new Set<string>(); private pick = -1; private roll = 0; private was = 0; private squat = false; private sight = false; private letting = false; private wait = 0; private way = ''; /** Waiting to hear back from the browser. */ private asked = false; private ever = false; /** Whether the game wants the cursor at the moment. */ private want = false;

  constructor(private canvas: HTMLCanvasElement) {
    try { const q = JSON.parse(localStorage.getItem(KEEP) ?? '{}') as { speed?: number; flip?: boolean; sticky?: boolean }; if (q.speed! >= 0.1 && q.speed! <= 5) this.speed = q.speed!; this.flip = !!q.flip; this.sticky = !!q.sticky; } catch { /* as it comes */ }
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return; const t = e.target as HTMLElement; if (t.tagName === 'INPUT' || t.tagName === 'SELECT') return; if (this.mode !== 'menu' && ['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Quote', 'Slash'].includes(e.code)) e.preventDefault();
      if (e.repeat) return; this.pad = false; this.keys.add(e.code); this.once.add(e.code); if (this.mode === 'ground') { if (e.code in PICKS) this.pick = PICKS[e.code]; if (e.code === 'KeyC' && this.sticky) this.squat = !this.squat; } this.onKey(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.down.clear(); });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => { this.pad = false; if (this.mode !== 'ground') return; if (!this.locked && !this.refused) { this.take(); return; } this.down.add('b' + e.button); this.once.add('b' + e.button); if (e.button === 2 && this.sticky) this.sight = !this.sight; if (e.button === 1) e.preventDefault(); });
    addEventListener('mouseup', (e) => this.down.delete('b' + e.button));
    addEventListener('mousemove', (e) => {
      this.at = { x: e.clientX, y: e.clientY, inside: true }; if (this.mode !== 'ground' || !(this.locked || (this.refused && e.buttons >= 0))) return; if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) this.pad = false;
      // Some browsers now and then report one enormous jump that never happened.
      const x = Math.abs(e.movementX) > 500 ? 0 : e.movementX, y = Math.abs(e.movementY) > 500 ? 0 : e.movementY, k = MOUSE * this.speed * this.steady; this.turn(x * k, y * k * (this.flip ? -1 : 1));
    });
    document.addEventListener('mouseleave', () => { this.at.inside = false; });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.roll += Math.sign(e.deltaY); }, { passive: false });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === canvas; this.asked = false; if (this.locked && !this.want) { this.letting = true; document.exitPointerLock(); return; } /* Granted too late: a menu has opened since. */ if (this.locked) { this.ever = true; this.refused = false; } this.down.clear(); if (was && !this.locked && !this.letting) this.onLost(); this.letting = false; });
  }
  private turn(x: number, y: number) { this.yaw += x; this.pitch = clamp(this.pitch - y, -1.5, 1.5); this.swing[0] += x; this.swing[1] += y; }
  /** Take the cursor. Browsers only allow it just after somebody has pressed something, and some pages never do. */
  take() {
    this.want = true; if (this.locked || this.refused || this.pad || this.asked) return; const c = this.canvas as HTMLElement & { requestPointerLock?: (o?: object) => Promise<void> | void }; if (!c.requestPointerLock) { this.refused = true; return; } this.asked = true; setTimeout(() => { this.asked = false; }, 600);
    // Being told to wait a moment is not the same as being told no.
    const no = (e?: Error) => { this.asked = false; if (!this.ever && (!e || !/gesture|exited/i.test(e.message))) this.refused = true; };
    try { const p = c.requestPointerLock({ unadjustedMovement: true }); if (p) p.catch((e: Error) => { if (e.name === 'NotSupportedError') { const q = c.requestPointerLock!(); if (q) q.catch(no); } else no(e); }); } catch { no(); }
  }
  release() { this.want = false; if (this.locked) { this.letting = true; document.exitPointerLock(); } }
  save() { try { localStorage.setItem(KEEP, JSON.stringify({ speed: this.speed, flip: this.flip, sticky: this.sticky })); } catch { /* next time, then */ } }
  /** Nothing is held any more. */ clear() { this.keys.clear(); this.down.clear(); this.once.clear(); this.pick = -1; this.roll = 0; this.squat = this.sight = false; }
  held(...codes: string[]) { return codes.some((c) => this.keys.has(c)); }
  scrolled() { const n = this.roll; this.roll = 0; return n; }
  get stick(): Gamepad | null { try { return [...navigator.getGamepads()].find((g) => g && g.connected && g.mapping === 'standard') ?? null; } catch { return null; } }
  private hit(n: number) { return !!(this.was & (1 << n)); }

  /** Once a frame: read the pad, and turn by its right stick. */
  poll(dt: number) {
    this.swing[0] *= Math.exp(-dt * 11); this.swing[1] *= Math.exp(-dt * 11); const g = this.stick; if (!g) { this.was = 0; return; } let now = 0; g.buttons.forEach((b, i) => { if (b.pressed || b.value > 0.4) now |= 1 << i; }); const fresh = now & ~this.was; this.was = now; if (fresh || g.axes.some((a) => Math.abs(a) > 0.35)) this.pad = true; if (!this.pad) return;
    if (fresh & (1 << 9)) this.onKey('Escape');
    if (this.mode === 'ground') { const x = dead(g.axes[2]), y = dead(g.axes[3]), k = this.speed * this.steady; this.turn(x * Math.abs(x) * 3.6 * dt * k, y * Math.abs(y) * 2.4 * dt * k * (this.flip ? -1 : 1)); if (fresh & (1 << 8)) this.onKey('KeyM'); if (fresh & (1 << 12)) this.onKey('KeyB'); if (fresh & (1 << 13)) this.onKey('Tab'); for (const [b, c] of [[0, 'Space'], [2, 'KeyE'], [11, 'KeyF'], [3, 'KeyQ']] as const) if (fresh & (1 << b)) this.once.add(c); if (fresh & (1 << 14)) this.roll--; if (fresh & (1 << 15)) this.roll++; if (fresh & (1 << 1)) this.squat = !this.squat; return; }
    const d = [12, 13, 14, 15].findIndex((b) => now & (1 << b)), x = g.axes[0], y = g.axes[1], far = Math.max(Math.abs(x), Math.abs(y)) > 0.55, way = d >= 0 ? ['up', 'down', 'left', 'right'][d] : far ? (Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down') : ''; this.wait -= dt; if (way && (way !== this.way || this.wait <= 0)) { this.wait = way !== this.way ? 0.38 : 0.13; this.onMenu(way as Menu); } this.way = way; if (fresh & 1) this.onMenu('ok'); if (fresh & 2) this.onMenu('back');
  }
  /** What whoever is at the controls wants to do. */
  frame(arm: number, arms: number): Input {
    if (this.mode !== 'ground') return { ...REST, yaw: this.yaw, pitch: this.pitch }; const on = (...c: string[]) => (this.held(...c) ? 1 : 0), g = this.pad ? this.stick : null, p = (n: number) => !!g && this.hit(n), tap = (...c: string[]) => c.some((q) => this.once.has(q));
    let x = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), y = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown'); if (g) { x += dead(g.axes[0]); y -= dead(g.axes[1]); } const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } const s = Math.sin(this.yaw), c = Math.cos(this.yaw), roll = this.scrolled(); let pick = this.pick; if (roll && arms > 1) pick = (arm + Math.sign(roll) + arms) % arms; if (tap('KeyQ')) pick = arm ? 0 : Math.min(1, arms - 1);
    return { mx: c * x + s * y, mz: -s * x + c * y, yaw: this.yaw, pitch: this.pitch, fire: this.down.has('b0') || tap('b0') || p(7), alt: (this.sticky ? this.sight : this.down.has('b2')) || p(6), jump: !!on('Space') || tap('Space') || p(0), run: !!on('ShiftLeft', 'ShiftRight') || p(10) || p(4), crouch: !!on('KeyC') && !this.sticky || this.squat, use: !!on('KeyE') || tap('KeyE') || p(2), melee: !!on('KeyF', 'KeyV') || tap('KeyF', 'KeyV', 'b1') || p(5) || p(11), reload: !!on('KeyR') || tap('KeyR') || (p(2) && arms > 1), pick };
  }
  /** A step has been taken, so anything pressed since the last one has been heard. */ taken() { this.once.clear(); this.pick = -1; }
}
