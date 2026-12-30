// Run: node --test tests/*.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { nightShot, nightView, lookPoint, streetAcross, beside, LENS } from '../src/frame.js';
import { COURT_R, SPOT } from '../src/config.js';

const near = (a, b, d = 0.25) => assert.ok(Math.abs(a - b) <= d, `${a} is not about ${b}`);
const deg = r => r * 180 / Math.PI;
// How much of the round court lands inside the picture with Bella standing at (bx, bz).
function courtShare(w, h, wide, bx, bz) {
  const { dist, tilt, ahead } = nightShot(w, h, wide), t = Math.tan(LENS * Math.PI / 360), at = lookPoint(w, h, wide, bx, bz), lx = at.x, lz = at.z - ahead;
  let all = 0, seen = 0;
  for (let x = -COURT_R; x <= COURT_R; x += 0.2) for (let z = -COURT_R; z <= COURT_R; z += 0.2) {
    if (Math.hypot(x, z) > COURT_R) continue; all++;
    const dz = z - lz, depth = dist - dz * Math.cos(tilt), up = -dz * Math.sin(tilt);
    if (Math.abs(x - lx) < depth * t * w / h && Math.abs(up) < depth * t) seen++;
  }
  return seen / all;
}

test('the night camera stands where the plan asks', () => {
  let s = nightShot(402, 714); assert.equal(s.dist, 22); near(deg(s.tilt), 50); near(streetAcross(402, 714), 8.9);
  s = nightShot(402, 714, 1); near(s.dist, 28, 1); near(deg(s.tilt), 54);
  s = nightShot(844, 390); assert.equal(s.dist, 13.5); near(streetAcross(844, 390), 21, 1);
});

test('the wide view shows at least 96% of the court on every phone', () => {
  for (const [w, h] of [[402, 714], [390, 844], [375, 667], [844, 390], [932, 430], [1280, 720]]) for (const z of [0, 3, -3]) {
    const f = courtShare(w, h, 1, 0, z); assert.ok(f >= (z ? 0.94 : 0.96), `${w}x${h}, Bella at z ${z}: ${(f * 100).toFixed(1)}%`);
    assert.ok(f >= courtShare(w, h, 0, 0, z) - 0.001);
  }
});

test('the wide view never pushes Bella to the edge of the picture', () => {
  const t = Math.tan(LENS * Math.PI / 360);
  for (const [w, h] of [[402, 714], [390, 844], [844, 390], [1280, 720]]) for (const [bx, bz] of [[0, 11.5], [0, -8], [5, 9], [-4, 4]]) {
    const { dist, tilt } = nightShot(w, h, 1), at = lookPoint(w, h, 1, bx, bz), dz = bz - at.z, depth = dist - dz * Math.cos(tilt);
    assert.ok(Math.abs(dz * Math.sin(tilt)) / (depth * t) < (w < h ? 0.62 : 0.72), `${w}x${h} up and down`); assert.ok(Math.abs(bx - at.x) / (depth * t * w / h) < 0.62, `${w}x${h} sideways`);
  }
  assert.deepEqual(lookPoint(390, 844, 0, 3, 7), { x: 3, z: 7 });
});

test('mist starts past the street and closes by 45 m in the everyday view', () => {
  for (const [w, h] of [[390, 844], [844, 390], [1280, 720]]) { const s = nightShot(w, h); assert.ok(s.fogNear > s.dist); assert.ok(s.fogFar >= 45 && s.fogFar <= 48); }
});

// Where a spot on the street lands in the picture: -1 to 1 across and up, using the same camera the game uses.
function onScreen(view, w, h, x, z, y = 0.5) {
  const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), unit = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
  const f = unit(sub(view.look, view.pos)), r = unit([-f[2], 0, f[0]]), u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], d = sub([x, y, z], view.pos), t = Math.tan(LENS * Math.PI / 360) * dot(d, f);
  return { x: dot(d, r) / (t * w / h), y: dot(d, u) / t };
}
const PHONES = [[402, 714], [390, 844], [375, 667], [844, 390], [932, 430], [1280, 720]];
const shown = (p, what) => assert.ok(Math.abs(p.x) < 0.86 && Math.abs(p.y) < 0.82, `${what}: ${p.x.toFixed(2)}, ${p.y.toFixed(2)}`);

test('Bella is always well inside the picture in the everyday and wide views', () => {
  // The view only turns (yaw) while she is in the cellar street.
  for (const [w, h] of PHONES) for (const wide of [0, 0.5, 1]) for (const [x, z, yaw] of [[0, 9.5, 0], [0, 13, 0], [-6, 4, 0], [0, -15, 0], [-13, 9, 0], [9, 0, 0], [6, 2, -0.5], [9, 0, -0.5], [13, 1, -0.5]]) {
    const v = nightView({ w, h, x, z, yaw, wide }); assert.ok([...v.pos, ...v.look].every(Number.isFinite), 'the camera must be somewhere');
    shown(onScreen(v, w, h, x, z), `${w}x${h} wide ${wide} yaw ${yaw}, Bella at ${x}, ${z}`);
  }
});

test('when the court tips the cats, the place they land is on screen, and Bella stays in view if she can', () => {
  for (const [w, h] of PHONES) {
    const at = (x, z, land, show = 0) => nightView({ w, h, x, z, wide: 1, lean: 1, show, land }), size = `${w}x${h}`;
    for (const id of ['cellarA', 'cellarB', 'street']) for (const [bx, bz] of [[0, 9], [0, -8], [8, 1]]) shown(onScreen(at(bx, bz, SPOT[id]), w, h, SPOT[id].x, SPOT[id].z), `${size} ${id} with Bella at ${bx}, ${bz}`);
    shown(onScreen(at(0, 9, SPOT.cellarA), w, h, 0, 9), `${size} Bella at the street net`);
    // Called from the far side of town, the view goes to the court instead.
    shown(onScreen(at(-12.8, 9, SPOT.cellarA, 1), w, h, SPOT.cellarA.x, 0), `${size} the catch from far away`);
    shown(onScreen(nightView({ w, h, x: -12.8, z: 9, wide: 1, show: 1 }), w, h, 0, 0), `${size} the court from far away`);
  }
});

test('wherever the wide view can open, it shows Bella and most of the court together', () => {
  for (const [x, z] of [[0, 0], [0, 12], [0, -12], [9, 0], [-6, 8], [6, 8]]) {
    assert.ok(beside(x, z), `${x}, ${z}`);
    for (const [w, h] of PHONES) { const v = nightView({ w, h, x, z, wide: 1 }), p = onScreen(v, w, h, 0, 0); assert.ok(Math.abs(p.x) < 1.15 && Math.abs(p.y) < 0.9, `${w}x${h} the middle of the court from ${x}, ${z}: ${p.x.toFixed(2)}, ${p.y.toFixed(2)}`); }
  }
  for (const [x, z] of [[-12.8, 1], [-6.5, 16], [0, 17], [13, 0]]) assert.ok(!beside(x, z), `${x}, ${z}`);
});
