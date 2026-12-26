// Runs on every load; results go to the console (and to ?report=1). Fails loudly if data, rig, name resolution or
// pick filtering drift apart. Missing meshes are reported, not failed: the procedural body may cover a subset.
import { connections } from './connections.js';
import * as THREE from 'three';
import { DATA, inherited } from './data.js';
import { brain, LAYERS, state, clip, meshes, model, pickables, refresh, updateClip, clipPlane, clippedAway, pointer, presentIdSet } from './app.js';
import { parseName, resolveByKnowledge, guessLayer } from './adapter.js';

export function selfTest() {
  const fails = [], ok = (cond, msg) => cond || fails.push(msg);
  for (const [id, d] of Object.entries(DATA)) {
    if (d.catalog) {
      ok(d.name && LAYERS[d.layer] && d.part, id+' invalid atlas entry');
      ok(!d.parent || DATA[d.parent], id+' missing atlas parent');
      if (d.layer===2 && !d.children.length) ok([1,2,3].includes(d.depth),id+' invalid depth');
      continue;
    }
    for (const k of ['name', 'latin', 'system', 'region', 'function']) ok(d[k], `${id}.${k} missing`);
    ok(LAYERS[d.layer], `${id}.layer invalid`);
    ok(inherited(id, 'activation')?.value?.length, `${id}.activation empty`);
    const p = inherited(id, 'pathology')?.value;
    for (const k of ['injuries', 'warningSigns', 'prevention']) ok(p?.[k]?.length, `${id}.pathology.${k} empty`);
    ok((d.related || []).every(r => DATA[r]), `${id}.related has an unknown id`);
    ok(!d.parent || DATA[d.parent], `${id}.parent unknown`);
  }
  for (const [id,links] of connections) {
    ok(DATA[id] && links.every(k=>DATA[k]&&[2,5].includes(DATA[k].layer)&&DATA[id].layer!==DATA[k].layer&&connections.get(k)?.includes(id)), 'Invalid motor link '+id);
  }
  ok(meshes.length && meshes.every(m => (m.userData.id ? DATA[m.userData.id] : m.userData.label)), 'mesh without data or label');
  if (DATA.biceps_brachii) {
    ok(parseName('biceps_brachii_R')?.id === 'biceps_brachii' && parseName('biceps_brachii_R').side === 'R', 'parseName side');
    ok(parseName('biceps_brachii_L_2')?.side === 'L' && parseName('nope_R') === null, 'parseName variants');
    const kb = (name, id, side = null) => { if (!DATA[id]) return; const r = resolveByKnowledge(name); ok(r?.id === id && r.side === side, `resolve "${name}" gave ${r?.id}/${r?.side}`); };
    kb('Biceps brachii muscle.l', 'biceps_brachii', 'L');
    kb('Musculus biceps brachii', 'biceps_brachii');
    kb('Ulna.r', 'ulna', 'R');
    kb('Ulnar nerve.l', 'ulnar_nerve', 'L');
    kb('Humerus.001', 'humerus');
    if (DATA.median_nerve && !DATA.median_cubital_vein) ok(resolveByKnowledge('Median cubital vein')?.id !== 'median_nerve', 'resolver false positive (vein → nerve)');
  }
  ok(guessLayer('optic nerve') === 5 && guessLayer('navicular bone') === 6 && guessLayer('left renal vein') === 4 && guessLayer('right kidney') === 3, 'guessLayer');
  if (brain) {
    ok(pickables.every(m => m.userData.tissue === 'brain' || brain.arcs === m.parent ||
      brain.landmarks === m.parent), 'body mesh pickable in brain mode');
  } else {
    const saved = { on: LAYERS[5].on, opacity: LAYERS[2].opacity, solo: state.solo, isolated: state.isolated };
    state.solo = null; state.isolated = false;
    LAYERS[5].on = false; LAYERS[2].opacity = 0.2; refresh();
    ok(!pickables.some(m => m.userData.layer === 5 || m.userData.layer === 2), 'hidden/faded layer is pickable');
    LAYERS[5].on = saved.on; LAYERS[2].opacity = saved.opacity; state.solo = saved.solo; state.isolated = saved.isolated; refresh();
    pointer.dirty = pointer.in;
    const headMesh = meshes.find(m => m.userData.head);
    if (headMesh) {
      const savedClip = { ...clip }, p = new THREE.Vector3();
      Object.assign(clip, { on: true, axis: 'x', pos: 0.5, flip: false, scope: 'head' });
      updateClip();
      clipPlane.coplanarPoint(p);
      const hit = d => ({ object: headMesh, point: p.clone().addScaledVector(clipPlane.normal, d) });
      ok(clippedAway(hit(-0.01)) && !clippedAway(hit(0.01)), 'clip hit filter');
      Object.assign(clip, savedClip);
      updateClip();
    }
  }
  const leaves = Object.values(DATA).filter(d => !d.children.length), missing = leaves.filter(d => !presentIdSet().has(d.id) && !(d.sex && d.sex !== state.sex));
  if (fails.length) console.error('[anatomy self-test] FAIL', fails);
  else console.info(`[anatomy self-test] ok: ${Object.keys(DATA).length} entries, ${meshes.length} meshes (${model.name}); ${missing.length} of ${leaves.length} leaf structures have no mesh yet`);
  return { fails, missing: missing.map(d => d.id) };
}
