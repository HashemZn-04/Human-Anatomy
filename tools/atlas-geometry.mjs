import * as THREE from '../vendor/three.module.js';
// Find disconnected islands, welding UV seams at matching positions.
export function components(geo) {
  const {position:p} = geo.attributes, ix=geo.index.array, rep=new Map(), root=[];
  function find(i) { while(i!==root[i]) i=root[i]=root[root[i]]; return i; }
  for(let i=0;i<p.count;i++) {
    const key = p.getX(i)+','+p.getY(i)+','+p.getZ(i);
    if (!rep.has(key)) rep.set(key,i);
    root.push(rep.get(key));
  }
  for(let i=0;i<ix.length;i+=3) {
    const a=find(ix[i]);
    root[find(ix[i+1])]=a;
    root[find(ix[i+2])]=a;
  }
  const sets=new Map();
  for(let i=0;i<ix.length;i+=3) {
    const k=find(ix[i]);
    if(!sets.has(k)) sets.set(k,[]);
    sets.get(k).push(ix[i],ix[i+1],ix[i+2]);
  }
  return [...sets.values()];
}

// Transfer the high-resolution reference's cavity shading and fibre field in body space.
// Tissue boundaries and corrected silhouettes always come from the primary mesh.
function transfer(g, ref) {
  const {position:p} = g.attributes, {position:r,aux,fib} = ref.attributes;
  const grid = new Map(), key=(x,y,z)=>x*1e6+y*1000+z, bin=v=>Math.floor(v*160);
  for(let i=0;i<r.count;i++){
    const k=key(bin(r.getX(i)),bin(r.getY(i)),bin(r.getZ(i)));
    if(!grid.has(k))grid.set(k,[]);
    grid.get(k).push(i);
  }
  const field=new Float32Array(p.count*3), shade=new Float32Array(p.count);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=key(bin(x),bin(y),bin(z));
    let best=0.009**2, j=-1;
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++){
      const bucket=grid.get(k+key(a,b,c));
      if(!bucket)continue;
      for(const t of bucket){
        const d=(x-r.getX(t))**2+(y-r.getY(t))**2+(z-r.getZ(t))**2;
        if(d<best){j=t;best=d;}
      }
    }
    for(let a=0;a<3;a++) field[i*3+a]=j<0?p.getComponent(i,a):fib.getComponent(j,a);
    shade[i]=j<0?.8:.46+.38*aux.getY(j)/255+.16*aux.getW(j)/255;
  }
  g.setAttribute('fiber',new THREE.BufferAttribute(field,3));
  g.setAttribute('shade',new THREE.BufferAttribute(shade,1));
}

// Average the tissue mask across welded UV seams without changing any face selections.
function blendJunction(g){
  const {position:p,uv}=g.attributes, ix=g.index.array, welded=new Map(), ids=[];
  for(let i=0;i<p.count;i++){
    const key=p.getX(i)+','+p.getY(i)+','+p.getZ(i);
    if(!welded.has(key))welded.set(key,welded.size);
    ids.push(welded.get(key));
  }
  let values=Float32Array.from(ids,(_,i)=>uv.getX(i));
  for(let step=0;step<3;step++){
    const weights=new Float32Array(welded.size), sum=new Float32Array(welded.size);
    for(let i=0;i<ix.length;i+=3){
      const avg=(values[ix[i]]+values[ix[i+1]]+values[ix[i+2]])/3;
      for(let j=i;j<i+3;j++){
        const k=ids[ix[j]];
        weights[k]++;
        sum[k]+=avg;
      }
    }
    values=Float32Array.from(ids,k=>sum[k]/(weights[k]||1));
  }
  g.setAttribute('blend',new THREE.BufferAttribute(values,1));
}

// Keep shared positions identical on both sides of each tendon boundary.
function refine(g) {
  const p=g.attributes.position, n=g.attributes.normal, ix=g.index.array, index=[];
  const edges=new Map();
  const attr=Object.values(g.attributes), out=attr.map(a=>Array.from(a.array));
  function edge(i,j){
    const key=Math.min(i,j)*p.count+Math.max(i,j);
    if(edges.has(key))return edges.get(key);
    const a=new THREE.Vector3().fromBufferAttribute(p,i), b=new THREE.Vector3().fromBufferAttribute(p,j);
    const na=new THREE.Vector3().fromBufferAttribute(n,i), nb=new THREE.Vector3().fromBufferAttribute(n,j);
    const k=out[0].length/3;
    for(let h=0;h<attr.length;h++){
      const v=attr[h];
      for(let c=0;c<v.itemSize;c++) out[h].push((v.getComponent(i,c)+v.getComponent(j,c))*.5);
      if(v===p){
        const d=b.sub(a), offset=na.multiplyScalar(-d.dot(na)*.10).addScaledVector(nb,d.dot(nb)*.10).clampLength(0,.00085);
        for(let c=0;c<3;c++)out[h][3*k+c]+=offset.getComponent(c);
      }
    }
    edges.set(key,k);
    return k;
  }
  for(let i=0;i<ix.length;i+=3){
    const a=ix[i],b=ix[i+1],c=ix[i+2],ab=edge(a,b),bc=edge(b,c),ca=edge(c,a);
    index.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca);
  }
  const next=new THREE.BufferGeometry().setIndex(index);
  Object.keys(g.attributes).forEach((key,i)=>next.setAttribute(key,new THREE.Float32BufferAttribute(out[i],attr[i].itemSize)));
  next.normalizeNormals();
  return next;
}

export function prepare(e) {
  let g=e.geo;
  if(e.layer==='muscles' && e.ref) {
    transfer(g,e.ref.geo);
    if(g.index.count<13000) g=refine(g);
    if(g.attributes.uv)blendJunction(g);
  }
  const {position:p,uv}=g.attributes;
  const numbered=/^(?:Dorsal interossei muscles|Lumbrical muscles) of (?:hand|foot)$|^(?:Palmar|Plantar) interossei muscles$/.test(e.baseName);
  const series={
    'External intercostal muscles':11, 'Intercostal nerves':11, 'Levatores breves costarum':12,
    'Anterior root of spinal nerve':21, 'Posterior root of spinal nerve':21, 'Spinal ganglion':21
  }[e.baseName];
  const count=series||(numbered?(/^(Palmar|Plantar)/.test(e.baseName)?3:4):e.baseName==='Sesamoid bones of foot'?2:1);
  const parts=count>1?components(g):[g.index.array];
  if(count>1) {
    const rank=ix=>ix.reduce((sum,i)=>sum+(series?-p.getY(i):Math.abs(p.getX(i))*(/hand|Palmar/.test(e.baseName)?-1:1)),0)/ix.length;
    parts.sort((a,b)=>rank(a)-rank(b));
    if(parts.length!==count) throw Error('Check components of '+e.originalName);
  }
  const result=[];
  for(const [part,indices] of parts.entries()){
    const groups=new Map();
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i],b=indices[i+1],c=indices[i+2];
      let zone='body';
      if(e.layer==='muscles' && !e.source && uv && uv.getX(a)+uv.getX(b)+uv.getX(c)>1.5){
        zone='attachment';
        const y=(p.getY(a)+p.getY(b)+p.getY(c))/3;
        if(/head of biceps brachii/.test(e.baseName) && y<1.19)zone='distal_biceps_tendon';
        if(/head of triceps brachii/.test(e.baseName) && y<1.20)zone='triceps_tendon';
      }
      if(zone==='attachment' && /^(Sartorius muscle|Semitendinosus muscle|Gracilis muscle|Long head of biceps femoris|Semimembranosus muscle)$/.test(e.baseName)){
        const y=(p.getY(a)+p.getY(b)+p.getY(c))/3;
        if(y<.421 && /Sartorius|Semitendinosus|Gracilis/.test(e.baseName))zone='pes_anserinus';
        if(y>.728 && /Semitendinosus|Semimembranosus|biceps femoris/.test(e.baseName))zone='proximal_hamstring_tendon';
      }
      if(e.baseName==='Rotatores'||e.baseName==='Inferior pharyngeal constrictor'){
        const y=(p.getY(a)+p.getY(b)+p.getY(c))/3;
        zone=e.baseName==='Rotatores'?(y>1.439?'rotatores_cervicis':y>1.129?'rotatores_thoracis':'rotatores_lumborum')
          :(y>1.474?'thyropharyngeus':'cricopharyngeus');
      }
      if(e.baseName==='Omohyoid muscle'){
        zone=zone==='attachment'?'omohyoid_intermediate_tendon':Math.abs(p.getX(a)+p.getX(b)+p.getX(c))<.12?'omohyoid_superior_belly':'omohyoid_inferior_belly';
      }
      if(!groups.has(zone))groups.set(zone,[]);
      groups.get(zone).push(a,b,c);
    }
    for(let [zone,ix] of groups){
      if(zone==='attachment' && groups.size===1)zone='body';
      const src=[...new Set(ix)], local=new Map(src.map((i,k)=>[i,k]));
      const mesh=new THREE.BufferGeometry().setIndex(ix.map(i=>local.get(i)));
      for(const key of ['position','normal','fiber','shade','blend']){
        const v=g.attributes[key]; if(!v)continue;
        const size=v.itemSize, array=new Float32Array(src.length*size);
        for(const [j,i] of src.entries())for(let c=0;c<size;c++)array[size*j+c]=v.getComponent(i,c);
        mesh.setAttribute(key,new THREE.BufferAttribute(array,size));
      }
      mesh.computeBoundingBox();
      result.push({...e,geo:mesh,zone,number:parts.length>1?part+1:null});
    }
  }
  return result;
}
