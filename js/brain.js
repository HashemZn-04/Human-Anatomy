// Loaded on first use. All positions are in the atlas's existing metre-scale frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let research;
export async function loadBrain(parts) {
  if (!research) {
    const response = await fetch(new URL('../data/brain-research.json', import.meta.url));
    if (!response.ok) throw Error('Brain research returned ' + response.status);
    const data = await response.json();
    if (!data.sections?.length || !data.profiles || !data.networks || !data.overviews || !data.sources)
      throw Error('Brain research is incomplete');
    research = data;
  }
  return new BrainScene(parts, research);
}

const vec = () => new THREE.Vector3();
const onSide = (m, side) => !side || !m.userData.side || m.userData.side === side;
const sides = ['L', 'R'];
const posterior = 'superior_temporal_gyrus_lateral_part';

function disposeChildren(group) {
  for (const child of group.children) {
    child.geometry.dispose();
    child.material.dispose();
  }
  group.clear();
}

// Integrate triangle centroids by area. Using a simple mean of vertices would bias
// the hubs toward densely tessellated folds. Cache the result per source surface.
const centers = new WeakMap();
function centroid(m) {
  if (centers.has(m)) return centers.get(m);
  const pos = m.geometry.attributes.position, index = m.geometry.index;
  const center = vec(), a = vec(), b = vec(), c = vec(), cross = vec();
  let area = 0;
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(pos, index.getX(i));
    b.fromBufferAttribute(pos, index.getX(i+1));
    c.fromBufferAttribute(pos, index.getX(i+2));
    const weight = cross.subVectors(b,a).cross(c.sub(a)).length();
    // c contains C-A at this point. Recover A+B+C without another allocation.
    center.addScaledVector(a.multiplyScalar(2).add(b).add(c), weight/3);
    area += weight;
  }
  if (area) center.divideScalar(area);
  else m.geometry.boundingBox.getCenter(center);
  m.localToWorld(center);
  centers.set(m, center);
  return center;
}

class BrainScene {
  constructor(parts, data) {
    this.data = data;
    this.active = false;
    this.view = 'anatomy';
    this.network = 'all';
    this.hub = null; // [network, index] of the hub picked out in a network
    this.parts = parts;
    this.byId = Map.groupBy(parts, m => m.userData.id);
    this.landmarks = new THREE.Group();
    this.arcs = new THREE.Group();
    this.arcs.name = 'Functional associations';
    this.members = new Map();
    this.originals = new Map();
    this.bounds = new THREE.Box3();
    for (const m of parts) this.bounds.expandByObject(m);
    this.center = this.bounds.getCenter(vec());
    this.radius = this.bounds.getSize(vec()).length() * .34;
    for (const [id,p] of Object.entries(data.profiles)) {
      if (p.marker) {
        const pair = sides.map(side => {
          const m = new THREE.Mesh(new THREE.SphereGeometry(.0028, 20, 12),
            new THREE.MeshStandardMaterial({ roughness:.55 }));
          m.position.fromArray(p.marker);
          if (side === 'R') m.position.x *= -1;
          parts[0].localToWorld(m.position);
          m.userData = {id, side, label:p.name, source:'schematic'};
          this.landmarks.add(m);
          return m;
        });
        this.byId.set(id, pair);
      }
    }
  }
  enter(scene, meshes) {
    for (const m of meshes) m.visible = false;
    for (const m of this.parts) {
      if (m.userData.cap) m.userData.cap.visible = false;
      this.originals.set(m, m.material);
      m.material = new THREE.MeshStandardMaterial({ roughness:.74 });
    }
    this.active = true;
    scene.add(this.landmarks, this.arcs);
  }
  leave() {
    this.active = false;
    for (const [m, original] of this.originals) {
      m.material.dispose();
      m.material = original;
    }
    this.landmarks.removeFromParent();
    this.arcs.removeFromParent();
    disposeChildren(this.landmarks);
    disposeChildren(this.arcs);
    this.originals.clear();
  }
  profile(id) {
    return Object.hasOwn(this.data.profiles,id) ? this.data.profiles[id] : null;
  }
  system(id) {
    const {networks,overviews} = this.data;
    return Object.hasOwn(networks,id) ? networks[id] : Object.hasOwn(overviews,id) ? overviews[id] : null;
  }
  resolve(id, side) {
    const p = this.profile(id);
    const ids = p?.ids.length ? p.ids : [id];
    return ids.flatMap(key => this.byId.get(key) || []).filter(m => onSide(m,side));
  }
  color(m, state) {
    const mat = m.material;
    if (!mat.emissive) return;
    const active = state.group.has(m) || this.members.has(m);
    mat.emissive.copy(mat.color).multiplyScalar(state.hoverGroup.has(m) ? .21 : active ? .09 : 0);
  }
  refresh(state) {
    const networks = this.view === 'networks', hits = [];
    for (const m of this.parts) {
      const key = this.members.get(m), mat = m.material;
      const selected = state.group.has(m);
      const dim = networks ? !key : !!state.sel && !selected;
      m.visible = networks || (!state.hidden.has(m) && (!state.isolated || selected));
      if (!m.visible) continue;
      const cut = selected && state.sel.id === 'wernicke' && m.userData.id === posterior;
      if (cut !== !!mat.clippingPlanes) {
        // A posterior half is an illustrative extent, not a functional boundary.
        const mid = cut && new THREE.Box3().setFromObject(m).getCenter(vec()).z;
        mat.clippingPlanes = cut ? [new THREE.Plane(new THREE.Vector3(0,0,-1),mid)] : null;
        mat.needsUpdate = true;
      }
      if (mat.transparent !== dim) {
        mat.transparent = dim;
        mat.depthWrite = !dim;
        mat.needsUpdate = true;
      }
      mat.opacity = dim ? (networks ? .04 : .047) : 1;
      mat.color.set(key ? this.data.networks[key].color : selected ? '#4b9bdb' : dim ? '#a6b4c4' : '#aba49f');
      if (key) mat.color.multiplyScalar(this.inHub(m) ? .62 : .24);
      this.color(m,state);
      if (!dim) hits.push(m);
    }
    for (const m of this.landmarks.children) {
      m.visible = state.group.has(m);
      if (m.visible) {
        m.material.color.set('#efad47');
        this.color(m,state);
        hits.push(m);
      }
    }
    return [...this.arcs.children, ...hits];
  }
  inHub(m) {
    const hub = this.hub && this.data.networks[this.hub[0]].hubs[this.hub[1]];
    return !!hub && hub.ids.includes(m.userData.id) && onSide(m,hub.side);
  }
  showNetwork(id) {
    this.hub = null;
    this.members.clear();
    disposeChildren(this.arcs);
    if (!id) { this.view = 'anatomy'; return; }
    this.view = 'networks';
    this.network = id;
    const {networks} = this.data, overview = this.system(id).members;
    const roots = {};
    for (const key of overview || [id]) {
      const n = networks[key], tubes = [], nodes = [], rings = [], labels = [], picks = [];
      // Language leads on the left in most people, so its hubs name a side.
      const hubs = n.hubs.map(h => h.ids.flatMap(i => this.byId.get(i) || []).filter(m => onSide(m,h.side)));
      for (const m of hubs.flat()) if (!this.members.has(m)) this.members.set(m,key);
      roots[key] = {};
      for (const side of sides) {
        const points = hubs.map((group,i) => {
          const ms = group.filter(m => onSide(m,side));
          if (!ms.length || (n.hubs[i].side && n.hubs[i].side !== side)) return null;
          const pt = ms.reduce((v,m) => v.add(centroid(m)),vec()).divideScalar(ms.length);
          const radius = overview ? .00155 : .002;
          labels.push(n.hubs[i].name + (ms.some(m => m.userData.side) ? (side === 'L' ? ' (left)' : ' (right)') : ''));
          picks.push([key,i]);
          nodes.push(new THREE.SphereGeometry(radius, 12, 8).translate(...pt.toArray()));
          rings.push(new THREE.SphereGeometry(radius+.00055, 12, 8).translate(...pt.toArray()));
          return pt;
        });
        roots[key][side] = points;
        for (const [a,b] of n.edges) {
          if (points[a] && points[b]) tubes.push(this.curve(points[a],points[b],overview ? .00045 : .00075));
        }
      }
      this.batch(tubes, key, n.color, 100, overview ? .88 : 1);
      this.batch(rings, key, '#151e2b', 102, .95, labels, picks);
      this.batch(nodes, key, new THREE.Color(n.color).lerp(new THREE.Color(),.24), 103, 1, labels, picks);
    }
    // White curves stand for exchange between networks. The panel carries their key.
    const between = (this.system(id).links || []).flatMap(([a,i,b,j]) => sides.map(side => [roots[a]?.[side][i],roots[b]?.[side][j]]))
      .filter(([a,b]) => a && b && a.distanceTo(b) > .001).map(([a,b]) => this.curve(a,b,.0006));
    this.batch(between, id, '#e6edf5', 101, .85);
  }
  curve(a,b,width) {
    const via = a.clone().lerp(b,.5);
    const outward = via.clone().sub(this.center).normalize();
    via.addScaledVector(outward, .19*a.distanceTo(b)).y += .009;
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, via, b]), 24, width, 6, false);
  }
  // Three draw calls per network, regardless of edge count.
  batch(geometries, network, color, order, opacity, labels, picks) {
    if (!geometries.length) return;
    const geometry = mergeGeometries(geometries);
    const mat = new THREE.MeshBasicMaterial({color,transparent:true,depthTest:false,depthWrite:false,opacity,toneMapped:false});
    const mesh = new THREE.Mesh(geometry,mat);
    mesh.userData = {network, label:this.system(network).name, kind:order >= 102 ? 'hubs' : 'arcs'};
    if (labels) {
      Object.assign(mesh.userData, { labels, picks });
      mesh.userData.facesPerHub = geometries[0].index.count/3;
    }
    mesh.renderOrder = order;
    this.arcs.add(mesh);
  }
  // Preserve individual hub identities in each batch. The nodes and curves
  // are drawn in front of the surface, so prefer them when hit testing too.
  networkHit(hits) {
    let best;
    for (const h of hits) {
      if (!best || h.object.renderOrder > best.object.renderOrder ||
          (h.object.renderOrder === best.object.renderOrder && h.distance < best.distance)) best = h;
    }
    if (!best) return null;
    const d = best.object.userData;
    if (d.labels) {
      const i = Math.floor(best.faceIndex/d.facesPerHub);
      d.label = this.system(d.network).short + ' · ' + d.labels[i];
      d.pick = d.picks[i];
    }
    return best;
  }
}
