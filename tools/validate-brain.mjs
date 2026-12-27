// Offline checks for the data consumed by js/brain.js, called by validate.mjs.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeLayer } from '../js/atlas-format.js';

const text = value => typeof value === 'string' && value.trim().length > 0;
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const vector = value => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);

function brainMeshes(byId, error) {
  // The regional JSON also contains spinal cord records. Only surfaces tagged
  // as brain in the shipped layer are pickable in Brain Explorer.
  const nodes = decodeLayer(gunzipSync(readFileSync(new URL('../models/nerves.glb.gz', import.meta.url))), e => e.tissue === 'brain');
  const sides = new Map(), min = [Infinity,Infinity,Infinity], max = min.map(v => -v);
  for (const {extras:{id,side}, ...bounds} of nodes) {
    const entry = byId.get(id);
    if (entry?.f !== 'nervous-brain.json' || entry.d.layer !== 5) error(id, 'brain surface has no matching brain entry');
    if (!sides.has(id)) sides.set(id, new Set());
    sides.get(id).add(side);
    for (let i=0; i<3; i++) {
      min[i] = Math.min(min[i], bounds.min[i]);
      max[i] = Math.max(max[i], bounds.max[i]);
    }
  }
  if (nodes.length !== 260 || sides.size !== 142) error('meshes', 'expected 260 brain surfaces and 142 unique IDs');
  return { sides, min, max };
}

export function validateBrain(data, byId, error) {
  for (const key of ['profiles','sources','networks','overviews']) {
    if (!record(data?.[key])) return error(key, 'expected a dictionary');
  }
  const {profiles, sources, networks, overviews, sections} = data;
  const {sides, min, max} = brainMeshes(byId, error);
  const missing = JSON.parse(readFileSync(new URL('../models/coverage.json', import.meta.url))).missingByPart['nervous-brain'];
  const keys = (path, values, accepts) => {
    if (!Array.isArray(values) || !values.length || !values.every(text)) {
      error(path, 'expected a non-empty list of names');
      return [];
    }
    if (new Set(values).size !== values.length) error(path, 'duplicate entry');
    for (const key of values) if (!accepts(key)) error(path, 'unknown reference ' + key);
    return values;
  };
  const narrative = (id, item, fields) => {
    for (const field of ['name','function','research','practice', ...fields]) {
      if (!text(item?.[field])) error(id, 'missing ' + field);
    }
    keys(id + '.refs', item?.refs, key => Object.hasOwn(sources,key));
  };
  if (!text(data.disclaimer)) error('disclaimer', 'missing educational notice');
  for (const [key, source] of Object.entries(sources)) {
    if (!text(key) || !text(source?.title) || !text(source?.url) ||
        !URL.canParse(source.url) || new URL(source.url).protocol !== 'https:') {
      error('sources.' + key, 'expected a source key, title and absolute HTTPS URL');
    }
  }
  const missingProfiles = [...sides.keys()].filter(id => !Object.hasOwn(profiles,id));
  if (missingProfiles.length) error('profiles', 'missing direct profiles for ' + missingProfiles.join(', '));
  for (const id of missing) if (!profiles[id]?.marker) error(id, 'missing schematic landmark');
  for (const [id, profile] of Object.entries(profiles)) {
    narrative(id, profile, ['anatomy']);
    if (!record(profile)) continue;
    if (profile.approximate !== undefined && !text(profile.approximate)) error(id, 'empty approximation notice');
    if (profile.side !== undefined && !['L','R'].includes(profile.side)) error(id, 'invalid side');
    if (profile.marker !== undefined) {
      if (!missing.includes(id) || sides.has(id) || !Array.isArray(profile.ids) || profile.ids.length ||
          !/schematic/i.test(profile.approximate)) error(id, 'expected a labelled schematic with no source surfaces');
      // BrainScene mirrors the left point across x=0 before converting to world space.
      const p = profile.marker;
      if (!vector(p) || p[0] <= 0 || -p[0] < min[0] || p.some((n,i) => n < min[i] || n > max[i])) {
        error(id, 'landmark or its reflection is outside the brain bounds');
      }
    } else {
      const ids = keys(id + '.ids', profile.ids, key => sides.has(key));
      if (sides.has(id) && !ids.includes(id)) error(id, 'direct profile omits its own mesh');
      if (profile.side && ids.some(key => !sides.get(key)?.has(profile.side))) error(id, 'missing mesh on selected side');
    }
  }

  const listed = new Set();
  if (!Array.isArray(sections) || !sections.length) error('sections', 'missing hierarchy');
  else for (const [i, section] of sections.entries()) {
    if (!text(section?.name)) error('sections.' + i, 'missing name');
    for (const id of keys('sections.' + i, section?.ids, key => Object.hasOwn(profiles,key))) listed.add(id);
  }
  for (const id of Object.keys(profiles)) if (!listed.has(id)) error(id, 'missing from the anatomical hierarchy');
  const functional = {
    broca: ['opercular_part_of_inferior_frontal_gyrus', 'triangular_part_of_inferior_frontal_gyrus'],
    wernicke: ['superior_temporal_gyrus_lateral_part', 'supramarginal_gyrus', 'angular_gyrus'],
    motor: ['precentral_gyrus'], somatosensory: ['postcentral_gyrus'], visual: ['calcarine_sulcus', 'cuneus'],
    prefrontal: ['superior_frontal_gyrus', 'middle_frontal_gyrus', 'orbital_gyri'],
  };
  for (const [id, targets] of Object.entries(functional)) {
    if (!Array.isArray(profiles[id]?.ids) || targets.some(key => !profiles[id].ids.includes(key))) {
      error(id, 'missing required cortical surface');
    }
  }

  for (const id of ['dmn','sn','cen','dan','van','smn','vn','limbic','language']) {
    if (!Object.hasOwn(networks,id)) error(id, 'missing network');
  }
  for (const [id, item] of [...Object.entries(networks), ...Object.entries(overviews)]) {
    narrative(id, item, ['short','plain','dynamics','settled','debated']);
    if (!/^#[a-f0-9]{6}$/i.test(item?.color)) error(id, 'invalid colour');
  }
  const colors = new Set();
  for (const [id, network] of Object.entries(networks)) {
    const color = String(network?.color).toLowerCase();
    if (colors.has(color)) error(id, 'network colour is already used');
    colors.add(color);
    if (!text(network?.approximate)) error(id, 'missing approximation notice');
    if (!Array.isArray(network?.hubs) || network.hubs.length < 2 || !Array.isArray(network.edges)) {
      error(id, 'expected hubs and edges');
      continue;
    }
    const hubs = network.hubs, groups = new Set();
    for (const [i, hub] of hubs.entries()) {
      if (!text(hub.note) || hub.note.split(' ').length > 16) error(id + '.hubs.' + i, 'expected one short plain sentence');
      if (!text(hub?.name)) error(id, 'missing name for hub ' + i);
      const members = keys(id + '.hubs.' + i, hub?.ids, key => sides.has(key));
      if (hub.side !== undefined && (!['L','R'].includes(hub.side) || members.some(key => !sides.get(key)?.has(hub.side)))) error(id, 'hub ' + i + ' has no mesh on its side');
      const signature = [...members].sort().join(',');
      if (groups.has(signature)) error(id, 'duplicate hub at ' + i);
      groups.add(signature);
    }
    const neighbours = hubs.map(() => new Set());
    for (const edge of network.edges) {
      if (!Array.isArray(edge) || edge.length !== 2 || edge[0] === edge[1] ||
          !edge.every(i => Number.isInteger(i) && i >= 0 && i < hubs.length)) {
        error(id, 'invalid edge ' + JSON.stringify(edge));
        continue;
      }
      const [a,b] = edge;
      if (neighbours[a].has(b)) error(id, 'duplicate edge ' + edge);
      neighbours[a].add(b);
      neighbours[b].add(a);
    }
    const reachable = new Set([0]);
    for (const i of reachable) for (const j of neighbours[i]) reachable.add(j);
    if (reachable.size !== hubs.length) error(id, 'disconnected hubs');
  }
  for (const id of ['all','triple']) if (!Object.hasOwn(overviews,id)) error(id, 'missing overview');
  for (const [id, overview] of Object.entries(overviews)) {
    if (Object.hasOwn(networks,id)) error(id, 'overview shadows a network');
    const members = keys(id + '.members', overview?.members, key => Object.hasOwn(networks,key));
    const expected = id === 'triple' ? ['sn','dmn','cen'] : id === 'all' ? Object.keys(networks) : null;
    // White curves join a hub of one member network to a hub of another, and never go unexplained.
    for (const link of overview?.links ?? []) {
      const [a,i,b,j] = link;
      if (a === b || !members.includes(a) || !members.includes(b) || !networks[a]?.hubs[i] || !networks[b]?.hubs[j]) error(id, 'invalid link ' + JSON.stringify(link));
    }
    if (overview?.links && !text(overview.linkNote)) error(id, 'white curves need a note');
    if (expected && (members.length !== expected.length || expected.some(k => !members.includes(k)))) error(id, 'wrong overview membership');
  }
  const known = id => Object.hasOwn(profiles,id) || Object.hasOwn(networks,id) || Object.hasOwn(overviews,id);
  for (const s of data.starts ?? []) if (!text(s.label) || !known(s.id) || !Array.isArray(s.terms) || !s.terms.every(text)) error('starts', 'invalid start ' + s.label);
  const views = JSON.parse(readFileSync(new URL('../data/views.json', import.meta.url))), routes = readFileSync(new URL('../js/connections.js', import.meta.url), 'utf8');
  for (const b of data.bridges ?? []) if (!known(b.from) || !text(b.label) || !(views.some(v => v.id === b.to) || (b.to.startsWith('route:') && new RegExp(`\\b${b.to.slice(6)}\\b`).test(routes)))) error('bridges', 'invalid bridge ' + b.from + ' to ' + b.to);
  return {meshIds:sides.size, profiles:Object.keys(profiles).length, networks:Object.keys(networks).length, sources:Object.keys(sources).length};
}
