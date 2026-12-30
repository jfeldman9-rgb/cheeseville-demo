// Run: node --test tests/*.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Quality, rhythm } from '../src/quality.js';

const run = (q, secs, ms) => { let i = 0, t = 0, changes = 0; while (t < secs) { const f = (typeof ms === 'function' ? ms(i++) : ms) / 1000; if (q.frame(f)) changes++; t += f; } return changes; };
const jitter = i => i % 2 ? 16.7 : 33.4;

test('a steady 33 ms frame (Low Power Mode) keeps full quality', () => {
  const q = new Quality(2);
  assert.equal(run(q, 180, i => 33.3 + (i % 3 - 1) * 1.2), 0);
  assert.deepEqual(q.now, { ratio: 2, shadows: true }); assert.equal(q.fps, 30);
});

test('60 fps, 120 fps and the odd dropped frame keep full quality', () => {
  for (const ms of [16.7, 8.3, i => i % 12 ? 16.7 : 33.4]) { const q = new Quality(2); assert.equal(run(q, 60, ms), 0); assert.equal(q.now.ratio, 2); }
});

test('uneven or slow frames cost sharpness first, shadows last', () => {
  const q = new Quality(2);
  run(q, 3.5, jitter); assert.equal(q.now.ratio, 1.65); assert.ok(q.now.shadows);
  run(q, 60, 45); assert.deepEqual(q.now, { ratio: 1, shadows: false });
});

test('quality comes back one step for every ten smooth seconds, all the way to full', () => {
  for (const ms of [16.7, 33.3]) {
    const q = new Quality(2); run(q, 60, 45); assert.equal(q.at, q.levels.length - 1);
    run(q, 9, ms); assert.equal(q.at, q.levels.length - 1, 'not before ten seconds');
    run(q, 3, ms); assert.equal(q.at, q.levels.length - 2); assert.ok(q.now.shadows, 'shadows return first');
    run(q, 45, ms); assert.deepEqual(q.now, { ratio: 2, shadows: true });
  }
});

test('a step up that hurts is not retried straight away', () => {
  const q = new Quality(2); let changes = 0, t = 0, i = 0;
  // This phone manages 60 fps at 1.65 and stutters at 2.
  while (t < 300) { const f = (q.now.ratio > 1.7 ? jitter(i++) : 16.7) / 1000; if (q.frame(f)) changes++; t += f; }
  assert.ok(changes <= 11, `changed ${changes} times in five minutes`);
});

test('an even 30 after running at 60 is tested once: a heavy scene keeps the lower step, Low Power Mode gets its picture back', () => {
  const heavy = new Quality(2); run(heavy, 10, 16.7);
  let t = 0; while (t < 12) { const f = heavy.now.ratio > 1.7 ? 0.0333 : 0.0167; heavy.frame(f); t += f; }
  assert.equal(heavy.now.ratio, 1.65);
  const saver = new Quality(2); run(saver, 10, 16.7); run(saver, 60, 33.3);
  assert.equal(saver.now.ratio, 2); assert.equal(run(saver, 60, 33.3), 0);
});

test('one long hiccup is ignored, and rhythm() names each case', () => {
  const q = new Quality(2); for (let i = 0; i < 20; i++) { q.frame(0.9); q.frame(0.0167); } assert.equal(q.at, 0);
  assert.equal(rhythm(Array(60).fill(0.0167)), 60); assert.equal(rhythm(Array(40).fill(0.0333)), 30); assert.equal(rhythm(Array(40).fill(0.05)), 0);
  assert.equal(new Quality(1).levels.length, 2);
});
