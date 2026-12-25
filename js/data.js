// Knowledge base: data/<part>.json files, one per body region, merged into DATA keyed by id.
// Each entry gets .part (its file) and .children (ids of entries naming it as parent).
import { PARTS } from './rig/index.js';

export const DATA = {};

export async function loadData() {
  const catalogue = fetch('models/catalog.json');
  const files = await Promise.all(PARTS.map(async part => {
    try {
      return [part, (await import(`../data/${part}.json`, { with: { type: 'json' } })).default];
    } catch (err) {
      console.error(`[anatomy] data/${part}.json failed to load:`, err);
      return [part, []];
    }
  }));
  for (const [part, list] of files) for (const d of list) {
    if (DATA[d.id]) console.warn(`[anatomy] duplicate id "${d.id}" in ${part} (also in ${DATA[d.id].part})`);
    DATA[d.id] = { ...d, part, children: [] };
  }
  const res = await catalogue;
  if (!res.ok) throw Error('Cannot load the atlas catalogue');
  for (const d of await res.json()) {
    if (DATA[d.id]) throw Error('Duplicate atlas entry '+d.id);
    DATA[d.id] = { ...d, catalog:true, children:[] };
  }
  for (const d of Object.values(DATA)) if (d.parent && DATA[d.parent] && d.parent !== d.id) DATA[d.parent].children.push(d.id);
  return DATA;
}

export function ancestors(id) {
  const out = [];
  for (let p = DATA[id]?.parent; p && DATA[p] && !out.includes(p) && p !== id; p = DATA[p].parent) out.push(p);
  return out;
}
const descCache = new Map();
export function descendants(id) {
  if (!descCache.has(id)) {
    const out = new Set(), stack = [...(DATA[id]?.children ?? [])];
    while (stack.length) { const c = stack.pop(); if (!out.has(c)) { out.add(c); stack.push(...(DATA[c]?.children ?? [])); } }
    descCache.set(id, out);
  }
  return descCache.get(id);
}
// A field from the entry, or from its nearest ancestor that has it: { value, from } | null.
export function inherited(id, key) {
  for (const k of [id, ...ancestors(id)]) if (DATA[k]?.[key] !== undefined) return { value: DATA[k][key], from: k };
  return null;
}
