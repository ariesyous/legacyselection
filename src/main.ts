import './ui/style.css';
import { Audio } from './audio/audio';
import { Hands } from './input/input';
import { cover } from './render/cover';
import type { Cam } from './render/looks/cam';
import { Eyes } from './render/looks/eyes';
import { lightAt } from './render/light';
import { View } from './render/view';
import { stand } from './sim/act';
import { footing, HALF, PLACES } from './sim/map';
import { ARMS, kitOf } from './sim/tuning';
import { warm } from './sim/paths';
import { step } from './sim/step';
import { type Fighter, type Input, REST, STEP, type Team, type World } from './sim/types';
import { newStructure, newWorld } from './sim/world';
import { Chart } from './ui/chart';
import { Table } from './ui/command';
import { Deploy } from './ui/deploy';
import { el } from './ui/dom';
import { Hud } from './ui/hud';
import { Menus } from './ui/menus';
import { settings } from './ui/settings';
import { Tips } from './ui/tips';

function start() {
  const canvas = document.getElementById('game') as HTMLCanvasElement, ui = document.getElementById('ui')!, view = new View(canvas), hands = new Hands(canvas), eyes = new Eyes(), audio = new Audio(), hud = new Hud(ui), tick = (n: 'ok' | 'no' | 'move' | 'order') => audio.ui(n), tips = new Tips();
  const table = new Table(ui, canvas, hands, () => { const f = me(); if (f?.seat) stand(world, f); }, (s, b) => hud.say(s, b), tick), deploy = new Deploy(ui, () => { deploy.hide(); hands.take(); }, (s, b) => hud.say(s, b), tick);
  const menus = new Menus(ui, hands, { play, resume, quit, changed, tick }), big = el('div', '', ui); big.id = 'chart'; big.hidden = true; const sheet = el('canvas', '', big), chart = new Chart(sheet, 600);
  let world: World, state: 'title' | 'play' | 'rest' | 'over' = 'title', side: Team = 0, time = 0, owed = 0, last = performance.now(), painted = 0, tour = 0, seated = false, cam: Cam, wasDead = true, ended = 0, scored = 0, warmed = 1;
  const me = (): Fighter | null => world.fighters.find((f) => f.id === world.you) ?? null;
  function changed() { view.settings.size = settings.size; view.settings.palette = settings.palette; eyes.wide = settings.fov; eyes.bob = settings.bob; audio.set(settings.volume, settings.music); }
  /** The title plays a match behind itself, already some way in. */
  function title() { state = 'title'; world = newWorld({ seed: 7, size: 10, level: 'normal', team: -1 }); world.sky.hour = 17.35; menus.show('title'); table.hide(); deploy.hide(); hud.clear(); hands.release(); }
  function play(t: Team) { side = t; table.hide(); document.documentElement.style.setProperty('--c', t ? '#b678ff' : '#f2a93b'); world = newWorld({ seed: settings.seed || (Math.random() * 1e9) | 0, size: settings.bodies, level: settings.level, team: t }); state = 'play'; menus.show(''); hud.clear(); tips.begin(t); seated = false; wasDead = true; ended = 0; owed = 0; view.bodies.picked = new Set(); view.works.rings = []; view.works.ghost = null; const f = me()!; hands.clear(); hands.yaw = f.yaw; hands.pitch = 0; painted = 0; deploy.show(world, f); }
  function resume() { state = 'play'; menus.show(''); if (!deploy.open) hands.take(); }
  function rest() { if (state !== 'play') return; state = 'rest'; hands.release(); hands.clear(); big.hidden = true; menus.show('rest'); }
  function quit() { title(); }

  hands.onLost = () => { if (state === 'play' && !deploy.open && !seated && big.hidden) rest(); };
  hands.onMenu = (m) => { if (menus.page) menus.move(m, menus.root); else if (deploy.open) { if (m === 'back') deploy.hide(); else menus.move(m, deploy.root); } };
  hands.onKey = (code) => {
    if (code === 'Escape') { if (menus.page === 'settings' || menus.page === 'help') menus.move('back', menus.root); else if (state === 'rest') resume(); else if (!big.hidden) big.hidden = true; else if (deploy.open && (me()?.ready || !me()?.dead)) { deploy.hide(); hands.take(); } else if (seated && table.drop()) { /* put down what was in hand */ } else rest(); return; }
    if (state !== 'play') return; const f = me()!; if (deploy.open) { if (code === 'KeyB' && (f.ready || !f.dead)) { deploy.hide(); hands.take(); } else deploy.key(code); return; }
    if (code === 'KeyM') { big.hidden = !big.hidden; return; } if (seated) { if (code === 'KeyE') stand(world, f); else table.key(code); return; } if (code === 'KeyB') { deploy.show(world, f); hands.release(); }
  };
  function hear(w: World) {
    const f = me(), eye: [number, number, number] = cam ? [cam.x, cam.y, cam.z] : [0, 0, 0]; for (const e of w.events) {
      view.happen(e, w, state === 'title' ? 0 : w.you); audio.hear(e, w); if (state !== 'title') hud.hear(e, w, f, side); if (!cam || seated) continue; const d = Math.hypot(e.x - eye[0], e.z - eye[2]);
      if (e.kind === 'boom' && d < 26 && e.s !== 'spit' && e.s !== 'spore') eyes.shake(0.75 * (1 - d / 26) * e.n); if (e.kind === 'razed' && d < 30) eyes.shake(0.6 * (1 - d / 30)); if (e.kind === 'step' && d < 13 && e.who !== w.you && w.fighters.find((q) => q.id === e.who)?.role === 'brute') eyes.shake(0.22 * (1 - d / 13)); if (f && e.who === f.id && e.kind === 'land') eyes.land(e.n); if (f && e.who === f.id && e.kind === 'shot') { const a = ARMS[e.s as 'carbine']; if (a) hands.pitch = Math.min(1.5, hands.pitch + a.kick * (f.role === 'gunner' && f.aim ? 0.02 : 0.16)); } if (f && e.kind === 'burrow' && e.who === f.id) eyes.shake(0.4);
    }
  }
  function frame(dt: number) {
    hands.poll(dt); const f = state === 'title' ? null : me(); if (f && f.seat !== seated && state === 'play') { seated = f.seat; if (seated) { table.show(world, f); hands.release(); big.hidden = true; } else { table.hide(); view.bodies.picked = new Set(); view.works.rings = []; view.works.ghost = null; hands.yaw = f.yaw; hands.take(); } }
    hands.mode = state !== 'play' || deploy.open ? 'menu' : seated ? 'above' : 'ground'; const rate = state === 'rest' ? 0 : seated && table.held ? settings.slow : 1; owed = Math.min(owed + dt * rate, 0.1); if (f) hands.steady = f.aim ? 1 / ARMS[kitOf(f)[f.arm]].zoom : 1; time += dt;
    while (owed >= STEP) { owed -= STEP; const i: Input | null = !f ? null : hands.mode === 'ground' ? hands.frame(f.arm, kitOf(f).length) : { ...REST, yaw: hands.yaw, pitch: hands.pitch }; step(world, i); hands.taken(); hear(world); }
    const k = owed / STEP, night = lightAt(world.sky).night;
    if (f && state !== 'title') { if (wasDead && !f.dead) { hands.yaw = f.yaw; hands.pitch = 0; hud.useKey = hands.pad ? 'X' : 'E'; if (deploy.open) { deploy.hide(); hands.take(); } } wasDead = f.dead; if (state === 'play' && deploy.open) deploy.frame(world, f); hud.useKey = hands.pad ? 'X' : 'E'; }
    if ((state === 'title' || deploy.open) && (warmed -= dt) <= 0) { warmed = 0.25; warm(); }
    if (!f) { // A slow walk round the valley, one place at a time.
      tour += dt; const p = PLACES[[4, 7, 6, 2, 8, 10][Math.floor(tour / 14) % 6]], a = tour * 0.045 + p.x, r = 26, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; cam = { x, y: Math.max(footing(x, z), p.y) + 7.5, z, yaw: a + Math.PI - 0.42, pitch: -0.16, roll: 0, fov: 0.95, above: false, who: 0, hands: false, jumped: Math.floor(tour / 14) !== Math.floor((tour - dt) / 14) }; view.bodies.hold = null;
    } else if (seated) { table.frame(world, view, dt); cam = table.above.cam(dt, side, f.id); view.bodies.hold = null; }
    else { cam = eyes.update(world, f, k, dt, time, hands.yaw, hands.pitch, hands.swing, night); view.bodies.hold = eyes.hold; }
    if ((painted -= dt) <= 0) { painted = 0.12; cover(world, seated ? side : null, view.growth, 0.12); view.painted(); }
    view.render(world, k, time, dt, cam, dt * rate); hud.frame(world, f, view.shot, k, dt, cam.yaw, side, seated ? table.picked : null, !f || state === 'over'); audio.around(world, { x: cam.above ? table.above.x : cam.x, y: cam.y * (cam.above ? 0.4 : 1), z: cam.above ? table.above.z : cam.z, yaw: cam.yaw, me: world.you, team: state === 'title' ? -1 : side, above: cam.above }, dt, f, state === 'title');
    if (!big.hidden && f) { chart.resize(Math.min(innerHeight * 0.88, innerWidth * 0.9, 900)); chart.draw(world, { x: 0, z: 0, across: HALF * 2, side, me: f, yaw: cam.yaw, words: true }); } const tab = state === 'play' && hands.held('Tab') && !seated; if (tab && (scored -= dt) <= 0) { scored = 0.4; menus.scores(world); } else if (!tab) { scored = 0; menus.scores(null); }
    if (f && state === 'play') { hud.tip(hands.mode === 'ground' && !f.dead && !hands.locked && !hands.refused && !hands.pad ? 'Click to look around' : settings.tips && !deploy.open ? tips.now(world, f, dt, seated) : ''); if (world.over) { if (!ended) hud.shout(world.over.team === side ? 'We have won' : 'We have lost', world.over.team !== side); ended += dt; if (ended > 5) { state = 'over'; hands.release(); table.hide(); deploy.hide(); big.hidden = true; if (f.seat) stand(world, f); seated = false; menus.end(world, side); } } }
    if (state === 'title' && world.over && world.over.t > 6) title();
  }
  changed(); title();
  /** For looking at one moment closely from a console or a test: hold the loop and call `frame` by hand. */
  const lab = { get world() { return world; }, get cam() { return cam; }, get state() { return state; }, view, hands, eyes, table, deploy, menus, hud, audio, settings, play, step, frame, footing, structure: newStructure, cover: () => { cover(world, null, view.growth, 9); view.painted(); }, held: false }; Object.assign(window, { ls: lab });
  view.engine.runRenderLoop(() => { const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; if (!lab.held) frame(dt); });
}
try { start(); } catch (e) { console.error(e); const s = el('p', '', document.body, 'This needs WebGL 2, which this browser has turned off or does not have. Try a recent Chrome, Edge, Firefox or Safari.'); s.id = 'sorry'; }
