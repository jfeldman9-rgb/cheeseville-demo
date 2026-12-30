// Draws the simulation: camera, characters, effects.
import * as T from 'three';
import { World } from './world.js';
import { Troupe, poseOf } from './actors.js';
import { Builder, G, toon } from './geom.js';
import { SPOT, SPOTS, CATS, HOME } from './config.js';

const { sin, cos, min, max, PI, hypot, atan2 } = Math;
const PLAN_FOV = 14;               // a long lens keeps rooftops from leaning over the map
const lerp = (a, b, k) => a + (b - a) * k, ease = t => t * t * (3 - 2 * t);
// The night camera: 45 degrees down, 40 degree lens, far enough back that Bella is 1/8 of the screen height.
const CHASE = { pitch: PI / 4, dist: 17.6, ahead: 1.2 };
const PATHS = {
  main: court => court === 'main' ? [[0, -20], [0, 13.5]] : [[0, -20], [0, 0], [14, 0]],
  alley: () => [[-0.8, -15], [-12.8, -15], [-12.8, 14], [-8.5, 15.5]],
};
const NAMES = ['bella', 'indy', 'pom', 'grunt', 'zoomie', 'chonk'];

export class View {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = T.PCFShadowMap;
    this.scene = new T.Scene(); this.camera = new T.PerspectiveCamera(40, 1, 1, 420);
    this.world = new World(this.scene);
    this.troupes = Object.fromEntries(NAMES.map(n => [n, new Troupe(this.scene, n)]));
    this.ratio = min(devicePixelRatio || 1, 2); this.inset = { l: 0, t: 0, r: 0, b: 0 };
    this.mode = 'title'; this.blend = 1; this.blendTime = 1; this.clock = 0; this.yaw = 0; this.focus = new T.Vector3(0, 0, 9); this.shake = 0;
    this.pos = new T.Vector3(0, 6, 4); this.look = new T.Vector3(0, 3, -18); this.fromPos = this.pos.clone(); this.fromLook = this.look.clone();
    this.mood = 'dusk'; this.dome = []; this.tmp = new T.Vector3(); this.size = { w: 1, h: 1 };
    this.effects();
  }
  resize(w, h) {
    this.size = { w, h };
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  setRatio(r) { this.ratio = r; this.resize(this.size.w, this.size.h); }

  effects() {
    const s = this.scene;
    const crumb = new Builder().add(G.box, 0xffffff, 0, 0, 0, 0.16).build();
    this.bits = new T.InstancedMesh(crumb, new T.MeshBasicMaterial({ color: 0xffffff }), 160); this.bits.frustumCulled = false; this.bits.count = 0; this.bits.setColorAt(0, new T.Color()); s.add(this.bits); this.particles = [];
    const ringGeo = new T.RingGeometry(0.86, 1, 36).rotateX(-PI / 2), disc = new T.CircleGeometry(1, 36).rotateX(-PI / 2);
    const mk = (geo, color, opacity) => { const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })); m.visible = false; m.renderOrder = 2; s.add(m); return m; };
    this.warns = Array.from({ length: 6 }, () => ({ ring: mk(ringGeo, 0xff4a7a, 0.95), disc: mk(disc, 0xff2f6a, 0.35), t: 0, d: 1, r: 1 }));
    this.pulses = Array.from({ length: 8 }, () => ({ m: mk(ringGeo, 0xffe17a, 0.8), t: 0, d: 1, r: 1 }));
    this.cone = mk(new T.RingGeometry(0.5, 6.5, 24, 1, -0.8, 1.6).rotateZ(-PI / 2).rotateX(-PI / 2), 0xffe9a0, 0.5); this.coneT = 0;
    this.halo = mk(ringGeo, 0xffd95a, 0.75); this.mark = mk(ringGeo, 0xffffff, 0.9);
    this.arcs = mk(new T.RingGeometry(0.75, 1.9, 20, 1, -1.2, 2.4).rotateZ(-PI / 2).rotateX(-PI / 2), 0xfff2c0, 0.6); this.arcT = 0;
    // cheese-string domes over netted cats
    const d = new Builder(); for (let i = 0; i < 6; i++) d.add(G.ring, 0xffdf70, 0, 0, 0, 1, 1, 0.35, 0, i * PI / 6); for (const y of [0.3, 0.7]) d.add(G.ring, 0xffdf70, 0, y, 0, Math.sqrt(1 - y * y), Math.sqrt(1 - y * y), 0.35, PI / 2);
    const dg = d.build(); this.domes = Array.from({ length: 6 }, () => { const m = new T.Mesh(dg, toon({ transparent: true, opacity: 0.5 })); m.visible = false; s.add(m); return { m, t: 0 }; });
    this.shotMesh = new T.InstancedMesh(this.world.wheelGeo, this.world.solid, 24); this.shotMesh.castShadow = true; this.shotMesh.frustumCulled = false; this.shotMesh.count = 0; s.add(this.shotMesh);
    // Daisy's routes, drawn in purple on the planning map
    this.arrows = new T.Group(); s.add(this.arrows);
  }
  drawArrows(counts, court, show) {
    for (const c of [...this.arrows.children]) { this.arrows.remove(c); c.geometry.dispose(); c.material.dispose(); }
    if (!show) return;
    const line = (pts, n, color) => {
      const b = new Builder(), w = 0.35 + min(1.1, n * 0.035);
      for (let i = 1; i < pts.length; i++) {
        const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = hypot(bx - ax, bz - az), a = atan2(bx - ax, bz - az);
        b.add(G.box, 0xffffff, (ax + bx) / 2, 0.3, (az + bz) / 2, w, 0.06, l + w, 0, a);
        if (i === pts.length - 1) b.add(G.cone, 0xffffff, bx + sin(a) * 0.9, 0.3, bz + cos(a) * 0.9, w * 1.5, 2, 0.06, PI / 2, a, 0);
      }
      const m = new T.Mesh(b.build(), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.62, depthTest: false })); m.renderOrder = 3; this.arrows.add(m);
    };
    const purple = 0xc06bff;
    if (counts.main) line(PATHS.main(court), counts.main, purple);
    if (counts.alley) line(PATHS.alley(), counts.alley, purple);
  }
  // Daisy's answer: a scout runs the new route and leaves a dashed trail behind him.
  startScout(route, court) {
    this.stopScout();
    const pts = PATHS[route](court), b = new Builder(), dash = [];
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = hypot(bx - ax, bz - az), a = atan2(bx - ax, bz - az);
      for (let d = 0.5; d < l; d += 1.7) { const x = ax + sin(a) * d, z = az + cos(a) * d; b.add(G.cone, 0xffffff, x, 0.35, z, 0.75, 1.15, 0.06, PI / 2, a, 0); dash.push([x, z, a]); }
    }
    const m = new T.Mesh(b.build(), new T.MeshBasicMaterial({ color: 0xff7ac8, depthTest: false, transparent: true })); m.renderOrder = 4; this.scene.add(m);
    this.scout = { m, dash, t: 0, d: 2.6, each: m.geometry.attributes.position.count / dash.length }; m.geometry.setDrawRange(0, 0);
  }
  stopScout() { const s = this.scout; if (!s) return; this.scene.remove(s.m); s.m.geometry.dispose(); s.m.material.dispose(); this.scout = null; }
  drawScout(dt) {
    const s = this.scout; if (!s) return;
    s.t = min(s.d, s.t + dt); const f = s.t / s.d * (s.dash.length - 1), i = Math.floor(f), p = s.dash[i], q = s.dash[min(i + 1, s.dash.length - 1)];
    s.m.geometry.setDrawRange(0, (i + 1) * s.each);
    const run = s.t < s.d; this.troupes.grunt.push({ x: lerp(p[0], q[0], f - i), z: lerp(p[1], q[1], f - i), yaw: run ? p[2] : 0, scale: 2, y: run ? Math.abs(sin(this.clock * 14)) * 0.2 : 0 }, poseOf(run ? 'run' : 'up', this.clock));
  }

  // ---------- camera ----------
  setMode(mode, time = 1.6) {
    if (mode === this.mode) return;
    this.fromPos.copy(this.pos); this.fromLook.copy(this.look); this.fromFov = this.camera.fov; this.mode = mode; this.blend = 0; this.blendTime = time;
  }
  aim(mode, pos, look, dt) {
    const f = this.focus;
    if (mode === 'plan' || mode === 'map') {
      const i = this.inset, w = max(120, this.size.w - i.l - i.r), h = max(120, this.size.h - i.t - i.b), ppm = min(w / 37, h / 43);
      const d = this.size.h / ppm / (2 * Math.tan(PLAN_FOV * PI / 360));
      const cx = 1 - ((i.l - i.r) / 2) / ppm, cz = 1.2 - ((i.t - i.b) / 2) / ppm;
      look.set(cx, 0, cz); pos.set(cx, d, cz + d * 0.01);
    } else if (mode === 'title') { const a = sin(this.clock * 0.12) * 0.16; pos.set(sin(a) * 26, 7.5, cos(a) * 21 - 2); look.set(0, 3.8, -14); if (this.camera.aspect < 0.8) pos.z += 9; } else if (mode === 'window') { pos.set(4 + sin(this.clock * 0.1), 17, 33); look.set(0, 1, 0); } else {
      const s = sin(this.yaw), c = cos(this.yaw);
      if (mode === 'now') {
        const k = this.camera.aspect < 0.9 ? 1.35 : 1;
        pos.set(f.x + s * 5.2 * k, 3.4 * k, f.z + c * 5.2 * k); look.set(f.x * 0.4, 0.6, f.z * 0.4 - 1);
      } else {
        const { pitch, dist, ahead } = CHASE, back = dist * cos(pitch) - ahead;
        look.set(f.x - s * ahead, 0.5, f.z - c * ahead); pos.set(f.x + s * back, 0.5 + dist * sin(pitch), f.z + c * back);
      }
    }
  }
  moveCamera(dt, bella) {
    if (bella) {
      const k = 1 - Math.exp(-dt * 7); this.focus.x = lerp(this.focus.x, bella.vx, k); this.focus.z = lerp(this.focus.z, bella.vz, k);
      const goal = bella.vx > 6.5 && Math.abs(bella.vz) < 3 ? -0.5 : 0;     // the cellar street has its own angle
      this.yaw = lerp(this.yaw, goal, 1 - Math.exp(-dt * 2.2));
    }
    const p = this.tmp, l = this.tmp2 ||= new T.Vector3();
    this.aim(this.mode, p, l, dt);
    const top = this.mode === 'plan' || this.mode === 'map', want = top ? PLAN_FOV : 40; this.scene.fog.near = top || this.fromFov < 39 && this.blend < 1 ? 900 : 60; this.scene.fog.far = this.scene.fog.near + 90;
    const fov = this.blend < 1 ? lerp(this.fromFov, want, ease(min(1, this.blend + dt / this.blendTime))) : want;
    if (this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    if (this.blend < 1) { this.blend = min(1, this.blend + dt / this.blendTime); const e = ease(this.blend); this.pos.lerpVectors(this.fromPos, p, e); this.look.lerpVectors(this.fromLook, l, e); } else { this.pos.copy(p); this.look.copy(l); }
    this.camera.position.copy(this.pos);
    if (this.shake > 0) { this.shake = max(0, this.shake - dt); const a = this.shake * 0.22; this.camera.position.x += sin(this.clock * 71) * a; this.camera.position.y += sin(this.clock * 57) * a; }
    this.camera.lookAt(this.look); this.camera.updateMatrixWorld();
  }
  project(x, y, z) {
    const v = this.pv ||= new T.Vector3(); v.set(x, y, z).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.size.w, y: (-v.y * 0.5 + 0.5) * this.size.h, nx: v.x, ny: v.y, front: v.z < 1 };
  }
  visible(x, z) { const p = this.project(x, 0.6, z); return p.front && Math.abs(p.nx) < 0.96 && Math.abs(p.ny) < 0.94; }
  stick(x, z) { const s = sin(this.yaw), c = cos(this.yaw); return { x: x * c + z * s, z: -x * s + z * c }; }

  // ---------- events ----------
  bitsAt(x, z, n, color, v = 4, y = 0.6) { for (let i = 0; i < n && this.particles.length < 160; i++) { const a = Math.random() * 6.28, s = v * (0.4 + Math.random() * 0.6); this.particles.push({ x, y, z, vx: sin(a) * s, vy: 2 + Math.random() * 4, vz: cos(a) * s, t: 0.5 + Math.random() * 0.4, c: color, k: 0.6 + Math.random() }); } }
  pulse(x, z, r, color, d = 0.45) { const p = this.pulses.find(q => q.t <= 0) || this.pulses[0]; p.t = p.d = d; p.r = r; p.m.material.color.set(color); p.m.position.set(x, 0.22, z); }
  react(e) {
    switch (e.type) {
      case 'hit': this.bitsAt(e.x, e.z, e.dmg >= 1 ? 6 : 2, 0xffe9a8, 4, 0.9); break;
      case 'strike': this.arcT = 0.16; if (e.third && e.n) this.shake = 0.15; break;
      case 'bark': this.coneT = 0.35; this.cone.position.set(e.x, 0.3, e.z); this.cone.rotation.y = e.face; break;
      case 'roll': case 'bounce': this.bitsAt(e.x, e.z, 5, 0xffc53d, 3, 0.3); break;
      case 'warn': { const w = this.warns.find(q => q.t <= 0) || this.warns[0]; w.t = w.d = e.t; w.r = e.r; w.id = e.id; w.ring.position.set(e.x, 0.2, e.z); w.disc.position.set(e.x, 0.19, e.z); break; }
      case 'smash': this.shake = 0.35; this.bitsAt(e.x, e.z, 16, 0xcdb0dc, 6, 0.2); this.pulse(e.x, e.z, 3, 0xff7aa0); break;
      case 'wallbreak': this.shake = 0.3; this.bitsAt(e.x, e.z, 30, 0xffb03a, 6, 0.8); break;
      case 'net': { const d = this.domes.find(q => q.t <= 0) || this.domes[0]; d.t = 2.7; d.m.position.set(e.x, 0, e.z); this.bitsAt(e.x, e.z, 18, 0xffe27a, 5); this.pulse(e.x, e.z, 3.4, 0xffe17a); break; }
      case 'fall': this.pulse(e.x, e.z, 2, 0xffb03a); break;
      case 'pop': case 'puff': case 'fluff': this.bitsAt(e.x, e.z, 8, 0xf6e8ff, 3); break;
      case 'scram': this.bitsAt(e.x, e.z, 10, 0xfff27a, 5, 1.2); break;
      case 'laugh': this.pulse(e.x, e.z, 4, 0xffd95a, 0.6); this.bitsAt(e.x, e.z, 14, 0xffd95a, 5); break;
      case 'rearm': this.pulse(e.x, e.z, 2.4, 0xffe17a, 0.6); break;
      case 'saved': this.pulse(e.x, e.z, 1.3, 0xffd95a); break;
      case 'turn': case 'rewind': this.shake = 0.9; break;
      case 'now': this.shake = 0.9; for (let i = 0; i < 20; i++) { const a = i * PI / 10; this.bitsAt(cos(a) * 6.4, sin(a) * 6.4, 1, 0xd9c2e6, 2, 0.2); } break;
      case 'land': this.pulse(e.x, e.z, 1, 0xffffff, 0.25); break;
    }
  }

  // ---------- frame ----------
  // camDt is real time: camera moves keep their length even when frames are slow.
  frame(dt, sim, alpha, plan, camDt = dt) {
    this.clock += dt;
    const t = this.clock, W = this.world, R = this.troupes;
    W.setMood(this.mood, min(1, dt * 1.6));
    for (const n of NAMES) R[n].begin();
    const at = e => { const o = this.o ||= {}; o.x = lerp(e.px ?? e.x, e.x, alpha); o.z = lerp(e.pz ?? e.z, e.z, alpha); return o; };
    if (sim) this.drawSim(dt, sim, at, t); else this.drawPlan(plan, t);
    this.drawScout(camDt); W.courtSign.rotation.y = -W.court.rotation.y;
    const map = !sim && this.mode === 'plan'; W.paint.depthTest = !map; W.courtSign.renderOrder = W.courtWay.renderOrder = map ? 5 : 0;   // on the map the sign sits on top of Daisy's arrows
    for (const n of NAMES) R[n].end();
    this.moveCamera(camDt, sim ? sim.bella : null);
    W.fadeFor(this.camera, sim ? sim.bella.vx : 0, sim ? sim.bella.vz : 0, dt, !!sim && this.mode === 'night');
    this.drawBits(dt);
    this.renderer.render(this.scene, this.camera);
  }
  drawSim(dt, sim, at, t) {
    const W = this.world, R = this.troupes, b = sim.bella, turnY = (e, k = 14) => { e.vy_ = e.vy_ === undefined ? e.face : e.vy_ + atan2(sin(e.face - e.vy_), cos(e.face - e.vy_)) * min(1, dt * k); return e.vy_; };
    W.court.rotation.y = -sim.court.angle;
    if (sim.court.phase === 'rumble') W.court.position.y = sin(t * 60) * 0.03; else W.court.position.y = 0;
    let p = at(b); b.vx = p.x; b.vz = p.z;
    const r = { x: p.x, z: p.z, yaw: turnY(b, 20), scale: 1.12 };
    this.halo.visible = true; this.halo.position.set(p.x, 0.17, p.z); this.halo.scale.setScalar(0.75);
    this.roller = 0;
    if (b.curl > 0) { r.sq = 0.6 + sin(t * 3) * 0.03; r.y = 0; R.bella.push(r, poseOf('dizzy', t * 0.4)); } else if (b.roll > 0) { r.y = 0.85; this.roller = 1; R.bella.push(r, poseOf('up', t)); } else if (b.strike > 0) { r.y = b.combo === 3 ? sin(min(1, b.strike / 0.4) * PI) * 0.4 : 0; r.yaw += b.combo === 2 ? -0.5 + b.strike * 3 : 0; R.bella.push(r, poseOf('swing', t, 1 - b.strike / 0.3)); } else if (b.barkCool > 1.1) R.bella.push(r, poseOf('bark', t)); else R.bella.push({ ...r, y: b.moving ? Math.abs(sin(t * 14)) * 0.09 : 0 }, poseOf(b.moving ? 'run' : 'idle', t), b.hurt > 0 && sin(t * 40) > 0 ? 0xff9aa8 : 0xffffff);
    this.arcYaw = b.face;
    const i = sim.indy; p = at(i);
    R.indy.push({ x: p.x, z: p.z, yaw: turnY(i), scale: 1.02, y: i.moving ? Math.abs(sin(t * 15)) * 0.08 : 0 }, i.slash > 0 ? poseOf('slash', t, 1 - i.slash / 0.3) : sim.court.phase === 'rumble' && sim.court.shout ? poseOf('up', t) : poseOf(i.moving ? 'run' : 'idle', t + 1));
    for (const m of sim.poms) { p = at(m); const k = m.dizzy > 0 ? 'dizzy' : m.tug ? 'reach' : m.moving ? 'run' : 'idle'; R.pom.push({ x: p.x, z: p.z, yaw: turnY(m), scale: 0.88, sq: m.dizzy > 0 ? 0.7 : 1, y: m.moving ? Math.abs(sin(t * 15 + m.i)) * 0.08 : 0 }, poseOf(k, t + m.i * 0.7)); }

    const M = this.mat ||= new T.Matrix4(), q = this.q ||= new T.Quaternion(), e = this.e ||= new T.Euler(), v = this.v ||= new T.Vector3(), one = this.one ||= new T.Vector3(1, 1, 1);
    let nw = 0; const slot = this.slot ||= new T.Vector3();
    const wheel = (x, y, z, rx = 0, ry = 0, rz = 0) => { if (nw < 90) W.wheels.setMatrixAt(nw++, M.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), one)); };
    for (let k = 0; k < min(60, sim.wheels); k++) { W.storeSlot(k, slot); wheel(slot.x, slot.y, slot.z); }
    for (const w of sim.dropped) wheel(w.x, 0.5 + Math.abs(sin(t * 4)) * 0.2, w.z, PI / 2, t * 2);
    if (this.roller) wheel(b.vx, 0.42, b.vz, t * 20, b.vy_, PI / 2);
    for (const c of sim.cats) {
      p = at(c); const s = CATS[c.type], sc = c.type === 'chonk' ? 1.75 : c.type === 'zoomie' ? 0.88 : 0.95;
      const o = { x: p.x, z: p.z, yaw: turnY(c, 12), scale: sc, y: 0 }; let k = 'run', tt = t * (c.type === 'chonk' ? 0.45 : 0.85) + c.id, tint = c.bonk > 0 ? 0xffc0d0 : 0xffffff;
      if (c.air > 0) { const f = 1 - c.air / c.airT; o.y = sin(f * PI) * 2; o.pitch = f * 6.28; k = 'flail'; } else if (c.state === 'netted') { k = 'flail'; o.sq = 0.75; o.scale *= c.t > 2.3 ? max(0.01, (2.6 - c.t) / 0.3) : 1; } else if (c.state === 'hole') { if (c.t > 0.25) continue; o.y = -c.t * 5; k = 'flail'; } else if (c.sit > 0) { o.sq = 0.75; k = c.stun > 0 ? 'dizzy' : 'idle'; } else if (c.stun > 0) k = 'dizzy'; else if (c.attack > 0) k = 'up'; else if (c.state === 'scram') { k = 'flail'; o.y = Math.abs(sin(t * 16 + c.id)) * 0.3; } else if (c.state === 'chew' || c.state === 'haul') k = 'reach'; else if (c.state === 'grab' && c.hold > 0) k = 'reach'; else if (c.state === 'sniff') k = 'idle';
      if (k === 'run') o.y = Math.abs(sin(tt * 14)) * 0.07;
      const ps = poseOf(k, tt); if (c.carry) { ps.armL = [-2.8, 0, 0.2]; ps.armR = [-2.8, 0, -0.2]; wheel(p.x, 1.55 * sc + o.y, p.z); }
      R[c.type].push(o, ps, tint);
    }
    W.wheels.count = nw; W.wheels.instanceMatrix.needsUpdate = true;
    this.mark.visible = !!(sim.barkTarget && sim.hittable(sim.barkTarget) && sim.items.some(z => z.type === 'gouda'));
    if (this.mark.visible) { this.mark.position.set(sim.barkTarget.x, 0.2, sim.barkTarget.z); this.mark.scale.setScalar(0.8 + sim.barkTarget.r + sin(t * 8) * 0.08); }

    p = at(sim.great); const g = W.great; g.position.x = p.x; g.position.z = p.z; g.position.y = sim.great.s > 0 ? 1.3 : 1.5;
    const d = hypot(p.x - (this.gx ?? p.x), p.z - (this.gz ?? p.z)); if (d > 0.0005) { g.rotation.y = atan2(p.x - this.gx, p.z - this.gz); g.children.forEach(c => { c.rotation.x += d / 1.25; }); } else if (!sim.great.s) g.rotation.y = 0.6; this.gx = p.x; this.gz = p.z;

    let ns = 0; for (const s of [...sim.shots, ...sim.blocks]) { if (ns >= 24) break; p = at(s); this.shotMesh.setMatrixAt(ns++, M.compose(v.set(p.x, 0.55 + Math.abs(sin(s.t * 9)) * 0.35, p.z), q.setFromEuler(e.set(t * 14, atan2(s.vx, s.vz), PI / 2, 'YXZ')), this.big ||= new T.Vector3(1.35, 1.35, 1.35))); }
    this.shotMesh.count = ns; this.shotMesh.instanceMatrix.needsUpdate = true;

    for (const it of sim.items) {
      const m = W.setItem(it.spot, SPOT[it.spot], { type: it.type, age: it.age, spent: it.spent || (it.type === 'net' && it.cool > 0) }); if (!m) continue;
      if (m.turret) { m.turret.rotation.y = it.aim; m.turret.position.z = it.cool > 2 ? 0 : 0; m.turret.scale.setScalar(1 + max(0, it.cool - 2.4) * 0.15); }
      if (it.type === 'wall' && !it.spent) m.body.scale.y = 0.45 + 0.55 * max(0, it.hp / it.maxHp);
      if (m.ring && !it.spent && !(it.type === 'net' && it.cool > 0)) { m.ring.material.opacity = (it.type === 'wall' ? 0.22 : 0.6) + sin(t * 4) * 0.12; m.ring.material.color.set(it.fuse > 0 ? 0xffffff : 0xffd84a); }
    }
  }
  drawPlan(plan, t) {
    const W = this.world, R = this.troupes;
    this.halo.visible = this.mark.visible = false; this.shotMesh.count = 0;
    if (!plan) return;
    const goal = plan.court === 'main' ? 0 : -PI / 2; W.court.rotation.y += (goal - W.court.rotation.y) * 0.12; W.court.position.y = 0;
    const slot = this.slot ||= new T.Vector3(), M = this.mat ||= new T.Matrix4(); let n = 0;
    for (; n < min(60, plan.wheels); n++) { W.storeSlot(n, slot); W.wheels.setMatrixAt(n, M.makeTranslation(slot.x, slot.y, slot.z)); }
    W.wheels.count = n; W.wheels.instanceMatrix.needsUpdate = true;
    W.great.position.set(HOME[0], 1.5, HOME[1]); W.great.rotation.y = 0.6; this.gx = undefined; this.gz = undefined;
    for (const s of SPOTS) { const it = plan.items[s.id], ch = !it && plan.showChalk && plan.showChalk[s.id]; W.setItem(s.id, s, it ? { type: it.type, age: it.age } : ch ? { type: ch, age: 0, chalk: true } : null); }
    const p = plan.postAt; const big = this.mode === 'plan' ? 1.5 : 1;
    R.bella.push({ x: 0, z: 9.5 + (this.mode === 'plan' ? 2.6 : 0), yaw: this.mode === 'title' ? 0 : PI * 0, scale: 1.12 * big }, poseOf('idle', t));
    R.indy.push({ x: 1.8, z: 10.6 + (this.mode === 'plan' ? 1.6 : 0), yaw: -0.3, scale: 1.02 * big }, poseOf('idle', t + 1));
    for (let i = 0; i < 4; i++) R.pom.push({ x: p.x + (i % 2 ? 1 : -1) * 0.9, z: p.z + (i > 1 ? 0.8 : -0.8) + (p.id === 'bella' ? 3.4 : 0), yaw: p.id === 'bella' ? 0 : PI * (this.mode === 'plan' ? 0 : 1), scale: 0.88 * big }, poseOf('idle', t + i));
  }
  drawBits(dt) {
    const M = this.mat ||= new T.Matrix4(), v = this.v ||= new T.Vector3(), q = this.q ||= new T.Quaternion(), e = this.e ||= new T.Euler(), s = this.bs ||= new T.Vector3(), c = this.bc ||= new T.Color();
    let n = 0; this.particles = this.particles.filter(p => (p.t -= dt) > 0);
    for (const p of this.particles) { p.vy -= 14 * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y = max(0.1, p.y + p.vy * dt); this.bits.setMatrixAt(n, M.compose(v.set(p.x, p.y, p.z), q.setFromEuler(e.set(p.t * 9, p.t * 7, 0)), s.setScalar(p.k * min(1, p.t * 4)))); this.bits.setColorAt(n++, c.set(p.c)); }
    this.bits.count = n; this.bits.visible = n > 0; this.bits.instanceMatrix.needsUpdate = true; this.bits.instanceColor.needsUpdate = true;
    for (const w of this.warns) { w.t -= dt; const on = w.t > 0; w.ring.visible = w.disc.visible = on; if (on) { w.ring.scale.setScalar(w.r); w.disc.scale.setScalar(w.r * (1 - w.t / w.d)); } }
    for (const p of this.pulses) { p.t -= dt; p.m.visible = p.t > 0; if (p.t > 0) { const f = 1 - p.t / p.d; p.m.scale.setScalar(p.r * (0.3 + f * 0.7)); p.m.material.opacity = 0.85 * (1 - f); } }
    for (const d of this.domes) { d.t -= dt; d.m.visible = d.t > 0; if (d.t > 0) d.m.scale.setScalar(1.9 * min(1, (2.7 - d.t) * 7) * min(1, d.t * 4)); }
    this.coneT -= dt; this.cone.visible = this.coneT > 0; if (this.coneT > 0) { this.cone.scale.setScalar(1 - this.coneT * 1.6); this.cone.material.opacity = this.coneT * 1.7; }
    this.arcT -= dt; this.arcs.visible = this.arcT > 0 && this.halo.visible; if (this.arcs.visible) { this.arcs.position.set(this.halo.position.x, 0.75, this.halo.position.z); this.arcs.rotation.y = this.arcYaw || 0; this.arcs.material.opacity = this.arcT * 4; }
  }
  // Rough GPU texture memory in MB, counted the way the build plan asks.
  memory() {
    let m = 0; for (const t of this.world.textures) m += t.image.width * t.image.height * 4 * 1.33;
    m += 1024 * 1024 * 4; const d = this.renderer.getDrawingBufferSize(new T.Vector2()); m += d.x * d.y * 4 * 2 * 4;   // shadow map, 4x MSAA color + depth
    return m / 1048576;
  }
}
