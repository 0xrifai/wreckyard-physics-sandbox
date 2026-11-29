// render.js — everything the player sees, drawn on one canvas: the sky and
// yard, the crane, every body with its own material look, dust and fire,
// the build toolbar, the score bar, the title screen and the result panel.

import { PARTS } from './parts.js';
import { GROUND_Y } from './world.js';

export const W = 1280, H = 720;
const TOOLBAR_Y = 668;
const TOOLBAR_H = 44;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSky(ctx, world) {
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  if (world.gravityFlipped) {
    sky.addColorStop(0, '#2c1e4a'); sky.addColorStop(1, '#7a4a8f');
  } else {
    sky.addColorStop(0, '#6fb1e0'); sky.addColorStop(0.6, '#a8d0ea'); sky.addColorStop(1, '#d9ecf7');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, GROUND_Y);
  // Distant skyline: warehouses and a water tower, drawn flat behind the yard.
  ctx.fillStyle = 'rgba(90,110,135,0.35)';
  const skyline = [[40, 180, 90], [150, 130, 70], [240, 200, 110], [1010, 150, 90], [1120, 210, 110]];
  for (const [x, h, w] of skyline) ctx.fillRect(x, GROUND_Y - h, w, h);
  ctx.fillStyle = 'rgba(90,110,135,0.3)';
  ctx.fillRect(880, GROUND_Y - 260, 70, 260);
  ctx.beginPath(); ctx.ellipse(915, GROUND_Y - 265, 48, 22, 0, 0, Math.PI * 2); ctx.fill();
  // Drifting clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 4; i++) {
    const cx = ((world.time * 6 + i * 340) % 1400) - 60;
    const cy = 70 + i * 46;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 52, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 34, cy + 6, 36, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Wind streaks.
  if (world.windLevel !== 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    const dir = world.windLevel;
    for (let i = 0; i < 6; i++) {
      const y = 120 + i * 78;
      const x = ((world.time * 260 * dir + i * 230) % 1500 + 1500) % 1500 - 110;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 70 * dir, y); ctx.stroke();
    }
  }
}

function drawGround(ctx) {
  ctx.fillStyle = '#5d4a33';
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.fillStyle = '#6b563d';
  ctx.fillRect(0, GROUND_Y, W, 6);
  // Hazard stripes along the floor edge.
  for (let x = 0; x < W; x += 48) {
    ctx.fillStyle = (x / 48) % 2 === 0 ? '#e8a13a' : '#22252b';
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y + 10); ctx.lineTo(x + 24, GROUND_Y + 10);
    ctx.lineTo(x + 14, GROUND_Y + 26); ctx.lineTo(x - 10, GROUND_Y + 26);
    ctx.closePath(); ctx.fill();
  }
  // Yard markings and a chalk height ruler on the left wall.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(0, GROUND_Y + 40, W, 2);
  ctx.fillStyle = '#e8e8e8';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'left';
  for (let h = 100; h <= 500; h += 100) {
    const y = GROUND_Y - h;
    ctx.fillRect(8, y, 18, 2);
    ctx.fillText(`${h}px`, 30, y + 4);
  }
}

function drawBody(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  if (b.shape === 'circle') {
    const r = b.r;
    if (b.kind === 'wheel') {
      ctx.fillStyle = '#2f3542'; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#57606f'; ctx.beginPath(); ctx.arc(0, 0, r - 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8a13a'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#dfe4ea'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(r - 6, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-(r - 6) * 0.7, (r - 6) * 0.7); ctx.stroke();
    } else if (b.kind === 'wreckball') {
      ctx.fillStyle = '#23272e'; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3d4450'; ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.35, r * 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8a13a'; ctx.font = `bold ${r}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 1);
    } else if (b.kind === 'rope') {
      ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    } else if (b.kind === 'chain') {
      ctx.fillStyle = '#2b2b2b'; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#777'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, r - 1.5, 0, Math.PI * 2); ctx.stroke();
    } else if (b.kind === 'anchor') {
      ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.35, r * 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, r - 1, 0, Math.PI * 2); ctx.stroke();
    }
  } else {
    const w = b.hw * 2, h = b.hh * 2;
    if (b.kind === 'beam') {
      ctx.fillStyle = '#7d8a99'; ctx.fillRect(-b.hw, -b.hh, w, h);
      ctx.fillStyle = '#5f6b7a'; ctx.fillRect(-b.hw, -b.hh, w, 3);
      ctx.fillStyle = '#97a5b5'; ctx.fillRect(-b.hw, b.hh - 3, w, 3);
      ctx.fillStyle = '#2f3542';
      for (const bx of [-b.hw + 8, b.hw - 8]) { ctx.beginPath(); ctx.arc(bx, 0, 3, 0, Math.PI * 2); ctx.fill(); }
    } else if (b.kind === 'plank') {
      ctx.fillStyle = '#c98f4e'; ctx.fillRect(-b.hw, -b.hh, w, h);
      ctx.strokeStyle = '#8a5a28'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-b.hw + 6, -b.hh + 2); ctx.lineTo(b.hw - 6, -b.hh + 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-b.hw + 6, b.hh - 2); ctx.lineTo(b.hw - 6, b.hh - 2); ctx.stroke();
      ctx.fillStyle = '#8a5a28';
      for (const bx of [-b.hw + 8, b.hw - 8]) { ctx.beginPath(); ctx.arc(bx, 0, 2, 0, Math.PI * 2); ctx.fill(); }
    } else if (b.kind === 'tnt') {
      const flash = b.fuse > 0 && Math.floor(b.fuse * 12) % 2 === 0;
      ctx.fillStyle = flash ? '#ff5e4d' : '#c0392b';
      ctx.fillRect(-b.hw, -b.hh, w, h);
      ctx.fillStyle = '#f5f0e6'; ctx.fillRect(-b.hw, -4, w, 8);
      ctx.fillStyle = '#1a1a1a'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('TNT', 0, 0);
      ctx.strokeStyle = '#7b1e14'; ctx.lineWidth = 2; ctx.strokeRect(-b.hw, -b.hh, w, h);
    } else if (b.kind === 'anvil') {
      ctx.fillStyle = '#4a4a55'; ctx.fillRect(-b.hw, -b.hh, w, h);
      ctx.fillStyle = '#6a6a78'; ctx.fillRect(-b.hw - 4, -b.hh - 4, w + 8, 6);
      ctx.fillStyle = '#33333d'; ctx.fillRect(-b.hw + 6, b.hh - 2, w - 12, 4);
    } else if (b.kind === 'gantry') {
      ctx.fillStyle = '#e8a13a'; ctx.fillRect(-b.hw, -b.hh, w, h);
      ctx.fillStyle = '#22252b';
      for (let x = -b.hw + 10; x < b.hw; x += 40) ctx.fillRect(x, -b.hh, 8, h);
    } else {
      ctx.fillStyle = b.color; ctx.fillRect(-b.hw, -b.hh, w, h);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(-b.hw, -b.hh, w, h);
  }
  ctx.restore();
}

function drawJoints(ctx, world) {
  ctx.strokeStyle = '#3d2c17';
  ctx.lineWidth = 2;
  for (const j of world.joints) {
    if (j.broken) continue;
    const a = j.a, b = j.b;
    if (a.kind === 'chain' || b.kind === 'chain') continue;
    if (a.kind === 'rope' || b.kind === 'rope') {
      ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.strokeStyle = '#3d2c17'; ctx.lineWidth = 2;
    } else {
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  // The crane chain, drawn as one cable.
  const c = world.crane;
  if (c && c.links.length > 0) {
    ctx.strokeStyle = '#1c1c1c'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(c.trolleyX, 56);
    for (const link of c.links) ctx.lineTo(link.x, link.y);
    ctx.lineTo(c.ball.x, c.ball.y);
    ctx.stroke();
  }
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawToolbar(ctx, world) {
  ctx.fillStyle = 'rgba(13,20,28,0.92)';
  ctx.fillRect(0, TOOLBAR_Y, W, TOOLBAR_H);
  ctx.fillStyle = '#e8a13a';
  ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const modeLabel = world.mode === 'build' ? 'BUILD' : world.mode === 'smash' ? 'SMASH' : world.mode.toUpperCase();
  ctx.fillText(`WRECKYARD  •  ${modeLabel} MODE`, 14, TOOLBAR_Y + 22);
  let x = 200;
  PARTS.forEach((part, i) => {
    const w = 104;
    const sel = world.selectedPart === part.key && world.mode === 'build';
    ctx.fillStyle = sel ? '#e8a13a' : '#2a3644';
    roundRect(ctx, x, TOOLBAR_Y + 6, w, 32, 6); ctx.fill();
    ctx.fillStyle = sel ? '#1a1a1a' : '#e8e8e8';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(`${i + 1} ${part.name}  $${part.cost}`, x + 10, TOOLBAR_Y + 23);
    x += w + 5;
  });
  // Smash tools on the right.
  const tools = '[B] Smash  [Space] Boom  [G] Gravity  [W] Wind';
  ctx.fillStyle = '#9fb4c6'; ctx.font = '12px sans-serif'; ctx.textAlign = 'right';
  ctx.fillText(tools, W - 14, TOOLBAR_Y + 22);
  ctx.textAlign = 'left';
}

function drawHud(ctx, world) {
  // Top bar: budget, score, collapse meter, contracts.
  ctx.fillStyle = 'rgba(13,20,28,0.85)';
  ctx.fillRect(0, 0, W, 34);
  ctx.fillStyle = '#e8e8e8'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(`Budget $${Math.max(0, world.budget - world.spent)} / $${world.budget}`, 14, 18);
  ctx.fillText(`Score ${world.score.total}`, 210, 18);
  ctx.fillText(`Collapse ${world.score.collapsePct}%`, 330, 18);
  ctx.fillText(`Tallest ${Math.round(world.score.tallestTower)}px`, 470, 18);
  ctx.fillText(`Air ${world.score.bestAirTime.toFixed(1)}s`, 610, 18);
  ctx.fillText(`Chain x${world.score.bestChain}`, 700, 18);
  // Contracts as little check boxes.
  let cx = 800;
  ctx.font = '12px sans-serif';
  for (const c of world.contracts) {
    ctx.fillStyle = c.done ? '#7fd67f' : '#9fb4c6';
    ctx.fillText(c.done ? `✓ ${c.text}` : `○ ${c.text}`, cx, 18);
    cx += 158;
  }
  // Collapse meter under the bar.
  ctx.fillStyle = '#22252b'; ctx.fillRect(330, 30, 120, 4);
  ctx.fillStyle = world.score.collapsePct >= 80 ? '#7fd67f' : '#e8a13a';
  ctx.fillRect(330, 30, 120 * world.score.collapsePct / 100, 4);
  // Wind / gravity indicators.
  if (world.gravityFlipped) {
    ctx.fillStyle = '#ff9de2'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'right';
    ctx.fillText('GRAVITY ↑ FLIPPED', W - 14, 52);
  }
  if (world.windLevel !== 0) {
    ctx.fillStyle = '#cfe8ff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(world.windLevel > 0 ? 'WIND →→→' : 'WIND ←←←', W - 14, 72);
  }
  ctx.textAlign = 'left';
  // Transient message.
  if (world.messageTimer > 0) {
    ctx.globalAlpha = Math.min(1, world.messageTimer);
    ctx.fillStyle = '#1a1a1a';
    const mw = ctx.measureText(world.message).width + 28;
    roundRect(ctx, (W - mw) / 2, 84, mw, 34, 8); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(world.message, W / 2, 102);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }
}

function drawGhost(ctx, world, mouse) {
  if (world.mode !== 'build' || !mouse.inCanvas) return;
  const part = PARTS.find((p) => p.key === world.selectedPart);
  if (!part) return;
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.translate(mouse.x, mouse.y);
  ctx.rotate(mouse.angle);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#e8a13a'; ctx.lineWidth = 2;
  if (part.key === 'beam') ctx.strokeRect(-70, -7, 140, 14);
  else if (part.key === 'plank') ctx.strokeRect(-52, -6, 104, 12);
  else if (part.key === 'wheel') { ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.stroke(); }
  else if (part.key === 'rope') { ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill(); ctx.fillText('rope hangs from here', 12, 4); }
  else if (part.key === 'tnt') ctx.strokeRect(-16, -16, 32, 32);
  else if (part.key === 'ball') { ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
  // Rotation hint.
  ctx.fillStyle = 'rgba(13,20,28,0.8)';
  ctx.font = '12px sans-serif';
  ctx.fillText('Click to place • drag to rotate • wheel rotates', mouse.x + 14, mouse.y - 14);
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(10,16,24,0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8a13a';
  ctx.font = 'bold 84px sans-serif';
  ctx.fillText('WRECKYARD', W / 2, 210);
  ctx.fillStyle = '#f5f0e6';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('Build It, Break It', W / 2, 262);
  ctx.font = '17px sans-serif';
  ctx.fillStyle = '#cfe0ee';
  const lines = [
    'Build towers, carts and contraptions from beams, planks, wheels, rope and TNT.',
    'Then smash them: swing the wrecking-ball crane, drop anvils, flip gravity,',
    'light the fuse — and let the yard score your demolition.',
    '',
    '1–6 pick a part  •  Click to place, drag to rotate  •  B switches to SMASH mode',
    'Space detonates TNT  •  G flips gravity  •  W changes the wind  •  S slow motion',
    '',
    'CLICK TO START BUILDING',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 320 + i * 28));
  ctx.textAlign = 'left';
}

function drawResult(ctx, world) {
  ctx.fillStyle = 'rgba(10,16,24,0.66)';
  ctx.fillRect(0, 0, W, H);
  const pw = 560, ph = 380, px = (W - pw) / 2, py = 130;
  ctx.fillStyle = '#f5f0e6';
  roundRect(ctx, px, py, pw, ph, 14); ctx.fill();
  ctx.fillStyle = '#1a1a1a'; ctx.textAlign = 'center';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('DEMOLITION REPORT', W / 2, py + 52);
  ctx.font = '18px sans-serif';
  const s = world.score;
  const rows = [
    [`Collapse`, `${s.collapsePct}%  (+${s.collapsePct * 6})`],
    [`Tallest tower stood`, `${Math.round(s.tallestTower)} px`],
    [`Best airtime`, `${s.bestAirTime.toFixed(1)} s`],
    [`Best TNT chain`, `x${s.bestChain}`],
    [`Contracts cleared`, `${world.contracts.filter((c) => c.done).length} / 3  (+${world.contracts.filter((c) => c.done).length * 150})`],
  ];
  rows.forEach(([label, value], i) => {
    ctx.textAlign = 'left'; ctx.fillText(label, px + 40, py + 104 + i * 34);
    ctx.textAlign = 'right'; ctx.fillText(value, px + pw - 40, py + 104 + i * 34);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = '#c0392b'; ctx.font = 'bold 40px sans-serif';
  ctx.fillText(`SCORE  ${s.total}`, W / 2, py + 300);
  ctx.fillStyle = '#333'; ctx.font = '16px sans-serif';
  ctx.fillText('Press R to rebuild the yard, or B to keep smashing', W / 2, py + 344);
  ctx.textAlign = 'left';
}

export function render(ctx, world, mouse) {
  ctx.save();
  if (world.shake > 0.5) {
    ctx.translate((world.rng() - 0.5) * world.shake, (world.rng() - 0.5) * world.shake);
  }
  drawSky(ctx, world);
  drawGround(ctx);
  drawJoints(ctx, world);
  for (const b of world.bodies) {
    if (b.dead || b.kind === 'gantry') continue;
    drawBody(ctx, b);
  }
  // Gantry drawn last so the crane sits above the chain.
  const gantry = world.bodies.find((b) => b.kind === 'gantry');
  if (gantry) drawBody(ctx, gantry);
  drawParticles(ctx, world);
  ctx.restore();
  drawGhost(ctx, world, mouse);
  drawHud(ctx, world);
  drawToolbar(ctx, world);
  if (world.mode === 'title') drawTitle(ctx, world);
  if (world.mode === 'result') drawResult(ctx, world);
}

// Toolbar hit-testing, shared by input handling and the autopilot.
export function toolbarHit(x, y) {
  if (y < TOOLBAR_Y || y > TOOLBAR_Y + TOOLBAR_H) return null;
  let tx = 200;
  for (let i = 0; i < PARTS.length; i++) {
    if (x >= tx && x <= tx + 104) return PARTS[i].key;
    tx += 109;
  }
  return null;
}

export { TOOLBAR_Y };
