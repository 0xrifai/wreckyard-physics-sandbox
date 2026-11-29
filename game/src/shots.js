// shots.js — the deterministic screenshot scenes behind ?shot=build|collapse|
// smash|result. Each one plays the real game forward from a fresh yard with a
// fixed seed: the autopilot builds with the same spawn code the player uses,
// then smashes with the same crane, anvil and TNT, for a fixed step count —
// so every screenshot is a real render of real gameplay, same frame each run.

import { STEP, GROUND_Y, demolish, updateWorld } from './world.js';
import { spawnPart, boltToNeighbours, dropAnvil, partByKey } from './parts.js';

const BUILD_SECONDS = 3;
const SMASH_SECONDS = 2.2;

// The autopilot's tower: a plank-and-beam stack with a wheeled cart, TNT
// tucked into its base and a ball balanced on top. Built with the player's
// own spawn + bolt code, so the frame shows a genuine player construction.
function buildYard(world) {
  const rng = world.rng;
  const put = (key, x, y, angle) => {
    const bodies = spawnPart(world, key, x, y, angle || 0);
    world.spent += partByKey(key).cost;
    world.score.placed += bodies.filter((b) => b.userPlaced).length;
    for (const b of bodies) if (b.userPlaced && b.kind !== 'rope') boltToNeighbours(world, b);
    return bodies;
  };
  // The tower: a Jenga-style column centred on x=575. A wide two-piece base,
  // then single pieces stacked one on the next — every piece RESTS on the one
  // below, so the tower stands on contact and the bolts only stop it sliding.
  // Two upright beams crown it, with a plank across their tops and a ball.
  put('beam', 505, GROUND_Y - 7, 0);
  put('beam', 645, GROUND_Y - 7, 0);
  put('plank', 505, GROUND_Y - 20, 0);
  put('plank', 645, GROUND_Y - 20, 0);
  put('beam', 505, GROUND_Y - 33, 0);
  put('beam', 645, GROUND_Y - 33, 0);
  let y = GROUND_Y - 46;
  let useBeam = true;
  for (let row = 0; row < 12; row++) {
    put(useBeam ? 'beam' : 'plank', 575, y, (rng() - 0.5) * 0.04);
    y -= 13;
    useBeam = !useBeam;
  }
  // Crown: two upright beams standing on the column's top piece, a plank
  // across their tops, a ball balanced on the plank.
  const crownTop = y + 13;
  put('beam', 540, crownTop - 70, 0.02);
  put('beam', 610, crownTop - 70, -0.02);
  put('plank', 575, crownTop - 146, 0);
  put('ball', 575, crownTop - 168, 0);
  // TNT tucked against the base and on the cart, never inside the column.
  put('tnt', 730, GROUND_Y - 18, 0.15);
  // A wheeled cart beside the tower, with a TNT crate on its bed.
  put('beam', 880, GROUND_Y - 46, 0);
  put('wheel', 830, GROUND_Y - 22, 0);
  put('wheel', 930, GROUND_Y - 22, 0);
  put('tnt', 880, GROUND_Y - 82, 0.1);
  // A rope hanging from the gantry, mid-yard.
  put('rope', 1020, 90, 0);
  // A couple of loose balls, scattered by the build.
  put('ball', 300 + rng() * 40, GROUND_Y - 20, 0);
  put('ball', 1120, GROUND_Y - 20, 0);
}

function stepFor(world, seconds) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i++) updateWorld(world, STEP);
}

function lightAllTnt(world) {
  let i = 0;
  for (const b of world.bodies) {
    if (b.kind === 'tnt' && !b.dead) { b.fuse = 0.35 + i * 0.1; i++; }
  }
}

function swingCraneAtTower(world) {
  // Haul the trolley far right so the ball swings out, then whip it back
  // left: the ball sweeps through the bottom of its arc and into the tower.
  world.crane.trolleyTarget = 1150;
  stepFor(world, 1.4);
  world.crane.trolleyTarget = 350;
  stepFor(world, 1.3);
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Any unknown name is the build scene.
 */
export function stageShot(name, world) {
  world.mode = 'build';
  buildYard(world);
  stepFor(world, BUILD_SECONDS);
  if (name === 'collapse') {
    world.mode = 'smash';
    lightAllTnt(world);
    dropAnvil(world, 575);
    stepFor(world, 1.5);
    return { screen: 'smash', best: world.score.total };
  }
  if (name === 'smash') {
    world.mode = 'smash';
    swingCraneAtTower(world);
    stepFor(world, 0.4);
    return { screen: 'smash', best: world.score.total };
  }
  if (name === 'result') {
    world.mode = 'smash';
    lightAllTnt(world);
    dropAnvil(world, 575);
    stepFor(world, SMASH_SECONDS + 2.5);
    demolish(world);
    return { screen: 'result', best: world.score.total };
  }
  return { screen: 'build', best: world.score.total };
}
