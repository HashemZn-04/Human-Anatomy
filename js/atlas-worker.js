// Downloads and decodes layers away from the main thread, which is busy starting the 3D view.
import { decodeLayer } from './atlas-format.js';

// Inspect the first chunk because some static hosts decode .gz automatically.
// Start inflating while the rest arrives, without buffering a separate Blob.
async function layerBuffer(response) {
  if(!response.body)throw Error('Empty atlas layer');
  const stream=response.body, reader=stream.getReader();
  const {value:first}=await reader.read();
  reader.releaseLock();
  if(!first)throw Error('Empty atlas layer');
  const body=stream.pipeThrough(new TransformStream({start(c){c.enqueue(first);}}));
  return new Response(first[0]===31 ? body.pipeThrough(new DecompressionStream('gzip')) : body).arrayBuffer();
}

async function load(name, ids) {
  const res = await fetch(new URL('../models/'+name+'.glb.gz', import.meta.url));
  if (!res.ok) throw Error(name+' returned '+res.status);
  return decodeLayer(await layerBuffer(res), ids && (({id}) => ids.includes(id)));
}

const {names, ids} = JSON.parse(self.name);
for (const name of names) load(name, ids).then(
  meshes => postMessage({name, meshes}, meshes.flatMap(m => Object.values(m).filter(ArrayBuffer.isView).map(a => a.buffer))),
  error => postMessage({name, error:error.message}));
