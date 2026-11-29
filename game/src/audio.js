// audio.js — every sound in Wreckyard is synthesised live with WebAudio:
// thuds, cracks, booms, clicks and creaks. No audio files, no network.

export function createAudio() {
  let ctx = null;
  let master = null;
  let unlocked = false;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function noiseBuffer(seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function burst(dur, filterFreq, gainVal, type) {
    if (!ensure()) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(dur);
    const filter = ctx.createBiquadFilter();
    filter.type = type || 'lowpass';
    filter.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainVal, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    src.connect(filter); filter.connect(g); g.connect(master);
    src.start(); src.stop(ctx.currentTime + dur);
  }

  function tone(freq, dur, gainVal, slideTo, type) {
    if (!ensure()) return;
    const osc = ctx.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainVal, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(g); g.connect(master);
    osc.start(); osc.stop(ctx.currentTime + dur);
  }

  return {
    unlock() {
      if (unlocked) return;
      unlocked = true;
      if (ensure()) tone(520, 0.08, 0.12, 780, 'triangle');
    },
    click() { tone(880, 0.06, 0.15, 660, 'triangle'); },
    place() { tone(220, 0.09, 0.25, 140, 'square'); burst(0.08, 900, 0.12); },
    deny() { tone(160, 0.18, 0.2, 110, 'sawtooth'); },
    drop() { tone(300, 0.12, 0.15, 520, 'sine'); },
    fuse() { burst(0.5, 6000, 0.12, 'highpass'); tone(1200, 0.4, 0.06, 2400, 'sine'); },
    flip() { tone(300, 0.3, 0.2, 900, 'sine'); tone(900, 0.3, 0.12, 300, 'sine'); },
    // Called every frame with the drained event list.
    playEvents(events) {
      if (!ctx || !unlocked) return;
      for (const e of events) {
        if (e.type === 'impact' && e.power > 0.4) {
          burst(0.12, 500 + e.power * 800, 0.25 * e.power);
          tone(90, 0.1, 0.2 * e.power, 55, 'sine');
        } else if (e.type === 'break') {
          burst(0.18, 2400, 0.3, 'bandpass');
          tone(180, 0.12, 0.15, 90, 'square');
        } else if (e.type === 'boom') {
          burst(0.9, 300, 0.9);
          burst(0.5, 1200, 0.5);
          tone(60, 0.8, 0.7, 28, 'sine');
        } else if (e.type === 'score') {
          tone(523, 0.15, 0.2, null, 'triangle');
          setTimeout(() => tone(659, 0.15, 0.2, null, 'triangle'), 120);
          setTimeout(() => tone(784, 0.3, 0.25, null, 'triangle'), 240);
        }
      }
    },
  };
}
