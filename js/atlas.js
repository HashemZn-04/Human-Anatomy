// The layer files share the same metre-scale space. Never fit layers independently.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DATA } from './data.js';
import { setModelRoot } from './app.js';

const files=['skin','muscles','organs','circulation','nerves','skeleton'];
const colors={
  abdominalSheet:0xe6ccaa, muscle:0xa12e26, tendon:0xf4dfbd, aponeurosis:0xe6ccaa, ligament:0xd3b58b, sheath:0x8dc2c5, fascia:0xc7b3a0,
  nerve:0xffc23c, root:0xffd76c, autonomic:0xff9438, cord:0xffdfab, brain:0xdfa991,
  skin:0xd9a17f, artery:0xdf3245, vein:0x447bc3, lymph:0x69b599, organ:0xc47668, sense:0xe4d6c3,
  bone:0xeadbc0, tooth:0xfaf6e9, cartilage:0x9bbbc1, larynx:0xafc8ca
};
const organColors=[
  [/heart|atrium|ventricle|cardium|papillary/,0xa03941],[/leaflet|fold|ligament/,0xf7d9b3],
  [/lobe_of_.*lung|pleura/,0xd68685],[/trachea|bronch/,0x92c3c4],[/liver/,0x833b36],
  [/kidney|spleen/,0x983d4d],[/gallbladder|bile_duct/,0x68a078],[/colon|ileum|duodenum|jejunum/,0xd58d74],
  [/gland|pancreas|omentum/,0xe8b460],[/iris/,0x48747e],[/pupil/,0x11151c]
];

// The transverse coordinates vary slowly along a bundle. Fade detail below a pixel.
function fibres(shader){
  shader.vertexShader='attribute vec3 _fiber;\nvarying vec3 vFibre;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nvFibre = _fiber;');
  shader.fragmentShader='varying vec3 vFibre;\n'+shader.fragmentShader.replace('#include <color_fragment>',[
    '#include <color_fragment>',
    'float u = dot(vFibre,vec3(2130.,-1490.,2890.));',
    'float broad = dot(vFibre,vec3(1020.,-340.,920.));',
    'float strands = sin(u + 0.65*sin(broad*0.9)) * (1.-smoothstep(0.4,3.,fwidth(u)));',
    'float bundle = sin(broad) * (1.-smoothstep(0.4,3.,fwidth(broad)));',
    'diffuseColor.rgb *= 1.0 + 0.096*strands + 0.049*bundle;'
  ].join('\n'));
}
// At whole-body scale, give very fine branches a visible silhouette. No offset in close-ups.
function enhanceNerves(shader){
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',[
    '#include <begin_vertex>',
    'float distanceToEye = length((modelViewMatrix*vec4(position,1.)).xyz);',
    'transformed += normal * smoothstep(.65,2.6,distanceToEye)*.00066;'
  ].join('\n'));
}

// atlas-pack stores each blend as one normalized byte. Reuse the 256 possible
// weights instead of applying a power function per vertex.
const weights=Float64Array.from({length:256},(_,i)=>(i/255)**1.25);
const meat=new THREE.Color(colors.muscle), collagen=new THREE.Color(colors.tendon);
function shadeColors({ _shade:shade, _blend:blend }, color, tissue) {
  const rgb=new Uint8Array(3*shade.count);
  const start=blend && tissue!=='muscle' ? meat : color;
  const end=tissue==='muscle' ? collagen : color;
  const dr=end.r-start.r, dg=end.g-start.g, db=end.b-start.b;
  const bytes=blend?.normalized && blend.array instanceof Uint8Array ? blend.array : null;
  for(let i=0,j=0;i<shade.count;i++){
    const light=shade.array[i];
    const weight=bytes ? weights[bytes[i]] : blend ? blend.getX(i)**1.25 : 0;
    rgb[j++]=Math.round(light*(start.r+dr*weight));
    rgb[j++]=Math.round(light*(start.g+dg*weight));
    rgb[j++]=Math.round(light*(start.b+db*weight));
  }
  return new THREE.BufferAttribute(rgb,3,true);
}

function finish(m){
  const u=m.userData, d=DATA[u.id], g=m.geometry, {tissue,id}=u;
  if(!d||!colors[tissue])throw Error('Unknown atlas structure '+id);
  let color=colors[tissue];
  if(d.layer===3)color=organColors.find(([re])=>re.test(id))?.[1]||color;
  const mat=new THREE.MeshStandardMaterial({color,roughness:tissue==='muscle'?.57:.69,side:THREE.DoubleSide});
  mat.forceSinglePass=true;
  if(tissue==='skin')mat.side=THREE.FrontSide;
  if(tissue==='nerve'||tissue==='root'||tissue==='autonomic')mat.onBeforeCompile=enhanceNerves;
  if(tissue==='muscle' || tissue==='brain'){
    let seed=0;
    for(const c of id)seed=(seed*31+c.charCodeAt(0))%61;
    mat.color.offsetHSL((seed-30)/4300,0,(seed-30)/1900);
  }
  u.sectionColor=mat.color.clone();
  if(g.attributes._shade){
    g.setAttribute('color',shadeColors(g.attributes,mat.color,tissue));
    mat.color.set(0xffffff);
    g.deleteAttribute('_shade');
    g.deleteAttribute('_blend');
    mat.vertexColors=true;
  }
  if(g.attributes._fiber)mat.onBeforeCompile=fibres;
  if(['root','nerve','autonomic'].includes(tissue))mat.emissive.copy(mat.color).multiplyScalar(.19);
  m.material=mat;
  const b=g.boundingBox;
  Object.assign(u,{part:d.part,depth:d.depth,layer:d.layer,sex:d.sex,head:b.min.y>1.47,baseEmissive:mat.emissive.clone()});
  m.renderOrder=10-d.layer;
}

// Inspect the first chunk because some static hosts decode .gz automatically.
// Start inflating while the rest arrives, without buffering a separate Blob.
async function layerBuffer(response) {
  if(!response.body)throw Error('Empty atlas layer');
  const stream=response.body, reader=stream.getReader();
  const {value:first}=await reader.read();
  reader.releaseLock();
  if(!first)throw Error('Empty atlas layer');
  const body=stream.pipeThrough(new TransformStream({start(c){c.enqueue(first);}}));
  return new Response(first[0]===31 ? body.pipeThrough(new DecompressionStream('gzip')) : body).arrayBuffer();
}

// Fast path for tools/atlas-pack.mjs only. Each mesh has one untransformed
// triangle primitive and each attribute occupies a distinct, tightly packed
// buffer view. Retain views into the layer instead of copying its binary chunk
// and then copying each view again. Other layouts go through GLTFLoader.
const types={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
const attributes=new Set(['POSITION','NORMAL','_FIBER','_BLEND','_SHADE']);
function unpackLayer(buffer,only) {
  if(buffer.byteLength<28)return null;
  const header=new DataView(buffer), word=offset=>header.getUint32(offset,true);
  if(word(0)!==0x46546c67 || word(4)!==2 || word(8)!==buffer.byteLength || word(16)!==0x4e4f534a)return null;
  const base=28+word(12);
  if(base>buffer.byteLength || word(base-4)!==0x004e4942 || word(base-8)!==buffer.byteLength-base)return null;
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,word(12))));
  if(doc.asset?.generator!=='Human Anatomy Explorer' || doc.extensionsUsed || doc.scene!==0 ||
     doc.scenes?.length!==1 || doc.scenes[0].nodes?.length!==doc.nodes?.length || doc.buffers?.length!==1 ||
     doc.buffers[0].uri || doc.buffers[0].byteLength!==buffer.byteLength-base)return null;
  const attrs=[];
  for(const a of doc.accessors ?? []){
    const view=doc.bufferViews?.[a.bufferView], Type=types[a.componentType];
    const size=a.type==='VEC3'?3:a.type==='SCALAR'?1:0;
    const offset=base+(view?.byteOffset??0);
    if(!Type || !size || a.sparse || a.byteOffset || !view || view.buffer!==0 || view.byteStride ||
       offset<base || offset%Type.BYTES_PER_ELEMENT || offset+view.byteLength>buffer.byteLength ||
       view.byteLength!==a.count*size*Type.BYTES_PER_ELEMENT)return null;
    const array=new Type(buffer,offset,a.count*size);
    attrs.push(new THREE.BufferAttribute(array,size,!!a.normalized));
  }
  const scene=new THREE.Group(), names=new Map();
  for(const [i,node] of doc.nodes.entries()){
    const mesh=doc.meshes?.[node.mesh], prim=mesh?.primitives[0];
    if(doc.scenes[0].nodes[i]!==i || node.mesh!==i || !node.name || !node.extras || Object.keys(node).length!==3 ||
       mesh?.primitives.length!==1 || !prim.attributes || prim.indices==null || Object.keys(prim).length!==2)return null;
    const {min,max,normalized}=doc.accessors?.[prim.attributes.POSITION]??{};
    if(!min || !max || normalized || !attrs[prim.indices] || !attrs[prim.attributes.NORMAL])return null;
    const name=THREE.PropertyBinding.sanitizeNodeName(node.name), count=names.get(name)??0;
    names.set(name,count+1);
    if(only && !only.includes(DATA[node.extras.id]?.part))continue;
    const geometry=new THREE.BufferGeometry().setIndex(attrs[prim.indices]);
    for(const [key,index] of Object.entries(prim.attributes)){
      if(!attributes.has(key) || !attrs[index])return null;
      geometry.setAttribute(key.toLowerCase(),attrs[index]);
    }
    geometry.boundingBox=new THREE.Box3(new THREE.Vector3().fromArray(min),new THREE.Vector3().fromArray(max));
    geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
    const m=new THREE.Mesh(geometry,null); // finish() assigns the tissue material
    m.name=count ? name+'_'+count : name;
    m.userData={name:node.name,...node.extras};
    scene.add(m);
  }
  return scene;
}

export async function loadAtlas(progress, only){
  const root=new THREE.Group(), parts={}, meshes=[];
  const requested=only && new Set(Object.values(DATA).filter(d=>only.includes(d.part)).map(d=>d.layer));
  const layers=files.filter((_,index)=>!requested || requested.has(index+1));
  let done=0;
  await Promise.all(layers.map(async file=>{
    const res=await fetch('models/'+file+'.glb.gz');
    if(!res.ok)throw Error(file+' returned '+res.status);
    const buffer=await layerBuffer(res);
    const scene=unpackLayer(buffer,only) ?? (await new GLTFLoader().parseAsync(buffer,'')).scene;
    root.add(scene);
    for(const m of scene.children){
      const d=DATA[m.userData.id];
      if(only&&!only.includes(d?.part)){m.visible=false; continue;}
      finish(m);
      const part=parts[d.part]??={meshes:0,triangles:0};
      part.meshes++;
      part.triangles+=m.geometry.index.count/3;
      meshes.push(m);
    }
    progress(++done/(layers.length+1),'Loaded '+file);
  }));
  if(!meshes.length)throw Error('No matching atlas regions');
  root.position.y=.0026;
  root.updateMatrixWorld(true);
  progress(done/(layers.length+1),'Indexing structures');
  await new Promise(r=>requestAnimationFrame(r));
  setModelRoot(root,'Z-Anatomy',()=>meshes);
  return {parts};
}
