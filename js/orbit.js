import * as THREE from 'three';

const X = new THREE.Vector3(1,0,0), Y = new THREE.Vector3(0,1,0), Z = new THREE.Vector3(0,0,1);
const clamp = THREE.MathUtils.clamp;

// Local yaw and pitch transport the camera's up vector across either pole.
// Presets can also explicitly square the camera to an anatomical plane.
export function orientation(eye, target, up = Y) {
  const dir = eye.clone().sub(target).normalize();
  if (Math.abs(dir.dot(up)) > .999999) up = new THREE.Vector3(0, 0, dir.y > 0 ? -1 : 1);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, target, up));
}

export class FreeOrbit extends THREE.EventDispatcher {
  constructor(camera, canvas, target, reducedMotion) {
    super();
    this.object = camera;
    this.target = target.clone();
    this.minDistance = .001;
    this.maxDistance = 7;
    this.enabled = true;
    this.reducedMotion = reducedMotion;
    this.rotation = new THREE.Vector2();
    this.lastPosition = camera.position.clone();
    this.lastTarget = target.clone();
    this.lastRotation = camera.quaternion.clone();
    this.offset = new THREE.Vector3();
    this.axis = new THREE.Vector3();
    camera.quaternion.copy(orientation(camera.position, target));

    const pointers = new Map();
    const gesture = () => {
      const [a, b] = pointers.values();
      return b ? { x:(a.x+b.x)/2, y:(a.y+b.y)/2, span:Math.hypot(a.x-b.x,a.y-b.y) } : a;
    };
    const start = () => {
      this.stop();
      this.dispatchEvent({type:'start'});
    };
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('pointerdown', e => {
      if (!this.enabled) return;
      start();
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x:e.clientX, y:e.clientY, button:e.button });
    });
    const end = e => {
      if (pointers.delete(e.pointerId) && !pointers.size) this.dispatchEvent({type:'end'});
    };
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(name, end);
    canvas.addEventListener('pointermove', e => {
      if (!this.enabled || !pointers.has(e.pointerId)) return;
      const before = gesture();
      pointers.set(e.pointerId, { x:e.clientX, y:e.clientY, button:pointers.get(e.pointerId).button });
      const now = gesture(), dx = now.x-before.x, dy = now.y-before.y;
      if (pointers.size > 1 || now.button === 2 || e.shiftKey || e.ctrlKey || e.metaKey) {
        this.pan(dx, dy);
        if (now.span && before.span) this.zoom(before.span / now.span, now.x, now.y);
      } else if (now.button === 1) this.zoom(Math.exp(.01 * dy));
      else {
        const radians = Math.PI * 1.6 / Math.max(1, canvas.clientHeight);
        this.rotation.x -= dx * radians;
        this.rotation.y -= dy * radians;
      }
    });
    canvas.addEventListener('wheel', e => {
      if (!this.enabled) return;
      e.preventDefault();
      start();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1);
      const sensitivity = .00055 + .00075 * Math.min(1,this.getDistance()/.12);
      this.zoom(Math.exp(clamp(dy * sensitivity * (e.ctrlKey ? 5 : 1), -.55, .55)), e.clientX, e.clientY);
      this.dispatchEvent({type:'end'});
    }, { passive:false });
  }
  stop() { this.rotation.set(0,0); }
  getDistance() { return this.object.position.distanceTo(this.target); }
  getPolarAngle() {
    return Math.acos(clamp((this.object.position.y-this.target.y)/this.getDistance(), -1, 1));
  }
  getAzimuthalAngle() {
    return Math.atan2(this.object.position.x-this.target.x, this.object.position.z-this.target.z);
  }
  pan(dx, dy) {
    const camera = this.object;
    const scale = 2 * this.getDistance() * Math.tan(camera.fov * Math.PI / 360) / innerHeight;
    const shift = this.offset.set(-dx,dy,0).applyQuaternion(camera.quaternion).multiplyScalar(scale);
    camera.position.add(shift);
    this.target.add(shift);
  }
  // Anchor the zoom at the pointer on the plane through the current target,
  // including the asymmetric projection used when panels are open.
  zoom(factor, x, y) {
    const camera = this.object, old = this.getDistance();
    const distance = clamp(old * factor, this.minDistance, this.maxDistance);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      const p = camera.projectionMatrix.elements;
      this.offset.set((2*x/innerWidth-1+p[8])/p[0], (1-2*y/innerHeight+p[9])/p[5], 0);
      this.target.addScaledVector(this.offset.applyQuaternion(camera.quaternion), old-distance);
    }
    camera.position.copy(this.target).addScaledVector(this.axis.copy(Z).applyQuaternion(camera.quaternion), distance);
  }
  update() {
    const camera = this.object, q = camera.quaternion;
    // Support exact camera coordinates supplied by ?cam or the test API.
    const delta = this.offset.subVectors(camera.position, this.target);
    const distance = clamp(delta.length(), this.minDistance, this.maxDistance);
    const back = this.axis.copy(Z).applyQuaternion(q);
    if (delta.lengthSq() && delta.normalize().dot(back) < 1 - 1e-12) {
      q.premultiply(new THREE.Quaternion().setFromUnitVectors(back, delta));
    }
    if (this.rotation.lengthSq() > 1e-10) {
      const fraction = this.reducedMotion.matches ? 1 : .42;
      q.multiply(new THREE.Quaternion().setFromAxisAngle(Y, this.rotation.x*fraction));
      q.multiply(new THREE.Quaternion().setFromAxisAngle(X, this.rotation.y*fraction)).normalize();
      this.rotation.multiplyScalar(1-fraction);
    }
    camera.up.copy(Y).applyQuaternion(q);
    camera.position.copy(this.target).addScaledVector(back.copy(Z).applyQuaternion(q), distance);
    if (this.lastPosition.distanceToSquared(camera.position) < 1e-20 &&
        this.lastTarget.distanceToSquared(this.target) < 1e-20 &&
        this.lastRotation.angleTo(q) < 1e-7) return false;
    this.lastPosition.copy(camera.position);
    this.lastTarget.copy(this.target);
    this.lastRotation.copy(q);
    camera.updateMatrixWorld();
    return true;
  }
}
