/** One sixtieth of a second of everything. */
import { clear, floorAt, near, open, ray } from './bodies';
import { act, raise } from './act';
import { think } from './bots/think';
import { planSide } from './bots/plan';
import { boom, eyeOf, pay, strike, tallOf, wound, wreck } from './fight';
import { alive, count, grown, infoOf, lumpsOf, smoky, working } from './land';
import { footing } from './map';
import { nextRandom, range } from './rng';
import { ARMS, BUILD, crowd, CROWD, DROPS, GUARD, KINDS, LEVELS, MATCH, MONEY, ROLES, SEEN, SPAWN, SPORES, TECHS } from './tuning';
import { clamp, type Fighter, type Input, STEP, type Structure, type Team, type World, wrap } from './types';
import { outfit, say } from './world';

export { STEP };
const byId = (w: World, id: number) => w.fighters.find((f) => f.id === id) ?? null;

function shells(w: World) {
  for (const s of w.shells) {
    s.t += STEP; const by = byId(w, s.by), arm = ARMS[s.kind === 'shell' ? 'launcher' : s.kind === 'spore' ? 'spit' : s.kind];
    if (!s.stuck) {
      const heavy = s.kind === 'shell' ? 9 : s.kind === 'spit' || s.kind === 'spore' ? 8 : 15; s.vy -= heavy * STEP; const l = Math.hypot(s.vx, s.vy, s.vz) || 1e-6, d: [number, number, number] = [s.vx / l, s.vy / l, s.vz / l], go = l * STEP, wall = ray(s.x, s.y, s.z, d[0], d[1], d[2], go + 0.12), hit = strike(w, s.team, s.x, s.y, s.z, d, Math.min(wall, go) + 0.2), burst = s.kind === 'shell' || s.kind === 'spit' || s.kind === 'spore';
      if (hit && (burst || hit.s || hit.breaker !== undefined)) { s.x += d[0] * Math.max(0, hit.t - 0.1); s.y += d[1] * Math.max(0, hit.t - 0.1); s.z += d[2] * Math.max(0, hit.t - 0.1); if (burst) s.t = 99; else if (s.kind === 'charge') s.stuck = true; else { s.vx *= -0.25; s.vz *= -0.25; } }
      else if (wall < go + 0.1) {
        s.x += d[0] * Math.max(0, wall - 0.12); s.y += d[1] * Math.max(0, wall - 0.12); s.z += d[2] * Math.max(0, wall - 0.12); if (burst) s.t = 99; else if (s.kind === 'charge' || s.kind === 'mine') { s.stuck = true; s.y = Math.max(s.y - 0.1, footing(s.x, s.z)); say(w, 'land', s.x, s.y, s.z, s.id, 0); }
        else { const g = floorAt(s.x, s.z, s.y); if (s.y - g < 0.4 && s.vy < 0) { s.vy *= -0.36; s.vx *= 0.62; s.vz *= 0.62; if (Math.abs(s.vy) < 0.9) { s.stuck = true; s.y = g + 0.08; } } else { s.vx *= -0.4; s.vz *= -0.4; } }
      } else { s.x += s.vx * STEP; s.y += s.vy * STEP; s.z += s.vz * STEP; const g = footing(s.x, s.z); if (s.y < g + 0.05) { s.y = g + 0.08; if (burst) s.t = 99; else if (s.kind === 'charge' || s.kind === 'mine') s.stuck = true; else { s.vy = Math.abs(s.vy) * 0.36; s.vx *= 0.62; s.vz *= 0.62; if (s.vy < 0.9) s.stuck = true; } } }
    }
    const fuse = { grenade: 2.1, charge: 3.6, smoke: 1.3, mine: 1e9, shell: 5, spit: 4, spore: 3 }[s.kind]; if (s.kind === 'charge' && s.stuck && Math.floor(s.t * 3) !== Math.floor((s.t - STEP) * 3)) say(w, 'beep', s.x, s.y, s.z, s.id);
    const trip = s.kind === 'mine' && s.stuck && s.t > 1.2 && w.tick % 4 === 0 && w.fighters.some((f) => f.team !== s.team && alive(f) && Math.hypot(f.x - s.x, f.z - s.z) < 1.9 && Math.abs(f.y - s.y) < 1.8);
    if (s.t < fuse && !trip) continue; s.t = 1e9;
    if (s.kind === 'smoke') { w.clouds.push({ id: w.nextId++, kind: 'smoke', team: s.team, by: s.by, x: s.x, y: s.y, z: s.z, r: 5.2, t: 14 }); say(w, 'hiss', s.x, s.y, s.z, s.by, 0, 'smoke'); }
    else if (s.kind === 'spore') { w.clouds.push({ id: w.nextId++, kind: 'spore', team: s.team, by: s.by, x: s.x, y: s.y, z: s.z, r: SPORES.r, t: SPORES.secs }); say(w, 'boom', s.x, s.y, s.z, s.by, 0.5, 'spore'); }
    else boom(w, s.x, s.y, s.z, arm.burst!, arm.dmg, arm.wreck, s.team, by, s.kind);
  }
  // Mines wait for ever, but nobody may leave more than a handful about.
  w.shells = w.shells.filter((s) => s.t < 1e8 || (s.kind === 'mine' && s.t < 1e8)); for (const f of w.fighters) { const m = w.shells.filter((s) => s.kind === 'mine' && s.by === f.id); if (m.length > 5) w.shells = w.shells.filter((s) => s !== m[0]); }
}
function clouds(w: World) {
  for (const c of w.clouds) { c.t -= STEP; if (c.kind === 'spore' && w.tick % 15 === 0) for (const f of w.fighters) if (f.team !== c.team && alive(f) && Math.hypot(f.x - c.x, f.z - c.z) < c.r + 0.3 && Math.abs(f.y - c.y) < 3) { f.gas = 0.6; wound(w, f, SPORES.dmg / 4, byId(w, c.by), 'spore'); } if (c.kind === 'scan' && w.tick % 12 === 0) { for (const f of w.fighters) if (f.team !== c.team && !f.dead && Math.hypot(f.x - c.x, f.z - c.z) < c.r) f.seen[c.team] = w.time; for (const s of w.built) if (s.team !== c.team && Math.hypot(s.x - c.x, s.z - c.z) < c.r) s.seen[c.team] = 1; } }
  w.clouds = w.clouds.filter((c) => c.t > 0);
}
function drops(w: World) {
  for (const d of w.drops) { d.t += STEP; if (w.tick % 6) continue; for (const f of w.fighters) { if (f.team !== d.team || !alive(f) || f.grow > 0 || Math.hypot(f.x - d.x, f.z - d.z) > ROLES[f.role].r + 0.9 || Math.abs(f.y - d.y) > 2) continue; const most = ROLES[f.role].hp;
    if (d.kind === 'ammo') { if (!f.spare.some((n, i) => n < ARMS[ROLES[f.role].kit[i] ?? 'pistol'].spare * 0.9)) continue; f.spare = f.spare.map((n, i) => { const a = ARMS[ROLES[f.role].kit[i] ?? 'pistol']; return Math.min(a.spare, n + a.spare * 0.5); }); } else { if (f.hp >= most * 0.95) continue; f.hp = Math.min(most, f.hp + (d.kind === 'med' ? DROPS.med.heal : DROPS.bloom.heal + most * 0.08)); f.gas = 0; } say(w, 'took', d.x, d.y, d.z, f.id, d.team, d.kind); d.t = 999; break; } }
  w.drops = w.drops.filter((d) => d.t < 45);
}
function structures(w: World) {
  for (const s of w.built) {
    s.hurt += STEP; if (s.busy > 0) s.busy -= STEP; const i = infoOf(s);
    if (s.team === 1) { if (s.done < 1) raise(w, s, BUILD.alone, null); else { if (s.reach < i.reach) s.reach = Math.min(i.reach, s.reach + 0.35 * STEP); if (s.hp < i.hp && s.hurt > 6 && !(s.kind === 'base' && w.time > MATCH.mend)) s.hp = Math.min(i.hp, s.hp + i.hp * 0.004 * STEP * (w.sides[1].tech.includes('mend') ? 2 : 1)); } }
    if (s.kind !== 'guard' || !working(w, s)) { s.foe = 0; continue; } const g = GUARD[s.team], y = s.y + 1.2; s.wait -= STEP;
    if ((w.tick + s.id) % 14 === 0) { let far = g.range, foe = 0; for (const f of w.fighters) { if (f.team === s.team || !alive(f)) continue; const d = Math.hypot(f.x - s.x, f.z - s.z) - (f.id === s.foe ? 3 : 0); if (d < far && open({ x: s.x, y, z: s.z }, { x: f.x, y: f.y + tallOf(f) * 0.6, z: f.z }) && !smoky(w, s.x, s.z, f.x, f.z)) { far = d; foe = f.id; } } if (foe && !s.foe) { s.wait = 0.45; say(w, 'turret', s.x, y, s.z, s.id, s.team); } s.foe = foe; }
    const f = s.foe ? byId(w, s.foe) : null; if (!f || !alive(f) || s.wait > 0) continue; s.wait = g.rate; const d = Math.hypot(f.x - s.x, f.z - s.z), true_ = nextRandom(w) < clamp(0.92 - d * 0.014 - f.speed * 0.022, 0.25, 0.9), hy = f.y + tallOf(f) * 0.55, m = true_ ? 0 : 0.7, to: [number, number, number] = [f.x + range(w, -m, m), hy + range(w, -m, m), f.z + range(w, -m, m)];
    f.seen[s.team] = w.time; const a = Math.atan2(f.x - s.x, f.z - s.z); say(w, 'shot', s.x + Math.sin(a) * 0.8, y, s.z + Math.cos(a) * 0.8, s.id, w.tick, s.team ? 'spikes' : 'turret', to); if (true_) { if (f.guard && Math.cos(wrap(a + Math.PI - f.yaw)) > 0.25) { f.energy -= 4; say(w, 'block', to[0], to[1], to[2], f.id); } else { say(w, 'splat', to[0], to[1], to[2], s.id, f.team); wound(w, f, g.dmg * crowd(w.fighters.length, CROWD.guard), null, s.team ? 'thorn' : 'turret', to); } }
  }
}
function money(w: World) {
  for (const t of [0, 1] as Team[]) {
    const side = w.sides[t], wells = count(w, t, 'well'), n = earns(w, t); side.supply = Math.min(400, side.supply + n * STEP); side.earned += n * STEP; const p = ((0.6 + wells) / MONEY.points) * STEP; for (const f of w.fighters) if (f.team === t) f.points = Math.min(MONEY.most, f.points + p * (f.seat ? 1.3 : 1));
    if (side.study && count(w, t, 'tech')) { side.left -= STEP; if (side.left <= 0) { side.tech.push(side.study); const b = w.built.find((s) => s.team === t && s.kind === 'tech'); say(w, 'studied', b?.x ?? 0, b?.y ?? 0, b?.z ?? 0, 0, t, side.study); side.study = null; } }
  }
}
/** Everywhere somebody could come back. */
export const doors = (w: World, t: Team): Structure[] => w.built.filter((s) => s.team === t && (s.kind === 'base' || s.kind === 'spawn' || s.kind === 'forward') && working(w, s));
/** Seconds between one body and the next. */
/** Supply a second. */
export const earns = (w: World, t: Team) => ((count(w, t, 'base') ? 1 / MONEY.base : 0) + count(w, t, 'well') / MONEY.well) * crowd(w.fighters.length, CROWD.earn);
export const pace = (w: World, t: Team) => (SPAWN.base / (1 + SPAWN.each * count(w, t, 'spawn')) / Math.max(1, crowd(w.fighters.length, CROWD.back))) * (1 + (SPAWN.late - 1) * clamp((w.time - SPAWN.slow) / (MATCH.late - SPAWN.slow), 0, 1));
function spawns(w: World) {
  for (const t of [0, 1] as Team[]) {
    const side = w.sides[t], all = doors(w, t), back = (f: Fighter) => enter(w, f, all.find((s) => s.id === f.spawn) ?? all.find((s) => s.kind === 'base') ?? all[0]); if (side.queue > 0) side.queue -= STEP; if (!all.length) continue;
    for (const q of w.fighters) if (!q.bot && q.dead && q.team === t && q.ready && !q.seat && q.t >= SPAWN.you) { back(q); if (w.time > 3) side.queue = Math.max(0, side.queue) + pace(w, t); }
    if (side.queue > 0 && w.time > 3) continue;
    // At the very start everyone arrives at once.
    let f: Fighter | null = null; for (const q of w.fighters) if (q.bot && q.dead && q.team === t && q.ready && !q.seat && q.t >= SPAWN.wait && (!f || q.t > f.t)) f = q; if (!f) continue; back(f); side.queue = w.time > 3 ? pace(w, t) : 0;
  }
}
function enter(w: World, f: Fighter, s: Structure) {
  const r0 = infoOf(s).r, lumps = lumpsOf(w); let x = s.x, z = s.z + r0 + 1; for (let n = 0; n < 40; n++) { const a = nextRandom(w) * 6.283, r = r0 + 0.9 + nextRandom(w) * (1 + n * 0.12), px = s.x + Math.sin(a) * r, pz = s.z + Math.cos(a) * r; if (clear(px, pz, 0.6) && Math.abs(footing(px, pz) - s.y) < 2.5 && !lumps.some((l) => Math.hypot(l.x - px, l.z - pz) < l.r + 0.5) && open({ x: s.x, y: s.y + 1.2, z: s.z }, { x: px, y: footing(px, pz) + 1.2, z: pz })) { x = px; z = pz; break; } }
  const info = ROLES[f.next], side = w.sides[f.team], ok = f.points >= info.cost && (!info.needs || side.tech.includes(info.needs)), role = ok ? f.next : f.team ? 'skitter' : 'rifle'; f.points -= ok ? info.cost : 0;
  const ammo = f.points; outfit(f, role); f.points = ammo; f.x = f.px = x; f.z = f.pz = z; f.y = f.py = floorAt(x, z, footing(x, z) + 0.3); f.vx = f.vy = f.vz = 0; f.ground = true; f.dead = false; f.t = 0; f.hurt = f.struck = f.bit = f.fired = 9; f.wait = f.reload = f.melee = f.swap = f.stun = f.gas = f.kick = f.bloom = f.dash = 0; f.was = 63; f.yaw = f.pyaw = Math.atan2(x - s.x, z - s.z); f.pitch = 0; f.seen = [-99, -99]; f.grow = f.team ? 0.9 + (role === 'skitter' ? 0 : ROLES[role].grow * 0.4) : 0; f.next = role; f.mind.way = []; f.mind.foe = 0; f.mind.yaw = f.yaw; f.mind.pitch = 0;
  say(w, 'spawn', x, f.y, z, f.id, f.team, role);
}

/** Who has seen whom. A few of them look each step, so that everybody has looked five times a second. */
function sight(w: World) {
  for (const f of w.fighters) {
    if ((f.id + w.tick) % 12 || !alive(f) || f.grow > 0) continue; const scope = f.aim && f.role === 'marks', far = scope ? 190 : f.team ? 52 : 62, cone = scope ? 0.955 : 0.3, ex = f.x, ey = f.y + eyeOf(f), ez = f.z, s = Math.sin(f.yaw), c = Math.cos(f.yaw);
    for (const v of w.fighters) {
      if (v.team === f.team || !alive(v)) continue; const dx = v.x - ex, dz = v.z - ez, d = Math.hypot(dx, dz); if (d > far) continue; // The Seam feels running feet through the ground.
      if (f.team === 1 && d < 15 && v.speed > 5 && v.ground) { v.seen[1] = w.time; continue; } if (d > 5 && (dx * s + dz * c) / d < cone) continue; if (v.crouch && d > 30) continue;
      if (open({ x: ex, y: ey, z: ez }, { x: v.x, y: v.y + tallOf(v) * 0.7, z: v.z }) && !smoky(w, ex, ez, v.x, v.z)) v.seen[f.team] = w.time;
    }
    for (const q of w.built) if (q.team !== f.team && !q.seen[f.team]) { const d = Math.hypot(q.x - ex, q.z - ez), t = infoOf(q).tall; if (d < 48 && open({ x: ex, y: ey, z: ez }, { x: q.x, y: q.y + t + 0.2, z: q.z })) q.seen[f.team] = 1; }
  }
  if (w.tick % 20 === 0) for (const q of w.built) if (q.done >= 1) for (const v of w.fighters) if (v.team !== q.team && alive(v) && Math.hypot(v.x - q.x, v.z - q.z) < 17 && open({ x: q.x, y: q.y + infoOf(q).tall + 0.3, z: q.z }, { x: v.x, y: v.y + 1, z: v.z })) v.seen[q.team] = w.time;
}
/** Nobody stands inside anybody else, apart from the smallest. */
function shoulder(w: World) {
  const all = w.fighters; for (let i = 0; i < all.length; i++) { const a = all[i]; if (!alive(a)) continue; for (let j = i + 1; j < all.length; j++) { const b = all[j]; if (!alive(b)) continue; const dx = b.x - a.x, dz = b.z - a.z; if (dx > 2 || dx < -2 || dz > 2 || dz < -2 || Math.abs(a.y - b.y) > 1.4) continue; const r = (ROLES[a.role].r + ROLES[b.role].r) * 0.85, d = Math.hypot(dx, dz); if (d >= r || d < 1e-4) continue; const push = (r - d) * 3.2, ma = ROLES[b.role].hp / (ROLES[a.role].hp + ROLES[b.role].hp); a.vx -= (dx / d) * push * ma; a.vz -= (dz / d) * push * ma; b.vx += (dx / d) * push * (1 - ma); b.vz += (dz / d) * push * (1 - ma); } }
}
function weather(w: World) {
  const s = w.sky; s.hour += MATCH.rate * STEP; if (s.hour > 23.4) s.hour = 23.4; const k = w.time - w.storm, on = k > 0 && k < 300 ? Math.min(1, k / 40, (300 - k) / 40) : 0; s.rain = on * 0.85; s.wet = clamp(s.wet + (on > 0.2 ? STEP / 50 : -STEP / 200), 0, 1); s.fog = 0.05 + on * 0.12 + clamp((s.hour - 19) / 3, 0, 1) * 0.12; if (k > 340) w.storm = w.time + range(w, 300, 700);
}

/** Move the whole match on one step. `you` is what the person at the keyboard wants, if there is one. */
export function step(w: World, you: Input | null = null) {
  w.events = []; w.tick++; w.time += STEP; if (w.over) { w.over.t += STEP; }
  for (const t of [0, 1] as Team[]) if ((w.tick + t * 31) % 60 === 0) planSide(w, t);
  shoulder(w); for (const f of w.fighters) act(w, f, f.id === w.you && you ? you : think(w, f));
  shells(w); clouds(w); drops(w); structures(w); money(w); if (!w.over) spawns(w); sight(w); weather(w); for (const g of w.ground) g.hurt += STEP; for (const q of w.feed) q.t += STEP; w.feed = w.feed.filter((q) => q.t < 7);
  // Late on, everything both sides have built starts to fail, and whoever holds less fails faster.
  if (w.time > MATCH.late && !w.over) for (const t of [0, 1] as Team[]) { const mine = count(w, t, 'well'), theirs = count(w, t ? 0 : 1, 'well'); for (const s of w.built) if (s.team === t && s.kind === 'base') { s.hp -= (KINDS[t].base.hp / MATCH.fade) * STEP * (mine < theirs ? 1.5 : 1); if (s.hp <= 0) { s.hp = 1; wreck(w, s, 5, null); } } }
  if (!w.over) { const has = [count(w, 0, 'base'), count(w, 1, 'base')]; if (!has[0] || !has[1]) { const team: Team = has[0] ? 0 : has[1] ? 1 : w.sides[0].kills >= w.sides[1].kills ? 0 : 1; w.over = { team, t: 0 }; for (const s of [...w.built]) if (s.team !== team) wreck(w, s, 1e6, null); say(w, 'win', 0, 0, 0, 0, team); } }
}
export { grown, LEVELS, near, pay, SEEN, TECHS };
