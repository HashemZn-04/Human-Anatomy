// Signed distance fields (metres, negative inside) and a surface-nets mesher.
// An SDF is a plain function (x, y, z) => distance. Primitives carry .box = [minX, minY, minZ, maxX, maxY, maxZ],
// which unions use to skip far-away children and the mesher uses for its grid bounds.
import * as THREE from 'three';

const arr = p => (p.isVector3 ? [p.x, p.y, p.z] : p);
const withBox = (f, b) => ((f.box = b), f);
const grow = (b, r) => b && [b[0] - r, b[1] - r, b[2] - r, b[3] + r, b[4] + r, b[5] + r];

// Rotation helpers: rows of R^T so local = R^T (p - c). rot = Euler array [x, y, z] (radians) or a Quaternion.
function inverseBasis(rot) {
  if (!rot) return null;
  const q = rot.isQuaternion ? rot : new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot));
  const e = new THREE.Matrix4().makeRotationFromQuaternion(q).elements; // column-major
  return [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]]; // = rows of R^T
}

export function sphere(c, r) {
  const [cx, cy, cz] = arr(c);
  return withBox((x, y, z) => Math.hypot(x - cx, y - cy, z - cz) - r, [cx - r, cy - r, cz - r, cx + r, cy + r, cz + r]);
}

// Approximate ellipsoid distance (Quilez): exact on the surface, good enough elsewhere.
export function ellipsoid(c, radii, rot) {
  const [cx, cy, cz] = arr(c), [a, b, d] = arr(radii), m = inverseBasis(rot), R = Math.max(a, b, d);
  return withBox((x, y, z) => {
    let px = x - cx, py = y - cy, pz = z - cz;
    if (m) [px, py, pz] = [m[0] * px + m[1] * py + m[2] * pz, m[3] * px + m[4] * py + m[5] * pz, m[6] * px + m[7] * py + m[8] * pz];
    const k0 = Math.hypot(px / a, py / b, pz / d), k1 = Math.hypot(px / (a * a), py / (b * b), pz / (d * d));
    return k1 > 1e-12 ? (k0 * (k0 - 1)) / k1 : -Math.min(a, b, d);
  }, [cx - R, cy - R, cz - R, cx + R, cy + R, cz + R]);
}

// Round cone: a capsule from a (radius ra) to b (radius rb). Exact (Quilez's sdRoundCone).
// Optional squash {sx, sz} flattens the cross-section in the limb frame (local x lateral, z anterior, as in geo.lathe).
export function cone(a, b, ra, rb = ra, squash) {
  const A = arr(a), B = arr(b);
  const bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], l2 = bx * bx + by * by + bz * bz, rr = ra - rb, a2 = l2 - rr * rr, il2 = 1 / l2;
  let frame = null, sx = 1, sz = 1;
  if (squash && (squash.sx !== 1 || squash.sz !== 1)) {
    ({ sx = 1, sz = 1 } = squash);
    const Y = new THREE.Vector3(bx, by, bz).normalize();
    const X = new THREE.Vector3().crossVectors(Y, Math.abs(Y.z) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1)).normalize();
    const Z = new THREE.Vector3().crossVectors(X, Y);
    frame = [X, Y, Z];
  }
  const R = Math.max(ra, rb) * Math.max(sx, sz, 1);
  const f = (x, y, z) => {
    let px = x - A[0], py = y - A[1], pz = z - A[2];
    if (frame) { // squash around the axis: scale the lateral (X) and anterior (Z) components
      const [X, Y, Z] = frame, u = (px * X.x + py * X.y + pz * X.z) / sx, w = (px * Z.x + py * Z.y + pz * Z.z) / sz, v = px * Y.x + py * Y.y + pz * Y.z;
      px = u * X.x + v * Y.x + w * Z.x; py = u * X.y + v * Y.y + w * Z.y; pz = u * X.z + v * Y.z + w * Z.z;
    }
    const yy = px * bx + py * by + pz * bz, zz = yy - l2;
    const qx = px * l2 - bx * yy, qy = py * l2 - by * yy, qz = pz * l2 - bz * yy;
    const x2 = qx * qx + qy * qy + qz * qz, y2 = yy * yy * l2, z2 = zz * zz * l2, k = Math.sign(rr) * rr * rr * x2;
    let d;
    if (Math.sign(zz) * a2 * z2 > k) d = Math.sqrt(x2 + z2) * il2 - rb;
    else if (Math.sign(yy) * a2 * y2 < k) d = Math.sqrt(x2 + y2) * il2 - ra;
    else d = (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - ra;
    return frame ? d * Math.min(sx, sz, 1) : d;
  };
  return withBox(f, [Math.min(A[0], B[0]) - R, Math.min(A[1], B[1]) - R, Math.min(A[2], B[2]) - R, Math.max(A[0], B[0]) + R, Math.max(A[1], B[1]) + R, Math.max(A[2], B[2]) + R]);
}

// Chain of round cones through points with per-point radii: tubes, intestines, vessels, bone shafts.
export const chain = (points, radii, k = 0) => {
  const rs = typeof radii === 'number' ? points.map(() => radii) : radii;
  const parts = points.slice(1).map((p, i) => cone(points[i], p, rs[i], rs[i + 1]));
  return k ? smooth(k, parts) : union(parts);
};

// Rounded box: centre, half extents, corner radius, optional rotation.
export function box(c, half, r = 0, rot) {
  const [cx, cy, cz] = arr(c), [hx, hy, hz] = arr(half).map(h => h - r), m = inverseBasis(rot), R = Math.hypot(hx, hy, hz) + r;
  return withBox((x, y, z) => {
    let px = x - cx, py = y - cy, pz = z - cz;
    if (m) [px, py, pz] = [m[0] * px + m[1] * py + m[2] * pz, m[3] * px + m[4] * py + m[5] * pz, m[6] * px + m[7] * py + m[8] * pz];
    const qx = Math.abs(px) - hx, qy = Math.abs(py) - hy, qz = Math.abs(pz) - hz;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
  }, [cx - R, cy - R, cz - R, cx + R, cy + R, cz + R]);
}

// Half-space: keeps the side the normal points away from (p·n < d is inside).
export function plane(n, d) {
  const [nx, ny, nz] = arr(n), l = Math.hypot(nx, ny, nz);
  return (x, y, z) => (x * nx + y * ny + z * nz) / l - d;
}

// Polynomial smooth union with bounding-box culling (a far child can't change the blend).
export function smooth(k, ...fs) {
  fs = fs.flat().filter(Boolean);
  const boxes = fs.map(f => f.box), n = fs.length;
  const f = (x, y, z) => {
    let d = 1e9;
    for (let i = 0; i < n; i++) {
      const b = boxes[i];
      let bd2 = 0;
      if (b) {
        const dx = Math.max(b[0] - x, 0, x - b[3]), dy = Math.max(b[1] - y, 0, y - b[4]), dz = Math.max(b[2] - z, 0, z - b[5]), lim = d + k;
        bd2 = dx * dx + dy * dy + dz * dz;
        if (lim > 0 && bd2 > lim * lim) continue;
      }
      let e = fs[i](x, y, z);
      if (e > 0 && e * e < bd2) e = Math.sqrt(bd2); // approximate SDFs underestimate; never report less than the box distance, so culling can't open a seam
      if (k > 0) {
        const h = Math.max(k - Math.abs(d - e), 0) / k;
        d = Math.min(d, e) - h * h * k * 0.25;
      } else if (e < d) d = e;
    }
    return d;
  };
  return withBox(f, boxes.every(Boolean) ? grow(boxes.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3]), Math.max(a[4], b[4]), Math.max(a[5], b[5])]), k) : undefined);
}
export const union = (...fs) => smooth(0, ...fs);

// a minus b (smoothly when k > 0).
export function subtract(a, b, k = 0) {
  return withBox((x, y, z) => {
    const d1 = a(x, y, z), d2 = -b(x, y, z);
    if (k <= 0) return Math.max(d1, d2);
    const h = Math.max(k - Math.abs(d1 - d2), 0) / k;
    return Math.max(d1, d2) + h * h * k * 0.25;
  }, a.box);
}
export function intersect(a, b, k = 0) {
  return withBox((x, y, z) => {
    const d1 = a(x, y, z), d2 = b(x, y, z);
    if (k <= 0) return Math.max(d1, d2);
    const h = Math.max(k - Math.abs(d1 - d2), 0) / k;
    return Math.max(d1, d2) + h * h * k * 0.25;
  }, a.box || b.box);
}
export const offset = (f, r) => withBox((x, y, z) => f(x, y, z) - r, grow(f.box, Math.max(r, 0)));
// Hollow shell of thickness t (e.g. a skull vault, a ventricle wall).
export const shell = (f, t) => withBox((x, y, z) => Math.abs(f(x, y, z)) - t / 2, grow(f.box, t));
// Warp space before sampling: fn(v) moves a THREE.Vector3 in place (bumps, twists, gyri). Keep warps small.
export function warp(f, fn, pad = 0.01) {
  const v = new THREE.Vector3();
  return withBox((x, y, z) => { fn(v.set(x, y, z)); return f(v.x, v.y, v.z); }, grow(f.box, pad));
}

export function gradient(f, x, y, z, e = 1e-4, out = new THREE.Vector3()) {
  return out.set(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize();
}

// First surface crossing along a ray (origin assumed inside or outside; finds the first sign change). null if none.
export function raySurface(f, o, dir, maxDist = 1, step = 0.004) {
  let t0 = 0, d0 = f(o.x, o.y, o.z);
  for (let t = step; t <= maxDist; t += step) {
    const d = f(o.x + dir.x * t, o.y + dir.y * t, o.z + dir.z * t);
    if ((d0 < 0) !== (d < 0)) {
      let a = t0, b = t; // bisect
      for (let i = 0; i < 20; i++) {
        const m = (a + b) / 2, dm = f(o.x + dir.x * m, o.y + dir.y * m, o.z + dir.z * m);
        if ((dm < 0) === (d0 < 0)) a = m; else b = m;
      }
      return o.clone().addScaledVector(dir, (a + b) / 2);
    }
    t0 = t;
    d0 = d;
  }
  return null;
}

// Corner order: bit 0 = +x, bit 1 = +y, bit 2 = +z. The 12 cube edges as corner pairs.
const EDGES = [];
for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit)) EDGES.push([a, a | bit]);

/**
 * Mesh the zero level set of f with naive surface nets (smooth, watertight, ~2 triangles per surface cell).
 * bounds: [minX, minY, minZ, maxX, maxY, maxZ] (defaults to f.box); cell: grid spacing in metres.
 * Normals come from the SDF gradient; each vertex takes one Newton step onto the surface.
 * ponytail: dense grid (≈8 bytes per node), fine up to ~10M nodes; go sparse/slab-wise if a region needs finer cells.
 */
export function polygonize(f, cell, bounds = f.box) {
  if (!bounds) throw new Error('polygonize: no bounds');
  const pad = 2 * cell, x0 = bounds[0] - pad, y0 = bounds[1] - pad, z0 = bounds[2] - pad;
  const nx = Math.ceil((bounds[3] - bounds[0] + 2 * pad) / cell) + 1, ny = Math.ceil((bounds[4] - bounds[1] + 2 * pad) / cell) + 1, nz = Math.ceil((bounds[5] - bounds[2] + 2 * pad) / cell) + 1;
  const sy = nx, sz = nx * ny, N = nx * ny * nz;
  if (N > 2.2e7) throw new Error(`polygonize: grid too large (${nx}x${ny}x${nz})`);
  const val = new Float32Array(N);
  // Sample in blocks of B cells; a block whose centre is far from the surface can't contain any of it.
  const B = 4, reach = 2 * B * cell * 0.87;
  const active = [];
  for (let bz = 0; bz < nz - 1; bz += B) for (let by = 0; by < ny - 1; by += B) for (let bx = 0; bx < nx - 1; bx += B) {
    const ex = Math.min(bx + B, nx - 1), ey = Math.min(by + B, ny - 1), ez = Math.min(bz + B, nz - 1);
    const d = f(x0 + ((bx + ex) / 2) * cell, y0 + ((by + ey) / 2) * cell, z0 + ((bz + ez) / 2) * cell);
    const far = Math.abs(d) > reach;
    for (let z = bz; z <= ez; z++) for (let y = by; y <= ey; y++) {
      let i = bx + y * sy + z * sz;
      for (let x = bx; x <= ex; x++, i++) val[i] = far ? d : f(x0 + x * cell, y0 + y * cell, z0 + z * cell);
    }
    if (!far) active.push(bx, by, bz, ex, ey, ez);
  }
  const vid = new Int32Array(N).fill(-1), pos = [], corner = new Float64Array(8), off = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1];
  // pass 1: one vertex per surface cell at the mean of its edge crossings
  for (let a = 0; a < active.length; a += 6) {
    const [bx, by, bz, ex, ey, ez] = active.slice(a, a + 6);
    for (let z = bz; z < ez; z++) for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) {
      const i = x + y * sy + z * sz;
      let mask = 0;
      for (let c = 0; c < 8; c++) { corner[c] = val[i + off[c]]; if (corner[c] < 0) mask |= 1 << c; }
      if (mask === 0 || mask === 255) continue;
      let px = 0, py = 0, pz = 0, n = 0;
      for (const [c0, c1] of EDGES) {
        const d0 = corner[c0], d1 = corner[c1];
        if ((d0 < 0) === (d1 < 0)) continue;
        const t = d0 / (d0 - d1);
        px += (c0 & 1) + t * ((c1 & 1) - (c0 & 1));
        py += ((c0 >> 1) & 1) + t * (((c1 >> 1) & 1) - ((c0 >> 1) & 1));
        pz += ((c0 >> 2) & 1) + t * (((c1 >> 2) & 1) - ((c0 >> 2) & 1));
        n++;
      }
      vid[i] = pos.length / 3;
      pos.push(x0 + (x + px / n) * cell, y0 + (y + py / n) * cell, z0 + (z + pz / n) * cell);
    }
  }
  // pass 2: a quad across every grid edge whose ends differ in sign, joining the 4 cells around that edge
  const idx = [], strides = [1, sy, sz];
  for (let a = 0; a < active.length; a += 6) {
    const [bx, by, bz, ex, ey, ez] = active.slice(a, a + 6);
    for (let z = bz; z < ez; z++) for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) {
      const i = x + y * sy + z * sz;
      if (vid[i] < 0) continue;
      const inside = val[i] < 0, xyz = [x, y, z];
      for (let d = 0; d < 3; d++) {
        if ((val[i + strides[d]] < 0) === inside) continue;
        const u = (d + 1) % 3, v = (d + 2) % 3;
        if (!xyz[u] || !xyz[v]) continue;
        const a0 = vid[i], a1 = vid[i - strides[u]], a2 = vid[i - strides[u] - strides[v]], a3 = vid[i - strides[v]];
        if (a1 < 0 || a2 < 0 || a3 < 0) continue;
        if (inside) idx.push(a0, a1, a2, a0, a2, a3);
        else idx.push(a0, a2, a1, a0, a3, a2);
      }
    }
  }
  // Newton step onto the surface + gradient normals
  const nor = new Float32Array(pos.length), g = new THREE.Vector3(), e = cell * 0.25;
  for (let i = 0; i < pos.length; i += 3) {
    let x = pos[i], y = pos[i + 1], z = pos[i + 2];
    gradient(f, x, y, z, e, g);
    const d = Math.max(-cell, Math.min(cell, f(x, y, z)));
    x -= g.x * d; y -= g.y * d; z -= g.z * d;
    pos[i] = x; pos[i + 1] = y; pos[i + 2] = z;
    gradient(f, x, y, z, e, g);
    nor[i] = g.x; nor[i + 1] = g.y; nor[i + 2] = g.z;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  return geo;
}

// Convenience: build a mesh-ready geometry from an SDF at a cell size chosen from its size (≈ 60 cells across the smallest side, clamped).
export function mesh(f, cell) {
  const b = f.box;
  if (!cell) cell = Math.min(0.004, Math.max(0.0007, Math.min(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 24));
  return polygonize(f, cell);
}
