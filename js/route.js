// Views worked out from the data instead of written by hand: the route from the brain to a limb muscle, and the
// muscles of one spinal level. Loaded on first use. derive() adds a view in the same shape as data/views.json.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DATA, ancestors, resolveGuidance, topics } from './data.js';
import { connections, linkNote, rootLevels, routed, LEVELS } from './connections.js';
import { meshesOf, viewMeshes } from './app.js';
import text from '../data/routes.json' with { type: 'json' };

const words = s => s.split(' ');
// Nerves that leave a larger nerve the atlas files separately.
const TRUNK = { anterior_interosseous_nerve:['median_nerve'], posterior_interosseous_nerve:['deep_branch_of_radial_nerve', 'radial_nerve'] };
// The way through the brachial plexus: which trunks reach each cord, and which nerves leave it.
const CORDS = [
  ['lateral', 'anterior', ['superior', 'middle'], words('musculocutaneous_nerve lateral_pectoral_nerve median_nerve')],
  ['medial', 'anterior', ['inferior'], words('ulnar_nerve median_nerve medial_pectoral_nerve')],
  ['posterior', 'posterior', ['superior', 'middle', 'inferior'], words('axillary_nerve radial_nerve thoracodorsal_nerve superior_subscapular_nerve inferior_subscapular_nerve')],
];
const trunkOf = level => ({ C5:'superior', C6:'superior', C7:'middle', C8:'inferior', T1:'inferior' })[level];
const CORD = ['lateral_corticospinal_tract', 'anterior_horn_of_spinal_cord'];
const has = ref => meshesOf({ id:ref.replace(/!$/, '') }).length > 0;

// A branch and the nerves it leaves, the nearest to the spine first. "!" leaves out their other branches.
const lineage = nerve => [...new Set([nerve, ...(TRUNK[nerve] ?? []), ...ancestors(nerve)])].filter(id => meshesOf({ id }).some(m => m.userData.id === id)).reverse();
function plexus(nerves, levels) {
  if (!levels.some(trunkOf)) return [];
  const trunks = new Set(levels.map(trunkOf).filter(Boolean)), named = nerves.flatMap(lineage), out = [['roots_of_brachial_plexus']];
  const cords = CORDS.map(([cord, division, from, ends]) => ({ cord, division, from:from.filter(t => trunks.has(t)), used:named.some(n => ends.includes(n)) })).filter(c => c.used && c.from.length);
  const through = new Set(cords.flatMap(c => c.from));
  if (named.some(n => /suprascapular|subclavian/.test(n))) through.add('superior');
  out.push([...through].map(t => t + '_trunk_of_brachial_plexus'), cords.flatMap(c => c.from.map(t => `${c.division}_division_of_${t}_trunk_of_brachial_plexus`)), cords.map(c => c.cord + '_cord_of_brachial_plexus'));
  return out.filter(g => g.length);
}

// The part of the motor strip a muscle's signal leaves from.
function areaOf(muscle) {
  const { part, parent, facts } = DATA[muscle];
  if (part === 'muscles-leg-foot') return 'foot';
  if (part === 'muscles-hip-thigh') return 'hip';
  return part === 'muscles-hand' || parent === 'forearm_extensors' || (/wrist|finger|thumb|MCP|IP joint|pronat|supinat/i.test(facts?.Action ?? '') && !/shoulder/i.test(facts?.Action ?? '')) ? 'hand' : 'shoulder';
}

function motorRoute(id) {
  const muscle = routed(id);
  if (!muscle || muscle !== id || text.motor.notOffered.includes(id)) return null;
  const levels = rootLevels(id).filter(l => LEVELS.includes(l) || l === 'L1' || l === 'S3'), nerves = connections.get(id).filter(has), lower = /^[LS]/.test(levels[0]);
  if (!nerves.length) return null;
  const roots = levels.map(l => 'anterior_root_of_spinal_nerve_' + l.toLowerCase()).filter(has), area = areaOf(id);
  if (lower) roots.push('cauda_equina');
  const way = plexus(nerves, levels), trunks = [...new Set(nerves.flatMap(lineage))].map(n => n + '!');
  const ids = [['~precentral_gyrus', ...(area === 'foot' ? ['~paracentral_gyrus_and_sulcus'] : [])], ['~internal_capsule', '~base_of_peduncle', 'pons', '~pyramid_of_medulla_oblongata'],
    ['lateral_corticospinal_tract', 'anterior_horn_of_spinal_cord', ...roots], [...way.flat(), ...trunks], [id]];
  const name = DATA[id].name.toLowerCase(), fill = s => s.replaceAll('{muscle}', name).replaceAll('{nerve}', nerves.map(n => DATA[n].name.toLowerCase()).join(' and ')).replaceAll('{levels}', levels[0] + (levels.length > 1 ? ' to ' + levels.at(-1) : ''));
  return {
    kind:'route', name:'From the brain to the ' + name, short:'Route: ' + name, plain:fill(text.motor.plain), side:'R',
    steps:text.motor.steps.map((s, i) => ({ title:s.title, text:fill(s.text), detail:fill(s.detail) + (lower && s.lower ? ' ' + s.lower : ''), ids:ids[i], ...[{ wide:1.6 }, { wide:2.4 }, { frame:['~pyramid_of_medulla_oblongata', ...roots], wide:1.2 }][i] })),
    // These run the length of the cord, so only the dashed line shows how far this route follows them.
    show:ids.flat().filter(ref => !CORD.includes(ref)), context:[...CORD, 'skull', 'vertebral_column', '~cerebral_white_matter', lower ? 'lower_limb_bones' : 'upper_limb_bones'],
    angles:[{ name:'Front', from:[.5, .08, 1] }, { name:'Side', from:[1, .05, .05] }, { name:'Back', from:[.6, .1, -1] }],
    settled:text.motor.settled, debated:text.motor.debated, 
    sources:[...text.motor.sources, ...text.motor.noteSources[id] ?? [], ...resolveGuidance(id, ['muscle']).anatomySources ?? []],
    limits:[text.motor.notes[id], text.motor.limits].filter(Boolean).join(' '),
    guide:side => guide(side ? [side] : ['L', 'R'], { levels, area, chain:[...(lower ? [['cauda_equina']] : [roots]), ...way, ...nerves.length > 1 ? [trunks] : lineage(nerves[0]).map(n => [n + '!']), [id]] }),
  };
}

function spinalLevel(level) {
  if (!LEVELS.includes(level)) return null;
  const muscles = [...connections.keys()].filter(id => routed(id) === id && rootLevels(id).includes(level) && has(id));
  const groups = Map.groupBy(muscles, id => connections.get(id).find(has)), lower = /^[LS]/.test(level);
  const root = ['anterior_root_of_spinal_nerve_', 'posterior_root_of_spinal_nerve_', 'spinal_ganglion_'].map(k => k + level.toLowerCase()).filter(has);
  if (!root.length) root.push('cauda_equina');
  const range = id => { const l = rootLevels(id); return l.length > 1 ? l[0] + '-' + l.at(-1) : l[0]; };
  return {
    kind:'level', name:level + ' spinal level', plain:text.level.plain.replaceAll('{level}', level), side:'R',
    groups:[{ name:'Nerve root', items:root.map(id => ({ id })) }, ...[...groups].filter(([nerve]) => nerve).sort(([a], [b]) => DATA[a].name.localeCompare(DATA[b].name))
      .map(([nerve, list]) => ({ name:DATA[nerve].name, items:list.map(id => ({ id, note:range(id) + (linkNote(id, nerve) ? '. ' + linkNote(id, nerve) : '') })) }))],
    show:[...root, ...[...groups.keys()].filter(Boolean).flatMap(lineage).map(n => n + '!'), ...muscles], context:['vertebral_column', lower ? 'lower_limb_bones' : 'upper_limb_bones'],
    angles:[{ name:'Front', from:[.4, .05, 1] }, { name:'Side', from:[1, .05, .1] }, { name:'Back', from:[.4, .05, -1] }],
    note:text.level.overlap, limits:[text.level.scope, text.level.missing[level], text.level.numbering].filter(Boolean).join(' '), sources:text.level.sources,
  };
}

export function derive(key) {
  if (topics.has(key)) return true;
  const [kind, id] = key.split(':'), view = kind === 'route' ? motorRoute(id) : spinalLevel(id.toUpperCase());
  if (view) topics.set(key, { id:key, reviewed:null, terms:[], derived:true, ...view });
  return !!view;
}

/* The schematic line. It joins what the atlas holds as separate surfaces, and is dashed so it never passes for one. */
const vertices = (refs, side) => viewMeshes(refs, side).flatMap(m => {
  const { position } = m.geometry.attributes, step = Math.max(1, Math.floor(position.count / 400));
  return Array.from({ length:Math.ceil(position.count / step) }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i * step).applyMatrix4(m.matrixWorld));
});
const mean = points => points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(points.length);
const nearest = (from, to) => {
  let best = { d:Infinity };
  for (const a of from) for (const b of to) { const d = a.distanceToSquared(b); if (d < best.d) best = { d, a, b }; }
  return best;
};
function guide(sides, { levels, area, chain }) {
  const box = new THREE.Box3(), lines = [];
  for (const side of sides) {
    const x = side === 'L' ? 1 : -1;
    // The points down to the crossing are written for the left half of the brain and a right muscle, in millimetres.
    const top = [text.motor.starts[area], ...text.motor.path].map(([a, b, c]) => new THREE.Vector3(-x * a, b, c).divideScalar(1000).add({ x:0, y:.0026, z:0 }));
    // Down the tract on the muscle's own side, to the level where each root leaves the cord.
    const tract = vertices(['lateral_corticospinal_tract'], side).filter(p => p.x * x > 0), low = Math.min(...tract.map(p => p.y));
    const inTract = y => { const near = tract.filter(p => Math.abs(p.y - y) < .008); return near.length ? mean(near).setY(y) : null; };
    const rootTop = l => { const r = vertices(['anterior_root_of_spinal_nerve_' + l.toLowerCase()], side); return r.length ? r.reduce((a, b) => (Math.abs(a.x) < Math.abs(b.x) ? a : b)) : null; };
    const exits = levels.map(rootTop).filter(Boolean), end = exits.length && exits.length === levels.length ? Math.min(...exits.map(p => p.y)) : low + .004;
    const cord = [];
    for (let y = top.at(-1).y - .03; y > end; y -= .03) cord.push(inTract(y));
    cord.push(inTract(end));
    lines.push([...top, ...cord.filter(Boolean)]);
    for (const p of exits) { const from = inTract(p.y); if (from) lines.push([from, p]); }
    // Join the nearest points of neighbours that do not touch.
    let last = chain[0][0] === 'cauda_equina' ? null : vertices(chain[0], side);
    if (!last) { // the lowest roots leave the end of the cord as one bundle
      last = vertices(['cauda_equina'], side).filter(p => p.x * x >= 0);
      const from = inTract(end);
      if (from && last.length) lines.push([from, last.reduce((a, b) => (a.distanceTo(from) < b.distanceTo(from) ? a : b))]);
    }
    for (const refs of chain.slice(1)) {
      const next = vertices(refs, side);
      if (!next.length || !last.length) continue;
      let best = nearest(last, next);
      if (best.d > .004 ** 2) {
        // The branches to the front of the thigh enter it high up. Without one drawn, do not join the low end just because it is near.
        const y = mean(next).y, top = Math.max(...next.map(p => p.y));
        if (area === 'hip' && refs === chain.at(-1) && best.b.y < y) best = nearest(last, next.filter(p => p.y > y && p.y < y + .6 * (top - y)));
        lines.push([best.a, best.b]);
      }
      last = next;
    }
  }
  for (const line of lines) box.expandByPoint(line[0]).expandByPoint(line.at(-1));
  const width = THREE.MathUtils.clamp(box.getSize(new THREE.Vector3()).length() * .002, .0008, .0018), dash = width * 6, up = new THREE.Vector3(0, 1, 0);
  // Each dash has a dark edge, so it still shows over a yellow nerve. The edges are drawn first.
  const edges = [], dashes = [], paint = (geometry, color) => geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array(geometry.attributes.position.count).fill(new THREE.Color(color).toArray()).flat(), 3));
  for (const line of lines) {
    const curve = line.length > 2 ? new THREE.CatmullRomCurve3(line, false, 'centripetal') : new THREE.LineCurve3(...line);
    const n = Math.max(1, Math.round(curve.getLength() / dash)) | 1, points = curve.getSpacedPoints(n);
    for (let i = 0; i < n; i += 2) {
      const [a, b] = [points[i], points[i + 1]], along = b.clone().sub(a);
      const length = along.length(), turn = new THREE.Quaternion().setFromUnitVectors(up, along.normalize()), at = a.lerp(b, .5).toArray();
      const tube = (radius, length, color) => paint(new THREE.CylinderGeometry(radius, radius, length, 8).applyQuaternion(turn).translate(...at), color);
      edges.push(tube(width * 1.35, length + width * .7, '#1a1206'));
      dashes.push(tube(width, length, '#efad47'));
    }
  }
  const tubes = [...edges, ...dashes];
  const mesh = new THREE.Mesh(mergeGeometries(tubes), new THREE.MeshBasicMaterial({ vertexColors:true, depthTest:false, transparent:true, toneMapped:false }));
  mesh.name = 'Schematic route';
  mesh.renderOrder = 200;
  for (const t of tubes) t.dispose();
  return mesh;
}
