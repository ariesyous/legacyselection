/** What one bot does with its hands and feet. It fills in the same form a person would. */
import { open, ray } from '../bodies';
import { chore, patient, store } from '../act';
import { eyeOf, tallOf } from '../fight';
import { alive, grown, infoOf, lumpsOf, smoky } from '../land';
import { footing, nearestPlace, PLACES } from '../map';
import { clamp, STEP } from '../maths';
import { heading, plain, route } from '../paths';
import { nextRandom, range } from '../rng';
import { ARMS, CHARGE, DASH, kitOf, LEAP, LEVELS, ROLES, SPORES } from '../tuning';
import { type Arm, type Fighter, type Input, REST, type Structure, type World, wrap } from '../types';

/** How far off each weapon likes to be used. */
const LIKES: Partial<Record<Arm, number>> = { carbine: 21, shotgun: 6, lmg: 26, sniper: 48, smg: 11, pdw: 12, pistol: 12, launcher: 20, spit: 13, spikes: 11 };
const EVERY = 6;

/** Which way to walk to get somewhere, by the big tables when it is far and by a search of its own when it is near. */
function walk(w: World, f: Fighter, x: number, z: number, near: number): [number, number] {
  const m = f.mind, d = Math.hypot(x - f.x, z - f.z), wide = f.role === 'brute'; if (d < near) { m.way = []; return [0, 0]; }
  if (ROLES[f.role].fly) return [(x - f.x) / d, (z - f.z) / d];
  let go: [number, number] | null = null; const i = nearestPlace(x, z), p = PLACES[i], close = Math.hypot(p.x - f.x, p.z - f.z) < 58 || d < 46;
  if (m.way.length) { const e = m.way[m.way.length - 1]; if (Math.hypot(e[0] - x, e[1] - z) > 4) m.way = []; }
  if (!close) { m.way = []; go = heading(i, f.x, f.z, f.id, wide); }
  else {
    if (!m.way.length && m.wait <= 0) { m.way = route(f.x, f.z, x, z, lumpsOf(w), wide, wide ? 6000 : 4000) ?? []; m.wait = m.way.length ? 0.4 : 1.4; }
    while (m.way.length > 1 && Math.hypot(m.way[0][0] - f.x, m.way[0][1] - f.z) < (wide ? 1.5 : 0.95)) m.way.shift(); go = m.way.length ? [m.way[0][0] - f.x, m.way[0][1] - f.z] : heading(i, f.x, f.z, f.id, wide) ?? [x - f.x, z - f.z];
  }
  if (!go) return [(x - f.x) / d, (z - f.z) / d]; const l = Math.hypot(go[0], go[1]) || 1; let gx = go[0] / l, gz = go[1] / l;
  // Lean round anything that has been built in the way since the tables were made.
  for (const q of lumpsOf(w)) { const ox = q.x - f.x, oz = q.z - f.z, far = Math.hypot(ox, oz), r = q.r + ROLES[f.role].r + 0.5; if (far > r + 2 || far < 0.01 || Math.hypot(q.x - x, q.z - z) < q.r + near + 0.6) continue; const ahead = ox * gx + oz * gz; if (ahead <= 0) continue; const side = gx * oz - gz * ox > 0 ? 1 : -1; if (Math.abs(gx * oz - gz * ox) > r) continue; gx += (oz / far) * side * 1.5; gz -= (ox / far) * side * 1.5; }
  const k = Math.hypot(gx, gz) || 1; return [gx / k, gz / k];
}
/** The nearest enemy this one can see for itself, out of those its side knows about. */
function spot(w: World, f: Fighter): Fighter | null {
  const L = LEVELS[w.level], far = f.role === 'marks' ? 130 : L.sight * (f.team ? 0.8 : 1), eye = { x: f.x, y: f.y + eyeOf(f), z: f.z }, list: { v: Fighter; d: number }[] = [];
  for (const v of w.fighters) { if (v.team === f.team || !alive(v) || w.time - v.seen[f.team] > 1.2) continue; let d = Math.hypot(v.x - f.x, v.z - f.z); if (d > far) continue; if (v.id === f.mind.foe) d *= 0.7; if (v.grow > 0) d += 12; if (f.team && v.role === 'medic') d *= 0.9; list.push({ v, d }); }
  list.sort((a, b) => a.d - b.d); for (const { v } of list.slice(0, 3)) if (open(eye, { x: v.x, y: v.y + tallOf(v) * 0.75, z: v.z }) && !smoky(w, f.x, f.z, v.x, v.z)) return v; return null;
}
/** The nearest thing of theirs worth shooting at from here. */
function prey(w: World, f: Fighter, far: number): Structure | null {
  let best: Structure | null = null, near = far; for (const s of w.built) { if (s.team === f.team || !s.seen[f.team]) continue; const d = Math.hypot(s.x - f.x, s.z - f.z) - infoOf(s).r, score = d * (s.id === f.mind.order?.target ? 0.4 : s.kind === 'guard' && s.done >= 1 ? 0.7 : 1); if (d < far && score < near && open({ x: f.x, y: f.y + eyeOf(f), z: f.z }, { x: s.x + ((f.x - s.x) / (d + infoOf(s).r)) * (infoOf(s).r + 0.1), y: s.y + infoOf(s).tall * 0.8, z: s.z + ((f.z - s.z) / (d + infoOf(s).r)) * (infoOf(s).r + 0.1) })) { near = score; best = s; } } return best;
}
const dark = (w: World, i: number) => w.ground[i].power <= 0;

/** Decide again. This runs ten times a second for each of them. */
function decide(w: World, f: Fighter) {
  const m = f.mind, L = LEVELS[w.level], skill = clamp(L.skill * m.skill, 0, 1), seam = f.team === 1, kit = kitOf(f), i: Input = { ...REST, yaw: m.yaw, pitch: m.pitch }, dt = EVERY * STEP, info = ROLES[f.role]; m.i = i; if (m.wait > 0) m.wait -= dt; m.turn -= dt; if (m.turn <= 0) { m.turn = range(w, 0.5, 1.6); m.side = nextRandom(w) < 0.5 ? -1 : 1; } if (m.hold > 0) m.hold -= dt;

  // ---- Who
  const v = spot(w, f); if (v) { if (v.id !== m.foe) { m.foe = v.id; m.on = -L.notice * range(w, 0.7, 1.4); const e = L.off * (2 - m.skill) * range(w, 0.7, 1.5); m.ex = e * m.side; m.ey = e * 0.4 * range(w, -1, 1); } m.on += dt; m.lost = 0; m.fx = v.x; m.fy = v.y; m.fz = v.z; } else { m.lost += dt; m.on = Math.min(m.on, 0); if (m.lost > 5) m.foe = 0; }
  const settle = Math.exp(-dt * L.settle); m.ex *= settle; m.ey *= settle; if (v && nextRandom(w) < 0.12) { const j = L.off * (0.22 + v.speed * 0.045) * (2 - m.skill); m.ex += range(w, -j, j); m.ey += range(w, -j, j) * 0.5; }
  const hp = f.hp / info.hp; if (seam) { if (hp < (info.cost > 20 ? 0.36 : 0.24) && skill > 0.2 && f.role !== 'mason') m.shy = true; if (hp > 0.8) m.shy = false; } else m.shy = false;
  const o = m.order; let gx = o ? o.x : f.x, gz = o ? o.z : f.z, near = 5, run = true, look: [number, number, number] | null = null, moved = false;
  const go = (x: number, z: number, n: number) => { const [a, b] = walk(w, f, x, z, n); i.mx = a; i.mz = b; moved = !!(a || b); if (moved && !look && !v) { m.yaw = Math.atan2(a, b); m.pitch = 0; } };
  const face = (x: number, y: number, z: number) => { look = [x, y, z]; const d = Math.hypot(x - f.x, z - f.z); m.yaw = Math.atan2(x - f.x, z - f.z) + m.ex; m.pitch = clamp(Math.atan2(y - f.y - eyeOf(f), d) + m.ey, -1.5, 1.5); };
  const strafe = (k: number) => { const a = m.yaw + (Math.PI / 2) * m.side; i.mx += Math.sin(a) * k; i.mz += Math.cos(a) * k; };

  // ---- Fighting
  const arm = kit[f.arm] ?? kit[0], a = ARMS[arm]; let busy = false;
  if (m.shy && seam) { // Home, to where the ground will put it right.
    busy = true; if (grown(w, f.x, f.z) && (!v || Math.hypot(v.x - f.x, v.z - f.z) > 22)) { near = 99; } else { let best: Structure | null = null, far = 1e9; for (const s of w.built) if (s.team === 1 && s.done >= 1) { const d = Math.hypot(s.x - f.x, s.z - f.z) - (s.kind === 'base' ? 20 : 0); if (d < far) { far = d; best = s; } } if (best) go(best.x, best.z, infoOf(best).r + 2.5); if (f.role === 'skitter' && f.energy > LEAP.energy && moved && f.ground) { i.alt = nextRandom(w) < 0.3; m.pitch = 0.1; } if (f.role === 'stalker') i.run = nextRandom(w) < 0.3; }
    if (v && Math.hypot(v.x - f.x, v.z - f.z) < 2.6) { face(v.x, v.y + 1, v.z); i.fire = true; }
  } else if (v) {
    busy = true; const d = Math.hypot(v.x - f.x, v.z - f.z), gap = d - info.r - ROLES[v.role].r, cy = v.y + tallOf(v) * (seam || v.role === 'skitter' || v.role === 'mason' ? 0.6 : 0.68), sees = m.on > 0; face(v.x, cy, v.z);
    if (!seam) {
      const like = (LIKES[arm] ?? 12) * (v.role === 'stalker' || v.role === 'brute' ? 1.25 : 1); if (a.how !== 'ray' && !(m.hold > 0) && arm !== 'launcher') i.pick = 0; if (d > like * 1.25 && !(o?.duty === 'defend' && d < 45)) { go(v.x, v.z, like); face(v.x, cy, v.z); run = false; } else if (d < like * 0.55 || (d < 7 && v.role !== 'mason')) { i.mx = -(v.x - f.x) / d; i.mz = -(v.z - f.z) / d; strafe(0.6); run = false; } else if (arm !== 'sniper' && !(f.role === 'gunner' && f.aim)) strafe(0.8 * (0.3 + skill));
      i.alt = a.zoom > 1 && d > (f.role === 'marks' ? 12 : 13) && skill > 0.15; const off = Math.abs(wrap(m.yaw - f.yaw)); i.fire = sees && off < 0.12 + 1.2 / d && (arm !== 'sniper' || (f.bloom <= 0 && Math.hypot(m.ex, m.ey) < 0.02 + 0.5 / d)) && !(f.role === 'gunner' && d > 55);
      if (f.mag[f.arm] <= 0 && f.reload <= 0) { if (gap < 7 && f.arm === 0 && f.mag[1] > 0 && kit[1] === 'pistol') i.pick = 1; else if (f.spare[f.arm] > 0) i.reload = true; else i.pick = kit.findIndex((q, n) => ARMS[q].how === 'ray' && f.mag[n] + f.spare[n] > 0); }
      // A rifle butt at the right moment, for those who are quick enough.
      if ((v.dash > 0 && v.role === 'skitter' && gap < 2.6 && nextRandom(w) < 0.2 + skill * 0.35) || (gap < 1 && f.mag[f.arm] <= 0)) i.melee = true;
      if (m.hold > 0) { i.fire = f.swap <= 0; m.pitch += 0.05; } else if (d > 9 && d < 24 && nextRandom(w) < 0.006 + skill * 0.012 && f.role === 'rifle' && f.mag[2] > 0) { i.pick = 2; m.hold = 0.9; } if (f.perks.includes('jump') && gap < 3 && f.energy > 30) i.jump = true;
      const up = kit.indexOf('launcher'); if (up > 0 && m.hold <= 0) { const big = v.role === 'brute' || v.role === 'stalker'; if (big && d > 7 && f.mag[up] > 0) i.pick = up; else if (f.arm === up && (d < 6 || f.mag[up] <= 0)) i.pick = 0; }
    } else if (f.role === 'mason') { if (d > 15) go(v.x, v.z, 12); else { i.mx = -(v.x - f.x) / d; i.mz = -(v.z - f.z) / d; strafe(1); } face(v.x, cy + d * 0.012, v.z); i.fire = sees && d < 26; }
    else if (f.role === 'kite') { const low = f.y - footing(f.x, f.z); if (d > 14) { i.mx = (v.x - f.x) / d; i.mz = (v.z - f.z) / d; } else if (d < 7) { i.mx = -(v.x - f.x) / d; i.mz = -(v.z - f.z) / d; } strafe(0.9); i.jump = low < 5 && !roofed(f); i.crouch = low > 9; i.fire = sees && d < 30; if (d < 17 && f.energy > SPORES.energy + 10 && nextRandom(w) < 0.03 + skill * 0.04) i.alt = true; }
    else {
      const reach = ARMS[arm].reach!; go(v.x, v.z, 0.3); if (plain(f.x, f.z, v.x, v.z)) { i.mx = (v.x - f.x) / d; i.mz = (v.z - f.z) / d; } face(v.x, cy, v.z); if (gap < reach) i.fire = true; if (d > 5 && skill > 0.1) strafe((f.role === 'skitter' ? 0.75 : 0.35) * (0.4 + skill)); const clear = Math.abs(v.y - f.y) < 3.5 && plain(f.x, f.z, v.x, v.z);
      if (f.role === 'skitter' && gap > 2.2 && gap < 9 && f.energy >= LEAP.energy && clear && f.ground && sees && nextRandom(w) < 0.12 + skill * 0.2) { i.alt = true; m.pitch = clamp(0.02 + d * 0.016 + (v.y - f.y) / d, -0.3, 0.6); }
      if (f.role === 'stalker') { const watched = Math.cos(wrap(Math.atan2(f.x - v.x, f.z - v.z) - v.yaw)) > 0.8; if (gap > 3 && gap < 11 && clear && f.energy > DASH.energy && nextRandom(w) < 0.14 + skill * 0.2) i.run = true; else if (gap > reach + 0.4 && watched && f.energy > 30 && f.hurt < 1.2) i.alt = true; }
      if (f.role === 'brute' && (f.dash > 0 ? gap > -0.5 && f.energy > 4 : gap > 5 && gap < 22 && clear && f.energy > CHARGE.energy + 25 && nextRandom(w) < 0.1)) i.alt = true;
    }
  } else if (m.foe && m.lost < 3.5 && (o?.duty !== 'build' || seam) && f.role !== 'marks' && f.role !== 'mason') { busy = true; go(m.fx, m.fz, 2); run = seam; if (Math.hypot(m.fx - f.x, m.fz - f.z) < 3) m.foe = 0; }

  // ---- Helping
  if (!busy && f.role === 'medic') { const down = w.fighters.find((q) => q.dead && q.team === 0 && q.t < 8 && q !== f && Math.hypot(q.x - f.x, q.z - f.z) < 16 && Math.abs(q.y - f.y) < 3); if (down) { busy = true; go(down.x, down.z, 1.4); if (patient(w, f)) { i.use = true; i.mx = i.mz = 0; face(down.x, down.y, down.z); } } }
  if (f.role === 'medic' && (!v || Math.hypot(v.x - f.x, v.z - f.z) > 14)) { let hurt: Fighter | null = null, far = 18; for (const q of w.fighters) if (q !== f && q.team === 0 && alive(q) && q.hp < ROLES[q.role].hp * 0.72) { const d = Math.hypot(q.x - f.x, q.z - f.z); if (d < far) { far = d; hurt = q; } } const self = f.hp < 60; if (hurt || self) { busy = true; if (f.arm !== 1) i.pick = 1; if (hurt) { go(hurt.x, hurt.z, 2); face(hurt.x, hurt.y + 1, hurt.z); } i.fire = f.arm === 1 && (far < 3.6 || self); } else if (f.arm === 1) i.pick = 0; }
  if (f.role === 'mason' && (!v || Math.hypot(v.x - f.x, v.z - f.z) > 11)) { let hurt: Fighter | null = null, far = 12; for (const q of w.fighters) if (q !== f && q.team === 1 && alive(q) && q.hp < ROLES[q.role].hp * 0.75) { const d = Math.hypot(q.x - f.x, q.z - f.z); if (d < far) { far = d; hurt = q; } } if (hurt && f.energy > 12) { busy = true; go(hurt.x, hurt.z, 3); face(hurt.x, hurt.y + 0.6, hurt.z); i.fire = false; i.alt = far < 5; } }

  // ---- Wrecking things
  if (!busy || (seam && f.role === 'brute' && (!v || Math.hypot(v.x - f.x, v.z - f.z) > 7))) {
    const s = !(o?.duty === 'build' || o?.duty === 'power') || !o ? prey(w, f, seam ? (f.role === 'mason' ? 18 : f.role === 'kite' ? 18 : 16) : f.role === 'marks' ? 60 : 34) : null;
    if (s && !(o?.hand && o.duty === 'move')) {
      busy = true; const r = infoOf(s).r, d = Math.hypot(s.x - f.x, s.z - f.z) - r - info.r, y = s.y + infoOf(s).tall * 0.45;
      if (seam) { if (f.role === 'mason' || f.role === 'kite') { if (d > 11) go(s.x, s.z, r + 9); else if (f.role === 'kite') { strafe(0.6); i.jump = f.y - footing(f.x, f.z) < 4 && !roofed(f); } face(s.x, y + (f.role === 'mason' ? d * 0.02 : 0), s.z); i.fire = d < 19; } else { go(s.x, s.z, r + info.r + 0.4); face(s.x, y, s.z); i.fire = d < ARMS[arm].reach!; if (f.role === 'brute' && f.dash <= 0 && d > 5 && d < 16 && f.energy > 90 && plain(f.x, f.z, s.x, s.z)) i.alt = true; if (f.role === 'brute' && f.dash > 0) i.alt = true; } }
      else {
        const like = f.role === 'breach' ? (f.mag[2] > 0 ? 4 : 6) : (LIKES[arm] ?? 15) * 0.8; if (d > like) go(s.x, s.z, r + like); face(s.x, y, s.z); run = d > 26; i.fire = d < 40; if (f.role === 'breach' && f.mag[2] > 0 && d < 5.5 && m.hold <= 0) { i.pick = 2; m.hold = 1.2; } if (m.hold > 0) { i.fire = f.swap <= 0; m.pitch -= 0.06; } else if (a.how !== 'ray' && arm !== 'launcher') i.pick = 0; const up = kit.indexOf('launcher'); if (up > 0 && f.mag[up] + f.spare[up] > 0 && d > 6 && f.arm !== up && m.hold <= 0) i.pick = up; if (f.mag[f.arm] <= 0 && f.reload <= 0) { if (f.spare[f.arm] > 0) i.reload = true; else i.pick = 0; } if (f.role === 'rifle' && f.mag[2] > 0 && d < 20 && m.hold <= 0 && nextRandom(w) < 0.02) { i.pick = 2; m.hold = 0.9; }
      }
    } else if (seam && !busy) { const at = PLACES.findIndex((p, n) => !dark(w, n) && Math.hypot(p.breaker[0] - f.x, p.breaker[1] - f.z) < 15); if (at >= 0 && o && (o.duty === 'raid' || o.duty === 'attack' || o.duty === 'capture')) { const p = PLACES[at], y = footing(p.breaker[0], p.breaker[1]), d = Math.hypot(p.breaker[0] - f.x, p.breaker[1] - f.z); busy = true; if (f.role === 'mason' || f.role === 'kite') { go(p.breaker[0], p.breaker[1], 9); face(p.breaker[0], y + 1.2, p.breaker[1]); i.fire = d < 14; } else { go(p.breaker[0], p.breaker[1], 1.1 + info.r); face(p.breaker[0], y + 1.1, p.breaker[1]); i.fire = d < 1.8 + info.r + ARMS[arm].reach! * 0.6; } } }
  }

  // ---- Orders
  if (!busy && o) {
    const s = o.target ? w.built.find((q) => q.id === o.target) : null, hands = f.team === 0 || f.role === 'mason'; if (s) { gx = s.x; gz = s.z; }
    if ((o.duty === 'build' || o.duty === 'heal') && s && hands) { near = infoOf(s).r + info.r + 0.9; go(gx, gz, near); if (chore(w, f, 2.2) || Math.hypot(gx - f.x, gz - f.z) < near + 0.6) { m.yaw = Math.atan2(gx - f.x, gz - f.z); m.pitch = -0.1; if (f.role === 'mason') i.alt = f.energy > 3 || f.working; i.use = true; i.mx = i.mz = 0; moved = true; } }
    else if (o.duty === 'power' && o.place >= 0 && f.team === 0) { const p = PLACES[o.place]; go(p.breaker[0], p.breaker[1], 1.9); if (Math.hypot(p.breaker[0] - f.x, p.breaker[1] - f.z) < 2.6) { m.yaw = Math.atan2(p.breaker[0] - f.x, p.breaker[1] - f.z); i.use = true; moved = true; i.mx = i.mz = 0; } }
    else if (o.duty === 'raid' && o.place >= 0) go(PLACES[o.place].breaker[0], PLACES[o.place].breaker[1], 3);
    else { // Hold a spot of your own near it, and keep an eye out.
      const q = f.id * 2.4, r = s ? infoOf(s).r + 2.5 + (f.id % 4) * 1.4 : o.hand ? 1 + (f.id % 5) * 0.8 : 2.5 + (f.id % 5) * 1.5; go(gx + Math.sin(q) * r, gz + Math.cos(q) * r, 1.6); if (!moved) { m.yaw = wrap(m.yaw + Math.sin(w.time * 0.7 + f.id) * 0.07); m.pitch = 0; i.crouch = f.role === 'marks' || f.role === 'gunner'; const c = chore(w, f, 3); if (c && hands) { go(c.x, c.z, infoOf(c).r + info.r + 0.8); if (!moved) { m.yaw = Math.atan2(c.x - f.x, c.z - f.z); i.use = true; } } }
    }
    if (!seam && f.arm !== 0 && m.hold <= 0) i.pick = 0;
  }
  if (!v && !seam && f.reload <= 0 && ARMS[kit[f.arm]].how === 'ray' && f.mag[f.arm] < ARMS[kit[f.arm]].mag * 0.55 && f.spare[f.arm] > 0) i.reload = true; if (f.role === 'mason' && !v && !i.fire && w.tick % 60 < 8) i.fire = false;
  i.run = i.run || (run && f.role !== 'stalker' && Math.hypot(i.mx, i.mz) > 0.3 && !i.alt); if (f.role === 'stalker' && !v && moved && f.energy > 88 && nextRandom(w) < 0.03) i.run = true;
  if (info.fly && !v) { const low = f.y - footing(f.x + i.mx * 6, f.z + i.mz * 6); if (moved) { const d = ray(f.x, f.y + 0.5, f.z, i.mx, 0, i.mz, 9); i.jump = !roofed(f) && (low < 6 || d < 8.5); i.crouch = low > 13; if (d < 2.5 && roofed(f)) { strafe(1); } } m.pitch = clamp(m.pitch, -0.2, 0.2); }

  // ---- Unsticking
  const l = Math.hypot(i.mx, i.mz); if (l > 1) { i.mx /= l; i.mz /= l; } if (l > 0.3 && f.stun <= 0) { m.stuck += dt; if (Math.hypot(f.x - m.sx, f.z - m.sz) > 0.9) { m.stuck = 0; m.sx = f.x; m.sz = f.z; } else if (m.stuck > 0.55) { i.jump = i.jump || f.ground; const q = m.side * (m.stuck > 1.6 ? 1.9 : 0.9), c = Math.cos(q), s = Math.sin(q), x = i.mx; i.mx = i.mx * c + i.mz * s; i.mz = i.mz * c - x * s; if (m.stuck > 1.1) { m.way = []; m.wait = 0; } if (m.stuck > 3) m.stuck = 0; } } else { m.stuck = 0; m.sx = f.x; m.sz = f.z; }
}
const roofed = (f: Fighter) => ray(f.x, f.y + 0.9, f.z, 0, 1, 0, 9) < 8.8;

export function think(w: World, f: Fighter): Input {
  if (!alive(f) || f.grow > 0) return REST; const m = f.mind; if ((w.tick + f.id) % EVERY === 0) decide(w, f);
  // Eyes swing round at a speed a neck can manage, and faster when something is close.
  const i = m.i, dy = wrap(m.yaw - f.yaw), k = 1 - Math.exp(-(m.foe && m.lost < 1 ? 13 : 7) * STEP), yaw = f.yaw + clamp(dy * k, -0.16, 0.16), pitch = f.pitch + (m.pitch - f.pitch) * k; const a = ARMS[kitOf(f)[f.arm] ?? 'pistol'];
  return { ...i, yaw, pitch, fire: i.fire && (a.auto || a.how === 'bite' || a.how === 'tool' || (w.tick + f.id) % 8 < 4) };
}
export { store };
