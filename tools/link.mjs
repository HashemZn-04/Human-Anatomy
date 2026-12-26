// Repair broken "parent"/"related" ids across all data files without an agent.
// A broken id is mapped to an existing id when exactly one candidate matches after normalisation
// (snake-cased name/latin/aliases, common suffixes and plurals stripped); otherwise it is dropped.
// node link.mjs [--write]   (dry run without --write). Prints entries left with < 3 related.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../data/', import.meta.url));
const write = process.argv.includes('--write');
const files = readdirSync(ROOT).filter(f => f.endsWith('.json') && !['brain-research.json','views.json'].includes(f));
const data = Object.fromEntries(files.map(f => [f, JSON.parse(readFileSync(join(ROOT, f), 'utf8'))]));
const catalog = JSON.parse(readFileSync(new URL('../models/catalog.json',import.meta.url)));
const all = Object.values(data).flat().concat(catalog), ids = new Set(all.map(d => d.id));

const snake = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const SUFFIX = /_(muscle|muscles|bone|bones|nerve|nerves|artery|arteries|vein|veins|ligament|ligaments|tendon|gland|glands|lobe|of_the|the)$/;
const PREFIX = /^(the|left|right|musculus|nervus|arteria|vena|os|ligamentum)_/;
function keys(s) {
  let k = snake(s), out = new Set([k]);
  for (let i = 0; i < 3; i++) { k = k.replace(SUFFIX, '').replace(PREFIX, ''); out.add(k); }
  for (const x of [...out]) { out.add(x.replace(/s$/, '')); out.add(x.replace(/ies$/, 'y')); out.add(x.replace(/oe/g, 'e').replace(/ae/g, 'e')); }
  return [...out].filter(Boolean);
}
const index = new Map(); // key -> Set(ids)
const put = (k, id) => (index.get(k) ?? index.set(k, new Set()).get(k)).add(id);
for (const d of all) for (const s of [d.id, d.name, d.latin, ...(d.aliases || [])].filter(Boolean)) for (const k of keys(s)) put(k, d.id);
function resolve(bad) {
  for (const k of keys(bad)) { const c = index.get(k); if (c?.size === 1) return [...c][0]; }
  return null;
}

let fixed = 0, dropped = 0;
const log = [];
for (const [f, list] of Object.entries(data)) {
  for (const d of list) {
    if (d.parent && (!ids.has(d.parent) || d.parent === d.id)) {
      const r = resolve(d.parent);
      log.push(`${f} ${d.id}.parent ${d.parent} -> ${r ?? '(removed)'}`);
      if (r && r !== d.id) { d.parent = r; fixed++; } else { delete d.parent; dropped++; }
    }
    if (Array.isArray(d.related)) {
      const out = [];
      for (const r0 of d.related) {
        const r = ids.has(r0) ? r0 : resolve(r0);
        if (!ids.has(r0)) { log.push(`${f} ${d.id}.related ${r0} -> ${r ?? '(removed)'}`); r ? fixed++ : dropped++; }
        if (r && r !== d.id && !out.includes(r)) out.push(r);
      }
      d.related = out;
    }
  }
  if (write) writeFileSync(join(ROOT, f), JSON.stringify(list, null, 1) + '\n');
}
console.log(log.slice(0, 40).join('\n'));
const thin = all.filter(d => !catalog.includes(d) && (d.related?.length ?? 0) < 3).map(d => d.id);
console.log(`\n${fixed} ids repaired, ${dropped} dropped${write ? ' (written)' : ' (dry run)'}; ${thin.length} entries now have < 3 related: ${thin.slice(0, 30).join(', ')}${thin.length > 30 ? ' …' : ''}`);
