// L1 · Skin: the body SDF meshed in one piece, with painted lips, eyes, brows and areolae (vertex-colour tints).
import * as THREE from 'three';
import { polygonize } from '../rig/sdf.js';
import { bodySDF } from '../rig/body.js';
import { L, V } from '../rig/landmarks.js';
import { LOOKS } from '../rig/looks.js';

const lin = hex => new THREE.Color(hex); // THREE.Color stores linear values
const base = lin(LOOKS.skin.color);
const tint = hex => { const c = lin(hex); return [c.r / base.r, c.g / base.g, c.b / base.b]; };
const LIPS = tint('#b9726b'), SCLERA = tint('#f2efe8'), IRIS = tint('#5a4636'), PUPIL = tint('#121010'), BROW = tint('#5e4637'), AREOLA = tint('#a8705f');

export default function build({ add }) {
  const geo = polygonize(bodySDF(), 0.004, [-0.38, -0.01, -0.2, 0.38, 1.77, 0.24]);
  const p = geo.attributes.position, col = new Float32Array(p.count * 3).fill(1), v = new THREE.Vector3();
  const mix = (i, c, k) => { for (let j = 0; j < 3; j++) col[i * 3 + j] += (c[j] - col[i * 3 + j]) * k; };
  const eyes = [1, -1].map(s => V(L.eye.x * s, L.eye.y, L.eye.z)), fwd = V(0, 0, 1).applyAxisAngle(V(1, 0, 0), 0.08);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    if (v.y > 1.5) {
      // lips: inside the two lip ellipsoids (slightly grown)
      const lu = ((v.x / 0.024) ** 2 + ((v.y - 1.573) / 0.008) ** 2), ll = ((v.x / 0.022) ** 2 + ((v.y - 1.561) / 0.0085) ** 2);
      if (v.z > 0.088 && Math.min(lu, ll) < 1) mix(i, LIPS, Math.min(1, (1 - Math.min(lu, ll)) * 3));
      for (const e of eyes) {
        const d = v.distanceTo(e);
        if (d < 0.0132) {
          const a = v.clone().sub(e).normalize().angleTo(fwd);
          mix(i, a < 0.17 ? PUPIL : a < 0.42 ? IRIS : SCLERA, 1);
        }
      }
      const ax = Math.abs(v.x);
      if (v.z > 0.07 && ax > 0.012 && ax < 0.05 && v.y > 1.656 && v.y < 1.67 + (0.05 - ax) * 0.1) mix(i, BROW, 0.75 * Math.min(1, (0.05 - ax) / 0.01, (ax - 0.012) / 0.006));
    } else if (v.y > 1.25 && v.y < 1.31 && v.z > 0.09) {
      const d = Math.hypot(Math.abs(v.x) - L.nipple.x, v.y - L.nipple.y);
      if (d < 0.011) mix(i, AREOLA, Math.min(1, (0.011 - d) / 0.003));
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  add('skin', geo, 'skin');
}
