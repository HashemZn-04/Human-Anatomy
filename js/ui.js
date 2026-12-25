// DOM: control panel (layers, peel, sex, browser, cross-section, views, model), inspector drawer, search, input.
import { connections } from './connections.js';
import { DATA, ancestors, inherited } from './data.js';
import { PARTS } from './rig/index.js';
import {
  LAYERS, PICK_MIN, state, clip, meshes, model, hooks, hud, canvas, pointer, labelOf, selectionOf, meshesOf, present, presentIdSet,
  compareWith, indexMeshes, refresh, select, focusOn, toggleIsolate, hideSelected, unhideAll, resetCamera, view, goTo, setSex, updateClip, dropHiddenSelection, pick, setHover,
} from './app.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const FEATURED = ['hippocampus', 'biceps_brachii', 'scaphoid', 'vagus_nerve', 'anterior_cruciate_ligament', 'heart'];
const PART_TITLES = {
  'skin': 'Skin', 'skeleton-skull': 'Skull', 'skeleton-axial': 'Spine & thorax', 'skeleton-upper-limb': 'Upper limb', 'skeleton-lower-limb': 'Pelvis & lower limb',
  'muscles-head': 'Head', 'muscles-neck': 'Neck', 'muscles-trunk': 'Thorax, abdomen & pelvic floor', 'muscles-back': 'Back', 'muscles-upper-limb': 'Shoulder, arm & forearm',
  'muscles-hand': 'Hand', 'muscles-hip-thigh': 'Hip & thigh', 'muscles-leg-foot': 'Leg & foot', 'organs-thorax': 'Thorax', 'organs-abdomen': 'Abdomen',
  'organs-pelvis': 'Pelvis & reproductive', 'organs-head-neck': 'Head & neck', 'vessels-head-thorax': 'Head, neck & thorax', 'vessels-abdomen-pelvis': 'Abdomen & pelvis',
  'vessels-limbs': 'Limbs', 'nervous-brain': 'Brain & spinal cord', 'nervous-cranial-autonomic': 'Cranial & autonomic nerves', 'nervous-spinal-upper': 'Spinal nerves: neck, arm, chest',
  'nervous-spinal-lower': 'Spinal nerves: abdomen, pelvis, leg',
};
const drawer = $('drawer'), tip = $('tip');

/* ── HUD-free screen area (the camera centres the target in it) ── */
hud.rect = () => {
  const w = Math.max(innerWidth, 1), h = Math.max(innerHeight, 1), panel = $('panel');
  let left = 0, right = w, top = 0, bottom = h;
  if ($('panel-details').open && panel.offsetWidth < w * 0.5) left = panel.offsetLeft + panel.offsetWidth;
  else if (panel.offsetHeight < h * 0.3) top = panel.offsetTop + panel.offsetHeight;
  if (!drawer.classList.contains('closed')) {
    if (drawer.offsetTop > h * 0.2) bottom = drawer.offsetTop;
    else right = drawer.offsetLeft;
  }
  if(w<768 && drawer.classList.contains('closed'))bottom-=66;
  if (right - left < w * 0.35) left = 0;
  return { left, right, top, bottom, w, h };
};

/* ── Layers ── */
// Presets choose a starting dissection. Layer and tissue controls remain independent.
const filters = {
  2:{muscle:'Muscle',tendon:'Tendons',aponeurosis:'Aponeuroses',abdominalSheet:'Abdominal sheets',ligament:'Ligaments & joints',fascia:'Fascia',sheath:'Bursae & sheaths'},
  4:{artery:'Arteries',vein:'Veins',lymph:'Lymphatic'},
  5:{brain:'Brain',cord:'Spinal cord',root:'Roots & ganglia',nerve:'Cranial & peripheral nerves',autonomic:'Autonomic'}
};
const hiddenByDefault=['fascia','sheath','abdominalSheet'];
const presets={
  muscles:{layers:{2:1,6:1},off:hiddenByDefault},
  nerves:{layers:{5:1,6:.08},off:[]},
  tendons:{layers:{2:1,6:.16},off:['muscle','ligament','sheath','fascia']},
  deep:{layers:{2:1,6:1},peel:1,off:hiddenByDefault},
  organs:{layers:{3:1,6:.10},off:[]},
  atlas:{layers:{1:.1,2:1,3:1,4:1,5:1,6:1},off:[]},
};
export function study(name){
  const preset=presets[name];
  if(!preset)return;
  select(null);
  state.solo=null;
  state.hidden.clear();
  state.excluded=new Set(preset.off);
  for(const [key,L] of Object.entries(LAYERS)){
    L.on=key in preset.layers;
    L.opacity=preset.layers[key]??1;
    L.peel=key==='2'?preset.peel||0:0;
  }
  clip.on=false;
  updateClip();
  syncLayerUI();
  syncButtons();
  if(innerWidth<768)$('panel-details').open=false;
  resetCamera();
}
function initStudy(){
  $('tissues').innerHTML=Object.entries(filters).map(([layer,types])=>
    '<h4>'+LAYERS[layer].name+'</h4><div>'+Object.entries(types).map(([key,name])=>
      '<label><input type="checkbox" data-tissue="'+key+'"> '+name+'</label>').join('')+'</div>').join('');
  $('presets').addEventListener('click',e=>study(e.target.closest('[data-study]')?.dataset.study));
  $('tissue-menu').addEventListener('change',e=>{
    const t=e.target.dataset.tissue;
    if(t){
      if(e.target.checked)state.excluded.delete(t);
      else state.excluded.add(t);
      if(e.target.checked){
        const n=Number(Object.keys(filters).find(n=>t in filters[n]));
        LAYERS[n].on=true;
        if(state.solo!==n)state.solo=null;
      }
    }else {
      state.schematics=e.target.checked;
      indexMeshes();
      const sel=state.sel;
      if(sel)select(presentIdSet().has(sel.id)?{...sel,partner:presentIdSet().has(sel.partner)?sel.partner:null}:null,false);
      onModel();
    }
    refresh();
    dropHiddenSelection();
    syncLayerUI();
  });
}
function syncStudy(){
  for(const b of document.querySelectorAll('[data-tissue]'))b.checked=!state.excluded.has(b.dataset.tissue);
  $('schematics').checked=state.schematics;
  $('filter-status').textContent=(state.excluded.size?state.excluded.size+' off':'All tissues')+(state.schematics?'':' · Atlas only');
  for(const b of document.querySelectorAll('[data-study]')){
    const {layers,peel=0,off}=presets[b.dataset.study];
    const active=!state.solo&&!state.isolated&&LAYERS[2].peel===peel&&
      Object.entries(LAYERS).every(([k,v])=>v.on===(k in layers)&&(!v.on||v.opacity===layers[k]))&&
      off.length===state.excluded.size&&off.every(t=>state.excluded.has(t));
    b.setAttribute('aria-pressed',active);
  }
}

function buildLayerUI() {
  $('layers').innerHTML = Object.entries(LAYERS).map(([n, L]) => `
    <div class="card layer" data-layer="${n}">
      <div class="row">
        <input type="checkbox" data-k="on" aria-label="Show ${L.name}">
        <span class="dot" style="background:${L.color}"></span>
        <div class="grow"><div class="name">${L.name} <span data-count>0</span></div><div class="detail">${L.detail}</div></div>
        <button type="button" data-k="solo" class="btn sm" aria-pressed="false">Solo</button>
      </div>
      <div class="row slider"><input type="range" min="0" max="100" data-k="opacity" class="grow" aria-label="${L.name} opacity"><output></output></div>
      <div class="row slider" data-peel hidden><span class="peel-label">Peel</span><input type="range" min="0" max="2" step="1" data-k="peel" class="grow" aria-label="${L.name}: peel away depth levels"><output></output></div>
    </div>`).join('');
  $('layers').addEventListener('input', e => {
    const n = +e.target.closest('[data-layer]').dataset.layer, k = e.target.dataset.k, L = LAYERS[n];
    if (k === 'on') L.on = e.target.checked;
    if (k === 'opacity') L.opacity = e.target.value / 100;
    if (k === 'peel') L.peel = +e.target.value;
    syncLayerUI();
    refresh();
    dropHiddenSelection();
  });
  $('layers').addEventListener('click', e => {
    const b = e.target.closest('[data-k=solo]');
    if (!b) return;
    const n = +b.closest('[data-layer]').dataset.layer;
    state.solo = state.solo === n ? null : n;
    syncLayerUI();
    refresh();
    dropHiddenSelection();
  });
}
export function syncLayerUI() {
  syncStudy();
  for (const row of document.querySelectorAll('[data-layer]')) {
    const n = +row.dataset.layer, L = LAYERS[n], solo = state.solo === n, pct = Math.round(L.opacity * 100);
    row.querySelector('[data-k=on]').checked = L.on;
    row.querySelector('[data-k=opacity]').value = pct;
    row.querySelector('.slider output').textContent = `${pct}%`;
    const peel = row.querySelector('[data-peel]');
    peel.hidden = (L.maxDepth ?? 1) < 2;
    peel.querySelector('input').max = Math.max(1, (L.maxDepth ?? 1) - 1);
    peel.querySelector('input').value = L.peel;
    peel.querySelector('output').textContent = ['none', 'superficial', '+ intermediate'][L.peel];
    const b = row.querySelector('[data-k=solo]');
    b.setAttribute('aria-pressed', solo);
    b.classList.toggle('on', solo);
    row.classList.toggle('dim', !!state.solo && !solo);
  }
}
function syncCounts() {
  const per = {};
  for (const m of meshes) if (present(m)) (per[m.userData.layer] ??= new Set()).add(m.userData.id ?? m.userData.label);
  for (const row of document.querySelectorAll('[data-layer]')) row.querySelector('[data-count]').textContent = per[row.dataset.layer]?.size ?? 0;
  $('count').textContent = new Set(meshes.filter(present).map(m=>m.userData.id??m.userData.label)).size.toLocaleString();
}
export function syncButtons() {
  for (const b of [$('btn-isolate'), $('d-isolate')]) {
    b.disabled = !state.sel;
    b.textContent = state.isolated ? 'Show all' : b.id === 'd-isolate' ? 'Isolate' : 'Isolate selected';
  }
  $('d-hide').disabled = !state.sel || !!state.sel.partner;
  $('btn-unhide').hidden = !state.hidden.size;
  $('btn-unhide').textContent = `Show hidden (${new Set([...state.hidden].map(m => `${m.userData.id}|${m.userData.side}`)).size})`;
  for (const b of document.querySelectorAll('#sex [data-sex]')) { const on = b.dataset.sex === state.sex; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
}

/* ── Inspector ── */
const chipFor = id => `<button type="button" class="chip" data-go="${id}"${presentIdSet().has(id) ? '' : ' disabled title="Not in the loaded model"'}>${esc(DATA[id].name)}</button>`;
const list = (items, color) => `<ul class="bullets" style="--bullet:${color}">${items.map(t => `<li><span>${esc(t)}</span></li>`).join('')}</ul>`;
const section = (title, body) => `<section><h3 class="eyebrow">${title}</h3>${body}</section>`;
function anatomyDetails(d,sel){
  const pieces=meshesOf(sel), sides=meshesOf({id:d.id}), present=presentIdSet();
  const pair=d.sided!==false&&['L','R'].every(side=>sides.some(m=>m.userData.side===side));
  const tissues=[...new Set(pieces.map(m=>m.userData.tissue).filter(Boolean))];
  const types=tissues.map(k=>filters[2][k]||filters[4][k]||filters[5][k]||({sense:'Special senses',larynx:'Larynx',organ:'Organ',tooth:'Tooth',bone:'Bone',cartilage:'Cartilage',skin:'Skin'})[k]);
  const switches=pair&&!sel.partner?'<div class="laterality">'+['L','R','both'].map(k=>
    '<button class="btn sm" data-go="'+d.id+'" data-side="'+k+'" aria-pressed="'+((sel.side||'both')===k)+'">'+({L:'Left',R:'Right',both:'Both'})[k]+'</button>').join('')+'</div>':'';
  const schematic=pieces.filter(m=>m.userData.source==='schematic').length;
  const note=schematic?'<p class="caution">'+(schematic===pieces.length?'Schematic reconstruction':'Includes schematic reconstructions')+'. Position, thickness and course are approximate.</p>':'';
  const surface=d.id.endsWith('_tendon_surface')?'<p class="inherited">This selection follows the attachment markings on the muscle surface. It may include more than one attachment.</p>':'';
  const source=types.length?'<p class="origin">'+esc(types.join(' · '))+' · '+pieces.length+' mesh '+(pieces.length===1?'part':'parts')+'</p>':'';
  const links=Object.values(DATA).filter(n=>present.has(n.id)&&n.related?.includes(d.id)&&!d.related?.includes(n.id));
  const reverse=links.length?section('Referenced by','<div class="chips">'+links.map(n=>chipFor(n.id)).join('')+'</div>'):'';
  const motorId=d.layer===5?d.id:[d.id,...ancestors(d.id)].find(k=>connections.has(k));
  const motor=(connections.get(motorId)||[]).filter(k=>present.has(k));
  let trace='';
  if(motor.length&&tissues.some(t=>t==='nerve'||t==='muscle')){
    const labels=motor.map(k=>'<button class="chip" data-pair="'+k+'" aria-pressed="'+(sel.partner===k)+'">'+esc(DATA[k].name)+'</button>').join('');
    trace=section(d.layer===2?'Motor supply':'Muscle targets',
      '<p class="inherited">'+(sel.partner?'Nerve in gold, muscle translucent. Select again to return.':'Select a name to see the nerve and muscle together. Selected links only.')+'</p><div class="chips">'+labels+'</div>');
  }
  const level=d.inferredLevel?'<p class="inherited">Level inferred from the order of the roots and their exits alongside the vertebrae. The source groups several levels together.</p>':'';
  return {top:switches+source+note+surface+level+trace, reverse};
}

function openDrawer(sel) {
  if(innerWidth<768)$('panel-details').open=false;
  const d = DATA[sel.id], side = sel.side, mesh = meshesOf(sel)[0], layer = d?.layer ?? mesh?.userData.layer ?? 2;
  $('d-name').textContent = sel.partner ? d.name+' + '+DATA[sel.partner].name : d?.name ?? sel.mesh?.userData.label ?? 'Structure';
  $('d-latin').textContent = d?.latin ?? '';
  $('d-badges').innerHTML =
    `<span class="chip"><span class="dot" style="background:${LAYERS[layer].color}"></span>Layer ${layer}: ${esc(LAYERS[layer].name)}</span>` +
    [d?.region, side && (side === 'L' ? 'Left' : 'Right'), d?.sex && (d.sex === 'M' ? 'Male' : 'Female')].filter(Boolean).map(t => `<span class="chip">${esc(t)}</span>`).join('');
  const path = d ? ancestors(d.id).reverse() : [];
  $('d-path').innerHTML = path.length ? `<span class="chip" style="box-shadow:none;background:none;padding-left:0">Part of</span>${path.map(id => `<button type="button" class="chip" data-go="${id}" data-side="${side ?? ''}">${esc(DATA[id].name)}</button>`).join('<span style="color:var(--faint)">›</span>')}` : '';
  $('d-path').hidden = !path.length;
  if (!d) {
    $('d-body').innerHTML = `<p>This part comes from the loaded model, but no knowledge-base entry matches its name, so its layer was guessed. Add an entry to a <code>data/*.json</code> file or pass a name resolver to <code>anatomy.setModel()</code> to link it.</p>`;
  } else {
    const details=anatomyDetails(d,sel);
    const facts = d.facts && Object.keys(d.facts).length ? section('Key facts', `<dl class="facts">${Object.entries(d.facts).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`) : '';
    const act = !d.catalog && inherited(d.id, 'activation'), pat = !d.catalog && inherited(d.id, 'pathology');
    const from = r => (r && r.from !== d.id ? `<p class="inherited">From the ${esc(DATA[r.from].name)} entry.</p>` : '');
    const related = (d.related || []).filter(id => DATA[id] && id !== d.id);
    const kids = d.children.filter(id => presentIdSet().has(id)).sort((a, b) => DATA[a].name.localeCompare(DATA[b].name, undefined, { numeric: true }));
    $('d-body').innerHTML =
      details.top + (d.function ? section('Overview', `<p class="lead">${esc(d.function)}</p>`) : '') + facts +
      (kids.length ? section(`Includes (${kids.length})`, `<div class="chips">${kids.map(chipFor).join('')}</div>`) : '') +
      (act ? section('Activation &amp; stimulation', list(act.value, 'var(--accent)') + from(act)) : '') +
      (pat ? section('Pathology &amp; injury prevention', `
        <h4 style="color:var(--rose)">Common injuries</h4>${list(pat.value.injuries, 'var(--rose)')}
        <h4 style="color:var(--amber)">Warning signs</h4>${list(pat.value.warningSigns, 'var(--amber)')}
        <h4 style="color:var(--emerald)">Prevention &amp; mobility</h4>${list(pat.value.prevention, 'var(--emerald)')}${from(pat)}`) : '') +
      (related.length ? section('Related structures', `<div class="chips">${related.map(chipFor).join('')}</div>`) : '') +
      details.reverse +
      `<p class="disclaimer">Educational reference only, not medical advice. See a clinician for symptoms, and seek emergency care for red-flag signs.</p>`;
  }
  $('d-body').scrollTop = 0;
  drawer.classList.remove('closed');
  drawer.removeAttribute('inert');
  markTree(sel);
}
function closeDrawer() {
  if (drawer.contains(document.activeElement)) document.activeElement.blur();
  drawer.classList.add('closed');
  drawer.setAttribute('inert', '');
  markTree(null);
}
const onGo = e => {
  const partner=e.target.closest('[data-pair]')?.dataset.pair;
  if(partner){compareWith(partner);return;}
  const b = e.target.closest('[data-go]');
  if (!b) return;
  e.preventDefault();
  const sameSide=state.sel?.side;
  const preferred=sameSide && meshesOf({id:b.dataset.go,side:sameSide}).length ? sameSide : null;
  if (!goTo(b.dataset.go, b.dataset.side || (drawer.contains(b)?preferred:null))) toast(`${DATA[b.dataset.go]?.name ?? b.dataset.go} is not in the loaded model yet`);
  else if ($('panel').offsetWidth >= innerWidth * 0.5) $('panel-details').open = false; // narrow screens: room for the inspector
};

/* ── Structure browser: layer › region file › parent/child tree ── */
function buildTree() {
  const byPart = Map.groupBy(Object.values(DATA).filter(d=>presentIdSet().has(d.id)), d => d.part);
  const node = d => {
    const kids = d.children.map(id => DATA[id]).filter(c => c.part === d.part && presentIdSet().has(c.id)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const cls = presentIdSet().has(d.id) ? '' : ' absent';
    return kids.length
      ? `<details><summary><button type="button" class="go${cls}" data-go="${d.id}" data-tree="${d.id}">${esc(d.name)}</button> <span class="count">${kids.length}</span></summary>${kids.map(node).join('')}</details>`
      : `<button type="button" class="leaf${cls}" data-go="${d.id}" data-tree="${d.id}">${esc(d.name)}</button>`;
  };
  $('tree').innerHTML = Object.entries(LAYERS).map(([n, L]) => {
    const parts = PARTS.filter(p => byPart.get(p)?.[0]?.layer === +n);
    if (!parts.length) return '';
    return `<details><summary><span class="dot" style="display:inline-block;background:${L.color}"></span> L${n} · ${L.name}</summary>${parts.map(p => {
      const list = byPart.get(p), roots = list.filter(d => !d.parent || DATA[d.parent]?.part !== p).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      return `<details><summary>${esc(PART_TITLES[p] ?? p)} <span class="count">${list.length}</span></summary>${roots.map(node).join('')}</details>`;
    }).join('')}</details>`;
  }).join('');
}
function markTree(sel) {
  for (const b of document.querySelectorAll('#tree .sel')) b.classList.remove('sel');
  const b = sel?.id && document.querySelector(`#tree [data-tree="${CSS.escape(sel.id)}"]`);
  if (b) b.classList.add('sel');
}

/* ── Search ── */
export function findEntry(q) {
  q = q.trim().toLowerCase();
  if (!q) return null;
  const all = Object.values(DATA).filter(d=>presentIdSet().has(d.id)), keys = d => [d.name, d.latin, d.id.replace(/_/g, ' '), ...(d.aliases || [])].filter(Boolean).map(s => String(s).toLowerCase());
  return all.find(d=>d.name.toLowerCase()===q||d.id.replaceAll('_',' ')===q) || all.find(d => keys(d).includes(q)) || all.find(d => keys(d).some(k => k.startsWith(q))) || all.find(d => keys(d).some(k => k.includes(q))) || null;
}
function runSearch() {
  const search = $('search'), value=search.value.trim(), prefix=value.match(/^(left|right|both)\s+/i);
  let d=findEntry(value), side;
  if(prefix && !Object.values(DATA).some(e=>e.name.toLowerCase()===value.toLowerCase()&&presentIdSet().has(e.id))){
    const both=findEntry(value.slice(prefix[0].length));
    if(both){ d=both; side={left:'L',right:'R',both:'both'}[prefix[1].toLowerCase()]; }
  }
  if (!d || !goTo(d.id,side)) {
    search.setCustomValidity(d ? `${d.name} is not in the loaded model yet` : 'No matching structure');
    search.reportValidity();
    return;
  }
  if ($('panel').offsetWidth >= innerWidth * 0.5) $('panel-details').open = false;
  search.blur();
}

/* ── Toast ── */
let toastTimer = 0;
export function toast(msg, ms = 5000) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  if (ms) toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}

/* ── Clip controls ── */
function syncClipUI() {
  $('clip-on').checked = clip.on;
  $('clip-scope').value = clip.scope;
  $('clip-pos').value = Math.round(clip.pos * 1000);
  $('clip-flip').setAttribute('aria-pressed', clip.flip);
  $('clip-flip').classList.toggle('on', clip.flip);
  for (const b of document.querySelectorAll('[data-axis]')) {
    const active = clip.on && b.dataset.axis === clip.axis;
    b.setAttribute('aria-pressed', active);
    b.classList.toggle('on', active);
  }
}

// Called after a model is set: rebuild what depends on which structures are present.
export function onModel() {
  $('model-name').textContent = model.name;
  const atlas=model.name==='Z-Anatomy';
  $('btn-rig').disabled = atlas;
  $('study').hidden=!atlas;
  $('origin').hidden=!atlas;
  $('sex').parentElement.hidden=atlas||!meshes.some(m=>m.userData.sex==='F');
  $('parts').innerHTML = Object.values(DATA).filter(d=>presentIdSet().has(d.id)).sort((a,b)=>a.name.localeCompare(b.name)).map(d=>`<option value="${esc(d.name)}">${esc(d.latin||'')}</option>`).join('');
  syncCounts();
  syncLayerUI();
  syncButtons();
  $('featured').innerHTML = FEATURED.filter(id => presentIdSet().has(id)).map(chipFor).join('');
  buildTree();
}

export function initUI({ loadFile, loadRig }) {
  hooks.select = sel => (sel ? openDrawer(sel) : closeDrawer());
  hooks.layers = syncLayerUI;
  hooks.buttons = syncButtons;
  hooks.clip = syncClipUI;
  hooks.sex = () => { syncCounts(); syncButtons(); buildTree(); syncLayerUI(); };
  hooks.hover = m => {
    canvas.style.cursor = m ? 'pointer' : '';
    tip.hidden = !m;
    if (m) tip.textContent = labelOf(selectionOf(m)) + (m.userData.source==='schematic'?' · schematic':'');
  };
  drawer.setAttribute('inert', '');
  buildLayerUI();
  initStudy();
  $('camera-tools').addEventListener('click',e=>{
    const key=e.target.dataset.look;
    if(key==='reset'){ select(null); resetCamera(); }
    else if(key)view(key);
  });
  $('search-form').addEventListener('submit', e => { e.preventDefault(); runSearch(); });
  $('search').addEventListener('input', e => {
    e.target.setCustomValidity('');
    const v = e.target.value.trim().toLowerCase();
    if ((!e.inputType || e.inputType === 'insertReplacementText') && Object.values(DATA).some(d => presentIdSet().has(d.id) && d.name.toLowerCase() === v)) runSearch(); // datalist pick only; typing uses Enter
  });
  for (const id of ['featured', 'd-body', 'd-path', 'tree']) $(id).addEventListener('click', onGo);
  $('btn-reset').addEventListener('click', resetCamera);
  $('btn-isolate').addEventListener('click', toggleIsolate);
  $('d-isolate').addEventListener('click', toggleIsolate);
  $('d-hide').addEventListener('click', hideSelected);
  $('btn-unhide').addEventListener('click', unhideAll);
  $('d-focus').addEventListener('click', () => state.sel && focusOn(state.sel));
  $('d-close').addEventListener('click', () => select(null));
  $('views').addEventListener('click', e => { const v = e.target.closest('[data-view]')?.dataset.view; if (v) view(v); });
  $('sex').addEventListener('click', e => { const s = e.target.closest('[data-sex]')?.dataset.sex; if (s) setSex(s); });
  if (innerWidth && innerWidth < 768) $('panel-details').open = false;

  $('clip-on').addEventListener('change', e => { clip.on = e.target.checked; updateClip(clip.on); });
  $('clip-scope').addEventListener('change', e => { clip.scope = e.target.value; updateClip(clip.on); });
  $('clip-axis').addEventListener('click', e => {
    const a = e.target.closest('[data-axis]')?.dataset.axis;
    if (a) { Object.assign(clip, { axis: a, on: true }); updateClip(true); }
  });
  $('clip-pos').addEventListener('input', e => { Object.assign(clip, { pos: e.target.value / 1000, on: true }); updateClip(); });
  $('clip-flip').addEventListener('click', () => { Object.assign(clip, { flip: !clip.flip, on: true }); updateClip(true); });

  $('model-file').addEventListener('change', e => { if (e.target.files[0]) loadFile(e.target.files[0]); e.target.value = ''; });
  $('btn-rig').addEventListener('click', loadRig);
  addEventListener('dragover', e => { if (Array.from(e.dataTransfer.types).includes('Files')) { e.preventDefault(); $('drop').hidden = false; } });
  addEventListener('dragleave', e => { if (!e.relatedTarget) $('drop').hidden = true; });
  addEventListener('drop', e => { e.preventDefault(); $('drop').hidden = true; if (e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]); });

  // pointer: a click is a primary press released within 6 px by the same pointer; a second finger cancels it
  let downAt = null;
  const setNdc = e => pointer.ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  canvas.addEventListener('pointermove', e => {
    setNdc(e);
    pointer.dirty = pointer.in = true;
    tip.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 14}px)`;
  });
  canvas.addEventListener('pointerdown', e => { downAt = e.isPrimary && e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null; });
  canvas.addEventListener('pointerup', e => {
    const d = downAt;
    downAt = null;
    if (!d || e.pointerId !== d.id || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return;
    setNdc(e);
    const m = pick();
    select(m && (e.altKey ? null : m)); // plain click selects the structure
  });
  canvas.addEventListener('pointercancel', () => { downAt = null; });
  canvas.addEventListener('pointerleave', () => { pointer.in = pointer.dirty = false; setHover(null); });
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.matches?.('input[type=search], input[type=text], textarea, select')) { if (e.key === 'Escape') e.target.blur(); return; }
    const k = e.key.toLowerCase();
    if (k === 'escape') select(null);
    else if (k === 'r') resetCamera();
    else if (k === 'f' && state.sel) focusOn(state.sel);
    else if (k === 'i') toggleIsolate();
    else if (k === 'h') hideSelected();
    else if (k === 'u') unhideAll();
    else if (LAYERS[k]) { LAYERS[k].on = !LAYERS[k].on; syncLayerUI(); refresh(); dropHiddenSelection(); }
  });
}
export { PICK_MIN };
