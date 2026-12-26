// Generate each full 360-degree horizon once. The same deterministic drawing
// code runs in a module worker or on a canvas on browsers without worker 2D.
const inWorker = typeof document === 'undefined';
function canvasOfSize(width, height) {
  if (inWorker) return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}
const clamp = (t, lo, hi) => Math.min(hi, Math.max(lo, t));
const lerp = (a, b, t) => a + (b-a) * t;
function smoothstep(value, lo, hi) {
  const t = clamp((value-lo) / (hi-lo), 0, 1);
  return t*t*(3-2*t);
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
      const shoulder = lerp(crest[index], crest[(index+1)&mask], bend - Math.floor(bend));
      const h = Math.max(0, (shoulder + detail[(x + row)&mask]*z) * (1-z));
      const previous = profile[x];
      profile[x] = h;
      const slope = (h - last) * scale * .43 +
        (crest[(index+8)&mask] - crest[(index-8)&mask]) * scale * .04;
      last = h;
      const pitch = row ? (previous - h) * 236 : 0;
      const light = clamp((.58 + slope * .58) / Math.sqrt(1 + slope*slope + .21*pitch*pitch), .1, 1);
      const steepness = Math.abs(slope) + .23*Math.abs(pitch) + .3*random();
      const snow = smoothstep(h + detail[index], .056, .139) *
        (1 - .87 * smoothstep(steepness, 1.02, 1.66));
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
  const mask = canvasOfSize(180, 560);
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
      const clearing = size > .22 ? smoothstep(Math.abs(yaw + .11),.11,.45) : 1;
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

export function drawLandscape(id, width) {
  const alpine = id === 'alaska';
  let seed = alpine ? 705 : 141;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const scale = width / (2 * Math.PI);
  const canvas = canvasOfSize(width, Math.ceil(scale * .6));
  const ctx = canvas.getContext('2d');
  if (alpine) snowfield(ctx, random, scale);
  woodlands(ctx, random, scale, alpine);
  return canvas;
}

if (inWorker) {
  self.onmessage = ({data: {id, width}}) => {
    const image = drawLandscape(id, width).transferToImageBitmap();
    self.postMessage(image, [image]);
  };
}
