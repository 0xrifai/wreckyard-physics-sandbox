// input.js — mouse and keyboard for the yard. Build mode places parts with
// a drag-to-rotate ghost; Smash mode drives the crane trolley, drops anvils
// and clicks TNT to light it. Keys switch parts and yard powers.

import { PART_KEYS, partByKey, spawnPart, boltToNeighbours, dropAnvil } from './parts.js';
import { toolbarHit } from './render.js';
import { showMessage, demolish, flipGravity, cycleWind, resetWorld } from './world.js';

export function createMouse() {
  return { x: 640, y: 300, angle: 0, down: false, inCanvas: false, dragStart: null };
}

export function attachInput(canvas, world, audio) {
  const mouse = createMouse();

  function canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  function placePart() {
    const part = partByKey(world.selectedPart);
    if (world.spent + part.cost > world.budget) {
      showMessage(world, `Out of budget! ${part.name} costs $${part.cost}`);
      audio.deny();
      return;
    }
    const bodies = spawnPart(world, world.selectedPart, mouse.x, mouse.y, mouse.angle);
    world.spent += part.cost;
    world.score.placed += bodies.filter((b) => b.userPlaced).length;
    for (const b of bodies) {
      if (b.userPlaced && b.kind !== 'rope') boltToNeighbours(world, b);
    }
    audio.place();
    mouse.angle = 0;
  }

  function smashClick(pos) {
    // Clicking a TNT crate lights its fuse.
    for (const b of world.bodies) {
      if (b.kind !== 'tnt' || b.dead || b.fuse !== 0) continue;
      const dx = pos.x - b.x, dy = pos.y - b.y;
      if (Math.abs(dx) < 26 && Math.abs(dy) < 26) {
        b.fuse = 0.5;
        audio.fuse();
        showMessage(world, 'Fuse lit!');
        return true;
      }
    }
    return false;
  }

  canvas.addEventListener('mousemove', (e) => {
    const pos = canvasPos(e);
    mouse.x = pos.x; mouse.y = pos.y; mouse.inCanvas = true;
    if (mouse.down && mouse.dragStart && world.mode === 'build') {
      mouse.angle = Math.atan2(pos.y - mouse.dragStart.y, pos.x - mouse.dragStart.x);
      if (Math.abs(pos.x - mouse.dragStart.x) < 6 && Math.abs(pos.y - mouse.dragStart.y) < 6) mouse.angle = 0;
    }
    if (world.mode === 'smash') {
      world.crane.trolleyTarget = Math.max(60, Math.min(1220, pos.x));
    }
  });

  canvas.addEventListener('mouseleave', () => { mouse.inCanvas = false; });

  canvas.addEventListener('mousedown', (e) => {
    const pos = canvasPos(e);
    mouse.x = pos.x; mouse.y = pos.y; mouse.down = true;
    mouse.dragStart = { x: pos.x, y: pos.y };
    audio.unlock();
    if (world.mode === 'title') {
      world.mode = 'build';
      world.startedAt = world.time;
      showMessage(world, 'Build mode — pick a part and click to place it');
      return;
    }
    if (world.mode === 'result') return;
    const hit = toolbarHit(pos.x, pos.y);
    if (hit) {
      world.selectedPart = hit;
      world.mode = 'build';
      audio.click();
      return;
    }
    if (world.mode === 'build') {
      if (pos.y > 640) return; // below the toolbar line is the floor, not the yard
      placePart();
    } else if (world.mode === 'smash') {
      if (!smashClick(pos)) {
        dropAnvil(world, pos.x);
        audio.drop();
      }
    }
  });

  canvas.addEventListener('mouseup', () => { mouse.down = false; mouse.dragStart = null; });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    mouse.angle += (e.deltaY > 0 ? 1 : -1) * Math.PI / 12;
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k >= '1' && k <= '6') {
      world.selectedPart = PART_KEYS[Number(k) - 1];
      if (world.mode === 'smash' || world.mode === 'result') world.mode = 'build';
      audio.click();
      return;
    }
    if (k === 'b') {
      if (world.mode === 'build') { world.mode = 'smash'; showMessage(world, 'SMASH mode — drag the crane, click to drop anvils'); }
      else if (world.mode === 'smash') { world.mode = 'build'; showMessage(world, 'Build mode'); }
      else if (world.mode === 'result') { world.mode = 'smash'; }
      audio.click();
    } else if (k === ' ') {
      e.preventDefault();
      let lit = 0;
      for (const b of world.bodies) {
        if (b.kind === 'tnt' && !b.dead && b.fuse === 0) { b.fuse = 0.4 + lit * 0.08; lit++; }
      }
      if (lit > 0) { audio.fuse(); showMessage(world, `Lit ${lit} fuse${lit > 1 ? 's' : ''}!`); }
    } else if (k === 'g') { flipGravity(world); audio.flip(); }
    else if (k === 'w') { cycleWind(world); audio.click(); }
    else if (k === 's') {
      world.slowMo = !world.slowMo;
      showMessage(world, world.slowMo ? 'Slow motion on' : 'Slow motion off');
    } else if (k === 'r') {
      resetWorld(world, 1337);
      world.mode = 'build';
      showMessage(world, 'Fresh yard — build something new');
    } else if (k === 't') { world.mode = 'title'; }
    else if (k === 'enter') {
      if (world.mode === 'build' || world.mode === 'smash') demolish(world);
    } else if (k === 'arrowleft' || k === 'a') {
      world.crane.trolleyTarget = Math.max(60, world.crane.trolleyTarget - 90);
    } else if (k === 'arrowright' || k === 'd') {
      world.crane.trolleyTarget = Math.min(1220, world.crane.trolleyTarget + 90);
    }
  });

  return mouse;
}
