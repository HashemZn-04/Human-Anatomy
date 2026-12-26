// node tools/atlas-export.mjs <folder>   write every layer as a standard .glb for other tools
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { decodeLayer, toGLB } from '../js/atlas-format.js';

const folder=process.argv[2], models=fileURLToPath(new URL('../models/',import.meta.url));
if(!folder)throw Error('Name a folder for the .glb files');
mkdirSync(folder,{recursive:true});
for(const file of readdirSync(models).filter(f=>f.endsWith('.glb.gz'))){
  const path=join(folder,file.slice(0,-3));
  writeFileSync(path,toGLB(decodeLayer(gunzipSync(readFileSync(join(models,file))))));
  console.log(path);
}
