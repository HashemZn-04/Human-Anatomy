// The canonical body: named anatomical landmarks every builder shares, so bones, muscles, vessels, nerves, organs and
// skin all line up. Metres, feet at y = 0, facing +Z, standing in the anatomical position (palms forward).
// Stature 1.75 m, proportions from adult male anthropometry (ANSUR II means) and standard vertebral levels.
// PAIRED POINTS ARE GIVEN FOR THE LEFT SIDE (+X). Use side(p, s) / SIDES to get the right side (anatomical right = -X).
import * as THREE from 'three';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const SIDES = [['L', 1], ['R', -1]];
export const side = (p, s) => V(p.x * s, p.y, p.z);
export const lerp = (a, b, t) => a.clone().lerp(b, t);
export const mid = (a, b) => lerp(a, b, 0.5);

export const L = {
  // ── Head & face (midline unless paired) ──
  vertex: V(0, 1.75, -0.012),
  glabella: V(0, 1.668, 0.094),
  nasion: V(0, 1.652, 0.088),
  pronasale: V(0, 1.607, 0.118), // nose tip
  subnasale: V(0, 1.592, 0.101),
  stomion: V(0, 1.567, 0.095), // lip junction
  pogonion: V(0, 1.533, 0.09), // chin, most anterior
  menton: V(0, 1.52, 0.077), // chin, lowest
  opisthocranion: V(0, 1.668, -0.104), // back of head
  inion: V(0, 1.634, -0.098), // external occipital protuberance
  basion: V(0, 1.598, -0.012), // anterior margin of foramen magnum
  opisthion: V(0, 1.594, -0.047), // posterior margin of foramen magnum
  sella: V(0, 1.634, 0.012), // pituitary fossa
  hardPalate: V(0, 1.585, 0.06),
  brainCenter: V(0, 1.672, -0.008), // centre of the cerebrum (cerebral radii ≈ 0.066 lateral, 0.052 up, 0.082 AP)
  euryon: V(0.077, 1.678, -0.01), // widest point of the head
  eye: V(0.032, 1.636, 0.072), // eyeball centre (radius 0.012)
  orbitRimLateral: V(0.05, 1.636, 0.07),
  porion: V(0.066, 1.622, -0.008), // external ear canal
  auricle: V(0.074, 1.624, -0.014), // ear centre
  mastoid: V(0.052, 1.597, -0.026), // mastoid process tip
  zygion: V(0.066, 1.618, 0.03), // zygomatic arch, widest
  tmj: V(0.05, 1.616, -0.002), // mandibular condyle
  gonion: V(0.048, 1.55, -0.002), // angle of the mandible
  mentalForamen: V(0.024, 1.537, 0.08),
  hyoid: V(0, 1.515, 0.03), // hyoid body (C3)
  thyroidCartilage: V(0, 1.493, 0.052), // laryngeal prominence (C4-C5)
  cricoid: V(0, 1.472, 0.042), // C6

  // ── Thorax ──
  jugularNotch: V(0, 1.447, 0.06), // suprasternal notch (T2/T3)
  sternalAngle: V(0, 1.398, 0.077), // T4/T5
  xiphisternum: V(0, 1.27, 0.093), // T9
  xiphoidTip: V(0, 1.236, 0.087),
  nipple: V(0.095, 1.28, 0.112),
  sternoclavicular: V(0.022, 1.45, 0.058),
  clavicleMid: V(0.095, 1.462, 0.052),
  acromioclavicular: V(0.178, 1.468, -0.006),

  // ── Shoulder & arm (left) ──
  acromion: V(0.2, 1.462, -0.015), // lateral tip
  coracoid: V(0.152, 1.432, 0.026), // tip
  glenoid: V(0.168, 1.41, -0.022), // centre of the glenoid fossa
  supraglenoid: V(0.17, 1.428, -0.018),
  infraglenoid: V(0.165, 1.385, -0.035),
  scapulaSuperiorAngle: V(0.078, 1.462, -0.098),
  scapulaSpineRoot: V(0.072, 1.425, -0.107), // where the spine meets the medial border
  scapulaInferiorAngle: V(0.088, 1.33, -0.1),
  humeralHead: V(0.188, 1.405, -0.022), // centre (radius ≈ 0.023)
  greaterTubercle: V(0.212, 1.41, -0.008),
  lesserTubercle: V(0.19, 1.405, 0.012),
  surgicalNeck: V(0.198, 1.37, -0.018),
  deltoidTuberosity: V(0.222, 1.27, -0.012),
  elbow: V(0.236, 1.105, -0.03), // centre of the trochlea–capitulum axis
  medialEpicondyle: V(0.203, 1.11, -0.038),
  lateralEpicondyle: V(0.268, 1.112, -0.03),
  olecranon: V(0.234, 1.12, -0.058),
  radialHead: V(0.258, 1.09, -0.026),
  radialTuberosity: V(0.254, 1.062, -0.018),
  ulnarCoronoid: V(0.226, 1.093, -0.022),
  radialStyloid: V(0.31, 0.848, -0.004),
  ulnarStyloid: V(0.258, 0.857, -0.016),
  ulnarHead: V(0.262, 0.866, -0.012),
  wrist: V(0.284, 0.846, -0.004), // midcarpal centre
  pisiform: V(0.264, 0.838, 0.012),

  // ── Pelvis & leg (left) ──
  hip: V(0.088, 0.92, 0.0), // femoral head centre = acetabulum (radius ≈ 0.024)
  asis: V(0.122, 0.99, 0.058),
  aiis: V(0.11, 0.955, 0.048),
  iliacCrest: V(0.138, 1.055, -0.015), // highest lateral point (L4)
  iliacTubercle: V(0.142, 1.04, 0.022),
  psis: V(0.045, 1.005, -0.088),
  sacroiliac: V(0.04, 1.0, -0.066),
  pubicTubercle: V(0.022, 0.91, 0.062),
  symphysis: V(0, 0.902, 0.066), // pubic symphysis (midline)
  ischialSpine: V(0.045, 0.905, -0.036),
  ischialTuberosity: V(0.058, 0.862, -0.04),
  obturatorForamen: V(0.062, 0.885, 0.03),
  greaterTrochanter: V(0.165, 0.925, -0.01),
  lesserTrochanter: V(0.11, 0.872, -0.012),
  knee: V(0.1, 0.49, 0.0), // centre of the knee joint
  medialFemoralCondyle: V(0.078, 0.5, -0.006),
  lateralFemoralCondyle: V(0.122, 0.5, -0.006),
  medialFemoralEpicondyle: V(0.068, 0.515, 0.0),
  lateralFemoralEpicondyle: V(0.132, 0.515, -0.002),
  patella: V(0.1, 0.522, 0.046), // centre
  tibialPlateau: V(0.1, 0.477, 0.0),
  tibialTuberosity: V(0.1, 0.44, 0.036),
  fibularHead: V(0.135, 0.455, -0.02),
  ankle: V(0.1, 0.085, -0.005), // talar dome centre
  medialMalleolus: V(0.077, 0.07, 0.0),
  lateralMalleolus: V(0.124, 0.058, -0.016),
  heel: V(0.1, 0.028, -0.068), // back of the calcaneus
  calcanealTuberosity: V(0.1, 0.006, -0.05), // weight-bearing point
  navicularTuberosity: V(0.078, 0.04, 0.03),
  baseMetatarsal5: V(0.14, 0.022, 0.04),
};

// ── Spine: vertebral body centres. canal = z of the spinal canal centre; r = body half-width; h = body half-height ──
export const SPINE = [
  ['c1', 1.593, -0.018, -0.034, 0.012, 0.006], ['c2', 1.576, -0.01, -0.03, 0.009, 0.009], ['c3', 1.56, -0.006, -0.027, 0.0085, 0.0055],
  ['c4', 1.544, -0.004, -0.025, 0.009, 0.0055], ['c5', 1.528, -0.005, -0.026, 0.0095, 0.0055], ['c6', 1.512, -0.009, -0.03, 0.01, 0.0055],
  ['c7', 1.496, -0.016, -0.037, 0.011, 0.006], ['t1', 1.478, -0.025, -0.047, 0.0115, 0.0065], ['t2', 1.458, -0.035, -0.058, 0.012, 0.0075],
  ['t3', 1.437, -0.044, -0.068, 0.0125, 0.008], ['t4', 1.415, -0.051, -0.075, 0.013, 0.0085], ['t5', 1.392, -0.057, -0.081, 0.0135, 0.009],
  ['t6', 1.368, -0.061, -0.085, 0.014, 0.0095], ['t7', 1.344, -0.063, -0.088, 0.0145, 0.0095], ['t8', 1.319, -0.063, -0.088, 0.015, 0.01],
  ['t9', 1.294, -0.061, -0.087, 0.0155, 0.0105], ['t10', 1.268, -0.057, -0.084, 0.016, 0.011], ['t11', 1.241, -0.051, -0.079, 0.017, 0.0115],
  ['t12', 1.213, -0.044, -0.073, 0.018, 0.012], ['l1', 1.182, -0.035, -0.066, 0.02, 0.013], ['l2', 1.148, -0.027, -0.06, 0.021, 0.0135],
  ['l3', 1.113, -0.021, -0.055, 0.022, 0.014], ['l4', 1.078, -0.02, -0.055, 0.0225, 0.014], ['l5', 1.043, -0.026, -0.06, 0.023, 0.0135],
  ['s1', 1.008, -0.04, -0.072, 0.024, 0.01], ['s2', 0.985, -0.055, -0.082, 0.02, 0.009], ['s3', 0.962, -0.068, -0.09, 0.016, 0.008],
  ['s4', 0.942, -0.076, -0.094, 0.012, 0.007], ['s5', 0.925, -0.08, -0.095, 0.009, 0.006], ['co', 0.9, -0.077, null, 0.006, 0.012],
].map(([id, y, z, canal, r, h]) => ({ id, y, z, canal, r, h, center: V(0, y, z) }));
export const vertebra = id => SPINE.find(v => v.id === id);
// Spinal canal path (foramen magnum → sacral hiatus) and the cord's end (conus medullaris at L1/L2).
export const canalPath = () => [V(0, 1.6, -0.03), ...SPINE.filter(v => v.canal !== null).map(v => V(0, v.y, v.canal))];
export const CONUS_Y = 1.165;

// ── Thoracic cage (left side). Each rib: head at its vertebra → tubercle → angle → lateral sweep → costochondral junction.
// [maxHalfWidth, anteriorEnd (costochondral junction), sternalEnd of the costal cartilage | null (floating)]
const RIBS = [
  [0.062, V(0.036, 1.434, 0.05), V(0.024, 1.432, 0.058)],
  [0.088, V(0.062, 1.402, 0.064), V(0.018, 1.398, 0.075)],
  [0.106, V(0.076, 1.367, 0.076), V(0.017, 1.37, 0.082)],
  [0.118, V(0.086, 1.336, 0.084), V(0.016, 1.345, 0.087)],
  [0.126, V(0.093, 1.305, 0.089), V(0.016, 1.318, 0.091)],
  [0.132, V(0.099, 1.272, 0.092), V(0.016, 1.291, 0.093)],
  [0.136, V(0.102, 1.24, 0.093), V(0.014, 1.27, 0.094)],
  [0.139, V(0.112, 1.205, 0.088), V(0.07, 1.236, 0.097)], // 8-10: cartilage joins the cartilage above
  [0.14, V(0.122, 1.17, 0.078), V(0.096, 1.2, 0.093)],
  [0.139, V(0.13, 1.136, 0.062), V(0.113, 1.166, 0.083)],
  [0.134, V(0.136, 1.112, 0.022), null], // 11-12: floating
  [0.112, V(0.112, 1.122, -0.035), null],
];
export function ribPath(n) { // n = 1..12, LEFT rib, from head to anterior end
  const v = SPINE[6 + n], [W, end] = RIBS[n - 1], y = v.y, z = v.z;
  const head = V(0.016, y + 0.004, z + 0.002), tubercle = V(0.034, y - 0.001, v.canal + 0.004), angle = V(0.056, y - 0.008, v.canal - 0.004);
  const drop = y - end.y, zBack = angle.z, zFront = end.z;
  const lateral = V(W, y - drop * 0.42, zBack + (zFront - zBack) * 0.42);
  const postLat = V(W * 0.84, y - drop * 0.18, zBack + (zFront - zBack) * 0.12);
  const antLat = V(W * 0.86 + end.x * 0.14, y - drop * 0.72, zBack + (zFront - zBack) * 0.8);
  return new THREE.CatmullRomCurve3([head, tubercle, angle, postLat, lateral, antLat, end], false, 'centripetal').getPoints(40);
}
export function costalCartilagePath(n) { // null for ribs 11-12
  const [, end, st] = RIBS[n - 1];
  if (!st) return null;
  const m = mid(end, st).add(V(0, n >= 7 ? 0.01 : 0, 0.006));
  return new THREE.CatmullRomCurve3([end, m, st]).getPoints(12);
}

// ── Hand (left, palm forward, fingers down, thumb lateral). digit 1 = thumb … 5 = little finger.
// Returns joint centres [base of metacarpal (CMC), MCP, PIP, DIP, tip]; the thumb has [CMC, MCP, IP, tip].
const FINGERS = [
  null,
  { cmc: V(0.302, 0.832, 0.008), mcp: V(0.324, 0.797, 0.03), dirs: [V(0.12, -0.96, 0.25)], lens: [0.031, 0.026] },
  { cmc: V(0.298, 0.826, 0.002), mcp: V(0.302, 0.764, 0.008), lens: [0.04, 0.024, 0.019] },
  { cmc: V(0.285, 0.826, 0.0), mcp: V(0.285, 0.76, 0.008), lens: [0.045, 0.028, 0.02] },
  { cmc: V(0.272, 0.828, -0.001), mcp: V(0.27, 0.766, 0.006), lens: [0.042, 0.026, 0.019] },
  { cmc: V(0.26, 0.832, -0.002), mcp: V(0.257, 0.776, 0.003), lens: [0.033, 0.019, 0.017] },
];
export function finger(d) {
  const F = FINGERS[d], pts = [F.cmc, F.mcp];
  if (d === 1) { // thumb: proximal and distal phalanx, pointing down-lateral-forward
    const dir = F.dirs[0].clone().normalize();
    pts.push(pts[1].clone().addScaledVector(dir, F.lens[0]));
    pts.push(pts[2].clone().addScaledVector(dir.applyAxisAngle(V(0, 0, 1), 0.05), F.lens[1]));
    return pts;
  }
  // relaxed fingers: each joint flexes a little more, curling the finger forward (+Z), spreading slightly
  const spread = (d - 3) * -0.06;
  let dir = F.mcp.clone().sub(F.cmc).normalize(), p = F.mcp.clone();
  for (const [i, len] of F.lens.entries()) {
    dir = dir.applyAxisAngle(V(1, 0, 0), -[0.18, 0.2, 0.12][i]).applyAxisAngle(V(0, 0, 1), i === 0 ? spread : 0).normalize();
    p = p.clone().addScaledVector(dir, len);
    pts.push(p);
  }
  return pts;
}

// ── Foot (left). digit 1 = hallux … 5. Joints [tarsometatarsal (base of metatarsal), MTP, PIP, DIP, tip]; the hallux has [TMT, MTP, IP, tip].
const TOES = [
  null,
  [V(0.083, 0.035, 0.07), V(0.083, 0.019, 0.132), V(0.081, 0.017, 0.168), V(0.08, 0.014, 0.2)],
  [V(0.094, 0.04, 0.072), V(0.1, 0.017, 0.141), V(0.102, 0.015, 0.165), V(0.103, 0.013, 0.18), V(0.104, 0.011, 0.192)],
  [V(0.105, 0.038, 0.068), V(0.113, 0.016, 0.135), V(0.116, 0.014, 0.156), V(0.117, 0.012, 0.17), V(0.118, 0.01, 0.181)],
  [V(0.117, 0.034, 0.062), V(0.125, 0.015, 0.125), V(0.128, 0.013, 0.144), V(0.129, 0.011, 0.157), V(0.13, 0.009, 0.167)],
  [V(0.13, 0.028, 0.045), V(0.137, 0.014, 0.112), V(0.14, 0.012, 0.128), V(0.141, 0.01, 0.14), V(0.142, 0.008, 0.15)],
];
export const toe = d => TOES[d].map(p => p.clone());
