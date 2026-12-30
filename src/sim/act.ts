/** Turning what somebody wants into what they do. Nothing here knows whether a person or a bot is asking. */
import { drift, type Frame, type Lump, near } from './bodies';
import { clamp, STEP } from './maths';
import { footing, PLACES, wading } from './map';
import { alive, grown, infoOf, lumpsOf, working } from './land';
import { bite, eyeOf, lob, pay, pounce, shoot, wound, wreck } from './fight';
import { ARMS, BREAKER, BUILD, CHARGE, crowd, CROWD, DASH, ENERGY, HEAL, isForm, KINDS, kitOf, LEAP, MATCH, MELEE, MONEY, PERKS, ROLES, SPORES } from './tuning';
import { type Fighter, type Input, type Perk, type Role, type Structure, type World, wrap } from './types';
import { outfit, say } from './world';

const FIRE = 1, ALT = 2, JUMP = 4, RUN = 8, USE = 16, MEL = 32;
const facing = (f: Fighter, x: number, z: number, wide: number) => Math.abs(wrap(Math.atan2(x - f.x, z - f.z) - f.yaw)) < wide;
/** The nearest thing of your own that wants hands on it. */
export function chore(w: World, f: Fighter, reach = 2.3): Structure | null {
  let best: Structure | null = null, far = reach; for (const s of w.built) { if (s.team !== f.team || (s.done >= 1 && s.hp >= infoOf(s).hp)) continue; const r = infoOf(s).r, d = Math.hypot(s.x - f.x, s.z - f.z) - r - ROLES[f.role].r; if (d < far && facing(f, s.x, s.z, 0.9 + Math.atan2(r, d + r))) { far = d; best = s; } } return best;
}
/** A breaker within arm's length that could be mended. */
export function fuse(w: World, f: Fighter): number { return PLACES.findIndex((p, i) => w.ground[i].power < BREAKER.hp && Math.hypot(p.breaker[0] - f.x, p.breaker[1] - f.z) < 2.9 && !grown(w, p.breaker[0], p.breaker[1])); }
/** One of yours on the ground, not too long gone. */
export const patient = (w: World, f: Fighter) => w.fighters.find((v) => v.dead && v !== f && v.team === f.team && v.t < HEAL.corpse && v.t > 0.4 && Math.hypot(v.x - f.x, v.z - f.z) < 2.3 && Math.abs(v.y - f.y) < 2) ?? null;
export const store = (w: World, f: Fighter) => w.built.find((s) => s.team === f.team && (s.kind === 'tech' || s.kind === 'base') && working(w, s) && Math.hypot(s.x - f.x, s.z - f.z) < infoOf(s).r + 4.5) ?? null;
const chair = (w: World, f: Fighter) => w.built.find((s) => s.team === f.team && s.kind === 'base' && s.done >= 1 && Math.hypot(s.x - f.x, s.z - f.z) < infoOf(s).r + 2.6) ?? null;
const hole = (w: World, f: Fighter) => w.built.find((s) => s.team === f.team && s.kind === 'forward' && s.team === 1 && s.done >= 1 && Math.hypot(s.x - f.x, s.z - f.z) < 2.2) ?? null;
/** What holding Use would do just now, for whoever is drawing the prompt. */
export function offer(w: World, f: Fighter): { what: 'build' | 'mend' | 'power' | 'revive' | 'sit' | 'burrow'; name: string; part: number } | null {
  if (!alive(f) || f.grow > 0) return null;
  if (f.role === 'medic') { const v = patient(w, f); if (v) return { what: 'revive', name: v.name, part: f.useT / HEAL.revive }; }
  if (f.team === 0 || f.role === 'mason') { const s = chore(w, f); if (s) return { what: s.done < 1 ? 'build' : 'mend', name: infoOf(s).name, part: s.done < 1 ? s.done : s.hp / infoOf(s).hp }; }
  if (f.team === 0) { const i = fuse(w, f); if (i >= 0) { const g = w.ground[i].power; return { what: 'power', name: PLACES[i].short, part: g <= 0 ? 1 + g / BREAKER.hp : g / BREAKER.hp }; } }
  if (chair(w, f)) return { what: 'sit', name: KINDS[f.team].base.name, part: 0 };
  if (hole(w, f) && w.built.some((s) => s.team === 1 && s.kind === 'forward' && s.done >= 1 && s !== hole(w, f))) return { what: 'burrow', name: '', part: f.useT / 0.8 }; return null;
}
function labour(w: World, f: Fighter, rate: number, reach: number): boolean {
  const s = chore(w, f, reach); if (s) {
    if (s.done < 1) raise(w, s, rate, f); else if (s.kind !== 'base' || w.time < MATCH.mend) s.hp = Math.min(infoOf(s).hp, s.hp + BUILD.mend * rate * STEP); if (w.tick % 9 === 0) { const l = Math.hypot(s.x - f.x, s.z - f.z) || 1, r = infoOf(s).r; say(w, 'work', s.x - ((s.x - f.x) / l) * r, s.y + 0.8, s.z - ((s.z - f.z) / l) * r, f.id, f.team); } return true;
  }
  if (f.team) return false; const i = fuse(w, f); if (i < 0) return false; const g = w.ground[i], p = PLACES[i], was = g.power; g.power = Math.min(BREAKER.hp, g.power + BREAKER.mend * rate * STEP); if (w.tick % 9 === 0) say(w, 'work', p.breaker[0], footing(p.breaker[0], p.breaker[1]) + 1.2, p.breaker[1], f.id, 0);
  if (was <= 0 && g.power > 0) { g.power = BREAKER.hp * 0.5; pay(f, MONEY.capture); say(w, 'lit', p.breaker[0], footing(p.breaker[0], p.breaker[1]), p.breaker[1], f.id, i, p.name); } return true;
}
/** Put some work into something. */
export function raise(w: World, s: Structure, rate: number, by: Fighter | null) { if (by) rate /= crowd(w.fighters.length, CROWD.grow); else rate *= crowd(w.fighters.length, CROWD.grow);
  const i = infoOf(s), d = (rate * STEP) / i.secs; s.done = Math.min(1, s.done + d); s.hp = Math.min(i.hp, s.hp + i.hp * d * 0.9); if (by) pay(by, d * MONEY.build);
  if (s.done >= 1) { w.rev++; say(w, 'built', s.x, s.y, s.z, by?.id ?? 0, s.team, s.kind); if (s.kind === 'well') for (const f of w.fighters) if (f.team === s.team && alive(f) && Math.hypot(f.x - s.x, f.z - s.z) < 30) pay(f, MONEY.capture); }
}

/** Buy something at the armoury. Returns why not, or nothing. */
export function buy(w: World, f: Fighter, perk: Perk): string {
  const p = PERKS[perk]; if (f.team !== 0 || !alive(f)) return 'Not now'; if (f.perks.includes(perk) && !(perk === 'vest' && f.armour <= 0)) return 'You have one'; if (p.needs && !w.sides[0].tech.includes(p.needs)) return 'The commander has to research it'; if (!store(w, f)) return 'Go to an armoury or the command post'; if (f.points < p.cost) return `Costs ${p.cost} points`;
  f.points -= p.cost; const kit = kitOf(f); if (perk === 'vest') f.armour = 60; if (!f.perks.includes(perk)) f.perks.push(perk); if (perk === 'launcher' || perk === 'mines') { const at = kitOf(f).findIndex((a, i) => a !== kit[i]), a = ARMS[perk === 'launcher' ? 'launcher' : 'mine']; f.mag.splice(at, 0, a.mag); f.spare.splice(at, 0, a.spare); if (f.arm >= at) f.arm++; } say(w, 'took', f.x, f.y, f.z, f.id, 0, perk); return '';
}
/** Whether somebody could be this, and if not, why. */
export function able(w: World, f: Fighter, role: Role): string { const r = ROLES[role]; if (isForm(role) !== (f.team === 1)) return 'Wrong side'; if (r.needs && !w.sides[f.team].tech.includes(r.needs)) return 'The commander has to research it'; return r.cost > f.points ? `Costs ${r.cost} points` : ''; }
/** Change into something else without dying first. Creatures do it on growth, and soldiers at an armoury. */
export function become(w: World, f: Fighter, role: Role): string {
  if (!alive(f) || f.grow > 0) return 'Not now'; if (role === f.role) return 'You are one'; const no = able(w, f, role); if (no) return no;
  if (f.team === 1) { if (!f.ground || !grown(w, f.x, f.z)) return 'Stand on growth to change'; f.points -= ROLES[role].cost; f.next = role; f.grow = ROLES[role].grow; f.vx = f.vz = 0; say(w, 'grow', f.x, f.y, f.z, f.id, 1, role); return ''; }
  if (!store(w, f)) return 'Go to an armoury or the command post'; const share = f.hp / ROLES[f.role].hp, perks = f.perks, vest = f.armour; outfit(f, role); f.hp *= share; f.armour = vest; for (const p of perks) { if (p === 'launcher') { f.mag.push(ARMS.launcher.mag); f.spare.push(ARMS.launcher.spare); } } for (const p of perks) if (p === 'mines') { f.mag.push(ARMS.mine.mag); f.spare.push(0); } f.perks = perks; f.swap = 0.5; say(w, 'took', f.x, f.y, f.z, f.id, 0, role); return '';
}
const frame: Frame = { r: 0, tall: 0 };

export function act(w: World, f: Fighter, i: Input) {
  f.px = f.x; f.py = f.y; f.pz = f.z; f.pyaw = f.yaw; f.t += STEP; if (f.dead) { if (!f.ground || Math.hypot(f.vx, f.vz) > 0.1) { f.vx *= 0.92; f.vz *= 0.92; frame.r = 0.3; frame.tall = 0.6; frame.climb = undefined; frame.fly = false; drift(f, frame, NOLUMPS, [0, 0]); } return; }
  const info = ROLES[f.role], seam = isForm(f.role), kit = kitOf(f), side = w.sides[f.team];
  f.fired += STEP; f.hurt += STEP; f.struck += STEP; f.bit += STEP; for (const k of ['wait', 'melee', 'swap', 'stun', 'gas'] as const) if (f[k] > 0) f[k] = Math.max(0, f[k] - STEP); f.kick *= 0.86; f.bloom = Math.max(0, f.bloom - STEP * 0.09);
  if (f.seat) { f.vx = f.vz = 0; if (!chair(w, f)) stand(w, f); return; }
  if (f.grow > 0) { f.grow -= STEP; f.vx = f.vz = 0; f.speed = 0; if (f.grow <= 0) { f.grow = 0; const share = Math.max(0.5, f.hp / info.hp); outfit(f, f.next); f.hp *= share; f.yaw = i.yaw; say(w, 'hatch', f.x, f.y, f.z, f.id, 1, f.role); } return; }
  const down = (i.fire ? FIRE : 0) | (i.alt ? ALT : 0) | (i.jump ? JUMP : 0) | (i.run ? RUN : 0) | (i.use ? USE : 0) | (i.melee ? MEL : 0), pressed = down & ~f.was; f.was = down;
  f.yaw = wrap(i.yaw); f.pitch = clamp(i.pitch, -1.5, 1.5); const lumps = lumpsOf(w), on = seam && grown(w, f.x, f.z), able_ = f.stun <= 0;

  // ---- Getting about
  let mx = able_ ? i.mx : 0, mz = able_ ? i.mz : 0; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } const ahead = mx * Math.sin(f.yaw) + mz * Math.cos(f.yaw);
  f.crouch = i.crouch && !info.fly && f.ground && f.dash <= 0; f.guard = f.role === 'stalker' && i.alt && able_ && f.energy > 3 && f.dash <= 0; if (f.guard) f.energy -= 5 * STEP;
  const arm = kit[f.arm] ?? kit[0], a = ARMS[arm]; f.aim = !seam && i.alt && a.zoom > 1 && f.reload <= 0 && able_; const runs = i.run && ahead > 0.3 && !f.aim && !f.crouch && (seam || (f.energy > 1 && f.reload <= 0 && f.fired > 0.25 && !(i.fire && a.how === 'ray'))); let top = runs ? info.run : info.walk;
  if (!seam && runs && l > 0.3) f.energy = Math.max(0, f.energy - ENERGY.sprint * STEP); if (f.crouch) top *= 0.5; if (f.aim) top *= f.role === 'gunner' ? 0.28 : 0.55; if (f.guard) top *= 0.62; if (!seam && ahead < -0.2) top *= 0.82; if (wading(f.x, f.z) && f.y < -1) top *= f.role === 'brute' ? 0.85 : 0.6; if (f.gas > 0) top *= 0.85; if (on) top *= 1.05;
  const grip = info.fly && !f.ground ? 3.4 : f.ground ? 11 : 1.8; if (f.dash <= 0) { const k = 1 - Math.exp(-grip * STEP); f.vx += (mx * top - f.vx) * k; f.vz += (mz * top - f.vz) * k; }
  if (info.fly) { const want = (i.jump ? 5 : 0) - (i.crouch ? 5.5 : 0) + (l > 0.2 ? Math.sin(f.pitch) * top * clamp(ahead, -1, 1) : 0); if (!f.ground || want > 0.5) { if (f.ground) { f.ground = false; f.vy = 3; say(w, 'flap', f.x, f.y, f.z, f.id); } f.vy += (want - f.vy) * (1 - Math.exp(-5 * STEP)) + 6 * STEP * (l > 0.2 || i.jump || i.crouch ? 1 : 0.86); if (f.y > footing(f.x, f.z) + 26) f.vy = Math.min(f.vy, 0); if (!f.ground && (w.tick + f.id * 7) % 26 === 0) say(w, 'flap', f.x, f.y, f.z, f.id); } }
  else if ((pressed & JUMP || (i.jump && seam)) && f.ground && able_ && f.dash <= 0) { f.vy = info.jump; f.ground = false; f.air = 0; say(w, 'jump', f.x, f.y, f.z, f.id); }
  if (!f.ground && i.jump && f.perks.includes('jump') && f.air > 0.18 && f.energy > 2) { f.vy = Math.min(7, f.vy + 36 * STEP); f.energy -= ENERGY.jet * STEP; }

  // ---- Leaps, dashes and charges
  if (f.dash > 0) {
    f.dash -= STEP; if (f.role === 'stalker') { f.vx = f.dx * DASH.speed; f.vz = f.dz * DASH.speed; if (f.dash <= 0) { f.vx *= 0.4; f.vz *= 0.4; } }
    else if (f.role === 'skitter') { if (pounce(w, f, LEAP.dmg, 'leap')) { f.dash = 0; f.vx *= 0.3; f.vz *= 0.3; f.wait = Math.min(f.wait, 0.1); } else if (f.ground && f.dash < LEAP.secs - 0.12) f.dash = 0; }
    else if (f.role === 'brute') {
      if (!i.alt || f.energy <= 1 || !able_) f.dash = 0; else { f.dash = Math.max(f.dash, 0.1); f.energy -= CHARGE.energy * STEP; const k = 1 - Math.exp(-3.2 * STEP); f.vx += (Math.sin(f.yaw) * CHARGE.speed - f.vx) * k; f.vz += (Math.cos(f.yaw) * CHARGE.speed - f.vz) * k; if (f.bit > 0.35 && Math.hypot(f.vx, f.vz) > 6) { const hx = Math.sin(f.yaw), hz = Math.cos(f.yaw); for (const v of w.fighters) if (v.team !== f.team && alive(v) && Math.hypot(v.x - f.x - hx, v.z - f.z - hz) < 1.6 && Math.abs(v.y - f.y) < 2) { f.bit = 0; say(w, 'chomp', v.x, v.y + 1, v.z, f.id, 0, 'gore'); wound(w, v, CHARGE.dmg, f, 'charge'); v.vx += hx * 9; v.vz += hz * 9; v.vy = 5; v.ground = false; } for (const s of w.built) if (s.team !== f.team && Math.hypot(s.x - f.x, s.z - f.z) < infoOf(s).r + 1.7 && facing(f, s.x, s.z, 0.9)) { f.bit = 0; f.dash = 0; f.energy = Math.max(0, f.energy - 20); f.vx *= -0.3; f.vz *= -0.3; say(w, 'chomp', f.x + hx, f.y + 1.2, f.z + hz, f.id, 1, 'gore'); wreck(w, s, CHARGE.wreck, f); break; } } }
    }
  } else if (able_ && seam) {
    if (f.role === 'skitter' && pressed & ALT && f.energy >= LEAP.energy && f.wait <= 0.2) { const c = Math.cos(f.pitch), q = LEAP.speed; f.energy -= LEAP.energy; f.vx = Math.sin(f.yaw) * c * q; f.vz = Math.cos(f.yaw) * c * q; f.vy = Math.max(1.5, Math.sin(f.pitch) * q + LEAP.lift); f.ground = false; f.dash = LEAP.secs; f.wait = Math.max(f.wait, 0.15); say(w, 'leap', f.x, f.y, f.z, f.id, 1); }
    if (f.role === 'stalker' && pressed & RUN && f.energy >= DASH.energy) { const d = l > 0.2 ? Math.hypot(mx, mz) : 0; f.dx = d ? mx / d : Math.sin(f.yaw); f.dz = d ? mz / d : Math.cos(f.yaw); f.energy -= DASH.energy; f.dash = DASH.secs; f.vy = f.ground ? 0 : Math.max(0, f.vy); say(w, 'leap', f.x, f.y, f.z, f.id, 2); }
    if (f.role === 'brute' && i.alt && f.energy > 25 && f.ground && pressed & ALT) { f.dash = CHARGE.secs; say(w, 'leap', f.x, f.y, f.z, f.id, 3); }
  }

  frame.r = info.r; frame.tall = info.tall * (f.crouch ? 0.72 : 1); frame.climb = info.climb && able_ ? info.climb : undefined; frame.fly = info.fly; const air = !f.ground, { landed, wall } = drift(f, frame, lumps, l > 0.2 ? [mx, mz] : [0, 0]);
  f.wall = !!info.climb && !!wall && !f.ground && f.vy > 0; if (info.climb && i.crouch && !f.ground && wallNear(f)) { f.vy = 0; f.vx = f.vz = 0; f.wall = true; }
  f.air = f.ground ? 0 : f.air + STEP; if (landed > 5 && !info.fly) { say(w, 'land', f.x, f.y, f.z, f.id, Math.min(6, landed / 3)); if (landed > 15 && !seam) wound(w, f, (landed - 15) * 11, null, 'fall'); } else if (air && f.ground && landed > 1) say(w, 'land', f.x, f.y, f.z, f.id, 0); if (f.dead) return;
  f.speed = Math.hypot(f.x - f.px, f.z - f.pz) / STEP; const was = f.gone; f.gone += f.speed * STEP; const pace = seam ? 1.5 : 1.7; if ((f.ground || f.wall) && Math.floor(was / pace) !== Math.floor(f.gone / pace)) say(w, 'step', f.x, f.y, f.z, f.id, f.speed);

  // ---- What it costs, and getting it back
  if (seam) { if (!f.guard && f.dash <= 0) f.energy = Math.min(100, f.energy + ENERGY.rest * (on ? ENERGY.grown : 1) * STEP); const rate = (f.hurt > 4 ? HEAL.self : 0) + (on ? HEAL.grown * (side.tech.includes('mend') ? 2 : 1) * (f.hurt > 2 ? 1 : 0.35) : 0); if (f.hp < info.hp) f.hp = Math.min(info.hp, f.hp + info.hp * rate * STEP); } else if (!runs && !(i.jump && !f.ground)) f.energy = Math.min(100, f.energy + ENERGY.breath * STEP);
  if (!seam && w.tick % 30 === f.id % 30 && store(w, f)) for (let q = 0; q < kit.length; q++) { const t = ARMS[kit[q]]; if (t.how === 'throw' && t.spare === 0) { if (f.mag[q] < t.mag && w.tick % 180 === f.id % 30) f.mag[q]++; } else f.spare[q] = Math.min(t.spare, f.spare[q] + Math.ceil(t.spare / 8)); }

  // ---- Hands
  if (i.pick >= 0 && i.pick < kit.length && i.pick !== f.arm && f.swap <= 0.1) { f.arm = i.pick; f.reload = 0; f.swap = 0.42; f.bloom = 0; say(w, 'switch', f.x, f.y, f.z, f.id); }
  f.working = false; if (!able_) { f.reload = 0; return; }
  if (i.use) { f.useT += STEP; if (use(w, f, !!(pressed & USE))) return; } else f.useT = 0;
  if (f.reload > 0) { f.reload -= STEP; if (f.reload <= 0) { f.reload = 0; const need = a.mag - f.mag[f.arm], got = Math.min(need, f.spare[f.arm]); f.mag[f.arm] += got; f.spare[f.arm] -= got; say(w, 'ready', f.x, f.y, f.z, f.id, 0, arm); } }
  if (!seam && pressed & MEL && f.melee <= 0) { f.melee = MELEE.wait; f.struck = 0; f.reload = 0; f.wait = Math.max(f.wait, 0.4); say(w, 'swing', f.x, f.y + 1.2, f.z, f.id, 0, 'melee'); } if (!seam && f.struck >= 0.1 && f.struck - STEP < 0.1) bite(w, f, MELEE.dmg, MELEE.reach, 0.8, 0.6, 1, 'melee');
  if (f.swap > 0 || f.struck < 0.35) return;
  if (!seam && a.mag > 0 && a.reload > 0 && f.reload <= 0 && a.how !== 'throw' || arm === 'launcher') if (i.reload && f.reload <= 0 && f.mag[f.arm] < a.mag && f.spare[f.arm] > 0) { f.reload = a.reload; say(w, 'reload', f.x, f.y, f.z, f.id, 0, arm); }
  if (f.reload > 0 && !(arm === 'shotgun' && pressed & FIRE && f.mag[f.arm] > 0)) return; if (f.reload > 0) f.reload = 0;
  if (seam && i.alt) {
    if (f.role === 'mason' && f.energy > 1) { f.working = true; f.energy = Math.max(0, f.energy - 9 * STEP); mist(w, f); return; }
    if (f.role === 'kite' && pressed & ALT && f.energy >= SPORES.energy && f.wait <= 0) { f.energy -= SPORES.energy; f.wait = 0.6; f.fired = 0; lob(w, f, 'spore', 17, 0.05); return; }
  }
  if (!i.fire || f.wait > 0 || f.guard) return; if (!a.auto && a.how !== 'bite' && a.how !== 'tool' && !(pressed & FIRE)) return;
  if (a.energy !== undefined) { if (f.energy < a.energy) return; f.energy -= a.energy; }
  if (a.how === 'bite') { f.wait = a.rate; f.bit = 0; f.fired = 0; say(w, 'swing', f.x, f.y + eyeOf(f), f.z, f.id, 1, arm); bite(w, f, a.dmg, a.reach!, a.wide!, a.wreck, arm === 'bite' ? 1 : arm === 'blades' ? 2 : 4, arm); return; }
  if (a.how === 'tool') { f.wait = 0; f.working = true; if (arm === 'welder') { if (!labour(w, f, BUILD.engineer, a.reach!) && w.tick % 9 === f.id % 9) { say(w, 'work', f.x + Math.sin(f.yaw) * 1.1, f.y + eyeOf(f) - 0.2 + Math.sin(f.pitch), f.z + Math.cos(f.yaw) * 1.1, f.id, 0); bite(w, f, a.dmg, a.reach! - 0.9, 0.5, 0.6, 1, 'welder'); } } else bag(w, f, a.reach!, a.wide!); return; }
  if (a.mag > 0 && f.mag[f.arm] <= 0) { if (pressed & FIRE) say(w, 'empty', f.x, f.y, f.z, f.id); if (a.how !== 'throw' || arm === 'launcher') { if (f.spare[f.arm] > 0) { f.reload = a.reload; say(w, 'reload', f.x, f.y, f.z, f.id, 0, arm); } } return; }
  if (a.mag > 0) f.mag[f.arm]--; f.wait = a.rate; f.fired = 0; f.kick = Math.min(0.2, f.kick + a.kick);
  if (a.how === 'throw') { lob(w, f, arm === 'launcher' ? 'shell' : (arm as 'grenade'), a.speed!, arm === 'launcher' ? 0.03 : arm === 'spit' ? 0.04 : 0.16); if (arm !== 'launcher' && arm !== 'spit' && f.mag[f.arm] <= 0 && f.bot) f.arm = 0; return; }
  shoot(w, f, arm, (f.aim ? a.aim : a.hip * (f.crouch ? 0.7 : 1)) + f.bloom + Math.min(1, f.speed / 7) * a.hip * (f.aim ? 0.15 : 0.5) + (f.ground || info.fly ? 0 : a.hip)); f.bloom = Math.min(f.role === 'gunner' && f.aim ? 0.006 : 0.05, f.bloom + a.bloom * (f.aim ? 0.6 : 1));
}
const NOLUMPS: Lump[] = [];
const wallNear = (f: Fighter) => near(f.x, f.z).b.some((b) => b.hi > f.y + 0.4 && b.lo < f.y + 0.6 && Math.hypot(f.x - clamp(f.x, b.x0, b.x1), f.z - clamp(f.z, b.z0, b.z1)) < 0.62);

/** The one button that does whatever is sensible. Returns whether it kept the hands busy. */
function use(w: World, f: Fighter, first: boolean): boolean {
  if (f.role === 'medic') { const v = patient(w, f); if (v) { f.working = true; if (w.tick % 14 === 0) say(w, 'heal', v.x, v.y, v.z, f.id, 0); if (f.useT >= HEAL.revive) { f.useT = 0; const role = v.role; outfit(v, role); v.hp *= 0.5; v.dead = false; v.t = 0; v.hurt = 9; v.vx = v.vz = v.vy = 0; v.ready = false; v.seen = [-99, -99]; pay(f, 4); say(w, 'revive', v.x, v.y, v.z, f.id, 0, v.name); } return true; } }
  if (f.team === 0 || f.role === 'mason') if (labour(w, f, f.role === 'engineer' ? BUILD.engineer : f.role === 'mason' ? BUILD.mason : BUILD.soldier, 2.3)) { f.working = true; return true; }
  if (first && !f.bot && chair(w, f)) { sit(w, f); return true; }
  const h = f.team === 1 ? hole(w, f) : null; if (h && f.useT > 0.8 && h.busy <= 0) { const all = w.built.filter((s) => s.team === 1 && s.kind === 'forward' && s.done >= 1), to = all[(all.indexOf(h) + 1) % all.length]; if (to !== h) { say(w, 'burrow', f.x, f.y, f.z, f.id); f.x = f.px = to.x; f.y = f.py = to.y + 0.1; f.z = f.pz = to.z; f.vx = f.vz = 0; f.ground = true; f.useT = 0; h.busy = to.busy = 1; say(w, 'burrow', f.x, f.y, f.z, f.id); return true; } }
  return false;
}
/** Take the chair, or give it back. */
export function sit(w: World, f: Fighter): boolean { const s = w.sides[f.team], was = w.fighters.find((q) => q.id === s.boss); if (was && was !== f && was.seat) return false; s.boss = f.id; f.seat = true; f.vx = f.vz = f.vy = 0; f.speed = 0; return true; }
export function stand(w: World, f: Fighter) { if (w.sides[f.team].boss === f.id) w.sides[f.team].boss = 0; f.seat = false; f.was = 63; }

/** The medic's bag: whoever is in front, or yourself if nobody is. */
function bag(w: World, f: Fighter, reach: number, wide: number) {
  let v: Fighter = f, far = reach; for (const q of w.fighters) if (q !== f && q.team === f.team && alive(q) && q.hp < ROLES[q.role].hp) { const d = Math.hypot(q.x - f.x, q.z - f.z); if (d < far && facing(f, q.x, q.z, wide)) { far = d; v = q; } }
  const most = ROLES[v.role].hp; if (v.hp >= most) return; const n = HEAL.bag * (v === f ? 0.4 : 1) * STEP; v.hp = Math.min(most, v.hp + n); if (v !== f) pay(f, n * 0.02); if (w.tick % 14 === 0) say(w, 'heal', v.x, v.y, v.z, f.id, 0);
}
/** A mason's breath closes wounds and hurries things along. */
function mist(w: World, f: Fighter) {
  labour(w, f, BUILD.mason, 3); for (const q of w.fighters) if (q !== f && q.team === 1 && alive(q) && q.hp < ROLES[q.role].hp && Math.hypot(q.x - f.x, q.z - f.z) < 5 && facing(f, q.x, q.z, 0.9)) { const n = (HEAL.mist + ROLES[q.role].hp * 0.03) * STEP; q.hp = Math.min(ROLES[q.role].hp, q.hp + n); pay(f, n * 0.02); if (w.tick % 14 === 0) say(w, 'heal', q.x, q.y, q.z, f.id, 1); } if (w.tick % 10 === 0) say(w, 'work', f.x + Math.sin(f.yaw) * 1.3, f.y + 0.5, f.z + Math.cos(f.yaw) * 1.3, f.id, 1);
}
