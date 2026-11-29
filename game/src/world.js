// world.js — the yard itself: bodies, joints, particles, the score the yard
// keeps, and the three build contracts. One fixed-step update drives the
// physics, the TNT fuses, the crane and the demolition score.

import { stepPhysics, mulberry32 } from './physics.js';
import { buildCrane, driveCrane, detonate } from './parts.js';

export const GROUND_Y = 640;
export const STEP = 1 / 60;

export function createWorld(seed) {
  const world = {
    bodies: [],
    joints: [],
    welds: [],
    particles: [],
    events: [],
    lastEvents: [],
    gravity: 900,
    gravityFlipped: false,
    wind: 0,
    windLevel: 0, // -1, 0, +1
    groundY: GROUND_Y,
    time: 0,
    rng: mulberry32(seed || 1337),
    mode: 'title', // title | build | smash | result
    selectedPart: 'beam',
    budget: 260,
    spent: 0,
    crane: null,
    shake: 0,
    slowMo: false,
    score: {
      placed: 0,
      collapsed: 0,
      collapsePct: 0,
      bestAirTime: 0,
      bestChain: 0,
      tallestTower: 0,
      towerBeforeFall: 0,
      total: 0,
      demolished: false,
    },
    contracts: [
      { id: 'tower', text: 'Build a tower 300px tall', done: false },
      { id: 'collapse', text: 'Collapse 80% of your build', done: false },
      { id: 'chain', text: 'Chain 3 TNT in one blast', done: false },
    ],
    chainCount: 0,
    chainTimer: 0,
    message: '',
    messageTimer: 0,
    resultShown: false,
    startedAt: 0,
  };
  world.crane = buildCrane(world);
  return world;
}

export function resetWorld(world, seed) {
  const fresh = createWorld(seed || 1337);
  for (const key of Object.keys(world)) delete world[key];
  Object.assign(world, fresh);
}

export function showMessage(world, text) {
  world.message = text;
  world.messageTimer = 2.6;
}

function spawnParticles(world, x, y, kind, count, power) {
  for (let i = 0; i < count; i++) {
    const a = world.rng() * Math.PI * 2;
    const sp = (40 + world.rng() * 260) * power;
    world.particles.push({
      x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60 * power,
      life: 0.4 + world.rng() * 0.7,
      maxLife: 1.1,
      size: 2 + world.rng() * 5,
      kind,
      color: kind === 'fire' ? ['#ff9d00', '#ff5e00', '#ffd23e'][i % 3]
        : kind === 'smoke' ? '#8a8f98'
        : kind === 'wood' ? '#a8763e'
        : '#cfd6dd',
    });
  }
}

function updateParticles(world, dt) {
  for (const p of world.particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += 500 * dt;
    p.vx *= 0.985;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
}

// How far has each placed part moved from where it was built? That is the
// yard's collapse meter: a structure that stands scores 0, a pile scores high.
export function collapseFraction(world) {
  // Ropes hang and swing by design; they are not part of the structure score.
  const placed = world.bodies.filter((b) => b.userPlaced && !b.dead && b.kind !== 'rope' && b.kind !== 'anchor');
  if (placed.length === 0) return 0;
  let moved = 0;
  for (const b of placed) {
    const dx = b.x - b.startX, dy = b.y - b.startY;
    const fallen = b.y > GROUND_Y - 40 && b.startY < GROUND_Y - 120;
    if (Math.hypot(dx, dy) > 70 || fallen || Math.abs(b.angle - b.startAngle) > 0.9) moved++;
  }
  return moved / placed.length;
}

export function towerHeight(world) {
  const placed = world.bodies.filter((b) => b.userPlaced && !b.dead && b.kind !== 'rope' && b.kind !== 'anchor');
  if (placed.length === 0) return 0;
  let top = Infinity;
  for (const b of placed) top = Math.min(top, b.y - (b.shape === 'circle' ? b.r : b.hh));
  return Math.max(0, GROUND_Y - top);
}

function refreshScore(world) {
  const s = world.score;
  s.collapsePct = Math.round(collapseFraction(world) * 100);
  s.tallestTower = Math.max(s.tallestTower, towerHeight(world));
  if (s.collapsePct >= 80) world.contracts[1].done = true;
  if (s.tallestTower >= 300) world.contracts[0].done = true;
  if (s.bestChain >= 3) world.contracts[2].done = true;
  const contractBonus = world.contracts.filter((c) => c.done).length * 150;
  s.total = Math.round(
    s.collapsePct * 6
    + s.bestAirTime * 40
    + s.bestChain * 120
    + Math.min(300, s.tallestTower)
    + contractBonus,
  );
}

export function demolish(world) {
  refreshScore(world);
  world.score.demolished = true;
  world.score.towerBeforeFall = world.score.tallestTower;
  world.mode = 'result';
  world.resultShown = true;
  world.events.push({ type: 'score', x: 640, y: 300, power: 1 });
}

export function flipGravity(world) {
  world.gravityFlipped = !world.gravityFlipped;
  world.gravity = world.gravityFlipped ? -900 : 900;
  showMessage(world, world.gravityFlipped ? 'GRAVITY FLIPPED — everything falls up!' : 'Gravity back to normal');
}

export function cycleWind(world) {
  world.windLevel = world.windLevel >= 1 ? -1 : world.windLevel + 1;
  world.wind = world.windLevel * 160;
  showMessage(world, world.windLevel === 0 ? 'Wind calm' : world.windLevel > 0 ? 'Wind blowing right >>>' : 'Wind blowing left <<<');
}

export function updateWorld(world, dt) {
  // TNT fuses tick down, then blow in chain order.
  for (const b of world.bodies) {
    if (b.kind === 'tnt' && !b.dead && b.fuse > 0) {
      b.fuse -= dt;
      if (b.fuse <= 0) {
        world.chainCount += 1;
        world.chainTimer = 1.2;
        detonate(world, b, world.chainCount);
      }
    }
  }
  if (world.chainTimer > 0) {
    world.chainTimer -= dt;
    if (world.chainTimer <= 0) {
      world.score.bestChain = Math.max(world.score.bestChain, world.chainCount);
      world.chainCount = 0;
    }
  }
  driveCrane(world, world.crane, dt);
  const simDt = world.slowMo ? dt * 0.35 : dt;
  const sub = 2;
  for (let i = 0; i < sub; i++) stepPhysics(world, simDt / sub);
  // Airtime: the longest any single part has stayed off the ground.
  for (const b of world.bodies) {
    if (b.dead || b.isStatic) continue;
    const bottom = b.shape === 'circle' ? b.y + b.r : b.y + b.hh;
    const airborne = bottom < world.groundY - 8 && Math.abs(b.vy) > 20;
    if (airborne) {
      b.airTime += simDt;
      if (b.airTime > world.score.bestAirTime) world.score.bestAirTime = b.airTime;
    } else {
      b.airTime = 0;
    }
  }
  // Drain the event queue into particles and shake, keeping a copy of the
  // drained batch so the audio pass can play it.
  const drained = world.events.slice();
  for (const e of drained) {
    if (e.type === 'boom') {
      spawnParticles(world, e.x, e.y, 'fire', 46, 1.4);
      spawnParticles(world, e.x, e.y, 'smoke', 26, 1);
      spawnParticles(world, e.x, e.y, 'debris', 20, 1.2);
      world.shake = Math.max(world.shake, 14);
    } else if (e.type === 'break') {
      spawnParticles(world, e.x, e.y, 'wood', 10, 0.7);
    } else if (e.type === 'impact' && e.power > 0.45) {
      spawnParticles(world, e.x, e.y, 'debris', Math.round(e.power * 8), e.power);
      if (e.power > 0.8) world.shake = Math.max(world.shake, 4 * e.power);
    } else if (e.type === 'drop') {
      spawnParticles(world, e.x, e.y, 'smoke', 6, 0.5);
    }
  }
  world.events.length = 0;
  world.lastEvents = drained;
  updateParticles(world, simDt);
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 26);
  if (world.messageTimer > 0) world.messageTimer -= dt;
  refreshScore(world);
}
