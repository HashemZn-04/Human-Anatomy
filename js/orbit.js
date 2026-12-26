import * as THREE from 'three';

const X = new THREE.Vector3(1,0,0), Y = new THREE.Vector3(0,1,0), Z = new THREE.Vector3(0,0,1);
const clamp = THREE.MathUtils.clamp;
const POLE = .008, CUSHION = .08, RATE = 18;
const storageKey = 'anatomy.orbit';

// At a pole there is no unique longitude. Keep the approach heading there.
export function angles(offset, heading = 0) {
  const radius = Math.hypot(offset.x,offset.z);
  return {
    theta: radius > 1e-12 ? Math.atan2(offset.x,offset.z) : heading,
    phi: clamp(Math.atan2(radius,offset.y),POLE,Math.PI-POLE),
  };
}

// Yaw around world Y, then pitch around the yawed X. No local Z rotation.
// Using the same factorisation for drags AND camera flights keeps the horizon level.
const euler = new THREE.Euler(0,0,0,'YXZ');
export function level(q,theta,phi) {
  return q.setFromEuler(euler.set(phi - Math.PI/2,theta,0,'YXZ'));
}

function pitchStep(phi,delta) {
  const left = (delta < 0 ? phi : Math.PI-phi) - POLE;
  const weight = .15 + .85 * THREE.MathUtils.smoothstep(left,0,CUSHION);
  return clamp(phi + delta*weight,POLE,Math.PI-POLE);
}

export class OrbitController extends THREE.EventDispatcher {
  constructor(camera,canvas,target,reducedMotion,schedule,hitAt) {
    super();
    this.object = camera;
    this.canvas = canvas;
    this.target = target.clone();
    this.minDistance = .001;
    this.maxDistance = 8; // the whole body above a half-height phone sheet needs 7.7
    this.enabled = true;
    this.reducedMotion = reducedMotion;
    this.schedule = schedule;
    this.hitAt = hitAt;
    this.mode = 'turntable';
    try {
      if (localStorage.getItem(storageKey) === 'free') this.mode = 'free';
    } catch { /* Storage can be blocked. */ }
    this.rotation = new THREE.Vector2();
    this.wheel = 0;
    this.anchor = null;
    this.pointers = new Map();
    this.offset = new THREE.Vector3();
    this.axis = new THREE.Vector3();
    this.step = new THREE.Quaternion();
    this.lastPosition = camera.position.clone();
    this.lastTarget = target.clone();
    this.lastRotation = camera.quaternion.clone();
    this.align();
    this.bind();
  }
  setMode(mode) {
    if (!['turntable','free'].includes(mode) || this.mode === mode) return;
    this.stop();
    this.dispatchEvent({type:'start'});
    this.mode = mode;
    if (mode === 'turntable') this.align();
    try { localStorage.setItem(storageKey,mode); } catch { /* Session only. */ }
    this.dispatchEvent({type:'mode'});
    this.schedule();
  }
  align() {
    const camera = this.object, offset = this.offset.subVectors(camera.position,this.target);
    const distance = clamp(offset.length(),this.minDistance,this.maxDistance);
    const {theta,phi} = angles(offset);
    level(camera.quaternion,theta,phi);
    this.place(distance);
  }
  place(distance) {
    const camera = this.object;
    camera.position.copy(this.target).addScaledVector(this.axis.copy(Z).applyQuaternion(camera.quaternion),distance);
  }
  getDistance() { return this.object.position.distanceTo(this.target); }
  getPolarAngle() {
    const v = this.offset.subVectors(this.object.position,this.target);
    return Math.atan2(Math.hypot(v.x,v.z),v.y);
  }
  getAzimuthalAngle() {
    return Math.atan2(this.object.position.x-this.target.x,this.object.position.z-this.target.z);
  }
  stop() {
    this.rotation.set(0,0);
    this.wheel = 0;
    this.anchor = null;
  }
  get pending() { return this.rotation.lengthSq()>0 || this.wheel!==0; }
  bind() {
    const {canvas,pointers} = this;
    const gesture = () => {
      const [a,b] = pointers.values();
      return b ? {x:(a.x+b.x)/2,y:(a.y+b.y)/2,span:Math.hypot(a.x-b.x,a.y-b.y)} : a;
    };
    canvas.addEventListener('contextmenu',e => e.preventDefault());
    canvas.addEventListener('pointerdown',e => {
      if (!this.enabled) return;
      this.stop();
      this.dispatchEvent({type:'start'});
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,button:e.button});
    });
    const end = e => {
      if (!pointers.delete(e.pointerId)) return;
      if (e.type !== 'pointerup') this.stop();
      if (!pointers.size) this.dispatchEvent({type:'end'});
    };
    for (const name of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(name,end);
    canvas.addEventListener('pointermove',e => {
      const contact = pointers.get(e.pointerId);
      if (!this.enabled || !contact) return;
      const before = gesture();
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,button:contact.button});
      const now = gesture(), dx = now.x-before.x, dy = now.y-before.y;
      if (pointers.size>1 || now.button===2 || e.shiftKey || e.ctrlKey || e.metaKey) {
        this.rotation.set(0,0);
        this.pan(dx,dy);
        if (now.span && before.span) {
          // Pinching is a direct gesture. Move the image with the fingers.
          const log = clamp(Math.log(before.span/now.span),-.13,.13);
          this.dolly(log,now.x,now.y,null);
        }
      } else if (now.button===1) {
        this.queueZoom(.01*dy,now.x,now.y);
      } else {
        const size = Math.max(1,Math.min(canvas.clientWidth,canvas.clientHeight));
        const gain = .62 + .38*THREE.MathUtils.smoothstep(this.getDistance(),0,.4);
        const radians = Math.PI*1.35*gain/size;
        // Bound the backlog too. A large burst cannot leave seconds of queued rotation.
        this.rotation.x = clamp(this.rotation.x-dx*radians,-.21,.21);
        this.rotation.y = clamp(this.rotation.y-dy*radians,-.21,.21);
      }
      this.schedule();
    });
    canvas.addEventListener('wheel',e => {
      if (!this.enabled || !e.deltaY) return;
      e.preventDefault();
      this.dispatchEvent({type:'start'});
      const unit = e.deltaMode===1 ? 16 : e.deltaMode===2 ? canvas.clientHeight : 1;
      this.queueZoom(e.deltaY*unit*(e.ctrlKey ? .004 : .00145),e.clientX,e.clientY);
      this.dispatchEvent({type:'end'});
    },{passive:false});
  }
  pan(dx,dy) {
    const camera = this.object;
    const scale = 2*this.getDistance()*Math.tan(camera.fov*Math.PI/360)/this.canvas.clientHeight;
    const shift = this.offset.set(-dx,dy,0).applyQuaternion(camera.quaternion).multiplyScalar(scale);
    camera.position.add(shift);
    this.target.add(shift);
  }
  queueZoom(log,x,y) {
    // Sample a surface once per wheel gesture, at most once per rendered frame.
    if (!this.wheel || Math.abs(x-this.x)+Math.abs(y-this.y)>1 || Math.sign(this.wheel)!==Math.sign(log)) {
      this.anchor = null;
    }
    this.x=x; this.y=y;
    this.wheel = clamp(this.wheel + clamp(log,-.28,.28),-.55,.55);
    this.schedule();
  }
  dolly(log,x,y,point) {
    const camera=this.object, back=this.axis.copy(Z).applyQuaternion(camera.quaternion);
    const depth = point ? this.offset.subVectors(camera.position,point).dot(back) : this.getDistance();
    if (depth<=0) return;
    const dist = clamp(depth*Math.exp(log),this.minDistance,this.maxDistance);
    if (point) {
      // A similarity about the hit fixes its exact screen position. Set the pivot
      // depth to the same surface so a subsequent orbit is local to the specimen.
      camera.position.lerp(point,1-dist/depth);
      this.target.copy(camera.position).addScaledVector(back,-dist);
    } else {
      const p=camera.projectionMatrix.elements;
      this.offset.set((2*x/this.canvas.clientWidth-1+p[8])/p[0],
        (1-2*y/this.canvas.clientHeight+p[9])/p[5],0);
      this.target.addScaledVector(this.offset.applyQuaternion(camera.quaternion),depth-dist);
      this.place(dist);
    }
  }
  rotate(dt,alpha) {
    const camera=this.object, q=camera.quaternion, pending=this.rotation;
    const snap = !this.pointers.size || this.reducedMotion.matches;
    const cap = Math.min(.075,4.5*dt);
    const dx = clamp(pending.x*(snap ? 1 : alpha),-cap,cap);
    const dy = clamp(pending.y*(snap ? 1 : alpha),-cap,cap);
    const distance=this.getDistance();
    if (this.mode==='turntable') {
      const phi=this.getPolarAngle();
      level(q,this.getAzimuthalAngle()+dx,pitchStep(phi,dy));
    } else {
      q.multiply(this.step.setFromAxisAngle(Y,dx));
      q.multiply(this.step.setFromAxisAngle(X,dy)).normalize();
    }
    this.place(distance);
    pending.x-=dx; pending.y-=dy;
    if (snap || pending.lengthSq()<1e-9) pending.set(0,0);
  }
  update(dt=1/60) {
    const camera=this.object, q=camera.quaternion;
    // Exact external coordinates (?cam, restored frames and the viewer API).
    const delta=this.offset.subVectors(camera.position,this.target);
    const distance=delta.length(), back=this.axis.copy(Z).applyQuaternion(q);
    if (distance && delta.normalize().dot(back)<1-1e-12) {
      if (this.mode==='turntable') this.align();
      else q.premultiply(this.step.setFromUnitVectors(back,delta));
    }
    if (distance<this.minDistance || distance>this.maxDistance) this.place(clamp(distance,this.minDistance,this.maxDistance));
    const alpha = this.reducedMotion.matches ? 1 : 1-Math.exp(-RATE*dt);
    if (this.rotation.lengthSq()>0) this.rotate(dt,alpha);
    if (this.wheel) {
      const move = this.reducedMotion.matches ? this.wheel : clamp(this.wheel*alpha,-.13,.13);
      if (move<0 && this.anchor===null) this.anchor=this.hitAt(this.x,this.y)?.point ?? false;
      this.dolly(move,this.x,this.y,this.anchor);
      this.wheel-=move;
      if (Math.abs(this.wheel)<.0001 || (move<0 && this.getDistance()<=this.minDistance+1e-9) ||
          (move>0 && this.getDistance()>=this.maxDistance-1e-9)) this.wheel=0;
    }
    camera.up.copy(Y).applyQuaternion(q);
    if (this.lastPosition.distanceToSquared(camera.position)<1e-20 &&
        this.lastTarget.distanceToSquared(this.target)<1e-20 &&
        this.lastRotation.angleTo(q)<1e-7) return false;
    this.lastPosition.copy(camera.position);
    this.lastTarget.copy(this.target);
    this.lastRotation.copy(q);
    camera.updateMatrixWorld();
    return true;
  }
}
