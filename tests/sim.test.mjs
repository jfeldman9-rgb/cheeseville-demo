// Run: node --test tests/sim.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, STEP } from '../src/sim.js';
import * as P from '../src/plan.js';
import { SPOTS, NODES, CARDS } from '../src/config.js';
import { play } from './bots.mjs';

const quiet = [{ t: 9999, type: 'grunt', n: 1, gap: 1, route: 'main' }];
const sim = (o = {}) => new Sim({ items: {}, waves: quiet, ...o });
const run = (s, secs, input = {}) => { for (let i = 0; i < secs / STEP; i++) s.step(input); };

test('every spot and node is on walkable ground', () => {
  const s = sim();
  for (const p of SPOTS) assert.ok(s.walkable(p.x, p.z, 0.3, false), p.id);
  for (const [k, [x, z]] of Object.entries(NODES)) assert.ok(s.walkable(x, z, 0.3, false) || k === 'courtE', k);
});

test('the court decides whether the street or the cellar is open', () => {
  const a = sim({ court: 'main' }), b = sim({ court: 'cellar' });
  assert.ok(a.path({ x: 0, z: -12 }, 'sq').some(p => p === NODES.courtS));
  assert.ok(!b.path({ x: 0, z: -12 }, 'sq').some(p => p === NODES.courtS));
  assert.ok(b.path({ x: 0, z: -12 }, 'cellar').length > 0);
  assert.equal(a.path({ x: 0, z: -12 }, 'cellar').length, 0);
});

test('two taps turn the court, tip the cats into the cellar and spring its net', () => {
  const s = sim({ items: { cellarB: { type: 'net', age: 0, hp: 0 } } });
  s.bella.x = -12.8; s.bella.z = 4; s.indy.x = -12.8; s.indy.z = 5;
  for (const p of s.poms) { p.x = -12.8; p.z = 6; }
  for (let i = 0; i < 3; i++) { const c = s.spawn('grunt', 'main'); c.x = i - 1; c.z = -3; s.route(c); }
  assert.ok(s.nowBella());
  assert.ok(!s.nowBella(), 'one Great Move per night');
  run(s, 4);
  assert.equal(s.court.pos, 'cellar');
  assert.equal(s.stats.netted, 3);
});

test('a squad on the court rewinds the Great Move once', () => {
  const s = sim({ post: 'court' });
  s.nowBella(); run(s, 4);
  run(s, 14);
  assert.equal(s.court.pos, 'main');
  assert.equal(s.court.charges, 1);
  assert.ok(s.nowBella()); run(s, 25);
  assert.equal(s.court.pos, 'cellar', 'no second rewind');
});

test('an off-screen cat never hurts Bella; a visible one can', () => {
  const setup = vis => {
    const s = sim(); s.isVisible = () => vis;
    s.indy.x = 11; s.indy.z = 20; s.poms.forEach(p => { p.dizzy = 1e6; });
    s.bella.x = 0; s.bella.z = -12; s.stepIndy = () => {};
    const c = s.spawn('grunt', 'main'); c.x = 1; c.z = -12; s.route(c);
    c.path = [[1, -12]]; c.pi = 0; s.follow = () => false;
    run(s, 6); return s.bella.pluck;
  };
  assert.equal(setup(false), 6);
  assert.ok(setup(true) < 6);
});

test('Bella curls up and gets back up; it never ends the night', () => {
  const s = sim(); s.bella.pluck = 1; s.hurtBella({ x: 1, z: 9 });
  assert.ok(s.bella.curl > 0); run(s, 3);
  assert.equal(s.bella.pluck, 6); assert.equal(s.outcome, null);
});

test('Swiss floor dazes and resets, chonks smash walls and vintage walls roll', () => {
  let s = sim({ items: { street: { type: 'swiss', age: 0, hp: 0 } } });
  const c = s.spawn('grunt', 'main'); c.x = 0; c.z = 9; s.bella.z = 20; s.trapUnder(c);
  assert.equal(c.state, 'hole'); run(s, 1.6); assert.ok(c.stun > 0);
  s = sim({ items: { alleyN: { type: 'wall', age: 2, hp: 130 } } });
  const k = s.spawn('chonk', 'alley'); k.x = -12.8; k.z = -7; s.route(k); run(s, 3);
  assert.ok(s.items[0].spent); assert.ok(k.sit > 0 || k.hp < 20);
});

test('plan: refunds are full, moving resets age, chalk never overspends', () => {
  const g = P.newGame();
  assert.equal(P.place(g, 'net', 'yard'), ''); assert.equal(g.wheels, 17);
  P.sell(g, 'yard'); assert.equal(g.wheels, 20);
  assert.ok(P.place(g, 'gouda', 'yard')); assert.ok(P.place(g, 'net', 'gunYard'));
  P.move(g, 'alleyN', 'alleyS'); assert.equal(g.items.alleyS.age, 0);
  P.buildChalk(g); assert.ok(g.wheels >= 4);
  assert.equal(20 - g.wheels, Object.entries(g.items).filter(([k]) => k !== 'alleyS').reduce((n, [, i]) => n + CARDS[i.type].cost, 0));
});

test('Daisy remembers the defended route and shifts groups away from it', () => {
  const g = P.newGame(); P.buildChalk(g);
  const base = { outcome: 'won', wheels: 6, netted: 2, items: {}, used: { net: 2, wall: 0, swiss: 0, gouda: 1 } };
  const { next } = P.dawn(g, base);
  assert.equal(next.memory.route, 'main'); assert.equal(next.memory.trap, 'net');
  const alley = P.routeCounts(P.waves(next)).alley;
  next.memory.route = 'alley';
  assert.ok(P.routeCounts(P.waves(next)).alley < alley);
});

test('cheese that survives ripens one step; spent cheese is gone', () => {
  const g = P.newGame(); P.buildChalk(g);
  const { next, ripened } = P.dawn(g, { outcome: 'won', wheels: 5, netted: 0, used: { net: 0 }, items: {
    street: { type: 'net', age: 0, spent: false }, cellarB: { type: 'net', age: 0, spent: true } } });
  assert.equal(next.items.street.age, 1); assert.equal(next.items.cellarB, undefined); assert.equal(ripened.length, 1);
});

test('every night finishes for every bot, and Ready plus mashing wins Night One', () => {
  for (const seed of [1, 32, 63, 94]) for (const bot of ['idle', 'kid', 'good']) for (const court of ['main', 'cellar']) {
    const g = P.newGame(); g.court = court;
    const a = play(g, bot, { seed });
    assert.ok(a.result.outcome, `${bot} night 1 seed ${seed} ${court}`);
    if (bot !== 'idle') assert.equal(a.result.outcome, 'won');
    const b = play(P.dawn(a.plan, a.result).next, bot, { seed });
    assert.ok(b.result.outcome, `${bot} night 2 seed ${seed} ${court}`);
  }
});

test('there is only ever one Gouda Gun', () => {
  const guns = g => Object.entries(g.items).filter(([, i]) => i.type === 'gouda').map(([s]) => s);
  const g = P.newGame(); P.buildChalk(g);
  assert.deepEqual(guns(g), ['gunYard']);
  const wheels = g.wheels; g.items.gunYard.age = 1;
  assert.equal(P.place(g, 'gouda', 'gunEast'), '');         // placing it again moves it, free, and it starts Fresh
  assert.deepEqual(guns(g), ['gunEast']); assert.equal(g.wheels, wheels); assert.equal(g.items.gunEast.age, 0);
  assert.ok(P.place(g, 'gouda', 'gunEast'), 'the same spot is refused');
  // Indy's Night Two chalk wants the west post, but the gun that survived stays the only one.
  const items = Object.fromEntries(Object.entries(g.items).map(([s, i]) => [s, { ...i, spent: false }]));
  const { next } = P.dawn(g, { outcome: 'won', wheels: 30, netted: 0, used: { net: 0 }, items });
  assert.ok(!Object.values(next.chalk).includes('gouda'));
  next.chalk.gunWest = 'gouda';
  assert.ok(!Object.values(P.affordableChalk(next)).includes('gouda'));
  P.buildChalk(next); assert.deepEqual(guns(next), ['gunEast']);
  // Without a gun, Indy may still draw one.
  P.sell(next, 'gunEast'); P.sketch(next); P.buildChalk(next); assert.deepEqual(guns(next), ['gunWest']);
  // An old save with two is put right, with a refund.
  next.items.gunYard = { type: 'gouda', age: 0, hp: 0 }; const before = next.wheels;
  P.repair(next); assert.equal(guns(next).length, 1); assert.equal(next.wheels, before + CARDS.gouda.cost);
});

test('the cannon crew post follows the gun', () => {
  for (const spot of ['gunYard', 'gunWest', 'gunEast']) {
    const s = sim({ items: { [spot]: { type: 'gouda', age: 0, hp: 0 } }, post: 'gun' });
    run(s, 1); assert.ok(s.items[0].crewed, spot);
  }
});

test('a sprung net carries its cats off, then re-arms slowly', () => {
  const s = sim({ items: { street: { type: 'net', age: 0, hp: 0 } } }); s.bella.z = 20;
  const drop = () => { const c = s.spawn('grunt', 'main'); c.x = 0; c.z = 9; c.stun = 1; return c; };
  drop(); s.fireNet(s.items[0], 2.3); assert.equal(s.stats.netted, 1);
  const c = drop(); s.trapUnder(c); assert.ok(!s.items[0].fuse, 'not ready yet');
  c.state = 'gone'; run(s, 25); assert.ok(s.primed(s.items[0])); assert.ok(!s.items[0].spent);
});

test('the same seed plays the same night', () => {
  const a = play(P.newGame(), 'good', { seed: 1207 }), b = play(P.newGame(), 'good', { seed: 1207 });
  assert.deepEqual(a.result, b.result);
});

test('every character has a factory and an empty GLB slot', async () => {
  const src = await (await import('node:fs/promises')).readFile(new URL('../src/characters.js', import.meta.url), 'utf8');
  for (const n of ['chr_bella', 'chr_indy', 'chr_pom_guard', 'chr_tommy', 'chr_daisy', 'cat_grunt', 'cat_zoomie', 'cat_chonk']) {
    assert.ok(src.includes(`'${n}.glb': null`), n); assert.ok(src.includes(`glb: '${n}.glb'`), n);
  }
});

test('an undefended night is lost: the cats haul the Great Wheel out', async () => {
  const { play } = await import('./bots.mjs');
  for (const seed of [1, 7, 1207, 1208]) {
    const g = P.newGame();
    const a = play(g, 'idle', { seed, chalk: false });
    assert.equal(a.result.outcome, 'lost', `idle, no defenses, night 1, seed ${seed}`);
  }
});
