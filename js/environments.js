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
  vec3 environment(vec3 d, vec2 ground, float floorFade) {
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
  float noise2D(vec2 p) { return texture2D(noiseMap, p / 256.).r; }
  float detail(vec2 p) {
    return .56 * noise2D(p) + .29 * noise2D(p * 3.13) + .15 * noise2D(p * 8.71);
  }
  // The cylindrical panorama covers the horizon only. Explicit LOD prevents
  // the wrap seam and the zenith from bleeding into the surrounding sky.
  vec4 panorama(vec3 d) {
    float u = .5 + atan(d.x, -d.z) / 6.2831853;
    float v = (d.y + .1) / .6;
    return textureLod(horizon, vec2(u, v), 0.);
  }
  float clouds(vec3 d) {
    vec2 p = d.xz * 3. / (max(0., d.y) + .085);
    return smoothstep(.36, .76, detail(p)) * smoothstep(.00, .16, d.y);
  }
`;

const forest = landscape + `
  vec3 environment(vec3 d, vec2 ground, float floorFade) {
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

const alpine = landscape + `
  vec3 environment(vec3 d, vec2 ground, float floorFade) {
    float incidence = clamp(-d.y, 0., 1.);
    float fresnel = .12 + .82 * pow(1. - incidence, 5.);
    vec2 wind = ground * vec2(12., 86.);
    float swell = detail(wind) - .5;
    vec2 ripple = vec2(.017, .058) * swell * smoothstep(.0, .055, incidence);
    vec3 reflected = normalize(vec3(d.x + ripple.x, abs(d.y + ripple.y), d.z));
    vec3 r = mix(d, reflected, floorFade);
    vec3 sky = mix(vec3(.159, .35, .554), vec3(.88, .918, .94), exp(-5. * max(0.,r.y)));
    sky += vec3(.30, .25, .207) * (clouds(r) + pow(max(0., dot(r, normalize(vec3(-.43,.31,-1.)))), 18.));
    vec4 peaks = panorama(r);
    vec3 vista = sky * (1. - peaks.a) + peaks.rgb;
    vec3 deep = vec3(.026, .107, .152);
    vec3 water = mix(deep, vista * vec3(.79, .9, .98), fresnel);
    water += (.054 + .075 * fresnel) * swell;
    return mix(vista, water, floorFade);
  }
`;

const fragment = source => `
  varying vec3 ray;
  ${source}
  void main() {
    vec3 d = normalize(ray);
    vec2 ground = cameraPosition.xz + d.xz * cameraPosition.y / max(-d.y, .0001);
    float floorFade = smoothstep(.002, .12, cameraPosition.y) * smoothstep(.0, .004, -d.y);
    vec3 c = environment(d, ground, floorFade);
    c *= 1. - .49 * floorFade * exp(-28. * dot(ground, ground));
    // A small amount of static grain breaks up banding in the dark gradients.
    c += (fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) - .5) / 255.;
    gl_FragColor = vec4(c * (.217 + .42 * c * c), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function randomSource(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function noiseTexture() {
  const random = randomSource(783);
  const data = Uint8Array.from({length: 256 * 256}, () => 256 * random());
  const texture = new THREE.DataTexture(data, 256, 256, THREE.RedFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

// Midpoint displacement on a circular array, with the last sample joined
// back to the first. All azimuths, including the seam, get the same detail.
function ridge(width, random, spacing, relief, falloff = .58) {
  const data = new Float32Array(width);
  for (let step = spacing; step >= 1; step /= 2) {
    for (let i = step; i < width; i += step * 2) {
      data[i] = (data[i-step] + data[(i+step) % width]) * .5 + relief * (2 * random() - 1);
    }
    relief *= falloff;
  }
  return data;
}

// Rasterise oblique slices of a snowfield from its high ridge down to the
// shore. Adjacent heights give the face normal for sunlight and snow cover.
function snowfield(ctx, random, scale) {
  const {width, height} = ctx.canvas, image = ctx.createImageData(width, height);
  const crest = ridge(width, random, width / 64, .034, .55);
  const peaks = [];
  for (let a = -Math.PI; a < Math.PI; a += .08 + .11 * random()) {
    peaks.push([a, .095 + random() * .123, .72 + random() * .6]);
  }
  peaks.push([-.37,.239,.92], [.15,.219,1.08], [.063,.168,.7]);
  for (let x = 0; x < width; x++) {
    let h = .045;
    const angle = (x - width / 2) / scale;
    for (const [a, peak, slope] of peaks) {
      const delta = Math.abs(angle - a);
      h = Math.max(h, peak - Math.min(delta, 2*Math.PI - delta) * slope);
    }
    crest[x] += h;
  }
  const drift = ridge(width, random, width / 64, .05);
  const detail = ridge(width, random, width / 128, .027);
  const profile = new Float32Array(width);
  const mask = width - 1;
  for (let row = 0; row <= 112; row++) {
    const z = row / 112;
    let last = 0;
    for (let x = 0; x < width; x++) {
      const bend = scale * z * (drift[x] + .078 * Math.sin(25*x/scale + 3*z) + .041*Math.sin(62*x/scale-2*z));
      const index = (x + Math.floor(bend)) & mask;
      const shoulder = THREE.MathUtils.lerp(crest[index], crest[(index+1)&mask], bend - Math.floor(bend));
      const h = Math.max(0, (shoulder + detail[(x + row)&mask]*z) * (1-z));
      const previous = profile[x];
      profile[x] = h;
      const slope = (h - last) * scale * .43 +
        (crest[(index+8)&mask] - crest[(index-8)&mask]) * scale * .04;
      last = h;
      const pitch = row ? (previous - h) * 236 : 0;
      const light = THREE.MathUtils.clamp((.58 + slope * .58) / Math.sqrt(1 + slope*slope + .21*pitch*pitch), .1, 1);
      const steepness = Math.abs(slope) + .23*Math.abs(pitch) + .3*random();
      const snow = THREE.MathUtils.smoothstep(h + detail[index], .056, .139) *
        (1 - .87 * THREE.MathUtils.smoothstep(steepness, 1.02, 1.66));
      const sun = light * (55 + 85 * snow);
      const mist = 27 * z * z;
      const y = Math.round((.5 - h) * scale);
      const end = row ? Math.round((.5 - previous) * scale) : y;
      const lo = Math.min(y, end), hi = Math.max(y, end);
      for (let j = lo; j <= hi; j++) {
        const i = (j * width + x) * 4;
        image.data[i] = 39 + 82*snow + sun + mist;
        image.data[i+1] = 66 + 79*snow + sun*.86 + mist;
        image.data[i+2] = 89 + 79*snow + sun*.72 + mist;
        image.data[i+3] = 255;
      }
    }
  }
  ctx.putImageData(image, 0, 0);
}

// Reusable hand-shaped branch masks give even the nearest trees individual
// limbs without a draw call or geometry allocation per needle.
function pine(random) {
  const mask = document.createElement('canvas');
  mask.width = 180;
  mask.height = 560;
  const c = mask.getContext('2d');
  c.beginPath();
  c.moveTo(90, 0);
  c.lineTo(94, 560);
  c.lineTo(86, 560);
  for (const side of [-1, 1]) {
    for (let y = 6; y < 486; y += 2 + 5 * random()) {
      const span = side * (4 + 81 * Math.pow(y/486,.78)) * (.3 + .7 * random());
      const drop = (.05 + .6 * random()) * Math.abs(span);
      c.moveTo(90, y);
      for (let i = 1; i <= 12; i++) {
        const t = i / 12;
        const x = 90 + span * t, h = y + drop * (1 - (1-t)**2);
        c.lineTo(x, h);
        c.lineTo(x - side*(1 + random()*4), h - (2 + random()*Math.abs(span)*.17));
        c.lineTo(x, h+2);
      }
      for (let i = 12; i >= 0; i--) {
        const t = i / 12;
        c.lineTo(90 + span * t, y + drop * (1 - (1-t)**2) + 1 + random() * Math.abs(span)*.24);
      }
    }
  }
  c.fill();
  return mask;
}

function woodlands(ctx, random, scale, alpine) {
  const {width, height} = ctx.canvas;
  const pines = Array.from({length:7}, () => pine(random));
  const layers = alpine ? [
    ['#4c6576', .049, .041, .006], ['#304b5e', .028, .025, .013], ['#172f39', .005, .005, .009],
  ] : [
    ['#8aaba3', .134, .070, .029], ['#648c82', .080, .050, .083],
    ['#466e64', .030, .032, .117], ['#284d43', -.010, .022, .211],
    ['#14362e', -.043, .015, .23], ['#0d2421', -.084, .008, .425],
  ];
  for (const [color, elevation, relief, size] of layers) {
    const line = ridge(width, random, width/16, relief);
    const baseline = x => scale * (.5 - elevation + line[x]);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0,height);
    for (let x = 0; x < width; x++) ctx.lineTo(x,baseline(x));
    ctx.lineTo(width,baseline(0));
    ctx.lineTo(width,height);
    ctx.fill();
    for (const mask of pines) {
      const c = mask.getContext('2d');
      c.globalCompositeOperation = 'source-in';
      c.fillStyle = color;
      c.fillRect(0,0,mask.width,mask.height);
    }
    for (let x = 0; x < width; x += Math.max(1, scale * size * (.032 + random()*.091))) {
      const yaw = (x - width/2) / scale;
      const clearing = size > .22 ? THREE.MathUtils.smoothstep(Math.abs(yaw + .11),.11,.45) : 1;
      const h = scale * size * (.39 + random()*.77) * (.48 + .52*clearing);
      const w = h * (.21 + random()*.21);
      const y = baseline(Math.floor(x)) - h + 3;
      const mask = pines[Math.floor(random() * pines.length)];
      ctx.drawImage(mask, x-w/2, y, w, h);
      if (x < w/2 || width-x < w/2) ctx.drawImage(mask, x-w/2+(x < w/2 ? width : -width), y, w, h);
    }
    if (!alpine && size < .4) {
      const mist = ctx.createLinearGradient(0, scale*(.5-elevation-size), 0, scale*(.53-elevation));
      mist.addColorStop(0, 'rgba(180,202,184,0)');
      mist.addColorStop(1, 'rgba(180,202,184,.26)');
      ctx.fillStyle = mist;
      ctx.fillRect(0,0,width,height);
    }
  }
}

function landscapeTexture(id, maxWidth) {
  const alpine = id === 'alaska';
  const random = randomSource(alpine ? 705 : 141);
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(4096, THREE.MathUtils.floorPowerOfTwo(maxWidth));
  const scale = canvas.width / (2 * Math.PI);
  canvas.height = Math.ceil(scale * .6);
  const ctx = canvas.getContext('2d');
  if (alpine) snowfield(ctx, random, scale);
  woodlands(ctx, random, scale, alpine);
  const texture = new THREE.CanvasTexture(canvas);
  texture.premultiplyAlpha = true;
  texture.wrapS = THREE.RepeatWrapping;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

// Test both normal and offscreen programs before drawing. A failed custom
// shader should leave a neutral canvas and a working anatomical model.
function checkPrograms(renderer, scene, sky) {
  const gl = renderer.getContext(), camera = new THREE.Camera();
  const saved = renderer.getRenderTarget(), probe = new THREE.WebGLRenderTarget(1, 1);
  try {
    for (const target of [null, probe]) {
      renderer.setRenderTarget(target);
      renderer.compile(sky, camera, scene);
      const {program} = renderer.properties.get(sky.material).currentProgram;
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
  // In the outline pass, MeshDepthMaterial projects this box normally, so
  // keep all six faces far beyond the camera's far clip plane.
  const sky = new THREE.Mesh(new THREE.BoxGeometry(2000, 2000, 2000), null);
  sky.name = 'Anatomy sky';
  sky.frustumCulled = false;
  sky.renderOrder = 10000;
  scene.add(hemisphere, ...lights, sky);
  const materials = new Map();
  let noise, current;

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
    if (!materials.has(id)) {
      const uniforms = {};
      try {
        if (id !== 'holo') {
          uniforms.noiseMap = {value: noise ??= noiseTexture()};
          uniforms.horizon = {value: landscapeTexture(id, renderer.capabilities.maxTextureSize)};
        }
        sky.material = new THREE.ShaderMaterial({
          name: id, uniforms, vertexShader: vertex, fragmentShader: fragment({holo:studio, forest, alaska:alpine}[id]),
          side: THREE.BackSide, depthWrite: false,
        });
        checkPrograms(renderer, scene, sky);
        materials.set(id, sky.material);
      } catch (error) {
        console.warn('Using the plain studio background for ' + id, error);
        uniforms.horizon?.value.dispose();
        if (sky.material?.name === id) sky.material.dispose();
        materials.set(id, null);
      }
    }
    sky.material = materials.get(id);
    sky.visible = !!sky.material;
    scene.background = sky.visible ? null : new THREE.Color(0x111317);
  }

  const storageKey = 'anatomy.environment';
  const query = new URLSearchParams(location.search).get('env');
  let saved;
  try { saved = localStorage.getItem(storageKey); } catch { /* Private browsing. */ }
  apply(Object.hasOwn(rigs, query) ? query : Object.hasOwn(rigs, saved) ? saved : 'holo');
  return {
    get current() { return current; },
    set(id) {
      if (!Object.hasOwn(rigs, id)) return current;
      if (id !== current) { apply(id); invalidate(); }
      try { localStorage.setItem(storageKey, id); } catch { /* Session only. */ }
      return current;
    },
    dispose() {
      scene.remove(hemisphere, ...lights, sky);
      scene.environment = null;
      reflection.dispose();
      for (const material of materials.values()) {
        material?.uniforms.horizon?.value.dispose();
        material?.dispose();
      }
      noise?.dispose();
      sky.geometry.dispose();
    },
  };
}
