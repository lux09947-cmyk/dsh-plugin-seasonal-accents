// Unit tests for the Canvas 2D particle engine using a recorded mock context.
import test from 'node:test';
import assert from 'node:assert/strict';

import { BUILTIN_PRESETS, BUILTIN_SEASON_IDS } from '../dist/esm/presets.js';
import {
  BURST_THROTTLE_MS,
  MAX_AMBIENT_PARTICLES,
  MAX_BURST_PARTICLES,
  ParticleRenderer,
} from '../dist/esm/renderer.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function makeCanvas() {
  const state = {
    calls: 0,
    fills: 0,
    strokes: 0,
    radialGradients: 0,
    shadowBlurWrites: 0,
    clears: 0,
    transforms: [],
    styleProps: new Set(),
  };

  const makeGradient = () => ({
    addColorStop() {
      state.calls += 1;
    },
  });

  const target = {};
  const ctx = new Proxy(target, {
    get(t, prop) {
      if (typeof prop !== 'string') return Reflect.get(t, prop);
      if (prop in t) return t[prop];
      if (prop === 'createRadialGradient') {
        return () => {
          state.radialGradients += 1;
          state.calls += 1;
          return makeGradient();
        };
      }
      if (prop === 'createLinearGradient') {
        return () => {
          state.calls += 1;
          return makeGradient();
        };
      }
      return (...args) => {
        state.calls += 1;
        if (prop === 'fill') state.fills += 1;
        else if (prop === 'stroke') state.strokes += 1;
        else if (prop === 'clearRect') state.clears += 1;
        else if (prop === 'setTransform') state.transforms.push(args);
        return undefined;
      };
    },
    set(t, prop, value) {
      if (prop === 'shadowBlur') state.shadowBlurWrites += 1;
      t[prop] = value;
      state.styleProps.add(String(prop));
      state.calls += 1;
      return true;
    },
  });

  const canvas = {
    width: 300,
    height: 150,
    getContext(type) {
      return type === '2d' ? ctx : null;
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 800, height: 300 };
    },
  };

  return { canvas, state };
}

test('ambient counts follow density, cap at the maximum, and reset on preset changes', () => {
  const { canvas, state } = makeCanvas();
  const renderer = new ParticleRenderer(canvas);
  const spring = BUILTIN_PRESETS.spring;

  renderer.resize(800, 300, 3);
  assert.equal(renderer.getSize().width, 800);
  assert.equal(renderer.getSize().height, 300);
  assert.equal(canvas.width, 1600, 'dpr is clamped to 2');
  assert.equal(canvas.height, 600);
  assert.deepEqual(state.transforms.at(-1), [2, 0, 0, 2, 0, 0]);

  renderer.setPreset(spring, spring.palettes.light, 1);
  assert.equal(renderer.getAmbientCount(), 34);
  assert.ok(state.fills > 0, 'ambient particles are drawn');

  // Same preset object => reconcile in place rather than reseeding.
  renderer.setPreset(spring, spring.palettes.light, 0.5);
  assert.equal(renderer.getAmbientCount(), 17);
  renderer.setPreset(spring, spring.palettes.light, 0.25);
  assert.equal(renderer.getAmbientCount(), 9);
  renderer.setPreset(spring, spring.palettes.light, 4);
  assert.equal(renderer.getAmbientCount(), MAX_AMBIENT_PARTICLES);

  // Different preset resets bursts and reseeds.
  renderer.setPreset(BUILTIN_PRESETS.summer, BUILTIN_PRESETS.summer.palettes.dark, 1);
  assert.equal(renderer.getAmbientCount(), 24);
  assert.equal(renderer.getBurstCount(), 0);

  // Removing the preset empties everything and clears the canvas.
  renderer.setPreset(null, null, 1);
  assert.equal(renderer.getAmbientCount(), 0);
  assert.equal(renderer.getBurstCount(), 0);
  assert.equal(renderer.isRunning(), false);

  // Passing a palette with null preset also clears.
  renderer.setPreset(spring, spring.palettes.light, 1);
  renderer.setPreset(null, spring.palettes.light, 1);
  assert.equal(renderer.getAmbientCount(), 0);

  renderer.destroy();
});

test('resize clamps dpr, resizes the backing store and survives zero / invalid sizes', () => {
  const { canvas, state } = makeCanvas();
  const renderer = new ParticleRenderer(canvas);
  const winter = BUILTIN_PRESETS.winter;

  renderer.resize(480, 200, 1.5);
  renderer.setPreset(winter, winter.palettes.light, 1);
  assert.equal(canvas.width, 720);
  assert.equal(canvas.height, 300);

  renderer.resize(960, 400, 2);
  assert.equal(canvas.width, 1920);
  assert.equal(canvas.height, 800);
  assert.equal(renderer.getAmbientCount(), 38, 'particles survive a resize');

  renderer.resize(0, 0, 2);
  assert.equal(renderer.getSize().width, 0);
  assert.equal(canvas.width, 1, 'backing store never becomes 0-sized');
  assert.equal(canvas.height, 1);

  renderer.resize(Number.NaN, -20, -3);
  assert.equal(renderer.getSize().width, 0);
  assert.equal(renderer.getSize().height, 0);
  const last = state.transforms.at(-1);
  assert.deepEqual(last, [1, 0, 0, 1, 0, 0], 'invalid dpr falls back to 1');

  // A zero-sized renderer refuses to burst.
  assert.equal(renderer.triggerBurst(), false);
  renderer.destroy();
});

test('typing bursts are throttled (one per window), count-limited and hard-capped', async () => {
  const { canvas } = makeCanvas();
  const renderer = new ParticleRenderer(canvas);
  const spring = BUILTIN_PRESETS.spring;

  // Without a preset or valid size nothing may spawn.
  assert.equal(renderer.triggerBurst(), false);
  renderer.resize(800, 300, 1);
  assert.equal(renderer.triggerBurst(), false, 'no preset yet');
  renderer.setPreset(spring, spring.palettes.light, 1);

  // Default burst count at density 1 = round(9 * 1) = 9.
  assert.equal(renderer.triggerBurst(), true);
  assert.equal(renderer.getBurstCount(), 9);
  assert.equal(renderer.triggerBurst(), false, 'immediate second call is throttled');
  assert.equal(renderer.getBurstCount(), 9);

  await sleep(BURST_THROTTLE_MS + 25);
  assert.equal(renderer.triggerBurst(null, 7), true);
  assert.equal(renderer.getBurstCount(), 16);
  assert.equal(renderer.triggerBurst(null, 7), false);
  assert.equal(renderer.getBurstCount(), 16);

  await sleep(BURST_THROTTLE_MS + 25);
  assert.equal(renderer.triggerBurst(null, 999), true);
  assert.equal(renderer.getBurstCount(), MAX_BURST_PARTICLES, 'live burst particles are hard-capped at 60');

  await sleep(BURST_THROTTLE_MS + 25);
  assert.equal(renderer.triggerBurst(null, 10), false, 'at the cap, no more bursts spawn');
  assert.equal(renderer.getBurstCount(), MAX_BURST_PARTICLES);

  // Non-positive explicit counts are rejected.
  renderer.destroy();
  assert.equal(renderer.getBurstCount(), 0);

  renderer.setPreset(BUILTIN_PRESETS.autumn, BUILTIN_PRESETS.autumn.palettes.light, 1);
  assert.equal(renderer.triggerBurst(null, 0), false);
  assert.equal(renderer.triggerBurst(null, -5), false);
  assert.equal(renderer.getBurstCount(), 0);
  // After rejected calls (which must not stamp lastBurstAt) a valid burst still works.
  assert.equal(renderer.triggerBurst(null, 3), true);
  assert.equal(renderer.getBurstCount(), 3);
  renderer.destroy();
});

test('a burst accepts a DOMRect-like region and clamps counts from ambient density', async () => {
  const { canvas } = makeCanvas();
  const renderer = new ParticleRenderer(canvas);
  const summer = BUILTIN_PRESETS.summer;
  renderer.resize(800, 300, 1);
  renderer.setPreset(summer, summer.palettes.light, 0.25);
  // Default count respects the floor of 3 even at minimum density: round(9*0.25)=2 -> max(3,min(18,2))=3.
  assert.equal(renderer.triggerBurst({ left: 20, top: 10, width: 160, height: 20 }), true);
  assert.equal(renderer.getBurstCount(), 3);
  renderer.destroy();
});

test('start / stop drive requestAnimationFrame and frames update and draw', () => {
  const savedRaf = globalThis.requestAnimationFrame;
  const savedCancel = globalThis.cancelAnimationFrame;
  try {
    globalThis.requestAnimationFrame = undefined;
    globalThis.cancelAnimationFrame = undefined;

    const { canvas, state } = makeCanvas();
    const renderer = new ParticleRenderer(canvas);
    renderer.start();
    assert.equal(renderer.isRunning(), false, 'no rAF => start is a no-op');

    let nextId = 0;
    const pending = new Map();
    globalThis.requestAnimationFrame = (cb) => {
      const id = ++nextId;
      pending.set(id, cb);
      return id;
    };
    globalThis.cancelAnimationFrame = (id) => {
      pending.delete(id);
    };

    renderer.start();
    assert.equal(renderer.isRunning(), false, 'no preset or size => no loop');

    renderer.resize(640, 220, 1);
    renderer.setPreset(BUILTIN_PRESETS.spring, BUILTIN_PRESETS.spring.palettes.dark, 1);
    renderer.start();
    assert.equal(renderer.isRunning(), true);
    assert.equal(pending.size, 1);
    renderer.start();
    assert.equal(pending.size, 1, 'start is idempotent while running');

    // First frame establishes the timestamp (dt = 0) and still draws / re-schedules.
    const flushFrame = (time) => {
      const entry = pending.entries().next().value;
      assert.ok(entry, 'a frame callback must be pending');
      pending.delete(entry[0]);
      entry[1](time);
    };
    const fillsBefore = state.fills;
    flushFrame(100);
    assert.ok(state.fills > fillsBefore, 'frames draw particles');
    assert.equal(pending.size, 1);

    // Subsequent frames advance particles and keep scheduling.
    flushFrame(116);
    flushFrame(150);
    assert.equal(pending.size, 1);
    assert.equal(renderer.getAmbientCount(), 34);

    renderer.stop();
    assert.equal(renderer.isRunning(), false);
    assert.equal(pending.size, 0, 'stop cancels the pending frame');

    renderer.start();
    assert.equal(renderer.isRunning(), true);
    assert.equal(pending.size, 1);
    renderer.destroy();
    assert.equal(pending.size, 0, 'destroy stops the loop');
    assert.equal(renderer.isRunning(), false);
  } finally {
    if (savedRaf === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = savedRaf;
    if (savedCancel === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = savedCancel;
  }
});

test('every preset and theme draws through Canvas 2D without shadowBlur; fireflies use radial gradients', () => {
  for (const id of BUILTIN_SEASON_IDS) {
    for (const theme of ['light', 'dark']) {
      const { canvas, state } = makeCanvas();
      const renderer = new ParticleRenderer(canvas);
      const preset = BUILTIN_PRESETS[id];
      renderer.resize(480, 220, 1);
      renderer.setPreset(preset, preset.palettes[theme], 1);

      const callsBefore = state.calls;
      renderer.resize(640, 240, 1); // forces a full redraw
      assert.ok(state.calls > callsBefore, `${id}/${theme} should draw`);
      assert.equal(state.shadowBlurWrites, 0, 'no canvas shadowBlur is ever used');
      assert.equal(state.fills > 0 || state.strokes > 0, true);
      assert.equal(renderer.getAmbientCount(), preset.defaultCount);

      if (id === 'summer') {
        assert.ok(state.radialGradients >= preset.defaultCount, 'each firefly glow is a radial gradient');
      } else {
        assert.equal(state.radialGradients, 0, `${id} does not allocate radial gradients`);
      }
      renderer.destroy();
    }
  }
});

test('a burst on the summer firefly preset draws luminous gradients once it fades in', () => {
  const savedRaf = globalThis.requestAnimationFrame;
  const savedCancel = globalThis.cancelAnimationFrame;
  try {
    let nextId = 0;
    const pending = new Map();
    globalThis.requestAnimationFrame = (cb) => {
      const id = ++nextId;
      pending.set(id, cb);
      return id;
    };
    globalThis.cancelAnimationFrame = (id) => {
      pending.delete(id);
    };

    const { canvas, state } = makeCanvas();
    const renderer = new ParticleRenderer(canvas);
    renderer.resize(400, 200, 1);
    renderer.setPreset(BUILTIN_PRESETS.summer, BUILTIN_PRESETS.summer.palettes.dark, 1);
    const gradientsBefore = state.radialGradients; // 24 ambient fireflies
    assert.equal(renderer.triggerBurst(null, 4), true);
    assert.equal(renderer.getBurstCount(), 4);

    renderer.start();
    const flushFrame = (time) => {
      const entry = pending.entries().next().value;
      assert.ok(entry, 'a frame callback must be pending');
      pending.delete(entry[0]);
      entry[1](time);
    };
    // First frame only establishes the baseline (dt = 0): freshly spawned bursts are still fading in.
    flushFrame(100);
    assert.equal(state.radialGradients, gradientsBefore + 24, 'ambient glow drawn, burst fade-in not visible yet');
    // Second frame advances 50 ms: the four burst fireflies now draw too.
    flushFrame(150);
    assert.equal(state.radialGradients, gradientsBefore + 24 + (24 + 4));
    renderer.destroy();
  } finally {
    if (savedRaf === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = savedRaf;
    if (savedCancel === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = savedCancel;
  }
});
