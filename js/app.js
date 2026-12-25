// Core: renderer and scene, view state (layers, isolation, ghosts, hidden, clipping), camera tweening and picking.
// The DOM lives in ui.js; it subscribes through `hooks`.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import { DATA, descendants } from './data.js';

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree; // fast raycasts over ~2000 meshes
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

/* ── Config ── */
export const LAYERS = {
  1: { name: 'Integumentary', detail: 'Skin', color: '#e4b89e', on: false, opacity: 1, peel: 0 },
  2: { name: 'Muscular', detail: 'Muscle, tendon, ligament', color: '#c94a44', on: true, opacity: 1, peel: 0 },
  3: { name: 'Organs', detail: 'Viscera, glands, senses', color: '#d9907e', on: true, opacity: 1, peel: 0 },
  4: { name: 'Cardiovascular', detail: 'Arteries, veins, lymph', color: '#d1394a', on: true, opacity: 1, peel: 0 },
  5: { name: 'Nervous', detail: 'Brain, cord, nerves', color: '#f4d548', on: true, opacity: 1, peel: 0 },
  6: { name: 'Skeletal', detail: 'Bones, cartilage, teeth', color: '#eee5d3', on: true, opacity: 1, peel: 0 },
};
export const PICK_MIN = 0.35; // layers fainter than this are click-through
const GHOST = 0.08; // opacity of meshes auto-faded because they block the focused part
export const HOME = { eye: new THREE.Vector3(0.29, 0.96, 2.71), target: new THREE.Vector3(0, 0.859, 0) };
const SELECT_COLOR = new THREE.Color('#22d3ee');
const UP = new THREE.Vector3(0, 1, 0);
export const hooks = { select() {}, layers() {}, buttons() {} }; // filled by ui.js

/* ── Renderer, scene, camera ── */
export const canvas = document.getElementById('scene');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.localClippingEnabled = true;

export const scene = new THREE.Scene();
scene.background = new THREE.Color('#0a0f1c');
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
scene.add(new THREE.HemisphereLight('#dbe7ff', '#3a2a24', 0.9));
const keyLight = new THREE.DirectionalLight('#ffffff', 1.8);
keyLight.position.set(2, 4, 3);
const rimLight = new THREE.DirectionalLight('#7fb4ff', 1.3);
rimLight.position.set(-3, 2, -3);
scene.add(keyLight, rimLight);

export const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 20);
camera.position.copy(HOME.eye);
export const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, minDistance: 0.03, maxDistance: 7 });
controls.target.copy(HOME.target);

{ // soft floor glow
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d'), grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(56,189,248,0.28)');
  grd.addColorStop(1, 'rgba(56,189,248,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.1, 64), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
}

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
export const outline = new OutlinePass(new THREE.Vector2(1, 1), scene, camera);
Object.assign(outline, { edgeStrength: 5, edgeGlow: 0.5, edgeThickness: 1.5 });
outline.visibleEdgeColor.set('#38e1ff');
outline.hiddenEdgeColor.set('#38e1ff'); // faint skin and ghosts write depth too, so "hidden" would apply to almost every selection
composer.addPass(outline);
composer.addPass(new OutputPass());

/* ── View state ── */
export const meshes = [];
export const state = {
  schematics:true, excluded: new Set(['fascia','sheath','abdominalSheet']), solo: null, sex: 'M', isolated: false,
  hovered: null, hoverGroup: new Set(),
  sel: null, group: new Set(), // sel = { id, side, mesh? }; group = its meshes
  ghosts: new Set(), hidden: new Set(),
};
export const clip = { on: false, axis: 'x', pos: 0.5, flip: false, scope: 'head' };
export const clipPlane = new THREE.Plane();
const CLIP_PLANES = [clipPlane];
const inScope = m => clip.scope === 'body' || m.userData.head;
export let pickables = [];
let presentIds = new Set();
export const present = m => (!m.userData.sex || m.userData.sex === state.sex) && (state.schematics || m.userData.source!=='schematic');
export const presentIdSet = () => presentIds;

// Called after meshes change (model load, sex switch): which ids are present, and the depth range per layer.
export function indexMeshes() {
  presentIds = new Set();
  for (const L of Object.values(LAYERS)) L.maxDepth = 1;
  for (const m of meshes) {
    if (!present(m)) continue;
    if (m.userData.id) presentIds.add(m.userData.id);
    const L = LAYERS[m.userData.layer];
    if (L && m.userData.depth) L.maxDepth = Math.max(L.maxDepth, m.userData.depth);
  }
  // a group is present when any descendant is
  for (const id of Object.keys(DATA)) if (!presentIds.has(id) && [...descendants(id)].some(c => presentIds.has(c))) presentIds.add(id);
}

// The selection a picked mesh stands for: its structure on its side.
export const selectionOf = m => (m ? (m.userData.id ? { id: m.userData.id, side: m.userData.side, mesh: m } : { id: null, side: null, mesh: m }) : null);
// All meshes of a selection; a group selects every descendant (on the same side when a side is given).
export function meshesOf(sel) {
  if (!sel) return [];
  if (!sel.id) return [sel.mesh];
  if (sel.partner) {
    const nerve=DATA[sel.id].layer===5?sel.id:sel.partner;
    const muscle=nerve===sel.id?sel.partner:sel.id;
    const muscleMeshes=meshesOf({id:muscle,side:sel.side});
    const trunk=meshes.filter(m=>present(m)&&m.userData.id===nerve && (!sel.side||!m.userData.side||sel.side===m.userData.side));
    return [...muscleMeshes,...trunk];
  }
  const ids = new Set([sel.id, ...descendants(sel.id)]);
  return meshes.filter(m => ids.has(m.userData.id) && present(m) && (!sel.side || !m.userData.side || m.userData.side === sel.side));
}

// Cut face: the clipped mesh's back faces drawn flat — reads as a solid section without stencils.
function capOf(m) {
  if (!m.userData.cap) {
    const cap = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ color: (m.userData.sectionColor || m.material.color).clone().multiplyScalar(0.82), side: THREE.BackSide, clippingPlanes: CLIP_PLANES }));
    cap.userData.capOf = m;
    cap.renderOrder = m.renderOrder;
    m.add(cap);
    m.userData.cap = cap;
  }
  return m.userData.cap;
}

export function refresh() {
  needsRender=true;
  pickables = [];
  for (const m of meshes) {
    const ud = m.userData, L = LAYERS[ud.layer], on = state.solo ? state.solo === ud.layer : L.on;
    const shown = on && !state.excluded.has(ud.tissue) && !(ud.depth && ud.depth <= L.peel) && !state.hidden.has(m);
    let o = !present(m) ? 0 : state.isolated ? (state.group.has(m) ? 1 : 0) : shown ? L.opacity : 0;
    if (state.sel?.partner && state.isolated && ud.layer===2) o*=.48;
    if (!state.isolated && state.ghosts.has(m)) o = Math.min(o, GHOST);
    const mat = m.material, transparent = o < 0.999, clipped = clip.on && inScope(m);
    if (mat.transparent !== transparent) { mat.transparent = transparent; mat.needsUpdate = true; }
    if (!!mat.clippingPlanes !== clipped) { mat.clippingPlanes = clipped ? CLIP_PLANES : null; mat.needsUpdate = true; }
    if(ud.sectionColor){
      const side=(clipped&&!transparent)||ud.tissue==='skin'?THREE.FrontSide:THREE.DoubleSide;
      if(mat.side!==side){mat.side=side;mat.needsUpdate=true;}
    }
    mat.opacity = o;
    mat.depthWrite = !transparent;
    m.visible = o > 0.005;
    if (clipped && !transparent && m.visible) capOf(m).visible = true;
    else if (ud.cap) ud.cap.visible = false;
    if (m.visible && o >= PICK_MIN && !state.ghosts.has(m)) pickables.push(m);
  }
  if (state.hovered && !pickables.includes(state.hovered)) setHover(null);
}
function paint(m) {
  const e = m.material.emissive;
  if (state.group.has(m)) e.copy(SELECT_COLOR).multiplyScalar(0.3);
  else if (state.hoverGroup.has(m)) e.copy(m.material.color).multiplyScalar(m.material.vertexColors ? .12 : .3);
  else e.copy(m.userData.baseEmissive);
}
export const labelOf = sel => !sel ? '' : (DATA[sel.id]?.name ?? sel.mesh?.userData.label ?? sel.id) + (sel.side ? (sel.side === 'L' ? ' (left)' : ' (right)') : '');
const centerOf = m => new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());

/* ── Camera tween & deep-zoom focus ── */
let tween = null;
const _q = new THREE.Quaternion();
// Orbit (slerp the view direction) rather than lerp the position, so the camera swings around the body, not through it.
export function flyTo(eye, target, ms = 1000) {
  const o0 = camera.position.clone().sub(controls.target), o1 = eye.clone().sub(target), d0 = o0.clone().normalize();
  tween = { t0: controls.target.clone(), t1: target.clone(), d0, q: new THREE.Quaternion().setFromUnitVectors(d0, o1.clone().normalize()), l0: o0.length(), l1: o1.length(), start: performance.now(), ms };
  setHover(null);
}
function stepTween(now) {
  const k = Math.min(1, Math.max(0, (now - tween.start) / tween.ms)), e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
  controls.target.lerpVectors(tween.t0, tween.t1, e);
  const dir = tween.d0.clone().applyQuaternion(_q.identity().slerp(tween.q, e));
  camera.position.copy(controls.target).addScaledVector(dir, tween.l0 * (tween.l1 / tween.l0) ** e);
  if (k === 1) { tween = null; pointer.dirty = pointer.in; }
}
controls.addEventListener('start', () => { tween = null; });

// The screen area the HUD leaves uncovered (set by ui.js); the projection is offset so the orbit target sits in its centre.
export const hud = { rect: () => ({ left: 0, right: innerWidth, top: 0, bottom: innerHeight, w: innerWidth, h: innerHeight }) };
export function fitDistance(radius, margin = 1.25) {
  const f = hud.rect(), t = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const frac = Math.max(0.25, Math.min((f.bottom - f.top) / f.h, (camera.aspect * (f.right - f.left)) / f.w));
  return Math.max((radius / Math.sin(Math.atan(t * frac))) * margin, 0.05);
}

const DIRS = [[0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 0, -1], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 0.3], [0, 0.6, 1], [0.7, 0.6, 0.7], [-0.7, 0.6, 0.7]].map(a => new THREE.Vector3(...a).normalize());
const raycaster = new THREE.Raycaster();
raycaster.firstHitOnly = false;

// Ray hits (raycaster already aimed) as meshes, nearest first; ignores geometry the clip plane removed; a cap counts as its mesh.
export const clippedAway = h => !!h.object.material.clippingPlanes && clipPlane.distanceToPoint(h.point) < 0;
function castHits(candidates) {
  const caps = clip.on ? candidates.map(m => m.userData.cap).filter(c => c?.visible) : [];
  return raycaster.intersectObjects(caps.length ? [...candidates, ...caps] : candidates, false)
    .filter(h => !clippedAway(h)).map(h => h.object.userData.capOf ?? h.object);
}
// Pickable meshes hit before the target along 5 rays from eye.
function occluders(eye, center, radius, group) {
  const found = new Set(), view = center.clone().sub(eye).normalize();
  const right = new THREE.Vector3().crossVectors(view, UP);
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  right.normalize();
  const up = new THREE.Vector3().crossVectors(right, view).normalize(), candidates = [...group, ...pickables.filter(m => !group.has(m))];
  for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const pt = center.clone().addScaledVector(right, a * radius * 0.5).addScaledVector(up, b * radius * 0.5);
    raycaster.set(eye, pt.clone().sub(eye).normalize());
    raycaster.far = eye.distanceTo(pt);
    for (const o of castHits(candidates)) { if (group.has(o)) break; found.add(o); }
  }
  raycaster.far = Infinity;
  return found;
}
// Frame the selection tightly from the least-occluded nearby direction, ghosting whatever still blocks it.
export function focusOn(sel) {
  const group = new Set(meshesOf(sel));
  state.ghosts.clear();
  refresh();
  if (![...group].some(m => m.visible)) return;
  const box = new THREE.Box3();
  group.forEach(m => box.expandByObject(m));
  const sphere = box.getBoundingSphere(new THREE.Sphere()), dist = fitDistance(sphere.radius);
  const current = camera.position.clone().sub(controls.target).normalize();
  let best = null;
  for (const d of [current, ...DIRS]) {
    const eye = sphere.center.clone().addScaledVector(d, dist), occ = occluders(eye, sphere.center, sphere.radius, group);
    const score = occ.size + (1 - d.dot(current)) * 0.4; // fewer occluders wins; ties stay near the current view
    if (!best || score < best.score) best = { eye, occ, score };
    if (score<1e-5) break;
  }
  state.ghosts = best.occ;
  refresh();
  flyTo(best.eye, sphere.center);
}
export function fitBody(){
  const f=hud.rect(), freeH=Math.max(.35,(f.bottom-f.top)/f.h),freeW=Math.max(.18,(f.right-f.left)/f.h);
  const distance=Math.max(2.71/freeH,1.12/freeW);
  HOME.eye.set(.11,.037,1).normalize().multiplyScalar(distance).add(HOME.target);
}
export function resetCamera() {
  fitBody();
  state.ghosts.clear();
  refresh();
  flyTo(HOME.eye, HOME.target);
}
const VIEWS = { front: [0, 0, 1], back: [0, 0, -1], left: [1, 0, 0], right: [-1, 0, 0], top: [0, 1, 0.02] };
export function view(name) {
  const d = VIEWS[name];
  if (!d) return;
  const t = state.sel ? controls.target.clone() : HOME.target.clone(), dist = camera.position.distanceTo(controls.target);
  flyTo(t.clone().addScaledVector(new THREE.Vector3(...d).normalize(), dist), t, 800);
}

/* ── Selection & picking ── */
export const pointer = { ndc: new THREE.Vector2(), dirty: false, in: false };
export function pick() {
  raycaster.setFromCamera(pointer.ndc, camera);
  return castHits(pickables)[0] ?? null;
}
export function setHover(m) {
  if (m === state.hovered) return;
  needsRender=true;
  const prev = state.hoverGroup;
  state.hovered = m;
  state.hoverGroup = new Set(m ? meshesOf(selectionOf(m)) : []);
  prev.forEach(paint);
  state.hoverGroup.forEach(paint);
  hooks.hover?.(m);
}
// sel: { id, side } or a mesh, or null to clear.
export function select(sel, fly = true) {
  if (sel?.isMesh) sel = selectionOf(sel);
  const prev = state.group;
  state.sel = sel;
  state.group = new Set(meshesOf(sel));
  if (!sel || ![...state.group].some(m => prev.has(m))) state.isolated = false;
  prev.forEach(paint);
  state.group.forEach(paint);
  outline.selectedObjects = sel?.partner ? [] : [...state.group];
  hooks.buttons();
  hooks.select(sel);
  if (!sel) { state.ghosts.clear(); refresh(); return; }
  if (fly) focusOn(sel); else refresh();
}
export function compareWith(partner){
  const sel=state.sel;
  if(!sel?.id)return;
  if(sel.partner===partner){goTo(sel.id,sel.side||'both');return;}
  const next={...sel,partner};
  const parts=meshesOf(next);
  if(!parts.some(m=>m.userData.layer===2)||!parts.some(m=>m.userData.layer===5))return;
  reveal(parts);
  state.isolated=true;
  select(next);
}
export function toggleIsolate() {
  if(state.sel?.partner){goTo(state.sel.id,state.sel.side||'both');return;}
  if (!state.sel) return;
  state.isolated = !state.isolated;
  hooks.buttons();
  focusOn(state.sel);
}
export function hideSelected() {
  if (!state.sel) return;
  state.group.forEach(m => state.hidden.add(m));
  select(null);
  hooks.buttons();
}
export function unhideAll() {
  state.hidden.clear();
  refresh();
  hooks.buttons();
}
export const dropHiddenSelection = () => { if (state.sel && ![...state.group].some(m => m.visible)) select(null); };

// Make a selection's meshes visible: layer on and opaque enough to pick, not soloed out, peeled away or hidden.
function reveal(ms) {
  for (const m of ms) {
    const n = m.userData.layer, L = LAYERS[n];
    if (state.solo && state.solo !== n) state.solo = null;
    L.on = true;
    if (L.opacity < PICK_MIN) L.opacity = 1;
    if (m.userData.depth && m.userData.depth <= L.peel) L.peel = m.userData.depth - 1;
    state.excluded.delete(m.userData.tissue);
    state.hidden.delete(m);
  }
  hooks.layers();
}
// Select a structure (or group) by id. Picks the side nearest the camera when it exists on both. false if absent.
export function goTo(id, side = null) {
  const d = DATA[id];
  if (d?.sex && d.sex !== state.sex) setSex(d.sex);
  else if (!d?.sex && DATA[id]) { // a group whose members are all of one sex
    const sexes = new Set([...descendants(id)].map(c => DATA[c]?.sex).filter(Boolean));
    if (sexes.size === 1 && !sexes.has(state.sex) && ![...descendants(id)].some(c => !DATA[c].sex && presentIds.has(c))) setSex([...sexes][0]);
  }
  const both=side==='both'||d?.sided===false;
  if(both)side=null;
  let ms = meshesOf({ id, side });
  if (!ms.length) return false;
  if (!both && !side && ms.every(m => m.userData.side)) {
    const near = ms.filter(m => m.userData.side).reduce((a, b) => (centerOf(a).distanceTo(camera.position) <= centerOf(b).distanceTo(camera.position) ? a : b));
    side = near.userData.side;
    ms = meshesOf({ id, side });
  }
  if(side&&!ms.some(m=>m.userData.side===side))side=null;
  state.isolated = false;
  reveal(ms);
  select({ id, side, mesh: ms[0] });
  return true;
}
export function setSex(sex) {
  if (sex === state.sex) return;
  state.sex = sex;
  if (state.sel && !meshesOf(state.sel).length) select(null);
  indexMeshes();
  refresh();
  hooks.sex?.(sex);
}

/* ── Cross-section ── one plane on a body axis, swept across the scope's box; keeps the side the camera looks into. */
const AXES = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
const clipFrame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1)), new THREE.LineBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.7 }));
clipFrame.visible = false;
scene.add(clipFrame);
export function updateClip(viewCut = false) {
  const box = new THREE.Box3();
  meshes.filter(m => inScope(m) && present(m)).forEach(m => box.expandByObject(m));
  if (box.isEmpty()) clip.on = false;
  const i = 'xyz'.indexOf(clip.axis), axis = AXES[clip.axis];
  const p = THREE.MathUtils.lerp(box.min.getComponent(i), box.max.getComponent(i), clip.pos);
  clipPlane.normal.copy(axis).multiplyScalar(clip.flip ? 1 : -1);
  clipPlane.constant = clip.flip ? -p : p;
  const center = box.getCenter(new THREE.Vector3()).setComponent(i, p), size = box.getSize(new THREE.Vector3()).setComponent(i, 0);
  clipFrame.visible = clip.on;
  clipFrame.position.copy(center);
  clipFrame.quaternion.setFromUnitVectors(AXES.z, axis);
  clipFrame.scale.setScalar(Math.max(size.x, size.y, size.z) * 1.1);
  state.ghosts.clear();
  refresh();
  hooks.clip?.();
  if (viewCut && clip.on) {
    const dir = clipPlane.normal.clone().negate();
    if (clip.axis === 'y') dir.z = 0.15; // tilt a little so OrbitControls keeps its up vector
    flyTo(center.clone().addScaledVector(dir.normalize(), fitDistance(box.getBoundingSphere(new THREE.Sphere()).radius, 1.1)), center);
  }
}

/* ── Model ── */
let modelRoot = null;
export const model = { name: '' };
// Replace the whole model; adopt(root) must fill each mesh's userData (see adapter.js).
export function setModelRoot(root, name, adopt) {
  select(null);
  setHover(null);
  if (modelRoot) {
    scene.remove(modelRoot);
    modelRoot.traverse(o => { if (o.isMesh) { o.geometry.disposeBoundsTree?.(); o.geometry.dispose(); o.material.dispose(); } });
  }
  meshes.length = 0;
  state.hidden.clear();
  modelRoot = root;
  model.name = name;
  meshes.push(...adopt(root));
  for (const m of meshes) {
    m.geometry.computeBoundingSphere();
    if(m.geometry.index?.count>3000)m.geometry.computeBoundsTree();
  }
  scene.add(root);
  indexMeshes();
  refresh();
  updateClip();
}

/* ── Loop ── */
let needsRender=true;
export function resize() {
  needsRender=true;
  const w = Math.max(innerWidth, 1), h = Math.max(innerHeight, 1);
  const wasHome=camera.position.distanceTo(HOME.eye)<.02 && controls.target.distanceTo(HOME.target)<.02;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if(wasHome) {fitBody();camera.position.copy(HOME.eye);}
}
addEventListener('resize', resize);
resize();
const viewShift = new THREE.Vector2();
export const frame = { count: 0 };
renderer.setAnimationLoop(now => {
  const moving=!!tween;
  if (tween) stepTween(now);
  const changed=controls.update();
  camera.near = THREE.MathUtils.clamp(camera.position.distanceTo(controls.target) * 0.02, 0.0005, 0.05); // deep zoom without near-plane clipping
  const f = hud.rect();
  const x=f.w/2-(f.left+f.right)/2,y=f.h/2-(f.top+f.bottom)/2;
  const shifted=Math.abs(x-viewShift.x)+Math.abs(y-viewShift.y)>.05;
  if (!needsRender&&!moving&&!changed&&!shifted&&!pointer.dirty) return;
  needsRender=false;
  viewShift.lerp({x,y},frame.count?0.22:1);
  camera.setViewOffset(f.w, f.h, viewShift.x, viewShift.y, f.w, f.h);
  if (pointer.dirty && !tween) { pointer.dirty = false; setHover(pick()); }
  const glow = state.sel?.partner ? 0 : 0.23;
  for (const m of state.group) {
    if(!state.sel?.partner)m.material.emissive.copy(SELECT_COLOR).multiplyScalar(glow);
    else m.material.emissive.copy(m.userData.baseEmissive);
  }
  if(state.sel&&!state.sel.partner)composer.render(); else renderer.render(scene,camera);
  frame.count++;
});
// Jump straight to the end of any camera move (used by ?report runs and screenshots).
export const finishTween = () => { if (tween) { tween.start = -1e9; stepTween(performance.now()); } };
