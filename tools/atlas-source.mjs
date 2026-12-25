// Build-time only. Read the two pinned, CC BY-SA atlas exports without relying on Blender.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from '../vendor/three.module.js';
import createDraco from '../vendor/addons/libs/draco/gltf/draco_wasm_wrapper.js';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const live = 'https://raw.githubusercontent.com/musi27/live-anatomy-atlas/b1b1a6c8ee0d65a6cf433b65c65514725554f11a/public/models/';
const lab = 'https://raw.githubusercontent.com/Liyucheng1997/242_lab-human-anatomy/f81491d245a069fe49882a1770d5bb7342c120c7/public/models/';
const D = await createDraco({ wasmBinary: readFileSync('vendor/addons/libs/draco/gltf/draco_decoder.wasm') });
const decoder = new D.Decoder();

async function readSource(file, url) {
  if (!existsSync(file)) {
    const res = await fetch(url + '.glb');
    if (!res.ok) throw Error(res.status + ' ' + url);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  const bytes = readFileSync(file), end = 20 + bytes.readUInt32LE(12);
  const { nodes, meshes, bufferViews } = JSON.parse(bytes.toString('utf8', 20, end));
  return nodes.map(n => {
    const { attributes, bufferView } = meshes[n.mesh].primitives[0].extensions.KHR_draco_mesh_compression;
    const view = bufferViews[bufferView], start = end + 8 + (view.byteOffset ?? 0);
    const mesh = new D.Mesh(), buffer = new D.DecoderBuffer();
    buffer.Init(bytes.subarray(start, start + view.byteLength), view.byteLength);
    const status = decoder.DecodeBufferToMesh(buffer, mesh);
    if (!status.ok()) throw Error(n.name + ' ' + status.error_msg());
    const geo = new THREE.BufferGeometry();
    for (const [key, name] of Object.entries({ POSITION:'position', NORMAL:'normal', TEXCOORD_0:'uv', _AUX:'aux', _FIB:'fib' })) {
      if (!(key in attributes)) continue;
      const a = decoder.GetAttributeByUniqueId(mesh, attributes[key]), size = a.num_components();
      const length = mesh.num_points() * size * 4, ptr = D._malloc(length);
      decoder.GetAttributeDataArrayForAllPoints(mesh, a, D.DT_FLOAT32, length, ptr);
      geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(D.HEAPF32.buffer, ptr, length / 4).slice(), size));
      D._free(ptr);
    }
    const count = mesh.num_faces() * 3, ptr = D._malloc(count * 4);
    decoder.GetTrianglesUInt32Array(mesh, count * 4, ptr);
    const ix = new Uint32Array(D.HEAPU32.buffer, ptr, count).slice();
    D._free(ptr);
    D.destroy(mesh);
    D.destroy(buffer);

    const transform = new THREE.Matrix4().compose(
      new THREE.Vector3(...(n.translation || [])), new THREE.Quaternion(...(n.rotation || [])), new THREE.Vector3(...(n.scale || [1,1,1]))
    );
    if (transform.determinant() < 0) for (let i = 0; i < ix.length; i += 3) [ix[i],ix[i+1]] = [ix[i+1],ix[i]];
    geo.setIndex(new THREE.BufferAttribute(ix, 1)).applyMatrix4(transform);
    geo.computeBoundingBox();
    return { ...n.extras, raw:n.name, geo };
  });
}

export async function sources() {
  const cache=join(tmpdir(),'human-anatomy-b1b1a6c8-f81491d2');
  mkdirSync(cache,{recursive:true});
  mkdirSync('models',{recursive:true});
  const entries = [];
  for (const layer of ['muscles','ligaments','bones','nerves','arteries','veins','lymphatics','organs']) {
    const files = ['body-rest/' + layer + '.outer', 'body-rest/' + layer + '.deep'];
    if (layer !== 'organs') files.push('upper-limb-left/' + layer);
    for (const f of files) entries.push(...await readSource(join(cache,f.split('/')[1]+'.glb'), live + f));
  }
  // One source node has a corrupt transform placing it 3.3 metres in front of the face.
  const left=entries.find(e=>e.originalName==='Ciliary body-curve.l');
  left.geo=entries.find(e=>e.originalName==='Ciliary body-curve.r').geo.clone().scale(-1,1,1);
  left.geo.computeBoundingBox();
  left.originalName='Ciliary body-curve.r (reflected to left)';
  // Some paired source objects carry inward-facing normals. Correct before UV splitting,
  // when each complete surface still has a meaningful signed volume.
  for(const {geo,layer} of entries){
    if(!['nerves','arteries','veins','muscles'].includes(layer)&&geo!==left.geo)continue;
    const {position,normal}=geo.attributes,ix=geo.index.array;
    const a=new THREE.Vector3(),b=a.clone(),c=a.clone(),o=geo.boundingBox.getCenter(a.clone());
    let volume=0;
    for(let i=0;i<ix.length;i+=3){
      a.fromBufferAttribute(position,ix[i]).sub(o);
      b.fromBufferAttribute(position,ix[i+1]).sub(o);
      c.fromBufferAttribute(position,ix[i+2]).sub(o);
      volume+=a.dot(b.cross(c));
    }
    if(volume<0){
      for(let i=0;i<ix.length;i+=3)[ix[i],ix[i+1]]=[ix[i+1],ix[i]];
      if(geo!==left.geo)for(let i=0;i<normal.array.length;i++)normal.array[i]*=-1;
    }
  }
  const muscleRef = await readSource(join(cache,'muscular.glb'), lab + 'muscular');
  const refs = new Map(muscleRef.map(item => [item.raw.replace(/\.001$/, ''), item]));
  for (const e of entries) {
    e.side = {left:'L',right:'R'}[e.side] || null;
    e.ref = refs.get(e.originalName);
    if (!e.side && /^(Iliocostalis colli muscle|Cochlear nerve|Common plantar digital branches of medial plantar nerve|Ulnopisiform ligament)$/.test(e.baseName)) {
      e.side = e.geo.boundingBox.getCenter(new THREE.Vector3()).x > 0 ? 'L' : 'R';
    }
  }
  for (const [name, item] of refs) {
    if (!/^(Fascia|Ligament|Tendon)$/.test(item.a) || !/fascia|intermuscular septum|epicranial aponeurosis|superficial transverse meta/i.test(name)) continue;
    if (entries.some(e => e.originalName === name)) continue;
    entries.push({originalName:name, baseName:name.replace(/\.[lr]$/, ''), side:name.match(/\.([lr])$/)?.[1].toUpperCase() || null, layer:'coverings', geo:item.geo});
  }
  const [skin] = await readSource(join(cache,'skin.glb'), lab + 'skin');
  entries.push({originalName:'Skin', baseName:'Skin', side:null, layer:'skin', geo:skin.geo});
  return entries;
}
