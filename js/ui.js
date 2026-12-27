// DOM: control panel (layers, peel, sex, browser, cross-section, views, model), inspector drawer, search, input.
import { connections, linkNote, routed, LEVELS } from './connections.js';
import { DATA, PARTS, ancestors, descendants, resolveGuidance, topics, topicSources } from './data.js';
import {
  brain, setMode, setBrainView, setNetwork, refit, refitBody, LAYERS, PICK_MIN, state, clip, meshes, model, hooks, hud, canvas, pointer, labelOf, selectionOf, meshesOf, present, presentIdSet, environments, controls,
  compareWith, pickHub, indexMeshes, refresh, select, focusOn, toggleIsolate, hideSelected, unhideAll, resetCamera, view, goTo, setSex, updateClip, dropHiddenSelection, hitAt, pivotTo, schedule, invalidate, camera, setHover,
  showTopic, showPart, frameTopic, backToView, reveal, switchSide, openView, plainId, aimClip, picture,
} from './app.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replaceAll('—', ', ').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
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
const panel = $('panel-details'), mobile = matchMedia('(max-width: 1023px)');
const sheet = matchMedia('(max-width: 1023px) and (min-height: 560px)'); // the phone layout where the rail is a half-height sheet
const search = $('search'), results = $('parts');
const compareNames = new Intl.Collator('en', { numeric: true }).compare;
const dot = n => `<i class="dot" style="background:${LAYERS[n].color}"></i>`;
const setPressed = (b, on) => b.setAttribute('aria-pressed', String(on));
// The page behind a patient link: one ready-made view and its text, without the controls.
const light = () => document.body.classList.contains('light');
const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };

// The camera, hit testing and floating tools share one unobstructed rectangle.
// Measure edge positions on layout changes, never on each animation frame.
let viewport, restorePanel = false;
function measure() {
  const w = Math.max(innerWidth, 1), h = Math.max(innerHeight, 1);
  const inspecting = !drawer.classList.contains('closed');
  const beside = panel.open && !sheet.matches ? $('panel').offsetWidth : 0;
  const left = beside < w * .7 ? beside : 0; // a rail covering a tiny screen leaves nothing to centre in
  const right = w - (!mobile.matches && inspecting ? drawer.offsetWidth : 0);
  const top = mobile.matches ? $('mobile-bar').offsetHeight : 0;
  const bottom = mobile.matches && inspecting ? drawer.offsetTop :
    sheet.matches && panel.open ? Math.max($('panel').offsetTop, h * .4) : h - (!mobile.matches ? 70 : $('mobile-questions').offsetHeight ? 114 : 72);
  viewport = { left, right, top, bottom, w, h };
  if (brain || mobile.matches) refit();
  if (mobile.matches) refitBody();
  const rail = document.querySelector('.rail-scroll');
  document.body.style.setProperty('--gutter', rail.offsetWidth - rail.clientWidth + 'px');
  document.body.style.setProperty('--center', (left + right) / 2 + 'px');
  document.body.style.setProperty('--right', w - right + 'px');
  invalidate();
}
hud.rect = () => {
  if (!viewport || viewport.w !== innerWidth || viewport.h !== innerHeight) measure();
  return viewport;
};
function arrange(left, right) {
  panel.open = left;
  $('panel').inert = !left;
  drawer.classList.toggle('closed', !right);
  drawer.inert = !right;
  $('mobile-layers').setAttribute('aria-expanded', left);
  $('mobile-inspect').setAttribute('aria-expanded', right);
  if (!left) closeSearch();
  closeTools();
  syncSolo();
  measure();
}
function showControls() {
  restorePanel = false;
  arrange(true, !drawer.inert && (brain ? !mobile.matches : innerWidth >= 1360));
}
function showInspector() {
  const keepLeft = panel.open && ((brain && !mobile.matches) || innerWidth >= 2600 || (!drawer.inert && innerWidth >= 1360));
  if (panel.open && !mobile.matches && !keepLeft) restorePanel = true;
  arrange(keepLeft, true);
}
function collapseInspector() {
  arrange(panel.open || (restorePanel && !mobile.matches), false);
  restorePanel = false;
}
function initRails() {
  arrange(!mobile.matches, false);
  panel.addEventListener('toggle', () => {
    if (panel.open === $('panel').inert) arrange(panel.open, !mobile.matches && !drawer.inert);
  });
  $('open-panel').onclick = showControls;
  $('open-drawer').onclick = showInspector;
  $('collapse-drawer').onclick = collapseInspector;
  $('mobile-layers').onclick = () => panel.open ? arrange(false, false) : showControls();
  $('mobile-inspect').onclick = () => drawer.inert ? showInspector() : collapseInspector();
  $('mobile-search').onclick = openSearch;
  $('mobile-questions').onclick = () => { showInspector(); $('everyday').previousElementSibling.scrollIntoView(); };
  mobile.addEventListener('change', () => {
    restorePanel = false;
    arrange(!mobile.matches && drawer.inert, !drawer.inert);
  });
  addEventListener('resize', measure);
}

/* ── Layers ── */
// Presets choose a starting dissection. Layer and tissue controls remain independent.
const filters = {
  2:{muscle:'Muscle',tendon:'Tendons',aponeurosis:'Aponeuroses',abdominalSheet:'Abdominal sheets',ligament:'Ligaments & joints',fascia:'Fascia',sheath:'Bursae & sheaths'},
  4:{artery:'Arteries',vein:'Veins',lymph:'Lymphatic'},
  5:{brain:'Brain',cord:'Spinal cord',root:'Roots & ganglia',nerve:'Cranial & peripheral nerves',autonomic:'Autonomic'}
};
const hiddenByDefault=['fascia','sheath','abdominalSheet'];
const presets={
  combined:{layers:{2:1,3:1,4:1,5:1,6:1},off:hiddenByDefault},
  skeletal:{layers:{6:1},off:[]},
  circulation:{layers:{4:1,6:.1},off:[]},
  muscles:{layers:{2:1,6:1},off:hiddenByDefault},
  nerves:{layers:{5:1,6:.08},off:[]},
  tendons:{layers:{2:1,6:.16},off:['muscle','ligament','sheath','fascia']},
  deep:{layers:{2:1,6:1},peel:1,off:hiddenByDefault},
  organs:{layers:{3:1,6:.10},off:[]},
  atlas:{layers:{1:.1,2:1,3:1,4:1,5:1,6:1},off:[]},
};
export function study(name){
  const preset=presets[name];
  if(!Object.hasOwn(presets, name))return;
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
  if (mobile.matches && !sheet.matches) arrange(false, false);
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
      for(const m of state.revealed)if(m.userData.tissue===t)state.revealed.delete(m);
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
      if(sel?.topic)select(sel,false);
      else if(sel)select(presentIdSet().has(sel.id)?{...sel,partner:presentIdSet().has(sel.partner)?sel.partner:null}:null,false);
      onModel();
      if (clip.on) updateClip();
    }
    refresh();
    dropHiddenSelection();
    syncLayerUI();
  });
}
function syncStudy(){
  for(const b of document.querySelectorAll('[data-tissue]'))b.checked=!state.excluded.has(b.dataset.tissue);
  $('schematics').checked=state.schematics;
  setText($('filter-status'),[state.excluded.size&&state.excluded.size+' off',!state.schematics&&'Schematics off'].filter(Boolean).join(' · '));
  for(const b of document.querySelectorAll('[data-study]')){
    const {layers,peel=0,off}=presets[b.dataset.study];
    const active=!state.solo&&!state.isolated&&LAYERS[2].peel===peel&&
      Object.entries(LAYERS).every(([k,v])=>v.on===(k in layers)&&(!v.on||v.opacity===layers[k]))&&
      off.length===state.excluded.size&&off.every(t=>state.excluded.has(t));
    setPressed(b,active);
  }
}


function syncRange(input, value) {
  input.value = value;
  input.style.setProperty('--fill', (input.value / input.max) * 100 + '%');
}
function buildLayerUI() {
  $('layers').innerHTML = Object.entries(LAYERS).map(([n, L]) => `
    <div class="layer" data-layer="${n}" style="--c:${L.color}">
      <div class="layer-head">
        <label title="${L.detail}">
          <span class="visibility">
            <input type="checkbox" data-k="on" aria-label="Show ${L.name}" aria-keyshortcuts="${n}">
            <svg><use href="#eye"/></svg><svg><use href="#eye-off"/></svg>
          </span>
          <span class="name">${esc(L.name)}</span>
        </label>
        <button type="button" data-k="solo" title="Show only ${L.name}" aria-pressed="false">Solo</button>
        <span class="peeled" hidden>Peeled</span><output></output>
      </div>
      <div class="slider">
        <span class="threshold" title="Clicks pass through below ${100 * PICK_MIN}% opacity">
          <input type="range" min="0" max="100" data-k="opacity" aria-label="${L.name} opacity">
        </span>
        <span class="pass" hidden>Clicks pass through</span>
      </div>
      <div data-peel hidden>
        <div class="row">Peel away <output></output></div>
        <input type="range" min="0" max="2" step="1" data-k="peel" aria-label="${L.name} peel depth">
      </div>
    </div>`).join('');
  $('layers').style.setProperty('--threshold', PICK_MIN * 100 + '%');
  $('layers').addEventListener('input', e => {
    const n = +e.target.closest('[data-layer]').dataset.layer, k = e.target.dataset.k, L = LAYERS[n];
    if (k === 'on') L.on = e.target.checked;
    if (k === 'opacity') {
      L.opacity = e.target.value / 100;
      for (const m of state.ghosts) if (m.userData.layer === n) state.ghosts.delete(m); // the slider has the last word
    }
    if (k === 'peel') L.peel = +e.target.value;
    syncLayerUI();
    refresh();
    dropHiddenSelection();
  });
  // One switch opens the full mixer for every layer, and stays as the user left it.
  const adjust = on => {
    $('layers').classList.toggle('adjust', on);
    $('layers-adjust').setAttribute('aria-expanded', on);
  };
  let saved = false;
  try { saved = localStorage.getItem('anatomy.adjust') === '1'; } catch { /* Storage can be blocked. */ }
  adjust(saved);
  $('layers-adjust').onclick = () => {
    const on = !$('layers').classList.contains('adjust');
    adjust(on);
    try { localStorage.setItem('anatomy.adjust', on ? '1' : '0'); } catch { /* Session only. */ }
  };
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
// Solo empties most of the body, so say so whenever the layer list is out of sight.
function syncSolo() {
  $('solo-indicator').hidden = !state.solo || !!brain || panel.open;
  if (state.solo) setText($('solo-indicator').querySelector('span'), ': ' + LAYERS[state.solo].name);
}
export function syncLayerUI() {
  syncStudy();
  const visible = Object.values(LAYERS).filter(l => l.on && l.opacity > 0).length;
  setText($('layer-status'), state.solo ? 'Solo: ' + LAYERS[state.solo].name : visible + ' of 6');
  syncSolo();
  for (const row of $('layers').children) {
    const n = +row.dataset.layer, L = LAYERS[n], solo = state.solo === n, pct = Math.round(L.opacity * 100);
    row.querySelector('[data-k=on]').checked = L.on;
    const opacity = row.querySelector('[data-k=opacity]');
    syncRange(opacity, pct);
    opacity.setAttribute('aria-valuetext', pct + '%' + (L.opacity < PICK_MIN ? ', clicks pass through' : ''));
    row.querySelector('.pass').hidden = L.opacity >= PICK_MIN;
    setText(row.querySelector('output'), pct + '%');
    row.classList.toggle('faded', (state.solo ? solo : L.on) && pct < 100);
    row.querySelector('.peeled').hidden = !L.peel;
    const peel = row.querySelector('[data-peel]');
    peel.hidden = (L.maxDepth ?? 1) < 2;
    if (!peel.hidden) {
      const input = peel.querySelector('input');
      input.max = L.maxDepth - 1;
      syncRange(input, L.peel);
      const value = ['None', 'Superficial', 'Superficial and intermediate'][L.peel] ?? String(L.peel);
      setText(peel.querySelector('output'), value);
      input.setAttribute('aria-valuetext', value);
    }
    setPressed(row.querySelector('[data-k=solo]'), solo);
    row.classList.toggle('dim', state.solo ? !solo : !L.on);
  }
}
function syncCounts() {
  const ids = new Set(), estimates = new Set(), per = {};
  for (const m of meshes) {
    const { id, label, source, layer } = m.userData;
    if (source === 'schematic') estimates.add(id);
    if (!present(m)) continue;
    ids.add(id ?? label);
    (per[layer] ??= new Set()).add(id ?? label);
  }
  for (const row of $('layers').children) {
    const L = LAYERS[row.dataset.layer];
    row.querySelector('label').title = L.detail + ' · ' + (per[row.dataset.layer]?.size ?? 0) + ' structures · Press ' + row.dataset.layer;
  }
  $('count').textContent = ids.size.toLocaleString('en-GB');
  $('estimate').textContent = estimates.size + ' estimated reconstructions';
}
export function syncButtons() {
  if (visited[here()]?.sel === state.sel) visited[here()].isolated = state.isolated;
  $('btn-focus').disabled = $('btn-isolate').disabled = $('d-isolate').disabled = !state.sel;
  const label = state.isolated ? 'Show all' : 'Isolate';
  setText($('btn-isolate'), label);
  setText($('d-isolate').querySelector('span'), label);
  for (const b of [$('btn-isolate'), $('d-isolate')]) setPressed(b, state.isolated);
  $('d-hide').disabled = !state.sel || !!state.sel.partner || !!state.sel.topic;
  $('btn-unhide').disabled = !state.hidden.size;
  const badge = $('btn-unhide').querySelector('b');
  badge.hidden = !state.hidden.size;
  if (state.hidden.size) badge.textContent = new Set([...state.hidden].map(m => m.userData.id ? m.userData.id + '|' + m.userData.side : m.uuid)).size;
  for (const b of $('sex').children) setPressed(b, b.dataset.sex === state.sex);
  if (!brain) syncStudy();
}

/* Inspector */
const chipFor = id => `<button type="button" class="chip" data-go="${id}"${presentIdSet().has(id) ? '' : ' disabled title="Not in the loaded model"'}>${esc(DATA[id].name)}</button>`;
const list = items => `<ul>${items.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
const section = (title, body) => `<section><h3>${title}</h3>${body}</section>`;
const factsTable = facts => '<dl class="facts">' + Object.entries(facts).map(([k, v]) =>
  `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('') + '</dl>';
const tissues = { ...filters[2], ...filters[4], ...filters[5], sense:'Special senses', larynx:'Larynx',
  organ:'Organ', tooth:'Tooth', bone:'Bone', cartilage:'Cartilage', skin:'Skin', nerve:'Nerve', tendon:'Tendon' };
const referencedBy = new Map();
const sideNames = { L: 'Left', R: 'Right', both: 'Both' };
const hasBoth = parts => ['L','R'].every(side => parts.some(m => m.userData.side === side));

function motorSupply(d, sel, types) {
  if (!types.some(t => t === 'nerve' || t === 'muscle')) return '';
  const title = d.layer === 2 ? 'Motor supply <small>the nerves that drive it</small>' : 'Innervated muscles <small>the muscles it drives</small>', up = [d.id, ...ancestors(d.id)];
  const linked = id => (connections.get(id) || []).filter(k => presentIdSet().has(k));
  // A part of a muscle uses its muscle's nerves. A group, muscle or nerve, collects its members' links.
  const within = id => [...new Set([id, ...descendants(id)].flatMap(linked))];
  let links = linked(d.layer === 2 ? up.find(k => connections.has(k)) : d.id), from = '';
  if (!links.length) links = within(d.id);
  // Only a branch that carries motor fibres may borrow its parent's muscles.
  if (!links.length && /muscular_branch|branch_of_(obturator|recurrent)|motor_root/.test(d.id)) {
    const parent = up.slice(1).find(k => within(k).length);
    if (parent) {
      links = within(parent);
      from = 'These are the links of ' + DATA[parent].name + '. This branch supplies only some of them. ';
    }
  }
  if (!links.length) {
    const fact = d.layer === 2 && up.map(k => DATA[k].facts?.Innervation).find(Boolean);
    return fact ? section(title, `<p>${esc(fact)}</p><p class="note">The atlas has no separate mesh for this nerve supply.</p>`) : '';
  }
  if (links.length > 14) return section(title, `<p>${links.length} ${d.layer === 2 ? 'nerves' : 'muscles'} are linked to this group. Choose a member to see its own.</p>` + routeLink(d.id, sel));
  const buttons = links.map(k => {
    const active = sel.partner === k, note = active ? 'Active pair (click to exit)' : linkNote(d.id, k);
    return `<button data-pair="${k}" aria-pressed="${active}"><span>${esc(DATA[k].name)}
      ${note ? `<small>${note}</small>` : ''}</span></button>`;
  }).join('');
  return section(title,
    `<div class="pair-list">${buttons}</div><p class="note">${from}${sel.partner
      ? 'The nerve is yellow. The muscle is translucent.'
      : 'Select a link to isolate the pair. Only selected motor links are shown.'}</p>${routeLink(d.id, sel)}`);
}
const routeLink = (id, sel) => {
  const muscle = routed(id);
  if (muscle) return `<button class="chip" data-problem="route:${muscle}" data-side="${sel.side || ''}">Route from the brain</button>`;
  if (DATA[id].layer !== 2) return '';
  return [...descendants(id)].some(routed) ? '<p class="note">To see the route from the brain, choose a single muscle under Includes.</p>' :
    connections.get(id)?.includes('accessory_nerve') ? '<p class="note">The route from the brain is drawn only for muscles with a limb nerve.</p>' : '';
};
const sourceLinks = sources => sources.map(({label, title, url}) =>
  /^https:\/\//i.test(url) ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label || title)}</a>` : esc(label || title));
function references(sources) {
  return sources?.length ? disclosure('References', sourceLinks(sources).join(''), 'references') : '';
}
// Sections stay as the reader left them from one structure to the next. Warning signs always start open.
const sections = new Map();
function disclosure(title, body, key, open = false) {
  if (key !== 'redFlags') open = sections.get(key) ?? open;
  return body ? `<details class="reading" data-topic="${key}"${open ? ' open' : ''}>
    <summary>${title}</summary><div>${body}</div></details>` : '';
}
// One purpose statement, word for word the same here and in the README.
const PURPOSE = 'Human Anatomy Explorer is an educational anatomy atlas. It shows where structures are and how they relate. It does not assess symptoms or recommend treatment.';
const CREDIT = 'Model: Z-Anatomy, BodyParts3D and contributors, adapted. CC BY-SA 4.0.';
const disclaimer = '<p class="disclaimer">Not yet reviewed by a clinician. For learning only. Training and recovery guidance is general. A clinician can assess your symptoms and advise on safe activity.</p>';
const LEARNING = 'strength_first'; // the question that explains what training changes in the nervous system
// An organ page borrows the lines about its nerves from the question about it, and leads there.
const nerveNotes = id => listed('question').filter(t => t.about?.id === id).map(t => section('Nerves', t.about.steps.map(i => `<p>${esc(t.steps[i].text)}</p>`).join('') +
  `<button class="chip" data-problem="${t.id}">${esc(t.name)}</button>`)).join('');
function anatomyNotes(d, sel, types, metadata) {
  if (!d) return '<p>This mesh has no matching atlas entry. Its layer is estimated from its name.</p>';
  const guide = resolveGuidance(d.id, types);
  const bullets = key => guide[key]?.length ? list(guide[key]) : '';
  const inherited = guide.inheritedFrom && DATA[guide.inheritedFrom];
  const context = guide.context || (inherited ? 'Based on ' + inherited.name + '.' : '');
  const related = (d.related || []).filter(id => DATA[id] && id !== d.id);
  const reverse = (referencedBy.get(d.id) ?? []).filter(id => presentIdSet().has(id) && !related.includes(id));
  const kids = d.children.filter(id => presentIdSet().has(id)).sort((a, b) => compareNames(DATA[a].name, DATA[b].name));
  const links = (label, ids) => ids.length ? section(label, ids.map(chipFor).join('')) : '';
  const shown = guide.anatomySources?.length ? `<p class="note sources">Sources shown: ${sourceLinks(guide.anatomySources).join(', ')}.${
    guide.regional ? ' They cover this body region, not this structure on its own.' : ''}</p>` : '';
  return [
    d.inferredLevel ? '<p class="note">Level inferred from the order of the roots and their exits alongside the vertebrae. The source groups several levels together.</p>' : '',
    d.id.endsWith('_tendon_surface') ? '<p class="note">This selection follows the attachment markings on the muscle surface. It may include more than one attachment.</p>' : '',
    section('Explanation', `<p data-tier="${guide.tier}">${esc(guide.summary)}</p>` +
      (context ? `<p class="note">${esc(context)}</p>` : '')),
    motorSupply(d, sel, types),
    sel.within ? '' : nerveNotes(d.id),
    // A common problem never leads on to exercises or self-care.
    sel.within ? '' : disclosure('How to train', bullets('training') + (guide.training?.length && types.includes('muscle') && topics.has(LEARNING)
      ? `<button class="chip" data-problem="${LEARNING}"><span>${esc(topics.get(LEARNING).name)}</span></button>` : ''), 'training', true),
    disclosure('When to seek help', bullets('redFlags'), 'redFlags', true),
    sel.within ? '' : disclosure('Maintenance', bullets('maintenance'), 'maintenance') +
      disclosure('General self-care information', bullets('resolution'), 'resolution'),
    disclaimer,
    d.function && guide.summary !== d.function ? disclosure('Anatomy in detail', '<p>' + esc(d.function) + '</p>' + shown, 'anatomy') : '',
    d.facts && Object.keys(d.facts).length ? disclosure('Key facts', factsTable(d.facts) + shown, 'facts') : '',
    d.catalog && !d.function ? disclosure('Structure details', factsTable(metadata), 'metadata') : '',
    references(guide.sources),
    links('Includes (' + kids.length + ')', kids),
    links('Related structures', related),
    links('Referenced by', reverse),
  ].join('');
}
/* Ready-made views of common problems */
const helpLevels = { emergency:'Call 999 or go to A&E if', urgent:'Contact NHS 111 if', routine:'See a GP if' };
const helpText = ({ calm, redFlags:flags }) => (calm ? `<p>${esc(calm)}</p>` : '') + Object.entries(helpLevels).filter(([k]) => flags[k]).map(([k, title]) =>
  `<h4>${esc(title)}</h4>${list(flags[k])}${k === 'emergency' ? '<p class="note">Do not drive yourself to A&amp;E. Ask someone to drive you, or call 999.</p>' : ''}`).join('') + '<p class="note">Outside the UK, use your local emergency or medical service.</p>';
const reviewed = ({ reviewed:r }) => r ? `Reviewed by ${esc(r.name)}, ${esc(r.credentials)}, ${esc(r.date)}.` : 'Written from the sources listed. Not yet reviewed by a clinician.';
const topicLegend = sel => {
  const ms = meshesOf(sel), muscle = ms.some(m => m.userData.tissue === 'muscle');
  return !ms.some(m => m.userData.layer === 5) ? 'The faint parts show where you are.' :
    muscle ? 'Nerves are yellow and muscles are red. What covers a nerve is see-through.' : 'Nerves are yellow.';
};
// Where a view belongs: its trail, its badge, and the menu that lists it.
const KINDS = { problem:['Common problems', 'Ready-made view'], question:['Everyday questions', 'Explained view'], route:['Muscles and nerves', 'Route'], level:['Muscles and nerves', 'Spinal level'] };
const listed = kind => [...topics.values()].filter(t => !t.derived && (t.kind ?? 'problem') === kind);
const partChip = (ref, note) => `<button type="button" class="chip" data-part="${ref}"><span>${esc(DATA[plainId(ref)].name)}${note ? ` <small>${esc(note)}</small>` : ''}</span></button>`;
// Steps read in order. Opening one moves the camera to it.
const stepList = t => `<div class="steps">${t.steps.map((s, i) => `<details name="step" data-step="${i}"><summary><b>${i + 1}</b><span><strong>${esc(s.title)}</strong>${esc(s.text)}</span></summary>
  <div><h4>In anatomical terms</h4><p>${esc(s.detail)}</p>${light() ? '' : s.ids.map(ref => partChip(ref)).join('')}</div></details>`).join('')}</div>`;
const certainty = (p, open) => p.settled ? disclosure('How sure is this?', `<h4>Well supported</h4><p>${esc(p.settled)}</p><h4>Still debated</h4><p>${esc(p.debated)}</p>`, open ? 'networkCertainty' : 'certainty', open) : ''; // open from the start on a network, so its choice is kept apart
// The open step and the chosen angle, wherever the view is drawn again.
function markFrame({ angle = 0, step = null }) {
  for (const b of document.querySelectorAll('[data-angle]')) setPressed(b, +b.dataset.angle === angle);
  for (const d of document.querySelectorAll('[data-step]')) d.open = +d.dataset.step === step;
}
function openTopic(sel) {
  const t = topics.get(sel.topic), [trail, badge] = KINDS[t.kind ?? 'problem'], nerve = meshesOf(sel).some(m => m.userData.layer === 5);
  $('empty').hidden = true;
  $('selection').hidden = $('d-close').hidden = false;
  $('mobile-inspect').classList.add('selected');
  $('d-body').querySelector('.actions').hidden = light();
  $('d-name').textContent = t.name;
  $('d-latin').textContent = t.reviewed ? '' : 'Not yet reviewed by a clinician';
  $('d-warning').textContent = '';
  $('d-path').innerHTML = (sel.from?.id && DATA[sel.from.id] ? `<button data-go="${sel.from.id}" data-side="${sel.from.side || 'both'}">${esc(DATA[sel.from.id].name)}</button> <span>›</span> ` : '') + trail;
  const estimated = t.guide || meshesOf(sel).some(m => m.userData.source === 'schematic');
  $('d-badges').innerHTML = (t.kind === 'level' ? '' : dot(nerve ? 5 : 2) + `<span>${badge}</span>`) + (estimated ? '<span class="estimated">Includes schematic parts</span>' : '');
  $('d-side').innerHTML = t.side === 'both' ? '' : '<div class="seg laterality" role="group" aria-label="Side">' + Object.entries(sideNames).map(([k, name]) =>
    `<button data-problem="${t.id}" data-side="${k}" aria-pressed="${(sel.side || 'both') === k}">${name}</button>`).join('') + '</div>';
  if (light()) document.title = t.name + ' · Human Anatomy Explorer';
  $('notes').innerHTML = [
    light() ? `<p>Drag the picture to turn it. ${t.steps ? 'Press a step to see it in the picture. ' : ''}${topicLegend(sel)}</p>` : '',
    `<section><p>${esc(t.plain)}</p>${t.note ? `<p class="note">${esc(t.note)}</p>` : ''}</section>`,
    '<div class="seg angles" role="group" aria-label="Viewpoint">' + t.angles.map((a, i) => `<button data-angle="${i}" aria-pressed="${!i}">${esc(a.name)}</button>`).join('') + '</div>',
    t.steps ? stepList(t) : t.groups ? t.groups.map(g => section(esc(g.name), g.items.map(p => partChip(p.id, p.note)).join(''))).join('') : light() ? `<p class="note">Parts shown, by their medical names: ${esc(t.show.map(id => DATA[id].name).join(', '))}.</p>` :
      section('In this view', t.show.map(ref => partChip(ref)).join('')),
    `<p class="note">${light() ? '' : topicLegend(sel) + ' '}${esc(t.limits)}</p>`,
    t.more ? t.more.replace(/^([^.?]+\?)? ?([^]*)$/, (_, title, body) => title ? section(esc(title), `<p>${esc(body)}</p>`) : `<p>${esc(body)}</p>`) : '', certainty(t),
    t.redFlags ? disclosure('When to seek help', helpText(t), 'redFlags', true) : '',
    references(topicSources(t)),
    `<p class="disclaimer">${reviewed(t)} ${PURPOSE} A clinician can explain what applies to you.</p>`,
    light() ? `<a class="full" href="${location.pathname}?topic=${t.id}&amp;side=${sel.side || 'both'}">Open the full atlas (20 MB)</a><p class="note">${CREDIT}</p>` : '',
  ].join('');
  markFrame(sel);
  showInspector();
  $('selection').scrollTop = 0;
  markTree(null);
}

/* Share: a printed page, a picture or a link */
function printHandout() {
  const sel = state.sel, t = topics.get(sel.topic), side = sideNames[sel.side];
  const chosen = t ? [] : [sel.id, sel.partner].filter(Boolean).map(id => DATA[id]);
  const guides = chosen.map(d => resolveGuidance(d.id, [...new Set(meshesOf({ id:d.id }).map(m => m.userData.tissue))]));
  const estimated = meshesOf(sel).some(m => m.userData.source === 'schematic');
  const sources = t ? topicSources(t) : [...new Set(guides.flatMap(g => g.sources))];
  const page = $('handout');
  page.innerHTML = `<h1>${esc(t ? t.name : chosen.map(d => d.name).join(' and '))}</h1>${side ? `<p>${side} side</p>` : ''}
    <img alt="">
    ${t ? `<p>${esc(t.plain)}</p>${t.steps ? `<ol>${t.steps.map(s => `<li><b>${esc(s.title)}.</b> ${esc(s.text)}${t.kind === 'route' ? ` <small>${esc(s.detail)}</small>` : ''}</li>`).join('')}</ol>` : ''}${t.note ? `<p>${esc(t.note)}</p>` : ''}${t.groups ? `<ul>${t.groups.filter(g => g.items[0].note).map(g => `<li><b>${esc(g.name)}:</b> ${esc(g.items.map(p => `${DATA[plainId(p.id)].name} (${p.note})`).join(', '))}</li>`).join('')}</ul>` : ''}
      <p>${topicLegend(sel)} ${esc(t.limits)}</p>${t.more ? `<p>${esc(t.more)}</p>` : ''}${t.settled ? `<h2>How sure is this?</h2><p><b>Well supported:</b> ${esc(t.settled)}</p><p><b>Still debated:</b> ${esc(t.debated)}</p>` : ''}` : guides.map(g => `<p>${esc(g.summary)}</p>`).join('')}
    ${estimated ? '<p>Some parts are estimated reconstructions. Their position, thickness and course have not been clinically verified.</p>' : ''}
    ${t && !t.redFlags ? '' : '<h2>When to seek help</h2>' + (t ? helpText(t) : list([...new Set(guides.flatMap(g => g.redFlags))]))}
    <h2>Sources</h2><ul>${sources.map(s => `<li>${esc(s.label)}: ${esc(s.url)}</li>`).join('')}</ul>
    <p>${reviewed(t ?? {})} ${PURPOSE} A clinician can explain what applies to you.</p><p>${CREDIT}</p>`;
  const image = page.querySelector('img');
  image.src = picture(true).toDataURL();
  image.decode().then(() => print());
}
function savePicture() {
  const shot = picture(), out = document.createElement('canvas'), bar = Math.round(shot.width / 32) + 16, g = out.getContext('2d');
  Object.assign(out, { width:shot.width, height:shot.height + bar });
  g.drawImage(shot, 0, 0);
  Object.assign(g, { fillStyle:'#b0bac9', textBaseline:'middle', font:Math.round(bar * .36) + "px 'IBM Plex Sans', 'Segoe UI', system-ui, sans-serif" });
  g.fillText('Human Anatomy Explorer. ' + CREDIT, bar * .4, shot.height + bar / 2, shot.width - bar * .8);
  out.toBlob(blob => {
    const a = Object.assign(document.createElement('a'), { href:URL.createObjectURL(blob), download:(state.sel?.topic || state.sel?.id || 'anatomy') + '.png' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
}
async function copyLink(url) {
  if (!url) return toast('A link can only open the bundled atlas, not a model from your computer.');
  const here = /^(localhost|127\.|\[::1\])/.test(location.hostname), full = url.includes('#view=') ? '' : ' It opens the full atlas, about 20 MB.';
  try {
    await navigator.clipboard.writeText(url);
    toast('Link copied.' + full + (here ? ' It works on this computer only, until the atlas is hosted online.' : ''));
  } catch { prompt('Copy this link', url); }
}

/* Brain rail and research inspector */
const brainChip = id => {
  const p = brain.profile(id);
  return `<button class="chip" data-go="${esc(id)}">${esc(p?.name || DATA[id]?.name || id)}</button>`;
};
const abbreviated = n => /^[A-Z /]+$/.test(n.short); // SN or CEN / FPN, never a word the name already holds
const networkDot = n => `<i class="dot" style="background:${esc(n.color)}"></i>`;
function buildBrainRail() {
  const {sections,profiles,networks,overviews} = brain.data;
  // Everyday words come before the anatomical list, for a reader who knows none of its names.
  const starts = (brain.data.starts || []).map(({label,id}) => `<button data-go="${esc(id)}">${esc(label)}</button>`).join('');
  $('brain-structures').innerHTML = `<div id="brain-starts"><h2>Start with</h2>${starts}</div>` + sections.map(({name,ids},i) => {
    const rows = ids.filter(id => profiles[id] && (!profiles[id].marker || state.schematics)).map(id => {
      const p = profiles[id];
      return `<button data-profile="${esc(id)}" aria-pressed="false">${esc(p.name)}${p.marker ? '<small class="estimated">Schematic</small>' : ''}</button>`;
    });
    return `<details class="fold"${i<1 ? ' open' : ''}><summary>${esc(name)}</summary>${rows.join('')}</details>`;
  }).join('');
  $('network-list').innerHTML = Object.entries({...overviews,...networks}).map(([id,n]) =>
    `<button data-network="${esc(id)}" aria-pressed="false">${networkDot(n)}<span>${esc(n.name)}</span>${abbreviated(n) ? '<small>'+esc(n.short)+'</small>' : ''}</button>`
  ).join('') + '<p>Choose a network to trace its hubs. Curves illustrate functional associations between regions.</p>';
}
function markBrain(sel) {
  const panel = $('brain-panel');
  for (const b of panel.querySelectorAll('[data-network][aria-pressed=true],[data-profile][aria-pressed=true]')) setPressed(b,false);
  const key = brain.view === 'networks' ? 'network' : 'profile';
  const id = key === 'network' ? brain.network : sel?.id;
  if (!id) return;
  const b = panel.querySelector(`[data-${key}="${CSS.escape(id)}"]`);
  if (b) {
    setPressed(b,true);
    const fold = b.closest('details');
    if (fold) fold.open = true;
  }
}
function syncBrainView() {
  for (const b of $('brain-views').children) setPressed(b,b.dataset.brainView === brain.view);
  $('brain-structures').hidden = brain.view === 'networks';
  $('network-list').hidden = brain.view !== 'networks';
  $('btn-unhide').hidden = brain.view === 'networks';
  markBrain(state.sel);
}
function updateModeUI() {
  const active = !!brain;
  document.body.classList.toggle('brain-mode',active);
  $('brain-panel').hidden = !active;
  $('btn-unhide').hidden = false;
  for (const b of $('mode-switch').children) setPressed(b,active === (b.dataset.mode === 'brain'));
  $('panel').setAttribute('aria-label',active ? 'Brain controls' : 'Dissection controls');
  $('mobile-layers').setAttribute('aria-label',active ? 'Brain controls' : 'Layers and controls');
  $('mobile-bar').querySelector('strong').textContent = active ? 'Brain' : 'Human Anatomy Explorer';
  $('open-panel').querySelector('span').textContent = active ? 'Brain' : 'Layers';
  $('specimen').textContent = active ? 'Brain' : 'Adult male reference';
  search.placeholder = active ? 'Search regions and networks...' : 'Search muscles, nerves, tendons...';
  search.value = '';
  closeSearch();
  if (active) buildBrainRail();
  $('featured').innerHTML = active ? ['broca','amygdala','hippocampus'].map(brainChip).join('') :
    FEATURED.filter(id => presentIdSet().has(id)).map(chipFor).join('');
  indexSearch();
  restorePanel = false;
  arrange(active || !mobile.matches,false);
  $('panel').querySelector('.rail-scroll').scrollTop = 0;
}
function initBrain() {
  hooks.notice = toast;
  hooks.mode = updateModeUI;
  hooks.brainView = syncBrainView;
  $('mode-switch').onclick = e => {
    const mode = e.target.closest('button')?.dataset.mode;
    if (mode) setMode(mode);
  };
  $('brain-panel').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const {brainView,profile,network,go:start} = b.dataset;
    if (brainView) { setBrainView(brainView); if (mobile.matches) showControls(); } // the list of networks comes first
    if (profile) goTo(profile);
    if (network) setNetwork(network);
    if (start) goTo(start);
  };
  hooks.hub = hub => {
    for (const b of document.querySelectorAll('[data-hub]')) {
      const on = hub?.[1] === +b.dataset.hub;
      setPressed(b,on);
      if (on) b.scrollIntoView({ block:'nearest' });
    }
  };
}
function openBrainDrawer(sel) {
  const network = brain.view === 'networks';
  const id = network ? brain.network : sel.id;
  const p = network ? brain.system(id) : brain.profile(id);
  if (!p) {
    closeDrawer();
    toast('A research profile is unavailable for this surface.');
    return;
  }
  markBrain(sel);
  $('empty').hidden = true;
  $('selection').hidden = $('d-close').hidden = false;
  $('d-body').querySelector('.actions').hidden = network;
  $('mobile-inspect').classList.add('selected');
  $('d-name').textContent = p.name;
  $('d-latin').textContent = network ? '' : DATA[id]?.latin || '';
  $('d-path').textContent = network ? 'Brain / Networks' :
    brain.data.sections.find(s => s.ids.includes(id))?.name || 'Brain';
  const pair = !network && !p.side && hasBoth(brain.resolve(id));
  const source = p.marker ? 'Schematic' : p.approximate ? 'Approximate extent' : p.ids?.length > 1 ? 'Atlas group' : 'Atlas surface';
  $('d-badges').innerHTML = network ? networkDot(p) + '<span>' + (abbreviated(p) ? esc(p.short) : p.hubs ? 'Network' : 'Overview') + '</span><span>Functional model</span>' :
    dot(5) + '<span>' + (sel.side ? sideNames[sel.side] : pair ? 'Bilateral' : 'Anatomy') + '</span><span class="' + (p.marker ? 'estimated' : '') + '">' + source + '</span>';
  $('d-side').innerHTML = pair ? '<div class="seg laterality">' +
    Object.entries(sideNames).map(([k,name]) => `<button data-go="${esc(id)}" data-side="${k}" aria-pressed="${(sel.side || 'both') === k}">${name}</button>`).join('') + '</div>' : '';
  $('d-warning').innerHTML = p.marker ? `<p class="caution">${esc(p.approximate)}</p>` : '';
  const para = key => p[key] ? '<p>'+esc(p[key])+'</p>' : '';
  // Everyday words first, then the detail, then what the picture leaves out.
  const topics = [p.plain ? `<p class="lead">${esc(p.plain)}</p>` : ''];
  if (network) {
    if (p.members) topics.push(section('Networks', p.members.map(key => {
      const n = brain.system(key);
      return `<button class="chip" data-go="${esc(key)}"><span>${networkDot(n)}${esc(n.name)}</span></button>`;
    }).join('') + (p.links ? `<p class="note key"><i></i>${esc(p.linkNote)}</p>` : '')));
    if (p.hubs) topics.push(section('Core hubs',`<div class="hubs">${p.hubs.map((h,i) => `<button data-hub="${i}" aria-pressed="false"><span>${esc(h.name)}${h.note ? `<small>${esc(h.note)}</small>` : ''}</span></button>`).join('')}</div>`));
  }
  topics.push(section(network ? 'Primary function' : 'Function',para('function')));
  if (!network) topics.push(section('Structural anatomy',para('anatomy')));
  else topics.push(disclosure('Cross-network dynamics',para('dynamics'),'dynamics'));
  topics.push(certainty(p, network));
  const bridges = (brain.data.bridges || []).filter(b => b.from === id);
  if (bridges.length) topics.push(section('In the body',bridges.map(b => `<button class="chip" data-bridge="${esc(b.to)}">${esc(b.label)}</button>`).join('')));
  topics.push(disclosure('Research findings',para('research'),'research',!network || !p.settled),
    disclosure(network ? 'Modulation &amp; practice' : 'Learning &amp; maintenance',para('practice'),'practice'),
    references(p.refs?.map(key => brain.data.sources[key]).filter(Boolean)));
  const mapped = network ? p.hubs?.flatMap(h => h.ids) : p.ids.filter(key => key !== id);
  if (mapped?.length) topics.push(disclosure('Explore mapped structures',[...new Set(mapped)].map(brainChip).join(''),'mapped'));
  if (p.approximate && !p.marker) topics.push(`<p class="note">${esc(p.approximate)}</p>`);
  if (network && !p.links) topics.push('<p class="note">Curves show illustrative associations between regional centres. They do not measure signal flow or trace nerve fibres.</p>');
  topics.push('<p class="disclaimer">'+esc(p.help ? p.help + ' ' + brain.data.disclaimer.replace(/Most people forget.*?memory\. /, '') : brain.data.disclaimer)+'</p>');
  $('notes').innerHTML = topics.join('');
  showInspector();
  $('selection').scrollTop = 0;
}

function openDrawer(sel) {
  if (sel.topic) return openTopic(sel);
  $('d-body').querySelector('.actions').hidden = false;
  const d = DATA[sel.id], pieces = meshesOf(sel), own = sel.partner ? meshesOf({ id: sel.id, side: sel.side }) : pieces;
  const layer = d?.layer ?? sel.mesh?.userData.layer ?? 2;
  const types = [...new Set(own.map(m => m.userData.tissue).filter(Boolean))];
  const tissue = types.map(t => tissues[t] || t).join(' · ') || LAYERS[layer].name;
  const shortType = types.includes('muscle') ? 'Muscle' : types.length > 1 ? LAYERS[layer].name : tissue;
  const pair = d && d.sided !== false && hasBoth(meshesOf({ id: d.id }));
  const side = sideNames[sel.side] || (pair ? 'Both' : '');
  const estimates = pieces.filter(m => m.userData.source === 'schematic');
  const schematic = estimates.some(m => m.userData.id === sel.id || m.userData.id === sel.partner);
  const source = model.name !== 'Z-Anatomy' ? model.name : schematic ? 'Schematic' :
    estimates.length ? 'Includes schematic parts' : 'Source mesh';
  $('empty').hidden = true;
  $('selection').hidden = $('d-close').hidden = false;
  $('mobile-inspect').classList.add('selected');
  $('d-name').textContent = sel.partner ? d.name + ' + ' + DATA[sel.partner].name : d?.name ?? sel.mesh?.userData.label ?? 'Structure';
  $('d-latin').textContent = d?.latin || d?.aliases?.[0] || '';
  const path = d ? ancestors(d.id).reverse() : [];
  $('d-path').innerHTML = [
    sel.within ? `<button data-problem="${sel.within.topic}" data-side="${sel.within.side || 'both'}">${esc(topics.get(sel.within.topic).name)}</button>` : '',
    d?.region ? esc(d.region) : '',
    ...path.map(id => `<button data-go="${id}" data-side="${sel.side ?? ''}">${esc(DATA[id].name)}</button>`),
  ].filter(Boolean).join(' <span>›</span> ');
  $('d-badges').innerHTML = dot(layer) + `<span title="${esc(LAYERS[layer].name + ' · ' + tissue)}">${esc(shortType)}${side && !pair ? ' · ' + side : ''}</span>
    <span class="${estimates.length ? 'estimated' : ''}">${esc(source)}</span>`;
  $('d-side').innerHTML = pair ? '<div class="seg laterality" role="group" aria-label="Side">' +
    Object.entries(sideNames).map(([k, name]) => `<button data-turn data-side="${k}" aria-pressed="${(sel.side || 'both') === k}">${name}</button>`).join('') + '</div>' : '';
  $('d-warning').innerHTML = schematic ? `<p class="caution">Schematic reconstruction.
    Position, thickness and course are estimates and have not been clinically verified.</p>` : '';
  $('notes').innerHTML = anatomyNotes(d, sel, types, {
    ID: sel.id, Layer: LAYERS[layer].name, Tissue: tissue, Side: side || 'Unpaired',
    Provenance: source, 'Mesh parts': pieces.length,
  });
  showInspector();
  $('selection').scrollTop = 0;
  if (sel.partner) $('notes').querySelector('[data-pair][aria-pressed=true]')?.scrollIntoView({ block:'nearest' });
  markTree(sel);
}
// Once the name has scrolled away, the header of the inspector carries it.
let nameSeen = true;
const showTitle = () => setText($('d-title'), nameSeen || $('selection').hidden ? 'Inspector' : topics.get(state.sel?.topic)?.short ?? $('d-name').textContent);
function closeDrawer() {
  if (brain) markBrain(null);
  $('selection').hidden = $('d-close').hidden = true;
  $('empty').hidden = false;
  $('mobile-inspect').classList.remove('selected');
  if (!drawer.inert) collapseInspector();
  markTree(null);
}
function onGo(e) {
  const side = e.target.closest('#d-side [data-side]')?.dataset.side;
  go(e);
  if (side) $('d-side').querySelector(`[data-side=${side}]`)?.focus(); // the buttons were rebuilt
}
function go(e) {
  const partner = e.target.closest('[data-pair]')?.dataset.pair;
  if (partner) { compareWith(partner); return; }
  const { problem, side:shown, part, angle, turn } = e.target.closest('[data-problem],[data-part],[data-angle],[data-turn]')?.dataset ?? {};
  if (turn != null) { switchSide(shown); return; }
  if (problem) { showTopic(problem, shown, e.currentTarget.id === 'd-body' ? state.sel : null); return; }
  if (part) { showPart(part); return; }
  if (angle) { frameTopic(state.sel, +angle); return; }
  const step = e.target.closest('[data-step] > summary')?.parentElement;
  if (step) { e.preventDefault(); state.isolated = true; syncButtons(); frameTopic(state.sel, undefined, step.open ? null : +step.dataset.step); return; }
  const { hub, bridge } = e.target.closest('[data-hub],[data-bridge]')?.dataset ?? {};
  if (hub) { pickHub(brain.network, +hub); return; }
  if (bridge) { // from a brain region to where it reaches the body, past whatever was open there before
    returning++; setMode('body'); returning--;
    showTopic(bridge);
    return;
  }
  const b = e.target.closest('[data-go]');
  if (!b) return;
  e.preventDefault();
  if (brain) { goTo(b.dataset.go,b.dataset.side); return; }
  if (!goTo(b.dataset.go, b.dataset.side)) toast((DATA[b.dataset.go]?.name ?? b.dataset.go) + ' is not in the loaded model');
}

/* ── Structure browser: layer › region file › parent/child tree ── */
function buildTree() {
  if (!$('structure-menu').open || $('tree').childElementCount) return;
  const byPart = Map.groupBy(Object.values(DATA).filter(d=>presentIdSet().has(d.id)), d => d.part);
  const node = d => {
    const kids = d.children.map(id => DATA[id]).filter(c => c.part === d.part && presentIdSet().has(c.id)).sort((a, b) => compareNames(a.name, b.name));
    const cls = presentIdSet().has(d.id) ? '' : ' absent';
    return kids.length
      ? `<details><summary><button type="button" class="go${cls}" data-go="${d.id}" data-tree="${d.id}">${esc(d.name)}</button> <span class="count">${kids.length}</span></summary>${kids.map(node).join('')}</details>`
      : `<button type="button" class="leaf${cls}" data-go="${d.id}" data-tree="${d.id}">${esc(d.name)}</button>`;
  };
  $('tree').innerHTML = Object.entries(LAYERS).map(([n, L]) => {
    const parts = PARTS.filter(p => byPart.get(p)?.[0]?.layer === +n);
    if (!parts.length) return '';
    return `<details><summary>${dot(n)} ${esc(L.name)}</summary>${parts.map(p => {
      const list = byPart.get(p), roots = list.filter(d => !d.parent || DATA[d.parent]?.part !== p).sort((a, b) => compareNames(a.name, b.name));
      return `<details><summary>${esc(PART_TITLES[p] ?? p)} <span class="count">${list.length}</span></summary>${roots.map(node).join('')}</details>`;
    }).join('')}</details>`;
  }).join('');
  markTree(state.sel);
}
function markTree(sel) {
  for (const b of document.querySelectorAll('#tree .sel')) b.classList.remove('sel');
  const b = sel?.id && document.querySelector(`#tree [data-tree="${CSS.escape(sel.id)}"]`);
  if (b) b.classList.add('sel');
}

// Normalize names once per model change. Prefer an exact anatomical name
// (including literal Left/Right) before treating a word as a side qualifier.
const normalize = s => s.trim().toLowerCase().replace(/['’]/g, '').replace(/[_\s]+/g, ' ').replace(/\b(plantar|dorsi) flex/g, '$1flex');
// "Bend the knee" and "extending my hip" ask for the movement by its name.
const MOVES = { bend:'flexion', flex:'flexion', straighten:'extension', extend:'extension', abduct:'abduction', adduct:'adduction', rotat:'rotation' };
const movement = q => q.replace(/^(bend|flex|straighten|extend|abduct|adduct|rotat)(?:ing|e)? (?:the |my |your )?(left |right )?(\w+)$/, (_, move, side = '', joint) => side + joint + ' ' + MOVES[move]);
let searchIndex = [], matches = [], active = -1;
function indexSearch() {
  if (brain) {
    const {profiles,networks,overviews} = brain.data;
    const everyday = Map.groupBy(brain.data.starts || [], s => s.id);
    searchIndex = Object.entries({...profiles,...networks,...overviews}).filter(([,p]) => !p.marker || state.schematics).map(([id,p]) => ({
      d:{id,name:p.name,layer:5}, keys:[p.name,id,p.short,DATA[id]?.latin,...(DATA[id]?.aliases || []),...(everyday.get(id) || []).flatMap(s => [s.label,...s.terms])].filter(Boolean).map(normalize),
      sides:new Set(p.side ? [p.side] : brain.resolve(id).map(m => m.userData.side)), schematic:!!p.marker,
    }));
    return;
  }
  // Lay words find a ready-made view. Structure names win for an exact match, except over a view's first word.
  const views = [...topics.values()].filter(t => !t.derived && meshesOf({ topic:t.id }).length).map(t => ({
    d:{ id:t.id, name:t.name, layer:meshesOf({ topic:t.id }).some(m => m.userData.layer === 5) ? 5 : 2 }, topic:true,
    keys:[t.name, ...t.terms].map(normalize), sides:new Set(t.side === 'both' ? [null] : ['L','R']),
  }));
  const levels = model.name === 'Z-Anatomy' ? LEVELS.map(l => ({
    d:{ id:'level:' + l.toLowerCase(), name:l + ' spinal level', layer:5 }, topic:true, keys:[l + ' spinal level', l, l + ' nerve root', l + ' muscles', l + ' myotome'].map(normalize), sides:new Set(['L','R']),
  })) : [];
  searchIndex = views.concat(levels, Object.values(DATA).filter(d => presentIdSet().has(d.id)).map(d => {
    const parts = meshesOf({ id:d.id });
    // The action comes last, so "knee extension" finds the muscles that do it.
    const keys = [d.name, d.id, d.latin, ...(d.aliases || []), d.layer === 2 && d.facts?.Action?.replace(/control of [^;]*/g, '')].filter(Boolean).map(normalize);
    const sides = new Set(parts.map(m => m.userData.side));
    return { d, keys, sides, schematic: parts.some(m => m.userData.id === d.id && m.userData.source === 'schematic') };
  // The attachment surfaces of a muscle come after the muscle itself.
  }).sort((a, b) => a.d.id.endsWith('_tendon_surface') - b.d.id.endsWith('_tendon_surface')));
}
const starts = (key, q) => { for (let i = key.indexOf(q); i >= 0; i = key.indexOf(q, i + 1)) if (!/[a-z\d]/.test(key[i - 1] ?? ' ')) return true; return false; };
function lookup(query) {
  let q = movement(normalize(query)), side;
  if (!q) return [];
  const prefix = q.match(/^(left|right|l|r|both) (.+)$/);
  const suffix = q.match(/^(.+?) (left|right|l|r|both)$/);
  if ((prefix || suffix) && !searchIndex.some(item => item.keys[0] === q)) {
    const [word, term] = prefix ? prefix.slice(1) : [suffix[2], suffix[1]];
    side = { left:'L', right:'R', l:'L', r:'R', both:'both' }[word];
    q = term;
  }
  const ranks = [[], [], [], [], []], inside = [];
  for (const item of searchIndex) {
    const { keys, sides } = item;
    if (side && side !== 'both' && !sides.has(side) && !sides.has(null) && !sides.has(undefined)) continue;
    const rank = keys[0] === q || keys[1] === q ? 0 : keys.includes(q) ? 1 :
      keys[0].startsWith(q) ? 2 : keys.some(k => k.startsWith(q)) ? 3 : keys.some(k => starts(k, q)) ? 4 : -1;
    if (rank >= 0 && ranks[rank].length < 40) ranks[rank].push({ ...item, side });
    else if (rank < 0 && keys[0].includes(q)) inside.push({ ...item, side });
  }
  // Letters inside a word of a name, as in "mastoid", count only when no word starts with them.
  return (ranks.some(r => r.length) ? ranks.flat() : inside).slice(0, 40);
}
function closeSearch() {
  results.hidden = true;
  search.setAttribute('aria-expanded', 'false');
  search.removeAttribute('aria-activedescendant');
  active = -1;
}
function openSearch() {
  showControls();
  search.focus();
  search.select();
}
function choose(index) {
  if (!matches.length) return;
  results.children[active]?.setAttribute('aria-selected','false');
  active = (index + matches.length) % matches.length;
  const option = results.children[active];
  option.setAttribute('aria-selected','true');
  search.setAttribute('aria-activedescendant', option.id);
  option.scrollIntoView({ block:'nearest' });
}
function showResults() {
  if (!search.value.trim()) return closeSearch();
  matches = lookup(search.value);
  results.innerHTML = matches.map(({d, side, sides, schematic, topic}, i) => {
    const tag = side || (sides.has('L') && sides.has('R') ? 'L/R' : sides.has('L') ? 'L' : sides.has('R') ? 'R' : '');
    return `<div role="option" id="match-${i}" data-match="${i}">
      ${dot(d.layer)}<span>${esc(d.name)}</span>${schematic ? '<small class="estimated">Schematic</small>' : topic ? '<small>View</small>' : ''}<small>${tag}</small>
    </div>`;
  }).join('') || `<div class="no-match">${brain ? 'Nothing in Brain. Switch to Full body to search the rest.' : 'No matching structures' + ($('mode-switch').hidden ? '' : '. Networks and everyday brain words are under Brain.')}</div>`;
  results.hidden = false;
  search.setAttribute('aria-expanded', 'true');
  search.removeAttribute('aria-activedescendant');
  active = -1;
  choose(0);
}
function runSearch(index) {
  const hit = index == null ? lookup(search.value)[0] : matches[index];
  if (!hit || !(hit.topic ? showTopic : goTo)(hit.d.id, hit.side)) { showResults(); return; }
  search.value = '';
  closeSearch();
  search.blur();
}
function initSearch() {
  $('search-form').onsubmit = e => { e.preventDefault(); runSearch(active >= 0 ? active : null); };
  search.oninput = search.onfocus = showResults;
  search.onblur = closeSearch;
  search.onkeydown = e => {
    if (e.key === 'Escape') { e.preventDefault(); closeSearch(); search.blur(); }
    if (!results.hidden && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      choose(active + (e.key === 'ArrowDown' ? 1 : -1));
    }
  };
  results.onmousedown = e => e.preventDefault();
  results.onclick = e => {
    const row = e.target.closest('[data-match]');
    if (row) runSearch(+row.dataset.match);
  };
}

/* ── The browser's Back button returns to what was on screen before. The address stays the same. ── */
const visited = [{}], run = performance.timeOrigin; // stops from before a reload mean nothing
const here = () => history.state?.run === run ? history.state.at : 0;
let returning = 0; // how many moves through the history are still under way
function remember(sel) {
  if (returning || light()) return;
  const at = here(), stop = { sel, brain:brain && [brain.view, brain.network], isolated:state.isolated };
  const name = s => [s.brain, s.sel?.topic ?? s.sel?.id, s.sel?.partner].join();
  // Only a press by the reader makes a new stop. What an address opens is the first one.
  if (navigator.userActivation?.isActive === false || name(visited[at]) === name(stop)) { visited[at] = stop; return; }
  visited.length = at + 1;
  visited.push(stop);
  history.pushState({ at:at + 1, run }, '');
}
async function goBack() {
  if (history.state?.at && history.state.run !== run) return history.back();
  const stop = visited[here()] ?? {}, { sel } = stop;
  returning++;
  try {
    await setMode(stop.brain ? 'brain' : 'body', ...stop.brain || []);
    if (stop.brain) { if (sel && stop.brain[0] === 'anatomy') goTo(sel.id, sel.side); }
    else if (sel && meshesOf(sel).length) { if (!sel.topic && !sel.within) reveal(meshesOf(sel)); select(sel, true, stop.isolated); }
    else { select(null); resetCamera(); }
  } finally { returning--; }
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

/* A single section plane can be switched between three axes. */
const positions = { x: .5, y: .5, z: .5 };
const planes = { x: 'Sagittal', y: 'Axial', z: 'Coronal' };
const percent = pos => Number((pos * 100).toFixed(1)) + '%';
function syncClipUI() {
  $('clip-on').checked = clip.on;
  setPressed($('clip-flip'), clip.flip);
  for (const b of document.querySelectorAll('[data-scope]')) setPressed(b, b.dataset.scope === clip.scope);
  positions[clip.axis] = clip.pos;
  setText($('cut-status'), clip.on ? planes[clip.axis] + ' ' + percent(clip.pos) : '');
  for (const id of ['clip-indicator', 'clip-edit', 'clip-flip', 'clip-reset']) $(id).hidden = !clip.on;
  setText($('clip-edit'), 'Cut: ' + planes[clip.axis]);
  for (const axis of 'xyz') {
    const on = axis === clip.axis, input = document.querySelector(`[data-pos=${axis}]`);
    document.querySelector(`[data-axis=${axis}]`).checked = clip.on && on;
    input.id = on ? 'clip-pos' : 'clip-' + axis;
    input.parentElement.hidden = !clip.on || !on;
    syncRange(input, Math.round(positions[axis] * 1000));
    setText(input.nextElementSibling, percent(positions[axis]));
  }
}
function initClip() {
  const each = render => Object.entries(planes).map(render).join('');
  $('clip-axis').innerHTML = '<div class="seg" role="group" aria-label="Section plane">' +
    each(([axis, name]) => `<label><input type="checkbox" data-axis="${axis}">${name}</label>`) + '</div>' +
    each(([axis, name]) => `<div class="row"><input type="range" data-pos="${axis}" max="1000" value="500" aria-label="${name} position"><output></output></div>`);
  $('clip-on').onchange = e => { clip.on = e.target.checked; aimClip(); updateClip(clip.on); };
  for (const b of document.querySelectorAll('[data-scope]')) b.onclick = () => {
    clip.scope = b.dataset.scope;
    updateClip(clip.on);
  };
  $('clip-axis').oninput = e => {
    const { axis, pos } = e.target.dataset;
    if (axis) { Object.assign(clip, { axis, on:e.target.checked, pos:positions[axis] }); aimClip(); }
    if (pos) Object.assign(clip, { axis:pos, on:true, pos:e.target.value / 1000 });
    updateClip(!!axis && clip.on);
  };
  // The controls that end a cut disappear with it. Leave keyboard focus somewhere useful.
  $('clip-flip').onclick = () => { Object.assign(clip, {flip:!clip.flip, on:true}); updateClip(true); };
  $('clip-reset').onclick = () => {
    Object.assign(positions, {x:.5, y:.5, z:.5});
    Object.assign(clip, {axis:'x', pos:.5, on:false, flip:false});
    updateClip();
    $('clip-on').focus();
  };
  $('clip-indicator').onclick = () => { clip.on = false; updateClip(); $('btn-reset').focus(); };
  $('clip-edit').onclick = () => {
    showControls();
    $('section-menu').open = true;
    $('clip-pos').focus();
    $('clip-pos').scrollIntoView({ block:'nearest' });
  };
  syncClipUI();
}

/* Orientation gizmo: six anatomical axes projected through the live camera rotation. */
const AXIS_VIEWS = { front:[0,0,1], back:[0,0,-1], left:[1,0,0], right:[-1,0,0], top:[0,1,0], bottom:[0,-1,0] };
function turnGizmo() {
  const m = camera.matrixWorld.elements; // Columns are the camera's right, up and backward axes.
  for (const b of $('gizmo').querySelectorAll('button')) {
    const [x,y,z] = AXIS_VIEWS[b.dataset.axisView];
    const px = 26*(x*m[0]+y*m[1]+z*m[2]), py = -26*(x*m[4]+y*m[5]+z*m[6]), depth = x*m[8]+y*m[9]+z*m[10];
    b.style.transform = `translate(${px.toFixed(2)}px,${py.toFixed(2)}px)`;
    b.style.zIndex = Math.round(depth*10) + 10;
    b.style.opacity = (.7 + .3*depth).toFixed(2);
    const line = $('gizmo').querySelector(`[data-line=${b.dataset.axisView}]`);
    line?.setAttribute('x2', px.toFixed(2));
    line?.setAttribute('y2', py.toFixed(2));
  }
}

let openTool;
function closeTools() {
  if (!openTool) return;
  $(openTool.getAttribute('aria-controls')).hidden = true;
  openTool.setAttribute('aria-expanded', false);
  openTool = null;
}
function clearSelection() {
  if (light()) return;
  if (brain?.view === 'networks') collapseInspector();
  else select(null);
}
function initTools() {
  const syncEnvironment = () => {
    const id = environments.current;
    const label = 'Scene: ' + $('environments').querySelector(`[data-env=${id}]`).textContent;
    $('env-toggle').setAttribute('aria-label', label);
    $('env-toggle').title = label;
    $('env-toggle').dataset.scene = id;
    for (const b of $('environments').querySelectorAll('[data-env]')) setPressed(b, b.dataset.env === id);
  };
  syncEnvironment();
  $('environments').onclick = e => {
    const env = e.target.closest('[data-env]')?.dataset.env;
    if (!env) return;
    environments.set(env);
    syncEnvironment();
    closeTools();
    $('env-toggle').focus();
  };
  hooks.camera = () => {
    turnGizmo();
    if (!$('views').hidden) setText($('elevation'), Math.round(90 - controls.getPolarAngle() * 180 / Math.PI) + '°');
  };
  hooks.camera();
  $('gizmo').onclick = e => {
    let b = e.target.closest('[data-axis-view]');
    if (b && e.detail) { // the touch areas overlap, so take the nearest letter, and the front one of two in line
      const away = c => { const r = c.getBoundingClientRect(); return Math.hypot(r.x + r.width/2 - e.clientX, r.y + r.height/2 - e.clientY) - c.style.zIndex / 100; };
      b = [...$('gizmo').querySelectorAll('button')].reduce((a, c) => away(c) < away(a) ? c : a);
    }
    if (b) view(b.dataset.axisView);
  };
  const syncOrbit = () => { for (const b of $('orbit-mode').children) setPressed(b, b.dataset.orbit === controls.mode); };
  controls.addEventListener('mode', syncOrbit);
  $('orbit-mode').onclick = e => controls.setMode(e.target.closest('[data-orbit]')?.dataset.orbit);
  syncOrbit();
  for (const button of [$('help-toggle'), $('view-toggle'), $('env-toggle'), $('share-toggle')]) button.onclick = () => {
    const reopen = openTool !== button;
    closeTools();
    if (reopen) {
      openTool = button;
      $('share-print').disabled = !!brain || !(state.sel?.topic || DATA[state.sel?.id]);
      $(button.getAttribute('aria-controls')).hidden = false;
      hooks.camera();
      button.setAttribute('aria-expanded', true);
    }
  };
  addEventListener('pointerdown', e => { if (!e.target.closest('.tool')) closeTools(); });
  addEventListener('focusin', e => { if (!e.target.closest('.tool')) closeTools(); });
  $('views').onclick = e => {
    const v = e.target.closest('[data-view]')?.dataset.view;
    if (v) { view(v); closeTools(); $('view-toggle').focus(); }
  };
  $('btn-reset').onclick = () => { if (brain?.view !== 'networks' && !openView()) select(null); resetCamera(); };
  $('btn-isolate').onclick = $('d-isolate').onclick = toggleIsolate;
  $('d-hide').onclick = hideSelected;
  $('btn-unhide').onclick = () => { unhideAll(); $('btn-reset').focus(); };
  $('solo-indicator').onclick = () => { state.solo = null; syncLayerUI(); refresh(); dropHiddenSelection(); $('btn-reset').focus(); };
  $('btn-focus').onclick = $('d-focus').onclick = () => state.sel && focusOn(state.sel);
  $('d-close').onclick = () => clearSelection();
}

export function onModel() {
  $('model-name').textContent = model.name;
  const atlas = model.name === 'Z-Anatomy';
  $('btn-rig').disabled = atlas;
  $('mode-switch').hidden = !atlas || !meshes.some(m => m.userData.tissue === 'brain');
  $('study').hidden = $('problem-menu').hidden = $('question-menu').hidden = $('common-problems').hidden = $('mobile-questions').hidden = $('tissue-menu').hidden = $('origin').hidden = !atlas;
  $('specimen').textContent = atlas ? 'Adult male reference' : model.name;
  syncCounts();
  syncLayerUI();
  syncButtons();
  indexSearch();
  closeSearch();
  const featured = FEATURED.filter(id => presentIdSet().has(id));
  $('featured').innerHTML = featured.map(chipFor).join('');
  $('featured').previousElementSibling.hidden = !featured.length;
  $('tree').replaceChildren();
  buildTree();
}
export function initUI({ loadFile, loadRig, link }) {
  for (const d of Object.values(DATA)) {
    for (const related of d.related ?? []) {
      if (!referencedBy.has(related)) referencedBy.set(related, []);
      referencedBy.get(related).push(d.id);
    }
  }
  hooks.select = sel => {
    const from = document.activeElement, focused = drawer.contains(from) || $('panel').contains(from);
    if (brain && (sel || brain.view === 'networks')) openBrainDrawer(sel);
    else if (sel) openDrawer(sel);
    else closeDrawer();
    showTitle();
    if (focused && !$('selection').hidden && (!from.isConnected || !from.checkVisibility() || from.closest('[inert]'))) $('d-name').focus({ preventScroll:true }); // the button that had it was rebuilt
    remember(sel);
  };
  addEventListener('popstate', goBack);
  if (!light()) history.replaceState({ at:0, run }, '');
  hooks.layers = syncLayerUI;
  hooks.buttons = syncButtons;
  hooks.clip = syncClipUI;
  hooks.sex = onModel;
  hooks.framed = (angle, step) => markFrame({ angle, step });
  hooks.hover = m => {
    canvas.style.cursor = m ? 'pointer' : '';
    tip.hidden = !m;
    if (m) setText(tip, labelOf(selectionOf(m)) + (m.userData.source === 'schematic' ? ' · schematic' : ''));
  };
  initRails();
  initBrain();
  buildLayerUI();
  initStudy();
  initSearch();
  initClip();
  initTools();
  new IntersectionObserver(seen => { nameSeen = seen.at(-1).isIntersecting; showTitle(); }, { root:$('selection') }).observe($('d-name'));
  $('structure-menu').ontoggle = buildTree;
  $('notes').addEventListener('toggle', e => sections.set(e.target.dataset.topic, e.target.open), true);
  for (const [kind, ...menus] of [['problem', 'problems', 'common'], ['question', 'questions', 'everyday']])
    for (const id of menus) $(id).innerHTML = listed(kind).map(t => `<button type="button" data-problem="${t.id}">${esc(t.name)}</button>`).join('');
  $('share').onclick = e => {
    const { id } = e.target;
    if (id === 'share') return;
    closeTools();
    $('share-toggle').focus();
    if (id === 'share-print') printHandout();
    if (id === 'share-picture') savePicture();
    if (id === 'share-link') copyLink(link());
  };
  $('question-menu').ontoggle = $('problem-menu').ontoggle = e => { if (e.target.open) setTimeout(() => e.target.scrollIntoView({ block:'start' }), 300); }; // after the phone sheet has settled
  for (const id of ['featured','problems','common','questions','everyday','d-body','d-path','tree']) $(id).addEventListener('click', onGo);
  $('sex').onclick = e => { if (e.target.dataset.sex) setSex(e.target.dataset.sex); };
  $('model-file').addEventListener('change', e => { if (e.target.files[0]) loadFile(e.target.files[0]); e.target.value = ''; });
  $('btn-rig').addEventListener('click', loadRig);
  const showDrop = e => { if (Array.from(e.dataTransfer.types).includes('Files')) { e.preventDefault(); $('drop').hidden = false; } };
  addEventListener('dragenter', showDrop);
  addEventListener('dragover', showDrop);
  addEventListener('dragleave', e => { if (!e.relatedTarget) $('drop').hidden = true; });
  addEventListener('drop', e => { e.preventDefault(); $('drop').hidden = true; if (e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]); });

  // pointer: a click is a primary press released within 6 px by the same pointer; a second finger cancels it
  // A second press on the same spot moves the orbit pivot to the first press's surface point,
  // since the first click may already have started a focus flight.
  let downAt = null, tapped = null;
  const setNdc = e => pointer.ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  canvas.addEventListener('pointermove', e => {
    if (e.buttons || e.pointerType === 'touch') return;
    setNdc(e);
    pointer.dirty = pointer.in = true;
    schedule();
    tip.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 14}px)`;
  });
  canvas.addEventListener('pointerdown', e => { downAt = e.isPrimary && e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null; });
  canvas.addEventListener('pointerup', e => {
    const d = downAt;
    downAt = null;
    if (!d || e.pointerId !== d.id || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return;
    setNdc(e);
    const last = tapped;
    tapped = null;
    if (last && e.timeStamp - last.t < 400 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 8) return pivotTo(last.point);
    const hit = hitAt(e.clientX, e.clientY);
    if (light()) { if (hit) toast(labelOf(selectionOf(hit.object)), 2500); return; }
    const faded = hit ? null : hitAt(e.clientX, e.clientY, [...state.ghosts]), open = openView();
    if (hit && !e.altKey) {
      tapped = { t: e.timeStamp, x: e.clientX, y: e.clientY, point: hit.point };
      select(hit.object);
    } else if (state.ghosts.size && Array.from({ length:8 }, (_, i) => hitAt(e.clientX + 20 * Math.cos(i * Math.PI / 4), e.clientY + 20 * Math.sin(i * Math.PI / 4)))
      .some(h => h && state.group.has(h.object))) return; // a near miss leaves a thin nerve selected
    else if (faded && !e.altKey) select(faded.object);
    else if (!state.isolated) clearSelection();
    else if (open && open !== state.sel) backToView(open); // a stray click never ends an isolation, only steps back to an open view
  });
  canvas.addEventListener('pointercancel', () => { downAt = null; });
  canvas.addEventListener('pointerleave', () => { pointer.in = pointer.dirty = false; setHover(null); });
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || light()) return;
    if (e.target.matches?.('input[type=search], input[type=text], textarea, select')) { if (e.key === 'Escape') e.target.blur(); return; }
    const k = e.key.toLowerCase();
    if (k === '/') { e.preventDefault(); openSearch(); }
    else if (k === 'escape') {
      if (openTool) { openTool.focus(); closeTools(); }
      else if (mobile.matches && panel.open) arrange(false,false);
      else clearSelection();
    }
    else if (k === 'r') resetCamera();
    else if (k === 'f' && state.sel) focusOn(state.sel);
    else if (k === 'i') toggleIsolate();
    else if (k === 'h') hideSelected();
    else if (k === 'u') unhideAll();
    else if (!brain && LAYERS[k]) { LAYERS[k].on = !LAYERS[k].on; syncLayerUI(); refresh(); dropHiddenSelection(); }
  });
}
