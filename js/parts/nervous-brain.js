// L5 · Brain, spinal cord and meninges.
// Cerebrum = one gyrified ellipsoid split into lobes per hemisphere, a white-matter core, and deep structures inside it.
import * as THREE from 'three';
import { V, L, canalPath, CONUS_Y } from '../rig/landmarks.js';
import { ellipsoid, tube, deform, splitTriangles, merge, lathe } from '../rig/geo.js';

const COL = {
  frontal_lobe: '#5b8def', parietal_lobe: '#f2c14e', temporal_lobe: '#4fc08d', occipital_lobe: '#ec7a5c',
  cerebellum: '#a77ddb', brainstem: '#e0899c', corpus_callosum: '#f5f1e4', thalamus: '#5fc9d6', hippocampus: '#f49ac5', amygdala: '#ff5d6c',
  white_matter: '#efe9dc', ventricles: '#79c2f2', caudate_nucleus: '#9b8cf2', putamen: '#f29b6b', globus_pallidus: '#f7d08a', nucleus_accumbens: '#f26bb5',
  substantia_nigra: '#3a2f3f', insula: '#58c4b0', cingulate_gyrus: '#d7e36b', hypothalamus: '#ff9f6b', pituitary_gland: '#ff7f50',
};
const look = (k, roughness = 0.55) => ({ color: COL[k], roughness });

export default function build({ add }) {
  const c = L.brainCenter, R = V(0.066, 0.052, 0.082);
  const cerebrum = deform(new THREE.SphereGeometry(1, 200, 140), v => {
    v.multiply(R);
    const gyri = 0.0014 * (Math.sin(v.x * 210 + Math.sin(v.z * 120) * 2.2) * Math.sin(v.y * 190 + Math.sin(v.x * 140) * 1.8) + 0.6 * Math.sin(v.z * 330 + v.y * 160 + Math.sin(v.x * 90) * 2));
    const fissure = 0.01 * Math.exp(-(v.x * v.x) / 0.000012) * Math.max(0, v.y / R.y + 0.2); // longitudinal fissure
    const len = v.length();
    v.multiplyScalar((len + gyri - fissure) / len);
  });
  const lobeOf = p => {
    const ax = Math.abs(p.x), side = p.x < 0 ? 'R' : 'L';
    const id = p.y < -0.008 - 0.3 * p.z && p.z > -0.052 && p.z < 0.038 && ax > 0.02 ? 'temporal_lobe' // below the lateral (Sylvian) fissure
      : p.z < -0.05 + 0.15 * p.y ? 'occipital_lobe'
      : p.z > 0.012 - 0.35 * p.y ? 'frontal_lobe' // anterior to the central sulcus
      : 'parietal_lobe';
    return `${id}_${side}`;
  };
  for (const [name, geo] of splitTriangles(cerebrum.toNonIndexed(), lobeOf)) add(name, geo.translate(c.x, c.y, c.z), look(name.slice(0, -2), 0.6));

  const at = (x, y, z) => c.clone().add(V(x, y, z));
  add('cerebral_white_matter', ellipsoid(c, V(0.056, 0.043, 0.07), [0, 0, 0], 64), look('white_matter', 0.7)); // seen when sliced
  const cb = V(0, 1.612, -0.062);
  add('cerebellum', deform(ellipsoid(cb, V(0.05, 0.024, 0.029), [0, 0, 0], 96), v => {
    const d = v.clone().sub(cb), k = 1 + 0.045 * Math.sin(d.y * 1100 + d.z * 120); // folia
    v.copy(cb).addScaledVector(d, k);
  }), look('cerebellum', 0.6));
  add('brainstem', lathe(at(0, -0.02, -0.006), V(0, 1.59, -0.028), [[0, 0], [0.04, 0.0105], [0.18, 0.0115], [0.36, 0.0165], [0.55, 0.0125], [0.85, 0.0085], [1, 0]]), look('brainstem', 0.5));
  add('corpus_callosum', tube([at(0, -0.008, 0.026), at(0, 0.006, 0.033), at(0, 0.017, 0.012), at(0, 0.02, -0.01), at(0, 0.014, -0.03), at(0, 0.002, -0.038)], 0.0042)
    .applyMatrix4(new THREE.Matrix4().makeScale(2.6, 1, 1)), look('corpus_callosum', 0.45));
  add('hypothalamus', ellipsoid(at(0, -0.019, 0.004), V(0.007, 0.006, 0.009), [0, 0, 0], 24), look('hypothalamus', 0.5));
  add('pituitary_gland', merge([
    ellipsoid(at(0, -0.04, 0.012), V(0.0055, 0.0045, 0.005), [0, 0, 0], 20),
    tube([at(0, -0.024, 0.006), at(0, -0.031, 0.009), at(0, -0.037, 0.011)], 0.0012), // infundibulum
  ]), look('pituitary_gland', 0.45));
  for (const [side, s] of [['R', -1], ['L', 1]]) {
    add(`thalamus_${side}`, ellipsoid(at(s * 0.0105, -0.006, -0.008), V(0.009, 0.0085, 0.015), [0, 0, 0], 32), look('thalamus', 0.5));
    add(`hippocampus_${side}`, merge([
      tube([at(s * 0.026, -0.031, 0.017), at(s * 0.029, -0.027, 0), at(s * 0.026, -0.019, -0.018), at(s * 0.017, -0.006, -0.03)], 0.004),
      ellipsoid(at(s * 0.026, -0.031, 0.017), V(0.006, 0.0055, 0.007), [0, 0, 0], 24),
    ]), look('hippocampus', 0.5));
    add(`amygdala_${side}`, ellipsoid(at(s * 0.023, -0.03, 0.03), V(0.0065, 0.006, 0.0075), [0, 0, 0], 32), look('amygdala', 0.5));
    add(`lateral_ventricles_${side}`, merge([
      tube([at(s * 0.011, 0.004, 0.032), at(s * 0.013, 0.009, 0.012), at(s * 0.014, 0.009, -0.01), at(s * 0.02, 0.006, -0.03), at(s * 0.016, 0.006, -0.05)], 0.0035),
      tube([at(s * 0.02, 0.006, -0.03), at(s * 0.028, -0.008, -0.022), at(s * 0.031, -0.02, -0.005), at(s * 0.03, -0.024, 0.008)], 0.003), // temporal horn
    ]), look('ventricles', 0.3));
    add(`caudate_nucleus_${side}`, merge([
      ellipsoid(at(s * 0.019, 0.004, 0.026), V(0.0055, 0.008, 0.009), [0, 0, 0], 24),
      tube([at(s * 0.019, 0.006, 0.022), at(s * 0.02, 0.012, 0.004), at(s * 0.023, 0.009, -0.018), at(s * 0.027, -0.002, -0.03)], 0.003),
    ]), look('caudate_nucleus', 0.5));
    add(`putamen_${side}`, ellipsoid(at(s * 0.03, -0.003, 0.008), V(0.006, 0.011, 0.016), [0, 0, 0], 32), look('putamen', 0.5));
    add(`globus_pallidus_${side}`, ellipsoid(at(s * 0.0225, -0.004, 0.006), V(0.0035, 0.008, 0.011), [0, 0, 0], 24), look('globus_pallidus', 0.5));
    add(`nucleus_accumbens_${side}`, ellipsoid(at(s * 0.009, -0.013, 0.022), V(0.004, 0.004, 0.005), [0, 0, 0], 20), look('nucleus_accumbens', 0.5));
    add(`substantia_nigra_${side}`, ellipsoid(at(s * 0.006, -0.03, -0.004), V(0.0045, 0.0022, 0.004), [0, 0, 0], 20), look('substantia_nigra', 0.6));
    add(`insula_${side}`, ellipsoid(at(s * 0.042, -0.002, 0.008), V(0.004, 0.016, 0.02), [0, 0, 0], 32), look('insula', 0.55));
    add(`cingulate_gyrus_${side}`, tube([at(s * 0.005, 0.007, 0.04), at(s * 0.005, 0.027, 0.02), at(s * 0.005, 0.033, -0.005), at(s * 0.005, 0.028, -0.03), at(s * 0.005, 0.015, -0.045)], 0.0045), look('cingulate_gyrus', 0.55));
  }

  // Spinal cord in the vertebral canal down to the conus medullaris (L1/L2); cauda equina below.
  const canal = canalPath(), cord = canal.filter(p => p.y >= CONUS_Y), cauda = canal.filter(p => p.y <= CONUS_Y + 0.02 && p.y >= 0.95);
  add('spinal_cord', merge([
    tube([V(0, 1.594, -0.028), ...cord], 0.0052, { radius: [[0, 0.0055], [0.15, 0.0062], [0.45, 0.0048], [0.8, 0.0055], [0.97, 0.004], [1, 0.0005]] }),
    tube(cauda, 0.0034),
  ]), 'cord');
}
