/** Choosing what to be, where to come back, and what to spend your points on. */
import { able, become, buy, store } from '../sim/act';
import { grown } from '../sim/land';
import { HALF, PLACES } from '../sim/map';
import { doors } from '../sim/step';
import { ARMS, isForm, KINDS, PERKS, ROLES, SPAWN } from '../sim/tuning';
import { type Fighter, FORMS, type Perk, type Role, SOLDIERS, type World } from '../sim/types';
import { Chart } from './chart';
import { bar, button, el, HUE, icon, put } from './dom';

const PERKED: Perk[] = ['vest', 'launcher', 'jump', 'mines'];
export class Deploy {
  readonly root: HTMLElement; open = false; private cards: { role: Role; b: HTMLButtonElement; note: HTMLElement }[] = []; private perks: { perk: Perk; b: HTMLButtonElement; note: HTMLElement }[] = []; private title: HTMLElement; private says: HTMLElement; private grid: HTMLElement; private shop: HTMLElement; private spots: HTMLElement; private map: HTMLCanvasElement; private chart: Chart; private go: HTMLButtonElement; private facts: HTMLElement; private team = -1; private spotKey = ''; private w: World | null = null; private me: Fighter | null = null; private look: Role = 'rifle';
  constructor(ui: HTMLElement, private done: () => void, private word: (s: string, bad?: boolean) => void, private tick: (n: 'ok' | 'no' | 'move') => void) {
    const r = (this.root = el('section', 'sheet', ui)); r.id = 'deploy'; r.hidden = true; const head = el('header', '', r); this.title = el('h2', '', head); this.says = el('p', '', head); const main = el('div', 'cols', r), a = el('div', 'pick', main); this.grid = el('div', 'grid', a); this.facts = el('div', 'facts', a); this.shop = el('div', 'grid small', a);
    const b = el('div', 'spots', main); el('h3', '', b, 'Come back at'); this.map = el('canvas', '', b); this.chart = new Chart(this.map, 280); this.spots = el('div', 'row', b); this.map.addEventListener('click', (e) => { if (!this.w || !this.me) return; const q = this.map.getBoundingClientRect(), [x, z] = this.chart.from(((e.clientX - q.left) / q.width) * this.map.width, ((e.clientY - q.top) / q.height) * this.map.height), near = doors(this.w, this.me.team).sort((c, d) => Math.hypot(c.x - x, c.z - z) - Math.hypot(d.x - x, d.z - z))[0]; if (near) { this.me.spawn = near.id; this.tick('move'); } });
    this.go = button(b, 'Go', () => this.leave(), 'main');
  }
  show(w: World, me: Fighter) { this.open = true; if (me.dead) me.ready = false; this.root.hidden = false; this.w = w; this.me = me; this.look = me.dead ? me.next : me.role; if (this.team !== me.team) this.build(me); this.frame(w, me); (this.cards.find((c) => c.role === this.look)?.b ?? this.go).focus({ preventScroll: true }); }
  hide() { this.open = false; this.root.hidden = true; }
  /** Choosing while you are down holds you back until you have finished. */
  leave() { if (this.me) this.me.ready = true; this.tick('ok'); this.done(); }
  private build(me: Fighter) {
    this.team = me.team; this.root.style.setProperty('--c', HUE[me.team]); this.grid.replaceChildren(); this.shop.replaceChildren(); this.cards = (me.team ? FORMS : SOLDIERS).map((role, i) => { const b = button(this.grid, '', () => this.choose(role), 'card'); el('i', 'key', b, String(i + 1)); icon(b, role, HUE[me.team], 36); el('b', '', b, ROLES[role].name); const note = el('span', '', b); b.addEventListener('mouseenter', () => { this.look = role; }); b.addEventListener('focus', () => { this.look = role; }); return { role, b, note }; });
    this.perks = me.team ? [] : PERKED.map((perk) => { const b = button(this.shop, '', () => { if (!this.w || !this.me) return; const no = buy(this.w, this.me, perk); this.tick(no ? 'no' : 'ok'); this.word(no || `${PERKS[perk].name} bought`, !!no); }, 'card perk'); el('b', '', b, PERKS[perk].name); const note = el('span', '', b); b.title = PERKS[perk].says; return { perk, b, note }; });
  }
  /** Numbers on the keyboard do the same as the cards. */
  key(code: string) { const n = /^Digit([1-6])$/.exec(code); if (n && this.cards[+n[1] - 1]) this.choose(this.cards[+n[1] - 1].role); else if (code === 'Enter' || code === 'Space') this.leave(); }
  private choose(role: Role) {
    const w = this.w, f = this.me; if (!w || !f) return; this.look = role; /* Or Enter would press whichever card was lit before. */ this.cards.find((c) => c.role === role)?.b.focus({ preventScroll: true }); if (f.dead) { const no = able(w, f, role); if (no) { this.tick('no'); this.word(no, true); return; } f.next = role; this.tick('ok'); return; }
    const no = become(w, f, role); if (!no) { this.tick('ok'); this.leave(); return; } if (role === f.role) { this.leave(); return; } const bar_ = able(w, f, role); if (bar_ || f.team) { this.tick('no'); this.word(bar_ || no, true); return; } f.next = role; this.tick('ok'); this.word(`You will come back as a ${ROLES[role].name}`);
  }
  frame(w: World, me: Fighter) {
    this.w = w; this.me = me; const all = doors(w, me.team), here = !me.dead && store(w, me), seam = me.team === 1; put(this.title, me.dead ? (me.deaths ? 'Back into it' : seam ? 'Wake up' : 'Report in') : seam ? 'Change shape' : 'Kit');
    const wait = Math.ceil(SPAWN.you - me.t); put(this.says, `${Math.floor(me.points)} points${me.dead ? (all.length ? wait > 0 ? `. Back in ${wait}` : '. Ready when you are' : '. Nowhere to come back to') : seam ? (grown(w, me.x, me.z) ? '. Pick a shape and you will grow into it here' : '. Stand on growth to change shape') : here ? '. You can change role and buy things here' : '. Changes count from your next life, or at an armoury'}`);
    for (const c of this.cards) { const info = ROLES[c.role], no = c.role === (me.dead ? '' : me.role) ? '' : able(w, me, c.role), now = me.dead ? me.next === c.role : me.role === c.role || (me.next === c.role && !seam); c.b.classList.toggle('on', now); c.b.classList.toggle('off', !!no); put(c.note, no && info.needs && !w.sides[me.team].tech.includes(info.needs) ? `Needs research` : info.cost ? `${info.cost} points` : 'Free'); }
    for (const p of this.perks) { const i = PERKS[p.perk], has = me.perks.includes(p.perk) && !(p.perk === 'vest' && me.armour <= 0), locked = i.needs && !w.sides[0].tech.includes(i.needs); p.b.classList.toggle('on', has); p.b.classList.toggle('off', has || !!locked || !here || me.points < i.cost); put(p.note, has ? 'Carried' : locked ? 'Needs research' : `${i.cost} points`); }
    const r = ROLES[this.look], a = r.kit.map((q) => ARMS[q].name).join(', '); if (this.facts.dataset.r !== this.look) { this.facts.dataset.r = this.look; this.facts.replaceChildren(); el('p', '', this.facts, r.says); const row = (n: string, k: number) => { const e = el('div', 'stat', this.facts); el('span', '', e, n); const b = el('i', '', e); bar(el('i', '', b), k); }; row('Health', Math.sqrt(r.hp / 760)); row('Speed', r.run / 9.6); el('p', 'dim', this.facts, isForm(this.look) ? HOW[this.look] : `Carries: ${a}`); }
    if (!all.some((s) => s.id === me.spawn)) me.spawn = all.find((s) => s.kind === 'base')?.id ?? all[0]?.id ?? 0; const key = all.map((s) => s.id).join() + me.spawn; if (key !== this.spotKey) { this.spotKey = key; this.spots.replaceChildren(); for (const s of all) button(this.spots, `${KINDS[me.team][s.kind].name}, ${PLACES[s.place].short}`, () => { me.spawn = s.id; this.tick('move'); }, s.id === me.spawn ? 'on' : ''); } put(this.go, me.dead ? (me.ready ? 'Ready' : 'Go') : 'Close'); this.chart.draw(w, { x: 0, z: 0, across: HALF * 2, side: me.team, me: me.dead ? null : me, ring: me.spawn });
  }
}
const HOW: Record<string, string> = { skitter: 'Fire to bite, alt fire to leap. Push into a wall to climb it.', mason: 'Fire to spit bile, alt fire to heal and build. Hold Use on anything half grown.', kite: 'Fire for spikes, alt fire for spores. Jump to rise, crouch to sink.', stalker: 'Fire to cut, hold alt fire to guard, run to dash.', brute: 'Fire to gore, hold alt fire to charge.' };
