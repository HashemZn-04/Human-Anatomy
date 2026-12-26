// Write one layer and prove that it reads back: exact indices, every vertex on the shared grid.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { encodeLayer, decodeLayer } from '../js/atlas-format.js';

export function pack(file, parts, grid) {
  const list=parts.map(({id,side,tissue,geo,source,originalName,grain})=>{
    const {position,normal,fiber,axis,blend,shade}=geo.attributes, junction=['tendon','muscle','abdominalSheet'].includes(tissue);
    return {name:id+(side?'_'+side:''), extras:{id,side,tissue,source,originalName,...(grain&&{grain})}, index:geo.index.array,
      attributes:{position,normal,axis,shade,...(junction&&{blend,fiber})}};
  });
  const raw=encodeLayer(list,grid), meshes=decodeLayer(raw);
  assert.equal(meshes.length,list.length);
  for(const [k,m] of meshes.entries()){
    const {index,attributes:{position:p,normal:n}}=list[k];
    assert.equal(m.index.length,index.length,m.name);
    for(let i=0;i<index.length;i++){
      const a=index[i], b=m.index[i];
      let dot=0;
      for(let c=0;c<3;c++){
        // A decoded position depends only on the source position, so shared borders stay shared.
        const v=grid.origin[c]+Math.round((p.getComponent(a,c)-grid.origin[c])/grid.step[c])*grid.step[c];
        assert.ok(m.position[3*b+c]===Math.fround(v),m.name+' moved a vertex');
        dot+=n.getComponent(a,c)*m.normal[4*b+c]/127;
      }
      assert.ok(dot>.99,m.name+' turned a normal: '+dot);
    }
  }
  const zipped=gzipSync(raw,{level:9});
  writeFileSync('models/'+file+'.glb.gz',zipped);
  console.log(file, meshes.length, new Set(parts.map(e=>e.id)).size, Math.round(zipped.length/1024)+' KiB');
  return zipped.length;
}
