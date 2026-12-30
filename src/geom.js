// Small geometry helpers: merge painted primitives into single meshes.
import * as T from 'three';

const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), S = new T.Vector3(), C = new T.Color();

export const G = {
  box: new T.BoxGeometry(1, 1, 1),
  ball: new T.SphereGeometry(1, 11, 7),
  small: new T.SphereGeometry(1, 6, 5),
  cyl: new T.CylinderGeometry(1, 1, 1, 14),
  rod: new T.CylinderGeometry(1, 1, 1, 7),
  cone: new T.ConeGeometry(1, 1, 8),
  spike: new T.ConeGeometry(1, 1, 5),
  drum: new T.CylinderGeometry(0.8, 1, 1, 10),
  ring: new T.TorusGeometry(1, 0.16, 4, 14),
  wedge: new T.CylinderGeometry(1, 1, 1, 3, 1, false, Math.PI / 2).rotateZ(Math.PI / 2),
};

// Shapes added while `fine` is set (eyes, gems, inner ears) are drawn, but left out of outlines and shadows.
export class Builder {
  constructor() { this.main = { pos: [], nor: [], col: [] }; this.extra = { pos: [], nor: [], col: [] }; this.fine = false; }
  add(geo, color, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
    M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sz));
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(M);
    C.set(color);
    const p = g.attributes.position.array, n = g.attributes.normal.array, to = this.fine ? this.extra : this.main;
    for (let i = 0; i < p.length; i += 3) {
      to.pos.push(p[i], p[i + 1], p[i + 2]); to.nor.push(n[i], n[i + 1], n[i + 2]); to.col.push(C.r, C.g, C.b);
    }
    g.dispose();
    return this;
  }
  get empty() { return !this.main.pos.length && !this.extra.pos.length; }
  build() {
    const g = new T.BufferGeometry(), all = k => this.main[k].concat(this.extra[k]), p = all('pos'), n = all('nor');
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(all('col'), 3));
    g.userData.shell = this.main.pos.length / 3;
    // Averaged normals keep the inverted-hull outline closed on hard edges.
    const sum = new Map(), out = new Float32Array(p.length);
    const key = i => `${Math.round(p[i] * 500)},${Math.round(p[i + 1] * 500)},${Math.round(p[i + 2] * 500)}`;
    for (let i = 0; i < p.length; i += 3) {
      const k = key(i), s = sum.get(k) || [0, 0, 0];
      s[0] += n[i]; s[1] += n[i + 1]; s[2] += n[i + 2]; sum.set(k, s);
    }
    for (let i = 0; i < p.length; i += 3) {
      const s = sum.get(key(i)), l = Math.hypot(...s) || 1;
      out[i] = s[0] / l; out[i + 1] = s[1] / l; out[i + 2] = s[2] / l;
    }
    g.setAttribute('hull', new T.BufferAttribute(out, 3));
    return g;
  }
}

// The same shape without its fine detail. Shares the original's buffers, so it costs no memory.
export function shellOf(geo) {
  const n = geo.userData.shell; if (!n || n === geo.attributes.position.count) return geo;
  const g = new T.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
  g.setDrawRange(0, n); return g;
}

const steps = new T.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, T.RedFormat);
steps.needsUpdate = true;
export const toon = (o = {}) => new T.MeshToonMaterial({ vertexColors: true, gradientMap: steps, ...o });
export const glow = (o = {}) => new T.MeshBasicMaterial({ vertexColors: true, ...o });
// Gold light that runs along dark seams toward whichever way out of the court is open.
// It is painted into materials the street already uses, so it adds no draw calls.
//   sFlow: running clock   sWay: 0 Main Street, 1 the cellar   sGlow: strength   sBlaze: the whole court lights up   sMap: 1 on the planning map
export const SEAM = { sFlow: { value: 0 }, sWay: { value: 0 }, sGlow: { value: 0 }, sBlaze: { value: 0 }, sMap: { value: 0 } };
const SEAM_GLSL = `
uniform float sFlow, sWay, sGlow, sBlaze, sMap; varying vec3 vSeam; varying float vLow;
// Returns how far off the path a point is, how far along it, and how lit that stretch is.
vec3 pathMain(vec2 p) { return vec3(p.x, p.y + 6., smoothstep(-13., -7., p.y) * (1. - smoothstep(11., 14., p.y))); }
vec3 pathCellar(vec2 p) {
  if (p.y < -6.) return vec3(p.x, p.y + 6., smoothstep(-13., -7., p.y));
  if (p.x > 6.) return vec3(p.y, 9.42 + p.x - 6., 1. - smoothstep(14., 16.8, p.x));
  vec2 d = vec2(6. - p.x, p.y + 6.); return vec3(length(d) - 6., atan(d.y, d.x + .0001) * 6., 1.);
}
float stream(vec3 s, float wide) {
  float side = exp(-s.x * s.x / wide), run = fract((s.y + abs(s.x) * .85 - sFlow) / 4.2);
  return side * s.z * (.42 + 1.5 * pow(run, 2.4) * (1. - smoothstep(.93, 1., run)));
}
vec3 seamLight(float mask) {
  vec2 p = vSeam.xz; float r = length(p), wide = mix(3.4, 1.5, sMap);
  float f = mix(stream(pathMain(p), wide), stream(pathCellar(p), wide), sWay);
  float ring = sBlaze * (1. - smoothstep(6., 6.6, r)) * (.7 + .5 * sin(r * 3.2 - sFlow * 5.));
  float lit = max(mask, sMap * .85);
  return vec3(1., .66, .16) * (f * sGlow + ring * 1.3) * (lit + .15 * (1. - lit));
}
`;
// `court`: seams are the low dark gaps between raised blocks. Otherwise they are the dark lines in the paving.
export function seams(mat, court) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, SEAM);
    s.vertexShader = 'varying vec3 vSeam; varying float vLow;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeam = (modelMatrix * vec4(position, 1.)).xyz; vLow = position.y;');
    s.fragmentShader = SEAM_GLSL + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += seamLight(${court ? '1. - smoothstep(.054, .078, vLow)' : '1. - smoothstep(.08, .135, dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)))'});`);
  };
  mat.customProgramCacheKey = () => 'seams' + !!court;
  return mat;
}
export function outline(color = 0x1b1028, width = 0.03) {
  const m = new T.MeshBasicMaterial({ color, side: T.BackSide });
  m.onBeforeCompile = s => {
    s.vertexShader = 'attribute vec3 hull;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + hull * ${width.toFixed(4)};`);
  };
  m.customProgramCacheKey = () => 'hull' + width;
  return m;
}
