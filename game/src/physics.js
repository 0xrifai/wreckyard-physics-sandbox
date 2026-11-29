// physics.js — Wreckyard's own 2D rigid-body engine, written for this game.
// Bodies are circles or oriented boxes. Each step: integrate forces, solve
// distance joints (ropes, beam bolts, crane chains), then collide pairs with
// SAT for box-box, closest-point for circle-box, and plain overlap for
// circle-circle. Impulses carry restitution and a Coulomb friction clamp.
// Joints are breakable: overstretch snaps them and reports an event.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }

let nextBodyId = 1;

export function makeBody(opts) {
  const b = {
    id: nextBodyId++,
    kind: opts.kind || 'part',
    shape: opts.shape || 'box',
    x: opts.x || 0, y: opts.y || 0,
    vx: opts.vx || 0, vy: opts.vy || 0,
    angle: opts.angle || 0, va: opts.va || 0,
    hw: opts.hw || 0, hh: opts.hh || 0, r: opts.r || 0,
    mass: opts.mass || 1,
    rest: opts.rest ?? 0.15,
    fric: opts.fric ?? 0.6,
    color: opts.color || '#c98f4e',
    label: opts.label || '',
    isStatic: !!opts.isStatic,
    grounded: false, // resting on the yard floor; joints treat it as an anchor
    sleeping: false,
    airTime: 0,
    startX: opts.x || 0, startY: opts.y || 0,
    startAngle: opts.angle || 0,
    userPlaced: !!opts.userPlaced,
    fuse: 0, // >0 means TNT counting down
    dead: false,
    flash: 0,
  };
  b.invMass = b.isStatic ? 0 : 1 / b.mass;
  if (b.shape === 'circle') {
    b.invI = b.isStatic ? 0 : 2 / (b.mass * b.r * b.r);
  } else {
    const i = (b.mass * (4 * b.hw * b.hw + 4 * b.hh * b.hh)) / 12;
    b.invI = b.isStatic ? 0 : 1 / i;
  }
  return b;
}

export function bodyCorners(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const pts = [
    [-b.hw, -b.hh], [b.hw, -b.hh], [b.hw, b.hh], [-b.hw, b.hh],
  ];
  return pts.map(([px, py]) => ({ x: b.x + px * c - py * s, y: b.y + px * s + py * c }));
}

function boxAxes(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  return [{ x: c, y: s }, { x: -s, y: c }];
}

function project(corners, ax) {
  let lo = Infinity, hi = -Infinity;
  for (const p of corners) {
    const d = p.x * ax.x + p.y * ax.y;
    if (d < lo) lo = d;
    if (d > hi) hi = d;
  }
  return { lo, hi };
}

function supportPoint(corners, dir) {
  let best = corners[0], bd = -Infinity;
  for (const p of corners) {
    const d = p.x * dir.x + p.y * dir.y;
    if (d > bd) { bd = d; best = p; }
  }
  return best;
}

// Resolve one contact: positional correction plus normal + friction impulse.
function resolveContact(a, b, nx, ny, px, py, pen, events) {
  const rax = px - a.x, ray = py - a.y;
  const rbx = px - b.x, rby = py - b.y;
  const rvx = (b.vx - b.va * rby) - (a.vx - a.va * ray);
  const rvy = (b.vy + b.va * rbx) - (a.vy + a.va * rax);
  const vn = rvx * nx + rvy * ny;
  const rnA = rax * ny - ray * nx;
  const rnB = rbx * ny - rby * nx;
  const effMass = a.invMass + b.invMass + a.invI * rnA * rnA + b.invI * rnB * rnB;
  if (effMass === 0) return;
  const rest = Math.max(a.rest, b.rest);
  let jn = -(vn + (vn < -60 ? -vn * rest : 0)) / effMass;
  if (jn < 0) jn = 0;
  const ix = jn * nx, iy = jn * ny;
  a.vx -= ix * a.invMass; a.vy -= iy * a.invMass; a.va -= a.invI * (rax * iy - ray * ix);
  b.vx += ix * b.invMass; b.vy += iy * b.invMass; b.va += b.invI * (rbx * iy - rby * ix);
  // Friction along the tangent, clamped by Coulomb's law.
  const tx = -ny, ty = nx;
  const vt = rvx * tx + rvy * ty;
  const mu = Math.sqrt(a.fric * b.fric);
  let jt = -vt / effMass;
  jt = clamp(jt, -jn * mu, jn * mu);
  a.vx -= jt * tx * a.invMass; a.vy -= jt * ty * a.invMass; a.va -= a.invI * (rax * (jt * ty) - ray * (jt * tx));
  b.vx += jt * tx * b.invMass; b.vy += jt * ty * b.invMass; b.va += b.invI * (rbx * (jt * ty) - rby * (jt * tx));
  // Positional correction, split by inverse mass.
  const totalInv = a.invMass + b.invMass;
  if (totalInv > 0) {
    const corr = Math.max(pen - 0.5, 0) * 0.6 / totalInv;
    a.x -= nx * corr * a.invMass; a.y -= ny * corr * a.invMass;
    b.x += nx * corr * b.invMass; b.y += ny * corr * b.invMass;
  }
  if (events && vn < -140) {
    events.push({ type: 'impact', x: px, y: py, power: Math.min(1, -vn / 700) });
  }
}

function collideCircleCircle(a, b, events) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const rr = a.r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr || d2 === 0) return;
  const d = Math.sqrt(d2);
  const nx = dx / d, ny = dy / d;
  resolveContact(a, b, nx, ny, a.x + nx * a.r, a.y + ny * a.r, rr - d, events);
}

function collideCircleBox(circle, box, events) {
  const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
  const dx = circle.x - box.x, dy = circle.y - box.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const qx = clamp(lx, -box.hw, box.hw), qy = clamp(ly, -box.hh, box.hh);
  let ddx = lx - qx, ddy = ly - qy;
  const inside = ddx === 0 && ddy === 0;
  if (inside) {
    // Centre inside the box: push out along the shallowest axis.
    const ox = box.hw - Math.abs(lx), oy = box.hh - Math.abs(ly);
    if (ox < oy) { ddx = lx > 0 ? ox : -ox; ddy = 0; }
    else { ddx = 0; ddy = ly > 0 ? oy : -oy; }
  }
  const d2 = ddx * ddx + ddy * ddy;
  if (d2 >= circle.r * circle.r) return;
  const d = Math.sqrt(d2) || 0.001;
  const lnx = ddx / d, lny = ddy / d;
  const wc = Math.cos(box.angle), ws = Math.sin(box.angle);
  const nx = lnx * wc - lny * ws, ny = lnx * ws + lny * wc;
  const px = box.x + (qx * wc - qy * ws), py = box.y + (qx * ws + qy * wc);
  if (inside) resolveContact(box, circle, -nx, -ny, px, py, circle.r + d, events);
  else resolveContact(circle, box, nx, ny, px, py, circle.r - d, events);
}

function collideBoxBox(a, b, events) {
  const ca = bodyCorners(a), cb = bodyCorners(b);
  const axes = [...boxAxes(a), ...boxAxes(b)];
  let minOverlap = Infinity, minAxis = null;
  for (const ax of axes) {
    const pa = project(ca, ax), pb = project(cb, ax);
    const overlap = Math.min(pa.hi, pb.hi) - Math.max(pa.lo, pb.lo);
    if (overlap <= 0) return;
    if (overlap < minOverlap) { minOverlap = overlap; minAxis = ax; }
  }
  let nx = minAxis.x, ny = minAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) { nx = -nx; ny = -ny; }
  const pa = supportPoint(ca, { x: nx, y: ny });
  const pb = supportPoint(cb, { x: -nx, y: -ny });
  const px = (pa.x + pb.x) / 2, py = (pa.y + pb.y) / 2;
  resolveContact(a, b, nx, ny, px, py, minOverlap, events);
}

export function collidePair(a, b, events) {
  if (a.isStatic && b.isStatic) return;
  if (a.shape === 'circle' && b.shape === 'circle') collideCircleCircle(a, b, events);
  else if (a.shape === 'circle') collideCircleBox(a, b, events);
  else if (b.shape === 'circle') collideCircleBox(b, a, events);
  else collideBoxBox(a, b, events);
}

// A joint pins two anchor points together. `breakAt` is the stretch ratio
// (or impulse proxy) that snaps it; 0 means unbreakable. Anchors are LOCAL
// to each body, so the rest length is measured between the anchors' world
// positions after rotating them by each body's angle.
export function makeJoint(a, b, ax, ay, bx, by, breakAt) {
  const ca = Math.cos(a.angle), sa = Math.sin(a.angle);
  const cb = Math.cos(b.angle), sb = Math.sin(b.angle);
  const wxa = a.x + ax * ca - ay * sa, wya = a.y + ax * sa + ay * ca;
  const wxb = b.x + bx * cb - by * sb, wyb = b.y + bx * sb + by * cb;
  return {
    a, b, ax, ay, bx, by,
    rest: Math.hypot(wxb - wxa, wyb - wya),
    breakAt: breakAt || 0,
    broken: false,
    strain: 0,
  };
}

function solveJoint(j, events) {
  if (j.broken) return;
  const a = j.a, b = j.b;
  const ca = Math.cos(a.angle), sa = Math.sin(a.angle);
  const cb = Math.cos(b.angle), sb = Math.sin(b.angle);
  const rax = j.ax * ca - j.ay * sa, ray = j.ax * sa + j.ay * ca;
  const rbx = j.bx * cb - j.by * sb, rby = j.bx * sb + j.by * cb;
  const pax = a.x + rax, pay = a.y + ray;
  const pbx = b.x + rbx, pby = b.y + rby;
  let dx = pbx - pax, dy = pby - pay;
  const dist = Math.hypot(dx, dy) || 0.0001;
  const nx = dx / dist, ny = dy / dist;
  // A body resting on the yard floor acts as an anchor in the joint: the
  // joint moves the free body, not the floor piece. Without this the joint
  // yanks light base planks up off the ground and the tower walks away.
  const ia = a.grounded ? 0 : a.invMass;
  const ib = b.grounded ? 0 : b.invMass;
  const iIa = a.grounded ? 0 : a.invI;
  const iIb = b.grounded ? 0 : b.invI;
  const totalInv = ia + ib;
  if (totalInv === 0) return;
  // Positional correction: pull the anchors back to their rest length.
  const diff = (dist - j.rest) / dist;
  const k = 0.5;
  a.x += dx * diff * k * (ia / totalInv);
  a.y += dy * diff * k * (ia / totalInv);
  b.x -= dx * diff * k * (ib / totalInv);
  b.y -= dy * diff * k * (ib / totalInv);
  // Velocity constraint along the joint axis: a rigid link, not a spring.
  // Cancelling the relative anchor velocity stops the link stretching and
  // keeps velocity from piling up while the position is held.
  const avx = a.vx - a.va * ray, avy = a.vy + a.va * rax;
  const bvx = b.vx - b.va * rby, bvy = b.vy + b.va * rbx;
  const rvx = bvx - avx, rvy = bvy - avy;
  const vn = rvx * nx + rvy * ny;
  const rnA = rax * ny - ray * nx;
  const rnB = rbx * ny - rby * nx;
  const effMass = ia + ib + iIa * rnA * rnA + iIb * rnB * rnB;
  if (effMass > 0) {
    const jn = -vn / effMass;
    const ix = jn * nx, iy = jn * ny;
    a.vx -= ix * ia; a.vy -= iy * ia; a.va -= iIa * (rax * iy - ray * ix);
    b.vx += ix * ib; b.vy += iy * ib; b.va += iIb * (rbx * iy - rby * ix);
  }
  j.strain = dist / Math.max(j.rest, 0.001);
  if (j.breakAt > 0 && j.strain > j.breakAt) {
    j.broken = true;
    events.push({ type: 'break', x: (pax + pbx) / 2, y: (pay + pby) / 2, power: 0.7 });
  }
}

// A weld locks the RELATIVE ANGLE of two bodies, like a bolted joint in a
// real structure. Distance joints alone make a hinge: a long beam bolted at
// one point still spins like a pencil on its end. The weld stops that spin;
// it snaps when the pair is twisted past `breakAt` radians, so a wrecking
// ball or a blast still tears structures apart. Wheels and balls never get
// one — they have to spin and roll.
export function makeWeld(a, b, breakAt) {
  return {
    a, b,
    restAngle: b.angle - a.angle,
    breakAt: breakAt || 0,
    broken: false,
    strain: 0,
  };
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function solveWeld(w, events) {
  if (w.broken) return;
  const a = w.a, b = w.b;
  const iIa = a.grounded ? 0 : a.invI;
  const iIb = b.grounded ? 0 : b.invI;
  const total = iIa + iIb;
  if (total === 0) return;
  const err = wrapAngle((b.angle - a.angle) - w.restAngle);
  const corr = err * 0.3;
  a.angle += corr * (iIa / total);
  b.angle -= corr * (iIb / total);
  // Damp the relative spin so the weld settles instead of oscillating.
  const rv = b.va - a.va;
  const damp = rv * 0.25;
  a.va += damp * (iIa / total);
  b.va -= damp * (iIb / total);
  w.strain = Math.abs(err);
  if (w.breakAt > 0 && Math.abs(err) > w.breakAt) {
    w.broken = true;
    events.push({ type: 'break', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, power: 0.8 });
  }
}

// One fixed physics step for the whole world object:
// { bodies, joints, gravity, wind, groundY, events, time }.
export function stepPhysics(world, dt) {
  const g = world.gravity;
  const wind = world.wind || 0;
  for (const b of world.bodies) {
    if (b.isStatic || b.dead) continue;
    b.vy += g * dt;
    b.vx += wind * dt;
    // Light parts catch the wind more; heavy ones barely notice it.
    b.vx += wind * dt * (b.mass < 1.2 ? 0.6 : 0.1);
    b.vx *= 0.999; b.vy *= 0.999; b.va *= 0.995;
    b.x += b.vx * dt; b.y += b.vy * dt;
    b.angle += b.va * dt;
    if (b.va > 12) b.va = 12;
    if (b.va < -12) b.va = -12;
  }
  // Joints first (ropes and bolts hold the shape), then collisions.
  for (let i = 0; i < 8; i++) {
    for (const j of world.joints) solveJoint(j, world.events);
    for (const w of world.welds || []) solveWeld(w, world.events);
  }
  const bodies = world.bodies;
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (a.dead) continue;
    for (let k = i + 1; k < bodies.length; k++) {
      const b = bodies[k];
      if (b.dead) continue;
      // Cheap broadphase: bounding circles.
      const rr = (a.shape === 'circle' ? a.r : Math.hypot(a.hw, a.hh))
        + (b.shape === 'circle' ? b.r : Math.hypot(b.hw, b.hh));
      const dx = b.x - a.x, dy = b.y - a.y;
      if (dx * dx + dy * dy > rr * rr) continue;
      collidePair(a, b, world.events);
    }
  }
  // Ground: a flat yard floor at groundY.
  for (const b of bodies) {
    if (b.isStatic || b.dead) continue;
    const bottom = b.shape === 'circle'
      ? b.y + b.r
      : Math.max(...bodyCorners(b).map((p) => p.y));
    b.grounded = bottom >= world.groundY - 2 && Math.abs(b.vy) < 120;
    if (bottom > world.groundY) {
      const pen = bottom - world.groundY;
      b.y -= pen;
      if (b.vy > 60 && world.events) {
        world.events.push({ type: 'impact', x: b.x, y: world.groundY, power: Math.min(1, b.vy / 900) });
      }
      if (b.vy > 0) b.vy = -b.vy * b.rest;
      b.vx *= 0.92;
      b.va *= 0.9;
    }
    // Yard walls keep everything in frame.
    const rad = b.shape === 'circle' ? b.r : Math.hypot(b.hw, b.hh);
    if (b.x < rad) { b.x = rad; if (b.vx < 0) b.vx = -b.vx * b.rest; }
    if (b.x > 1280 - rad) { b.x = 1280 - rad; if (b.vx > 0) b.vx = -b.vx * b.rest; }
    if (b.y < rad - 40) { b.y = rad - 40; if (b.vy < 0) b.vy = -b.vy * b.rest; }
  }
  world.time += dt;
}
