# Legacy Selection: notes for coding agents

A first-person and top-down war for the browser, in TypeScript with Babylon.js and Vite. There is no server. [README.md](README.md) explains the game itself. This file covers what you need to change it safely.

## Commands

```
npm install
npm run dev          # play locally
npm run typecheck    # a second or two
npm test             # everything, a few seconds
npm run sweep        # whole bot matches, about a minute for twelve. See tests/sweep.mjs for its options
npm run build        # type check, then build to dist/
```

Run `npm test` and `npm run build` before calling a change finished, and `npm run sweep -- 1-40` after anything that could move the balance. There is no linter or formatter. **Pushing to `main` publishes the game** to GitHub Pages.

## Layout

| Path | What it holds |
|---|---|
| `src/main.ts` | The frame loop, the states (title, play, rest, over), and who hears about each event |
| `src/sim/types.ts` | `World`, `Fighter`, `Structure`, `Input`, `Order` and every event |
| `src/sim/tuning.ts` | **Every number that decides who wins.** Nowhere else |
| `src/sim/map.ts` | The valley as data: places, wells, breakers, buildings, roads, the creek, the ground |
| `src/sim/world.ts` | `newWorld`, `newFighter`, `newStructure`, `outfit` |
| `src/sim/step.ts` | `step(w, you)`, which calls everything else in a fixed order |
| `src/sim/act.ts` | What one body does with its input: moving, firing, using, buying, growing, sitting down |
| `src/sim/fight.ts` | Hits, blasts, bites, leaps, parries, wounds and dying |
| `src/sim/land.ts` | Questions about the ground: growth, power, who holds what |
| `src/sim/orders.ts` | `command(w, team, cmd)`: everything a commander can do. Returns why not, or '' |
| `src/sim/bodies.ts`, `paths.ts` | Collision and sight, and finding the way |
| `src/sim/bots/think.ts` | One bot: what it sees, and which buttons it presses |
| `src/sim/bots/plan.ts` | One side: who goes where, who becomes what, and the bot commander |
| `src/render/view.ts` | Each frame, in order. `shaders.ts` has the light and the finishing steps |
| `src/render/looks/` | The two cameras: `eyes.ts` on the ground, `above.ts` in command |
| `src/render/models/` | Everything drawn, built in code. `hands.ts` is what you see of yourself |
| `src/render/cover.ts` | Growth and what your side can see, painted into a small texture |
| `src/ui/` | `hud`, `command` (the table), `deploy` (roles and shopping), `menus`, `chart` (the map), `tips` |
| `src/input/input.ts` | `Hands`: the locked cursor, keys and gamepads |
| `src/audio/audio.ts` | Sounds and music made from noise and waves |

In the browser console, `ls` holds the world, the camera and every screen, and `ls.step(ls.world, null)` runs the match on without drawing it.

## Rules that are easy to break

**The simulation must stay deterministic.** The same seed and inputs give the same match, which is what the tests and the sweep rely on, and what playing online would need.
- Inside `src/sim`, no `Math.random`, no clocks, and nothing from the browser. Use `nextRandom`, `range` and `pick`.
- Everything that changes lives on `World`, as plain data that survives JSON. The path tables sit outside it, which is fine because they only depend on the map.
- `src/sim` never imports from `render`, `ui`, `audio` or `input`. Those only read the world, and learn what happened from `w.events`, which is emptied at the start of every step.

**Bots get no favours.** They act through the same `Input` as a person, and the bot commander through the same `command()`. Add a rule there and it binds everyone.

**People never queue to come back.** They return by themselves after `SPAWN.you` seconds, and their side's next bot comes later for it. Bots do queue, so bot matches will not show you if a person is stuck. Die in the page to check.

**Raise `w.rev` whenever a structure appears or goes**, or the path search and the growth texture will go on using the old ones.

**Nothing built may seal a way through.** `fits` keeps a walkable gap round every structure, and a test fills every place to check it. Doorways need the width of a Brute if a Brute should get in.

**Keep the valley small.** It was once twice the area, and people spent the match running. A run between neighbouring bases takes about half a minute and right across it about one, which a test checks. Penny Street is the middle everyone fights over, with a way round it on each side and four bridges over the creek.

**First person only on the ground.** That was a decision, not an omission. Weapons and claws are drawn in their own depth range, so they never poke through walls.

**Only the Seam glows violet.** Colours come from the 64 in `render/palette.ts`.

## Balance

Aim for each side winning 40 to 60% of matches between bots, and most matches lasting 15 to 25 minutes. A dozen matches is mostly luck, so use forty before believing a change.

Numbers are set for twelve a side, and `CROWD` fits them to other sizes. Check 6 and 20 as well as 12, and `easy` and `hard`.

What moves it most: how fast each side builds (`BUILD`), what a pump or root earns (`MONEY`), how tough bases are over time (`DUG`), how much slower people come back late on (`SPAWN.late`, which decides how long a match lasts), and the Skitter's and Stalker's `hp`.
