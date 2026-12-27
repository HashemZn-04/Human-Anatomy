// Boot: knowledge base → atlas (with progress) → UI → URL parameters. The self-test runs only for ?report=1.
// URL parameters (handy for sharing a view, and used by the automated screenshot checks):
//   ?study=combined|muscles|deep|nerves|tendons|organs|skeletal|circulation|atlas    ?rig=legacy   old procedural rig
//   ?focus=<id>[&side=L|R][&isolate=1]   select & frame a structure or group
//   ?view=front|back|left|right|top|bottom    ?env=holo|forest|alaska    ?solo=<layer>
//   ?mode=brain&brainView=anatomy&focus=broca    ?mode=brain&brainView=networks&network=dmn
//   ?layers=2,6                           visible layers           ?op=1:40,2:100    layer opacity (%)
//   ?peel=2:1                             peel depth levels        ?sex=F            reproductive anatomy
//   ?only=muscles-hand,skeleton-upper-limb  show only meshes from these part modules   ?hide=<id>,<id>
//   ?clip=x:0.5[&scope=body][&flip=1]     cross-section            ?model=<url>      load a .glb
//   ?parts=skin,nervous-brain             build only these parts   ?report=1         write a JSON report into the page
//   ?cam=ex,ey,ez,tx,ty,tz                exact camera eye and target (applied last)
//   ?topic=<view id>[&side=L|R|both]      open a ready-made view    ?pair=<id>       isolate the focus with this nerve or muscle
//   ?topic=route:<muscle>  ?topic=level:c6    the route from the brain to a muscle, or the muscles of a spinal level
//   ?off=<tissue>,<tissue>                tissue types switched off    ?schematics=0  leave out the reconstructions
//   #view=<view id>[&side=L|R|both]       the light page behind a patient link. A browser keeps this part to itself.
import * as THREE from 'three';
import { DATA, loadData, topics } from './data.js';
import { loadAtlas } from './atlas.js';
import * as app from './app.js';
import { setModel, parseName, resolveByKnowledge, resolveMeshName, loadGltf } from './adapter.js';
import { initUI, onModel, toast, syncLayerUI, syncButtons, study } from './ui.js';
import { selfTest } from './selftest.js';

const q = new URLSearchParams(location.search), t0 = performance.now(), errors = [];
addEventListener('error', e => errors.push(String(e.message)));
addEventListener('unhandledrejection', e => errors.push(String(e.reason?.stack || e.reason)));
const loading = document.getElementById('loading'), bar = loading.querySelector('.bar i'), text = document.getElementById('loading-text');

let rigReport = null;
async function loadRig(legacy = q.get('rig') === 'legacy') {
  loading.classList.remove('done');
  text.textContent = legacy ? 'Building procedural body…' : 'Loading anatomy atlas…';
  bar.style.width = '0%';
  if (!legacy) {
    rigReport = await loadAtlas((fraction, msg) => { bar.style.width = Math.round(fraction*100)+'%'; text.textContent=msg+'…'; },q.get('parts')?.split(','));
    onModel();
    loading.classList.add('done');
    return rigReport;
  }
  const { buildRig } = await import('./rig/index.js');
  const { root, report } = await buildRig((f, part) => { bar.style.width = `${Math.round(f * 100)}%`; text.textContent = part ? `Building ${part.replace('-', ' › ')}…` : 'Ready'; }, q.get('parts')?.split(','));
  setModel(root, 'procedural body', parseName);
  onModel();
  loading.classList.add('done');
  rigReport = report;
  return report;
}
async function loadModel(url, name) {
  name ??= String(url).split(/[?#]/)[0].split('/').pop() || 'model';
  const startup = !loading.classList.contains('done');
  const progress = fraction => {
    if (startup) {
      text.textContent = 'Loading external model…';
      bar.style.width = Math.round(fraction * 100) + '%';
    } else toast(`Loading ${name}… ${Math.round(fraction * 100)}%`, 0);
  };
  progress(0);
  try {
    const root = await loadGltf(url, progress);
    setModel(root, name, resolveMeshName);
    // A file containing only a layer disabled in the previous study would
    // otherwise appear empty. Explicit URL overrides are applied afterwards.
    if (!app.meshes.some(m => m.visible)) {
      app.state.solo = null;
      for (const {userData} of app.meshes) {
        Object.assign(app.LAYERS[userData.layer], {on:true, opacity:1, peel:0});
      }
    }
    onModel();
    const matched = app.meshes.filter(m => m.userData.id), unmatched = app.meshes.filter(m => !m.userData.id).map(m => m.userData.label);
    if (unmatched.length) console.info(`[anatomy] ${unmatched.length} meshes not in the knowledge base (map them with a resolver):`, [...new Set(unmatched)]);
    toast(`${name}: ${matched.length} of ${app.meshes.length} meshes matched to ${new Set(matched.map(m => m.userData.id)).size} structures`, 7000);
    app.resetCamera();
    loading.classList.add('done');
    return true;
  } catch (err) {
    toast(`Could not load ${name}: ${err.message || err}. Use a self-contained .glb.`, 9000);
    return false;
  }
}
const loadFile = file => { const url = URL.createObjectURL(file); loadModel(url, file.name).finally(() => URL.revokeObjectURL(url)); };

// Vertices of inner structures that poke out through the skin (> 1.5 mm), per mesh. Procedural body only.
async function outsideSkin() {
  if (app.model.name !== 'procedural body') return null;
  const { bodySDF } = await import('./rig/body.js');
  const f = bodySDF(), out = [], v = new THREE.Vector3();
  for (const m of app.meshes) {
    if (m.userData.layer === 1 || !m.userData.part) continue;
    const p = m.geometry.attributes.position, step = Math.max(1, Math.floor(p.count / 80));
    let n = 0, bad = 0, worst = 0;
    for (let i = 0; i < p.count; i += step, n++) {
      const d = f(...v.fromBufferAttribute(p, i).toArray());
      if (d > 0.0015) { bad++; worst = Math.max(worst, d); }
    }
    if (bad / n > 0.03) out.push({ mesh: m.name, part: m.userData.part, pct: Math.round((100 * bad) / n), maxMm: Math.round(worst * 1000) });
  }
  return out.sort((a, b) => b.maxMm - a.maxMm);
}

async function applyParams() {
  const list = k => q.get(k)?.split(',').filter(Boolean) ?? [];
  if (q.has('study')) study(q.get('study'));
  if (['M','F'].includes(q.get('sex')) && app.model.name!=='Z-Anatomy') app.setSex(q.get('sex'));
  const validLayer = n => Object.hasOwn(app.LAYERS,n);
  const shown = list('layers').filter(validLayer);
  if (shown.length) for (const [n, L] of Object.entries(app.LAYERS)) L.on = shown.includes(n);
  for (const kv of list('op')) {
    const [n,v] = kv.split(':');
    if (validLayer(n) && Number.isFinite(+v)) app.LAYERS[n].opacity = THREE.MathUtils.clamp(v/100,0,1);
  }
  for (const kv of list('peel')) {
    const [n,v] = kv.split(':');
    if (validLayer(n) && Number.isInteger(+v)) app.LAYERS[n].peel = THREE.MathUtils.clamp(+v,0,app.LAYERS[n].maxDepth-1);
  }
  if (validLayer(q.get('solo'))) app.state.solo = +q.get('solo');
  if (q.has('only')) { const parts = list('only'); app.meshes.forEach(m => { if (!parts.includes(m.userData.part)) app.state.hidden.add(m); }); }
  for (const [id, side] of list('hide').map(v => v.split(':'))) app.meshesOf({ id, side }).forEach(m => app.state.hidden.add(m));
  if (q.has('off')) app.state.excluded = new Set(list('off'));
  if (q.get('schematics') === '0') { app.state.schematics = false; app.indexMeshes(); onModel(); }
  if (q.has('clip')) {
    const [axis, pos] = q.get('clip').split(':');
    if (['x','y','z'].includes(axis)) Object.assign(app.clip, { on:true, axis,
      pos:Number.isFinite(+pos) ? THREE.MathUtils.clamp(+pos,0,1) : .5,
      scope:q.get('scope') === 'head' ? 'head' : 'body', flip:q.get('flip') === '1' });
    else toast('Unknown section plane. Choose X, Y or Z.');
  }
  syncLayerUI();
  syncButtons();
  app.refresh();
  if (q.has('clip')) app.updateClip(!q.has('focus') && !q.has('view'));
  const mode = q.get('mode');
  if (q.has('env') && app.environments.current !== q.get('env')) toast('Unknown environment. Keeping the current lighting.');
  if (mode === 'brain') {
    await app.setMode(mode,q.get('brainView') || 'anatomy',q.get('network') || 'all');
    app.finishTween();
  } else if (mode && mode !== 'body') toast('Unknown mode. Showing the full atlas.');
  if (q.has('focus')) {
    if (!app.goTo(q.get('focus'), q.get('side'))) toast(`"${q.get('focus')}" is not in the loaded model`);
    else if (q.has('pair')) app.compareWith(q.get('pair'));
    else if (q.get('isolate') === '1') app.toggleIsolate();
  }
  if (q.has('topic') && await app.showTopic(q.get('topic'), q.get('side')) === false) toast(`"${q.get('topic')}" is not a ready-made view`);
  if (q.has('view')) setTimeout(() => app.view(q.get('view')), q.has('focus') ? 1100 : 0);
  if (q.has('cam')) setTimeout(() => { // exact camera: eye x,y,z, target x,y,z
    const coords = list('cam').map(Number);
    if (coords.length !== 6 || !coords.every(Number.isFinite)) return toast('Camera coordinates require six numbers.');
    const [ex, ey, ez, tx, ty, tz] = coords;
    app.finishTween();
    app.camera.position.set(ex, ey, ez);
    app.controls.target.set(tx, ty, tz);
    app.invalidate();
  }, q.has('view') ? 2200 : 0);
}
// The address of what is on screen. applyParams() reads it back.
function link() {
  const { state, clip, LAYERS, brain, camera, controls } = app, { sel } = state, page = location.origin + location.pathname;
  // A route or a spinal level has no light page of its own.
  if (sel?.topic) return `${page}${topics.get(sel.topic).derived ? '?topic=' : '#view='}${sel.topic}&side=${sel.side || 'both'}`;
  if (app.model.name !== 'Z-Anatomy') return null;
  const p = {}, layers = Object.entries(LAYERS), pick = (test, text) => layers.filter(([, L]) => test(L)).map(text).join();
  if (brain) Object.assign(p, { mode:'brain', brainView:brain.view, network:brain.view === 'networks' && brain.network });
  else {
    const hidden = new Set([...state.hidden].map(({ userData:{ id, side } }) => id + (side ? ':' + side : '')));
    Object.assign(p, {
      layers:pick(L => L.on, ([n]) => n), op:pick(L => L.opacity < 1, ([n, L]) => n + ':' + Math.round(L.opacity * 100)),
      peel:pick(L => L.peel, ([n, L]) => n + ':' + L.peel), solo:state.solo, off:[...state.excluded].join(), schematics:!state.schematics && '0',
      hide:[...hidden].join(), pair:sel?.partner, isolate:state.isolated && !sel?.partner && 1,
      clip:clip.on && clip.axis + ':' + clip.pos.toFixed(3), scope:clip.on && clip.scope, flip:clip.on && clip.flip && 1,
    });
  }
  Object.assign(p, { focus:sel?.id, side:sel?.id && (sel.side || 'both'), env:app.environments.current,
    cam:[...camera.position, ...controls.target].map(v => +v.toFixed(3)).join() });
  // Commas and colons are legal in a query, and a readable link is easier to trust.
  return page + '?' + Object.entries(p).filter(([k, v]) => v || k === 'off').map(([k, v]) => k + '=' + encodeURIComponent(v).replace(/%2C/g, ',').replace(/%3A/g, ':')).join('&');
}

function fail(err) {
  console.error(err);
  loading.classList.remove('done');
  text.textContent='Unable to load the anatomy atlas. '+err.message;
  loading.querySelector('.bar').hidden=true;
  document.getElementById('file-hint').hidden=false;
  throw err;
}
await loadData().catch(fail);
const hash = new URLSearchParams(location.hash.slice(1)), topic = topics.has(hash.get('view')) && hash.get('view');
addEventListener('hashchange', () => location.reload());
document.body.classList.toggle('light', !!topic);
initUI({ link, loadFile, loadRig: () => loadRig(false).then(() => app.resetCamera()).catch(fail) });
app.fitBody();
app.camera.position.copy(app.HOME.eye);
// A standalone model does not need any of the six bundled layers.
let test;
if (topic) {
  await loadAtlas(fraction => { bar.style.width = Math.round(fraction*100)+'%'; }, null, topic).catch(fail);
  onModel();
  app.showTopic(topic, hash.get('side'));
  app.finishTween();
  loading.classList.add('done');
} else if (hash.has('view')) {
  // Never answer a damaged patient link with the whole atlas.
  loading.innerHTML = `<p>This link is not complete. Ask the person who sent it for a new one.</p><p><a href="${location.pathname}">Open the full atlas (20 MB)</a></p>`;
} else {
  if (!q.get('model') || !await loadModel(q.get('model'))) await loadRig().catch(fail);
  if (q.get('report') === '1') test = selfTest(); // before the parameters change what is shown
  await applyParams();
}
window.anatomy = { ...app, get brain(){return app.brain;}, get pickables(){return app.pickables;}, DATA, topics, link, setModel, loadModel, loadRig, parseName, resolveByKnowledge, resolveMeshName, selfTest, outsideSkin };

if (test) {
  setTimeout(async () => {
    app.finishTween();
    const leaves = Object.values(DATA).filter(d => !d.children.length);
    const missing = {};
    for (const id of test.missing) (missing[DATA[id].part] ??= []).push(id);
    const report = {
      bootMs: Math.round(performance.now() - t0), entries: Object.keys(DATA).length, leaves: leaves.length, meshes: app.meshes.length,
      triangles: app.meshes.reduce((s, m) => s + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3, 0),
      parts: rigReport?.parts, selfTestFails: test.fails, missingMeshes: missing,
      meshesWithoutData: app.meshes.filter(m => !m.userData.id).map(m => m.name),
      outsideSkin: await outsideSkin(), errors,
    };
    const pre = document.createElement('pre');
    pre.id = 'report';
    pre.textContent = JSON.stringify(report, null, 1);
    document.body.append(pre);
  }, 1500);
}
