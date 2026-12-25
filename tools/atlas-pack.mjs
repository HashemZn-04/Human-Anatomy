// Produce independent, portable, gzip-compressed glTF 2.0 layers. No runtime CDN or mesh decoders required.
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

export function pack(name, parts) {
  const bin=[], nodes=[], meshes=[], accessors=[], bufferViews=[];
  let offset=0;
  function add(array,type,componentType,extra={}){
    const data=Buffer.from(array.buffer,array.byteOffset,array.byteLength);
    const padding=(4-data.length%4)%4;
    bin.push(data,Buffer.alloc(padding));
    const bufferView=bufferViews.push({buffer:0,byteOffset:offset,byteLength:data.length})-1;
    offset+=data.length+padding;
    return accessors.push({bufferView,componentType,type,count:array.length/(type==='SCALAR'?1:3),...extra})-1;
  }
  for(const {id,side,tissue,geo,source,originalName} of parts){
    const {position,normal,fiber,shade,blend}=geo.attributes;
    const {min,max}=geo.boundingBox;
    const attributes={
      POSITION:add(position.array,'VEC3',5126,{min:min.toArray(),max:max.toArray()}),
      NORMAL:add(normal.array,'VEC3',5126)
    };
    if (fiber && tissue==='muscle') attributes._FIBER=add(fiber.array,'VEC3',5126);
    if(blend && ['tendon','muscle','abdominalSheet'].includes(tissue))attributes._BLEND=add(Uint8Array.from(blend.array,s=>Math.round(s*255)),'SCALAR',5121,{normalized:true});
    if(shade)attributes._SHADE=add(Uint8Array.from(shade.array,s=>Math.round(s*255)),'SCALAR',5121,{normalized:true});
    const ix=geo.index.array;
    const indices=add(ix,'SCALAR',ix instanceof Uint32Array?5125:5123);
    const mesh=meshes.push({primitives:[{attributes,indices}]})-1;
    nodes.push({mesh,name:id+(side?'_'+side:''),extras:{id,side,tissue,source,originalName}});
  }
  const gltf={asset:{version:'2.0',generator:'Human Anatomy Explorer',copyright:'Z-Anatomy, BodyParts3D, Live Anatomy Atlas and contributors. CC BY-SA 4.0. See models/CREDITS.md.'},
    scene:0,scenes:[{nodes:nodes.map((_,i)=>i)}],nodes,meshes,accessors,bufferViews,buffers:[{byteLength:offset}]};
  const json=Buffer.from(JSON.stringify(gltf)), padded=Buffer.alloc(Math.ceil(json.length/4)*4,32);
  json.copy(padded);
  const header=Buffer.from(new Uint32Array([0x46546c67,2,28+padded.length+offset,padded.length,0x4e4f534a]).buffer);
  const chunk=Buffer.from(new Uint32Array([offset,0x004e4942]).buffer);
  const file=gzipSync(Buffer.concat([header,padded,chunk,...bin]),{level:6});
  writeFileSync('models/'+name+'.glb.gz',file);
  console.log(name, nodes.length, new Set(parts.map(e=>e.id)).size, Math.round(file.length/1024)+' KiB');
}
