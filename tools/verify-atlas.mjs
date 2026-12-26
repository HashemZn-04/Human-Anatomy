// Static QA for the actual files served to the browser (Node 22.15+).
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import * as THREE from '../vendor/three.module.js';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
registerHooks({resolve(specifier,ctx,next){
  if(specifier==='three')return {url:new URL('../vendor/three.module.js',import.meta.url).href,shortCircuit:true};
  return next(specifier,ctx);
}});
const { MeshBVH }=await import('../vendor/bvh.module.js');
const files=['skin','muscles','organs','circulation','nerves','skeleton'];
const read=p=>JSON.parse(readFileSync(p));
const rows=[...read('models/catalog.json'),...readdirSync('data').filter(f=>f.endsWith('.json') && f!=='brain-research.json').flatMap(f=>read('data/'+f))];
const db=new Map(rows.map(d=>[d.id,d]));
const counts=read('models/coverage.json');
const sides=new Map(), all=new Set(),schematics=new Set(), over=[], tissues=new Map();
let triangles=0,surfaces=0,checked=0,skin;
const p=new THREE.Vector3(),ray=new THREE.Ray(p,new THREE.Vector3(.043,.018,1).normalize());
function outside(g,key){
  const pos=g.attributes.position;
  let at, outside=0,max=0,total=0;
  for(let i=0;i<pos.count;i+=process.argv.includes('--all')?1:Math.max(1,Math.floor(pos.count/80))){
    total++;checked++;
    p.fromBufferAttribute(pos,i);
    const hit=skin.raycastFirst(ray,THREE.DoubleSide);
    if(hit && hit.face.normal.dot(ray.direction)>0)continue;
    const result=skin.closestPointToPoint(p);
    if(result.distance>.0015){outside++;if(result.distance>max)at=p.toArray().map(x=>Math.round(x*1000));max=Math.max(max,result.distance);}
  }
  if(outside)over.push({name:key,at,percent:Math.round(100*outside/total),mm:+(max*1000).toFixed(1)});
}
for (const [i,file] of files.entries()){
  const b=gunzipSync(readFileSync('models/'+file+'.glb.gz'));
  assert.equal(b.readUInt32LE(8),b.length);
  const end=20+b.readUInt32LE(12), m=JSON.parse(b.toString('utf8',20,end));
  function array(j){
    const a=m.accessors[j],v=m.bufferViews[a.bufferView],C=({5126:Float32Array,5125:Uint32Array,5123:Uint16Array})[a.componentType];
    return new C(b.buffer,b.byteOffset+end+8+v.byteOffset,v.byteLength/C.BYTES_PER_ELEMENT);
  }
  for(const node of m.nodes){
    const {id,side,source,tissue}=node.extras, d=db.get(id);
    assert.equal(d?.layer,i+1,id);
    if(i===1)assert.ok([1,2,3].includes(d.depth),'depth '+id);
    if(!sides.has(id))sides.set(id,new Set());
    sides.get(id).add(side);
    for(let entry=d;entry;entry=db.get(entry.parent))all.add(entry.id);
    if(source==='schematic')schematics.add(id);
    const prim=m.meshes[node.mesh].primitives[0],pos=array(prim.attributes.POSITION),normal=array(prim.attributes.NORMAL),ix=array(prim.indices);
    assert.ok(pos.length===normal.length && pos.length && ix.length && ix.length%3===0,id);
    assert.ok(pos.every(Number.isFinite)&&normal.every(Number.isFinite)&&ix.every(k=>3*k<pos.length),id);
    triangles+=ix.length/3;surfaces++;
    tissues.set(tissue,1+(tissues.get(tissue)||0));
    if(process.argv.includes('--fit')){
      const geo=new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(pos,3)).setIndex(new THREE.BufferAttribute(ix,1));
      if(!i)skin=new MeshBVH(geo);
      else outside(geo,node.name);
    }
  }
}
for(const id of ['tibial_sesamoid','fibular_sesamoid','levator_costae_brevis_12','spinal_ganglion_c2','anterior_root_of_spinal_nerve_l2','posterior_root_of_spinal_nerve_t12','calcaneal_tendon','quadriceps_tendon','pes_anserinus','proximal_hamstring_tendon','ulnar_nerve','radial_nerve','sciatic_nerve','phrenic_nerve','femoral_nerve','first_lumbrical_hand','fourth_lumbrical_foot','biceps_brachii_long_head','anterior_cruciate_ligament','first_dorsal_interosseous_hand']){
  assert.deepEqual(sides.get(id),new Set(['L','R']),id);
}
for(const id of ['heart','lungs','brainstem','cranial_nerves','brachial_plexus','spinal_cord','rotator_cuff','intercostal_nerves','costal_cartilages','trapezius','pectoralis_major','hamstrings'])assert.ok(all.has(id),id);
assert.equal(triangles,counts.triangles);
assert.equal(surfaces,counts.surfaces);
assert.equal(sides.size,counts.namedTargets);
assert.equal(all.size,counts.selectableWithGroups);
for(const [t,n] of tissues)assert.equal(counts.tissues[t].surfaces,n);
console.log({surfaces,triangles,named:sides.size,groups:all.size-sides.size,schematics:schematics.size,unavailable:db.size-all.size});
assert.equal(schematics.size,counts.schematicTargets);
assert.deepEqual([...schematics].sort(),counts.schematicIds);
const missing=[...db.keys()].filter(id=>!all.has(id)&&!rows.some(d=>d.parent===id));
assert.deepEqual(Object.values(counts.missingByPart).flat().sort(),missing.sort());
const {connections}=await import('../js/connections.js');
for(const [id,links] of connections){
  assert.ok(all.has(id),id);
  for(const other of links){
    assert.ok(connections.get(other)?.includes(id),other);
    assert.deepEqual([db.get(id).layer,db.get(other).layer].sort(),[2,5],id);
  }
}
// Each pair must agree with the muscle's written innervation. These nerves go by another name there.
const spoken={
  anterior_division_of_mandibular_nerve:/anterior trunk of the mandibular/, mandibular_nerve:/CN V3/, vagus_nerve:/CN X\b/,
  external_branch_of_superior_laryngeal_nerve:/External branch of the superior laryngeal/, deep_branch_of_radial_nerve:/radial/,
  superior_subscapular_nerve:/Upper .*subscapular/, inferior_subscapular_nerve:/lower subscapular/i,
  lateral_pectoral_nerve:/lateral .*pectoral nerve/, medial_pectoral_nerve:/medial .*pectoral nerve/,
};
let written=0;
const disagree=[];
for(const [nerve,muscles] of connections)if(db.get(nerve).layer===5)for(const id of muscles){
  let d=db.get(id);
  while(d&&!d.facts?.Innervation&&!/nerve/.test(d.function??''))d=db.get(d.parent);
  if(!d)continue;
  written++;
  const text=d.facts?.Innervation??d.function, name=db.get(nerve).name.replace(/ \(.*| nerves?( \d+| of forearm)?$/g,'');
  if(!((spoken[nerve]??(/^intercostal/.test(nerve)?/intercostal|thoracoabdominal/i:undefined))?.test(text)??text.toLowerCase().includes(name.toLowerCase())))disagree.push(id+' does not mention '+name+': '+text);
}
assert.deepEqual(disagree,[],'Motor links and written innervation disagree');
console.log('Motor relationships:',[...connections.values()].flat().length/2,'of which',written,'match a written innervation');
if(skin){
  console.log('Vertices checked:',checked,'Surfaces with points over 1.5 mm outside skin:',over.length,over.sort((a,b)=>b.mm-a.mm).slice(0,25));
  assert.equal(over.length,0,'Skin containment failed');
}
