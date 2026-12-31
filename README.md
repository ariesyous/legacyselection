# Legacy Selection

A first-person war and a top-down strategy game at once, in the browser. Something is awake under Cutpurse Creek, a rust-belt valley with an old mine. One side is soldiers with rifles, turrets and a generator. The other is what came up. Built with [Babylon.js](https://www.babylonjs.com), and it shares its look and its valley with Legacy Gold, five hundred years later.

You play alone, with bots filling both sides: 12 each by default, and anything from 6 to 20. A match lasts up to half an hour, and runs from afternoon into night.

## The two sides

| | **The Company** | **The Seam** |
|---|---|---|
| Fights | At range, together, with lights | Up close, from walls, roofs and the dark |
| Main base | Command post | Heart |
| Earns supply with | Pumps | Roots |
| Holds land with | Power. Each place has a breaker box, and no power means no building | Growth, which spreads over the ground, heals the Seam and stops the Company building there |
| Builds | By hand. Anyone can help, and Engineers are fastest | Slowly by itself, and faster with a Mason |
| Comes back at | The post, a barracks or a relay | The heart, eggs or a burrow |

**Soldiers** choose a role each time they come back. All are free.

- **Rifleman**: good at every range, with grenades. Start here.
- **Breacher**: a shotgun, and charges that bring down anything the Seam grows.
- **Gunner**: slow and heavy, and steady when aiming.
- **Marksman**: whatever you see through the scope, your side sees too.
- **Medic**: heals, and gets the fallen back up.
- **Engineer**: builds, mends the power and lays mines.

**Creatures** start small and spend the points they earn on growing.

- **Skitter**: free. Climbs walls, leaps and bites.
- **Mason**: builds, heals, and spits bile that eats steel.
- **Kite**: flies, with spikes and a cloud of spores.
- **Stalker**: two blades that turn bullets aside, and a dash.
- **Brute**: charges through people and breaks buildings.

## How to win

Destroy every command post, or every heart. There are eleven places in the valley, each with a well that earns supply for the side and points for you, and five of them have room for another base. Bases are hard to hurt early on and wear down as the match goes on, nobody can mend one after 17 minutes, and it takes each side longer and longer to replace its losses. You yourself are always back in three seconds, as what you were, or press B to change. After 25 minutes everything starts to fail, faster for whoever holds fewer wells, so every match ends.

**Taking command.** Walk into the command post or up to the heart and press E. Now you look down on the valley: select people and send them, choose what gets built and what gets researched, and drop supplies on whoever needs them. You only see what your side can see. Time slows while you sit there, if you like. Press E again to get up and go back to being one of them. When nobody is in the chair, a bot commands, under the same rules as you.

## Controls

| On the ground | Keyboard and mouse | Gamepad |
|---|---|---|
| Look, fire, aim | Mouse, left and right buttons | Right stick, triggers |
| Walk, run | WASD, Shift | Left stick, left bumper |
| Jump, crouch | Space, C | A, B |
| Rifle butt, which knocks down anything leaping at you | F or V | Right bumper |
| Use: build, mend, revive, take command | E | X |
| Reload | R | X |
| Change weapon | 1 to 5, or the wheel | Y |
| Change role or shape, and buy things | B | Up |
| Map, score | M, Tab | Back, Down |

For creatures, the right button leaps, guards or charges, and Shift makes a Stalker dash.

| In command | |
|---|---|
| Select, send | Drag, then right-click |
| Build | 1 to 6, then click |
| Drop supplies, or scan | Z, X, C |
| Hold a place | H, then right-click |
| Select everyone, or let them think for themselves | F, G |
| Keep a group | Shift and 1 to 9 |
| Slow time | Space |

Commanding needs a mouse. There is no touch version yet.

## Rules of the look

- **Old pictures, new light.** Shapes, textures and poses are as rough as they were in 1996. Shadows, lamps, fog and wet roads are worked out properly, and only squeezed into 64 colours at the end.
- **Only the Seam glows violet.** Nothing else in the valley may.
- **Everything is made in code.** There are no image, model or sound files.

## Development

```
npm install
npm run dev      # play locally
npm test         # a few seconds
npm run sweep    # bots play a dozen whole matches, and it counts who wins
npm run build
```

[AGENTS.md](AGENTS.md) explains how the code is laid out. Pushing to `main` tests, builds and publishes the game to GitHub Pages. For that, **Settings → Pages → Source** has to be set to **GitHub Actions** once.
