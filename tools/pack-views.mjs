// node tools/pack-views.mjs   write models/views/<id>.glb.gz, the small models behind patient links
// Copies the structures of each ready-made view from the shipped layers, both sides, on the same grid.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { filterLayer } from '../js/atlas-format.js';

const root=fileURLToPath(new URL('..',import.meta.url)), read=file=>JSON.parse(readFileSync(join(root,file)));
export const views=read('data/views.json');
export function packViews() {
  const entries=[...readdirSync(join(root,'data')).filter(f=>/^(skin|skeleton|muscles|organs|vessels|nervous)/.test(f)).flatMap(f=>read('data/'+f)), ...read('models/catalog.json')];
  const children=Map.groupBy(entries,d=>d.parent);
  const family=id=>[id,...(children.get(id)??[]).flatMap(d=>family(d.id))];
  const layers=['muscles','organs','circulation','nerves','skeleton'].map(l=>gunzipSync(readFileSync(join(root,'models',l+'.glb.gz'))));
  return views.map(v=>{
    const ids=new Set([...v.show,...v.context].flatMap(family));
    return {id:v.id, bytes:gzipSync(filterLayer(layers,e=>ids.has(e.id)),{level:9})};
  });
}
if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const folder=join(root,'models','views');
  mkdirSync(folder,{recursive:true});
  for (const f of readdirSync(folder)) if (!views.some(v=>v.id+'.glb.gz'===f)) rmSync(join(folder,f));
  for (const {id,bytes} of packViews()) {
    writeFileSync(join(folder,id+'.glb.gz'),bytes);
    console.log(id,Math.round(bytes.length/1024)+' KiB');
  }
}
