// The layer files: a gzip-compressed GLB container whose binary chunk is filtered so that gzip
// packs it about four times smaller. Shared by the viewer, tools/atlas-pack.mjs and the checks.
// Nothing here hides the data: tools/atlas-export.mjs writes every layer as an ordinary .glb.
//
// The JSON chunk lists the meshes in order. The binary chunk is a run of planes. Each plane holds
// one byte per vertex (or per index) for every mesh in turn:
//   x x+ y y+ z z+   position as 16-bit steps on one grid shared by all layers, low byte then high
//   n n+             normal as an octahedral pair of signed bytes
//   u u+ v v+        two 16-bit coordinates across the muscle fibres (meshes with "fiber")
//   a a+             direction a nerve runs in, stored like a normal (meshes with "axis")
//   blend            muscle to tendon weight (meshes with "blend")
//   shade            baked cavity shading (meshes with "shade")
//   i i+             highest index so far minus this index, 16 bits
// Except for the index, each value is the zigzagged difference from the vertex before.
const EXTENSION = 'HAE_filtered_layer', GENERATOR = 'Human Anatomy Explorer';
export const FIBER_RANGE = 4200; // radians, the full scale of a fibre coordinate
const across = [[2130, -1490, 2890], [1020, -340, 920]]; // strands and broad bundles
const optional = { fiber: ['u', 'u+', 'v', 'v+'], axis: ['a', 'a+'], blend: ['blend'], shade: ['shade'] };
const order = ['x', 'x+', 'y', 'y+', 'z', 'z+', 'n', 'n+', ...Object.values(optional).flat(), 'i', 'i+'];

/* ── Container ── */
function container(json, chunks) {
  const text = new TextEncoder().encode(JSON.stringify(json)), size = chunks.reduce((n, c) => n + c.byteLength, 0);
  const jsonSize = Math.ceil(text.length / 4) * 4, binSize = Math.ceil(size / 4) * 4;
  const out = new Uint8Array(28 + jsonSize + binSize), view = new DataView(out.buffer);
  [0x46546c67, 2, out.length, jsonSize, 0x4e4f534a].forEach((v, i) => view.setUint32(4 * i, v, true));
  out.fill(32, 20, 20 + jsonSize).set(text, 20);
  view.setUint32(20 + jsonSize, binSize, true);
  view.setUint32(24 + jsonSize, 0x004e4942, true);
  let at = 28 + jsonSize;
  for (const c of chunks) { out.set(new Uint8Array(c.buffer, c.byteOffset, c.byteLength), at); at += c.byteLength; }
  return out;
}

/* ── Encode (build time) ── */
const plane16 = (get, n) => {
  const low = new Uint8Array(n), high = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i++) {
    const v = get(i), d = (v - p) << 16 >> 16, z = ((d << 1) ^ (d >> 15)) & 65535;
    p = v; low[i] = z & 255; high[i] = z >>> 8;
  }
  return [low, high];
};
const plane8 = (get, n) => {
  const out = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i++) { const v = get(i), d = (v - p) << 24 >> 24; out[i] = ((d << 1) ^ (d >> 7)) & 255; p = v; }
  return out;
};
function octahedral(x, y, z) {
  const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let a = x / l, b = y / l;
  if (z < 0) [a, b] = [(1 - Math.abs(b)) * (a >= 0 ? 1 : -1), (1 - Math.abs(a)) * (b >= 0 ? 1 : -1)];
  return [Math.round(a * 127), Math.round(b * 127)];
}
// One grid for every layer. Separate grids would open cracks where a muscle meets its tendon.
// The body is tallest, so height sets the step (26 µm). The other axes stay close to it.
export function gridOf(boxes) {
  const low = [0, 1, 2].map(k => Math.min(...boxes.map(b => b.min.getComponent(k))));
  const high = [0, 1, 2].map(k => Math.max(...boxes.map(b => b.max.getComponent(k))));
  const fine = low.map((v, k) => (high[k] - v) / 65535), most = Math.max(...fine);
  return { origin: low, step: fine.map(s => s * Math.floor(most / s)) };
}
// parts: { name, extras, attributes: { position, normal, fiber?, axis?, blend?, shade? } as three.js attributes, index }
export function encodeLayer(parts, { origin, step }) {
  const planes = Object.fromEntries(order.map(key => [key, []]));
  const add = (key, [low, high]) => { planes[key].push(low); planes[key + '+'].push(high); };
  const meshes = parts.map(({ name, extras, attributes, index }) => {
    // Vertices go in order of first use, so an index is never above the highest so far plus one.
    const used = [...new Set(index)], place = new Map(used.map((v, i) => [v, i])), n = used.length;
    if (n > 65535) throw Error(name + ' has too many vertices for 16-bit indices');
    const { position, normal, fiber, axis, blend, shade } = attributes, min = [], max = [];
    for (let k = 0; k < 3; k++) {
      const steps = used.map(v => Math.round((position.getComponent(v, k) - origin[k]) / step[k]));
      min.push(steps.reduce((a, b) => Math.min(a, b))); max.push(steps.reduce((a, b) => Math.max(a, b)));
      if (min[k] < 0 || max[k] > 65535) throw Error(name + ' lies outside the shared grid');
      add('xyz'[k], plane16(i => steps[i], n));
    }
    const pair = (key, a) => {
      const o = used.map(v => octahedral(a.getX(v), a.getY(v), a.getZ(v)));
      add(key, [plane8(i => o[i][0], n), plane8(i => o[i][1], n)]);
    };
    pair('n', normal);
    if (fiber) for (const [k, [x, y, z]] of across.entries()) add('uv'[k], plane16(i => {
      const v = used[i], u = (fiber.getX(v) * x + fiber.getY(v) * y + fiber.getZ(v) * z) / FIBER_RANGE;
      if (Math.abs(u) > 1) throw Error(name + ' has a fibre coordinate out of range');
      return Math.round(u * 32767);
    }, n));
    if (axis) pair('a', axis);
    for (const [key, a] of Object.entries({ blend, shade })) if (a) planes[key].push(plane8(i => Math.round(a.getX(used[i]) * 255), n));
    const count = index.length, low = new Uint8Array(count), high = new Uint8Array(count);
    for (let i = 0, top = 0; i < count; i++) {
      const d = top - place.get(index[i]);
      low[i] = d & 255; high[i] = d >> 8;
      if (!d) top++;
    }
    add('i', [low, high]);
    return { name, extras, vertices: n, indices: count, min, max, streams: Object.keys(optional).filter(k => attributes[k]) };
  });
  return container({
    asset: { version: '2.0', generator: GENERATOR, copyright: 'Z-Anatomy, BodyParts3D, Live Anatomy Atlas and contributors. CC BY-SA 4.0. See models/CREDITS.md.' },
    extensionsUsed: [EXTENSION], extensionsRequired: [EXTENSION],
    extensions: { [EXTENSION]: { origin, step, meshes } },
  }, order.flatMap(key => planes[key]));
}

/* ── Decode ── */
function bytes(S, w, n) {
  const out = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i++) { const d = S[w + i]; out[i] = p = (p + ((d >>> 1) ^ -(d & 1))) & 255; }
  return out;
}
// Each loop stays in its own small function, which the engine compiles far better than one long one.
function positions(S, low, high, n, out, k, origin, step) {
  for (let i = 0, j = k, p = 0; i < n; i++, j += 3) {
    const d = S[low + i] | S[high + i] << 8;
    p = (p + ((d >>> 1) ^ -(d & 1))) & 65535;
    out[j] = origin + p * step;
  }
}
function pairs16(S, low, high, n, out, k) {
  for (let i = 0, j = k, p = 0; i < n; i++, j += 2) {
    const d = S[low + i] | S[high + i] << 8;
    out[j] = p = (p + ((d >>> 1) ^ -(d & 1))) << 16 >> 16;
  }
}
function indices(S, low, high, n) {
  const out = new Uint16Array(n);
  for (let i = 0, top = 0; i < n; i++) {
    const d = S[low + i] | S[high + i] << 8;
    out[i] = top - d;
    if (!d) top++;
  }
  return out;
}
// Every possible octahedral pair as four signed bytes, which keeps the buffer aligned for the graphics card.
let unit;
function directions(S, first, second, n) {
  if (!unit) {
    unit = new Uint32Array(65536);
    const all = new Int8Array(unit.buffer);
    for (let i = 0; i < 65536; i++) {
      const a = i << 24 >> 24, b = i << 16 >> 24, z = 127 - Math.abs(a) - Math.abs(b);
      const x = z < 0 ? (127 - Math.abs(b)) * (a >= 0 ? 1 : -1) : a, y = z < 0 ? (127 - Math.abs(a)) * (b >= 0 ? 1 : -1) : b;
      const s = 127 / Math.hypot(x, y, z);
      all[4 * i] = Math.round(x * s); all[4 * i + 1] = Math.round(y * s); all[4 * i + 2] = Math.round(z * s);
    }
  }
  const out = new Uint32Array(n);
  for (let i = 0, a = 0, b = 0; i < n; i++) {
    let d = S[first + i]; a = (a + ((d >>> 1) ^ -(d & 1))) & 255;
    d = S[second + i]; b = (b + ((d >>> 1) ^ -(d & 1))) & 255;
    out[i] = unit[a | b << 8];
  }
  return new Int8Array(out.buffer);
}
// The mesh list and where each mesh's bytes start in every plane.
function readLayer(buffer) {
  const S = new Uint8Array(buffer.buffer ?? buffer, buffer.byteOffset ?? 0, buffer.byteLength);
  const view = new DataView(S.buffer, S.byteOffset, S.byteLength), word = at => view.getUint32(at, true);
  const bad = why => { throw Error('This atlas layer cannot be read: ' + why); };
  if (S.length < 28 || word(0) !== 0x46546c67 || word(4) !== 2 || word(16) !== 0x4e4f534a) bad('not a GLB file');
  if (word(8) !== S.length) bad('the file is incomplete');
  const base = 28 + word(12), json = JSON.parse(new TextDecoder().decode(S.subarray(20, base - 8)));
  const layer = json.extensions?.[EXTENSION];
  if (!layer) bad('it does not use ' + EXTENSION);
  const size = (m, key) => {
    if (key[0] === 'i') return m.indices;
    const owner = Object.keys(optional).find(k => optional[k].includes(key));
    return !owner || m.streams.includes(owner) ? m.vertices : 0;
  };
  const starts = layer.meshes.map(() => ({}));
  let end = base;
  for (const key of order) layer.meshes.forEach((m, i) => { starts[i][key] = end; end += size(m, key); });
  if (Math.ceil(end / 4) * 4 !== Math.ceil(S.length / 4) * 4) bad('its planes do not match its size');
  return { S, json, layer, starts, size };
}
// Returns typed arrays, with positions in metres. `want` can skip meshes by their extras.
export function decodeLayer(buffer, want = () => true) {
  const { S, layer: { origin, step, meshes }, starts } = readLayer(buffer), out = [];
  for (const [i, { name, extras, vertices: n, indices: count, min, max, streams }] of meshes.entries()) {
    if (!want(extras)) continue;
    const at = starts[i], metres = v => v.map((s, k) => origin[k] + s * step[k]);
    const m = { name, extras, min: metres(min), max: metres(max), position: new Float32Array(3 * n) };
    for (const [k, key] of ['x', 'y', 'z'].entries()) positions(S, at[key], at[key + '+'], n, m.position, k, origin[k], step[k]);
    m.normal = directions(S, at.n, at['n+'], n);
    if (streams.includes('fiber')) {
      m.fiber = new Int16Array(2 * n);
      for (const [k, key] of ['u', 'v'].entries()) pairs16(S, at[key], at[key + '+'], n, m.fiber, k);
    }
    if (streams.includes('axis')) m.axis = directions(S, at.a, at['a+'], n);
    for (const key of ['blend', 'shade']) if (streams.includes(key)) m[key] = bytes(S, at[key], n);
    m.index = indices(S, at.i, at['i+'], count);
    out.push(m);
  }
  return out;
}
// One layer that holds chosen meshes of several, copied byte for byte.
export function filterLayer(buffers, want) {
  const layers = buffers.map(readLayer), { json, layer: { origin, step } } = layers[0];
  const kept = layers.flatMap(({ S, layer, starts, size }) => layer.meshes.flatMap((mesh, i) => want(mesh.extras) ? { S, mesh, at: starts[i], size } : []));
  return container({ ...json, extensions: { [EXTENSION]: { origin, step, meshes: kept.map(k => k.mesh) } } },
    order.flatMap(key => kept.map(({ S, mesh, at, size }) => S.slice(at[key], at[key] + size(mesh, key)))));
}

/* ── Export ── */
// A plain glTF 2.0 file for any other tool, from decoded meshes.
export function toGLB(meshes) {
  const accessors = [], bufferViews = [], chunks = [];
  let offset = 0;
  const add = (array, type, componentType, extra) => {
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: array.byteLength });
    const pad = new Uint8Array(-array.byteLength & 3);
    chunks.push(array, pad); offset += array.byteLength + pad.length;
    return accessors.push({ bufferView: bufferViews.length - 1, componentType, type, count: array.length / (type === 'VEC3' ? 3 : 1), ...extra }) - 1;
  };
  const nodes = meshes.map(({ name, extras }, mesh) => ({ mesh, name, extras }));
  const list = meshes.map(({ position, normal, index, min, max }) => {
    const n = new Float32Array(position.length);
    for (let i = 0, j = 0; j < n.length; i += 4, j += 3) {
      const l = Math.hypot(normal[i], normal[i + 1], normal[i + 2]);
      for (let k = 0; k < 3; k++) n[j + k] = normal[i + k] / l;
    }
    return { primitives: [{ attributes: { POSITION: add(position, 'VEC3', 5126, { min, max }), NORMAL: add(n, 'VEC3', 5126) }, indices: add(index, 'SCALAR', 5123) }] };
  });
  return container({
    asset: { version: '2.0', generator: GENERATOR, copyright: 'CC BY-SA 4.0. See models/CREDITS.md.' },
    scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes: list, accessors, bufferViews, buffers: [{ byteLength: offset }],
  }, chunks);
}
