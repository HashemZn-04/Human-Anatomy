// Builds the procedural body from one module per region (js/parts/<name>.js, each paired with data/<name>.json).
// Each part exports default function build(ctx). A part that throws is logged and skipped; the rest still load.
import * as THREE from 'three';
import { material } from './looks.js';
import { mirror } from './geo.js';

export const PARTS = [
  'skin',
  'skeleton-skull', 'skeleton-axial', 'skeleton-upper-limb', 'skeleton-lower-limb',
  'muscles-head', 'muscles-neck', 'muscles-trunk', 'muscles-back', 'muscles-upper-limb', 'muscles-hand', 'muscles-hip-thigh', 'muscles-leg-foot',
  'organs-thorax', 'organs-abdomen', 'organs-pelvis', 'organs-head-neck',
  'vessels-head-thorax', 'vessels-abdomen-pelvis', 'vessels-limbs',
  'nervous-brain', 'nervous-cranial-autonomic', 'nervous-spinal-upper', 'nervous-spinal-lower',
];

// onProgress(fraction, partName). Returns { root, report: { parts: {name: {ms, meshes, error?}} } }.
export async function buildRig(onProgress = () => {}, only = null) {
  const root = new THREE.Group(), report = { parts: {} };
  root.name = 'procedural rig';
  const names = only ? PARTS.filter(p => only.includes(p)) : PARTS;
  for (const [i, part] of names.entries()) {
    onProgress(i / names.length, part);
    await new Promise(r => setTimeout(r)); // let the progress bar paint
    const t0 = performance.now(), before = root.children.length;
    // ctx.add(name, geometry, look): name = "<id>", "<id>_L", "<id>_R" (optionally "_<n>" to number repeated pieces).
    const add = (name, geometry, look) => {
      if (!geometry?.attributes?.position?.count) return null;
      if (!geometry.attributes.normal) geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, material(look, geometry));
      mesh.name = name;
      mesh.userData.part = part;
      root.add(mesh);
      return mesh;
    };
    // ctx.bilateral(id, leftGeometry, look): adds <id>_L and its mirror image <id>_R.
    const bilateral = (id, geometry, look) => [add(`${id}_L`, geometry, look), add(`${id}_R`, mirror(geometry), look)];
    try {
      const mod = await import(`../parts/${part}.js`);
      await mod.default({ add, bilateral, part });
      const mine = root.children.slice(before);
      report.parts[part] = { ms: Math.round(performance.now() - t0), meshes: mine.length, triangles: mine.reduce((s, m) => s + (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3, 0) };
    } catch (err) {
      console.error(`[anatomy] part "${part}" failed:`, err);
      report.parts[part] = { ms: Math.round(performance.now() - t0), meshes: root.children.length - before, error: String(err?.stack || err).slice(0, 600) };
    }
  }
  onProgress(1, '');
  return { root, report };
}
