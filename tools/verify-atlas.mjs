// Static QA for the actual files served to the browser (Node 22.15+).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import * as THREE from '../vendor/three.module.js';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const { MeshBVH, Solid }=await import('./atlas-solid.mjs');
const { decodeLayer }=await import('../js/atlas-format.js');
const files=['skin','muscles','organs','circulation','nerves','skeleton'];
const read=p=>JSON.parse(readFileSync(p));
const rows=[...read('models/catalog.json'),...readdirSync('data').filter(f=>f.endsWith('.json') && !['brain-research.json','views.json','routes.json'].includes(f)).flatMap(f=>read('data/'+f))];
const db=new Map(rows.map(d=>[d.id,d]));
const counts=read('models/coverage.json');
const sides=new Map(), all=new Set(),schematics=new Set(), drawn=[], solids=[], over=[], tissues=new Map();
let triangles=0,surfaces=0,checked=0,size=0,skin;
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
  const bytes=readFileSync('models/'+file+'.glb.gz');
  size+=bytes.length;
  for(const {name,extras,position:pos,normal,axis,index:ix} of decodeLayer(gunzipSync(bytes))){
    const {id,side,source,tissue}=extras, d=db.get(id);
    assert.equal(d?.layer,i+1,id);
    if(i===1)assert.ok([1,2,3].includes(d.depth),'depth '+id);
    if(!sides.has(id))sides.set(id,new Set());
    sides.get(id).add(side);
    for(let entry=d;entry;entry=db.get(entry.parent))all.add(entry.id);
    if(source==='schematic')schematics.add(id);
    assert.equal(!!axis,['nerve','root','autonomic'].includes(tissue),id+' nerve axis');
    assert.ok(pos.length/3===normal.length/4 && pos.length && ix.length && ix.length%3===0,id);
    assert.ok(pos.every(Number.isFinite)&&ix.every(k=>3*k<pos.length),id);
    triangles+=ix.length/3;surfaces++;
    tissues.set(tissue,1+(tissues.get(tissue)||0));
    const geo=new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(pos,3)).setIndex(new THREE.BufferAttribute(ix,1));
    if(axis){if(source==='schematic')drawn.push({id,side,name,geo});}
    else if(i&&source!=='schematic'&&!['fascia','aponeurosis','sheath','abdominalSheet'].includes(tissue))solids.push({id,side,name,solid:new Solid(geo)});
    if(process.argv.includes('--fit')){
      if(!i)skin=new MeshBVH(geo);
      else outside(geo,name);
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
assert.ok(size<18e6,'The layers total '+(size/1e6).toFixed(2)+' MB. The limit is 18 MB');
console.log({megabytes:+(size/1e6).toFixed(2),surfaces,triangles,named:sides.size,groups:all.size-sides.size,schematics:schematics.size,unavailable:db.size-all.size});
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
// An estimated nerve may not cut through anything it does not supply or, in life, pass through.
const pierced={greater_occipital_nerve:['trapezius','spinalis_capitis'],lateral_cord_of_brachial_plexus:['coracobrachialis','biceps_brachii'],supraclavicular_nerves:['platysma'],transverse_cervical_nerve:['platysma']};
const cuts=[];
for(const {id,side,name,geo} of drawn){
  const related=new Set([...(connections.get(id)??[]),...(pierced[id]??[])]);
  geo.computeBoundingBox();
  for(const other of solids){
    if(side&&other.side&&side!==other.side||!other.solid.box.intersectsBox(geo.boundingBox))continue;
    let d=db.get(other.id);
    while(d&&!related.has(d.id))d=db.get(d.parent);
    if(d)continue;
    let worst=0;
    for(let i=0;i<geo.attributes.position.count;i++)if(other.solid.box.containsPoint(p.fromBufferAttribute(geo.attributes.position,i)))worst=Math.max(worst,other.solid.probe(p).depth);
    if(worst>.002)cuts.push(name+' runs '+(worst*1000).toFixed(1)+' mm inside '+other.name);
  }
}
assert.ok(drawn.length);
assert.deepEqual(cuts,[],'Estimated nerves cut through other structures');
// Each pair must agree with the muscle's written innervation. These nerves go by another name there.
const spoken={
  anterior_division_of_mandibular_nerve:/anterior trunk of the mandibular/, mandibular_nerve:/CN V3/, vagus_nerve:/CN X\b/,
  external_branch_of_superior_laryngeal_nerve:/External branch of the superior laryngeal/, deep_branch_of_radial_nerve:/radial/,
  superior_subscapular_nerve:/Upper .*subscapular/, inferior_subscapular_nerve:/lower subscapular/i,
  lateral_pectoral_nerve:/lateral .*pectoral nerve/i, medial_pectoral_nerve:/medial .*pectoral nerve/i,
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
