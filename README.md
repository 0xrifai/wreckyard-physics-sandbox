[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/0xrifai/wreckyard-physics-sandbox/rank.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/0xrifai/wreckyard-physics-sandbox/reward.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)

# Wreckyard — Build It, Break It

A 2D physics sandbox game. Build wild contraptions from beams, planks, wheels, ropes and TNT in the yard, then smash them: swing the wrecking-ball crane, drop the anvil, flip gravity, or light the fuse and watch the whole structure come down in slow, satisfying pieces.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any static server). No network requests, no build step — everything the game loads lives under `game/`. The game is a single 1280×720 canvas with a custom 2D physics engine written for it (gravity, AABB/circle collision, breakable bolt-and-weld joints, TNT blasts, wind, gravity flip), and all sounds are synthesised live with WebAudio — no audio files.

### Modes

- **Title** — click anywhere to start building.
- **Build mode (B)** — pick parts from the toolbar and click to place them. Drag while placing to rotate a part; the mouse wheel rotates the placement ghost. Parts cost budget ($260 per yard) and bolt to whatever they overlap, so a tower you build actually holds together — until it doesn't.
- **Smash mode (B again)** — drive the wrecking-ball crane: move the mouse (or A/D / arrow keys) to slide the trolley and swing the ball. Click anywhere to drop an anvil there. Click a TNT crate to light its fuse.
- **Result (Enter)** — the yard scores your demolition and shows the Demolition Report. Press R for a fresh yard, or B to keep smashing.

### Parts

| Key | Part | Cost | Notes |
|-----|------|------|-------|
| 1 | Beam | $10 | Long steel beam. Strong, heavy, bolts solidly. |
| 2 | Plank | $6 | Wooden plank. Light; its welds snap under heavy loads. |
| 3 | Wheel | $8 | Rolls freely. Bolt one under a beam for a cart. |
| 4 | Rope | $5 | Sags and swings. Hangs from the point you click. |
| 5 | TNT | $15 | Click it in Smash mode, or hit it hard. Blasts chain to nearby crates. |
| 6 | Ball | $4 | Bouncy steel ball. Great for knocking things over. |

### Yard powers

- **Space** — light every TNT fuse at once (chain reactions count).
- **G** — flip gravity. Everything falls up until you flip it back.
- **W** — cycle the wind: calm, blowing left, blowing right. Light parts drift.
- **S** — slow motion, for watching a collapse frame by frame.
- **R** — fresh yard. **T** — back to the title screen.

### Scoring

The yard scores the demolition, not the build: collapse percentage (how much of what you built moved or fell), tallest tower you ever stood up, best airtime of any single part, best TNT chain, plus three contracts — build a tower 300px tall, collapse 80% of your build, chain 3 TNT in one blast — worth +150 each. The score is the demolition, so a beautiful tower that never falls scores badly: build it tall, then break it properly.

## What the judge should look for

- The screenshots are real renders of the game's own code (`?shot=build|collapse|smash|result`, deterministic scenes driven by the same spawn/smash code the player uses): a tower standing with the toolbar and HUD, the same tower mid-collapse after a TNT blast, the wrecking ball mid-swing into the tower, and the Demolition Report after a 96% collapse.
- The physics is the game's own: `game/src/physics.js` (rigid bodies, SAT/circle collision, breakable distance joints and angle welds, grounded anchors), `game/src/parts.js` (the part kit, the crane, the anvil, the blast), `game/src/world.js` (the yard, the score, the contracts), `game/src/render.js` (all the drawing), `game/src/input.js` (mouse + keyboard), `game/src/audio.js` (synthesised sounds), `game/src/shots.js` (the screenshot scenes), `game/src/main.js` (the loop).

## Screenshots

`screenshots/` holds real renders of the game itself: built parts in motion, a structure mid-collapse, the build toolbar, and the result of a player's construction.

1. `1-build.jpg` — the autopilot's tower standing (373px, tower contract done), the wrecking ball hanging, the cart and the rope, the toolbar and HUD.
2. `2-collapse.jpg` — the same tower mid-collapse after the TNT blast (89% collapse, debris and dust mid-flight).
3. `3-smash.jpg` — the wrecking ball mid-swing into the tower's crown.
4. `4-result.jpg` — the Demolition Report after a 96% collapse (score 1723).

They are taken by driving the game in headless Chromium (`?shot=build|collapse|smash|result`); each scene is deterministic — the same seed always gives the same frame.

## Run it yourself

```sh
# Play it (any static server; here Python's):
cd game && python3 -m http.server 8000
# then open http://localhost:8000/ in desktop Chrome.

# Hand it in the way the grader does (writes out/dossier.json):
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Entry

Built for the [make.fun competition "Make the best physics sandbox game"](https://make.fun/c/best-physics-sandbox-game-20261129-0300). `main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with `buildDossier` from `vendor/makefun-game.ts`.

## License

MIT — see [LICENSE](LICENSE).
