// Is it fair? Bots play whole matches, several at a time, and this counts who wins.
//   npm run sweep                  twelve matches, 12 a side (about a minute on four cores)
//   npm run sweep -- 1-40 6 hard   seeds 1 to 40, 6 a side, clever bots
// Aim for: each side winning 40 to 60%, and matches of 15 to 25 minutes. Under forty matches, that is mostly luck.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

const [range = '1-12', size = '12', level = 'normal', only] = process.argv.slice(2);
if (only === 'run') {
  const { createServer } = await import('vite');
  const v = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)), configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, logLevel: 'error', optimizeDeps: { noDiscovery: true } });
  const { playMatch } = await v.ssrLoadModule('/tests/match.ts');
  // One process plays many, handed to it one at a time, because the wide path tables take a second to make.
  process.on('message', (seed) => process.send(playMatch(seed, +size, level))); process.send('ready');
} else {
  const [from, to = from] = range.split('-').map(Number), queue = Array.from({ length: to - from + 1 }, (_, i) => from + i), out = [];
  const worker = () => new Promise((done) => {
    const q = spawn(process.execPath, [fileURLToPath(import.meta.url), range, size, level, 'run'], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }); let at = 0;
    q.on('message', (m) => { if (m !== 'ready') out.push(m); at = queue.shift() ?? 0; if (at) q.send(at); else q.kill(); });
    q.on('close', () => { if (at) { console.error(`seed ${at} crashed`); process.exitCode = 1; } done(); });
  });
  await Promise.all(Array.from({ length: Math.max(1, Math.min(queue.length, 10, availableParallelism())) }, worker));
  console.table(out.sort((a, b) => a.seed - b.seed));
  const won = (s) => out.filter((r) => r.winner === s).length, long = out.map((r) => r.minutes).sort((a, b) => a - b);
  console.log(`Company ${won('Company')}, Seam ${won('Seam')}, nobody ${won('nobody')}. Minutes: ${long[0]} shortest, ${long[long.length >> 1]} middle, ${long.at(-1)} longest. Under ten minutes: ${long.filter((m) => m < 10).length}.`);
}
