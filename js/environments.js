// One opaque sky draw, with the ground evaluated by ray/plane intersection.
// No floor geometry enters the depth buffer, picking list or outline mask.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const rigs = {
  holo: {
    key: [0xfff9f5, 1.7, 2, 4, 3], fill: [0xc6deff, .45, -4, 1, 2],
    rim: [0x8fbaff, 1.4, -3, 2, -3], hemisphere: [0xdbe7ff, 0x42322c, .85], ambient: .53,
  },
  forest: {
    key: [0xffe4bd, 2.05, -2, 4, 3], fill: [0xc4e8ff, .68, 3, 2, 2],
    rim: [0xffe5ae, 1.35, -2, 3, -4], hemisphere: [0xe1f2ff, 0x55483b, .8], ambient: .52,
  },
  alaska: {
    key: [0xfff8e9, 1.95, -3, 3, 4], fill: [0xc1deff, .54, 4, 1, 1],
    rim: [0xb0ddff, 1.55, 3, 3, -4], hemisphere: [0xd5edff, 0x415564, .87], ambient: .52,
  },
};

const vertex = `
  varying vec3 ray;
  void main() {
    ray = position;
    vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
    gl_Position = clip.xyww;
  }`;

const studio = `
  float grid(vec2 p) {
    vec2 pixel = max(fwidth(p), vec2(0.0001));
    vec2 dist = abs(fract(p + .5) - .5) / pixel;
    vec2 line = (1. - smoothstep(vec2(0.), vec2(1.), dist)) *
                (1. - smoothstep(vec2(.08), vec2(.45), pixel));
    return max(line.x, line.y);
  }
  vec3 studio(vec3 d, vec2 ground, float floorFade) {
    vec2 axis = (mat3(viewMatrix) * d).xy;
    float halo = exp(-10. * dot(axis, axis));
    vec3 sky = mix(vec3(.047, .057, .075), vec3(.157, .196, .244), halo);
    float r = length(ground);
    float cells = .043 * grid(ground * 10.) + .063 * grid(ground * 2.);
    float rim = abs(r - .30) / max(.001, fwidth(r));
    float ring = .26 * (1. - smoothstep(.35, 1.5, rim)) + .08 * exp(-14. * abs(r - .30));
    float pool = exp(-2.1 * r * r) * .091;
    float fade = floorFade * (1. - smoothstep(.5, 3.6, r));
    sky += vec3(.51, .76, 1.) * (cells + ring + pool) * fade;
    return sky;
  }
`;

const landscape = `
  uniform sampler2D horizon;
  uniform sampler2D noiseMap;
  uniform bool horizonReady;
  float noise2D(vec2 p) { return texture2D(noiseMap, p / 256.).r; }
  float detail(vec2 p) {
    return .56 * noise2D(p) + .29 * noise2D(p * 3.13) + .15 * noise2D(p * 8.71);
  }
  // The cylindrical panorama covers the horizon only. Explicit LOD prevents
  // the wrap seam and the zenith from bleeding into the surrounding sky.
  vec4 panorama(vec3 d) {
    float u = dot(d.xz, d.xz) < 1.e-10 ? .5 : .5 + atan(d.x, -d.z) / 6.2831853;
    if (!horizonReady) return vec4(.077, .112, .134, .74);
    float v = (.5 - d.y) / .6;
    return textureLod(horizon, vec2(u, v), 0.);
  }
  float clouds(vec3 d) {
    vec2 p = d.xz * 3. / (max(0., d.y) + .085);
    return smoothstep(.36, .76, detail(p)) * smoothstep(.00, .16, d.y);
  }
`;

const forest = `
  vec3 forest(vec3 d, vec2 ground, float floorFade) {
    vec3 sun = normalize(vec3(-.335, .194, -1.));
    float facing = max(0., dot(sun, d));
    float haze = exp(-4.8 * max(0., d.y));
    vec3 sky = mix(vec3(.18, .34, .41), vec3(.87, .89, .74), haze);
    sky += vec3(.20, .20, .17) * clouds(d);
    vec4 trees = panorama(d);
    vec3 color = sky * (1. - trees.a) + trees.rgb;
    float angle = atan(sun.x*d.z - sun.z*d.x, sun.y - d.y);
    float shafts = noise2D(vec2(24.*angle, .5)) * smoothstep(.0, .25, sun.y - d.y);
    color += vec3(.39, .303, .147) * pow(facing, 30.) * (.9 + .44 * shafts);
    color += vec3(.62, .53, .32) * pow(facing, 425.) * (1. - .8 * trees.a);
    float lichen = detail(ground * 5.);
    float sunlight = smoothstep(.34, .75, detail(ground * 1.65)) * smoothstep(.26, .8, lichen);
    vec3 moss = mix(vec3(.056, .102, .082), vec3(.23, .263, .153), lichen);
    moss += vec3(.146, .123, .061) * sunlight + .058 * (detail(ground * 81.) - .5);
    float earth = floorFade * smoothstep(.047, .18, -d.y);
    return mix(color, moss, earth);
  }
`;

const alpine = `
  vec3 alpine(vec3 d, vec2 ground, float floorFade) {
    float incidence = clamp(-d.y, 0., 1.);
    float fresnel = .12 + .82 * pow(1. - incidence, 5.);
    vec2 wind = ground * vec2(12., 86.);
    float swell = detail(wind) - .5;
    vec2 ripple = vec2(.017, .058) * swell * smoothstep(.0, .055, incidence);
    // Fade the reflected colour, never the ray. Blending opposite directions
    // sweeps the mountains across the lake and collapses the ray at nadir.
    vec3 r = normalize(vec3(d.x + ripple.x, abs(d.y + ripple.y), d.z));
    vec3 sky = mix(vec3(.159, .35, .554), vec3(.88, .918, .94), exp(-5. * max(0.,r.y)));
    sky += vec3(.30, .25, .207) * (clouds(r) + pow(max(0., dot(r, normalize(vec3(-.43,.31,-1.)))), 18.));
    vec4 peaks = panorama(r);
    vec3 vista = sky * (1. - peaks.a) + peaks.rgb;
    vec3 deep = vec3(.026, .107, .152);
    vec3 water = mix(deep, vista * vec3(.79, .9, .98), fresnel);
    water += (.054 + .075 * fresnel) * swell;
    if (incidence > 0. && floorFade < 1.) {
      vec4 shore = panorama(d);
      vista = shore.rgb + (1. - shore.a) * vec3(.88, .918, .94);
    }
    return mix(vista, water, floorFade);
  }
`;

// One uniform switches environments without recompiling or synchronising
// with the GPU when a different setting is selected.
const fragment = `
  varying vec3 ray;
  uniform int mode;
  ${studio}
  ${landscape}
  ${forest}
  ${alpine}
  void main() {
    vec3 d = normalize(ray);
    // Fade the grid, moss, water and contact shadow over the last 8 cm.
    // Keep intersections finite at grazing angles and suppress all upward rays.
    vec2 ground = cameraPosition.xz + d.xz * max(cameraPosition.y, 0.) / max(-d.y, .001);
    float floorFade = smoothstep(0., .08, cameraPosition.y) * smoothstep(0., .004, -d.y);
    vec3 c;
    if (mode == 0) c = studio(d, ground, floorFade);
    else if (mode == 1) c = forest(d, ground, floorFade);
    else c = alpine(d, ground, floorFade);
    c *= 1. - .49 * floorFade * exp(-28. * dot(ground, ground));
    // A small amount of static grain breaks up banding in the dark gradients.
    c += (fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) - .5) / 255.;
    gl_FragColor = vec4(c * (.217 + .42 * c * c), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function noiseTexture() {
  let seed = 783;
  const data = new Uint8Array(256 * 256);
  for (let i = 0; i < data.length; i++) {
    seed = Math.imul(seed, 1664525) + 1013904223;
    data[i] = seed >>> 24;
  }
  const texture = new THREE.DataTexture(data, 256, 256, THREE.RedFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

async function landscapeTexture(id, maxWidth) {
  const width = Math.min(8192, THREE.MathUtils.floorPowerOfTwo(maxWidth));
  let image;
  if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined') {
    let worker;
    try {
      worker = new Worker(new URL('./landscape.js', import.meta.url), { type: 'module' });
      image = await new Promise((resolve, reject) => {
        worker.onmessage = event => resolve(event.data);
        worker.onerror = event => { event.preventDefault(); reject(Error(event.message)); };
        worker.postMessage({id, width});
      });
    } catch (error) {
      console.warn('Rendering the landscape on the main thread', error);
    } finally {
      worker?.terminate();
    }
  }
  if (!image) {
    const {drawLandscape} = await import('./landscape.js');
    image = drawLandscape(id, Math.min(4096, width));
  }
  const texture = new THREE.CanvasTexture(image);
  texture.flipY = false;
  texture.premultiplyAlpha = true;
  texture.wrapS = THREE.RepeatWrapping;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.addEventListener('dispose', () => image.close?.());
  return texture;
}

// Test both normal and offscreen programs before drawing. A failed custom
// shader should leave a neutral canvas and a working anatomical model.
function checkPrograms(renderer, scene, sky) {
  const gl = renderer.getContext(), camera = new THREE.Camera();
  const saved = renderer.getRenderTarget(), probe = new THREE.WebGLRenderTarget(1, 1);
  const programs = [];
  try {
    for (const target of [null, probe]) {
      renderer.setRenderTarget(target);
      renderer.compile(sky, camera, scene);
      programs.push(renderer.properties.get(sky.material).currentProgram.program);
    }
    for (const program of programs) {
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    }
  } finally {
    renderer.setRenderTarget(saved);
    probe.dispose();
  }
}

export function createEnvironments(renderer, scene, invalidate) {
  const room = new RoomEnvironment(), pmrem = new THREE.PMREMGenerator(renderer);
  const reflection = pmrem.fromScene(room, .04);
  room.dispose();
  pmrem.dispose();
  scene.environment = reflection.texture;

  const hemisphere = new THREE.HemisphereLight();
  const lights = ['key', 'fill', 'rim'].map(() => new THREE.DirectionalLight());
  const uniforms = {
    mode: {value: 0}, horizon: {value: null}, horizonReady: {value: false}, noiseMap: {value: null},
  };
  // In the outline pass, MeshDepthMaterial projects this box normally, so
  // keep all six faces far beyond the camera's far clip plane.
  const sky = new THREE.Mesh(new THREE.BoxGeometry(2000, 2000, 2000), new THREE.ShaderMaterial({
    name: 'Atlas horizon', uniforms, vertexShader: vertex, fragmentShader: fragment,
    side: THREE.BackSide, depthWrite: false,
  }));
  sky.name = 'Anatomy sky';
  sky.frustumCulled = false;
  sky.renderOrder = 10000;
  scene.add(hemisphere, ...lights, sky);
  const horizons = new Map(), tasks = new Map();
  let current, disposed = false;
  try {
    checkPrograms(renderer, scene, sky);
  } catch (error) {
    console.warn('Using a plain studio background', error);
    sky.visible = false;
    // A linear background texture follows the same tone mapping in both paths.
    scene.background = new THREE.DataTexture(new Uint8Array([4,5,6,255]), 1, 1);
    scene.background.needsUpdate = true;
  }

  function prepareHorizon(id) {
    // Draw sky and lighting immediately. Only the active environment can
    // invalidate the scene once its horizon arrives, even after rapid switches.
    const task = landscapeTexture(id, renderer.capabilities.maxTextureSize)
      .then(texture => {
        if (disposed) { texture.dispose(); return; }
        horizons.set(id, texture);
        if (current === id) {
          uniforms.horizon.value = texture;
          uniforms.horizonReady.value = true;
          invalidate();
        }
      })
      .catch(error => console.warn('Using sky only for ' + id, error));
    tasks.set(id, task);
  }

  function apply(id) {
    const rig = rigs[id];
    scene.environmentIntensity = rig.ambient;
    const [upper, lower, level] = rig.hemisphere;
    hemisphere.color.set(upper);
    hemisphere.groundColor.set(lower);
    hemisphere.intensity = level;
    ['key', 'fill', 'rim'].forEach((name, i) => {
      const [color, power, ...position] = rig[name];
      lights[i].color.set(color);
      lights[i].intensity = power;
      lights[i].position.set(...position);
    });
    current = id;
    uniforms.mode.value = {holo: 0, forest: 1, alaska: 2}[id];
    if (sky.visible && id !== 'holo') {
      uniforms.noiseMap.value ??= noiseTexture();
      uniforms.horizon.value = horizons.get(id) ?? null;
      uniforms.horizonReady.value = horizons.has(id);
      if (!tasks.has(id)) prepareHorizon(id);
    }
  }

  const storageKey = 'anatomy.environment';
  const query = new URLSearchParams(location.search).get('env');
  let saved;
  try { saved = localStorage.getItem(storageKey); } catch { /* Private browsing. */ }
  apply(Object.hasOwn(rigs, query) ? query : Object.hasOwn(rigs, saved) ? saved : 'holo');
  return {
    get current() { return current; },
    get ready() { return tasks.get(current) ?? Promise.resolve(); },
    set(id) {
      if (!Object.hasOwn(rigs, id)) return current;
      if (id !== current) { apply(id); invalidate(); }
      try { localStorage.setItem(storageKey, id); } catch { /* Session only. */ }
      return current;
    },
    dispose() {
      disposed = true;
      scene.remove(hemisphere, ...lights, sky);
      scene.environment = null;
      reflection.dispose();
      for (const texture of horizons.values()) texture.dispose();
      if (!sky.visible) scene.background?.dispose();
      uniforms.noiseMap.value?.dispose();
      sky.material.dispose();
      sky.geometry.dispose();
    },
  };
}
