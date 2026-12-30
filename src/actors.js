// Draws and poses the characters built in characters.js. Each part is instanced,
// so 20 cats cost the same draw calls as one.
import * as T from 'three';
import { toon, outline } from './geom.js';
import { FACTORIES, PIVOT, createCharacter } from './characters.js';

const root = new T.Matrix4(), part = new T.Matrix4(), tmp = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), s = new T.Vector3(1, 1, 1), white = new T.Color();

export class Troupe {
  constructor(scene, name) {
    const spec = FACTORIES[name];
    this.n = 0; this.parts = [];
    const fill = toon(), line = outline(spec.rim, name === 'bella' || name === 'indy' ? 0.02 : 0.022);
    for (const [k, geo] of Object.entries(createCharacter(name))) {
      const mesh = new T.InstancedMesh(geo, fill, spec.cap);
      mesh.castShadow = k === 'body' || k === 'head' || k === 'cape';
      mesh.frustumCulled = false; mesh.setColorAt(0, white.set(0xffffff));
      const hull = k.startsWith('leg') ? null : new T.InstancedMesh(geo, line, spec.cap);
      if (hull) { hull.frustumCulled = false; hull.instanceMatrix = mesh.instanceMatrix; scene.add(hull); }
      scene.add(mesh);
      this.parts.push({ k, mesh, hull });
    }
    this.cap = spec.cap;
  }
  begin() { this.n = 0; }
  // r: x y z yaw scale, optional pitch/roll/sq (squash). pose: part -> [rx, ry, rz]
  push(r, pose, tint = 0xffffff) {
    if (this.n >= this.cap) return;
    const sq = r.sq || 1, k = r.scale || 1;
    root.compose(v.set(r.x, r.y || 0, r.z), q.setFromEuler(e.set(r.pitch || 0, r.yaw, r.roll || 0, 'YXZ')), s.set(k / Math.sqrt(sq), k * sq, k / Math.sqrt(sq)));
    white.set(tint);
    for (const p of this.parts) {
      const a = pose[p.k] || [0, 0, 0], o = PIVOT[p.k];
      part.compose(v.set(o[0], o[1], o[2]), q.setFromEuler(e.set(a[0], a[1], a[2], 'YXZ')), s.set(1, 1, 1));
      p.mesh.setMatrixAt(this.n, tmp.multiplyMatrices(root, part));
      p.mesh.setColorAt(this.n, white);
    }
    this.n++;
  }
  end() {
    for (const { mesh, hull } of this.parts) {
      mesh.count = this.n; mesh.visible = this.n > 0; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
      if (hull) { hull.count = this.n; hull.visible = this.n > 0; }
    }
  }
}

// Standard poses. t is a running clock, offset per character.
export function pose(kind, t, x = 0) {
  const s = Math.sin, a = s(t * 14) * 0.9;
  switch (kind) {
    case 'run': return { legL: [a], legR: [-a], armL: [-a * 0.8, 0, 0.2], armR: [a * 0.8, 0, -0.2], tail: [0, s(t * 9) * 0.4, 0], cape: [0.45 + s(t * 14) * 0.12, 0, 0], head: [s(t * 14) * 0.05, 0, s(t * 7) * 0.05] };
    case 'swing': return { armL: [-1.7 + x * 2, 0, 0.5], armR: [-1.7 + x * 2, 0, -0.5], cape: [0.9, x * 1.5, 0], head: [-0.15, 0, 0], tail: [0, 0.5, 0] };
    case 'slash': return { armR: [-2.2 + x * 2.6, 0, -0.3], armL: [0.4, 0, 0.3], cape: [0.7, 0, 0] };
    case 'bark': return { head: [-0.35, 0, 0], armL: [0.6, 0, 0.6], armR: [0.6, 0, -0.6], cape: [0.8, 0, 0] };
    case 'reach': return { armL: [-1.5, 0, 0.1], armR: [-1.5, 0, -0.1], legL: [a * 0.8], legR: [-a * 0.8], tail: [0, s(t * 8) * 0.3, 0], cape: [0.2, 0, 0] };
    case 'up': return { armL: [-2.8, 0, 0.3], armR: [-2.8, 0, -0.3], head: [-0.2, 0, 0], cape: [0.3, 0, 0], tail: [0, s(t * 12) * 0.5, 0] };
    case 'dizzy': return { head: [s(t * 5) * 0.2, 0, Math.cos(t * 5) * 0.3], armL: [0, 0, 0.7], armR: [0, 0, -0.7], tail: [0, 0, s(t * 5) * 0.4] };
    case 'flail': return { armL: [-2 + s(t * 22) * 0.8, 0, 0.5], armR: [-2 - s(t * 22) * 0.8, 0, -0.5], legL: [s(t * 20)], legR: [-s(t * 20)], cape: [1, 0, 0], tail: [0, s(t * 20) * 0.6, 0] };
    default: return { head: [s(t * 2) * 0.04, s(t * 0.9) * 0.18, 0], tail: [0, s(t * 3) * 0.35, 0], cape: [0.05 + s(t * 2) * 0.04, 0, 0], armL: [s(t * 2) * 0.06, 0, 0.1], armR: [-s(t * 2) * 0.06, 0, -0.1] };
  }
}
// Rotations may be given short, so fill in the missing axes once here.
const raw = pose;
export const poseOf = (k, t, x) => { const p = raw(k, t, x); for (const n in p) { const r = p[n]; while (r.length < 3) r.push(0); } return p; };
