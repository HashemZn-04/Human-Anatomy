// The model seam: maps any Object3D's meshes (the procedural rig or a loaded .glb such as Z-Anatomy) to knowledge-base
// entries by name, so picking, layers, focus, isolation, clipping and the inspector work on either.
//   1. naming convention <id>[_L|_R][_<n>]  e.g. "biceps_brachii_R", "skin", "rib_5_L"             (parseName)
//   2. otherwise the entry's English name, Latin name, id or aliases  e.g. "Biceps brachii muscle.l",
//      "Long head of biceps brachii.r", "Right lung", "Humerus.001"                                  (resolveByKnowledge)
// Unmatched meshes stay interactive with a layer guessed from their name.
import * as THREE from 'three';
import { DATA } from './data.js';
import { setModelRoot } from './app.js';

const NAME_RE = /^([a-z0-9_]+?)(?:_([LR]))?(?:_\d+)?$/;
export function parseName(name) {
  const m = NAME_RE.exec(name);
  return m && DATA[m[1]] ? { id: m[1], side: m[2] || null } : null;
}
// "Biceps_brachii.L.001" -> { key: "biceps brachii", side: "L" }
export function normalizeName(raw) {
  let side = null;
  const key = ` ${String(raw).toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `
    .replace(/ 0\d{2}(?= $)/g, ' ')
    .replace(/ (l|left|sin|sinister)(?= )/g, () => { side = 'L'; return ' '; })
    .replace(/ (r|right|dex|dexter)(?= )/g, () => { side = 'R'; return ' '; })
    .replace(/\s+/g, ' ').trim();
  return { key, side };
}
const STOP = / (muscle|musculus|bone|os|nerve|nervus|the)(?= )/g;
const variants = key => [key, key.replace(/s$/, ''), ` ${key} `.replace(STOP, ' ').replace(/\s+/g, ' ').trim()];
let KB = null;
const kb = () => KB ??= Object.values(DATA).map(d => {
  const own = [d.name, d.latin, d.id].filter(Boolean).map(s => normalizeName(s).key);
  return {
    id: d.id,
    exact: new Set(own.flatMap(variants)),
    aliases: new Set((d.aliases || []).map(a => normalizeName(a).key)), // whole name only: "frontal bone" must not hit an alias "frontal"
    contained: [...new Set(own.flatMap(k => [k, k.replace(/s$/, '')]))].filter(k => k.length > 3),
  };
});
export function resolveByKnowledge(raw) {
  const { key, side } = normalizeName(raw);
  if (!key) return null;
  const vs = variants(key), padded = ` ${key} `;
  let best = null;
  for (const e of kb()) {
    if (e.aliases.has(key) || vs.some(v => e.exact.has(v))) return { id: e.id, side };
    for (const k of e.contained) if (padded.includes(` ${k} `) && (!best || k.length > best.len)) best = { id: e.id, len: k.length };
  }
  return best && { id: best.id, side };
}
export const resolveMeshName = name => parseName(name) || resolveByKnowledge(name);
const LAYER_HINTS = [
  [1, /\b(skin|epiderm|dermis|nail|hair|integument)/],
  [5, /(nerve|plexus|ganglion|cerebr|cerebell|brain|gyrus|sulcus|nucleus|thalam|spinal cord|medulla oblongata|\bpons\b|mesencephal|chiasm|meninge|dura mater)/],
  [4, /(artery|arteria|vein|vena|venous|aorta|sinus venosus|lymph|capillar|trunk of|carotid|jugular|saphenous|iliac a|femoral a)/],
  [6, /(bone|vertebra|\bribs?\b|phalan|carpal|tarsal|metacarp|metatars|skull|crani|mandib|maxill|sternum|pelvi|femur|tibia|fibula|humer|radius|\bulna\b|scapul|clavic|patella\b|sacrum|cocc|ilium|ischium|pubis|calcane|talus|hyoid|cartilage|tooth|teeth|menisc|intervertebral disc)/],
  [3, /(heart|lung|liver|kidney|stomach|intestin|colon|bowel|spleen|pancrea|bladder|gland|uter|ovar|testi|prostat|esophag|oesophag|trachea|bronch|larynx|pharynx|tongue|\beye|ear\b|organ)/],
];
export const guessLayer = key => LAYER_HINTS.find(([, re]) => re.test(key))?.[0] ?? 2;
const prettyName = raw => normalizeName(raw).key.replace(/^./, c => c.toUpperCase()) || 'Unnamed part';

// GLTFLoader sanitises .name ("Biceps brachii.l" -> "Biceps_brachiil") but keeps the authored name in userData.name.
const nameOf = o => o.userData.name || o.name;
// Resolve every mesh to an entry and fill userData. Returns the meshes.
export function adopt(root, resolve = resolveMeshName) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root), h = box.max.y - box.min.y, c = new THREE.Vector3(), added = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    let hit = null, named = o;
    for (let p = o; p && !hit; p = p.parent) {
      hit = resolve(nameOf(p));
      if (!nameOf(named) && nameOf(p)) named = p;
    }
    const src = Array.isArray(o.material) ? o.material[0] : o.material; // ponytail: multi-material meshes keep their first material
    o.material = src.emissive ? src.clone() : new THREE.MeshStandardMaterial({ color: src.color ?? 0xd0d0d0, map: src.map ?? null }); // per-mesh opacity/highlight
    new THREE.Box3().setFromObject(o).getCenter(c);
    const d = hit && DATA[hit.id], layer = d ? d.layer : guessLayer(normalizeName(nameOf(named)).key);
    Object.assign(o.userData, {
      id: hit?.id ?? null, side: hit?.side ?? normalizeName(nameOf(o)).side, layer, depth: d?.depth ?? null, sex: d?.sex ?? null, cx: c.x,
      label: hit ? null : prettyName(nameOf(named)), head: c.y > box.min.y + 0.85 * h, baseEmissive: o.material.emissive.clone(),
    });
    o.renderOrder = 10 - layer; // outer layers draw last when transparent
    added.push(o);
  });
  // Names that don't say left/right: a structure with meshes on both sides of the midline is bilateral.
  const unsided = Map.groupBy(added.filter(m => m.userData.id && !m.userData.side), m => m.userData.id);
  for (const list of unsided.values()) {
    const xs = list.map(m => m.userData.cx), eps = 0.01 * h;
    if (Math.min(...xs) < -eps && Math.max(...xs) > eps) list.forEach(m => { m.userData.side = m.userData.cx < -eps ? 'R' : m.userData.cx > eps ? 'L' : null; });
  }
  return added;
}
export const setModel = (root, name, resolve = resolveMeshName) => setModelRoot(root, name, r => adopt(r, resolve));

// ── glTF loading ──
let gltfLoader;
async function externalLoader() {
  const [{ GLTFLoader }, { DRACOLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/loaders/DRACOLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js'),
  ]);
  return new GLTFLoader()
    .setDRACOLoader(new DRACOLoader().setDecoderPath('./vendor/addons/libs/draco/gltf/'))
    .setMeshoptDecoder(MeshoptDecoder);
}
// Stand the model on the floor at human scale (glTF is Y-up).
// ponytail: assumes a full standing body; a lone organ is scaled up to 1.75 m.
export function fitToFloor(object, height = 1.75) {
  const box = new THREE.Box3().setFromObject(object), center = box.getCenter(new THREE.Vector3());
  const s = height / (box.max.y - box.min.y || 1), wrap = new THREE.Group();
  wrap.add(object);
  wrap.scale.setScalar(s);
  wrap.position.set(-center.x * s, -box.min.y * s, -center.z * s);
  return wrap;
}
export async function loadGltf(url, onProgress) {
  const loader = await (gltfLoader ??= externalLoader());
  const gltf = await loader.loadAsync(url, e => e.lengthComputable && onProgress?.(e.loaded / e.total));
  return fitToFloor(gltf.scene);
}
