// main.js — Wreckyard's entry point: the loop, the title/build/smash/result
// flow, and the deterministic ?shot= scenes used for the screenshots.

import { createWorld, updateWorld, STEP } from './world.js';
import { render } from './render.js';
import { attachInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('yard');
const ctx = canvas.getContext('2d');
const world = createWorld(20261129);
const audio = createAudio();
const mouse = attachInput(canvas, world, audio);

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

if (shot) {
  // Screenshot mode: stage one deterministic scene, draw it once, and tell
  // the screenshot driver the frame is ready. No loop, no audio.
  const staged = stageShot(shot, world);
  world.mode = staged.screen === 'result' ? 'result' : staged.screen === 'smash' ? 'smash' : 'build';
  render(ctx, world, mouse);
  document.title = `Wreckyard — shot ${shot} — score ${staged.best}`;
  window.__shotReady = true;
  window.__shotScore = staged.best;
} else {
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (world.mode !== 'title') {
      acc += dt;
      while (acc >= STEP) {
        updateWorld(world, STEP);
        acc -= STEP;
      }
      // Sounds come from the events the world drained this step.
      audio.playEvents(world.lastEvents);
    }
    render(ctx, world, mouse);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
