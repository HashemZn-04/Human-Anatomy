// Geometry helpers shared by every part builder. All geometry is baked in world space (metres, +Y up, +Z anterior).
// Author paired structures on the LEFT side (+X) and add them with ctx.bilateral(), which mirrors them to the right.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V } from './landmarks.js';
import { bodySDF, skinHit, underSkin, skinNormal } from './body.js';

export { V };
const TILE = 0.015; // metres per repeat of the muscle-fibre texture

// ── Profiles: a number, [[t, value], ...] (piecewise linear, t in 0..1) or a function t => value ──
export function profile(p) {
  if (typeof p === 'function') return p;
  if (typeof p === 'number') return () => p;
  return t => {
    if (t <= p[0][0]) return p[0][1];
    for (let i = 1; i < p.length; i++) if (t <= p[i][0]) {
      const [t0, v0] = p[i - 1], [t1, v1] = p[i], k = (t - t0) / (t1 - t0 || 1);
      return v0 + (v1 - v0) * (k * k * (3 - 2 * k)); // smoothstep between keys
    }
    return p[p.length - 1][1];
  };
}
// Fusiform muscle radius along its length: tendon → belly (radius r between t0 and t1) → tendon, closed at both ends.
export const belly = (r, { t0 = 0.2, t1 = 0.8, tendon = 0.22, end = 0.02 } = {}) => {
  const rt = r * tendon;
  return profile([[0, 0], [end, rt], [Math.max(t0 - 0.12, end + 0.01), rt], [(t0 + t1) / 2, r], [Math.min(t1 + 0.12, 1 - end - 0.01), rt], [1 - end, rt], [1, 0]]);
};

// ── Sweep: a tube with an elliptical, varying cross-section along a smooth path (muscles, tendons, vessels, nerves) ──
// radius: half-width (profile); flat: thickness / width ratio (profile); up: the direction the THICKNESS axis faces
// (Vector3, or (t, point) => Vector3, e.g. outward from the bone); default = parallel-transported frame.
export function sweep(points, { radius = 0.004, flat = 1, up = null, radial = 12, segments, twist = 0 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal'), len = curve.getLength();
  const n = segments ?? Math.max(6, Math.min(160, Math.round(len / 0.004))), R = profile(radius), F = profile(flat), U = up && (typeof up === 'function' ? up : () => up);
  const pos = [], nor = [], uv = [], idx = [];
  let N = null;
  const T = new THREE.Vector3(), B = new THREE.Vector3(), tmp = new THREE.Vector3(), p = new THREE.Vector3();
  let rAvg = 0;
  for (let i = 0; i <= n; i++) rAvg += R(i / n) / (n + 1);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    curve.getPointAt(t, p);
    curve.getTangentAt(t, T);
    if (U) N = tmp.copy(U(t, p)).addScaledVector(T, -U(t, p).dot(T));
    else if (!N) N = tmp.set(0, 0, 1).cross(T).lengthSq() > 1e-6 ? new THREE.Vector3(0, 0, 1).addScaledVector(T, -T.z) : new THREE.Vector3(1, 0, 0).addScaledVector(T, -T.x);
    else N.addScaledVector(T, -N.dot(T)); // parallel transport
    N.normalize();
    if (twist) N.applyAxisAngle(T, twist * t);
    B.crossVectors(T, N).normalize();
    const r = Math.max(R(t), 0), h = r * F(t);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      pos.push(p.x + B.x * c * r + N.x * s * h, p.y + B.y * c * r + N.y * s * h, p.z + B.z * c * r + N.z * s * h);
      const nx = B.x * c * (h || 1) + N.x * s * (r || 1), ny = B.y * c * (h || 1) + N.y * s * (r || 1), nz = B.z * c * (h || 1) + N.z * s * (r || 1), l = Math.hypot(nx, ny, nz) || 1;
      nor.push(nx / l, ny / l, nz / l);
      uv.push(((j / radial) * Math.PI * 2 * rAvg) / TILE, (t * len) / TILE);
    }
    if (!U) N = N.clone();
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  // flat caps where the profile doesn't close the ends
  for (const [i, dir] of [[0, -1], [n, 1]]) {
    if (R(i / n) <= 1e-5) continue;
    curve.getPointAt(i / n, p);
    curve.getTangentAt(i / n, T);
    const c = pos.length / 3;
    pos.push(p.x, p.y, p.z); nor.push(T.x * dir, T.y * dir, T.z * dir); uv.push(0, 0);
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      if (dir > 0) idx.push(c, a, a + 1); else idx.push(c, a + 1, a);
    }
  }
  return indexed(pos, nor, uv, idx);
}
// Constant-radius tube (nerves, vessels, ducts).
export const tube = (points, r, opts = {}) => sweep(points, { radius: r, radial: 10, ...opts });

function indexed(pos, nor, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  if (!nor) g.computeVertexNormals();
  return g;
}

// ── Slabs: thin solids built on a (u, v) grid. u runs along the fibres, v across. ──
// outer[i][j] / inner[i][j] are point grids; faces are wound so the outer face looks outward.
function slabFromGrids(outer, inner, nu, nv, lenU, lenV) {
  const pos = [], uv = [], idx = [], W = nv + 1, layer = (nu + 1) * W;
  for (const g of [outer, inner]) for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const p = g[i][j];
    pos.push(p.x, p.y, p.z);
    uv.push(((j / nv) * lenV) / TILE, ((i / nu) * lenU) / TILE);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * W + j, b = a + W;
    idx.push(a, a + 1, b, b, a + 1, b + 1); // outer
    idx.push(layer + a, layer + b, layer + a + 1, layer + b, layer + b + 1, layer + a + 1); // inner (reversed)
  }
  const rim = [];
  for (let j = 0; j < nv; j++) rim.push([j, j + 1]);
  for (let i = 0; i < nu; i++) rim.push([i * W + nv, (i + 1) * W + nv]);
  for (let j = nv; j > 0; j--) rim.push([nu * W + j, nu * W + j - 1]);
  for (let i = nu; i > 0; i--) rim.push([i * W, (i - 1) * W]);
  for (const [a, b] of rim) idx.push(a, layer + a, b, b, layer + a, layer + b);
  const g = indexed(pos, null, uv, idx);
  return g;
}
const taperOf = (k, w) => Math.min(1, Math.max(0, Math.min(k, 1 - k) / w)) ** 0.5;

/**
 * patch(ray, opts): a muscle-like slab shrink-wrapped beneath the skin.
 *   ray(u, v) => { o, d }: a point inside the body and an outward direction; the outer face sits `inset` below the skin hit.
 *   thick: profile in metres, either a number or (u, v) => metres; the slab also tapers to 0 over `taper` (fraction) at the borders.
 * Use with around()/radial() below, or any custom ray function. Grid nu (along u, the fibre direction) × nv.
 */
export function patch(ray, { inset = 0.004, thick = 0.008, nu = 28, nv = 14, taper = 0.22, taperU = taper, taperV = taper } = {}) {
  const T = typeof thick === 'function' ? thick : () => thick, outer = [], inner = [];
  for (let i = 0; i <= nu; i++) {
    const ro = [], ri = [];
    for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv, { o, d } = ray(u, v), dir = d.clone().normalize(), start = o.clone();
      for (let k = 0; k < 30 && bodySDF()(start.x, start.y, start.z) > -0.002; k++) start.addScaledVector(dir, -0.003); // start inside the body
      const s = skinHit(start, dir) ?? o.clone().addScaledVector(dir, 0.02);
      const p = underSkin(s, inset), n = skinNormal(p);
      ro.push(p);
      ri.push(p.clone().addScaledVector(n, -Math.max(T(u, v) * taperOf(u, taperU) * taperOf(v, taperV), 0.0002)));
    }
    outer.push(ro);
    inner.push(ri);
  }
  const lenU = outer[0].map((_, j) => outer.reduce((s, row, i) => s + (i ? row[j].distanceTo(outer[i - 1][j]) : 0), 0)).reduce((a, b) => a + b) / (nv + 1);
  const lenV = outer.map(row => row.reduce((s, p, j) => s + (j ? p.distanceTo(row[j - 1]) : 0), 0)).reduce((a, b) => a + b) / (nu + 1);
  return slabFromGrids(outer, inner, nu, nv, lenU, lenV);
}

/**
 * slab(surface, opts): a free-standing sheet (diaphragm, intercostals, retinacula, fascia, mesentery).
 *   surface(u, v) => Vector3 mid-surface point; thick: number or (u, v) => metres; side: +1 grows along the surface
 *   normal (∂u × ∂v), -1 against it, 0 both ways.
 */
export function slab(surface, { thick = 0.003, nu = 24, nv = 12, taper = 0.12, side = 0 } = {}) {
  const T = typeof thick === 'function' ? thick : () => thick, outer = [], inner = [], e = 1e-3;
  for (let i = 0; i <= nu; i++) {
    const ro = [], ri = [];
    for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv, p = surface(u, v);
      const du = surface(Math.min(u + e, 1), v).sub(surface(Math.max(u - e, 0), v)), dv = surface(u, Math.min(v + e, 1)).sub(surface(u, Math.max(v - e, 0)));
      const n = new THREE.Vector3().crossVectors(du, dv).normalize(), t = Math.max(T(u, v) * taperOf(u, taper) * taperOf(v, taper), 0.0002);
      ro.push(p.clone().addScaledVector(n, side >= 0 ? (side ? t : t / 2) : 0));
      ri.push(p.clone().addScaledVector(n, side >= 0 ? (side ? 0 : -t / 2) : -t));
    }
    outer.push(ro);
    inner.push(ri);
  }
  const lenU = surface(0, 0.5).distanceTo(surface(1, 0.5)), lenV = surface(0.5, 0).distanceTo(surface(0.5, 1));
  return slabFromGrids(outer, inner, nu, nv, lenU, lenV);
}

// ── Ray fans for patch() ──
// around(a, b, th0, th1): rays from the axis a→b. u runs from a (u = 0) to b (u = 1) [or u0..u1 along it],
// v sweeps the angle from th0 to th1 (degrees; may be functions of u). Angles: 0 = anterior (+Z), 90 = lateral
// (+X: the LEFT side's lateral), 180 = posterior, -90 = medial. Rays leave the axis horizontally-perpendicular to it.
export function around(a, b, th0, th1, { u0 = 0, u1 = 1 } = {}) {
  const Y = b.clone().sub(a).normalize(), Z = V(0, 0, 1).addScaledVector(Y, -Y.z).normalize(), X = new THREE.Vector3().crossVectors(Y, Z).normalize();
  if (X.x < 0) X.negate(); // +X stays lateral-left whichever way the axis runs
  const A = typeof th0 === 'function' ? th0 : () => th0, B = typeof th1 === 'function' ? th1 : () => th1;
  return (u, v) => {
    const k = u0 + (u1 - u0) * u, th = THREE.MathUtils.degToRad(A(u) + (B(u) - A(u)) * v);
    return { o: a.clone().lerp(b, k), d: Z.clone().multiplyScalar(Math.cos(th)).addScaledVector(X, Math.sin(th)) };
  };
}
// radial(c, map): rays from a centre; map(u, v) => [yaw, pitch] in degrees (yaw: 0 anterior, 90 lateral-left; pitch: + up).
export function radial(c, map) {
  return (u, v) => {
    const [yaw, pitch] = map(u, v).map(THREE.MathUtils.degToRad);
    return { o: c.clone(), d: V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)) };
  };
}
// between(pA(u), pB(u)): rays from an inner curve toward an outer one, v across (pA/pB: u => Vector3, offset: v => Vector3 shift).
export const towards = (inner, outer) => (u, v) => { const o = inner(u, v); return { o, d: outer(u, v).sub(o) }; };

// ── Classic solids ──
// Smooth solid of revolution from a to b; profile = [[t, radius], ...] with 0 radius at both ends; sx/sz squash it.
export function lathe(a, b, prof, sx = 1, sz = 1, seg = 24) {
  const len = a.distanceTo(b);
  const pts = new THREE.SplineCurve(prof.map(([t, r]) => new THREE.Vector2(r, t * len))).getPoints(32);
  pts.forEach(p => { p.x = Math.max(p.x, 0); });
  const y = b.clone().sub(a).normalize(), x = new THREE.Vector3().crossVectors(y, Math.abs(y.z) > 0.9 ? V(1, 0, 0) : V(0, 0, 1)).normalize();
  const m = new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)).scale(V(sx, 1, sz)).setPosition(a);
  return new THREE.LatheGeometry(pts, seg).applyMatrix4(m);
}
export function ellipsoid(c, r, rot = [0, 0, 0], seg = 32) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot));
  return new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75)).applyMatrix4(new THREE.Matrix4().compose(c, q, r.isVector3 ? r : V(...r)));
}
export function deform(geo, fn) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { fn(v.fromBufferAttribute(p, i)); p.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals();
  return geo;
}
// Split a geometry into several by classifying each triangle's centroid: keyOf(centroid) => key. Returns [[key, geometry], ...].
export function splitTriangles(geo, keyOf) {
  const g = geo.index ? geo.toNonIndexed() : geo, pos = g.attributes.position.array, nor = g.attributes.normal.array, out = new Map(), c = new THREE.Vector3();
  for (let i = 0; i < pos.length; i += 9) {
    c.set((pos[i] + pos[i + 3] + pos[i + 6]) / 3, (pos[i + 1] + pos[i + 4] + pos[i + 7]) / 3, (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3);
    const k = keyOf(c);
    if (k == null) continue;
    if (!out.has(k)) out.set(k, { p: [], n: [] });
    const b = out.get(k);
    for (let j = 0; j < 9; j++) { b.p.push(pos[i + j]); b.n.push(nor[i + j]); }
  }
  return [...out].map(([k, b]) => {
    const r = new THREE.BufferGeometry();
    r.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    r.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    return [k, r];
  });
}

// Merge geometries of any kind (indexed or not, with or without uv) into one.
export function merge(geos) {
  geos = geos.filter(Boolean);
  for (const g of geos) if (!g.attributes.normal) g.computeVertexNormals();
  const uv = geos.every(g => g.attributes.uv), indexedAll = geos.every(g => g.index);
  return mergeGeometries(geos.map(g => {
    const src = indexedAll ? g : g.index ? g.toNonIndexed() : g, out = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', ...(uv ? ['uv'] : [])]) out.setAttribute(k, src.attributes[k]);
    if (indexedAll) out.setIndex(src.index);
    return out;
  }));
}

// Mirror across the midline (x → -x), keeping faces outward.
export function mirror(geo) {
  const g = geo.clone().applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1));
  if (g.index) {
    const a = g.index.array;
    for (let i = 0; i < a.length; i += 3) [a[i + 1], a[i + 2]] = [a[i + 2], a[i + 1]];
  } else {
    for (const attr of Object.values(g.attributes)) {
      const s = attr.itemSize, a = attr.array;
      for (let i = 0; i < a.length; i += 3 * s) for (let k = 0; k < s; k++) [a[i + s + k], a[i + 2 * s + k]] = [a[i + 2 * s + k], a[i + s + k]];
    }
  }
  return g;
}
