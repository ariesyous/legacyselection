/** Bullets, teeth and blasts, and what they do to people, creatures and things. */
import { open, ray } from './bodies';
import { footing, PLACES } from './map';
import { nextRandom, range } from './rng';
import { alive, infoOf } from './land';
import { ARMOUR, type ArmInfo, ARMS, BREAKER, GUARDING, isForm, LEAP, LEVELS, MELEE, MONEY, RANKS, ROLES, crowd, CROWD, dug } from './tuning';
import { type Arm, clamp, type Fighter, type Shotkind, type Structure, type Team, type World, wrap } from './types';
import { say } from './world';

export const eyeOf = (f: Fighter) => ROLES[f.role].eye * (f.crouch ? 0.68 : 1);
export const tallOf = (f: Fighter) => ROLES[f.role].tall * (f.crouch ? 0.72 : 1);
export const lookOf = (yaw: number, pitch: number): [number, number, number] => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
const rank = (w: World, t: Team, what: 'arms' | 'hide') => { const q = w.sides[t].tech; let n = 0; for (const k of [1, 2, 3]) if (q.includes((what + k) as 'arms1')) n = k; return n; };
export const pay = (f: Fighter, n: number) => { f.points = Math.min(MONEY.most, f.points + n); f.score += n; };
/** How hard this side hits, with what it has learned. */
export const might = (w: World, t: Team) => 1 + rank(w, t, 'arms') * RANKS.arms;

/** Take something off somebody. Returns how much they felt. */
export function wound(w: World, f: Fighter, dmg: number, by: Fighter | null, how: string, at: [number, number, number] = [f.x, f.y + tallOf(f) * 0.6, f.z], head = false): number {
  if (f.dead || dmg <= 0) return 0; let d = dmg * (by ? might(w, by.team) : 1) * (1 - rank(w, f.team, 'hide') * RANKS.hide); if (!f.bot) d *= LEVELS[w.level].hurt; if (f.grow > 0) d *= 0.6; if (f.team === 1) d *= Math.min(CROWD.most, (CROWD.at / clamp(w.fighters.length / 2, 1, 12)) ** CROWD.hide) * Math.max(1, crowd(w.fighters.length, CROWD.swarm)) * LEVELS[w.level].soft;
  if (f.armour > 0) { const off = Math.min(f.armour, d * ARMOUR.stops); f.armour -= off; d -= off; }
  f.hp -= d; f.hurt = 0; if (by) { f.by = by.id; if (by.team !== f.team) pay(by, d * MONEY.share); say(w, head ? 'headshot' : 'hit', at[0], at[1], at[2], by.id, Math.round(d), how, [f.id, 0, 0]); }
  if (f.hp <= 0) fell(w, f, by, how); return d;
}
export function fell(w: World, f: Fighter, by: Fighter | null, how: string) {
  f.dead = true; f.hp = 0; f.t = 0; f.deaths++; f.ready = true; f.grow = 0; f.dash = 0; f.guard = f.aim = f.crouch = f.working = false; w.sides[f.team].lost++;
  if (by && by.team !== f.team) { by.kills++; w.sides[by.team].kills++; pay(by, MONEY.kill + ROLES[f.role].cost / 8); }
  w.feed.push({ a: by?.id ?? 0, b: f.id, how, t: 0 }); say(w, 'kill', f.x, f.y, f.z, by?.id ?? 0, f.team, how, [f.id, 0, 0]);
}
export function wreck(w: World, s: Structure, dmg: number, by: Fighter | null) {
  if (s.hp <= 0) return; const d = (dmg / (by ? crowd(w.fighters.length, w.fighters.length > 24 ? CROWD.pack : CROWD.tough) : 1)) * (by ? might(w, by.team) : 1) * (s.done < 1 ? 1.5 : 1) / (s.kind === 'base' && s.done >= 1 && by ? dug(w.time) : 1); if (s.hurt > 8 && s.done >= 1 && (s.kind === 'base' || s.kind === 'well')) say(w, 'alarm', s.x, s.y, s.z, s.id, s.team, s.kind); s.hp -= d; s.hurt = 0; if (by) pay(by, d * MONEY.share * 0.4);
  if (s.hp > 0) return; w.built = w.built.filter((q) => q !== s); w.rev++; say(w, 'razed', s.x, s.y, s.z, by?.id ?? 0, s.team, s.kind); if (by) { pay(by, MONEY.wreck * (s.done >= 1 ? 1 : 0.3)); if (s.done >= 1) for (const f of w.fighters) if (f !== by && f.team === by.team && alive(f) && Math.hypot(f.x - s.x, f.z - s.z) < 28) pay(f, MONEY.wreck * 0.5); }
}
export function shortOut(w: World, i: number, dmg: number, by: Fighter | null) {
  const g = w.ground[i], p = PLACES[i]; if (g.power <= 0) return; g.power -= dmg * (by ? might(w, by.team) : 1); g.hurt = 0; if (g.power > 0) return;
  g.power = -BREAKER.hp; say(w, 'dark', p.breaker[0], footing(p.breaker[0], p.breaker[1]), p.breaker[1], by?.id ?? 0, i, p.name); if (by) pay(by, MONEY.capture);
}

interface Hit { t: number; f?: Fighter; s?: Structure; breaker?: number; head?: boolean }
/** The first enemy thing a straight line meets, nearer than `far`. */
export function strike(w: World, team: Team, x: number, y: number, z: number, d: [number, number, number], far: number): Hit | null {
  let best: Hit | null = null, lim = far; const [dx, dy, dz] = d;
  for (const f of w.fighters) {
    if (f.team === team || !alive(f)) continue; const ox = f.x - x, oz = f.z - z, m = ox * dx + oz * dz; if (m < -2 || m - 2 > lim) continue; const info = ROLES[f.role]; const px = ox - dx * m, pz = oz - dz * m; if (px * px + pz * pz > 7 && dx * dx + dz * dz > 0.5) continue;
    const s = Math.sin(f.yaw), c = Math.cos(f.yaw), k = f.crouch ? 0.72 : 1;
    for (const b of info.balls) { const cx = ox + s * b.f, cy = f.y + b.y * k - y, cz = oz + c * b.f, t = cx * dx + cy * dy + cz * dz; if (t < 0) continue; const q = cx * cx + cy * cy + cz * cz - t * t, r2 = b.r * b.r; if (q > r2) continue; const at = t - Math.sqrt(r2 - q); if (at < lim || (best && best.f === f && b.head && at < lim + 0.25)) { lim = Math.min(lim, at); best = { t: at, f, head: b.head }; } }
  }
  const tube = (cx: number, cy: number, cz: number, r: number, tall: number): number => { const ox = cx - x, oz = cz - z, fl = dx * dx + dz * dz || 1e-6, m = (ox * dx + oz * dz) / fl, px = ox - dx * m, pz = oz - dz * m, q = px * px + pz * pz; if (q > r * r) return -1; const t = Math.max(0, m - Math.sqrt((r * r - q) / fl)), h = y + dy * t; if (m < 0 && ox * ox + oz * oz > r * r) return -1; if (h > cy + tall) { if (dy >= 0) return -1; const u = (cy + tall - y) / dy, a = x + dx * u - cx, b = z + dz * u - cz; return a * a + b * b < r * r ? u : -1; } return h < cy - 0.3 ? -1 : t; };
  for (const s of w.built) { if (s.team === team) continue; const i = infoOf(s), t = tube(s.x, s.y, s.z, i.r, i.tall); if (t >= 0 && t < lim) { lim = t; best = { t, s }; } }
  if (team === 1) PLACES.forEach((p, i) => { if (w.ground[i].power <= 0) return; const t = tube(p.breaker[0], footing(p.breaker[0], p.breaker[1]), p.breaker[1], 0.7, 2.2); if (t >= 0 && t < lim) { lim = t; best = { t, breaker: i }; } });
  return best;
}
const between = (a: ArmInfo, d: number) => 1 - 0.55 * clamp((d - a.near) / (a.far - a.near), 0, 1);

/** Everything one pull of the trigger does. */
export function shoot(w: World, f: Fighter, arm: Arm, off: number) {
  const a = ARMS[arm], ex = f.x, ey = f.y + eyeOf(f), ez = f.z, c = Math.cos(f.yaw), s = Math.sin(f.yaw); let end: [number, number, number] = [ex, ey, ez];
  for (let i = 0; i < a.pellets; i++) {
    const q = nextRandom(w) * 6.2832, r = Math.sqrt(nextRandom(w)) * off, d = lookOf(f.yaw + (Math.cos(q) * r) / Math.max(0.3, Math.cos(f.pitch)), clamp(f.pitch + Math.sin(q) * r, -1.55, 1.55)), wall = ray(ex, ey, ez, d[0], d[1], d[2], 260), hit = strike(w, f.team, ex, ey, ez, d, wall), t = hit ? Math.max(0, hit.t) : wall, x = ex + d[0] * t, y = ey + d[1] * t, z = ez + d[2] * t; if (!i) end = [x, y, z];
    if (!hit) { if (t < 259) say(w, 'impact', x, y, z, f.id, 0); continue; } const dmg = a.dmg * between(a, t);
    if (hit.f) {
      const v = hit.f, face = Math.cos(wrap(Math.atan2(-d[0], -d[2]) - v.yaw));
      if (v.guard && face > 0.25 && v.energy > 2) { v.energy -= GUARDING.energy * (a.dmg / 12); say(w, 'block', x, y, z, v.id, 0); wound(w, v, dmg * GUARDING.keep, f, arm, [x, y, z]); if (nextRandom(w) < GUARDING.back && t < 30) wound(w, f, dmg * 0.6, v, 'blades'); continue; }
      say(w, 'splat', x, y, z, f.id, v.team); wound(w, v, dmg * (hit.head ? a.head : 1), f, arm, [x, y, z], hit.head);
    } else if (hit.s) { say(w, 'impact', x, y, z, f.id, hit.s.team ? 3 : 1); wreck(w, hit.s, dmg * a.wreck, f); } else if (hit.breaker !== undefined) { say(w, 'impact', x, y, z, f.id, 1); shortOut(w, hit.breaker, dmg * a.wreck, f); }
  }
  say(w, 'shot', ex + c * 0.17 + s * 0.6, ey - 0.12 + Math.sin(f.pitch) * 0.6, ez - s * 0.17 + c * 0.6, f.id, w.tick, arm, end);
}

/** Teeth, blades and rifle butts: whatever is close and in front. */
export function bite(w: World, f: Fighter, dmg: number, reach: number, wide: number, hard: number, most: number, how: string): boolean {
  const ex = f.x, ey = f.y + eyeOf(f) * 0.85, ez = f.z, near: { d: number; f?: Fighter; s?: Structure; b?: number; x: number; y: number; z: number }[] = [], R = ROLES[f.role].r;
  const facing = (x: number, z: number, extra: number) => { const d = Math.hypot(x - ex, z - ez); return d < 0.5 || Math.abs(wrap(Math.atan2(x - ex, z - ez) - f.yaw)) < wide + Math.atan2(extra, d); };
  for (const v of w.fighters) { if (v.team === f.team || !alive(v)) continue; const r = ROLES[v.role].r, d = Math.hypot(v.x - ex, v.z - ez) - r - R * 0.4, my = clamp(ey, v.y, v.y + tallOf(v)), h = Math.abs(my - ey); if (d > reach || h > reach * 0.75 || !facing(v.x, v.z, r) || !open({ x: ex, y: ey, z: ez }, { x: v.x, y: v.y + tallOf(v) * 0.7, z: v.z })) continue; near.push({ d, f: v, x: v.x, y: my, z: v.z }); }
  for (const s of w.built) { if (s.team === f.team) continue; const i = infoOf(s), d = Math.hypot(s.x - ex, s.z - ez) - i.r - R * 0.4; if (d < reach + 0.2 && ey - 1.2 < s.y + i.tall && facing(s.x, s.z, i.r)) { const l = Math.hypot(s.x - ex, s.z - ez) || 1; near.push({ d: d + 0.3, s, x: s.x - ((s.x - ex) / l) * i.r, y: Math.min(ey, s.y + i.tall), z: s.z - ((s.z - ez) / l) * i.r }); } }
  if (f.team === 1) PLACES.forEach((p, i) => { const d = Math.hypot(p.breaker[0] - ex, p.breaker[1] - ez) - 0.6 - R * 0.4; if (w.ground[i].power > 0 && d < reach && facing(p.breaker[0], p.breaker[1], 0.6)) near.push({ d: d + 0.4, b: i, x: p.breaker[0], y: ey, z: p.breaker[1] }); });
  near.sort((a, b) => a.d - b.d); for (const q of near.slice(0, most)) {
    if (q.f) { const v = q.f; if (v.guard && isForm(v.role)) { v.energy -= 14; say(w, 'block', q.x, q.y, q.z, v.id, 0); wound(w, v, dmg * 0.4, f, how, [q.x, q.y, q.z]); continue; } say(w, 'chomp', q.x, q.y, q.z, f.id, 0, how); wound(w, v, dmg, f, how, [q.x, q.y, q.z]); const d = Math.hypot(v.x - ex, v.z - ez) || 1; v.vx += ((v.x - ex) / d) * dmg * 0.05; v.vz += ((v.z - ez) / d) * dmg * 0.05; if (f.energy < 100 && f.team) f.energy = Math.min(100, f.energy + 4); }
    else { say(w, 'chomp', q.x, q.y, q.z, f.id, 1, how); if (q.s) wreck(w, q.s, dmg * hard, f); else shortOut(w, q.b!, dmg * hard, f); }
  }
  return near.length > 0;
}

/** Everything close enough to a blast, less the further off it is. Your own side only feels what it threw itself. */
export function boom(w: World, x: number, y: number, z: number, r: number, dmg: number, hard: number, team: Team, by: Fighter | null, how: string) {
  say(w, 'boom', x, y, z, by?.id ?? 0, r / 5, how);
  for (const f of w.fighters) { if (!alive(f) || (f.team === team && f !== by)) continue; const t = tallOf(f), d = Math.max(0, Math.hypot(f.x - x, clamp(y, f.y, f.y + t) - y, f.z - z) - ROLES[f.role].r); if (d > r || !open({ x, y: y + 0.3, z }, { x: f.x, y: f.y + t * 0.6, z: f.z })) continue; const k = 1 - (d / r) * 0.8, l = Math.hypot(f.x - x, f.z - z) || 1; if (how !== 'spit') { f.vx += ((f.x - x) / l) * 7 * k; f.vz += ((f.z - z) / l) * 7 * k; f.vy += 3.4 * k; f.ground = false; } wound(w, f, dmg * k * (f === by ? 0.45 : 1), f === by ? null : by, how); }
  for (const s of [...w.built]) if (s.team !== team) { const d = Math.max(0, Math.hypot(s.x - x, s.z - z) - infoOf(s).r); if (d < r) wreck(w, s, dmg * hard * (1 - (d / r) * 0.8), by); }
  if (team === 1) PLACES.forEach((p, i) => { const d = Math.hypot(p.breaker[0] - x, p.breaker[1] - z); if (d < r) shortOut(w, i, dmg * hard * 0.6, by); });
}
/** Send something through the air. */
export function lob(w: World, f: Fighter, kind: Shotkind, speed: number, up = 0.12) {
  const [dx, dy, dz] = lookOf(f.yaw, clamp(f.pitch + up, -1.5, 1.5)), r = ROLES[f.role].r; w.shells.push({ id: w.nextId++, kind, team: f.team, by: f.id, x: f.x + dx * (r * 0.6), y: f.y + eyeOf(f) - 0.1, z: f.z + dz * (r * 0.6), vx: dx * speed + f.vx * 0.4, vy: dy * speed, vz: dz * speed + f.vz * 0.4, t: 0, stuck: false });
  say(w, kind === 'spit' || kind === 'spore' ? 'hiss' : 'throw', f.x, f.y + eyeOf(f), f.z, f.id, 0, kind);
}
/** A leaping thing meets somebody. A rifle butt at the right moment sends it sprawling. */
export function pounce(w: World, f: Fighter, dmg: number, how: string): boolean {
  for (const v of w.fighters) {
    if (v.team === f.team || !alive(v)) continue; const d = Math.hypot(v.x - f.x, v.z - f.z), r = ROLES[v.role].r + ROLES[f.role].r; if (d > r + 0.35 || f.y > v.y + tallOf(v) || f.y + tallOf(f) < v.y) continue;
    const met = Math.cos(wrap(Math.atan2(f.x - v.x, f.z - v.z) - v.yaw)) > 0.4;
    if (!isForm(v.role) && v.struck < MELEE.parry && met && f.role !== 'brute') { f.stun = MELEE.stun; f.dash = 0; const l = d || 1; f.vx = ((f.x - v.x) / l) * 7; f.vz = ((f.z - v.z) / l) * 7; f.vy = 3; f.ground = false; say(w, 'parry', (f.x + v.x) / 2, v.y + 1.3, (f.z + v.z) / 2, v.id, 1, '', [f.id, 0, 0]); wound(w, f, MELEE.dmg, v, 'parry'); pay(v, 0.5); return true; }
    say(w, 'chomp', v.x, v.y + 1, v.z, f.id, 0, how); wound(w, v, dmg, f, how); const l = Math.hypot(f.vx, f.vz) || 1; v.vx += (f.vx / l) * 5; v.vz += (f.vz / l) * 5; return true;
  }
  return false;
}
export { LEAP, range };
