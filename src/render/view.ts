import '@babylonjs/core/Engines/Extensions/engine.multiRender';
import '@babylonjs/core/Engines/Extensions/engine.renderTarget';
import '@babylonjs/core/Engines/Extensions/engine.rawTexture';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Engine } from '@babylonjs/core/Engines/engine';
import type { Effect } from '@babylonjs/core/Materials/effect';
import { EffectRenderer, EffectWrapper } from '@babylonjs/core/Materials/effectRenderer';
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { MultiRenderTarget } from '@babylonjs/core/Materials/Textures/multiRenderTarget';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { nearestPlace, PLACES, PROPS } from '../sim/map';
import { clamp, type Ev, type World } from '../sim/types';
import { Bodies } from './bodies';
import { gather, Grass, makeForest, PLATE, type Stand } from './forest';
import { Geo, type Mark } from './geo';
import { makeLand, makeSplat, makeWater, SPAN, type Tile } from './land';
import { FLAMES, type Light, lightAt } from './light';
import type { Cam } from './looks/cam';
import { feed, material, type Value, wire } from './materials';
import { raiseAll } from './models/buildings';
import { prop } from './models/props';
import { paletteTable } from './palette';
import { makePuffs } from './puffs';
import { BLUR, BRIGHT, COMPOSE, GRADE, LAMPS, PRESENT } from './shaders';
import { Shot } from './shot';
import { Sparks } from './sparks';
import { makeTextures } from './textures';
import { Works } from './works';

const HALF = Constants.TEXTURETYPE_HALF_FLOAT, BYTE = Constants.TEXTURETYPE_UNSIGNED_BYTE, HARD = Constants.TEXTURE_NEAREST_SAMPLINGMODE, SOFT = Constants.TEXTURE_BILINEAR_SAMPLINGMODE;
/** Squares across the little picture of who has grown and who has seen what. */
export const MAPPED = 160;
/** Real trees stand this close, and photographs of them further off. */
const WOOD = 58, PLATE_TILT = 0.12;
const FINISH = { palette: 0.85, dither: 0.045, edges: 0.5, bloom: 0.62, shafts: 0.4, vignette: 0.3 };

/** One whole-picture step. */
class Pass {
  private wrap: EffectWrapper; private bind: (e: Effect) => void = () => {};
  constructor(engine: Engine, name: string, fragment: string, uniforms: string[], samplers: string[]) {
    this.wrap = new EffectWrapper({ engine, name, fragmentShader: fragment, uniformNames: ['res', 'anchor', ...uniforms], samplerNames: samplers });
    this.wrap.onApplyObservable.add(() => this.bind(this.wrap.effect));
  }
  run(r: EffectRenderer, to: RenderTargetTexture | null, size: [number, number], textures: Record<string, BaseTexture>, values: Record<string, Value>) {
    this.bind = (e) => {
      e.setFloat2('res', size[0], size[1]); e.setFloat2('anchor', 0, 0);
      for (const k in textures) e.setTexture(k, textures[k]);
      for (const k in values) { const v = values[k]; if (typeof v === 'number') e.setFloat(k, v); else if ('m' in v) e.setMatrix(k, v); else if (v.length === 2) e.setFloat2(k, v[0], v[1]); else if (v.length === 3) e.setFloat3(k, v[0], v[1], v[2]); else e.setFloat4(k, v[0], v[1], v[2], v[3]); }
    };
    if (this.wrap.effect.isReady()) r.render(this.wrap, to);
  }
}

export interface Settings { /** Screen pixels to one of ours, or 0 to choose by screen size. */ size: number; /** 0 to 1. */ palette: number }

export class View {
  readonly engine: Engine; readonly shot = new Shot(); private sun = new Shot(); settings: Settings = { size: 0, palette: 1 };
  readonly bodies: Bodies; readonly works: Works; readonly sparks: Sparks; private forest: Stand[]; private everything: ShaderMaterial[] = []; private scene: Scene;
  private shade: RenderTargetTexture; private plates: MultiRenderTarget; private main: MultiRenderTarget | null = null; private lit!: RenderTargetTexture; private done!: RenderTargetTexture; private glow: RenderTargetTexture[] = [];
  private draw: EffectRenderer; private passes: Record<'compose' | 'bright' | 'blur' | 'grade' | 'present', Pass>; private table: RawTexture;
  private flames: (Mark & { at: number })[] = []; private dome: Mesh; private water: Mesh; private puffs: Mesh; private land: Tile[]; private walls: Tile[]; private roofs: Tile[]; private grass: Grass; private last = [1e9, 0];
  /** How far the Seam has grown, and what your side can see, for the shaders. */ readonly growth = new Uint8Array(MAPPED * MAPPED * 4); private grown: RawTexture;
  private w = 0; private h = 0; private scale = 1; private made = '';
  get picture() { return { w: this.w - 2, h: this.h - 2, scale: this.scale }; }

  constructor(readonly canvas: HTMLCanvasElement) {
    const e = (this.engine = new Engine(canvas, false, { preserveDrawingBuffer: true, stencil: false, powerPreference: 'high-performance', adaptToDeviceRatio: true }, true));
    const s = (this.scene = new Scene(e)); s.autoClear = true; s.clearColor = new Color4(0, 0, 0, 1); s.skipPointerMovePicking = true; s.skipFrustumClipping = true;
    // Babylon would otherwise listen for the mouse as well, and swallow every press before the game hears of it.
    s.detachControl();
    // Babylon wants a camera. Ours are worked out by hand, so this one sees nothing.
    const cam = new FreeCamera('none', new Vector3(0, 0, -1), s); cam.inputs.clear(); cam.layerMask = 0;
    const eye = new FreeCamera('all', new Vector3(0, 0, -1), s); eye.inputs.clear(); eye.layerMask = 0xffffffff; s.activeCamera = cam;

    const tiles = makeTextures(s), mat = (name: string, shader = name, two = false) => { const m = material(s, name, shader, two); this.everything.push(m); return m; };
    const solid = mat('solid'), built = mat('built', 'solid'), leafy = mat('leafy', 'solid', true), figure = mat('figure'), hand = mat('hand'), land = mat('land'), creek = mat('creek', 'creek', true), sky = mat('sky', 'sky', true), puff = mat('puff', 'puff', true), shade = mat('shade', 'shade', true), figshade = mat('figshade', 'figshade', true);

    // The valley. Each place is a mesh of its own, so that it costs nothing while it is behind you.
    const { walls, roofs } = raiseAll(() => new Geo()); for (const p of PROPS) prop(walls[nearestPlace(p.x, p.z)], p);
    const tile = (g: Geo, name: string): Tile => { const m = g.build(name, s), p = m.getVerticesData('position') ?? [0, 0, 0]; m.material = solid; let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < p.length; i += 3) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); c = Math.min(c, p[i + 2]); d = Math.max(d, p[i + 2]); } return { mesh: m, x: (a + b) / 2, z: (c + d) / 2, r: Math.hypot(b - a, d - c) / 2 }; };
    const marks = [...walls, ...roofs].flatMap((g) => g.marks); this.flames = marks.filter((m) => m.kind === 'lamp').map((m) => ({ ...m, at: PLACES.findIndex((p) => Math.hypot(p.x - m.x, p.z - m.z) < p.edge) }));
    this.walls = walls.filter((g) => !g.empty).map((g, i) => tile(g, 'walls' + i)); this.roofs = roofs.filter((g) => !g.empty).map((g, i) => tile(g, 'roofs' + i));
    this.land = makeLand(s); this.water = makeWater(s); this.grass = new Grass(s); for (const t of this.land) t.mesh.material = land; this.water.material = creek; this.grass.mesh.material = leafy;
    this.forest = makeForest(s); this.bodies = new Bodies(s, figure, hand); this.works = new Works(s, built); feed([solid, leafy], { clean: 0 }); feed([built], { clean: 1 });
    const dome = new Geo().ball(0, 0, 0, 1, 1, 1, { c: 0xffffff }, { n: 12 }).build('dome', s); dome.material = sky; sky.disableDepthWrite = true; this.dome = dome;
    this.puffs = makePuffs(s, marks); this.puffs.material = puff; this.sparks = new Sparks(s); this.sparks.mesh.material = mat('spark', 'spark', true);

    const multi = (name: string, w: number, h: number, type: number, clear: () => void) => { const m = new MultiRenderTarget(name, { width: w, height: h }, 2, s, { types: [type, type], samplingModes: [HARD, HARD], generateDepthBuffer: true, generateMipMaps: false, doNotChangeAspectRatio: true }); m.onClearObservable.add(clear); m.activeCamera = eye; return m; };
    // Trees have their picture taken once.
    this.plates = multi('plates', PLATE.w, PLATE.h, BYTE, () => e.clear(new Color4(0, 0, 0, 0), true, true)); const sheet: [number, number, number, number] = [PLATE.w, PLATE.h, 0, PLATE.per];
    this.takePlates(this.forest.map((f, i) => {
      f.solid.material = leafy; const flat = mat('stand' + i, 'standee', true), plate = mat('plate' + i, 'plate', true);
      for (const m of [flat, plate]) feed([m], { sheet, cell: f.cell, tilt: PLATE_TILT }); wire([flat], { look: this.plates.textures[0], shape: this.plates.textures[1] }); f.flat.material = flat; return plate;
    }));

    this.shade = new RenderTargetTexture('shade', 2048, s, { type: BYTE, samplingMode: HARD, generateDepthBuffer: true, generateMipMaps: false }); this.shade.activeCamera = eye; this.shade.onClearObservable.add(() => e.clear(new Color4(1, 1, 1, 1), true, true));
    this.shade.setMaterialForRendering([...this.walls, ...this.roofs].map((t) => t.mesh).concat(this.forest.map((f) => f.solid), this.works.meshes), shade); this.shade.setMaterialForRendering(this.bodies.meshes, figshade);
    this.grown = RawTexture.CreateRGBATexture(this.growth, MAPPED, MAPPED, s, false, false, SOFT); this.grown.wrapU = this.grown.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE;
    wire(this.everything, { tiles, splat: makeSplat(s), sunMap: this.shade, bones: this.bodies.bones, growth: this.grown });
    feed(this.everything, { span: WOOD }); feed([land], { span: SPAN });
    this.draw = new EffectRenderer(e); this.table = paletteTable(s);
    this.passes = {
      compose: new Pass(e, 'compose', COMPOSE, ['sunVP', 'eye', 'right', 'up', 'fwd', 'half_', 'persp', 'fogCol', 'topCol', 'sunCol', 'sunDir', 'edges', 'shafts', 'time', 'veil'], ['pic', 'geo', 'sunMap', 'growth']),
      bright: new Pass(e, 'bright', BRIGHT, [], ['pic']), blur: new Pass(e, 'blur', BLUR, ['way'], ['pic']),
      grade: new Pass(e, 'grade', GRADE, ['bloom', 'palette', 'dither', 'rain', 'time', 'scroll', 'fogCol', 'lift', 'expose'], ['pic', 'glow', 'table']),
      present: new Pass(e, 'present', PRESENT, ['screen', 'zoom', 'nudge', 'margin', 'blurry', 'focal', 'vignette'], ['pic', 'geo', 'soft']),
    };
    window.addEventListener('resize', () => e.resize());
  }

  private takePlates(mats: ShaderMaterial[]) {
    // Each tree is drawn once, without its copies, by lending the camera a second mesh that shares its shape.
    const shots = this.forest.map((f, i) => { const m = f.solid.clone('plate' + i)!; m.makeGeometryUnique(); m.thinInstanceCount = 0; m.material = mats[i]; m.alwaysSelectAsActiveMesh = true; return m; });
    this.plates.renderList = shots; this.plates.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    this.plates.onAfterRenderObservable.addOnce(() => setTimeout(() => shots.forEach((m) => m.dispose()), 0));
  }

  /** Make the small pictures again whenever the window or the pixel size changes. */
  private fit() {
    const e = this.engine, W = e.getRenderWidth(true), H = e.getRenderHeight(true), scale = this.settings.size || Math.max(1, Math.round(Math.sqrt(W * H) / 520)), w = Math.ceil(W / scale) + 2, h = Math.ceil(H / scale) + 2, key = `${w}x${h}`;
    this.scale = scale; this.w = w; this.h = h; if (key === this.made) return; this.made = key;
    const s = this.scene; this.main?.dispose(); for (const t of [this.lit, this.done, ...this.glow]) t?.dispose();
    const m = (this.main = new MultiRenderTarget('main', { width: w, height: h }, 2, s, { types: [HALF, HALF], samplingModes: [HARD, HARD], generateDepthBuffer: true, generateMipMaps: false, doNotChangeAspectRatio: true }));
    m.activeCamera = this.shade.activeCamera; m.onClearObservable.add(() => e.clear(new Color4(0, 0, 0, 0), true, true));
    const t = (n: string, k: number, type: number, sampling: number) => { const q = new RenderTargetTexture(n, { width: Math.max(1, Math.ceil(w / k)), height: Math.max(1, Math.ceil(h / k)) }, s, { type, samplingMode: sampling, generateDepthBuffer: false, generateMipMaps: false }); q.wrapU = q.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE; return q; };
    this.lit = t('lit', 1, HALF, HARD); this.done = t('done', 1, BYTE, HARD); this.glow = [t('glow0', 4, HALF, SOFT), t('glow1', 4, HALF, SOFT)]; for (const q of [...m.textures]) q.wrapU = q.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE;
  }

  /** Hand the sixteen lamps that matter most to the shaders. Anything whose breaker is out does not count. */
  private lamps(x: number, z: number, l: Light, time: number, w: World, extra: Mark[]) {
    const near: { f: Mark; d: number }[] = []; for (const f of this.flames) { const d = Math.hypot(f.x - x, f.z - z); if (d < 75 && (f.at < 0 || w.ground[f.at].power > 0)) near.push({ f, d: d + (f.n === 1 ? 6 : 0) }); } for (const f of extra) { const d = Math.hypot(f.x - x, f.z - z); if (d < 90) near.push({ f, d: d - 8 }); }
    near.sort((a, b) => a.d - b.d); const at: number[] = [], col: number[] = [], on = clamp(l.night * 1.15 + l.dull * 0.4, 0, 1);
    for (let i = 0; i < LAMPS; i++) {
      const n = near[i]; if (!n) { at.push(0, -99, 0, 0.01); col.push(0, 0, 0); continue; }
      const q = FLAMES[n.f.n], beat = Math.floor(time * 10), k = (n.f.n === 0 || n.f.n === 5 ? on : n.f.n === 1 ? 0.45 + on * 0.55 : 1) * (1 + q.flutter * (Math.sin(beat * 1.9 + n.f.x * 3) + Math.sin(beat * 3.1 + n.f.z)) * 0.6) * clamp((LAMPS - i) / 4, 0.25, 1) * (n.f.k ?? 1);
      at.push(n.f.x, n.f.y, n.f.z, q.reach); col.push(q.c[0] * k, q.c[1] * k, q.c[2] * k);
    }
    for (const m of this.everything) { m.setArray4('lampP', at); m.setArray3('lampC', col); }
  }

  /** Something to see has happened. */
  happen(e: Ev, w: World, me: number) { this.sparks.happen(e, w, me, this.shot.eye); }
  /** The picture of growth and sight has been painted again. */
  painted() { this.grown.update(this.growth); }

  /** Draw one frame. `k` is how far we are between two steps, `time` only drives things that flicker and sway, and `gone` is how much of the match has passed. */
  render(w: World, k: number, time: number, dt: number, cam: Cam, gone = dt) {
    this.fit();
    const s = this.shot, l = lightAt(w.sky), above = cam.above ? 1 : 0; if (above) { l.fogP = [140, l.fogP[1] * 0.6, 0, l.fogP[3]]; }
    s.persp = true; s.eye = [cam.x, cam.y, cam.z]; s.aim(cam.yaw, -cam.pitch); s.hy = Math.tan(cam.fov / 2) * Math.max(1, Math.sqrt((this.h / this.w) * 1.1)); s.hx = (s.hy * this.w) / this.h; s.near = above ? 1 : 0.06; s.far = 640;
    if (cam.roll) { const c = Math.cos(cam.roll), q = Math.sin(cam.roll), r = s.right, u = s.up; s.right = [r[0] * c + u[0] * q, r[1] * c + u[1] * q, r[2] * c + u[2] * q]; s.up = [u[0] * c - r[0] * q, u[1] * c - r[1] * q, u[2] * c - r[2] * q]; } s.settle();
    this.bodies.update(w, k, time, dt, s, cam); this.works.update(w, time, k, s, cam); this.sparks.update(gone, w, s.eye);

    // The sun looks at the ground in front of the camera, and only ever moves by whole pixels of its own picture.
    const u = this.sun, R = above ? Math.min(90, cam.y * 1.3) : 62, mx = cam.x + Math.sin(cam.yaw) * (above ? cam.reach ?? 0 : R * 0.6), mz = cam.z + Math.cos(cam.yaw) * (above ? cam.reach ?? 0 : R * 0.6); u.fwd = [-l.sunDir[0], -l.sunDir[1], -l.sunDir[2]]; const q = Math.hypot(u.fwd[0], u.fwd[2]) || 1; u.right = [u.fwd[2] / q, 0, -u.fwd[0] / q];
    u.up = [u.fwd[1] * u.right[2], u.fwd[2] * u.right[0] - u.fwd[0] * u.right[2], -u.fwd[1] * u.right[0]]; u.hx = u.hy = R; u.near = 1; u.far = 300;
    const c = [mx, above ? 2 : cam.y, mz], px = (R * 2) / 2048, a = Math.round((c[0] * u.right[0] + c[2] * u.right[2]) / px) * px, b = Math.round((c[0] * u.up[0] + c[1] * u.up[1] + c[2] * u.up[2]) / px) * px, d = c[0] * u.fwd[0] + c[1] * u.fwd[1] + c[2] * u.fwd[2] - 150;
    u.eye = [0, 1, 2].map((i) => u.right[i] * a + u.up[i] * b + u.fwd[i] * d) as [number, number, number]; u.settle();

    // Trees are real round the last place they were gathered, which is what `focus` tells the photographs.
    if (Math.hypot(this.last[0] - mx, this.last[1] - mz) > 10) { this.last = [mx, mz]; gather(this.forest, mx, mz, WOOD); }
    feed(this.everything, {
      VP: s.m, sunVP: u.m, eye: s.eye, fwd: s.fwd, right: s.right, up: s.up, focus: [this.last[0], 0, this.last[1]], persp: 1, sunDir: l.sunDir, sunCol: l.sunCol, skyCol: l.skyCol, dirtCol: l.dirtCol, fogCol: l.fogCol, topCol: l.topCol, fogP: l.fogP,
      time, gust: l.gust, wet: w.sky.wet, rain: w.sky.rain, night: l.night, dull: l.dull, above, anchor: [0, 0], torchP: cam.torch ? [...cam.torch.at, cam.torch.k] : [0, 0, 0, 0], torchD: cam.torch ? cam.torch.way : [0, 0, 1],
    });
    const power = PLACES.flatMap((p, i) => [p.x, p.z, p.edge, w.ground[i].power > 0 ? 1 : 0]); for (const m of this.everything) m.setArray4('power', power);
    // The sun's own drawing uses its own point of view.
    feed(this.everything.filter((m) => m.name === 'shade' || m.name === 'figshade'), { VP: u.m }); this.bodies.dress(0.84);
    this.lamps(above ? mx : cam.x + Math.sin(cam.yaw) * 9, above ? mz : cam.z + Math.cos(cam.yaw) * 9, l, time, w, [...this.works.lamps, ...this.sparks.lamps]);

    // The valley is large, so only what is in front of the camera is handed over at all.
    const gx = above ? mx : cam.x, gz = above ? mz : cam.z; this.grass.update(gx, gz, cam.jumped);
    const shown = (t: Tile) => { const dx = t.x - s.eye[0], dz = t.z - s.eye[2], h = Math.hypot(s.fwd[0], s.fwd[2]) || 1, f = (dx * s.fwd[0] + dz * s.fwd[2]) / h, side = Math.abs((dx * s.fwd[2] - dz * s.fwd[0]) / h); if (above || Math.abs(cam.pitch) > 0.7 || cam.roll) return Math.hypot(t.x - mx, t.z - mz) < 170 + t.r; return f > -t.r && Math.hypot(dx, dz) < s.far + t.r && side < s.hx * Math.max(0, f) * 1.12 + t.r * Math.hypot(1, s.hx); };
    const round = (t: Tile) => Math.hypot(t.x - mx, t.z - mz) < R + t.r + 20, wood = this.forest.filter((f) => f.near > 0).map((f) => f.solid), up = above ? [] : this.roofs, mesh = (t: Tile) => t.mesh;
    this.shade.renderList = [...this.walls.filter(round), ...up.filter(round)].map(mesh).concat(wood, this.works.shown, this.bodies.shown);
    this.main!.renderList = [...(this.bodies.held ? [this.bodies.held] : []), ...this.bodies.shown, ...this.works.shown, ...[...this.walls, ...up, ...this.land].filter(shown).map(mesh), ...wood, this.water, ...(this.grass.count ? [this.grass.mesh] : []), ...this.forest.map((f) => f.flat), this.dome, this.puffs, this.sparks.mesh];
    this.scene.customRenderTargets = [this.plates, this.shade, this.main!];
    this.scene.render();

    const size: [number, number] = [this.w, this.h], P = this.passes, r = this.draw, F = FINISH, [pic, geo] = this.main!.textures;
    P.compose.run(r, this.lit, size, { pic, geo, sunMap: this.shade, growth: this.grown }, { sunVP: u.m, eye: s.eye, right: s.right, up: s.up, fwd: s.fwd, half_: [s.hx, s.hy], persp: 1, fogCol: l.fogCol, topCol: l.topCol, sunCol: l.sunCol, sunDir: l.sunDir, edges: F.edges, shafts: above ? 0 : F.shafts * (1 - l.night * 0.6), time, veil: cam.veil ? 1 : 0 });
    const small: [number, number] = [Math.ceil(this.w / 4), Math.ceil(this.h / 4)]; P.bright.run(r, this.glow[0], size, { pic: this.lit }, {});
    for (const t of [1, 1.8]) { P.blur.run(r, this.glow[1], small, { pic: this.glow[0] }, { way: [t / small[0], 0] }); P.blur.run(r, this.glow[0], small, { pic: this.glow[1] }, { way: [0, t / small[1]] }); }
    P.grade.run(r, this.done, size, { pic: this.lit, glow: this.glow[0], table: this.table }, { bloom: F.bloom * (1 - l.night * 0.45), palette: F.palette * this.settings.palette, dither: F.dither * (0.4 + 0.6 * this.settings.palette), rain: above ? 0 : cam.inside ? w.sky.rain * 0.15 : w.sky.rain, time, scroll: [Math.round(cam.yaw * this.w * 0.8), 0], fogCol: l.fogCol, lift: l.lift, expose: l.expose * (above ? 1.15 : 1) });
    const W = this.engine.getRenderWidth(true), H = this.engine.getRenderHeight(true);
    P.present.run(r, null, size, { pic: this.done, geo, soft: this.done }, { screen: [W, H], zoom: this.scale, nudge: [0, 0], margin: [(this.w - W / this.scale) / 2, (this.h - H / this.scale) / 2], blurry: 0, focal: 10, vignette: above ? 0.15 : F.vignette });
  }
}
