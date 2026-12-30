import { newWorld } from './sim/world';
import { View } from './render/view';
import type { Cam } from './render/looks/cam';
document.body.style.cssText = 'margin:0;overflow:hidden;background:#000'; const canvas = document.getElementById('game') as HTMLCanvasElement; canvas.style.cssText = 'width:100vw;height:100vh;display:block';
const w = newWorld({ seed: 3, size: 12, level: 'normal', team: 0 }), view = new View(canvas), cam: Cam = { x: 0, y: 2, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 1.13, above: false, who: 0, hands: false };
(window as unknown as { ls: unknown }).ls = { w, view, cam, frame: (t = 1) => view.render(w, 1, t, 0.05, { ...cam, jumped: true }) };
