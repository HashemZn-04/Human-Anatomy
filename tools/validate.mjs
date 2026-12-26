// Validate anatomy data files.  node validate.mjs [--links] [data/file.json ...]
// No file args = all files. --links also checks parent/related ids across ALL files.
import { readFileSync, readdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateBrain } from './validate-brain.mjs';

const ROOT = fileURLToPath(new URL('../data/', import.meta.url));
const args = process.argv.slice(2), links = args.includes('--links');
const files = args.filter(a => !a.startsWith('--')).map(f => basename(f));
const all = readdirSync(ROOT).filter(f => f.endsWith('.json') && f !== 'brain-research.json');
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
  const inherits = !!d.parent;
  if (!(inherits && d.activation === undefined) && !strArr(d.activation)) E(f, id, 'activation must be a non-empty string array (may be omitted only when the entry has a parent)');
  if (!(inherits && d.pathology === undefined)) for (const k of ['injuries', 'warningSigns', 'prevention']) if (!strArr(d.pathology?.[k])) E(f, id, `pathology.${k} must be a non-empty string array (pathology may be omitted only when the entry has a parent)`);
  if (d.related !== undefined && !Array.isArray(d.related)) E(f, id, 'related must be an array');
  const arrays = ['training', 'maintenance', 'resolution', 'redFlags', 'references'];
  if (d.summary !== undefined && (typeof d.summary !== 'string' || !d.summary.trim())) E(f, id, 'invalid summary');
  for (const k of arrays) if (d[k] !== undefined && !strArr(d[k])) E(f, id, 'invalid '+k);
  const extra = Object.keys(d).filter(k => !['id', 'name', 'latin', 'layer', 'system', 'region', 'parent', 'sided', 'sex', 'depth', 'aliases', 'facts', 'function', 'activation', 'pathology', 'related', 'summary', ...arrays].includes(k));
  if (extra.length) E(f, id, `unknown keys: ${extra.join(', ')}`);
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
