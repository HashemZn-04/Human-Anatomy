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
    const shade=g.attributes._shade, blend=g.attributes._blend;
    const rgb=new Uint8Array(3*shade.count);
    const meat=new THREE.Color(colors.muscle), collagen=new THREE.Color(colors.tendon), tone=new THREE.Color();
    const own=mat.color.clone();
    for(let i=0;i<shade.count;i++){
      const mix=blend?.getX(i)??0;
      tone.copy(own);
      if(blend){
        if(tissue==='muscle')tone.lerp(collagen,Math.pow(mix,1.25));
        else tone.copy(meat).lerp(own,Math.pow(mix,1.25));
      }
      for(let k=0;k<3;k++)rgb[i*3+k]=Math.round(shade.array[i]*tone['rgb'[k]]);
    }
    mat.color.set(0xffffff);
    g.setAttribute('color',new THREE.BufferAttribute(rgb,3,true));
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

export async function loadAtlas(progress, only){
  const root=new THREE.Group(), parts={}, meshes=[], loader=new GLTFLoader();
  let done=0;
  await Promise.all(files.map(async file=>{
    const res=await fetch('models/'+file+'.glb.gz');
    if(!res.ok)throw Error(file+' returned '+res.status);
    // A static server may already have applied Content-Encoding: gzip.
    const bin=await res.arrayBuffer();
    const uncompressed=new Uint8Array(bin,0,1)[0]===31
      ? await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      : bin;
    const {scene}=await loader.parseAsync(uncompressed,'');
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
    progress(++done/7,'Loaded '+file);
  }));
  if(!meshes.length)throw Error('No matching atlas regions');
  root.position.y=.0026;
  root.updateMatrixWorld(true);
  progress(6/7,'Indexing structures');
  await new Promise(r=>requestAnimationFrame(r));
  setModelRoot(root,'Z-Anatomy',()=>meshes);
  return {parts};
}
