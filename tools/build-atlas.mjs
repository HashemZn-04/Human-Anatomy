import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { sources } from './atlas-source.mjs';
import { prepare, nerveSurface, grainOf } from './atlas-geometry.mjs';
import { pack } from './atlas-pack.mjs';
import { gridOf } from '../js/atlas-format.js';
import { identify,tissueOf,layerOf,groups,parentOf } from './atlas-labels.mjs';
import { supplements } from './atlas-supplements.mjs';
import { layNerves } from './atlas-nerves.mjs';

const data=new Map();
for(const file of readdirSync('data').filter(f=>f.endsWith('.json') && !['brain-research.json','views.json','routes.json'].includes(f))){
  for(const entry of JSON.parse(readFileSync('data/'+file)))data.set(entry.id,{...entry,part:file.slice(0,-5)});
}
const extra=new Map(), mapped=new Map(), parts=[];
const layers=['','skin','muscles','organs','circulation','nerves','skeleton'];
const kind=part=>({muscles:2,organs:3,vessels:4,nervous:5,skeleton:6})[part.split('-')[0]];
for(const [id,[name,part,parent]] of Object.entries(groups))extra.set(id,{id,name,part,layer:kind(part),parent});
const entry=id=>data.get(id)||extra.get(id);
function partOf({geo,id,layer,tissue}) {
  const {min,max}=geo.boundingBox,x=Math.abs((min.x+max.x)/2),y=(min.y+max.y)/2;
  if(layer===1)return 'skin';
  if(layer===2){
    if(/intercostal|diaphragm|abdom|oblique$|pectoral|levator_ani|coccygeus|transversus_thoracis|pyramidalis|inguinal|anal_sphincter|linea_alba|transversalis/.test(id))return 'muscles-trunk';
    if(/spinales|thoracolumbar|intertransvers|interspinous|supraspinous|ligamenta_flava|longitudinal_ligament|intertransverse/.test(id))return 'muscles-back';
    if(y>1.51)return 'muscles-head';
    if(y>1.42&&x<.08)return 'muscles-neck';
    if(x>.18||/clavicula|humeral|glenoid|acromial|scapular|conoid_ligament|trapezoid_ligament/.test(id))return y<.90?'muscles-hand':'muscles-upper-limb';
    if(y>1.01)return 'muscles-trunk';
    return y>.43?'muscles-hip-thigh':'muscles-leg-foot';
  }
  if(layer===3)return y>1.43?'organs-head-neck':y>1.20?'organs-thorax':y>.94?'organs-abdomen':'organs-pelvis';
  if(layer===4)return y<.82||x>.18||/brachial|axillary|circumflex_humeral|femoral|subscapular|deep_artery_of_arm/.test(id)?'vessels-limbs':y>1.18?'vessels-head-thorax':'vessels-abdomen-pelvis';
  if(layer===5){
    if(/nerve_to_obturator|inferior_gluteal/.test(id))return 'nervous-spinal-lower';
    if(/occipital_nerve|^ansa_cervicalis/.test(id))return 'nervous-spinal-upper';
    if(['brain','cord'].includes(tissue)||id==='cauda_equina')return 'nervous-brain';
    if(/laryngeal|sympathetic|chorda_tympani/.test(id)||y>1.5)return 'nervous-cranial-autonomic';
    return /femoral|sural|fibular|sciatic|ilioinguinal|iliohypogastric|obturator|gluteal|piriformis/.test(id)||y<.7||y<1.05&&x<.17?'nervous-spinal-lower':'nervous-spinal-upper';
  }
  return y>1.48?'skeleton-skull':y<.94?'skeleton-lower-limb':'skeleton-axial';
}
function depth(id,tissue) {
  if(tissue==='fascia'||tissue==='aponeurosis')return 1;
  if(tissue==='ligament'||tissue==='sheath'||id.startsWith('levator_costae_brevis_'))return 3;
  if(/deep|profundus|interosse|quadratus|innermost|interspinales|intertransvers|^transversus|^supinator|^popliteus|^subclavius|^flexor_hallucis_longus|^tibialis_posterior|^diaphragm/.test(id))return 3;
  if(/extensor_digitorum$|extensor_carpi|extensor_digiti_minimi|pectoralis_major|deltoid|trapezius|^external_|gastrocnemius|calcaneal/.test(id))return 1;
  return 2;
}
// A structure's own id, then every group it belongs to.
const lineage=e=>{
  const out=[];
  for(let p=identify({...e,zone:'body'},data).id;p&&!out.includes(p);p=data.get(p)?.parent??parentOf(p,'muscle'))out.push(p);
  return out;
};
const entries=await sources(), everything=[...entries,...supplements(entries)];
layNerves(everything,lineage);
for(const src of everything){
  for (const e of prepare(src)){
    let {id,name}=identify(e,data);
    const tissue=tissueOf(e,id), layer=layerOf[tissue];
    let parent=parentOf(id,tissue);
    if(tissue==='brain'&&!parent)parent='brain';
    if(e.zone==='attachment'){
      parent=id;
      name=(entry(id)?.name||name)+(tissue==='abdominalSheet'?' · aponeurosis':' · tendinous portion');
      id+='_tendon_surface';
    }
    if(!layer)throw Error('No tissue for '+id);
    if(!entry(id)){
      const part=entry(parent)?.part||partOf({...e,id,tissue,layer});
      const record={id,name,part,layer,parent};
      if(layer===2)record.depth=entry(parent)?.depth||depth(id,tissue);
      if(e.zone==='attachment')record.aliases=[name.split(' ·')[0]+' tendon'];
      if(tissue==='root' && /^[CTL]\d+ /.test(name)){
        record.inferredLevel=true;
        record.aliases=[name.replace('anterior','ventral').replace('posterior','dorsal').replace('dorsal root ganglion','spinal ganglion')];
        if(name.startsWith('L'))record.part='nervous-spinal-lower';
      }
      if(/ nerve \([IVX]+\)$/.test(name))record.aliases=['CN '+name.match(/\(([IVX]+)\)/)[1],name.split(' (')[0]];
      if(e.source==='schematic')record.schematic=true;
      if(id==='superficial_fibular_nerve'||id==='deep_fibular_nerve')record.aliases=[name.replace('fibular','peroneal')];
      if(id==='subcostal_nerve')record.aliases=['T12 subcostal nerve'];
      if(id==='ilioinguinal_nerve')record.aliases=['Ilioinguinal nerve'];
      extra.set(id,record);
    }
    if(entry(id).layer!==layer)throw Error('Layer mismatch '+id+' '+layer+' '+entry(id).layer);
    const side=id.endsWith('_lobe_of_left_lung')?'L':id.endsWith('_lobe_of_right_lung')?'R':id==='cricopharyngeus'?null:e.baseName==='Lateral temporomandibular ligament'?(e.side==='L'?'R':'L'):e.side;
    const source=e.source||(['coverings','skin'].includes(e.layer)?'lab':'live');
    if(extra.has(id)&&side)extra.get(id).sided=true;
    if(['nerve','root','autonomic'].includes(tissue))e.geo=nerveSurface(e.geo,!src.laid);
    const item={id,side,tissue,layer,source,originalName:e.originalName,geo:e.geo};
    if(['tendon','ligament','aponeurosis','abdominalSheet'].includes(tissue))item.grain=grainOf(e.geo.attributes.position);
    parts.push(item);
    if(!mapped.has(id))mapped.set(id,new Set());
    mapped.get(id).add(e.baseName);
  }
}
for(const d of extra.values()){
  if(d.parent&&!entry(d.parent))throw Error('Missing parent '+d.id+' '+d.parent);
  if(d.parent && d.layer!==entry(d.parent).layer)throw Error('Cross-layer hierarchy '+d.id);
}
const all=[...data.values(),...extra.values()];
const present=new Set(mapped.keys());
for(const id of mapped.keys()){
  const visited=new Set();
  for(let p=entry(id)?.parent;p;p=entry(p)?.parent){
    if(visited.has(p))throw Error('Cycle '+p);
    present.add(p);visited.add(p);
  }
}
const missing=data.values().filter(d=>!present.has(d.id)&&!all.some(n=>n.parent===d.id)).toArray();
const report={
  sourceMeshes:entries.length, schematicTargets:new Set(parts.filter(e=>e.source==='schematic').map(e=>e.id)).size, surfaces:parts.length, namedTargets:mapped.size, selectableWithGroups:present.size,
  triangles:parts.reduce((n,e)=>n+e.geo.index.count/3,0),
  tissues:Object.fromEntries(Object.entries(Object.groupBy(parts,e=>e.tissue)).map(([t,list])=>[t,{surfaces:list.length,targets:new Set(list.map(e=>e.id)).size}])),
  schematicIds:[...new Set(parts.filter(e=>e.source==='schematic').map(e=>e.id))].sort(),
  missingByPart:Object.fromEntries(Object.entries(Object.groupBy(missing,d=>d.part)).map(([k,v])=>[k,v.map(d=>d.id)]))
};
console.log(JSON.stringify(report));
console.log('Merged names:',[...mapped].filter(([,s])=>s.size>1).map(([k,s])=>[k,...s]));
if(!process.argv.includes('--check')){
  const grid=gridOf(parts.map(e=>e.geo.boundingBox));
  const size=[1,2,3,4,5,6].reduce((sum,n)=>sum+pack(layers[n],parts.filter(e=>e.layer===n),grid),0);
  console.log('Total',(size/1e6).toFixed(2)+' MB');
  writeFileSync('models/catalog.json',JSON.stringify([...extra.values()],null,1)+'\n');
  writeFileSync('models/coverage.json',JSON.stringify(report,null,2)+'\n');
  execFileSync(process.execPath,['tools/pack-views.mjs'],{stdio:'inherit'}); // the light models follow the layers
}
