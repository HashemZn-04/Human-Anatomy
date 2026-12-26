import { connections } from './connections.js';

const get = id => document.getElementById(id);
const format = new Intl.NumberFormat('en-GB');
function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

// Tissue keys follow layerOf in tools/atlas-labels.mjs. Each belongs to one layer.
const layers = [
  ['Skin', '#C4A48A', { skin: 'Skin' }],
  ['Muscle and connective tissue', '#A64B4B', {
    muscle: 'Muscle', tendon: 'Tendons', ligament: 'Ligaments and joints',
    fascia: 'Fascia', aponeurosis: 'Aponeuroses', sheath: 'Sheaths and bursae',
    abdominalSheet: 'Abdominal sheets',
  }],
  ['Organs and senses', '#8C6B9E', { organ: 'Organs', sense: 'Special senses', larynx: 'Larynx' }],
  ['Cardiovascular and lymphatic', '#B84A5E', {
    artery: 'Arteries', vein: 'Veins', lymph: 'Lymphatic structures',
  }],
  ['Nervous', '#D4A24C', {
    brain: 'Brain', cord: 'Spinal cord', nerve: 'Cranial and peripheral nerves',
    root: 'Spinal roots and ganglia', autonomic: 'Autonomic structures',
  }],
  ['Skeletal', '#C9C4B5', { bone: 'Bones', cartilage: 'Cartilage', tooth: 'Teeth' }],
];

function sortableTable(id, rows) {
  const table = get(id), body = table.tBodies[0];
  const render = () => {
    body.replaceChildren();
    for (const {name, targets, surfaces, color} of rows) {
      const row = body.insertRow(), label = element('th', name);
      label.scope = 'row';
      if (color) label.style.setProperty('--swatch', color);
      row.append(label, element('td', format.format(targets)), element('td', format.format(surfaces)));
    }
  };
  const headers = [...table.tHead.rows[0].cells];
  headers.forEach((header, i) => {
    const key = ['name', 'targets', 'surfaces'][i];
    header.querySelector('button').addEventListener('click', () => {
      const previous = header.getAttribute('aria-sort');
      const ascending = previous ? previous === 'descending' : key === 'name';
      for (const item of headers) item.removeAttribute('aria-sort');
      header.setAttribute('aria-sort', ascending ? 'ascending' : 'descending');
      rows.sort((a, b) => {
        const order = key === 'name' ? a.name.localeCompare(b.name, 'en') : a[key] - b[key];
        return ascending ? order : -order;
      });
      render();
    });
  });
  render();
}

function listEntries(heading, list, ids, linked = false) {
  get(heading).append(element('span', format.format(ids.length)));
  for (const id of ids) {
    const item = element('li');
    const entry = element(linked ? 'a' : 'span', id[0].toUpperCase() + id.slice(1).replaceAll('_', ' '));
    if (linked) entry.href = '../index.html?focus=' + encodeURIComponent(id) + '&isolate=1';
    item.append(entry);
    get(list).append(item);
  }
}

function showCoverage(stats) {
  const metrics = {
    'Named selections': stats.namedTargets,
    'Groups': stats.selectableWithGroups - stats.namedTargets,
    'Mesh parts': stats.surfaces,
    'Motor links': [...connections.values()].flat().length / 2,
    'Schematic additions': stats.schematicIds.length,
    'Triangles': stats.triangles,
  };
  for (const [label, number] of Object.entries(metrics)) {
    const item = element('div');
    item.append(element('dt', label), element('dd', format.format(number)));
    get('total').append(item);
  }

  const tissues = [];
  const totals = layers.map(([name, swatch, families], index) => {
    const color = `var(--layer-${index + 1}, ${swatch})`;
    const total = {name, color, targets: 0, surfaces: 0};
    for (const [key, label] of Object.entries(families)) {
      const {targets, surfaces} = stats.tissues[key];
      total.targets += targets;
      total.surfaces += surfaces;
      tissues.push({name: label, targets, surfaces});
    }
    return total;
  });
  sortableTable('layer-table', totals);
  sortableTable('tissue-table', tissues);
  listEntries('added', 'schematic', stats.schematicIds, true);
  listEntries('absent', 'missing', Object.values(stats.missingByPart).flat().sort());
}

// CREDITS.md uses headings, paragraphs and links. Keep all other content as plain text.
function showCredits(markdown) {
  for (const line of markdown.split(/\r?\n/).filter(Boolean)) {
    const block = element(line.startsWith('## ') ? 'h2' : line.startsWith('# ') ? 'h1' : 'p');
    const content = line.startsWith('# ') ? 'Credits and provenance' : line.replace(/^## /, '');
    let position = 0;
    for (const match of content.matchAll(/\[([^\]]+)\]\((https:\/\/[^)]+|\.\.\/vendor\/[^)]+)\)/g)) {
      const link = element('a', match[1]);
      link.href = match[2];
      block.append(content.slice(position, match.index), link);
      position = match.index + match[0].length;
    }
    block.append(content.slice(position));
    get('credits').append(block);
  }
}

async function read(path, type) {
  const response = await fetch(path);
  if (!response.ok) throw Error('Cannot read ' + path);
  return response[type]();
}

const [stats, credits] = await Promise.allSettled([
  read('coverage.json', 'json'),
  read('CREDITS.md', 'text'),
]);
if (stats.status === 'fulfilled') showCoverage(stats.value);
else get('total').replaceWith(element('p', 'Coverage data is unavailable. Open this page through the local atlas server.'));
if (credits.status === 'fulfilled') showCredits(credits.value);
else get('credits').append(element('p', 'Credits are unavailable. See the original Markdown file below.'));
// The sections above grow after loading, so a link to #credits has to find its place again.
if (location.hash) get(location.hash.slice(1))?.scrollIntoView();
