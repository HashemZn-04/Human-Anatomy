// Validate anatomy data files.  node validate.mjs [--links] [data/file.json ...]
// No file args = all files. --links also checks parent/related ids across ALL files.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateBrain } from './validate-brain.mjs';
import { packViews, views } from './pack-views.mjs';
import { decodeLayer } from '../js/atlas-format.js';
import { gunzipSync } from 'node:zlib';

const ROOT = fileURLToPath(new URL('../data/', import.meta.url));
const args = process.argv.slice(2), links = args.includes('--links');
const files = args.filter(a => !a.startsWith('--')).map(f => basename(f));
const all = readdirSync(ROOT).filter(f => f.endsWith('.json') && !['brain-research.json','views.json','routes.json'].includes(f));
const LAYER = f => f === 'skin.json' ? 1 : f.startsWith('muscles') ? 2 : f.startsWith('organs') ? 3 : f.startsWith('vessels') ? 4 : f.startsWith('nervous') ? 5 : 6;
const errs = [], warn = [], byId = new Map();
const E = (f, id, m) => errs.push(`${f} ${id ?? ''}: ${m}`);
const strArr = a => Array.isArray(a) && a.every(s => typeof s === 'string' && s.trim());

for (const f of all) {
  let list;
  try { list = JSON.parse(readFileSync(join(ROOT, f), 'utf8')); } catch (e) { E(f, null, `JSON parse error: ${e.message}`); continue; }
  if (!Array.isArray(list)) { E(f, null, 'top level must be an array'); continue; }
  for (const d of list) {
    if (byId.has(d.id)) E(f, d.id, `duplicate id (also in ${byId.get(d.id).f})`);
    byId.set(d.id, { f, d });
  }
}
const catalog = JSON.parse(readFileSync(new URL('../models/catalog.json',import.meta.url)));
for(const d of catalog){
  if(byId.has(d.id))E('catalog',d.id,'duplicate id');
  byId.set(d.id,{f:d.part+'.json',d,catalog:true});
}
if (args.includes('--ids')) { // print every id: file, id, name (for choosing related/parent ids)
  for (const [id, { f, d }] of byId) console.log(`${f.replace('.json', '')}\t${id}\t${d.name}`);
  process.exit(0);
}
const children = new Map();
for (const { d } of byId.values()) if (d.parent) (children.get(d.parent) ?? children.set(d.parent, []).get(d.parent)).push(d.id);

const guidance = name => JSON.parse(readFileSync(join(ROOT,'guidance',name+'.json'),'utf8'));
const sources = guidance('references'), profiles = guidance('profiles'), additions = guidance('catalog'), anatomy = guidance('anatomy');
const arrays = ['training', 'maintenance', 'resolution', 'redFlags', 'references'];
const nonempty = s => typeof s === 'string' && s.trim().length > 0;
function checkGuidance(f,id,d,required = false) {
  if ((required || d.summary !== undefined) && !nonempty(d.summary)) E(f,id,'invalid summary');
  for (const k of arrays) {
    if (d[k] === undefined && (!required || k === 'training')) continue;
    if (!strArr(d[k]) || (k !== 'training' && !d[k].length)) E(f,id,'invalid '+k);
  }
  if (links && Array.isArray(d.references)) for (const ref of d.references) {
    if (!Object.hasOwn(sources,ref)) E(f,id,'unknown reference '+ref);
  }
}
for (const [key,s] of Object.entries(sources)) {
  if (!nonempty(s.label) || !URL.canParse(s.url) || new URL(s.url).protocol !== 'https:')
    E('guidance/references.json',key,'invalid source label or URL');
}
for (const [key,p] of Object.entries(profiles)) {
  if (!nonempty(p.label)) E('guidance/profiles.json',key,'missing label');
  checkGuidance('guidance/profiles.json',key,p,true);
}
for (const [id,d] of Object.entries(additions)) {
  const file = 'guidance/catalog.json';
  if (!byId.get(id)?.catalog) E(file,id,'no matching generated catalogue entry');
  for (const key of Object.keys(d)) if (!['summary','aliases','facts',...arrays].includes(key)) E(file,id,'unknown field '+key);
  if (d.facts && !Object.values(d.facts).every(nonempty)) E(file,id,'facts must be text');
  checkGuidance(file,id,d);
}
for (const [map, known] of [['regions', key => all.includes(key+'.json')], ['records', key => byId.has(key) && !byId.get(key).catalog]])
  for (const [key, refs] of Object.entries(anatomy[map])) {
    if (links && !known(key)) E('guidance/anatomy.json',key,'unknown entry in '+map);
    if (!strArr(refs) || !refs.length) E('guidance/anatomy.json',key,'invalid source list');
    else for (const ref of refs) if (!Object.hasOwn(sources,ref)) E('guidance/anatomy.json',key,'unknown reference '+ref);
  }
// Ready-made views: real structures, a source, plain wording, and never an unsigned review.
const helpLevels = ['emergency','urgent','routine'], claims = /\b(triage|assess(ment)?|differential|diagnos\w*|protocols?|treats?|fix(es)?|clinically (proven|reviewed)|validated)\b/i;
for (const kind of [undefined, 'question']) {
  const names = views.filter(v => v.kind === kind).map(v => v.name);
  if (names.join() !== names.toSorted((a, b) => a.localeCompare(b, 'en')).join()) E('views.json',null,'list the views alphabetically, never by likelihood or severity');
}
if (views.some(v => v.kind !== undefined && v.kind !== 'question')) E('views.json',null,'unknown kind of view');
// The words of a step list, for the claims check.
const stepText = steps => steps.flatMap(s => [s.title, s.text, s.detail]);
const packed = new Map(packViews().map(v => [v.id, v.bytes]));
for (const v of views) {
  const bad = m => E('views.json',v.id,m);
  if (views.filter(o => o.id === v.id).length > 1 || !/^[a-z_]+$/.test(v.id)) bad('id must be unique, in lowercase snake_case');
  for (const k of ['name','plain','limits']) if (!nonempty(v[k])) bad('missing '+k);
  for (const k of ['terms','show','context','sources']) if (!strArr(v[k]) || !v[k].length) bad('invalid '+k);
  for (const id of [...v.show, ...v.context]) {
    if (!byId.has(id)) bad('unknown structure '+id);
    else if (!(additions[id]?.summary ?? byId.get(id).d.summary)) bad('no plain summary for '+id);
  }
  for (const id of [...v.angles, ...(v.steps ?? [])].flatMap(a => a.frame ?? [])) if (![...v.show, ...v.context].includes(id)) bad('an angle frames '+id+', which the view does not hold');
  for (const ref of v.sources) if (!Object.hasOwn(sources,ref)) bad('unknown reference '+ref);
  if (!['L','R','both'].includes(v.side)) bad('invalid side');
  if (!v.angles.length || v.angles.some(a => !nonempty(a.name) || a.from?.length !== 3 || !a.from.every(Number.isFinite))) bad('invalid angles');
  if (!v.redFlags.routine || Object.entries(v.redFlags).some(([k, list]) => !helpLevels.includes(k) || !strArr(list) || !list.length)) bad('invalid redFlags');
  if (v.reviewed !== null && !(nonempty(v.reviewed?.name) && nonempty(v.reviewed.credentials) && /^\d{1,2} \w+ \d{4}$/.test(v.reviewed.date))) bad('a review needs a name, credentials and a date');
  if (v.about && (!byId.has(v.about.id) || !v.about.steps.every(i => v.steps?.[i]))) bad('invalid about');
  if (v.kind === 'question') {
    // A question shows its steps and nothing else, says what is uncertain, and never offers an exercise.
    if (!(v.steps?.length >= 3 && v.steps.length <= 6) || v.steps.some(s => !nonempty(s.title) || !nonempty(s.text) || !nonempty(s.detail) || !strArr(s.ids) || !s.ids.length)) bad('invalid steps');
    else if ([...new Set(v.steps.flatMap(s => s.ids))].sort().join() !== [...v.show].sort().join()) bad('show must hold the structures of the steps');
    if (!nonempty(v.settled) || !nonempty(v.debated)) bad('say what is settled and what is debated');
    if (v.more?.split(/\s+/).length > 60 || v.limits.split(/\s+/).length > 40) bad('keep the closing paragraph under 61 words and the limits under 41');
  }
  const text = [v.name, v.plain, v.limits, v.more, v.calm, v.settled, v.debated, ...stepText(v.steps ?? []), ...Object.values(v.redFlags).flat()].join(' ');
  if (text.includes('—')) bad('no em dashes');
  if (claims.test(text)) bad('wording that makes a medical claim: '+text.match(claims)[0]);
  // The light model must match the shipped layers, include every structure and stay small.
  const file = new URL(`../models/views/${v.id}.glb.gz`, import.meta.url), bytes = packed.get(v.id);
  if (!existsSync(file) || !readFileSync(file).equals(bytes)) bad('its light model is out of date. Run node tools/pack-views.mjs');
  if (bytes.length > 1e6) bad('its light model is over 1 MB');
  const drawn = new Set(decodeLayer(gunzipSync(bytes)).map(m => m.extras.id));
  const has = id => drawn.has(id) || (children.get(id) ?? []).some(has);
  for (const id of [...v.show, ...v.context]) if (!has(id)) bad('no geometry for '+id);
}
// The words shared by every route and spinal level.
const { motor, level } = JSON.parse(readFileSync(new URL('../data/routes.json',import.meta.url)));
const routeText = [motor.plain, motor.limits, motor.settled, motor.debated, ...stepText(motor.steps), ...Object.values(motor.notes), level.plain, level.overlap, level.numbering, level.scope, ...Object.values(level.missing)];
if (!routeText.every(nonempty) || motor.steps.length !== 5) E('routes.json',null,'missing text');
if (claims.test(routeText.join(' ')) || /—|PLACEHOLDER/.test(routeText.join(' '))) E('routes.json',null,'wording that makes a medical claim, or unfinished text');
for (const id of [...motor.notOffered, ...Object.keys(motor.notes)]) if (!byId.has(id)) E('routes.json',id,'unknown muscle');
for (const ref of [...motor.sources, ...level.sources]) if (!Object.hasOwn(sources,ref)) E('routes.json',null,'unknown reference '+ref);
const purpose = readFileSync(new URL('../js/ui.js',import.meta.url),'utf8').match(/PURPOSE = '(.+)'/)[1];
for (const f of ['README.md','index.html']) if (!readFileSync(new URL('../'+f,import.meta.url),'utf8').includes(purpose)) E(f,null,'the purpose statement differs');
console.log('Ready-made views', views.length, 'largest light model', Math.round(Math.max(...[...packed.values()].map(b => b.length))/1024)+' KiB');
console.log('Body guidance', {profiles:Object.keys(profiles).length, additions:Object.keys(additions).length, sources:Object.keys(sources).length});

for (const [id, { f, d, catalog }] of byId) {
  if (files.length && !files.includes(f)) continue;
  if (!/^[a-z][a-z0-9_]*[a-z0-9]$/.test(id ?? '')) E(f, id, 'id must be lowercase snake_case');
  if (/_(l|r)$/.test(id)) E(f, id, 'id must not end in _l/_r (sides come from mesh names)');
  if(catalog){
    if(!d.name || !all.includes(f) || d.layer!==LAYER(f))E(f,id,'invalid catalogue label or layer');
    if(d.layer===2&&!children.has(id)&&![1,2,3].includes(d.depth))E(f,id,'missing atlas depth');
    if(links){
      const seen=new Set([id]);
      for(let p=d.parent;p;p=byId.get(p)?.d.parent){
        if(!byId.has(p)||seen.has(p)){E(f,id,'unknown or cyclic parent '+p);break;}
        seen.add(p);
      }
    }
    continue;
  }
  for (const k of ['name', 'latin', 'system', 'region', 'function']) if (typeof d[k] !== 'string' || !d[k].trim()) E(f, id, `${k} missing`);
  if (d.layer !== LAYER(f)) E(f, id, `layer must be ${LAYER(f)} in ${f}`);
  if (typeof d.sided !== 'boolean') E(f, id, 'sided must be true/false');
  if (d.aliases !== undefined && !Array.isArray(d.aliases)) E(f, id, 'aliases must be an array');
  if (d.facts !== undefined && (typeof d.facts !== 'object' || Array.isArray(d.facts) || !Object.values(d.facts).every(v => typeof v === 'string' && v.trim()))) E(f, id, 'facts must be {label: non-empty string}');
  if (!d.facts || !Object.keys(d.facts).length) warn.push(`${f} ${id}: no facts`);
  if (d.sex !== undefined && !['M', 'F'].includes(d.sex)) E(f, id, 'sex must be "M" or "F"');
  if (d.depth !== undefined && ![1, 2, 3].includes(d.depth)) E(f, id, 'depth must be 1, 2 or 3');
  const isGroup = children.has(id);
  if (d.layer === 2 && !isGroup && d.depth === undefined) E(f, id, 'layer-2 leaf needs depth 1|2|3');
  if (d.related !== undefined && !Array.isArray(d.related)) E(f, id, 'related must be an array');
  checkGuidance(f,id,d);
  const extra = Object.keys(d).filter(k => !['id', 'name', 'latin', 'layer', 'system', 'region', 'parent', 'sided', 'sex', 'depth', 'aliases', 'facts', 'function', 'related', 'summary', ...arrays].includes(k));
  if (extra.length) E(f, id, `unknown keys: ${extra.join(', ')}`);
  // A record may lean on its region's chapter, so a new region cannot ship without one.
  if (!anatomy.regions[f.slice(0,-5)]) E(f, id, 'no anatomy source');
  if (links) {
    if (d.parent && !byId.has(d.parent)) E(f, id, `parent "${d.parent}" does not exist`);
    if (d.parent === id) E(f, id, 'parent is itself');
    for (const r of d.related ?? []) if (!byId.has(r)) E(f, id, `related "${r}" does not exist`); else if (r === id) E(f, id, 'related contains itself');
    let p = d.parent, seen = new Set([id]);
    while (p) { if (seen.has(p)) { E(f, id, 'parent cycle'); break; } seen.add(p); p = byId.get(p)?.d.parent; }
  }
}
if (!files.length || files.includes('brain-research.json')) {
  const f = 'brain-research.json';
  try {
    const research = JSON.parse(readFileSync(join(ROOT, f), 'utf8'));
    const counts = validateBrain(research, byId, (key, message) => E(f, key, message));
    if (counts) console.log('Brain research', counts);
  } catch (error) {
    E(f, null, error.message);
  }
}
const scope = files.length ? files.join(', ') : 'all files';
console.log(`${byId.size} entries total; checked ${scope}${links ? ' (+links)' : ''}`);
if (warn.length) console.log(`${warn.length} warnings (first 10):\n  ` + warn.slice(0, 10).join('\n  '));
if (errs.length) { console.log(`${errs.length} ERRORS:\n  ` + errs.slice(0, 80).join('\n  ')); process.exit(1); }
console.log('OK');
