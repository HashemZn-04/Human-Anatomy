// This small entry point can start streaming the six layers while the browser
// links Three.js, prepares lighting and indexes the regional knowledge files.
// Standalone models, the legacy viewer and partial atlases skip the eager work.
export const files = ['skin','muscles','organs','circulation','nerves','skeleton'];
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

async function download(file) {
  const res = await fetch('models/'+file+'.glb.gz');
  if (!res.ok) throw Error(file+' returned '+res.status);
  return layerBuffer(res);
}

const pending = new Map();
const params = new URLSearchParams(location.search);
if (!params.get('model') && params.get('rig') !== 'legacy' && !params.has('parts') && location.protocol !== 'file:') {
  for (const file of files) {
    // Capture early failures and rethrow through the normal loading screen.
    pending.set(file, download(file).catch(error => ({error})));
  }
}
export async function readLayer(file) {
  const stream = pending.get(file);
  pending.delete(file);
  if (!stream) return download(file);
  const result = await stream;
  if (result.error) throw result.error;
  return result;
}
