// parts.js — the buildable pieces of Wreckyard and the demolition tools.
// Each part knows its price, its physics shape and how to spawn itself into
// the world. Nothing here copies another game: beams, planks, wheels, rope,
// TNT, balls, anvils and the wrecking-ball crane are the yard's own kit.

import { makeBody, makeJoint, makeWeld } from './physics.js';

export const PARTS = [
  { key: 'beam', name: 'Beam', cost: 10, desc: 'Long steel beam. Strong, heavy, bolts to neighbours.' },
  { key: 'plank', name: 'Plank', cost: 6, desc: 'Wooden plank. Light, snaps under heavy loads.' },
  { key: 'wheel', name: 'Wheel', cost: 8, desc: 'Rolls freely. Bolt one under a beam for a cart.' },
  { key: 'rope', name: 'Rope', cost: 5, desc: 'Sags, swings, ties things together. Drag from a point.' },
  { key: 'tnt', name: 'TNT', cost: 15, desc: 'Boom. Click it in Smash mode, or hit it hard.' },
  { key: 'ball', name: 'Ball', cost: 4, desc: 'Bouncy steel ball. Great for knocking things over.' },
];

export const PART_KEYS = PARTS.map((p) => p.key);

export function partByKey(key) {
  return PARTS.find((p) => p.key === key) || PARTS[0];
}

// Spawn one part at (x, y) with rotation `angle`. Returns the bodies made.
export function spawnPart(world, key, x, y, angle) {
  const bodies = [];
  if (key === 'beam') {
    bodies.push(makeBody({
      kind: 'beam', shape: 'box', x, y, angle, hw: 70, hh: 7,
      mass: 3, rest: 0.05, fric: 0.7, color: '#7d8a99', userPlaced: true,
    }));
  } else if (key === 'plank') {
    bodies.push(makeBody({
      kind: 'plank', shape: 'box', x, y, angle, hw: 52, hh: 6,
      mass: 1, rest: 0.1, fric: 0.8, color: '#c98f4e', userPlaced: true,
    }));
  } else if (key === 'wheel') {
    bodies.push(makeBody({
      kind: 'wheel', shape: 'circle', x, y, angle, r: 20,
      mass: 1.6, rest: 0.3, fric: 0.25, color: '#3b4252', userPlaced: true,
    }));
  } else if (key === 'rope') {
    // A rope is a chain of small beads; its top bead is pinned to a static
    // anchor so it hangs from the point the player clicked.
    const anchor = makeBody({
      kind: 'anchor', shape: 'circle', x, y, r: 3, isStatic: true, color: '#222',
    });
    world.bodies.push(anchor);
    bodies.push(anchor);
    let prev = anchor;
    for (let i = 1; i <= 7; i++) {
      const bead = makeBody({
        kind: 'rope', shape: 'circle', x, y: y + i * 13, r: 4,
        mass: 0.25, rest: 0.05, fric: 0.4, color: '#b08954', userPlaced: true,
      });
      world.bodies.push(bead);
      bodies.push(bead);
      world.joints.push(makeJoint(prev, bead, 0, prev === anchor ? 0 : 0, 0, 0, 0));
      prev = bead;
    }
    return bodies;
  } else if (key === 'tnt') {
    bodies.push(makeBody({
      kind: 'tnt', shape: 'box', x, y, angle, hw: 16, hh: 16,
      mass: 1.2, rest: 0.1, fric: 0.7, color: '#c0392b', label: 'TNT', userPlaced: true,
    }));
  } else if (key === 'ball') {
    bodies.push(makeBody({
      kind: 'ball', shape: 'circle', x, y, r: 16,
      mass: 1.4, rest: 0.75, fric: 0.4, color: '#5b7fa6', userPlaced: true,
    }));
  }
  for (const b of bodies) world.bodies.push(b);
  return bodies;
}

// Bolt a new body to any overlapping older body. A bolt is one distance
// joint through the shared centre (holds the pieces together) plus one weld
// (locks their relative angle, so a beam cannot hinge over). Wheels and
// balls get the distance joint only — they have to spin and roll. A weld
// snaps when the pair twists too far, so smashing still tears things apart.
export function boltToNeighbours(world, body) {
  const joints = [];
  for (const other of world.bodies) {
    if (other === body || other.dead || other.isStatic) continue;
    if (!other.userPlaced && other.kind !== 'beam' && other.kind !== 'plank') continue;
    const dx = other.x - body.x, dy = other.y - body.y;
    const reach = (body.shape === 'circle' ? body.r : Math.hypot(body.hw, body.hh))
      + (other.shape === 'circle' ? other.r : Math.hypot(other.hw, other.hh));
    if (dx * dx + dy * dy > reach * reach * 0.7) continue;
    const breakAt = body.kind === 'plank' || other.kind === 'plank' ? 1.35 : 1.6;
    const j = makeJoint(body, other, 0, 0, 0, 0, breakAt);
    j.rest = Math.max(4, Math.hypot(dx, dy));
    world.joints.push(j);
    joints.push(j);
    const spinsFree = body.kind === 'wheel' || body.kind === 'ball'
      || other.kind === 'wheel' || other.kind === 'ball';
    if (!spinsFree) {
      const weldBreak = body.kind === 'plank' || other.kind === 'plank' ? 0.5 : 0.7;
      const w = makeWeld(body, other, weldBreak);
      world.welds.push(w);
      joints.push(w);
    }
  }
  return joints;
}

// The wrecking-ball crane: a gantry across the top of the yard, a trolley
// that slides along it, and a heavy ball on a chain of links.
export function buildCrane(world) {
  const crane = { trolleyX: 640, trolleyTarget: 640, links: [], ball: null };
  const gantry = makeBody({
    kind: 'gantry', shape: 'box', x: 640, y: 46, hw: 620, hh: 10,
    isStatic: true, color: '#e8a13a',
  });
  world.bodies.push(gantry);
  crane.gantry = gantry;
  // The trolley is a static body that slides along the gantry: the chain
  // hangs from it, so when the trolley moves the whole pendulum follows.
  // (It used to hang from the fixed gantry, which fought the trolley and
  // left the ball dangling straight down no matter where the crane drove.)
  const trolley = makeBody({
    kind: 'trolley', shape: 'box', x: 640, y: 56, hw: 18, hh: 8,
    isStatic: true, color: '#22252b',
  });
  world.bodies.push(trolley);
  crane.trolley = trolley;
  let prev = trolley;
  let prevAnchorY = 56;
  for (let i = 0; i < 6; i++) {
    const link = makeBody({
      kind: 'chain', shape: 'circle', x: crane.trolleyX, y: 70 + i * 16, r: 5,
      mass: 0.4, rest: 0.05, fric: 0.4, color: '#3c3c3c',
    });
    world.bodies.push(link);
    crane.links.push(link);
    const ay = i === 0 ? 8 : 0;
    world.joints.push(makeJoint(prev, link, i === 0 ? 0 : 0, ay, 0, 0, 0));
    prev = link;
    prevAnchorY = 70 + i * 16;
  }
  const ball = makeBody({
    kind: 'wreckball', shape: 'circle', x: crane.trolleyX, y: 70 + 6 * 16 + 22, r: 26,
    mass: 14, rest: 0.1, fric: 0.5, color: '#2e3440',
  });
  world.bodies.push(ball);
  crane.ball = ball;
  world.joints.push(makeJoint(prev, ball, 0, 0, 0, 0, 0));
  return crane;
}

// Slide the trolley along the gantry toward its target. The trolley is a
// static body, so the chain's top joint drags the whole pendulum with it.
export function driveCrane(world, crane, dt) {
  crane.trolleyX += (crane.trolleyTarget - crane.trolleyX) * Math.min(1, dt * 6);
  crane.trolley.x = crane.trolleyX;
  crane.trolley.y = 56;
}

// Drop a heavy anvil from the top of the yard above (x).
export function dropAnvil(world, x) {
  const anvil = makeBody({
    kind: 'anvil', shape: 'box', x, y: 70, angle: 0, hw: 26, hh: 14,
    mass: 9, rest: 0.05, fric: 0.6, color: '#4a4a55',
  });
  world.bodies.push(anvil);
  world.events.push({ type: 'drop', x, y: 70, power: 0.4 });
  return anvil;
}

// Detonate one TNT crate: radial impulse, joint damage, chain the neighbours.
export function detonate(world, tnt, chainDepth) {
  if (tnt.dead || tnt.fuse === -1) return 0;
  tnt.dead = true;
  tnt.fuse = -1;
  world.events.push({ type: 'boom', x: tnt.x, y: tnt.y, power: 1 });
  let chained = 1;
  const R = 260;
  for (const b of world.bodies) {
    if (b.dead || b === tnt) continue;
    const dx = b.x - tnt.x, dy = b.y - tnt.y;
    const d = Math.hypot(dx, dy);
    if (d > R) continue;
    const fall = 1 - d / R;
    const dir = d < 1 ? { x: 0, y: -1 } : { x: dx / d, y: dy / d };
    const push = 900 * fall + 250;
    if (!b.isStatic) {
      b.vx += dir.x * push;
      b.vy += dir.y * push - 160 * fall;
      // Deterministic tumble: seeded by the crate's id, not Math.random,
      // so the screenshot scenes replay the same frame every run.
      const wobble = ((tnt.id * 2654435761) % 1000) / 1000 - 0.5;
      b.va += wobble * 14 * fall;
    }
    if (b.kind === 'tnt' && chainDepth < 6) {
      b.fuse = 0.12 + chainDepth * 0.05;
      chained += 0; // counted when it actually blows
    }
  }
  // Joints near the blast snap.
  for (const j of world.joints) {
    if (j.broken) continue;
    const mx = (j.a.x + j.b.x) / 2, my = (j.a.y + j.b.y) / 2;
    if (Math.hypot(mx - tnt.x, my - tnt.y) < 190) {
      j.broken = true;
      world.events.push({ type: 'break', x: mx, y: my, power: 0.9 });
    }
  }
  // Welds near the blast snap too, so the structure comes apart.
  for (const w of world.welds || []) {
    if (w.broken) continue;
    const mx = (w.a.x + w.b.x) / 2, my = (w.a.y + w.b.y) / 2;
    if (Math.hypot(mx - tnt.x, my - tnt.y) < 190) {
      w.broken = true;
      world.events.push({ type: 'break', x: mx, y: my, power: 0.9 });
    }
  }
  return chained;
}
