// Material presets. Builders pass a preset name ('muscle', 'bone', ...) or a colour string / {color, roughness, ...}.
import * as THREE from 'three';

export const LOOKS = {
  skin: { color: '#e4b89e', roughness: 0.6, vertexColors: true },
  muscle: { color: '#b6423d', roughness: 0.5, fibres: true },
  muscleDeep: { color: '#9e3532', roughness: 0.52, fibres: true },
  tendon: { color: '#e9e1cc', roughness: 0.32, fibres: true },
  ligament: { color: '#dcd3bb', roughness: 0.4, fibres: true },
  fascia: { color: '#e6dccb', roughness: 0.45 },
  bone: { color: '#ece2cf', roughness: 0.72 },
  cartilage: { color: '#bcd9e0', roughness: 0.3 },
  disc: { color: '#c9dbe0', roughness: 0.35 },
  tooth: { color: '#f5f1e4', roughness: 0.22 },
  nerve: { color: '#f2d24b', roughness: 0.38 },
  ganglion: { color: '#e8b93a', roughness: 0.4 },
  cord: { color: '#f1e3ad', roughness: 0.4 },
  artery: { color: '#cf2f3f', roughness: 0.32 },
  vein: { color: '#3557b8', roughness: 0.32 },
  portal: { color: '#6a4bb3', roughness: 0.32 },
  lymph: { color: '#79c25f', roughness: 0.38 },
  gland: { color: '#c8846a', roughness: 0.45 },
  organ: { color: '#c97b6b', roughness: 0.42 },
  mucosa: { color: '#e09a8a', roughness: 0.38 },
  fat: { color: '#f0d37a', roughness: 0.5 },
  air: { color: '#9cc7de', roughness: 0.2 }, // sinuses, airways shown as hollow casts
  fluid: { color: '#7dc0ee', roughness: 0.2 }, // ventricles, CSF
  grey: { color: '#c9a7a0', roughness: 0.6 }, // grey matter
  white: { color: '#efe9dc', roughness: 0.7 }, // white matter
};

let fibreMap = null;
// Tileable normal map of fine parallel fibres running along the texture's V axis (the sweep / patch length).
function fibres() {
  if (fibreMap) return fibreMap;
  const n = 128, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d'), img = g.createImageData(n, n), hash = i => { const s = Math.sin(i * 127.1) * 43758.5453; return s - Math.floor(s); };
  const h = x => 0.5 * Math.sin((x / n) * Math.PI * 2 * 14 + hash(Math.floor(x / 4)) * 3) + 0.35 * Math.sin((x / n) * Math.PI * 2 * 37);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const wob = 2 * Math.sin((y / n) * Math.PI * 2 * 2 + x * 0.05), dx = h(x + 1 + wob) - h(x - 1 + wob), nx = -dx * 0.6, l = Math.hypot(nx, 1), i = (y * n + x) * 4;
    img.data[i] = 128 + (127 * nx) / l; img.data[i + 1] = 128; img.data[i + 2] = 128 + 127 / l; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  fibreMap = new THREE.CanvasTexture(c);
  fibreMap.wrapS = fibreMap.wrapT = THREE.RepeatWrapping;
  fibreMap.colorSpace = THREE.NoColorSpace;
  return fibreMap;
}

// A fresh material per mesh (opacity, highlight and clipping are per mesh).
export function material(look = 'organ', geometry) {
  const L = typeof look === 'string' ? (LOOKS[look] ?? { color: look }) : look;
  const m = new THREE.MeshStandardMaterial({ color: L.color, roughness: L.roughness ?? 0.5, metalness: 0, vertexColors: !!(L.vertexColors && geometry?.attributes.color) });
  if (L.fibres && geometry?.attributes.uv) {
    m.normalMap = fibres();
    m.normalScale.set(0.45, 0.45);
  }
  return m;
}
