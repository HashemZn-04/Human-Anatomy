import * as THREE from '../vendor/three.module.js';
// The first vertex at each position stands for every other vertex there.
function weld(p) {
  const rep=new Map();
  return Array.from({length:p.count},(_,i)=>{
    const key = p.getX(i)+','+p.getY(i)+','+p.getZ(i);
    if (!rep.has(key)) rep.set(key,i);
    return rep.get(key);
  });
}
// Find disconnected islands, welding UV seams at matching positions.
export function components(geo) {
  const ix=geo.index.array, root=weld(geo.attributes.position);
  function find(i) { while(i!==root[i]) i=root[i]=root[root[i]]; return i; }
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
  const {position:p,uv}=g.attributes, ix=g.index.array, ids=weld(p);
  let values=Float32Array.from(ids,(_,i)=>uv.getX(i));
  for(let step=0;step<3;step++){
    const weights=new Float32Array(p.count), sum=new Float32Array(p.count);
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

// The direction a nerve runs in is the one all nearby normals are perpendicular to: the smallest
// eigenvector of the summed n nT. Spread that sum over three rings of neighbours, then point
// neighbouring axes the same way so they can be blended across a triangle.
function nerveAxis(p,n,ix,ids){
  let sum=new Float64Array(6*p.count);
  for(let i=0;i<p.count;i++)if(ids[i]===i){
    const x=n.getX(i),y=n.getY(i),z=n.getZ(i);
    sum.set([x*x,y*y,z*z,x*y,x*z,y*z],6*i);
  }
  const near=new Map();
  for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){
    const a=ids[ix[i+j]],b=ids[ix[i+(j+1)%3]];
    if(a===b)continue;
    for(const [u,v] of [[a,b],[b,a]]){ if(!near.has(u))near.set(u,new Set()); near.get(u).add(v); }
  }
  for(let ring=0;ring<3;ring++){
    const next=sum.slice();
    for(const [i,list] of near)for(const j of list)for(let k=0;k<6;k++)next[6*i+k]+=sum[6*j+k];
    sum=next;
  }
  const axis=new Float32Array(3*p.count), done=new Set(), v=new THREE.Vector3(), m=new THREE.Matrix3();
  for(const start of near.keys()){
    if(done.has(start))continue;
    done.add(start);
    const queue=[[start,null]];
    for(const [i,from] of queue){
      const [a,b,c,d,e,f]=sum.subarray(6*i,6*i+6), t=a+b+c;
      m.set((t-a)/t,-d/t,-e/t, -d/t,(t-b)/t,-f/t, -e/t,-f/t,(t-c)/t); // largest here is smallest there
      if(from===null)v.set(.31,-.87,.38); else v.fromArray(axis,3*from);
      for(let k=0;k<40;k++)v.applyMatrix3(m).normalize();
      if(from!==null&&v.x*axis[3*from]+v.y*axis[3*from+1]+v.z*axis[3*from+2]<0)v.negate();
      v.toArray(axis,3*i);
      for(const j of near.get(i))if(!done.has(j)){done.add(j);queue.push([j,i]);}
    }
  }
  return axis;
}
function meanEdge({attributes:{position:p},index:{array:ix}}){
  const a=new THREE.Vector3(),b=new THREE.Vector3();
  let sum=0;
  for(let i=0;i<ix.length;i++)sum+=a.fromBufferAttribute(p,ix[i]).distanceTo(b.fromBufferAttribute(p,ix[i%3===2?i-2:i+1]));
  return sum/ix.length;
}
// Give a nerve its axis and round off the long facets of the source tubes. Schematic tubes are fine already.
export function nerveSurface(geo,smooth){
  const {position:p,normal:n}=geo.attributes, ix=geo.index.array, ids=weld(p);
  // Seam vertices with different normals would be pushed apart by refine(), so average them first.
  const normal=new Float32Array(3*p.count);
  for(let i=0;i<p.count;i++)for(let c=0;c<3;c++)normal[3*ids[i]+c]+=n.getComponent(i,c);
  for(let i=0;i<p.count;i++)for(let c=0;c<3;c++)normal[3*i+c]=normal[3*ids[i]+c];
  let g=new THREE.BufferGeometry().setIndex(geo.index).setAttribute('position',p).setAttribute('normal',new THREE.BufferAttribute(normal,3));
  g.normalizeNormals();
  const axis=nerveAxis(p,g.attributes.normal,ix,ids);
  for(let i=0;i<p.count;i++)for(let c=0;c<3;c++)axis[3*i+c]=axis[3*ids[i]+c];
  g.setAttribute('axis',new THREE.BufferAttribute(axis,3));
  if(geo.attributes.shade)g.setAttribute('shade',geo.attributes.shade); // the bands of an estimated nerve
  const islands=components(g).length;
  // Up to three passes, and none on a mesh above 2,500 triangles, adds under 600,000 in total.
  // ponytail: refine() splits every edge. Split only the long ones if the budget gets tight.
  for(let pass=0;smooth&&pass<3&&meanEdge(g)>.003&&g.index.count/3<=2500;pass++)g=refine(g);
  // A tear leaves more islands. Two crossing branches may come to share a point, which leaves fewer.
  if(components(g).length>islands)throw Error('Refining tore a seam');
  g.computeBoundingBox();
  return g;
}

// Collagen runs along the length of a tendon or ligament: the main direction of its points.
export function grainOf(p){
  const mid=[0,1,2].map(c=>{let s=0;for(let i=0;i<p.count;i++)s+=p.getComponent(i,c);return s/p.count;}), m=new THREE.Matrix3().multiplyScalar(0), v=new THREE.Vector3(.31,-.87,.38);
  for(let i=0;i<p.count;i++)for(let r=0;r<3;r++)for(let c=0;c<3;c++)m.elements[3*c+r]+=(p.getComponent(i,r)-mid[r])*(p.getComponent(i,c)-mid[c]);
  for(let k=0;k<40;k++)v.applyMatrix3(m).normalize();
  return v.toArray().map(x=>+x.toFixed(3));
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
