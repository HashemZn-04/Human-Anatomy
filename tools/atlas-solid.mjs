// Is a point inside a closed surface, and how far from its wall? Used to route the schematic
// pieces and to check them.
import { registerHooks } from 'node:module';
import * as THREE from '../vendor/three.module.js';
registerHooks({resolve(specifier,ctx,next){
  if(specifier==='three')return {url:new URL('../vendor/three.module.js',import.meta.url).href,shortCircuit:true};
  return next(specifier,ctx);
}});
export const { MeshBVH }=await import('../vendor/bvh.module.js');
// Four of five rays must leave through the back of a face. One may slip through a hole.
const rays=[[.31,.87,.38],[-.72,.21,.66],[.18,-.54,-.82],[.88,-.31,.12],[-.36,.42,-.83]].map(d=>new THREE.Vector3(...d).normalize());
export class Solid {
  constructor(geo){
    this.geo=geo;
    this.box=(geo.boundingBox??(geo.computeBoundingBox(),geo.boundingBox)).clone();
  }
  // Signed distance: positive inside. `point` is the nearest place on the wall.
  probe(p){
    this.bvh??=new MeshBVH(new THREE.BufferGeometry().setAttribute('position',this.geo.attributes.position).setIndex(this.geo.index.clone()));
    const votes=rays.filter(d=>{
      const hit=this.bvh.raycastFirst(new THREE.Ray(p,d),THREE.DoubleSide);
      return hit&&hit.face.normal.dot(d)>0;
    }).length;
    const {distance,point}=this.bvh.closestPointToPoint(p);
    return {depth:votes>3?distance:-distance,point};
  }
}
