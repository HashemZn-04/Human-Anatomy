// The source nerves are chains of straight pieces up to 25 mm long, equally thick to a blunt end,
// and nobody fitted them to the muscles. This finds the centre line of every tube, so that each
// nerve can be laid where it runs in life and drawn again as a smooth, tapering cord.
import * as THREE from '../vendor/three.module.js';
import { Solid, MeshBVH } from './atlas-solid.mjs';
import { connections } from '../js/connections.js';

const STEP=.0025;
// Cut every tube of a mesh across its length. Returns paths of {p, r}: centre and radius.
// A path that starts at a fork inside the mesh carries `from`, the path it leaves.
export function centreLines(geo,step=STEP){
  const pos=geo.attributes.position, ix=geo.index.array, ids=[], keys=new Map(), at=[];
  for(let i=0;i<pos.count;i++){
    const v=new THREE.Vector3().fromBufferAttribute(pos,i), k=v.toArray().map(x=>Math.round(x*1e6)).join();
    if(!keys.has(k)){keys.set(k,at.length);at.push(v);}
    ids.push(keys.get(k));
  }
  const faces=[], near=at.map(()=>new Map()), edges=new Map();
  for(let i=0;i<ix.length;i+=3){
    const f=[ids[ix[i]],ids[ix[i+1]],ids[ix[i+2]]];
    if(new Set(f).size<3)continue;
    for(let j=0;j<3;j++){
      const a=f[j],b=f[(j+1)%3],d=at[a].distanceTo(at[b]),k=Math.min(a,b)*at.length+Math.max(a,b);
      near[a].set(b,d);near[b].set(a,d);
      if(!edges.has(k))edges.set(k,[]);
      edges.get(k).push(faces.length);
    }
    faces.push(f);
  }
  const rim=new Set();
  for(const [k,list] of edges)if(list.length===1){rim.add(Math.floor(k/at.length));rim.add(k%at.length);}
  const away=starts=>{ // shortest way along the surface
    const d=new Map(starts.map(s=>[s,0])), heap=[...starts];
    // ponytail: a plain sorted queue. The largest nerve has about 2,000 points.
    while(heap.length){
      let m=0;for(let i=1;i<heap.length;i++)if(d.get(heap[i])<d.get(heap[m]))m=i;
      const a=heap.splice(m,1)[0];
      for(const [b,l] of near[a])if(!(d.get(b)<=d.get(a)+l)){if(!d.has(b)||!heap.includes(b))heap.push(b);d.set(b,d.get(a)+l);}
    }
    return d;
  };
  const paths=[], done=new Set();
  for(let seed=0;seed<at.length;seed++){
    if(done.has(seed)||!near[seed].size)continue;
    const part=[...away([seed]).keys()];part.forEach(v=>done.add(v));
    const far=d=>[...d].reduce((a,b)=>b[1]>a[1]?b:a)[0];
    // Start from a rim at one far end, or from the tip of a closed tube.
    const tip=far(away([far(away([part[0]]))])), ends=part.filter(v=>rim.has(v)), root=[];
    if(ends.length){
      const first=ends.reduce((a,b)=>at[a].distanceTo(at[tip])<=at[b].distanceTo(at[tip])?a:b), queue=[first], seen=new Set(queue);
      for(const v of queue)for(const w of near[v].keys())if(rim.has(w)&&!seen.has(w)&&edges.get(Math.min(v,w)*at.length+Math.max(v,w)).length===1){seen.add(w);queue.push(w);}
      root.push(...queue);
    }else root.push(tip);
    const d=away(root), top=Math.max(...d.values()), mine=faces.filter(f=>d.has(f[0]));
    const span=mine.map(f=>f.map(v=>d.get(v))).map(v=>[Math.min(...v),Math.max(...v)]);
    const rows=Math.max(3,Math.round(top/step)), level=i=>top*Math.min(.9995,Math.max(.0005,i/rows));
    // Pieces of the surface between two levels, joined through shared edges.
    const pieces=(lo,hi)=>{
      const root=new Map(), find=i=>{while(root.get(i)!==i)i=root.get(i);return i;}, seen=new Map();
      mine.forEach((f,i)=>{
        if(span[i][1]<lo||span[i][0]>hi)return;
        root.set(i,i);
        for(let j=0;j<3;j++){
          const a=f[j],b=f[(j+1)%3];
          if(Math.max(d.get(a),d.get(b))<lo||Math.min(d.get(a),d.get(b))>hi)continue;
          const k=Math.min(a,b)*at.length+Math.max(a,b);
          if(seen.has(k))root.set(find(i),find(seen.get(k)));else seen.set(k,i);
        }
      });
      return i=>root.has(i)?find(i):undefined;
    };
    const cut=L=>{
      const of=pieces(L,L), groups=new Map();
      mine.forEach((f,i)=>{
        if(span[i][0]>=L||span[i][1]<L)return;
        const g=of(i);
        if(!groups.has(g))groups.set(g,{faces:[],points:[]});
        groups.get(g).faces.push(i);
        for(let j=0;j<3;j++){
          const a=f[j],b=f[(j+1)%3],x=d.get(a),y=d.get(b);
          if((x<L)!==(y<L))groups.get(g).points.push(at[a].clone().lerp(at[b],(L-x)/(y-x)));
        }
      });
      return [...groups.values()].filter(g=>g.points.length>2).map(g=>{
        const p=g.points.reduce((s,v)=>s.add(v),new THREE.Vector3()).divideScalar(g.points.length);
        return {p,r:g.points.reduce((s,v)=>s+v.distanceTo(p),0)/g.points.length,faces:g.faces};
      });
    };
    let open=cut(level(0)).map(s=>({path:[s],last:s}));
    open.forEach(o=>paths.push(o.path));
    for(let i=1;i<=rows;i++){
      const next=cut(level(i)), of=pieces(level(i-1),level(i)), grown=[];
      for(const o of open){
        const key=of(o.last.faces[0]), kids=next.filter(s=>of(s.faces[0])===key&&!s.taken);
        kids.forEach(s=>s.taken=true);
        if(kids.length===1){o.path.push(kids[0]);grown.push({path:o.path,last:kids[0]});}
        else for(const s of kids){
          const path=[{p:o.last.p,r:s.r},s];path.from=o.path;
          paths.push(path);grown.push({path,last:s});
        }
      }
      open=grown;
    }
  }
  for(const path of paths)for(const s of path)delete s.faces,delete s.taken;
  return paths.filter(p=>p.length>2);
}
export const lengthOf=path=>path.reduce((s,q,i)=>i?s+q.p.distanceTo(path[i-1].p):0,0);

/* ── Where each nerve runs ──
   Rules by source name. Heights are in metres on this body, `f` is a fraction from the root end.
   area: cross-section in mm² at even steps from root to tip. The main ones follow ultrasound means:
         arm nerves PMID 33527596 and 33950986, leg nerves PMID 35777005 and 36583383, femoral and
         sciatic PMC7664720, neck roots and vagus PMID 33838065. The rest are in proportion.
   over: lies on the muscles under the skin, below this height or beyond this fraction. `skip` names a
         muscle that covers it even there.
   under: runs against the deep side of a muscle between two heights, or 'at least' that deep.
   snug: stays close to the nearest muscle or bone. Every nerve of a finger or toe does.
   through: muscles it pierces in life besides those it supplies.
   course: the source line is wrong, so this one replaces it. Points in mm on the left, from root to tip.
         Back of forearm: leaves the radial nerve 14 cm above the lateral epicondyle, surfaces 8 cm above
         it and passes in front of it (PMID 31653469). Sural communicating branch: leaves about 2 cm above
         the head of the fibula (PMC6960080). Shoulder: round the back edge of deltoid to its lower half.
         Below the kneecap: leaves 4.6 cm above the joint line, which it crosses 6.6 cm medial to the tip
         of the patella (PMC9593300), then over the patellar ligament. */
const pec=/pectoralis major/i, always={over:9};
export const rules={
  'Roots of brachial plexus':{area:[7,8]}, 'Superior trunk of brachial plexus':{area:[11,11],under:[/platysma/i,1.4,1.5,'at least'],through:/trapezius/i}, 'Middle trunk of brachial plexus':{area:[9.5,9.5]}, 'Inferior trunk of brachial plexus':{area:[9.5,9.5]},
  'Anterior division of superior trunk of brachial plexus':{area:[6,6]}, 'Anterior division of middle trunk of brachial plexus':{area:[5,5]}, 'Anterior division of inferior trunk of brachial plexus':{area:[6,6]},
  'Posterior division of superior trunk of brachial plexus':{area:[5,5]}, 'Posterior division of middle trunk of brachial plexus':{area:[5,5]}, 'Posterior division of inferior trunk of brachial plexus':{area:[4,4]},
  'Posterior cord of brachial plexus':{area:[9,9]}, 'Lateral cord of brachial plexus':{area:[7,5],through:/coracobrachialis/i}, 'Medial cord of brachial plexus':{area:[8,8]},
  'Median nerve':{area:[8.3,8.3,8.3,7,6.4,6.4,8.3]}, 'Ulnar nerve':{area:[5.6,5.6,5.9,5.6,5.2,4.1],under:[/flexor carpi ulnaris/i,.905,1.085]}, 'Radial nerve':{area:[6.5,5.1,5.1,4.5]},
  'Musculocutaneous nerve':{area:[3.8,3.5,3.3]}, 'Axillary nerve':{area:[4,3]}, 'Muscular branches of axillary nerve':{area:[2.5,.8]},
  'Superior lateral brachial cutaneous nerve':{area:[1.2,.4],over:{f:.42},course:[[162,1349,-35],[169,1336,-45],[170,1324,-60],[174,1314,-75],[185,1307,-87],[201,1301,-88],[215,1295,-78],[225,1288,-62],[229,1281,-45]]}, 'Inferior lateral brachial cutaneous nerve':{area:[1,.4],over:1.205,through:/triceps/i},
  'Medial brachial cutaneous nerve':{area:[1.4,.4],snug:true}, 'Medial antebrachial cutaneous nerve':{area:[3.3,3.3,2.4],over:1.185},
  'Anterior branch of medial antebrachial cutaneous nerve':{area:[1.6,.4],...always}, 'Posterior branch of medial antebrachial cutaneous nerve':{area:[1.3,.4],...always},
  'Lateral antebrachial cutaneous nerve':{area:[3.3,.5],over:1.085}, 'Posterior antebrachial cutaneous nerve':{area:[1.8,.4],over:1.195,through:/triceps|brachioradialis/i,course:[[201,1252,-46],[213,1228,-51],[228,1195,-54],[243,1158,-46],[256,1115,-26],[261,1088,-36],[257,1062,-50],[254,1043,-55],[250,1007,-51],[250,973,-39],[252,939,-28],[254,905,-15],[255,888,-9]]},
  'Superficial branch of radial nerve':{area:[2.5,2.5,1.6],under:[/brachioradialis/i,.955,1.075],over:.935}, 'Deep branch of radial nerve':{area:[2.6,2,.5]}, 'Posterior interosseous nerve of forearm':{area:[2,.5],through:/supinator/i},
  'Anterior interosseous nerve of forearm':{area:[1.8,.5],through:/pronator teres/i}, 'Dorsal branch of ulnar nerve':{area:[1.6,1],...always}, 'Palmar branch of median nerve':{area:[.8,.3],snug:true}, 'Palmar branch of ulnar nerve':{area:[.8,.3],over:.93},
  'Common palmar digital branches of median nerve':{area:[2.2,1.8]}, 'Common palmar digital branches of ulnar nerve':{area:[2,1.6]},
  'Proper palmar digital branches of median nerve':{area:[1.3,.5]}, 'Proper palmar digital branches of ulnar nerve':{area:[1.3,.5]},
  'Dorsal digital branches of radial nerve':{area:[.9,.3]}, 'Dorsal digital branches of ulnar nerve':{area:[.9,.3]},
  'Suprascapular nerve':{area:[3.5,1.2]}, 'Dorsal scapular nerve':{area:[1.2,.4]}, 'Long thoracic nerve':{area:[1.4,.5]}, 'Thoracodorsal nerve':{snug:true,area:[2,.6]},
  'Superior subscapular nerve':{area:[1.4,.5]}, 'Inferior subscapular nerve':{area:[1.4,.5]}, 'Subclavian nerve':{area:[.6,.3]},
  'Lateral pectoral nerve':{area:[1.8,.5],under:[pec,1.2,1.402]}, 'Medial pectoral nerve':{area:[1.5,.5]},
  'Intercostal nerves':{area:[2.2,1.4,.4]}, 'Subcostal nerve':{area:[2.4,1.4,.4],through:/abdominis|abdominal oblique/i},
  'Iliohypogastric nerve':{snug:true,area:[1.8,.5]}, 'Ilio-inguinal nerve':{snug:true,area:[1.4,.4],through:/abdominal oblique/i},
  'Genitofemoral nerve':{snug:true,area:[1.6,1.2],through:/psoas/i}, 'Genital branch of genitofemoral nerve':{area:[.8,.3]}, 'Femoral branch of genitofemoral nerve':{snug:true,area:[.8,.3],over:.88},
  'Lateral femoral cutaneous nerve':{snug:true,area:[3,3,1.6,.4],over:.928,through:/psoas/i},
  'Femoral nerve':{area:[8,18,25,25,3,1.4,.5],through:/psoas/i}, 'Obturator nerve':{snug:true,area:[5,5],through:/psoas/i},
  'Anterior branch of obturator nerve':{snug:true,area:[3,.6]}, 'Posterior branch of obturator nerve':{snug:true,area:[3,.6]},
  'Anterior cutaneous branches of femoral nerve':{area:[2.4,.4],over:.835}, 'Medial crural cutaneous branches of saphenous nerve':{area:[1.8,.5],over:.835},
  'Saphenous nerve':{area:[3.2,3,2.2,.8],over:.415}, 'Infrapatellar branch of saphenous nerve':{area:[.9,.3],over:.462,through:/sartorius/i,course:[[32,476,-24],[32,455,-20],[37,432,-13],[48,414,-3],[62,403,5],[74,398,10],[83,396,11]]},
  'Sciatic nerve':{area:[14,17,54,56,53,50,48],flat:2}, 'Tibial nerve':{area:[24.7,24.7,18,14,13,14]}, 'Common fibular nerve':{area:[12.9,12.9,10.2]},
  'Superficial fibular nerve':{area:[3.6,3.2,2.6],over:.2}, 'Deep fibular nerve':{area:[4,3,2.1,1.6]}, 'Muscular branches of deep fibular nerve':{area:[1,.4]},
  'Medial sural cutaneous nerve':{area:[2.6,2.6],over:.47}, 'Sural communicating branch of common fibular nerve':{area:[1.8,1.8],over:.458,course:[[98,440,-61],[103,421,-78],[99,395,-93],[90,371,-102],[78,352,-101]]}, 'Sural nerve':{area:[3.4,3.4,3.6,1.4],...always},
  'Medial dorsal cutaneous nerve of foot':{area:[1.6,.8],...always}, 'Intermediate dorsal cutaneous nerve of foot':{area:[1.4,.8],...always},
  'Dorsal digital branches of superficial fibular nerve':{area:[.8,.3]}, 'Dorsal digital branches of deep fibular nerve':{area:[.8,.3]},
  'Medial plantar nerve':{area:[7,4]}, 'Lateral plantar nerve':{area:[5,3]}, 'Common plantar digital branches of medial plantar nerve':{area:[1.7,1.3]}, 'Common plantar digital branches of lateral plantar nerve':{area:[1.5,1.1]},
  'Proper plantar digital branches of medial plantar nerve':{area:[.9,.35]}, 'Proper plantar digital branches of lateral plantar nerve':{area:[.9,.35]},
  'Posterior femoral cutaneous nerve':{area:[4,3,1.4,.4],over:.835,skip:/gluteus maximus/i}, 'Superior gluteal nerve':{area:[3.5,1]}, 'Inferior gluteal nerve':{area:[5,1.4]},
  'Nerve to piriformis muscle':{area:[1.4,.5]}, 'Nerve to quadratus femoris muscle':{area:[1.6,.6]}, 'Nerve to obturator internus':{area:[1.8,.7]}, 'Pudendal nerve':{area:[4,2,.6]},
  'Vagus nerve (X)':{area:[2.2,2.2]}, 'Hypoglossal nerve (XII)':{area:[1.8,.8]}, 'Phrenic nerve':{area:[1.1,.9]},
  // Skin nerves of the neck come round the back of sternocleidomastoid and lie on it, under platysma.
  'Great auricular nerve':{area:[1.8,.6],over:{f:.36},through:/platysma/i}, 'Lesser occipital nerve':{area:[1.3,.4],over:{f:.26},through:/platysma/i},
  'Transverse cervical nerve':{area:[1.4,.4],under:[/platysma/i,1.4,1.5],through:/platysma/i}, 'Supraclavicular nerves':{area:[1.6,.4],over:1.415,under:[/platysma/i,1.4,1.475],through:/platysma/i},
  'Greater occipital nerve':{area:[2.4,.6],over:{f:.5},through:/trapezius|spinalis capitis|occipitalis/i},
};
// Nerves inside the skull, the orbit and the jaw keep their source surfaces. So do roots and ganglia.
const kept=/optic|olfactory|cochlear|vestibul|trigeminal|oculomotor|trochlear|abducens|ophthalmic|maxillary nerve$|mental|alveolar|mandibular|sympathetic|spinal|nucle|cauda|lacrimal/i;
export const rebuilt=e=>e.layer==='nerves'&&/nerve|brachial plexus|chorda tympani|ansa cervicalis/i.test(e.baseName)&&(e.baseName in rules||/^Meningeal branch/.test(e.baseName)||!kept.test(e.baseName));

/* ── Laying them ── */
const GAP=.003, V=()=>new THREE.Vector3(), clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const merged=list=>{
  const pos=[],ix=[];
  for(const {geo} of list){const o=pos.length/3;for(const v of geo.attributes.position.array)pos.push(v);for(const i of geo.index.array)ix.push(i+o);}
  return new MeshBVH(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(pos,3)).setIndex(ix));
};
// Round the corners. The ends stay where they are, unless they are loose.
function rounded(points,sigma,loose=[]){
  const n=points.length-1, k=Math.ceil(2.5*sigma);
  const past=(end,i)=>loose[+(end>0)]?points[i]:points[end].clone().multiplyScalar(2).sub(points[i]);
  const at=i=>i<0?past(0,Math.min(n,-i)):i>n?past(n,Math.max(0,2*n-i)):points[i];
  return points.map((_,i)=>{
    const sum=V();let w=0;
    for(let j=-k;j<=k;j++){const g=Math.exp(-j*j/(2*sigma*sigma));sum.addScaledVector(at(i+j),g);w+=g;}
    return sum.divideScalar(w);
  });
}
const spaced=(points,gap)=>{const c=new THREE.CatmullRomCurve3(points,false,'centripetal');c.arcLengthDivisions=points.length*8;return c.getSpacedPoints(Math.max(4,Math.round(c.getLength()/gap)));};

// The source cuts one nerve into pieces. Join two ends that meet and carry straight on, best pair first.
function joined(list){
  const lines=list.map(l=>l.slice()), way=(l,end)=>{const n=l.length-1,k=Math.min(n,4);return end?l[n].p.clone().sub(l[n-k].p).normalize():l[0].p.clone().sub(l[k].p).normalize();};
  for(;;){
    let best;
    lines.forEach((a,i)=>lines.forEach((b,j)=>{if(j>i)for(const x of [0,1])for(const y of [0,1]){
      const p=x?a.at(-1):a[0], q=y?b.at(-1):b[0], d=p.p.distanceTo(q.p), bend=way(a,x).dot(way(b,y));
      if(d<p.r+q.r+.001&&bend<-.5&&!(best?.bend<bend+80*d))best={i,j,x,y,bend:bend+80*d};
    }}));
    if(!best)return lines;
    const [b]=lines.splice(best.j,1), a=lines[best.i];
    if(!best.x)a.reverse();
    if(best.y)b.reverse();
    lines[best.i]=[...a,...b];
  }
}
// lineage(entry) gives the id of a muscle and of every group it belongs to.
export function layNerves(entries,lineage,sides=['L','R']){
  const skin=merged(entries.filter(e=>e.layer==='skin'));
  return sides.flatMap(side=>laySide(entries,lineage,skin,side));
}
function laySide(entries,lineage,skin,side){
  const mine=entries.filter(e=>!e.side||e.side===side), nerves=mine.filter(e=>rebuilt(e)&&e.side===side), paths=[];
  const named=n=>nerves.find(e=>e.baseName===n);
  const redrawn=e=>rules[e.baseName]?.course&&[rules[e.baseName].course.map(([x,y,z])=>({p:V().set(side==='L'?x:-x,y,z).multiplyScalar(.001),r:.001}))];
  for(const e of nerves)for(const line of redrawn(e)??joined(centreLines(e.geo))){
    const length=lengthOf(line);
    if(length<.004)continue;
    const r=line.map(s=>s.r).sort((a,b)=>a-b)[line.length>>1], top=Math.max(line[0].p.y,line.at(-1).p.y), low=Math.min(line[0].p.y,line.at(-1).p.y);
    // One label sits on the wrong tube. The piece in the groin is a branch of the femoral nerve to the
    // skin of the thigh. The branches to the inner calf are drawn as part of the saphenous nerve.
    let owner=e;
    if(e.baseName==='Medial crural cutaneous branches of saphenous nerve')owner=named('Anterior cutaneous branches of femoral nerve');
    if(e.baseName==='Saphenous nerve'&&top<.39&&low>.2)owner=named('Medial crural cutaneous branches of saphenous nerve');
    const course=spaced(rounded(spaced(line.map(s=>s.p).filter((p,i,a)=>!i||p.distanceTo(a[i-1])>1e-5),.0025),clamp(length/.03,.6,3)),GAP);
    paths.push({e:owner,rule:rules[owner.baseName]??{},r,course});
  }
  // How far along the nerves is each point from the cord or the brain? That tells root from tip, and
  // which nerve a branch leaves. Short gaps in the source are crossed at a price.
  const node=[], starts=[], ends=[];
  for(const [k,path] of paths.entries()){path.at=node.length;path.course.forEach((p,i)=>node.push({k,i,p}));ends.push(path.at,node.length-1);}
  const hosts=mine.filter(e=>e.layer==='nerves'&&!rebuilt(e)&&(kept.test(e.baseName)||/medulla|pons/i.test(e.baseName))).flatMap(e=>{const a=e.geo.attributes.position;return Array.from({length:a.count},(_,i)=>V().fromBufferAttribute(a,i));});
  const links=node.map(()=>[]);
  for(const a of ends){
    const best=new Map();
    node.forEach((q,b)=>{if(q.k===node[a].k)return;const d=q.p.distanceTo(node[a].p);if(d<.06&&!(best.get(q.k)?.d<=d))best.set(q.k,{b,d});});
    node[a].near=[...best.values()];
    for(const {b,d} of best.values()){const cost=12*d+.002;links[a].push([b,cost,d]);links[b].push([a,cost,d]);}
    const host=hosts.reduce((m,h)=>Math.min(m,h.distanceTo(node[a].p)),Infinity);
    node[a].host=host;starts.push([a,12*host]);
  }
  for(const path of paths)for(let i=1;i<path.course.length;i++){const a=path.at+i,d=node[a].p.distanceTo(node[a-1].p);links[a].push([a-1,d,d]);links[a-1].push([a,d,d]);}
  const cost=node.map(()=>Infinity), far=node.map(()=>0), open=new Set();
  for(const [a,c] of starts){cost[a]=c;open.add(a);}
  while(open.size){
    let a=-1;for(const b of open)if(a<0||cost[b]<cost[a])a=b;
    open.delete(a);
    for(const [b,c,d] of links[a])if(cost[a]+c<cost[b]-1e-9){cost[b]=cost[a]+c;far[b]=far[a]+d;open.add(b);}
  }
  const span=new Map();
  for(const path of paths){
    const n=path.course.length-1, ids=path.course.map((_,i)=>path.at+i);
    path.back=cost[ids[n]]<cost[ids[0]];
    path.far=ids.map(a=>far[a]);
    const s=span.get(path.e)??[Infinity,-Infinity];
    span.set(path.e,[Math.min(s[0],...path.far),Math.max(s[1],...path.far)]);
  }
  // An end that lies on another nerve is tied to it, so a branch still leaves its parent.
  const ties=[];
  for(const path of paths){
    const n=path.course.length-1,[lo,hi]=span.get(path.e);
    path.f=path.far.map(d=>clamp((d-lo)/(hi-lo||1)));
    path.shift=path.course.map(V);path.points=path.course.map(p=>p.clone());
    path.radius=path.f.map(f=>{const a=path.rule.area;if(!a)return path.r;const x=f*(a.length-1),i=Math.min(a.length-2,Math.floor(x));return .001*Math.sqrt((a[i]+(a[i+1]-a[i])*(x-i))/Math.PI);});
    path.held=[false,false];path.tied=[false,false];
    for(const end of [0,1]){
      const i=end?n:0,a=node[path.at+i],root=!!end===path.back;
      const to=a.near.sort((x,y)=>x.d-y.d)[0];
      if(a.host<.003+path.radius[i]&&!(to?.d<a.host)){path.held[end]=true;continue;}
      const reach=to&&path.radius[i]+paths[node[to.b].k].r+(root?.003:.001);
      if(to&&to.d<reach){path.tied[end]=true;ties.push([path,i,paths[node[to.b].k],node[to.b].i]);}
    }
  }
  // Ends that meet form a joint. It moves as one, and its corner is eased like any other.
  const joints=[];
  for(const [a,i,b,j] of ties)if(j===0||j===b.course.length-1){
    const two=[[a,i],[b,j]], old=joints.filter(g=>g.some(([p,k])=>two.some(([q,m])=>p===q&&k===m)));
    const all=[...old.flat(),...two].filter(([p,k],x,list)=>list.findIndex(([q,m])=>p===q&&k===m)===x);
    if(new Set(all.map(([p])=>p)).size<all.length||all.some(([p,k])=>p.course[k].distanceTo(a.course[i])>.006))continue; // two ends of one nerve, or too far apart
    for(const g of old)joints.splice(joints.indexOf(g),1);
    joints.push(all);
  }
  for(const g of joints)for(const [p,k] of g)p.tied[k?1:0]=true;
  // Where one nerve hands over to others its thickness eases into all of theirs together.
  for(const path of paths)path.size=path.radius.slice();
  for(const g of joints)for(const [path,i] of g){
    const n=path.course.length-1, tip=([p,k])=>!!k!==p.back, rest=g.filter(([p])=>p!==path), next=rest.filter(x=>tip(x)!==tip([path,i]));
    const met=(next.length?next:rest).map(([p,k])=>p.size[k]), to=Math.max(...met,.85*Math.hypot(...met)), own=path.size[i], reach=Math.min(6,n/3);
    if(to<own)for(let k=0;k<reach;k++)path.radius[i?n-k:k]+=(to-own)*(1-k/reach);
    if(path.rule.flat)for(let k=0;k<8&&k<=n;k++)(path.round??=[])[i?n-k:k]=1-k/8;
  }
  // What each nerve has to keep clear of, and the surface that skin nerves rest on.
  const solids=mine.filter(e=>['muscles','bones','arteries','veins','organs'].includes(e.layer)).map(e=>({name:e.baseName,ids:e.layer==='muscles'?lineage(e):[],solid:e.solid??=new Solid(e.geo)}));
  const body=mine.filter(e=>(e.layer==='muscles'||e.layer==='bones'||e.layer==='ligaments')&&!/platysma/i.test(e.baseName)), beds=new Map();
  const bed=skip=>{const k=String(skip);if(!beds.has(k))beds.set(k,merged(body.filter(e=>!skip?.test(e.baseName))));return beds.get(k);};
  for(const path of paths){
    const {rule,e}=path, ids=lineage(e), supplied=new Set((/^Muscular/.test(e.baseName)?ids:ids.slice(0,1)).flatMap(id=>connections.get(id)??[]));
    const box=new THREE.Box3().setFromPoints(path.course).expandByScalar(.012);
    path.near=solids.filter(s=>s.solid.box.intersectsBox(box)&&!rule.through?.test(s.name)&&!s.ids.some(id=>supplied.has(id))).map(s=>({...s,safe:path.course.map(()=>null)}));
    path.snug=rule.snug||/digital branches/.test(e.baseName);
    path.sheet=rule.under&&solids.filter(s=>rule.under[0].test(s.name));
    path.mode=path.course.map((p,i)=>{ // how fully each rule holds here, easing in over 20 mm
      const at=typeof rule.over==='number'?(rule.over-p.y)/.02:rule.over?(path.f[i]-rule.over.f)*(span.get(e)[1]-span.get(e)[0])/.02:0;
      const under=rule.under?Math.min((p.y-rule.under[1])/.02,(rule.under[2]-p.y)/.02):0;
      return {over:clamp(at),under:clamp(under)};
    });
  }
  const hit=V(), ray=new THREE.Ray();
  const skinAt=p=>{const c=skin.closestPointToPoint(p), out=c.point.clone().sub(p);return {point:c.point,d:c.distance,out:out.divideScalar(c.distance||1)};};
  for(let step=0;step<70;step++){
    for(const path of paths){
      const n=path.points.length-1, {points,course,radius,mode,rule}=path, lift=new Map();
      // The shift is smoothed, never the course. It starts stiff, so a nerve moves as a whole, and ends supple.
      const shift=path.shift=rounded(path.shift,step<30?5:step<50?3:step<62?2.2:1.4,[0,1].map(end=>!path.held[end]&&!path.tied[end]));
      const skins=points.map((p,i)=>mode[i].over||mode[i].under?skinAt(p):null);
      for(let i=0;i<=n;i++){
        const p=points[i], r=radius[i], {over,under}=mode[i], room=r+.0003;
        if(over||under){
          const out=V();
          for(let j=Math.max(0,i-4);j<=Math.min(n,i+4);j++)if(skins[j])out.add(skins[j].out);
          const start=skins[i].d/Math.max(.5,out.normalize().dot(skins[i].out))+.0005;
          ray.origin.copy(p).addScaledVector(out,start);ray.direction.copy(out).negate();
          if(over){
            const h=bed(path.rule.skip).raycastFirst(ray,THREE.DoubleSide);
            if(h&&h.distance<start+.02)lift.set(i,{by:start-h.distance+r+.0007,w:over,out});
            else{ // through a gap, or in a fold of the skin: rest on the nearest surface
              const c=bed(path.rule.skip).closestPointToPoint(p);
              lift.set(i,{by:r+.0007-c.distance,w:over,out:p.clone().sub(c.point).divideScalar(c.distance||1),exact:true});
            }
          }else{
            const h=path.sheet.flatMap(s=>{s.solid.probe(p);return s.solid.bvh.raycast(ray,THREE.DoubleSide);}).filter(h=>h.distance<.06&&h.face.normal.dot(ray.direction)>0).reduce((m,h)=>Math.max(m,h.distance),0);
            const by=start-h-r-.0007;
            if(h&&!(rule.under[3]&&by>0))lift.set(i,{by,w:under,out,exact:true}); // 'at least' never lifts
          }
        }
        if(over<1){
          const push=V();
          for(const s of path.near){
            if(s.solid.box.distanceToPoint(p)>room)continue;
            const safe=s.safe[i];
            if(safe&&safe.p.distanceTo(p)<safe.d)continue;
            const {depth,point}=s.solid.probe(p);
            if(depth>-room){s.safe[i]=null;push.add(hit.copy(point).sub(p).multiplyScalar(depth>0?1:-1).setLength(depth+room));}
            else s.safe[i]={p:p.clone(),d:-depth-room};
          }
          if(path.snug){ // close to its own finger or toe, not out in the web between two
            const c=bed().closestPointToPoint(p), far=c.distance-r-.002;
            if(far>0)push.addScaledVector(hit.copy(c.point).sub(p).normalize(),far);
          }
          shift[i].addScaledVector(push.clampLength(0,.004),.5*(1-over));
        }
      }
      // A skin nerve bridges the grooves between muscles like a taut thread, and stays under the skin.
      for(const [i,a] of lift){
        let by=a.by;
        if(!a.exact)for(let j=i-20;j<=i+20;j++){const b=lift.get(j);if(b&&!b.exact)by=Math.max(by,b.by-((i-j)*GAP)**2/.24);}
        const room=skins[i].d-radius[i]-.0009;
        shift[i].addScaledVector(a.out,.5*a.w*clamp(Math.min(by,room),-.012,.012));
      }
      if(path.held[0])shift[0].set(0,0,0);
      if(path.held[1])shift[n].set(0,0,0);
      points.forEach((p,i)=>p.copy(course[i]).add(shift[i]));
      // No nerve turns a sharp corner.
      if(step>35)for(let i=1;i<n;i++){
        const k=Math.min(2,i,n-i),a=points[i-k],b=points[i+k],p=points[i];
        if(p.clone().sub(a).angleTo(b.clone().sub(p))>.6){p.lerp(a.clone().lerp(b,.5),.3);shift[i].copy(p).sub(course[i]);}
      }
    }
    const put=(p,i,to)=>{p.points[i].copy(to);p.shift[i].copy(to).sub(p.course[i]);}, mean=list=>list.reduce((s,v)=>s.add(v),V()).divideScalar(list.length);
    for(const g of joints){
      const still=g.find(([p,k])=>p.held[k?1:0]), to=still?still[0].points[still[1]].clone():mean(g.map(([p,k])=>p.points[k]));
      const inner=came=>g.filter(([p,k])=>came===(!!k!==p.back)).map(([p,k])=>p.points[k?Math.max(0,k-4):Math.min(4,p.points.length-1)]), a=inner(true), b=inner(false);
      if(!still&&step>45&&a.length&&b.length&&(g.slid??0)<.007){
        const pull=mean([mean(a),mean(b)]).sub(to).multiplyScalar(.25);
        g.slid=(g.slid??0)+pull.length();to.add(pull);
      }
      for(const [p,k] of g)if(!p.held[k?1:0])put(p,k,to);
    }
    for(const [a,i,b,j] of ties)if(!joints.some(g=>g.some(([p,k])=>p===a&&k===i)))put(a,i,b.points[j]);
  }
  // The build stops if a nerve floats, cuts through something, kinks, comes loose or loses its length.
  const faults=[], fault=(path,what,p)=>faults.push([path.e.baseName,side,what,'at',p.toArray().map(v=>Math.round(v*1000)).join()].join(' '));
  for(const path of paths){
    const {points,course,radius,mode}=path, n=points.length-1, long=a=>lengthOf(a.map(p=>({p})));
    points.forEach((p,i)=>{
      if(mode[i].over===1){const far=bed(path.rule.skip).closestPointToPoint(p).distance-radius[i];if(far>.011)fault(path,'floats '+(far*1000).toFixed(1)+' mm off the muscle',p);}
      else for(const s of path.near)if(s.solid.box.containsPoint(p)){const {depth}=s.solid.probe(p);if(depth>.004)fault(path,'runs '+(depth*1000).toFixed(1)+' mm inside '+s.name,p);}
      if(i>1&&i<n-1&&p.clone().sub(points[i-2]).angleTo(points[i+2].clone().sub(p))>1.5)fault(path,'turns a sharp corner',p);
    });
    if(Math.abs(long(points)/long(course)-1)>.45&&long(course)>.02)fault(path,'changed its length',points[0]);
  }
  for(const [a,i,b,j] of ties)if(a.points[i].distanceTo(b.points[j])>.002)fault(a,'has come loose from '+b.e.baseName,a.points[i]);
  if(faults.length)throw Error('Nerves out of place:\n'+faults.join('\n'));
  for(const e of nerves)e.geo=drawn(paths.filter(p=>p.e===e),e);
  return paths;
}

/* ── Drawing them ── */
// A round cord with closed ends. It thins towards a free tip. A schematic one keeps its bands.
function drawn(paths,e){
  const pos=[],nor=[],shade=[],ix=[];
  for(const path of paths){
    let points=rounded(path.points,1), radius=path.radius.slice(), flat=path.points.map((_,i)=>1+((path.rule.flat??1)-1)*(1-(path.round?.[i]??0)));
    if(path.back){points.reverse();radius.reverse();flat.reverse();}
    const [,free]=path.back?[path.tied[1],!path.tied[0]&&!path.held[0]]:[path.tied[0],!path.tied[1]&&!path.held[1]];
    const curve=new THREE.CatmullRomCurve3(points,false,'centripetal'), n=points.length-1, length=lengthOf(points.map(p=>({p})));
    const fade=Math.min(.025,.35*length), rings=[];
    let along=0;
    for(let i=0;i<=n;i++){
      const a=curve.getTangent(i/n), steps=i<n?clamp(Math.ceil(a.angleTo(curve.getTangent((i+1)/n))/.16),e.source==='schematic'?2:1,4):1;
      for(let k=0;k<steps;k++){
        const t=Math.min(1,(i+k/steps)/n), p=curve.getPoint(t), j=Math.min(n-1,i);
        if(rings.length)along+=p.distanceTo(rings.at(-1).p);
        const r=(radius[j]+(radius[j+1]-radius[j])*(t*n-j))*(free?1-.55*clamp(1-(length-along)/fade):1);
        rings.push({p,t:curve.getTangent(t).normalize(),r,along,wide:Math.sqrt(flat[j]+(flat[j+1]-flat[j])*(t*n-j))});
      }
    }
    // Round the ends off.
    for(const [end,dir] of [[rings[0],-1],[rings.at(-1),1]]){
      const cap=[.5,.87,1].map(s=>({...end,p:end.p.clone().addScaledVector(end.t,dir*s*end.r),r:end.r*Math.sqrt(1-Math.min(.9999,s*s)),cap:dir*s}));
      if(dir<0)rings.unshift(...cap.reverse());else rings.push(...cap);
    }
    const thick=Math.max(...radius), sides=thick>.0011?12:thick>.0006?10:8, start=pos.length/3, u=V().set(.31,-.87,.38);
    rings.forEach((ring,i)=>{
      if(path.rule.flat)u.set(0,0,-1); // the flat side faces back
      u.addScaledVector(ring.t,-u.dot(ring.t)).normalize();
      const w=V().crossVectors(ring.t,u), {wide}=ring;
      for(let k=0;k<sides;k++){
        const a=2*Math.PI*k/sides, x=Math.cos(a), y=Math.sin(a);
        const v=ring.p.clone().addScaledVector(u,x*ring.r/wide).addScaledVector(w,y*ring.r*wide);
        const m=V().addScaledVector(u,x*wide).addScaledVector(w,y/wide).normalize().multiplyScalar(Math.sqrt(1-Math.min(.98,(ring.cap??0)**2))).addScaledVector(ring.t,ring.cap??0).normalize();
        pos.push(v.x,v.y,v.z);nor.push(m.x,m.y,m.z);shade.push(.6+.4*Math.cos(ring.along*200*Math.PI));
        if(i){const b=start+i*sides,c=b-sides,q=(k+1)%sides;ix.push(c+k,c+q,b+k,c+q,b+q,b+k);}
      }
    });
  }
  const geo=new THREE.BufferGeometry().setIndex(ix).setAttribute('position',new THREE.Float32BufferAttribute(pos,3)).setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
  if(e.source==='schematic')geo.setAttribute('shade',new THREE.Float32BufferAttribute(shade,1));
  geo.computeBoundingBox();
  if(!pos.every(Number.isFinite)||!pos.length)throw Error('The path of '+e.baseName+' '+e.side+' has an invalid point');
  e.laid=true;
  return geo;
}
