// L6 · Bones of the upper limb (data/skeleton-upper-limb.json): clavicle, scapula, humerus, radius, ulna, 8 carpals,
// 5 metacarpals, 14 phalanges and the 2 thumb sesamoids. SDF solids on the shared landmarks, authored LEFT and mirrored.
// Joints are made congruent by carving each bone against its partner (offset subtraction, or a bisector split that
// leaves a joint space), and every bone is kept a little under the skin (fit).
import * as THREE from 'three';
import { L, V, mid, finger } from '../rig/landmarks.js';
import { sphere, ellipsoid, cone, box, smooth, subtract, intersect, plane, offset, polygonize } from '../rig/sdf.js';
import { depthBelowSkin, skinNormal } from '../rig/body.js';

const nrm = v => v.clone().normalize();
const cross = (a, b) => new THREE.Vector3().crossVectors(a, b);
const ortho = (v, n) => v.clone().addScaledVector(n, -v.dot(n)).normalize(); // v made perpendicular to unit n
const at = (p, ...t) => { const r = p.clone(); for (let i = 0; i < t.length; i += 2) r.addScaledVector(t[i], t[i + 1]); return r; };
// rotation whose local x axis points along x and local y along y (made perpendicular)
const Q = (x, y) => { const X = nrm(x), Y = ortho(y, X); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, cross(X, Y))); };
const boxed = (f, b) => ((f.box = b), f);
const bbox = pts => pts.reduce((b, p) => [Math.min(b[0], p.x), Math.min(b[1], p.y), Math.min(b[2], p.z), Math.max(b[3], p.x), Math.max(b[4], p.y), Math.max(b[5], p.z)], [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
const overlaps = (a, b) => !a || !b || (a[0] <= b[3] && b[0] <= a[3] && a[1] <= b[4] && b[1] <= a[4] && a[2] <= b[5] && b[2] <= a[5]);

// Bisector split: keep the part of f that is deeper in f than in any neighbour, leaving joint space g at each contact.
function split(f, nbrs, g = 0.0008) {
  const ns = nbrs.filter(n => n !== f && overlaps(f.box, n.box));
  return boxed((x, y, z) => { const a = f(x, y, z); let d = a; for (const n of ns) d = Math.max(d, (a - n(x, y, z) + g) / 2); return d; }, f.box);
}

// Bone shaft: round cones along a smooth curve; r[i] and squash sq[i] = [sx (across, ~ML), sz (~AP)] at each point.
const prof = (a, s) => { const i = Math.min(Math.floor(s), a.length - 2); return a[i] + (a[i + 1] - a[i]) * (s - i); };
function shaft(pts, r, sq = null, k = 0.003, per = 3) {
  const N = pts.length - 1, n = N * per, P = new THREE.CatmullRomCurve3(pts, false, 'centripetal').getPoints(n), parts = [];
  for (let j = 0; j < n; j++) {
    const s0 = j / per, s1 = (j + 1) / per, sm = (s0 + s1) / 2;
    parts.push(cone(P[j], P[j + 1], prof(r, s0), prof(r, s1), sq ? { sx: prof(sq.map(q => q[0]), sm), sz: prof(sq.map(q => q[1]), sm) } : undefined));
  }
  return smooth(k, parts);
}

// Capped cylinder a→b with rounded rims (radial head).
function cyl(a, b, r, rr) {
  const c = mid(a, b), u = b.clone().sub(a), h = u.length() / 2, R = Math.max(r, h) + 0.001;
  u.normalize();
  return boxed((x, y, z) => {
    const px = x - c.x, py = y - c.y, pz = z - c.z, t = px * u.x + py * u.y + pz * u.z;
    const dx = Math.sqrt(Math.max(px * px + py * py + pz * pz - t * t, 0)) - r + rr, dy = Math.abs(t) - h + rr;
    return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - rr;
  }, [c.x - R, c.y - R, c.z - R, c.x + R, c.y + R, c.z + R]);
}

// Plate: 2D polygon (coords along e1, e2 from O) extruded ±h along n = e1×e2, rims rounded by rr, bent by bend(u, v) along n.
function sdPoly(px, py, P) {
  let d = (px - P[0][0]) ** 2 + (py - P[0][1]) ** 2, s = 1;
  for (let i = 0, j = P.length - 1; i < P.length; j = i, i++) {
    const ex = P[j][0] - P[i][0], ey = P[j][1] - P[i][1], wx = px - P[i][0], wy = py - P[i][1];
    const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey))), bx = wx - ex * t, by = wy - ey * t;
    d = Math.min(d, bx * bx + by * by);
    const c1 = py >= P[i][1], c2 = py < P[j][1], c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
}
function plate(O, e1, e2, poly, h, rr, bend = () => 0) {
  e1 = nrm(e1); e2 = ortho(e2, e1);
  const n = cross(e1, e2), pad = h + 0.008;
  return boxed((x, y, z) => {
    const dx = x - O.x, dy = y - O.y, dz = z - O.z, u = dx * e1.x + dy * e1.y + dz * e1.z, v = dx * e2.x + dy * e2.y + dz * e2.z;
    const a = sdPoly(u, v, poly) + rr, b = Math.abs(dx * n.x + dy * n.y + dz * n.z - bend(u, v)) - h + rr;
    return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - rr;
  }, bbox(poly.flatMap(([u, v]) => [-pad, pad].map(w => at(O, e1, u, e2, v, n, w)))));
}

// Keep a bone at least `min` under the skin: shallower vertices are pushed inward along the skin normal.
const stats = [];
function fit(geo, id, min = 0.0018) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  let n = 0, worst = 0;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const d = depthBelowSkin(v);
    if (d >= min) continue;
    n++; worst = Math.max(worst, min - d);
    v.addScaledVector(skinNormal(v), d - min);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  if (n) geo.computeVertexNormals();
  stats.push(`${id.replace(/hand_|_phalanx|metacarpal/g, '')}:${n}/${(worst * 1000).toFixed(1)}`);
  return geo;
}

export default function build({ bilateral }) {
  const out = (id, f, cell) => bilateral(id, fit(polygonize(f, cell), id), 'bone');

  // ── Scapula: a bent triangular plate in the scapular plane (inferior angle → superior angle → glenoid neck) with thick
  // borders, the spine rising from its root to the acromion, the coracoid, and a glenoid congruent with the humeral head.
  const IA = L.scapulaInferiorAngle, SR = L.scapulaSpineRoot, H = L.humeralHead, G = L.glenoid;
  const a2 = nrm(L.scapulaSuperiorAngle.clone().sub(IA)), a1 = ortho(V(0.152, 1.395, -0.045).sub(IA), a2), nA = cross(a1, a2); // nA: costal (anterior) normal
  const bend = u => -1.4 * u * (0.1 - u); // dorsally convex across the blade, flat at the medial border and the neck
  const pl = (u, v, w = 0) => at(IA, a1, u, a2, v, nA, w + bend(u));
  const LAT = [[0.004, 0.006], [0.03, 0.0175], [0.06, 0.031], [0.088, 0.043], [0.1, 0.05]];
  const SUP = [[0.002, 0.128], [0.03, 0.1225], [0.061, 0.1105], [0.0665, 0.1035], [0.0735, 0.106], [0.085, 0.107]];
  const MED = [[0.002, 0.128], [-0.004, 0.115], [-0.011, 0.097], [-0.006, 0.06], [-0.001, 0.025], [0.004, 0.006]];
  const blade = plate(IA, a1, a2, [...LAT, [0.1, 0.075], [0.097, 0.098], ...SUP.slice().reverse(), ...MED.slice(1, -1)], 0.0016, 0.0012, bend);
  const border = (uv, r, w = 0) => shaft(uv.map(([u, v]) => pl(u, v, w)), r);
  // spine: a web in its own plane (base SR → spinoglenoid notch, height dorsal), twisting up laterally into the acromion
  const se1 = nrm(pl(0.083, 0.1045).sub(SR)), sd = ortho(nA.clone().negate(), se1), lift = s => (s > 0.088 ? 0.013 * ((s - 0.088) / 0.039) ** 2 : 0);
  const sp = (s, h) => at(SR, se1, s, sd, h, cross(se1, sd), lift(s));
  const CREST = [[0, 0.003], [0.041, 0.0085], [0.071, 0.0135], [0.095, 0.0185], [0.11, 0.0245], [0.127, 0.029]];
  const AA = V(0.193, 1.4565, -0.052); // acromial angle
  const acromion = plate(V(0.188, 1.462, -0.03), V(1, -0.25, 0), V(0, 0.06, 1), [[0.005, -0.0225], [0.0108, -0.012], [0.0115, 0.004], [0.0105, 0.0145],
    [0.006, 0.0235], [-0.0005, 0.026], [-0.0075, 0.0245], [-0.0098, 0.016], [-0.0108, 0.004], [-0.008, -0.009], [-0.003, -0.019]], 0.0037, 0.0022);
  // glenoid: pear-shaped rim facing anterolaterally, socket cut on a sphere a little larger than the head
  const nf = nrm(V(0.92, 0, 0.33)), si = ortho(V(0.05, 1, 0.2), nf), qg = Q(nf, si), gb = at(G, nf, -0.009);
  const cTip = L.coracoid, cKnee = V(0.1455, 1.4475, -0.005), cBase = V(0.149, 1.436, -0.029);
  const clavRawPieces = [];
  const scapRaw = smooth(0.004,
    blade,
    border(LAT, [0.0034, 0.0038, 0.0047, 0.0057, 0.0062], 0.0008),
    border(SUP, [0.0021, 0.0017, 0.0017, 0.0016, 0.002, 0.0034]),
    border(MED, [0.0024, 0.0024, 0.003, 0.0023, 0.0023, 0.0034]),
    plate(SR, se1, sd, [[0, -0.004], [0.0955, -0.004], [0.102, 0.008], [0.114, 0.019], ...CREST.slice().reverse()], 0.0021, 0.0014, lift),
    shaft([...CREST.map(([s, h]) => sp(s, h)), AA], [0.003, 0.0033, 0.0037, 0.0042, 0.0046, 0.005, 0.005], CREST.map(() => [1.3, 0.8]).concat([[1.3, 0.8]])),
    acromion,
    shaft([pl(0.088, 0.104), cBase, V(0.146, 1.4435, -0.017), cKnee, at(cTip, nrm(cTip.clone().sub(cKnee)), -0.0052)], [0.0062, 0.0078, 0.007, 0.0065, 0.0055]), // coracoid
    cone(pl(0.086, 0.068), at(gb, si, -0.004), 0.0095, 0.0125), cone(pl(0.09, 0.095), at(gb, si, 0.009), 0.0075, 0.0095), // neck
    ellipsoid(at(G, si, -0.0055), [0.0065, 0.015, 0.0135], qg), ellipsoid(at(G, si, 0.0085), [0.0065, 0.0105, 0.0095], qg),
    sphere(L.supraglenoid, 0.004), sphere(L.infraglenoid, 0.0045),
  );
  const socket = sphere(at(H, nrm(H.clone().sub(G)), 0.008), 0.0325);

  // ── Clavicle: S-curve (medial two-thirds convex forward, lateral third concave), round medially, flat laterally.
  const clavRaw = smooth(0.005,
    shaft([V(0.031, 1.454, 0.056), V(0.055, 1.4585, 0.0585), L.clavicleMid, V(0.128, 1.4655, 0.036), V(0.152, 1.467, 0.0155), V(0.17, 1.468, -0.0012), V(0.1758, 1.468, -0.0048)],
      [0.0085, 0.0072, 0.0062, 0.0064, 0.0068, 0.0072, 0.007], [[1, 1], [1, 1], [1, 1.05], [0.85, 1.25], [0.68, 1.5], [0.6, 1.55], [0.6, 1.5]]),
    ellipsoid(V(0.0305, 1.454, 0.056), [0.0085, 0.0105, 0.0095]), // sternal end
    ellipsoid(V(0.146, 1.4615, 0.0165), [0.004, 0.003, 0.0035]), // conoid tubercle
  );
  clavRawPieces.push(clavRaw);
  out('clavicle', split(clavRaw, [acromion]), 0.0014);
  out('scapula', split(subtract(scapRaw, socket, 0.002), [clavRaw]), 0.00125);

  // ── Humerus: hemispherical head (inclined ~135°, retroverted), tubercles and groove, shaft flattening into the
  // epicondyles, trochlea (spool) and capitulum on the elbow axis, olecranon and coronoid fossae.
  const E = L.elbow, ax = nrm(V(1, 0.02, 0.06)), qa = Q(ax, V(0, 1, 0)), hdir = nrm(V(-0.64, 0.707, -0.3));
  const troch = smooth(0.003, ellipsoid(at(E, ax, -0.0175), [0.0055, 0.0118, 0.0118], qa), ellipsoid(at(E, ax, -0.001), [0.0045, 0.0103, 0.0103], qa), cone(at(E, ax, -0.02), at(E, ax, 0.0005), 0.0088));
  const capit = ellipsoid(at(E, ax, 0.0205), [0.0092, 0.0102, 0.0102], qa);
  const humerus = subtract(smooth(0.005,
    intersect(sphere(H, 0.023), plane(hdir.clone().negate(), -H.dot(hdir) - 0.003)),
    ellipsoid(V(0.197, 1.398, -0.0165), [0.019, 0.022, 0.0185]), // metaphysis
    cone(V(0.178, 1.39, -0.026), V(0.191, 1.365, -0.02), 0.008, 0.009), // medial neck (calcar)
    ellipsoid(V(0.2025, 1.4075, -0.0115), [0.0098, 0.0145, 0.0125]), // greater tubercle
    ellipsoid(V(0.1905, 1.402, 0.0045), [0.0068, 0.0085, 0.0072]), // lesser tubercle
    shaft([V(0.1975, 1.375, -0.0175), V(0.2045, 1.32, -0.0195), V(0.2125, 1.26, -0.0225), V(0.2215, 1.2, -0.0255), V(0.2295, 1.16, -0.0285), V(0.2345, 1.135, -0.031)],
      [0.0128, 0.0112, 0.0103, 0.0098, 0.0098, 0.01], [[1, 1], [1, 1], [1.02, 0.98], [1.15, 0.86], [1.45, 0.72], [1.85, 0.62]]),
    cone(V(0.2185, 1.293, -0.016), V(0.2205, 1.258, -0.0135), 0.0026, 0.0033), // deltoid tuberosity
    cone(V(0.219, 1.178, -0.029), V(0.2095, 1.115, -0.036), 0.0042, 0.0055), cone(V(0.243, 1.192, -0.027), V(0.2615, 1.118, -0.0295), 0.0035, 0.005), // supracondylar ridges
    sphere(V(0.2085, 1.1115, -0.0365), 0.0062), ellipsoid(V(0.2625, 1.113, -0.0295), [0.0055, 0.0065, 0.006]), // epicondyles
    ellipsoid(V(0.236, 1.127, -0.031), [0.024, 0.016, 0.0105]), // condyles
    troch, capit),
  smooth(0, ellipsoid(V(0.2305, 1.13, -0.044), [0.0095, 0.0115, 0.0075]), ellipsoid(V(0.2275, 1.125, -0.0155), [0.0065, 0.0065, 0.0075]), // fossae
    cone(V(0.1985, 1.422, 0.0065), V(0.2035, 1.33, -0.001), 0.003)), 0.002); // intertubercular groove
  out('humerus', humerus, 0.0017);

  // ── Ulna: olecranon and coronoid hooked round the trochlea (trochlear notch carved from the humerus), radial notch,
  // subcutaneous posterior border, head and styloid.
  const ulnHead = ellipsoid(L.ulnarHead, [0.0078, 0.0058, 0.0078]);
  const radHead = cyl(V(0.2572, 1.0942, -0.0278), V(0.2577, 1.0852, -0.0262), 0.0105, 0.0022);
  const cor0 = V(0.2295, 1.08, -0.031);
  const ulna = subtract(subtract(smooth(0.004,
    ellipsoid(V(0.2335, 1.119, -0.0535), [0.0095, 0.0135, 0.0125]), // olecranon
    ellipsoid(V(0.2275, 1.1185, -0.04), [0.0085, 0.006, 0.0065]), // olecranon beak
    cone(V(0.2315, 1.1, -0.048), V(0.233, 1.07, -0.039), 0.0105, 0.0095),
    ellipsoid(V(0.229, 1.087, -0.033), [0.0085, 0.0065, 0.0085]),
    cone(cor0, at(L.ulnarCoronoid, nrm(L.ulnarCoronoid.clone().sub(cor0)), -0.0042), 0.0065, 0.0042), // coronoid
    ellipsoid(V(0.2405, 1.0885, -0.031), [0.0065, 0.006, 0.0075]), // radial notch
    shaft([V(0.2335, 1.075, -0.04), V(0.2365, 1.03, -0.0365), V(0.2425, 0.98, -0.031), V(0.2495, 0.93, -0.0245), V(0.2555, 0.893, -0.018), V(0.2605, 0.874, -0.0135)],
      [0.0095, 0.0075, 0.0063, 0.0056, 0.0052, 0.0058], [[1, 1.15], [1, 1.15], [1, 1.1], [1, 1], [1, 1], [1, 1]]),
    shaft([V(0.2325, 1.068, -0.0465), V(0.2375, 1.0, -0.0385), V(0.2465, 0.93, -0.028), V(0.2535, 0.895, -0.0205)], [0.0032, 0.003, 0.0027, 0.0025]), // posterior border
    ulnHead,
    cone(V(0.2575, 0.8655, -0.0165), V(0.258, 0.8585, -0.0162), 0.0032, 0.0017)), // styloid
  offset(humerus, 0.0012)), offset(radHead, 0.001));
  out('ulna', ulna, 0.0015);

  // ── Radius: disc head under the capitulum, neck, tuberosity, laterally bowed shaft, broad distal end with styloid,
  // dorsal tubercle, ulnar notch and the radiocarpal surface (split against the scaphoid and lunate).
  const radDistal = smooth(0.004,
    box(V(0.2895, 0.8665, -0.0065), [0.0185, 0.0085, 0.0098], 0.0055, [0, 0, -0.3]),
    cone(V(0.3015, 0.86, -0.0045), V(0.3065, 0.8505, -0.0042), 0.0055, 0.0025), // styloid
    ellipsoid(V(0.2925, 0.8695, -0.0158), [0.0022, 0.005, 0.0022])); // dorsal (Lister) tubercle
  const radRaw = smooth(0.004, radHead,
    cone(V(0.2575, 1.086, -0.0255), V(0.2565, 1.07, -0.0235), 0.0068, 0.0066), // neck
    ellipsoid(V(0.2545, 1.0625, -0.0205), [0.0048, 0.0085, 0.0052]), // tuberosity
    shaft([V(0.2565, 1.075, -0.0245), V(0.2645, 1.04, -0.0225), V(0.2738, 1.0, -0.0205), V(0.2822, 0.96, -0.0182), V(0.2875, 0.925, -0.0152), V(0.2895, 0.897, -0.0115), V(0.2905, 0.878, -0.0085)],
      [0.0066, 0.0067, 0.0068, 0.0071, 0.0075, 0.0082, 0.0088], [[1, 1], [1.05, 0.95], [1.1, 0.9], [1.15, 0.85], [1.25, 0.82], [1.4, 0.82], [1.55, 0.85]]),
    radDistal);

  // ── Carpus: two rows of packed blobs, split against each other, the radius and the metacarpal bases.
  const carp = {
    scaphoid: smooth(0.004, ellipsoid(V(0.2925, 0.8565, -0.005), [0.0058, 0.0062, 0.0075]), ellipsoid(V(0.3005, 0.8465, 0.0005), [0.006, 0.006, 0.0072]), ellipsoid(V(0.3025, 0.8445, 0.006), [0.0035, 0.0035, 0.0032])),
    lunate: ellipsoid(V(0.2815, 0.855, -0.0045), [0.0062, 0.0068, 0.0085]),
    triquetrum: ellipsoid(V(0.2675, 0.845, -0.0005), [0.006, 0.0068, 0.0078], [0, 0, 0.5]),
    pisiform: ellipsoid(V(0.2645, 0.8405, 0.0092), [0.0045, 0.0055, 0.0052]),
    trapezium: smooth(0.003, ellipsoid(V(0.3045, 0.838, 0.0035), [0.0062, 0.0068, 0.0072]), ellipsoid(V(0.3045, 0.8375, 0.0095), [0.0028, 0.0045, 0.0025])),
    trapezoid: ellipsoid(V(0.2955, 0.8355, -0.0045), [0.0052, 0.0062, 0.0072]),
    capitate: smooth(0.004, sphere(V(0.284, 0.8445, -0.0045), 0.006), ellipsoid(V(0.2845, 0.835, -0.0045), [0.0062, 0.0085, 0.0082])),
    hamate: smooth(0.003, ellipsoid(V(0.2705, 0.836, -0.0035), [0.0075, 0.0088, 0.0082]), cone(V(0.2715, 0.8335, 0.002), V(0.2695, 0.8315, 0.0098), 0.0028, 0.0021)),
  };
  out('radius', split(subtract(subtract(radRaw, offset(humerus, 0.0012)), offset(ulnHead, 0.0012)), [carp.scaphoid, carp.lunate]), 0.0015);

  // ── Metacarpals and phalanges along the finger(d) joint chains; bones stop ~1 mm short of each joint centre and each
  // base is cupped round the head before it. Dorsal = back of the hand (−Z for the fingers; the thumb is turned ~90°).
  const T = finger(1), td = nrm(T[1].clone().sub(T[0])), thumbPalm = ortho(V(-1, 0, 0.3), td);
  const dorsalOf = (d, dir) => ortho(d === 1 ? thumbPalm.clone().negate() : V(0, 0, -1), dir);
  const mcRaw = [], heads = [];
  for (let d = 1; d <= 5; d++) {
    const [a, b] = finger(d), dir = nrm(b.clone().sub(a)), len = a.distanceTo(b), dors = dorsalOf(d, dir), lat = cross(dir, dors), q = Q(lat, dir);
    const k = [0, 1.15, 1, 1, 0.9, 0.86][d];
    heads[d] = ellipsoid(at(b, dir, -0.0056, dors, -0.0005), [0.0046 * k, 0.0052, 0.0056 * k], q);
    mcRaw[d] = smooth(0.003,
      box(at(a, dir, 0.0045, dors, 0.001), [(d === 1 ? 0.0062 : 0.0064) * k, 0.005, 0.0064 * k], 0.0026, q),
      shaft([at(a, dir, 0.007, dors, 0.0008), at(a, dir, len * 0.5, dors, 0.0018), at(b, dir, -0.011, dors, 0.0006)], [0.004 * k, 0.0032 * k, 0.0037 * k]),
      heads[d]);
  }
  const distalRow = [carp.trapezium, carp.trapezoid, carp.capitate, carp.hamate];
  for (const [id, f] of Object.entries(carp)) out(id, split(f, [...Object.values(carp), radDistal, ...mcRaw.slice(1)]), 0.00075);
  for (let d = 1; d <= 5; d++) out(`metacarpal_${d}`, split(mcRaw[d], [...distalRow, ...mcRaw.slice(1)]), 0.0009);

  const KIND = { proximal: [0.0054, 0.0046, 0.0034, 0.0029, 0.0041], middle: [0.0045, 0.0039, 0.0029, 0.0025, 0.0035], distal: [0.0039, 0.0034, 0.0024, 0.0017, 0.0031] };
  for (let d = 1; d <= 5; d++) {
    const j = finger(d), f = [0, 1.18, 1, 1.03, 0.96, 0.86][d];
    let prev = heads[d];
    for (const [i, kind] of (d === 1 ? ['proximal', 'distal'] : ['proximal', 'middle', 'distal']).entries()) {
      const a = j[i + 1], dir = nrm(j[i + 2].clone().sub(a)), dors = dorsalOf(d, dir), lat = cross(dir, dors), q = Q(lat, dir);
      const [bw, bd, s0, s1, hw] = KIND[kind].map(v => v * f), end = kind === 'distal' ? at(j[i + 2], dir, d === 1 ? -0.002 : 0.0005) : at(j[i + 2], dir, -0.001);
      const base = ellipsoid(at(a, dir, 0.0034), [bw, 0.0036, bd], q);
      let tip;
      if (kind === 'distal') tip = ellipsoid(at(end, dir, -0.0022, dors, 0.0006), [hw, 0.0022, 0.0017 * f], q); // tuft under the nail
      else { const c = at(end, dir, -0.0029); tip = smooth(0.002, ...[1, -1].map(s => ellipsoid(at(c, lat, s * 0.0016), [hw * 0.68, 0.003, hw * 0.88], q))); } // bicondylar head
      const raw = smooth(0.003, base, cone(at(a, dir, 0.0062), at(end, dir, kind === 'distal' ? -0.003 : -0.0055), s0, s1, { sx: 1.18, sz: 0.82 }), tip);
      out(`hand_${kind}_phalanx_${d}`, subtract(raw, offset(prev, 0.0011)), 0.0008);
      prev = tip;
    }
  }
  // thumb sesamoids in the palmar plate of the MCP joint, radial and ulnar, either side of flexor pollicis longus
  const radialSide = nrm(cross(thumbPalm, td));
  for (const [id, s] of [['thumb_radial_sesamoid', 1], ['thumb_ulnar_sesamoid', -1]])
    out(id, subtract(sphere(at(T[1], td, -0.0032, thumbPalm, 0.0064, radialSide, s * 0.0033), 0.0024), offset(heads[1], 0.0008)), 0.0005);

  if (/[?&]probe=1/.test(globalThis.location?.search || '')) {
    const dep = { clavMidTop: V(0.095, 1.468, 0.052), acrTop: V(0.19, 1.4655, -0.03), crest: sp(0.071, 0.017), SR, IA, ME: L.medialEpicondyle, LE: L.lateralEpicondyle,
      olecBack: V(0.234, 1.12, -0.066), ulnBorder: V(0.2375, 1.0, -0.0415), US: L.ulnarStyloid, RS: L.radialStyloid, pis: V(0.2645, 0.8405, 0.0144), mc3: at(finger(3)[1], V(0, 0, -1), 0.005) };
    throw new Error(stats.join(' ') + ' | depth mm ' + Object.entries(dep).map(([k, p]) => `${k}:${(depthBelowSkin(p) * 1000).toFixed(1)}`).join(' '));
  }
}
