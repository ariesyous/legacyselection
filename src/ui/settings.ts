/** Everything that can be changed about how the game looks, sounds and feels. Kept in this browser only. */
import type { Level } from '../sim/types';

export interface Settings { fov: number; bob: number; volume: number; music: number; size: number; palette: number; tips: boolean; /** How fast time runs for a commander who has asked it to slow down. */ slow: number; level: Level; bodies: number; seed: number }
const KEEP = 'legacy-selection', AS_IT_COMES: Settings = { fov: 1, bob: 1, volume: 0.8, music: 0.6, size: 0, palette: 1, tips: true, slow: 0.25, level: 'normal', bodies: 12, seed: 0 };
export const settings: Settings = { ...AS_IT_COMES };
try { const q = JSON.parse(localStorage.getItem(KEEP) ?? '{}') as Record<string, unknown>; for (const k of Object.keys(AS_IT_COMES) as (keyof Settings)[]) if (typeof q[k] === typeof AS_IT_COMES[k]) (settings as unknown as Record<string, unknown>)[k] = q[k]; if (!['easy', 'normal', 'hard'].includes(settings.level)) settings.level = 'normal'; settings.bodies = Math.max(6, Math.min(20, Math.round(settings.bodies))); } catch { /* as it comes */ }
export const keep = () => { try { localStorage.setItem(KEEP, JSON.stringify(settings)); } catch { /* next time, then */ } };
