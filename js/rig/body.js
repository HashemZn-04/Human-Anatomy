// The body surface as one signed distance field, sculpted from landmarks. It is meshed into the skin, and it is the
// surface every superficial muscle is shrink-wrapped to (geo.patch), so the muscle coat follows the body's shape.
import * as THREE from 'three';
import { cone, ellipsoid, sphere, box, smooth, subtract, intersect, plane, union, gradient, raySurface } from './sdf.js';
import { L, V, side, lerp, finger, toe } from './landmarks.js';

const S = (p, s) => side(p, s);

function hand(s) {
  const P = p => S(p, s);
  const fingers = [1, 2, 3, 4, 5].map(d => {
    const j = finger(d).map(P), r = d === 1 ? [0.0125, 0.0105, 0.0095, 0.0085] : [0.0105, 0.0094, 0.0085, 0.0077, 0.0068].map(x => x * (d === 5 ? 0.88 : d === 4 ? 0.96 : 1));
    const parts = [];
    for (let i = d === 1 ? 0 : 1; i < j.length - 1; i++) parts.push(cone(j[i], j[i + 1], r[i], r[i + 1]));
    return union(parts);
  });
  const w = P(L.wrist);
  const palm = box(P(V(0.284, 0.8, 0.002)), [0.036, 0.037, 0.0115], 0.0105, [0.04, 0, s * 0.03]);
  const thenar = ellipsoid(P(V(0.309, 0.815, 0.014)), [0.016, 0.028, 0.013], [0.1, 0, s * -0.35]);
  const hypothenar = ellipsoid(P(V(0.262, 0.807, 0.008)), [0.011, 0.03, 0.011]);
  const heel = ellipsoid(P(V(0.284, 0.838, 0.0)), [0.03, 0.018, 0.014]);
  return smooth(0.006, smooth(0.0035, fingers.slice(1)), fingers[0], palm, thenar, hypothenar, heel, ellipsoid(w, [0.026, 0.016, 0.017]));
}

function arm(s) {
  const P = p => S(p, s);
  const elbow = P(L.elbow), wrist = P(L.wrist);
  return smooth(0.022,
    ellipsoid(P(V(0.2, 1.385, -0.014)), [0.044, 0.068, 0.05], [0, 0, s * 0.12]), // deltoid
    cone(P(V(0.205, 1.36, -0.016)), P(V(0.237, 1.12, -0.03)), 0.045, 0.036), // upper arm core
    ellipsoid(P(V(0.224, 1.235, 0.008)), [0.025, 0.075, 0.025], [0, 0, s * 0.13]), // biceps
    ellipsoid(P(V(0.222, 1.25, -0.05)), [0.03, 0.085, 0.027], [0, 0, s * 0.13]), // triceps
    ellipsoid(elbow.clone().add(V(0, 0.004, 0)), [0.038, 0.03, 0.034]),
    sphere(P(L.olecranon), 0.014),
    cone(P(V(0.24, 1.08, -0.026)), wrist.clone().add(V(0, 0.016, 0)), 0.039, 0.023, { sx: 1.2, sz: 0.78 }), // forearm
    ellipsoid(P(V(0.247, 1.02, -0.012)), [0.041, 0.085, 0.034], [0.06, 0, s * 0.17]), // forearm muscle bellies
    ellipsoid(P(V(0.272, 1.06, -0.008)), [0.02, 0.06, 0.022], [0.05, 0, s * 0.2]), // brachioradialis ridge
  );
}

function leg(s) {
  const P = p => S(p, s);
  return smooth(0.03,
    cone(P(V(0.092, 0.9, -0.005)), P(V(0.1, 0.52, 0.0)), 0.087, 0.052), // thigh core
    ellipsoid(P(V(0.112, 0.69, 0.03)), [0.058, 0.16, 0.052], [0, 0, s * -0.05]), // quadriceps
    ellipsoid(P(V(0.078, 0.555, 0.022)), [0.032, 0.055, 0.035]), // vastus medialis teardrop
    ellipsoid(P(V(0.1, 0.71, -0.042)), [0.052, 0.15, 0.046]), // hamstrings
    ellipsoid(P(V(0.06, 0.775, 0.0)), [0.046, 0.1, 0.055]), // adductors
    ellipsoid(P(V(0.14, 0.86, -0.012)), [0.04, 0.07, 0.065]), // hip / gluteus medius over the trochanter
    ellipsoid(P(V(0.1, 0.49, -0.004)), [0.05, 0.05, 0.048]), // knee
    ellipsoid(P(L.patella), [0.024, 0.027, 0.014]),
    cone(P(V(0.1, 0.46, -0.006)), P(V(0.1, 0.1, -0.014)), 0.047, 0.026), // leg core
    ellipsoid(P(V(0.092, 0.36, -0.038)), [0.042, 0.1, 0.04]), // gastrocnemius medial head
    ellipsoid(P(V(0.115, 0.375, -0.035)), [0.034, 0.08, 0.035]), // lateral head
    ellipsoid(P(V(0.112, 0.33, 0.018)), [0.02, 0.1, 0.02]), // tibialis anterior
    sphere(P(L.medialMalleolus), 0.014), sphere(P(L.lateralMalleolus), 0.013),
  );
}

function foot(s) {
  const P = p => S(p, s);
  const toes = [1, 2, 3, 4, 5].map(d => {
    const j = toe(d).map(P), r = (d === 1 ? [0.014, 0.0125, 0.011, 0.0105] : [0.0095, 0.008, 0.0072, 0.0066, 0.006]).map(x => x * (1 - (d - 2) * 0.06 * (d > 1)));
    return union(j.slice(1).slice(0, -1).map((p, i) => cone(p, j[i + 2], r[i + 1], r[i + 2])));
  });
  const body = smooth(0.02,
    ellipsoid(P(V(0.1, 0.032, -0.04)), [0.029, 0.031, 0.031]), // heel
    ellipsoid(P(V(0.104, 0.04, 0.03)), [0.04, 0.034, 0.075], [0, s * -0.08, 0]), // midfoot
    ellipsoid(P(V(0.108, 0.024, 0.115)), [0.048, 0.02, 0.035], [0, s * -0.2, 0]), // ball of the foot
    cone(P(V(0.1, 0.12, -0.014)), P(V(0.1, 0.06, -0.008)), 0.025, 0.029, { sx: 1, sz: 1.12 }), // ankle
  );
  // flat sole, medial arch
  const sole = plane(V(0, -1, 0), -0.001);
  const arch = ellipsoid(P(V(0.074, 0.0, 0.04)), [0.014, 0.012, 0.045]);
  return intersect(subtract(smooth(0.008, body, smooth(0.003, toes)), arch, 0.012), sole, 0.004);
}

function head() {
  const brows = cone(V(-0.044, 1.664, 0.078), V(0.044, 1.664, 0.078), 0.009);
  const eyeHole = [1, -1].map(s => ellipsoid(S(V(0.032, 1.636, 0.086), s), [0.017, 0.011, 0.013], [0, 0, s * -0.1]));
  const eyes = [1, -1].map(s => sphere(S(L.eye, s), 0.0122));
  const lids = [1, -1].map(s => ellipsoid(S(V(0.032, 1.642, 0.075), s), [0.016, 0.007, 0.012]));
  const ears = [1, -1].map(s => smooth(0.004,
    ellipsoid(S(L.auricle, s), [0.006, 0.03, 0.017], [0.15, s * 0.35, s * 0.08]),
    ellipsoid(S(V(0.071, 1.605, -0.01), s), [0.007, 0.011, 0.009]))); // lobule
  const jaw = [1, -1].map(s => cone(S(L.gonion, s).add(V(0, 0.004, 0)), S(V(0.014, 1.532, 0.074), s), 0.014, 0.012)); // mandible body
  const ramus = [1, -1].map(s => cone(S(L.tmj, s).add(V(-0.004, -0.008, 0)), S(L.gonion, s).add(V(-0.002, 0.006, 0)), 0.012, 0.013));
  const face = smooth(0.016,
    ellipsoid(V(0, 1.672, -0.006), [0.077, 0.083, 0.1]), // cranium
    ellipsoid(V(0, 1.622, -0.052), [0.064, 0.05, 0.056]), // occiput over the posterior cranial fossa (cerebellum)
    ellipsoid(V(0, 1.613, 0.044), [0.057, 0.05, 0.052]), // midface
    ...[1, -1].map(s => ellipsoid(S(V(0.052, 1.618, 0.048), s), [0.013, 0.011, 0.018])), // cheekbones
    ellipsoid(V(0, 1.572, 0.057), [0.04, 0.03, 0.045]), // mouth region
    ...jaw, ...ramus,
    ellipsoid(V(0, 1.533, 0.077), [0.018, 0.014, 0.013]), // chin
    brows,
  );
  const nose = smooth(0.006,
    cone(V(0, 1.65, 0.089), V(0, 1.611, 0.113), 0.0065, 0.0095),
    ellipsoid(V(0, 1.606, 0.111), [0.0105, 0.0095, 0.0095]),
    ellipsoid(V(0, 1.599, 0.103), [0.017, 0.0085, 0.0095]), // alae
  );
  const lips = smooth(0.004, ellipsoid(V(0, 1.573, 0.097), [0.021, 0.0055, 0.0075]), ellipsoid(V(0, 1.561, 0.095), [0.019, 0.006, 0.0075]));
  const mouthLine = cone(V(-0.021, 1.567, 0.104), V(0.021, 1.567, 0.104), 0.0012);
  let h = smooth(0.006, face, nose, lips);
  h = subtract(h, union(eyeHole), 0.006);
  h = smooth(0.003, h, ...eyes, ...lids);
  h = subtract(h, mouthLine, 0.002);
  return smooth(0.005, h, ...ears);
}

function torso() {
  return smooth(0.035,
    cone(V(0, 1.45, -0.012), V(0, 1.6, -0.018), 0.06, 0.05, { sx: 1, sz: 0.9 }), // neck
    ellipsoid(V(0, 1.447, -0.022), [0.175, 0.05, 0.08]), // shoulder girdle (clavicles, upper trapezius)
    ...[1, -1].map(s => cone(S(V(0.05, 1.592, -0.018), s), S(V(0.016, 1.455, 0.062), s), 0.013, 0.011)), // sternocleidomastoids
    ellipsoid(L.thyroidCartilage.clone().add(V(0, 0, 0.004)), [0.011, 0.013, 0.008]),
    ...[1, -1].map(s => cone(S(V(0.03, 1.535, -0.045), s), S(V(0.165, 1.462, -0.028), s), 0.03, 0.022)), // upper trapezius slope
    ellipsoid(V(0, 1.31, -0.016), [0.15, 0.2, 0.112]), // rib cage
    ...[1, -1].map(s => ellipsoid(S(V(0.085, 1.358, 0.062), s), [0.078, 0.056, 0.04], [0.1, 0, s * -0.12])), // pectorals
    ellipsoid(V(0, 1.4, -0.06), [0.13, 0.08, 0.065]), // upper back
    ...[1, -1].map(s => ellipsoid(S(V(0.12, 1.255, -0.06), s), [0.05, 0.12, 0.07], [0, 0, s * 0.15])), // latissimus
    ellipsoid(V(0, 1.1, -0.012), [0.135, 0.14, 0.098]), // abdomen
    ellipsoid(V(0, 1.12, 0.045), [0.09, 0.12, 0.045]), // rectus abdominis
    ...[1, -1].map(s => ellipsoid(S(V(0.112, 1.06, -0.015), s), [0.04, 0.08, 0.07])), // flanks
    ...[1, -1].map(s => cone(S(V(0.03, 1.3, -0.1), s), S(V(0.032, 1.0, -0.094), s), 0.03, 0.032)), // erector spinae
    ellipsoid(V(0, 0.958, -0.018), [0.156, 0.105, 0.11]), // pelvis / hips
    ellipsoid(V(0, 0.95, 0.035), [0.1, 0.07, 0.05]), // lower abdomen
    ...[1, -1].map(s => ellipsoid(S(V(0.072, 0.9, -0.08), s), [0.08, 0.09, 0.07], [0.15, 0, 0])), // buttocks
  );
}

let SDF = null;
// The body SDF (negative inside the skin).
export function bodySDF() {
  if (SDF) return SDF;
  // Blend torso + arm + leg per side, then join the two sides with a hard union: one big smooth union would let the
  // thighs melt into each other at the crotch.
  const t = torso(), halves = [1, -1].map(s => smooth(0.035, t, smooth(0.02, arm(s), hand(s)), smooth(0.03, leg(s), foot(s))));
  SDF = smooth(0.012, union(halves), head());
  return SDF;
}

// Point on the skin hit by a ray from inside (origin) outward along dir; null if none within maxDist.
export const skinHit = (origin, dir, maxDist = 0.5) => raySurface(bodySDF(), origin, dir.clone().normalize(), maxDist, 0.002);
// Move a point onto the surface lying `inset` metres beneath the skin (along the SDF gradient).
const _g = new THREE.Vector3();
export function underSkin(p, inset) {
  const f = bodySDF();
  for (let i = 0; i < 4; i++) {
    const d = f(p.x, p.y, p.z) + inset;
    gradient(f, p.x, p.y, p.z, 1e-4, _g);
    p.addScaledVector(_g, -d);
    if (Math.abs(d) < 1e-5) break;
  }
  return p;
}
export const skinNormal = p => gradient(bodySDF(), p.x, p.y, p.z, 1e-4);
export const depthBelowSkin = p => -bodySDF()(p.x, p.y, p.z);
