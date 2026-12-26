// The layer files share the same metre-scale space. Never fit layers independently.
import * as THREE from 'three';
import { DATA } from './data.js';
import { camera, renderer, scene, setModelRoot } from './app.js';

import { files, readLayers } from './atlas-stream.js';
import { FIBER_RANGE } from './atlas-format.js';
const colors={
  abdominalSheet:0xe6ccaa, muscle:0x7f2322, tendon:0xf4dfbd, aponeurosis:0xe6ccaa, ligament:0xd3b58b, sheath:0x8dc2c5, fascia:0xc7b3a0,
  nerve:0xe9bd55, root:0xe9bd55, autonomic:0x5f6b45, cord:0xffdfab, brain:0xdfa991,
  skin:0xd9a17f, artery:0xdf3245, vein:0x447bc3, lymph:0x69b599, organ:0xc47668, sense:0xe4d6c3,
  bone:0xeadbc0, tooth:0xfaf6e9, cartilage:0x9bbbc1, larynx:0xafc8ca
};
const organColors=[
  [/heart|atrium|ventricle|cardium|papillary/,0xa03941],[/leaflet|fold|ligament/,0xf7d9b3],
  [/lobe_of_.*lung|pleura/,0xd68685],[/trachea|bronch/,0x92c3c4],[/liver/,0x833b36],
  [/kidney|spleen/,0x983d4d],[/gallbladder|bile_duct/,0x68a078],[/colon|ileum|duodenum|jejunum/,0xd58d74],
  [/gland|pancreas|omentum/,0xe8b460],[/iris/,0x48747e],[/pupil/,0x11151c]
];

// Nerve classes differ in lightness as well as hue, so they read without colour vision.
const nerveColors=[
  [/^anterior_root_of_spinal|^motor_root/,0xc0742f],[/^posterior_root_of_spinal|^spinal_ganglion|^sensory_root/,0xf4dd8e],
  [/brachial_plexus/,0xd69a2c]
];

// Tissue lighting: light wraps past the edge of a soft tissue, and "sheen" is a highlight
// drawn out along the strands. Everything else is the standard three.js material.
const lambert='reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
const {lights_physical_pars_fragment:standard}=THREE.ShaderChunk;
if(!standard.includes(lambert))throw Error('This three.js release lights materials differently. Update js/atlas.js');
const lighting='vec3 along = vec3(0.);\nfloat silk = 1.;\n'+standard.replace(lambert,`
  vec3 soft = saturate((dot(geometryNormal, directLight.direction) + gloss.rgb)/(1. + gloss.rgb));
  reflectedLight.directDiffuse += soft * directLight.color * BRDF_Lambert(material.diffuseColor);
  vec3 halfway = normalize(directLight.direction + geometryViewDir);
  float nh = dot(geometryNormal, halfway), th = dot(along, halfway);
  reflectedLight.directSpecular += irradiance * gloss.a * silk * exp(-(th*th*2.8 + max(0., 1. - nh*nh - th*th)*18.)/(nh*nh + .001));`);

// Three programs serve every tissue. Fewer programs mean less waiting at start-up and on the first
// section cut. Attributes that a mesh does not carry read as zero.
const programs={
  // Bones, vessels, organs and everything else without a grain.
  plain:{},
  // Strands run along a muscle and on into its tendon. Their coordinates vary slowly along a bundle.
  // grain.xyz is the main direction of a collagen piece. grain.w is 0 for a muscle, which ends as
  // tendon, 1 for a tendon, which starts as muscle, and 2 for a piece that is collagen throughout.
  strands:{
    vertex:'attribute vec2 _fiber;\nattribute float _shade, _blend;\nuniform vec4 grain;\nvarying vec4 vStrand;\nvarying vec3 vAlong;',
    place:`vStrand = vec4(_fiber*${FIBER_RANGE}., _shade > 0. ? _shade : 1., _blend);\nvAlong = normalMatrix*grain.xyz;`,
    fragment:`varying vec4 vStrand;\nvarying vec3 vAlong;\nuniform vec4 grain;
      const vec3 meat = vec3(${new THREE.Color(colors.muscle).toArray()}), pearl = vec3(${new THREE.Color(colors.tendon).toArray()});`,
    color:`
      float u = vStrand.x, broad = vStrand.y;
      float fine = sin(u + .65*sin(broad*.9)) * (1. - smoothstep(.4, 3., fwidth(u)));
      float bundle = sin(broad) * (1. - smoothstep(.4, 3., fwidth(broad)));
      float tendon = grain.w > 1. ? 1. : saturate(vStrand.w + vStrand.w*(1. - vStrand.w)*(.25*fine + .1*bundle));
      vec3 flesh = grain.w > 0. ? meat : diffuseColor.rgb, collagen = grain.w > 0. ? diffuseColor.rgb : pearl;
      diffuseColor.rgb = mix(flesh, collagen, pow(tendon, 1.25)) * vStrand.z * (1. + .096*fine + .049*bundle);`,
    normal:'silk = smoothstep(.6, 1., tendon);\nalong = normalize(vAlong - dot(vAlong, normal)*normal + vec3(1e-6));',
  },
  // Fascicles follow the angle around the stored axis. Whole numbers of strands leave no seam.
  // Far away, very fine branches widen to about a pixel, by 0.66 mm at most and never close up.
  nerve:{
    vertex:'attribute vec3 _axis;\nattribute float _shade;\nuniform float viewport;\nvarying vec3 vAxis, vRound, vAlong;\nvarying float vShade;',
    place:`
      float pixel = 2.*length((modelViewMatrix*vec4(position, 1.)).xyz)/(projectionMatrix[1][1]*viewport);
      transformed += normal*clamp(pixel - .0004, 0., .00066);
      vAxis = _axis; vRound = normal; vAlong = normalMatrix*_axis; vShade = _shade > 0. ? _shade : 1.;`,
    fragment:'varying vec3 vAxis, vRound, vAlong;\nvarying float vShade;',
    color:`
      vec3 axis = normalize(vAxis), side = normalize(cross(axis, vec3(.31, .17, .94)));
      vec2 ring = normalize(vec2(dot(vRound, side), dot(vRound, cross(axis, side))));
      float turn = atan(ring.y, ring.x), blur = length(fwidth(ring));
      float coarse = 1. - smoothstep(.4, 2.4, 7.*blur), thin = 1. - smoothstep(.4, 2.4, 19.*blur);
      diffuseColor.rgb *= vShade * (1. + .17*coarse*sin(7.*turn) + .1*thin*sin(19.*turn + 1.));`,
    normal:`
      along = normalize(vAlong - dot(vAlong, normal)*normal);
      normal = normalize(normal - cross(along, normal)*(.16*coarse*cos(7.*turn) + .1*thin*cos(19.*turn + 1.)));`,
    glow:'totalEmissiveRadiance += .22*diffuseColor.rgb*pow(1. - abs(dot(normal, normalize(vViewPosition))), 3.);',
  },
};
const built={};
function shaderOf(kind){
  const p=programs[kind], add=(source,chunk,code)=>code?source.replace(`#include <${chunk}>`,`#include <${chunk}>\n${code}`):source;
  return shader=>{
    built[kind]??={
      vertexShader:(p.vertex??'')+'\n'+add(shader.vertexShader,'begin_vertex',p.place),
      fragmentShader:(p.fragment??'')+'\n'+add(add(add(shader.fragmentShader,'color_fragment',p.color),'normal_fragment_maps',p.normal),
        'emissivemap_fragment',p.glow).replace('#include <lights_physical_pars_fragment>',
          (kind==='plain'?'uniform vec4 gloss;':`const vec4 gloss = vec4(${finishes[kind].slice(1)});`)+'\n'+lighting),
    };
    Object.assign(shader,built[kind]);
  };
}
const hooks=Object.fromEntries(Object.keys(programs).map(kind=>[kind,shaderOf(kind)]));
const kinds={
  nerve:'nerve', root:'nerve', autonomic:'nerve',
  muscle:'strands', abdominalSheet:'strands', tendon:'strands', ligament:'strands', aponeurosis:'strands'
};
// Roughness, then how far light wraps in red, green and blue, then the strength of the sheen.
const finishes={
  nerve:[.6,.14,.1,.05,.16], strands:[.8,.2,.07,.06,.3], plain:[.69,0,0,0,0], organ:[.45,.32,.2,.17,0]
};
const viewport={value:1}, measure=()=>{viewport.value=renderer.domElement.height;};
addEventListener('resize',measure); // after the listener in app.js, which sizes the canvas
measure();

function materialOf(tissue,color,grain=[0,0,0],blend=true){
  const kind=kinds[tissue]??'plain', role=tissue==='muscle'?0:blend?1:2;
  const [roughness,...gloss]=finishes[['organ','brain','cord'].includes(tissue)?'organ':kind];
  const mat=new THREE.MeshStandardMaterial({color,roughness:role===2&&kind==='strands'?.62:roughness,side:tissue==='skin'?THREE.FrontSide:THREE.DoubleSide});
  mat.forceSinglePass=true;
  const uniforms={nerve:{viewport},plain:{gloss:{value:new THREE.Vector4(...gloss)}},strands:{grain:{value:new THREE.Vector4(...grain,role)}}}[kind];
  mat.onBeforeCompile=shader=>{Object.assign(shader.uniforms,uniforms);hooks[kind](shader);};
  mat.customProgramCacheKey=()=>kind;
  return mat;
}
// Ask for the programs before they are needed, so the graphics driver compiles them in the background:
// first those on screen, then those for see-through tissue and for the outline around a selection.
const samples=new THREE.Group(), offscreen=new THREE.WebGLRenderTarget(1,1);
function warm(){
  const compile=()=>renderer.compile(samples,camera,scene);
  for(const t of ['bone','muscle','nerve','skin'])samples.add(new THREE.Mesh(new THREE.BufferGeometry(),materialOf(t,0)));
  compile();
  return ()=>{
    const saved=renderer.getRenderTarget();
    renderer.setRenderTarget(offscreen);
    compile();
    renderer.setRenderTarget(saved);
    for(const m of samples.children)Object.assign(m.material,{transparent:true,needsUpdate:true});
    compile();
  };
}

function finish(m){
  const u=m.userData, d=DATA[u.id], g=m.geometry, {tissue,id}=u;
  if(!d||!colors[tissue])throw Error('Unknown atlas structure '+id);
  const named=(d.layer===3?organColors:tissue==='autonomic'?[]:d.layer===5?nerveColors:[]).find(([re])=>re.test(id));
  const mat=materialOf(tissue,named?.[1]??colors[tissue],u.grain,!!g.attributes._blend);
  if(tissue==='muscle' || tissue==='brain'){
    let seed=0;
    for(const c of id)seed=(seed*31+c.charCodeAt(0))%61;
    mat.color.offsetHSL((seed-30)/4300,0,(seed-30)/1900);
  }
  if(kinds[tissue]==='nerve')mat.emissive.copy(mat.color).multiplyScalar(.04);
  m.material=mat;
  const b=g.boundingBox;
  Object.assign(u,{part:d.part,depth:d.depth,layer:d.layer,sex:d.sex,head:b.min.y>1.47,sectionColor:mat.color.clone(),baseEmissive:mat.emissive.clone()});
}

const layout={position:[3],normal:[4,true],fiber:[2,true],axis:[4,true],blend:[1,true],shade:[1,true]};
function buildLayer(decoded){
  const layer=new THREE.Group();
  for(const m of decoded){
    const geometry=new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(m.index,1));
    for(const [key,[size,normalized]] of Object.entries(layout)){
      if(m[key])geometry.setAttribute(key in {position:1,normal:1}?key:'_'+key,new THREE.BufferAttribute(m[key],size,!!normalized));
    }
    geometry.boundingBox=new THREE.Box3(new THREE.Vector3().fromArray(m.min),new THREE.Vector3().fromArray(m.max));
    geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
    const mesh=new THREE.Mesh(geometry,null); // finish() assigns the tissue material
    mesh.name=m.name;
    mesh.matrixAutoUpdate=false; // nothing in the atlas moves
    mesh.userData={name:m.name,...m.extras};
    layer.add(mesh);
  }
  return layer;
}

// `only` limits the atlas to some regions. `view` loads the small model of one ready-made view.
export async function loadAtlas(progress, only, view){
  const root=new THREE.Group(), parts={}, meshes=[];
  const wanted=only && Object.values(DATA).filter(d=>only.includes(d.part));
  const requested=wanted && new Set(wanted.map(d=>d.layer));
  const layers=view?['views/'+view]:files.filter((_,index)=>!requested || requested.has(index+1));
  const warmRest=samples.children.length?()=>{}:warm();
  const loading=readLayers(layers,wanted?.map(d=>d.id));
  let done=0;
  await Promise.all(layers.map(async file=>{
    const layer=buildLayer(await loading.get(file));
    root.add(layer);
    for(const m of layer.children){
      finish(m);
      const part=parts[DATA[m.userData.id].part]??={meshes:0,triangles:0};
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
  setTimeout(warmRest,1500);
  return {parts};
}
