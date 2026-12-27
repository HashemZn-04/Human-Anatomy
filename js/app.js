// Core: renderer and scene, view state (layers, isolation, ghosts, hidden, clipping), camera tweening and picking.
// The DOM lives in ui.js; it subscribes through `hooks`.
import * as THREE from 'three';
import { OrbitController, angles, level } from './orbit.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createEnvironments } from './environments.js';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import { DATA, ancestors, descendants, topics } from './data.js';

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree; // fast raycasts over ~2000 meshes
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

/* ── Config ── */
export const LAYERS = {
  1: { name: 'Skin', detail: 'Integumentary system', color: '#C4A48A', on: false, opacity: 1, peel: 0 },
  2: { name: 'Muscular', detail: 'Muscle and connective tissue', color: '#A64B4B', on: true, opacity: 1, peel: 0 },
  3: { name: 'Organs & senses', detail: 'Viscera, glands and senses', color: '#8C6B9E', on: true, opacity: 1, peel: 0 },
  4: { name: 'Cardiovascular', detail: 'Cardiovascular and lymphatic systems', color: '#B84A5E', on: true, opacity: 1, peel: 0 },
  5: { name: 'Nervous', detail: 'Brain, spinal cord and nerves', color: '#D4A24C', on: true, opacity: 1, peel: 0 },
  6: { name: 'Skeletal', detail: 'Bones, cartilage and teeth', color: '#C9C4B5', on: true, opacity: 1, peel: 0 },
};
export const PICK_MIN = 0.35; // layers fainter than this are click-through
const GHOST = 0.08; // opacity of meshes auto-faded because they block the focused part
export const HOME = { eye: new THREE.Vector3(0.29, 0.96, 2.71), target: new THREE.Vector3(0, 0.859, 0) };
const SELECT_COLOR = new THREE.Color('#4E85C5');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const UP = new THREE.Vector3(0, 1, 0);
export const hooks = { select() {}, layers() {}, buttons() {} }; // filled by ui.js

/* ── Renderer, scene, camera ── */
export const canvas = document.getElementById('scene');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.localClippingEnabled = true;

export const scene = new THREE.Scene();
let needsRender = true, frameRequest = 0, lastFrame = 0;
// Frames exist only while something moves or changes. An idle viewer has no callback.
export function schedule() { frameRequest ||= requestAnimationFrame(draw); }
export function invalidate() { needsRender = true; schedule(); }
canvas.addEventListener('webglcontextrestored', invalidate);
export const environments = createEnvironments(renderer, scene, invalidate);
export const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 20);
camera.position.copy(HOME.eye);
export const controls = new OrbitController(camera, canvas, HOME.target, reducedMotion, schedule, hitAt);

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
export const outline = new OutlinePass(new THREE.Vector2(1, 1), scene, camera);
Object.assign(outline, { edgeStrength: 3.5, edgeGlow: 0, edgeThickness: 1.25 });
outline.visibleEdgeColor.copy(SELECT_COLOR);
outline.hiddenEdgeColor.copy(SELECT_COLOR);
composer.addPass(outline);
composer.addPass(new OutputPass());

/* ── View state ── */
export const meshes = [];
export const state = {
  schematics:true, excluded: new Set(['fascia','sheath','abdominalSheet']), solo: null, sex: 'M', isolated: false,
  hovered: null, hoverGroup: new Set(),
  // sel = { id, side, mesh?, partner?, within? } or { topic, side }; group = its meshes.
  // stage = how solid each mesh is while the selection is isolated. side = the last side used.
  sel: null, group: new Set(), stage: new Map(), side: null,
  revealed: new Set(), // selected meshes shown although their tissue type is off
  ghosts: new Set(), hidden: new Set(),
};
export const clip = { on: false, axis: 'x', pos: 0.5, flip: false, scope: 'head' };
export const clipPlane = new THREE.Plane();
const CLIP_PLANES = [clipPlane];
const inScope = m => clip.scope === 'body' || m.userData.head;
export let pickables = [];
let presentIds = new Set();
const bySelection = new Map();
const scopeBounds = { head: new THREE.Box3(), body: new THREE.Box3() };
const atlasBounds = new WeakMap();
export const present = m => (!m.userData.sex || m.userData.sex === state.sex) && (state.schematics || m.userData.source!=='schematic');
export const presentIdSet = () => presentIds;

// Called after meshes change (model load, sex switch): which ids are present, and the depth range per layer.
export function indexMeshes() {
  bySelection.clear();
  scopeBounds.head.makeEmpty();
  scopeBounds.body.makeEmpty();
  for (const L of Object.values(LAYERS)) L.maxDepth = 1;
  for (const m of meshes) {
    if (!present(m)) continue;
    const { id, head } = m.userData;
    if (id) {
      for (const key of [id, ...ancestors(id)]) {
        if (!bySelection.has(key)) bySelection.set(key, []);
        bySelection.get(key).push(m);
      }
    }
    const bounds = atlasBounds.get(m) ?? new THREE.Box3().setFromObject(m);
    scopeBounds.body.union(bounds);
    if (head) scopeBounds.head.union(bounds);
    const L = LAYERS[m.userData.layer];
    if (L && m.userData.depth) L.maxDepth = Math.max(L.maxDepth, m.userData.depth);
  }
  presentIds = new Set(bySelection.keys());
}

// The selection a picked mesh stands for: its structure on its side.
export const selectionOf = m => (m ? (m.userData.id ? { id: m.userData.id, side: m.userData.side, mesh: m } : { id: null, side: null, mesh: m }) : null);
// All meshes of a selection; a group selects every descendant (on the same side when a side is given).
const other = side => ({ L:'R', R:'L' })[side] ?? null;
// In a ready-made view "~id" is on the opposite side, and "id!" is the structure's own mesh without its branches.
export const plainId = ref => ref.replace(/^~|!$/g, '');
const collect = (refs, side) => [...new Set(refs.flatMap(ref => {
  const id = plainId(ref), ms = meshesOf({ id, side:ref[0] === '~' ? other(side) : side });
  return ref.endsWith('!') ? ms.filter(m => m.userData.id === id) : ms;
}))];
export { collect as viewMeshes };
export function meshesOf(sel) {
  if (!sel) return [];
  if (sel.topic) return collect(topics.get(sel.topic).show, sel.side);
  if (!sel.id) return [sel.mesh];
  if (brain) return brain.resolve(sel.id,sel.side);
  if (sel.partner) {
    const nerve=DATA[sel.id].layer===5?sel.id:sel.partner;
    const muscle=nerve===sel.id?sel.partner:sel.id;
    const muscleMeshes=meshesOf({id:muscle,side:sel.side});
    const nerves=meshesOf({id:nerve,side:sel.side}), trunk=nerves.filter(m=>m.userData.id===nerve);
    return [...muscleMeshes,...(trunk.length?trunk:nerves)]; // a nerve that is only a group has no trunk
  }
  const members = bySelection.get(sel.id) ?? [];
  return sel.side ? members.filter(m => !m.userData.side || m.userData.side === sel.side) : members.slice();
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

// The dashed line a route draws between surfaces the atlas holds separately.
let guide = null, guideKey = '';
function syncGuide() {
  const open = openView(), draw = open && state.schematics && topics.get(open.topic).guide, key = draw ? open.topic + open.side : '';
  if (key === guideKey) return;
  guideKey = key;
  if (guide) { scene.remove(guide); guide.geometry.dispose(); guide.material.dispose(); }
  guide = draw ? draw(open.side) : null;
  if (guide) scene.add(guide);
}
export function refresh() {
  invalidate();
  syncGuide();
  if (guide) guide.material.clippingPlanes = clip.on ? CLIP_PLANES : null;
  if (brain) {
    pickables = brain.refresh(state);
    if (state.hovered && !pickables.includes(state.hovered)) setHover(null);
    return;
  }
  pickables = [];
  const around = new THREE.Box3();
  if (state.isolated) for (const m of state.group) around.union(atlasBounds.get(m) ?? around);
  around.expandByScalar(.03);
  for (const m of meshes) {
    const ud = m.userData, L = LAYERS[ud.layer], on = state.solo ? state.solo === ud.layer : L.on;
    const shown = on && (!state.excluded.has(ud.tissue) || state.revealed.has(m)) && !(ud.depth && ud.depth <= L.peel) && !state.hidden.has(m);
    // Isolated structures keep faint bones around them, almost gone further away. A ready-made view brings its own setting.
    const setting = ud.layer === 6 && shown && !state.sel?.topic && !state.sel?.within ? Math.min(atlasBounds.get(m)?.intersectsBox(around) === false ? .012 : .1, L.opacity) : 0;
    let o = !present(m) ? 0 : state.isolated ? state.stage.get(m) ?? setting : shown ? L.opacity : 0;
    if (state.isolated && state.sel?.topic && state.hidden.has(m)) o = 0;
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
    // Opaque tissue draws from the outside in, so hidden pixels are skipped. See-through tissue needs the reverse.
    m.renderOrder = transparent ? 10 - ud.layer : ud.layer;
    m.visible = o > 0.005;
    if (clipped && !transparent && m.visible) capOf(m).visible = true;
    else if (ud.cap) ud.cap.visible = false;
    if (m.visible && o >= PICK_MIN && !state.ghosts.has(m)) pickables.push(m);
  }
  if (state.hovered && !pickables.includes(state.hovered)) setHover(null);
}
function paint(m) {
  if (brain) return brain.color(m,state);
  const e = m.material.emissive;
  if (state.group.has(m)) e.copy(SELECT_COLOR).multiplyScalar(0.3);
  else if (state.hoverGroup.has(m)) e.copy(m.material.color).multiplyScalar(m.material.vertexColors ? .12 : .3);
  else e.copy(m.userData.baseEmissive);
}
export const labelOf = sel => !sel ? '' : (brain?.profile(sel.id)?.name ?? DATA[sel.id]?.name ?? sel.mesh?.userData.label ?? sel.id) + (sel.side ? (sel.side === 'L' ? ' (left)' : ' (right)') : '');
const centerOf = m => new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());

/* ── Camera tween & deep-zoom focus ── */
let tween = null;
const back = new THREE.Vector3(0,0,1);
// Turntable flights interpolate longitude and latitude, so the horizon stays level
// throughout. Free Orbit takes the shortest rotation and may keep its roll.
export function flyTo(eye, target, ms = 700, square = false, rotation = null) {
  controls.stop();
  controls.update();
  const q0 = camera.quaternion.clone(), offset = eye.clone().sub(target);
  const a0 = angles(camera.position.clone().sub(controls.target));
  // Straight up or down has no longitude. Settle on the nearest anatomical side.
  const a1 = angles(offset, Math.round(a0.theta / (Math.PI/2)) * Math.PI/2);
  a1.theta = a0.theta + Math.atan2(Math.sin(a1.theta-a0.theta), Math.cos(a1.theta-a0.theta));
  const q1 = rotation ?? (square ? level(new THREE.Quaternion(), a1.theta, a1.phi) : new THREE.Quaternion().setFromUnitVectors(
    back.clone().applyQuaternion(q0), offset.normalize()).multiply(q0));
  tween = {
    t0: controls.target.clone(), t1: target.clone(), q0, q1, a0, a1, level: controls.mode === 'turntable',
    l0: controls.getDistance(), l1: Math.max(controls.minDistance,eye.distanceTo(target)),
    start: performance.now(), ms: Math.max(ms, 1), home: eye === HOME.eye,
  };
  setHover(null);
  if (reducedMotion.matches || ms === 0) stepTween(Infinity);
  invalidate();
}
function stepTween(now) {
  const k = THREE.MathUtils.clamp((now - tween.start) / tween.ms, 0, 1);
  const e = 1 - (1 - k) ** 3, {a0, a1} = tween;
  controls.target.lerpVectors(tween.t0, tween.t1, e);
  if (tween.level) level(camera.quaternion, THREE.MathUtils.lerp(a0.theta, a1.theta, e), THREE.MathUtils.lerp(a0.phi, a1.phi, e));
  else camera.quaternion.slerpQuaternions(tween.q0, tween.q1, e);
  controls.place(tween.l0 * (tween.l1 / tween.l0) ** e);
  if (k === 1) { tween = null; pointer.dirty = pointer.in; refit(); } // a panel may have moved on the way
}
controls.addEventListener('start', () => { tween = null; });

// The screen area the HUD leaves uncovered (set by ui.js); the projection is offset so the orbit target sits in its centre.
export const hud = { rect: () => ({ left: 0, right: innerWidth, top: 0, bottom: innerHeight, w: innerWidth, h: innerHeight }) };
export function fitDistance(radius, margin = 1.25) {
  const f = hud.rect(), t = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const frac = Math.max(0.25, Math.min((f.bottom - f.top) / f.h, (camera.aspect * (f.right - f.left)) / f.w));
  return Math.max((radius / Math.sin(Math.atan(t * frac))) * margin, 0.002);
}

// The same for a box seen from one side, so that a tall view can use the full height of a narrow screen.
function fitBox(box, eye, wide) {
  const half = box.getSize(new THREE.Vector3()).multiplyScalar(.5), radius = half.length() * wide;
  const right = new THREE.Vector3(eye.z, 0, -eye.x).normalize(), up = right.clone().cross(eye);
  const along = v => (Math.abs(v.x) * half.x + Math.abs(v.y) * half.y + Math.abs(v.z) * half.z) * wide;
  return () => {
    const f = hud.rect(), t = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / f.h;
    return Math.min(fitDistance(radius), Math.max(along(up) / (f.bottom - f.top), along(right) / (f.right - f.left)) / t * 1.25 + along(eye));
  };
}

const DIRS = [[0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 0, -1], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 0.6, -1], [0, 0.6, 1], [0.7, 0.6, 0.7], [-0.7, 0.6, 0.7]].map(a => new THREE.Vector3(...a).normalize());
const raycaster = new THREE.Raycaster();
const boxHit = new THREE.Vector3();

// Ray hits (raycaster already aimed) as meshes, nearest first; ignores geometry the clip plane removed; a cap counts as its mesh.
export const clippedAway = h => !!h.object.material.clippingPlanes?.some(plane => plane.distanceToPoint(h.point) < 0);
// A broader leaf makes the first build cheaper while keeping most triangles
// out of subsequent ray tests. Keep the shared GLB index buffers unchanged.
const treeOptions = { indirect:true, maxLeafTris:48 };
function addHits(m,hits) {
  const box = atlasBounds.get(m);
  if (box && !box.containsPoint(raycaster.ray.origin) &&
      (!raycaster.ray.intersectBox(box, boxHit) || boxHit.distanceToSquared(raycaster.ray.origin) > raycaster.far ** 2)) return;
  const g = m.geometry;
  if (box && g.index?.count > 480 && !g.boundsTree) g.computeBoundsTree(treeOptions);
  // Clipping can discard the nearest face, including on a partly highlighted gyrus.
  raycaster.firstHitOnly = !m.material.clippingPlanes;
  m.raycast(raycaster,hits);
  if (clip.on && m.userData.cap?.visible) m.userData.cap.raycast(raycaster,hits);
}
// Points spread over the surfaces of some meshes, skipping what a cut removed.
function surfacePoints(ms, count) {
  const points = [], total = ms.reduce((n, m) => n + m.geometry.attributes.position.count, 0);
  let next = total / count / 2, passed = 0;
  for (const m of ms) {
    const { position } = m.geometry.attributes, planes = m.material.clippingPlanes;
    for (; next < passed + position.count; next += total / count) {
      const p = new THREE.Vector3().fromBufferAttribute(position, Math.floor(next - passed)).applyMatrix4(m.matrixWorld);
      if (!planes?.some(plane => plane.distanceToPoint(p) < 0)) points.push(p);
    }
    passed += position.count;
  }
  return points;
}
// Pickable meshes in front of the group on the way from the eye to these points.
function occluders(eye, points, group, candidates, limit = Infinity) {
  const found = new Set(), hits = [];
  // The rays all lie in the box covering their endpoints and eye.
  const region = new THREE.Box3().setFromPoints(points).expandByPoint(eye);
  const nearby = candidates.filter(m => {
    const bounds = atlasBounds.get(m);
    return !bounds || region.intersectsBox(bounds);
  });
  for (const p of points) {
    raycaster.set(eye, p.clone().sub(eye).normalize());
    raycaster.far = eye.distanceTo(p) - 5e-4;
    // Find the facing surface first. Stop a ray there and abandon a losing
    // direction before indexing or intersecting every mesh behind the blocker.
    hits.length = 0;
    for (const m of group) addHits(m,hits);
    for (const h of hits) if (!clippedAway(h)) raycaster.far = Math.min(raycaster.far,h.distance);
    for (const m of nearby) {
      if (found.has(m)) continue;
      hits.length = 0;
      addHits(m,hits);
      if (hits.some(h => h.distance < raycaster.far && !clippedAway(h))) found.add(m);
      if (found.size >= limit) break;
    }
    if (found.size >= limit) break; // Further hits can only make this direction worse.
  }
  raycaster.far = Infinity;
  return found;
}
// Frame the selection tightly from the least-occluded nearby direction, fading everything that still covers it.
// A structure with branches is framed by its own mesh, so a nerve fills the view and not the whole limb.
export function focusOn(sel) {
  if (sel.topic) return frameTopic(sel);
  const group = new Set(meshesOf(sel));
  state.ghosts.clear();
  refresh();
  const seen = [...group].filter(m => m.visible), own = seen.filter(m => m.userData.id === sel.id);
  if (!seen.length) return;
  const framed = own.length && !sel.partner ? own : seen;
  const box = new THREE.Box3();
  framed.forEach(m => box.expandByObject(m));
  const sphere = box.getBoundingSphere(new THREE.Sphere()), dist = fitDistance(sphere.radius);
  const points = surfacePoints(framed, 48);
  const current = camera.position.clone().sub(controls.target).normalize();
  // A thin nerve is lost among full-colour tissue, so everything but the nerves fades around one.
  const nerve = framed.every(m => m.userData.layer === 5 && m.userData.tissue !== 'brain');
  const others = pickables.filter(m => !group.has(m)), faded = nerve ? others.filter(m => m.userData.layer !== 5) : [];
  // A few points, and for a nerve only muscle and bone, are enough to choose the side.
  const few = points.filter((_, i) => i % (nerve ? 10 : 6) === 4);
  const scored = nerve ? others.filter(m => m.userData.tissue === 'muscle' || m.userData.layer === 6) : others;
  // In a pair, count how much of the nerve its own muscle hides, and less strictly the faint bones.
  // Looking through the body from the opposite side is a last resort.
  const cord = sel.partner ? seen.filter(m => m.userData.layer === 5) : [], along = surfacePoints(cord, cord.length && 12);
  const flesh = seen.filter(m => !cord.includes(m)), bones = cord.length ? meshes.filter(m => m.visible && m.userData.layer === 6) : [];
  const hidden = (eye, by) => along.filter(p => occluders(eye, [p], cord, by, 1).size).length;
  const across = d => sel.side ? Math.max(0, sel.side === 'L' ? -d.x : d.x) : 0;
  let best = null;
  // A part opened inside a ready-made view is seen from where the reader already stands.
  for (const d of sel.within && state.isolated ? [current] : [current, ...DIRS]) {
    const penalty = (1 - d.dot(current)) * 0.4;
    if (best && best.score <= penalty) continue;
    const eye = sphere.center.clone().addScaledVector(d, dist);
    const score = penalty + (cord.length ? hidden(eye, flesh) + .5 * hidden(eye, bones) + 6 * across(d)
      : occluders(eye, few, framed, scored, (best?.score ?? Infinity) - penalty).size);
    if (!best || score < best.score) best = { eye, score };
    if (score<1e-5) break;
  }
  state.ghosts = occluders(best.eye, points, framed, nerve ? others.filter(m => m.userData.layer === 5) : others);
  for (const m of faded) state.ghosts.add(m);
  refresh();
  flyTo(best.eye, sphere.center);
}
export function fitBody(){
  const f=hud.rect(), freeH=Math.max(.35,(f.bottom-f.top)/f.h),freeW=Math.max(.18,(f.right-f.left)/f.h);
  const distance=Math.max(2.71/freeH,1.12/freeW);
  HOME.eye.set(.11,.037,1).normalize().multiplyScalar(distance).add(HOME.target);
}
// Showing the whole body, or on the way there.
const atHome = () => tween ? tween.home :
  camera.position.distanceTo(HOME.eye)<.02 && controls.target.distanceTo(HOME.target)<.02;
// Opening or closing a phone sheet changes the free height. Follow it only from the untouched home view.
export function refitBody() {
  if (brain || !atHome()) return;
  const before = HOME.eye.clone();
  fitBody();
  if (before.distanceTo(HOME.eye) > 1e-5) flyTo(HOME.eye, HOME.target, 300, true);
}
// The ready-made view on screen, also while one of its parts is selected.
export const openView = () => !brain && state.isolated ? (state.sel?.topic ? state.sel : state.sel?.within) : null;
export function resetCamera() {
  if (brain) return frameBrain();
  const open = openView();
  if (open) {
    Object.assign(open, { angle:0, step:null });
    return open === state.sel ? frameTopic(open) : select(open, true, true);
  }
  fitBody();
  state.ghosts.clear();
  refresh();
  flyTo(HOME.eye, HOME.target, 700, true);
}
const VIEWS = { front: [0, 0, 1], back: [0, 0, -1], left: [1, 0, 0], right: [-1, 0, 0], top: [0, 1, 0], bottom: [0, -1, 0] };
export function view(name) {
  if (!Object.hasOwn(VIEWS, name)) return;
  const d = VIEWS[name];
  const t = controls.target.clone();
  flyTo(t.clone().addScaledVector(new THREE.Vector3(...d), controls.getDistance()), t, 300, true);
}
// Orbit around an exact surface point, moving in only when the structure is not yet framed.
export function pivotTo(point) {
  const box = new THREE.Box3();
  state.group.forEach(m => box.expandByObject(m));
  const radius = box.isEmpty() ? Infinity : box.getBoundingSphere(new THREE.Sphere()).radius;
  const dist = Math.min(controls.getDistance(), fitDistance(radius));
  flyTo(point.clone().addScaledVector(back.clone().applyQuaternion(camera.quaternion), dist), point, 320);
}

/* ── Selection & picking ── */
export const pointer = { ndc: new THREE.Vector2(), dirty: false, in: false };
// Nearest visible surface under a canvas position: { object, point }.
export function hitAt(x, y, among) {
  return cast(new THREE.Vector2(2*x/innerWidth-1, 1-2*y/innerHeight), among);
}
export const pick = () => cast(pointer.ndc)?.object ?? null;
function cast(ndc, among = pickables) {
  camera.updateMatrixWorld();
  raycaster.setFromCamera(ndc, camera);
  const hits = [];
  for (const m of among) addHits(m,hits);
  if (brain?.view === 'networks') return brain.networkHit(hits);
  let best;
  for (const hit of hits) if ((!best || hit.distance < best.distance) && !clippedAway(hit)) best = hit;
  return best ? { object: best.object.userData.capOf ?? best.object, point: best.point } : null;
}
export function setHover(m) {
  if (m === state.hovered) {
    if (m?.userData.labels) hooks.hover?.(m);
    return;
  }
  invalidate();
  const prev = state.hoverGroup;
  state.hovered = m;
  state.hoverGroup = new Set(m ? meshesOf(selectionOf(m)) : []);
  prev.forEach(paint);
  state.hoverGroup.forEach(paint);
  hooks.hover?.(m);
}
// What can cover a nerve in a ready-made view. Ligaments, bursae and discs stay solid.
const covers = ({ userData:{ layer, tissue, id } }) => layer === 2 && (/muscle|tendon|fascia|aponeurosis/.test(tissue) || id?.includes('retinaculum'));
// A nerve shows through its muscles. The rest of a ready-made view stays as a faint setting.
function staging(sel, group) {
  const stage = new Map(), within = sel?.topic ? sel : sel?.within;
  if (within) {
    const { show, context } = topics.get(within.topic);
    for (const m of collect(context, within.side)) stage.set(m, .14);
    for (const m of collect(show, within.side)) stage.set(m, PICK_MIN);
  }
  const nerves = group.some(m => m.userData.layer === 5);
  const sheer = m => nerves && (sel.topic ? covers(m) : sel.partner && m.userData.tissue === 'muscle'); // a pair keeps its tendon solid
  for (const m of group) stage.set(m, sheer(m) ? .48 : 1);
  if (sel?.topic && sel.step != null) {
    const lit = new Set(collect(topics.get(sel.topic).steps[sel.step].ids, sel.side)), nerve = [...lit].some(m => m.userData.tissue === 'nerve');
    for (const [m, o] of stage) stage.set(m, lit.has(m) ? (nerve && covers(m) ? o : 1) : o < PICK_MIN ? .06 : .16);
  }
  return stage;
}
// Several structures together keep their own colours, without a highlight or an outline.
const composed = () => state.sel?.partner || (state.sel?.topic && state.isolated);
// sel: { id, side } or a mesh, or null to clear. Unless the caller decides, isolation lasts while selections overlap.
export function select(sel, fly = true, isolated = null) {
  if (brain && sel?.isMesh) {
    const { network = brain.members.get(sel), pick } = sel.userData;
    if (pick) return pickHub(...pick);
    if (network) return setNetwork(network);
    return goToBrain(sel.userData.id,sel.userData.side,true);
  }
  const from = state.sel?.topic ? state.sel : state.sel?.within;
  if (sel?.isMesh) {
    // Picking one part of a ready-made view keeps the view around it.
    const kept = state.isolated && from && state.stage.has(sel);
    sel = selectionOf(sel);
    if (kept) sel.within = from;
  }
  const prev = state.group;
  state.sel = sel;
  state.group = new Set(meshesOf(sel));
  state.stage = staging(sel, [...state.group]);
  state.side = sel?.side ?? state.side;
  if (![...state.group].some(m => state.revealed.has(m))) state.revealed.clear();
  state.isolated = isolated ?? (!!sel?.within || (state.isolated && !!sel && [...state.group].some(m => prev.has(m))));
  prev.forEach(paint);
  state.group.forEach(paint);
  outline.selectedObjects = brain ? [] : [...state.group];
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
  select(next,true,true);
}
// The same thing on the other side. Isolation, the pair and the open view carry across.
export function switchSide(side) {
  const { id, partner, within } = state.sel;
  side = side === 'both' ? null : side;
  const crossed = within?.side && state.sel.side === other(within.side); // the brain end of a route
  const next = { id, side, partner, within: within && (topics.get(within.topic).side === 'both' ? within : { ...within, side:crossed ? other(side) : side }) };
  const ms = meshesOf(next);
  if (!ms.length) return;
  if (!within) reveal(ms);
  select(next, true, state.isolated);
}
// from: the structure or view whose page holds the link, for the trail back.
export function showTopic(id, side, from = null) {
  const topic = topics.get(id);
  // Routes and spinal levels are worked out on demand, so these answer later.
  if (!topic && /^(route|level):\w+$/.test(id)) {
    const before = state.sel;
    return import('./route.js').then(({ derive }) => derive(id) && (state.sel !== before || showTopic(id, side, from)),
      () => { hooks.notice?.('Could not open this view. Check the connection and try again.'); return null; });
  }
  if (!topic || brain) return false;
  if (topic.side === 'both') side = 'both';
  else if (!['L', 'R', 'both'].includes(side)) side = state.side ?? topic.side;
  // The same view keeps its open step, its angle and its trail.
  const { angle, step, from:trail } = [state.sel, state.sel?.within].find(s => s?.topic === id) ?? { from:from?.topic ? from.from : from?.within ? null : from };
  const sel = { topic: id, side: side === 'both' ? null : side, angle, step, from:trail };
  const ms = meshesOf(sel);
  if (!ms.length) return false;
  ms.forEach(m => state.hidden.delete(m));
  select(sel, true, true);
  return true;
}
// One structure of the open view, with the rest of the view left around it.
export function showPart(ref) {
  const within = state.sel?.topic ? state.sel : state.sel?.within;
  if (!within) return;
  const side = within.side && collect([ref], within.side).find(m => m.userData.side)?.userData.side;
  select({ id:plainId(ref), side:side || null, within });
}
// Angles are written for the left side and mirrored for the right. One step of a view stands out from the rest.
export function frameTopic(sel, angle = sel.angle ?? 0, step = sel.step ?? null) {
  Object.assign(sel, { angle, step });
  const { topic, side } = sel, { show, angles, steps } = topics.get(topic), { from } = angles[angle];
  const { frame, wide = 1 } = step === null ? angles[angle] : { frame:steps[step].frame ?? steps[step].ids, wide:steps[step].wide ?? 1.4 };
  state.stage = staging(sel, [...state.group]);
  hooks.framed?.(angle, step);
  const box = new THREE.Box3();
  for (const m of collect(frame ?? show, side)) box.expandByObject(m);
  const center = box.getCenter(new THREE.Vector3()), eye = new THREE.Vector3(...from).normalize();
  if (side === 'R') eye.x *= -1;
  state.ghosts.clear();
  refresh();
  const measure = fitBox(box, eye.clone(), wide);
  fitted = { center, measure, distance:measure() };
  flyTo(eye.multiplyScalar(fitted.distance).add(center), center);
}
export function toggleIsolate() {
  if(state.sel?.partner){goTo(state.sel.id,state.sel.side||'both');return;}
  if (!state.sel) return;
  state.isolated = !state.isolated;
  if (!state.isolated) for (const m of state.group) if (state.excluded.has(m.userData.tissue)) state.revealed.add(m);
  hooks.buttons();
  focusOn(state.sel);
}
// From a part to the view around it. The camera stays, unless an open step has its own place.
export const backToView = view => select(view ?? null, view?.step != null, !!view);
export function hideSelected() {
  if (!state.sel) return;
  state.group.forEach(m => state.hidden.add(m));
  backToView(state.sel.within);
  hooks.buttons();
}
export function unhideAll() {
  state.hidden.clear();
  refresh();
  hooks.buttons();
}
export const dropHiddenSelection = () => { if (state.sel && ![...state.group].some(m => m.visible)) select(null); };

// Make a selection's meshes visible: layer on and opaque enough to pick, not soloed out, peeled away or hidden.
export function reveal(ms) {
  state.revealed = new Set(ms.filter(m => state.excluded.has(m.userData.tissue)));
  for (const m of ms) {
    const n = m.userData.layer, L = LAYERS[n];
    if (state.solo && state.solo !== n) state.solo = null;
    L.on = true;
    if (L.opacity < PICK_MIN) L.opacity = 1;
    if (m.userData.depth && m.userData.depth <= L.peel) L.peel = m.userData.depth - 1;
    state.hidden.delete(m);
  }
  hooks.layers();
}
// Select a structure (or group) by id. When it exists on both sides, picks the last side used, or else the nearest.
// false if absent.
export function goTo(id, side = null) {
  if (brain) return goToBrain(id,side);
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
    const near = ms.reduce((a, b) => (centerOf(a).distanceTo(camera.position) <= centerOf(b).distanceTo(camera.position) ? a : b));
    side = ms.some(m => m.userData.side === state.side) ? state.side : near.userData.side;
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
  indexMeshes();
  if (state.sel) select(meshesOf(state.sel).length ? state.sel : null, false);
  updateClip();
  hooks.sex?.(sex);
}

/* ── Cross-section ── one plane on a body axis, swept across the scope's box; keeps the side the camera looks into. */
const AXES = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
const clipFrame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1)), new THREE.LineBasicMaterial({ color: '#4E85C5', transparent: true, opacity: 0.7 }));
clipFrame.visible = false;
scene.add(clipFrame);
// Around an isolated structure the cut starts through its middle, facing the camera, which stays where it is.
export function aimClip() {
  if (!clip.on || !state.isolated) return;
  const shown = new THREE.Box3(), { min, max } = scopeBounds.body, i = 'xyz'.indexOf(clip.axis);
  state.group.forEach(m => shown.expandByObject(m));
  clip.scope = 'body';
  clip.pos = THREE.MathUtils.inverseLerp(min.getComponent(i), max.getComponent(i), shown.getCenter(new THREE.Vector3()).getComponent(i));
  clip.flip = camera.position.getComponent(i) < controls.target.getComponent(i);
}
export function updateClip(viewCut = false) {
  const box = clip.scope === 'body' ? scopeBounds.body : scopeBounds.head;
  if (box.isEmpty()) {
    clip.on = clipFrame.visible = false;
    refresh();
    hooks.clip?.();
    return;
  }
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
  if (viewCut && clip.on && !state.isolated) {
    const dir = clipPlane.normal.clone().negate();
    flyTo(center.clone().addScaledVector(dir.normalize(), fitDistance(box.getBoundingSphere(new THREE.Sphere()).radius, 1.1)), center, 700, true);
  }
}

/* Brain Explorer. Only the active view owns temporary materials and overlays. */
export let brain = null;
let bodyState, modeRequest = 0;
export async function setMode(mode, brainView = 'anatomy', network = 'all') {
  const request = ++modeRequest;
  if (mode === 'body') {
    if (brain) leaveBrain();
    return true;
  }
  if (mode !== 'brain') return false;
  if (brain) return setBrainView(brainView,network);
  const parts = meshes.filter(m => m.userData.tissue === 'brain');
  if (model.name !== 'Z-Anatomy' || !parts.length) {
    hooks.notice?.('Load the bundled atlas with its brain surfaces to use brain mode.');
    return false;
  }
  let instance;
  try {
    const {loadBrain} = await import('./brain.js');
    instance = await loadBrain(parts);
  } catch (error) {
    if (request === modeRequest) hooks.notice?.('Could not open brain mode. ' + error.message);
    return false;
  }
  if (request !== modeRequest) { instance.leave(); return false; }
  finishTween();
  setHover(null);
  const {sel,group,stage,isolated,ghosts,hidden,revealed,side} = state;
  bodyState = {
    state:{sel,group,stage,isolated,ghosts,hidden,revealed,side}, clip:clip.on, home:atHome(),
    eye:camera.position.clone(), target:controls.target.clone(), rotation:camera.quaternion.clone(), fitted,
  };
  Object.assign(state,{sel:null,group:new Set(),isolated:false,ghosts:new Set(),hidden:new Set(),revealed:new Set()});
  clip.on = clipFrame.visible = false;
  hooks.clip?.();
  outline.selectedObjects = [];
  brain = instance;
  brain.enter(scene,meshes);
  hooks.mode?.();
  if (!setBrainView(brainView,network)) {
    hooks.notice?.('Unknown brain view or network. Showing brain anatomy.');
    setBrainView('anatomy');
  }
  return true;
}
function leaveBrain() {
  setHover(null);
  brain.leave();
  brain = null;
  Object.assign(state,bodyState.state);
  fitted = bodyState.fitted;
  clip.on = clipFrame.visible = bodyState.clip;
  hooks.clip?.();
  hooks.mode?.();
  outline.selectedObjects = [...state.group];
  refresh();
  hooks.buttons();
  hooks.select(state.sel);
  if (bodyState.home) fitBody(); // the free height may differ from when the body was left
  flyTo(bodyState.home ? HOME.eye : bodyState.eye,bodyState.target,550,true,bodyState.rotation);
  bodyState = null;
}
function frameBrain(ms = 450) {
  const measure = (r => () => fitDistance(r,1.1))(brain.radius);
  fitted = { center:brain.center, measure, distance:measure() };
  const eye = brain.center.clone().addScaledVector(new THREE.Vector3(state.sel?.side === 'R' ? -1 : 1,.25,.42).normalize(),fitted.distance);
  flyTo(eye,brain.center,ms,true);
}
// Refitting a panel or rotating a phone must preserve a manual zoom or pan.
let fitted = null; // what the camera last framed: the brain, or a ready-made view
export function refit() {
  if (!fitted || tween || controls.target.distanceToSquared(fitted.center)>1e-12 ||
      Math.abs(controls.getDistance()-fitted.distance)>.00001) return;
  const dist = fitted.measure();
  if (Math.abs(dist-fitted.distance)<.00001) return;
  fitted.distance = dist;
  camera.position.copy(controls.target).addScaledVector(back.clone().applyQuaternion(camera.quaternion),dist);
  invalidate();
}
export function setBrainView(view, id = brain?.network) {
  if (!brain || !['anatomy','networks'].includes(view) || (view === 'networks' && !brain.system(id))) return false;
  const changing = brain.view !== view;
  setHover(null);
  brain.showNetwork(view === 'networks' ? id : null);
  state.group.clear();
  state.sel = null;
  state.isolated = false;
  hooks.brainView?.();
  hooks.buttons();
  hooks.select(null);
  refresh();
  if (view === 'anatomy' || changing) frameBrain();
  return true;
}
export const setNetwork = id => setBrainView('networks',id);
// Pick out one hub: its regions light up and the panel marks its name.
export function pickHub(network, index) {
  if (brain.network !== network) setNetwork(network);
  const same = brain.hub?.[0] === network && brain.hub[1] === index;
  brain.hub = same ? null : [network, index];
  refresh();
  hooks.hub?.(brain.hub);
}
function goToBrain(id,side,picked = false) {
  if (brain.system(id)) return setNetwork(id);
  const profile = brain.profile(id);
  if (!profile && !brain.byId.has(id)) return false;
  if (profile?.marker && !state.schematics) {
    hooks.notice?.('Turn on schematic additions under Tissue types in Full body to show this marker.');
    return false;
  }
  side = profile?.side || (['L','R'].includes(side) ? side : null);
  const ms = brain.resolve(id,side);
  if (!ms.length) return false;
  if (brain.view !== 'anatomy') {
    setHover(null);
    brain.showNetwork(null);
    hooks.brainView?.();
  }
  ms.forEach(m => state.hidden.delete(m));
  state.isolated = false;
  select({id,side,mesh:ms[0]},false);
  if (!picked) frameBrain();
  return true;
}

/* ── Model ── */
let modelRoot = null;
export const model = { name: '' };
// Warm large static meshes between interactions. A pick can always build its
// own tree first. Stop scheduling if the user imports another model.
function warmPicking(root, pending) {
  if (!window.requestIdleCallback || !pending.length) return;
  pending.sort((a,b) => a.index.count - b.index.count);
  function warm(deadline) {
    if (root !== modelRoot) return;
    const start = performance.now();
    while (pending.length && deadline.timeRemaining() > 2 && performance.now() - start < 7) {
      const g = pending.pop();
      if (!g.boundsTree) g.computeBoundsTree(treeOptions);
    }
    if (pending.length) requestIdleCallback(warm);
  }
  requestIdleCallback(warm);
}
// Replace the whole model; adopt(root) must fill each mesh's userData (see adapter.js).
export function setModelRoot(root, name, adopt) {
  ++modeRequest;
  if (brain) leaveBrain();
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
  const pending = [];
  for (const m of meshes) {
    const g = m.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    // The six atlas layers are static. Use their world-space bounds as a cheap
    // first pass, then build triangle trees only for meshes reached by a ray.
    if (m.userData.sectionColor && g.boundingBox) {
      atlasBounds.set(m, g.boundingBox.clone().applyMatrix4(m.matrixWorld));
      if (g.index?.count > 3000) pending.push(g);
    }
    else if (g.index?.count > 3000) g.computeBoundsTree();
  }
  scene.add(root);
  warmPicking(root, pending);
  indexMeshes();
  updateClip();
}

/* ── Loop ── */

export function resize() {
  invalidate();
  const w = Math.max(innerWidth, 1), h = Math.max(innerHeight, 1);
  const wasHome=atHome();
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if(wasHome) {
    fitBody();
    if(tween) flyTo(HOME.eye,HOME.target,300,true); else camera.position.copy(HOME.eye);
  }
}
addEventListener('resize', resize);
resize();
const viewShift = new THREE.Vector2();
export const frame = { count: 0 };
function draw(now) {
  frameRequest = 0;
  const dt = lastFrame ? Math.min((now-lastFrame)/1000, .05) : 1/60;
  lastFrame = now;
  const motion = drawFrame(now, dt);
  if (motion || needsRender || tween || pointer.dirty || controls.pending) schedule();
  else lastFrame = 0;
}
// Returns whether the camera moved, in which case one more frame lets it settle.
function drawFrame(now, dt) {
  const moving=!!tween;
  if (tween) stepTween(now);
  const changed=controls.update(dt);
  // A 2 mm floor protects depth precision. Closer than 2 cm it must yield or it would cut the specimen.
  const distance = controls.getDistance();
  camera.near = Math.min(distance*.1, Math.max(.002, distance*.005));
  const f = hud.rect();
  const x=f.w/2-(f.left+f.right)/2,y=f.h/2-(f.top+f.bottom)/2;
  const shifted=Math.abs(x-viewShift.x)+Math.abs(y-viewShift.y)>.05;
  const motion = moving || changed || shifted;
  if (motion || needsRender) {
    viewShift.lerp({x,y},frame.count && !reducedMotion.matches ? 0.28 : 1);
    camera.setViewOffset(f.w, f.h, viewShift.x, viewShift.y, f.w, f.h);
  }
  if (pointer.dirty && !tween) { pointer.dirty = false; setHover(pick()); }
  if (!needsRender && !motion) return false;
  // During camera movement the emissive selection is enough. Draw the full
  // multi-pass outline once the camera comes to rest.
  const plain = composed(), outlined = !brain && state.sel && !plain;
  needsRender = !!outlined && motion;
  if (!brain) for (const m of state.group) {
    if (!plain) m.material.emissive.copy(SELECT_COLOR).multiplyScalar(.14);
    // A nerve seen through a muscle gives off a little light.
    else m.material.emissive.copy(m.material.color).multiplyScalar(m.userData.layer === 5 ? .35 : 0);
  }
  if (outlined && !motion) composer.render();
  else renderer.render(scene,camera);
  if (motion || frame.count === 0) hooks.camera?.();
  frame.count++;
  return motion;
}
// The model as it stands, cropped to the free part of the window. On white it suits a printer.
export function picture(white) {
  finishTween();
  controls.update(0);
  const { background } = scene, backdrop = scene.children.filter(o => o.isMesh && o.visible && o !== guide);
  if (white) {
    scene.background = null;
    renderer.setClearColor(0xffffff);
    for (const o of backdrop) o.visible = false;
    // The faint setting would vanish on paper. Brain tissue stays faint, or it would hide the areas inside it.
    if (state.isolated) for (const [m, o] of state.stage) if (o < PICK_MIN && m.userData.tissue !== 'brain') m.material.opacity = o * 2.5;
  }
  renderer.render(scene, camera);
  const f = hud.rect(), k = canvas.width / f.w, out = document.createElement('canvas');
  Object.assign(out, { width: (f.right - f.left) * k, height: (f.bottom - f.top) * k });
  out.getContext('2d').drawImage(canvas, -f.left * k, -f.top * k);
  if (white) {
    scene.background = background;
    renderer.setClearColor(0);
    for (const o of backdrop) o.visible = true;
    refresh();
  }
  invalidate();
  return out;
}
// Jump straight to the end of any camera move (used by ?report runs and screenshots).
export const finishTween = () => { if (tween) { stepTween(Infinity); invalidate(); } };
