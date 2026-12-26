// This small entry point starts loading the six layers while the browser links
// Three.js, prepares lighting and indexes the regional knowledge files.
// Standalone models, the legacy viewer and partial atlases skip the eager work.
// A patient link, #view=<id>, needs one small file in place of the six.
export const files = ['skin','muscles','organs','circulation','nerves','skeleton'];

// The order travels in the worker's name. A message would wait until this busy thread is idle.
function load(names, ids) {
  const worker = new Worker(new URL('./atlas-worker.js', import.meta.url), {type:'module', name:JSON.stringify({names, ids})});
  const waiting = new Map();
  worker.onmessage = ({data:{name, meshes, error}}) => {
    const {resolve, reject} = waiting.get(name);
    waiting.delete(name);
    if (error) reject(Error(error)); else resolve(meshes);
    if (!waiting.size) worker.terminate();
  };
  worker.onerror = () => { for (const {reject} of waiting.values()) reject(Error('The layer decoder did not start')); };
  return new Map(names.map(name => {
    const layer = new Promise((resolve, reject) => waiting.set(name, {resolve, reject}));
    layer.catch(() => {}); // An early failure is rethrown through the normal loading screen.
    return [name, layer];
  }));
}

const params = new URLSearchParams(location.search);
const view = new URLSearchParams(location.hash.slice(1)).get('view');
let early = view ? /^\w+$/.test(view) && load(['views/'+view]) : !params.get('model') && params.get('rig') !== 'legacy' && !params.has('parts') && location.protocol !== 'file:' && load(files);

// A promise of decoded meshes for each named layer. `ids` limits a partial atlas to some structures.
export function readLayers(names, ids) {
  const started = early;
  early = null;
  return started && names.every(name => started.has(name)) ? started : load(names, ids);
}
