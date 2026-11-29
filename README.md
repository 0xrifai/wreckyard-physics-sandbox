[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/0xrifai/wreckyard-physics-sandbox/rank.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/0xrifai/wreckyard-physics-sandbox/reward.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)

# Wreckyard — Build It, Break It

A 2D physics sandbox game. Build wild contraptions from beams, planks, wheels, ropes and TNT in the yard, then smash them: swing the wrecking-ball crane, drop the anvil, flip gravity, or light the fuse and watch the whole structure come down in slow, satisfying pieces.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any static server). No network requests, no build step — everything the game loads lives under `game/`.

- **Build mode:** pick parts from the toolbar (beam, plank, wheel, rope, TNT, ball) and click to place them. Drag to rotate. Parts snap to joints.
- **Smash mode:** drive the wrecking-ball crane, drop anvils, trigger TNT, toggle gravity and wind.
- **Score:** the yard scores your demolition — collapse percentage, airtime, chain reactions and the tallest tower you ever stood up before knocking it down.

## Screenshots

`screenshots/` holds real renders of the game itself: built parts in motion, a structure mid-collapse, the build toolbar, and the result of a player's construction.

## Entry

Built for the [make.fun competition "Make the best physics sandbox game"](https://make.fun/c/best-physics-sandbox-game-20261129-0300). `main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with `buildDossier` from `vendor/makefun-game.ts`.

## License

MIT — see [LICENSE](LICENSE).
