// The Gate district, the traps and the lights. All geometry is built in code.
import * as T from 'three';
import { Builder, G, toon, glow, outline, seams, SEAM } from './geom.js';
import { createCharacter } from './characters.js';
import { STORES, HOME, ARC_HALF, ARC_R } from './config.js';

const PI = Math.PI, GOLD = 0xffc53d;
const STONE = 0x9b7fb5, STONE2 = 0xb296c6, DARK = 0x5a4476, TIMBER = 0x5b3450, PLASTER = [0xe3b9bb, 0xd9a8b8, 0xe8c6b0], ROOF = 0xf7a72c, ROOF2 = 0xd97f1c;

function cobbles() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'); g.fillStyle = '#5b3f7d'; g.fillRect(0, 0, 512, 512);
  let seed = 3; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let row = 0; row < 10; row++) for (let i = -1; i < 8; i++) {
    const w = 73.14, x = i * w + (row % 2) * w / 2, y = row * 51.2, l = 52 + ((row * 7 + ((i + 7) % 7) * 5) % 5) * 2.4;
    g.fillStyle = `hsl(${272 + ((i + 7) % 7) * 3},${24}%,${l}%)`;
    g.beginPath(); g.roundRect(x + 3, y + 3, w - 6, 45, 14); g.fill();
    g.fillStyle = 'rgba(255,225,255,.13)'; g.beginPath(); g.roundRect(x + 8, y + 6, w - 20, 9, 5); g.fill();
  }
  for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(50,25,80,.12)'; g.beginPath(); g.arc(r() * 512, r() * 512, 2 + r() * 4, 0, 7); g.fill(); }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function banner(face) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
  const cat = face === 'cat';
  g.fillStyle = cat ? '#5b1f99' : '#127f8d'; g.beginPath(); g.moveTo(0, 0); g.lineTo(128, 0); g.lineTo(128, 210); g.lineTo(64, 254); g.lineTo(0, 210); g.fill();
  g.strokeStyle = '#ffc53d'; g.lineWidth = 9; g.stroke();
  g.fillStyle = cat ? '#c79bff' : '#ffc53d'; g.beginPath();
  if (cat) { g.moveTo(26, 70); g.lineTo(48, 92); g.lineTo(80, 92); g.lineTo(102, 70); g.lineTo(102, 130); g.quadraticCurveTo(64, 168, 26, 130); g.fill(); g.fillStyle = '#2c0b52'; g.fillRect(42, 110, 12, 8); g.fillRect(74, 110, 12, 8); }
  else { g.moveTo(22, 128); g.lineTo(104, 84); g.lineTo(108, 128); g.lineTo(108, 156); g.lineTo(22, 156); g.fill(); g.fillStyle = '#d97f1c'; for (const [x, y, r] of [[50, 140, 8], [84, 116, 9], [88, 146, 6]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}

export function cheeseWheel(b, x, y, z, r, h, rot = 0, color = GOLD) {
  b.add(G.cyl, color, x, y, z, r, h, r, rot);
  b.add(G.cyl, 0xe98a1c, x, y, z, r * 1.03, h * 0.5, r * 1.03, rot);
}

export class World {
  constructor(scene) {
    this.scene = scene; this.fade = []; this.items = {}; this.textures = [];
    this.solid = toon(); this.lit = glow();
    this.lights(); this.ground(); this.town(); this.buildCourt(); this.stores();
    this.setMood('dusk', 1);
  }
  mesh(b, mat = this.solid, shadow = true, parent = this.scene) {
    const m = new T.Mesh(b.build(), mat); m.castShadow = shadow && mat === this.solid; m.receiveShadow = mat === this.solid; parent.add(m); return m;
  }
  lights() {
    const s = this.scene;
    this.hemi = new T.HemisphereLight(0xffffff, 0x8866aa, 1.4);
    this.moon = new T.DirectionalLight(0xffffff, 1.6); this.moon.position.set(16, 34, 6);
    this.moon.castShadow = true; this.moon.shadow.mapSize.set(1024, 1024); this.moon.shadow.bias = -0.0006; this.moon.shadow.normalBias = 0.05;
    Object.assign(this.moon.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 80 });
    this.warm = new T.DirectionalLight(0xffb35a, 0.8); this.warm.position.set(-20, 14, 14);
    s.add(this.hemi, this.moon, this.warm);
    this.lamps = [[-3.8, -10], [4.6, 11.6], [-10, 11.6]].map(([x, z]) => { const l = new T.PointLight(0xfdd358, 26, 13, 1.7); l.position.set(x, 2.8, z); s.add(l); return l; });
    s.fog = new T.Fog(0x2a1a55, 60, 150); s.background = new T.Color();
  }
  setMood(name, k) {
    const m = {
      // Deep night slides into midnight, then first light leaks in for the last stretch before the sun.
      midnight: [0x01134e, 0x6d80f2, 0x2f388c, 1.25, 0x93a9ff, 1.45, 0.75], first: [0x4a46a8, 0xd9b8e8, 0x8a5f98, 1.75, 0xffd2b0, 1.25, 1.1],
      dusk: [0x6e3d9d, 0xffd9ee, 0xa06a98, 2.0, 0xffc9d8, 1.3, 1.3], night: [0x0a157d, 0x98a0f5, 0x5f4290, 1.45, 0xaebcff, 1.35, 0.6], dawn: [0xa698e0, 0xfff0e6, 0xc79ab8, 2.3, 0xfff0c8, 1.8, 1.0],
    }[name];
    const c = new T.Color();
    this.scene.background.lerp(c.set(m[0]), k); this.scene.fog.color.copy(this.scene.background);
    this.hemi.color.lerp(c.set(m[1]), k); this.hemi.groundColor.lerp(c.set(m[2]), k); this.hemi.intensity += (m[3] - this.hemi.intensity) * k;
    this.moon.color.lerp(c.set(m[4]), k); this.moon.intensity += (m[5] - this.moon.intensity) * k; this.warm.intensity += (m[6] - this.warm.intensity) * k;
  }
  // The moon crosses the sky over the night, so the shadows turn like a sundial. f runs from 0 at nightfall to 1 at dawn.
  setMoon(f) { this.moon.position.set(20 - 38 * f, 34, 7 + 3 * Math.sin(f * PI)); }
  // Gold seam light. way: 'main' or 'cellar'. blaze: 0 to 1 while the town turns.
  runSeams(dt, way, glowTo, blaze, map) {
    const k = Math.min(1, dt * 4); SEAM.sFlow.value = (SEAM.sFlow.value + dt * (blaze ? 7 : 4)) % 420;
    SEAM.sWay.value += ((way === 'cellar' ? 1 : 0) - SEAM.sWay.value) * k; SEAM.sGlow.value += (glowTo - SEAM.sGlow.value) * k; SEAM.sBlaze.value += (blaze - SEAM.sBlaze.value) * Math.min(1, dt * 6); SEAM.sMap.value = map;
  }
  ground() {
    const tex = cobbles(); tex.repeat.set(9, 11); this.textures.push(tex);
    const plane = (w, d, x, y, z, mat) => { const m = new T.Mesh(new T.PlaneGeometry(w, d).rotateX(-PI / 2), mat); m.position.set(x, y, z); m.receiveShadow = true; this.scene.add(m); return m; };
    const toonTex = o => new T.MeshToonMaterial({ gradientMap: this.solid.gradientMap, ...o });
    plane(36, 41, 0, 0, 1.6, seams(toonTex({ map: tex })));
    plane(700, 420, 0, -0.06, -60, toonTex({ color: 0x4f7a78 }));
    const b = new Builder();
    b.add(G.box, 0xa98bb0, 0, -0.02, -34, 5.4, 0.08, 34);
    b.add(G.box, 0x8a5a48, 11.6, 0.02, 0, 12.4, 0.05, 5.8);          // the cellar's plank floor
    for (let i = 0; i < 10; i++) b.add(G.box, 0x6d4238, 5.9 + i * 1.25, 0.05, 0, 0.06, 0.02, 5.8);
    this.mesh(b, seams(toon()), false).receiveShadow = true;
  }
  house(x0, x1, z0, z1, h, i) {
    const b = new Builder(), l = new Builder(), w = x1 - x0, d = z1 - z0, x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    b.add(G.box, STONE, x, 0.45, z, w, 0.9, d);
    b.add(G.box, PLASTER[i % 3], x, h / 2 + 0.4, z, w - 0.15, h - 0.8, d - 0.15);
    for (const y of [0.95, h]) b.add(G.box, TIMBER, x, y, z, w + 0.06, 0.18, d + 0.06);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(G.box, TIMBER, x + sx * (w / 2 - 0.06), h / 2 + 0.4, z + sz * (d / 2 - 0.06), 0.22, h - 0.6, 0.22);
    for (const sz of [-1, 1]) for (const f of [-0.27, 0.27]) {
      b.add(G.box, TIMBER, x + f * w, h * 0.62, z + sz * d / 2, 0.95, 1.05, 0.1);
      l.add(G.box, 0xffd873, x + f * w, h * 0.62, z + sz * (d / 2 + 0.02), 0.72, 0.8, 0.12);
      b.add(G.box, TIMBER, x + f * w, h * 0.62, z + sz * (d / 2 + 0.05), 0.07, 0.8, 0.12);
    }
    b.add(G.box, 0x7a3f2c, x, 0.8, z + d / 2, 0.95, 1.6, 0.12); b.add(G.small, GOLD, x + 0.3, 0.8, z + d / 2 + 0.1, 0.06);
    const rh = Math.min(1.9, d * 0.36);                                // cheese roof with holes
    b.add(G.wedge, ROOF, x, h + 0.08 + rh / 3, z, w + 0.6, rh / 1.5, (d + 0.7) / 1.732);
    const slope = Math.atan2(rh, (d + 0.7) / 2);
    for (let k = 0; k < Math.floor(w * 1.6); k++) for (const s of [-1, 1]) {
      const f = 0.2 + ((k * 37 + i * 13) % 60) / 100, px = x0 + 0.35 + (w - 0.7) * ((k * 0.618 + i * 0.3) % 1), r = 0.13 + (k % 3) * 0.07;
      b.add(G.cyl, ROOF2, px, h + 0.08 + rh * (1 - f), z + s * f * (d + 0.7) / 2, r, 0.05, r, s * slope);
    }
    b.add(G.box, STONE, x + w * 0.28, h + rh, z - d * 0.12, 0.5, 1.1, 0.5);
    const mat = this.solid.clone(), lm = this.lit.clone(), m = this.mesh(b, mat); m.castShadow = m.receiveShadow = true;
    const lm2 = this.mesh(l, lm, false);
    const edges = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(w, h, d)), new T.LineBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.75 }));
    edges.position.set(x, h / 2, z); edges.visible = false; this.scene.add(edges);
    this.fade.push({ box: new T.Box3(new T.Vector3(x0, 0, z0), new T.Vector3(x1, h + rh * 0.8, z1)), mats: [mat, lm], meshes: [m, lm2], edges, o: 1 });
  }
  town() {
    const H = [[-10.2, -6.7, -4.2, 1.2, 2.8], [-10.2, -6.7, 1.6, 6.8, 3.1], [7.3, 12, -8, -3.2, 2.9], [12.4, 17.6, -8, -3.2, 3.2], [7, 12, 7, 11.2, 2.6], [12.4, 17.6, 6.6, 11.2, 2.9], [8.7, 13, -16.6, -8.8, 3.2], [13.3, 18, -16.6, -8.8, 3.6]];
    H.forEach((h, i) => this.house(...h, i));
    const b = new Builder(), l = new Builder();
    const low = (x0, x1, z0, z1, h) => { b.add(G.box, STONE, (x0 + x1) / 2, h / 2, (z0 + z1) / 2, x1 - x0, h, z1 - z0); b.add(G.box, STONE2, (x0 + x1) / 2, h, (z0 + z1) / 2, x1 - x0 + 0.16, 0.14, z1 - z0 + 0.16); };
    const bush = (x, z, r, y = 1) => { b.add(G.ball, 0x3c8a6a, x, y, z, r, r * 0.75, r); for (let i = 0; i < 5; i++) b.add(G.small, i % 2 ? 0xffe9f4 : 0xffd23f, x + Math.sin(i * 1.3) * r * 0.75, y + r * 0.45, z + Math.cos(i * 1.3) * r * 0.75, 0.09); };
    low(-10.2, -6.7, -8, -4.6, 0.9); bush(-9, -6.3, 0.95); bush(-7.7, -6.6, 0.75);
    low(-10.2, -3.4, 7.4, 11.3, 0.8); bush(-4.6, 9.2, 0.85); bush(-6, 8.5, 0.7);
    low(3.4, 6.7, 7.3, 11.3, 0.8); bush(4.9, 9, 0.95);
    low(-6.4, -3.2, -8, -6.6, 0.8); low(3.2, 7, -8, -6.6, 0.8); bush(5.2, -7.3, 0.6, 0.95); bush(-5, -7.3, 0.6, 0.95);
    low(7, 17.6, 3, 6.3, 0.8);
    for (let i = 0; i < 6; i++) { b.add(G.cyl, 0x8a4d2c, 8 + i * 1.7, 1.3, 4.7, 0.5, 1, 0.5); b.add(G.cyl, GOLD, 8 + i * 1.7, 1.3, 4.7, 0.52, 0.12, 0.52); }
    // market stall
    b.add(G.box, 0x8a4d2c, -8.4, 1.2, 9.4, 2.6, 0.8, 1.4); for (let i = 0; i < 7; i++) b.add(G.box, i % 2 ? 0xfff2dc : 0x1e98a5, -9.6 + i * 0.4, 2.6, 9.5, 0.4, 0.1, 2.2, 0.25);
    for (const x of [-9.6, -7.2]) b.add(G.rod, TIMBER, x, 1.7, 10.3, 0.07, 1.9, 0.07);
    cheeseWheel(b, -8.9, 1.75, 9.4, 0.36, 0.3); cheeseWheel(b, -8, 1.75, 9.4, 0.36, 0.3);
    // end wall of the cellar, stacked with bait
    low(17.6, 18.4, -3.2, 3.2, 2.2); for (let i = 0; i < 9; i++) cheeseWheel(b, 17, 0.25 + (i % 3) * 0.42, -1.6 + Math.floor(i / 3) * 1.6, 0.55, 0.38);
    // town walls
    const battle = (x0, x1, z, h) => { b.add(G.box, STONE, (x0 + x1) / 2, h / 2, z, x1 - x0, h, 1.3); for (let x = x0 + 0.5; x < x1; x += 1.3) b.add(G.box, STONE2, x, h + 0.3, z, 0.75, 0.7, 1.4); for (let i = 0; i < (x1 - x0) * 1.2; i++) b.add(G.box, i % 2 ? DARK : STONE2, x0 + 0.4 + (i * 1.71) % (x1 - x0 - 0.8), 0.5 + (i * 0.77) % (h - 0.8), z + 0.64, 0.6, 0.28, 0.06); };
    battle(-18, -3.4, -18.2, 3.8); battle(3.4, 18, -18.2, 3.8);
    b.add(G.box, STONE, -16.1, 1.1, 1.8, 1.2, 2.2, 40); for (let z = -17; z < 21; z += 1.5) b.add(G.box, STONE2, -16.1, 2.4, z, 1.3, 0.6, 0.8);
    low(12.5, 13.2, 11.4, 21, 0.9); low(-16, 13, 21.4, 22, 0.6);
    for (const s of [-1, 1]) {
      const x = s * 4.7;
      b.add(G.cyl, STONE, x, 2.9, -18, 1.55, 5.8, 1.55); b.add(G.cyl, STONE2, x, 5.8, -18, 1.75, 0.5, 1.75); b.add(G.cone, ROOF, x, 7.6, -18, 2.05, 3.2, 2.05);
      for (let i = 0; i < 8; i++) b.add(G.small, ROOF2, x + Math.sin(i * 0.8) * (1.6 - (i % 3) * 0.4), 6.6 + (i % 3) * 0.75, -18 + Math.cos(i * 0.8) * (1.6 - (i % 3) * 0.4), 0.22);
      l.add(G.box, 0xffd873, x, 4, -16.45, 0.5, 0.9, 0.1);
      b.add(G.box, 0x6d3f2a, s * 2.95, 1.6, -16.4, 0.2, 3.2, 2.2); b.add(G.box, GOLD, s * 2.93, 2.2, -16.4, 0.24, 0.12, 2.2); b.add(G.box, GOLD, s * 2.93, 1, -16.4, 0.24, 0.12, 2.2);
    }
    for (let i = 0; i < 11; i++) { const a = PI * (i + 0.5) / 11; b.add(G.box, i % 2 ? STONE2 : DARK, 3.1 * Math.cos(a), 2.6 + 2.1 * Math.sin(a), -18.1, 0.95, 0.8, 1.7, 0, 0, a - PI / 2); }
    // clock tower with Sir Tommy keeping watch
    b.add(G.box, STONE, 16, 4, 15.5, 3.4, 8, 3.4); b.add(G.box, STONE2, 16, 8, 15.5, 4, 0.5, 4); b.add(G.wedge, ROOF, 16, 12, 15.5, 4.2, 1.4, 2.4);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(G.box, TIMBER, 16 + sx * 1.6, 9.8, 15.5 + sz * 1.6, 0.25, 3.2, 0.25);
    l.add(G.cyl, 0xfff0b0, 14.25, 6, 15.5, 1, 0.1, 1, 0, 0, PI / 2); b.add(G.box, 0x2c1740, 14.18, 6.3, 15.5, 0.06, 0.7, 0.1); b.add(G.box, 0x2c1740, 14.18, 6, 15.75, 0.06, 0.1, 0.5);
    const t = [15.2, 8.25, 15.6], tommy = new T.Mesh(createCharacter('tommy').body, this.solid);
    tommy.position.set(...t); tommy.castShadow = tommy.receiveShadow = true; this.scene.add(tommy);
    l.add(G.small, 0xffe48a, t[0] - 0.5, t[1] + 0.9, t[2] + 0.4, 0.16);
    // lanterns, crates, pines, mountains
    for (const [x, z] of [[-3.8, -10], [3.7, -10.6], [-10, 11.7], [3.4, 11.7], [-3.6, 11.7], [11.6, 12.2], [-10, -9.2], [6.9, 2.95], [6.9, -2.95], [-3, -16.6], [3, -16.6]]) {
      b.add(G.rod, 0x33204a, x, 1.2, z, 0.07, 2.4, 0.07); b.add(G.cone, 0x33204a, x, 2.95, z, 0.32, 0.3, 0.32); l.add(G.small, 0xffcf5e, x, 2.62, z, 0.2, 0.25, 0.2);
    }
    for (const [x, z, s] of [[-14.8, -15.8, 1], [-13.7, -16.2, 0.8], [7, -15.9, 1.1], [6, -16.4, 0.8], [11, 20.2, 0.9], [-15, 19.8, 1]]) { b.add(G.box, 0x9a5a32, x, s / 2, z, s, s, s, 0, 0.2); b.add(G.box, 0x6d3a22, x, s / 2, z, s * 1.04, s * 0.16, s * 1.04, 0, 0.2); }
    for (let i = 0; i < 34; i++) { const s = i % 2 ? 1 : -1, x = s * (6 + (i * 5.3) % 40), z = -24 - (i * 7.7) % 40, h = 3 + (i % 4); b.add(G.cone, 0x2c6a66, x, h * 0.6, z, 1.5, h, 1.5); b.add(G.cone, 0xd8e4ff, x, h * 0.95, z, 0.75, h * 0.35, 0.75); }
    this.mesh(b); this.mesh(l, this.lit, false);
    const far = new Builder();
    for (let i = 0; i < 13; i++) { const x = -90 + i * 15, h = 26 + (i * 17) % 18; far.add(G.cone, 0x5a56a8, x, h / 2 - 2, -92 - (i % 3) * 9, 17, h, 15); far.add(G.cone, 0xe6e8ff, x, h * 0.8 - 2, -92 - (i % 3) * 9, 6.8, h * 0.42, 6); }
    const fm = this.mesh(far, glow({ fog: true }), false); fm.material.color.set(0x9aa0d8);
    const moon = new T.Mesh(new T.CircleGeometry(6, 32), new T.MeshBasicMaterial({ color: 0xfff2c4, fog: false })); moon.position.set(26, 50, -120); this.scene.add(moon); this.moonDisc = moon;
    const st = []; for (let i = 0; i < 260; i++) st.push(((i * 73) % 280) - 140, 14 + (i * 41) % 90, -130);
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(st, 3)); this.stars = new T.Points(sg, new T.PointsMaterial({ color: 0xfff6dd, size: 2, sizeAttenuation: false, fog: false })); this.scene.add(this.stars);
    // Cat-face banners face the invaders' road, cheese banners face the town.
    const cat = banner('cat'), cheese = banner('cheese'); this.textures.push(cat, cheese);
    // One mesh per design, however many hang.
    const flags = (t, k, spots) => {
      const pos = [], uv = [], w = 0.6 * k, h = 1.2 * k;
      for (const [x, y, z] of spots) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { pos.push(x + a * w, y + b * h, z); uv.push((a + 1) / 2, (b + 1) / 2); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      this.scene.add(new T.Mesh(g, new T.MeshBasicMaterial({ map: t, transparent: true, side: T.DoubleSide })));
    };
    flags(cheese, 1, [-11.5, -8, 8, 11.5].map(x => [x, 2.4, -17.45])); flags(cat, 1.1, [[-3.6, 2.2, -28], [3.6, 2.2, -28], [-3.6, 2.2, -23], [3.6, 2.2, -23]]);
  }
  buildCourt() {
    const g = this.court = new T.Group(); this.scene.add(g);
    const b = new Builder();
    b.add(G.cyl, DARK, 0, 0.0, 0, 6.35, 0.1, 6.35);
    const colors = [0xc0a2d2, 0xb294c8, 0xcdb0dc];
    for (let r = 1; r <= 6; r++) { const n = r * 7; for (let j = 0; j < n; j++) { const a = (j + r * 0.45) * PI * 2 / n; b.add(G.box, colors[(j + r) % 3], r * Math.sin(a), 0.07, r * Math.cos(a), 0.82, 0.08, r === 6 ? 0.5 : 0.86, 0, a); } }
    b.add(G.cyl, GOLD, 0, 0.12, 0, 0.75, 0.1, 0.75); for (let i = 0; i < 10; i++) { const a = i * PI / 5; b.add(G.box, GOLD, Math.sin(a) * 0.85, 0.12, Math.cos(a) * 0.85, 0.25, 0.1, 0.3, 0, a); }
    b.add(G.cyl, 0x7a4a9a, 0, 0.16, 0, 0.35, 0.08, 0.35);
    // the curved wall that swings between the cellar and Main Street (at angle 0 it covers the cellar)
    for (let i = 0; i <= 12; i++) { const a = -ARC_HALF + i * ARC_HALF / 6; const x = Math.cos(a) * ARC_R, z = Math.sin(a) * ARC_R; b.add(G.box, i % 2 ? STONE : STONE2, x, 0.75, z, 0.7, 1.5, 0.68, 0, -a); b.add(G.box, i % 2 ? GOLD : 0xe98a1c, x, 1.55, z, 0.8, 0.2, 0.7, 0, -a); }
    const floor = this.mesh(b, seams(toon(), true), true, g); floor.castShadow = floor.receiveShadow = true;
    // the fixed curb around the turning floor, open at the three exits
    const rim = new Builder();
    for (let i = 0; i < 64; i++) { const a = i / 64 * PI * 2, d = t => Math.abs(Math.atan2(Math.sin(a - t), Math.cos(a - t))); if (d(-PI / 2) < 0.52 || d(0) < 0.47 || d(PI / 2) < 0.54) continue; rim.add(G.box, i % 2 ? STONE : STONE2, Math.cos(a) * 6.75, 0.4, Math.sin(a) * 6.75, 0.6, 0.85, 0.72, 0, -a); if (i % 4 === 0) rim.add(G.cyl, GOLD, Math.cos(a) * 6.75, 0.9, Math.sin(a) * 6.75, 0.2, 0.16, 0.2); }
    this.mesh(rim);
  }
  stores() {
    const b = new Builder();
    for (const [x, z] of STORES) { b.add(G.box, 0x8a4d2c, x, 0.14, z, 3.4, 0.28, 2.4); for (let i = 0; i < 4; i++) b.add(G.box, 0x6d3a22, x - 1.3 + i * 0.87, 0.3, z, 0.1, 0.06, 2.4); }
    b.add(G.cyl, STONE2, HOME[0], 0.12, HOME[1], 1.9, 0.24, 1.9); b.add(G.cyl, GOLD, HOME[0], 0.2, HOME[1], 1.6, 0.14, 1.6);
    this.mesh(b);
    const w = new Builder(); cheeseWheel(w, 0, 0, 0, 0.42, 0.34); for (let i = 0; i < 4; i++) w.add(G.cyl, 0xd97f1c, Math.sin(i * 1.7) * 0.22, 0.165, Math.cos(i * 1.7) * 0.22, 0.07, 0.03, 0.07);
    this.wheelGeo = w.build();
    this.wheels = new T.InstancedMesh(this.wheelGeo, this.solid, 90); this.wheels.castShadow = true; this.wheels.frustumCulled = false; this.scene.add(this.wheels);
    const g = new Builder(); g.add(G.cyl, GOLD, 0, 0, 0, 1.25, 0.75, 1.25, 0, 0, PI / 2); g.add(G.cyl, 0xe3173d, 0, 0, 0, 1.28, 0.42, 1.28, 0, 0, PI / 2);
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) g.add(G.cyl, ROOF2, s * 0.37, Math.sin(i * 0.9) * 0.8, Math.cos(i * 0.9) * 0.8, 0.14 + (i % 3) * 0.05, 0.05, 0.14 + (i % 3) * 0.05, 0, 0, PI / 2);
    this.great = new T.Group(); const gg = g.build(); const m = new T.Mesh(gg, this.solid); m.castShadow = true; this.great.add(m, new T.Mesh(gg, outline(0x2a1530, 0.05))); this.scene.add(this.great);
    this.great.position.set(HOME[0], 1.5, HOME[1]);
  }
  // Position a wheel in one of the two store stacks.
  storeSlot(i, out) {
    const [x, z] = STORES[i % 2], n = Math.floor(i / 2), layer = Math.floor(n / 8), k = n % 8;
    return out.set(x - 1.2 + (k % 4) * 0.82, 0.45 + layer * 0.36, z - 0.45 + Math.floor(k / 4) * 0.9);
  }

  // ---------- traps ----------
  setItem(spot, def, state) {          // state: {type, age, chalk, spent}
    const key = state ? `${state.type}${state.age}${state.chalk ? 'c' : ''}${state.spent ? 's' : ''}` : '';
    const old = this.items[spot];
    if (old && old.key === key) return old;
    if (old) { this.scene.remove(old.group); old.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material !== this.solid) o.material.dispose(); }); delete this.items[spot]; }
    if (!state) return null;
    const it = makeItem(state, def, this.solid); it.key = key; it.group.position.set(def.x, 0, def.z); if (def.side) it.group.rotation.y = PI / 2;
    this.scene.add(it.group); this.items[spot] = it; return it;
  }
  fadeFor(cam, x, z, dt, on) {
    const from = cam.position, to = new T.Vector3(x, 0.9, z), dir = to.clone().sub(from), len = dir.length(), ray = new T.Ray(from, dir.normalize()), hit = new T.Vector3();
    for (const f of this.fade) {
      const block = on && ray.intersectBox(f.box, hit) && hit.distanceTo(from) < len;
      const goal = block ? 0.16 : 1;
      if (f.o === goal) continue;
      f.o += (goal - f.o) * Math.min(1, dt * 9); if (Math.abs(f.o - goal) < 0.02) f.o = goal;
      for (const m of f.mats) { const t = f.o < 1; if (m.transparent !== t) { m.transparent = t; m.depthWrite = !t; m.needsUpdate = true; } m.opacity = f.o; }
      f.edges.visible = f.o < 0.7;
    }
  }
}

const AGE_TINT = [0xffd24d, 0xffa02a, 0xe2701c];
function makeItem({ type, age, chalk, spent }, def, solid) {
  const b = new Builder(), group = new T.Group(), c = spent ? 0x8a8494 : AGE_TINT[age], hole = spent ? 0x6a6476 : 0xb85a10, it = { group, type };
  const w = def.w || 2;
  if (type === 'net') {                // square lattice on four corner pegs
    const r = 1.6;
    for (let i = -3; i <= 3; i++) { b.add(G.box, c, i * r / 3, 0.17, 0, 0.09, 0.07, r * 2); b.add(G.box, c, 0, 0.19, i * r / 3, r * 2, 0.07, 0.09); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.add(G.rod, 0x7a4326, sx * r, 0.35, sz * r, 0.1, 0.7, 0.1); b.add(G.small, c, sx * r, 0.75, sz * r, 0.16); }
  } else if (type === 'wall') {        // tall blocks right across the street
    const n = Math.round(w / 1.15);
    for (let i = 0; i < n; i++) for (let y = 0; y < 2; y++) { const x = (i - (n - 1) / 2) * w / n; b.add(G.box, y % 2 === i % 2 ? c : 0xf2b03c, x, 0.42 + y * 0.8, 0, w / n - 0.05, 0.76, 0.85); for (const s of [-1, 1]) b.add(G.cyl, hole, x + (y ? 0.18 : -0.2), 0.45 + y * 0.8, s * 0.43, 0.13, 0.04, 0.13, PI / 2); b.add(G.cyl, hole, x + 0.1, 1.61, 0.1, 0.12, 0.03, 0.12); }
  } else if (type === 'swiss') {       // round slab with black holes
    b.add(G.cyl, c, 0, 0.1, 0, 1.75, 0.2, 1.75); for (const [x, z, r] of [[0, 0.1, 0.5], [-1, -0.5, 0.36], [0.95, -0.6, 0.4], [-0.75, 0.95, 0.33], [0.9, 0.85, 0.3], [0, -1.15, 0.27]]) b.add(G.cyl, 0x2a1236, x, 0.19, z, r, 0.05, r);
  } else if (type === 'gouda') {
    b.add(G.cyl, DARK, 0, 0.2, 0, 1, 0.4, 1); b.add(G.cyl, GOLD, 0, 0.42, 0, 0.85, 0.08, 0.85);
    const t = new Builder(); t.add(G.box, 0x8a4d2c, 0, 0.75, 0, 0.9, 0.5, 1); t.add(G.cyl, c, 0, 1.15, 0.35, 0.36, 1.7, 0.36, PI / 2); t.add(G.cyl, 0x7a3a8a, 0, 1.15, 1.15, 0.43, 0.2, 0.43, PI / 2); t.add(G.cyl, 0x2a1236, 0, 1.15, 1.27, 0.3, 0.06, 0.3, PI / 2);
    for (const s of [-1, 1]) t.add(G.cyl, GOLD, s * 0.6, 0.75, 0, 0.45, 0.16, 0.45, 0, 0, PI / 2);
    const m = new T.Mesh(t.build(), chalk ? null : solid); it.turret = new T.Group(); it.turret.add(m); group.add(it.turret); m.castShadow = !chalk;
  }
  if (age === 2 && !spent) for (let i = 0; i < 9; i++) b.add(G.small, 0x5a8cff, Math.sin(i * 2.4) * (type === 'wall' ? w / 2.4 : 1.2), type === 'wall' ? 0.5 + (i % 4) * 0.35 : 0.2, type === 'wall' ? 0.42 : Math.cos(i * 2.4) * 1.2, 0.07);
  const body = new T.Mesh(b.build(), solid); body.castShadow = type === 'wall' && !chalk; body.receiveShadow = true; group.add(body); it.body = body;
  if (chalk) { const m = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, wireframe: false }); group.traverse(o => { if (o.isMesh) { o.material = m; o.castShadow = false; } }); }
  if (!chalk && type !== 'gouda') {    // primed glow ring, grey when spent
    const ring = new T.Mesh(type === 'wall' ? new T.PlaneGeometry(w, 1.7).rotateX(-PI / 2) : new T.RingGeometry(type === 'net' ? 2.15 : 1.85, type === 'net' ? 2.35 : 2.05, 40).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: spent ? 0x77718a : 0xffd84a, transparent: true, opacity: spent ? 0.4 : 0.8, depthWrite: false }));
    ring.position.y = 0.06; if (type === 'wall') ring.material.opacity = 0.3; group.add(ring); it.ring = ring;
  }
  if (type === 'wall' && spent) { body.scale.set(1, 0.22, 1.3); }
  return it;
}
