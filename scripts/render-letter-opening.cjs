// Original deterministic motion composition; no reference video frames are used.
// Usage: node scripts/render-letter-opening.cjs <ffmpeg executable> [--storyboard]
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const root = path.resolve(__dirname, '../public/thu-demo');
const output = path.join(root, 'motion');
const fps = 60;
const duration = 2.8;
const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (t, a, b) => {
  const x = clamp((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const out = (t, a, b) => 1 - Math.pow(1 - clamp((t - a) / (b - a)), 3);
const mix = (a, b, t) => a + (b - a) * t;

async function render(W, H, name, assets) {
  const canvas = createCanvas(W, H),
    c = canvas.getContext('2d');
  const { texture, seal, curtain } = assets;
  // The movie reveals CLOSED velvet, never the invitation. This plate matches
  // the live curtain exactly, so the DOM can continue its opening without a cut.
  const curtainPlate = createCanvas(W, H);
  const curtainContext = curtainPlate.getContext('2d');
  const panelWidth = W * 0.505;
  const panelTop = -H * 0.03;
  const panelHeight = H * 1.06;
  function drawCurtainPanel(mirror) {
    const x = curtainContext;
    x.save();
    if (mirror) {
      x.translate(W, 0);
      x.scale(-1, 1);
    }
    x.drawImage(curtain, 0, panelTop, panelWidth, panelHeight);
    const shade = x.createLinearGradient(0, 0, panelWidth, 0);
    shade.addColorStop(0, 'rgba(24,1,6,0.466667)');
    shade.addColorStop(0.4, 'rgba(24,1,6,0)');
    shade.addColorStop(0.85, 'rgba(239,194,130,0.070588)');
    shade.addColorStop(1, 'rgba(23,3,7,0.533333)');
    x.fillStyle = shade;
    x.fillRect(0, panelTop, panelWidth, panelHeight);
    const trim = x.createLinearGradient(0, panelTop, 0, panelTop + panelHeight);
    trim.addColorStop(0, '#80602e');
    trim.addColorStop(0.45, '#f2d79d');
    trim.addColorStop(1, '#916124');
    x.fillStyle = trim;
    x.globalAlpha = 0.65;
    x.fillRect(
      panelWidth * (1 - 0.0112),
      panelTop,
      panelWidth * 0.0056,
      panelHeight,
    );
    x.restore();
  }
  drawCurtainPanel(false);
  drawCurtainPanel(true);
  const material = createCanvas(W, H),
    m = material.getContext('2d');
  m.drawImage(texture, 0, 0, W, H);
  // Physical material shading is baked once; all motion below uses cached layers.
  const shade = m.createLinearGradient(0, 0, W, H);
  shade.addColorStop(0, 'rgba(16,0,3,.05)');
  shade.addColorStop(0.65, 'rgba(16,0,3,.26)');
  shade.addColorStop(1, 'rgba(8,0,2,.5)');
  m.fillStyle = shade;
  m.fillRect(0, 0, W, H);
  const closedFlap = [
    [0, 0],
    [W, 0],
    [W, H * 0.29],
    [W * 0.5, H * 0.52],
    [0, H * 0.29],
  ];
  const left = [
    [0, H * 0.29],
    [W * 0.5, H * 0.52],
    [0, H],
  ];
  const right = [
    [W, H * 0.29],
    [W, H],
    [W * 0.5, H * 0.52],
  ];
  const bottom = [
    [0, H],
    [W * 0.5, H * 0.52],
    [W, H],
  ];
  const particles = Array.from({ length: 34 }, (_, i) => ({
    x: Math.sin(i * 12.9898) * 0.5 + 0.5,
    y: (i * 0.61803398875) % 1,
    r: 1 + (i % 4) * 0.45,
    v: 0.025 + (i % 7) * 0.007,
    phase: i * 1.78,
  }));
  function polygon(points) {
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
  }
  function panel(points, dx, dy, alpha, ink) {
    if (alpha <= 0) return;
    c.save();
    c.globalAlpha = alpha;
    c.translate(dx, dy);
    // Deep soft contact shadow follows the actual moving paper edge.
    polygon(points);
    c.shadowColor = '#100002';
    c.shadowBlur = 24;
    c.shadowOffsetY = 14;
    c.fillStyle = '#28080b';
    c.fill();
    c.shadowColor = 'transparent';
    polygon(points);
    c.clip();
    c.drawImage(material, 0, 0);
    c.fillStyle = ink;
    c.fillRect(0, 0, W, H);
    c.restore();
  }
  // Affine texture mapping over small triangles gives perspective-correct folds.
  function triangle(image, src, dst) {
    const [a, b, d] = src,
      [A, B, D] = dst;
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      vx = d[0] - a[0],
      vy = d[1] - a[1],
      det = ux * vy - uy * vx;
    if (Math.abs(det) < 0.001) return;
    const xx = ((B[0] - A[0]) * vy - (D[0] - A[0]) * uy) / det;
    const xy = ((B[1] - A[1]) * vy - (D[1] - A[1]) * uy) / det;
    const yx = ((D[0] - A[0]) * ux - (B[0] - A[0]) * vx) / det;
    const yy = ((D[1] - A[1]) * ux - (B[1] - A[1]) * vx) / det;
    c.save();
    polygon(dst);
    c.clip();
    c.transform(
      xx,
      xy,
      yx,
      yy,
      A[0] - xx * a[0] - yx * a[1],
      A[1] - xy * a[0] - yy * a[1],
    );
    c.drawImage(image, 0, 0);
    c.restore();
  }
  function flap(angle, alpha) {
    if (alpha <= 0) return;
    const project = ([x, y]) => {
      const z = y * Math.sin(angle),
        k = 1800 / (1800 - z);
      return [(x - W * 0.5) * k + W * 0.5, y * Math.cos(angle) * k];
    };
    const points = closedFlap.map(project);
    c.save();
    c.globalAlpha = alpha;
    polygon(points);
    c.shadowColor = '#100002';
    c.shadowBlur = 22;
    c.shadowOffsetY = 16;
    c.fillStyle = '#4b1518';
    c.fill();
    c.shadowColor = 'transparent';
    // Draw a subdivided mesh clipped to the pentagonal flap.
    polygon(points);
    c.clip();
    const nx = 4,
      ny = 7,
      ph = H * 0.53;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = [(i * W) / nx, (j * ph) / ny],
          b = [((i + 1) * W) / nx, (j * ph) / ny],
          d = [(i * W) / nx, ((j + 1) * ph) / ny],
          e = [((i + 1) * W) / nx, ((j + 1) * ph) / ny];
        triangle(material, [a, b, d], [project(a), project(b), project(d)]);
        triangle(material, [b, e, d], [project(b), project(e), project(d)]);
      }
    c.fillStyle = `rgba(0,0,0,${0.05 + 0.35 * Math.sin(angle)})`;
    c.fillRect(-W, -H, W * 3, H * 3);
    c.restore();
    c.save();
    c.globalAlpha = alpha * 0.5;
    polygon(points);
    c.strokeStyle = '#8c4231';
    c.lineWidth = 1;
    c.stroke();
    c.restore();
    // The gold seal stays attached to the opening flap, with real foreshortening.
    if (angle < 1.38) {
      const [x, y] = project([W * 0.5, H * 0.51]),
        size = W * 0.32 * (1800 / (1800 - H * 0.51 * Math.sin(angle)));
      c.save();
      c.translate(x, y);
      c.scale(1, Math.max(0.12, Math.cos(angle)));
      c.shadowColor = '#120101';
      c.shadowBlur = 16;
      c.shadowOffsetY = 9;
      c.drawImage(seal, -size / 2, -size / 2, size, size);
      c.restore();
    }
  }
  function light(x, y, rx, ry, opacity) {
    if (opacity <= 0) return;
    c.save();
    c.translate(x, y);
    c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(255,244,208,${opacity})`);
    g.addColorStop(0.15, `rgba(255,213,132,${opacity * 0.66})`);
    g.addColorStop(0.5, `rgba(226,159,63,${opacity * 0.15})`);
    g.addColorStop(1, 'rgba(221,154,62,0)');
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  function frame(t) {
    c.resetTransform();
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#340912';
    c.fillRect(0, 0, W, H);
    const peel = smooth(t, 0.35, 1.35),
      release = smooth(t, 1.05, 2.15),
      expand = smooth(t, 1.35, 2.4);
    const envelopeAlpha = 1 - smooth(t, 1.75, 2.25),
      angle = peel * Math.PI * 0.94;
    c.save();
    // A very restrained camera move gives the first press weight.
    const zoom = 1 + 0.014 * Math.sin(Math.PI * clamp(t / 1.35));
    c.translate(W / 2, H / 2);
    c.scale(zoom, zoom);
    c.translate(-W / 2, -H / 2);
    c.globalAlpha = envelopeAlpha;
    c.drawImage(material, 0, 0);
    c.globalAlpha = 1;
    if (t > 0.8) {
      const appear = smooth(t, 0.8, 1.4),
        cw = mix(W * 0.72, W, expand),
        ch = mix(H * 0.72, H, expand);
      const cx = (W - cw) / 2,
        cy = mix(H * 0.26, 0, expand) + H * 0.12 * (1 - out(t, 0.8, 1.9));
      c.save();
      c.globalAlpha = appear;
      c.shadowColor = '#090002';
      c.shadowBlur = 30 * (1 - expand);
      c.shadowOffsetY = 18 * (1 - expand);
      c.drawImage(curtainPlate, cx, cy, cw, ch);
      c.restore();
      // Fine champagne edge around the rising card, gone at the final match.
      c.save();
      c.globalAlpha = appear * (1 - expand) * 0.75;
      c.strokeStyle = '#f8d996';
      c.lineWidth = 2;
      c.strokeRect(cx + 1, cy + 1, cw - 2, ch - 2);
      c.restore();
    }
    panel(
      left,
      -W * 0.88 * release,
      H * 0.25 * release,
      envelopeAlpha,
      'rgba(0,0,0,.09)',
    );
    panel(
      right,
      W * 0.88 * release,
      H * 0.25 * release,
      envelopeAlpha,
      'rgba(0,0,0,.19)',
    );
    panel(bottom, 0, H * 0.92 * release, envelopeAlpha, 'rgba(0,0,0,.04)');
    flap(angle, 1 - smooth(t, 1.15, 1.6));
    c.restore();
    // One warm reveal bloom, never a sequence of flashes.
    const bloom = Math.sin(Math.PI * smooth(t, 0.75, 2.2));
    light(W * 0.5, H * 0.46, W * 1.2, H * 0.58, bloom * 0.65);
    // Champagne exposure bloom at the hand-off, a single soft cinematic flare.
    const exposure = 0.3 * Math.exp(-Math.pow((t - 1.45) / 0.24, 2));
    c.fillStyle = `rgba(255,235,193,${exposure})`;
    c.fillRect(0, 0, W, H);
    const seam = Math.sin(Math.PI * smooth(t, 0.45, 1.4));
    light(W * 0.5, H * 0.43, W * 0.68, H * 0.03, seam * 0.85);
    // A narrow seal glint leads the eye into the opening.
    if (t < 0.5) {
      const g = Math.sin(Math.PI * clamp(t / 0.5));
      light(
        W * (0.36 + (0.3 * t) / 0.5),
        H * 0.48,
        W * 0.14,
        H * 0.045,
        g * 0.46,
      );
    }
    const dust = smooth(t, 0.9, 1.3) * (1 - smooth(t, 1.8, 2.35));
    c.save();
    c.globalCompositeOperation = 'screen';
    for (const p of particles) {
      const x = W * (p.x + 0.025 * Math.sin(t + p.phase)),
        y = H * ((p.y - t * p.v + 2) % 1),
        a = dust * (0.2 + 0.5 * Math.pow(Math.sin(p.phase + t * 1.4), 2));
      c.globalAlpha = a;
      c.fillStyle = '#f1d69a';
      c.beginPath();
      c.arc(x, y, p.r, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
    // An exact closed-curtain hold hands off to the live moving panels.
    if (t >= 2.4) c.drawImage(curtainPlate, 0, 0, W, H);
  }
  fs.mkdirSync(output, { recursive: true });
  const previewTimes = [0, 0.4, 0.8, 1.2, 1.6, 2, 2.4, 2.78];
  const sheet = createCanvas(200 * 4, Math.round((200 * H) / W) * 2),
    sc = sheet.getContext('2d');
  for (let i = 0; i < previewTimes.length; i++) {
    frame(previewTimes[i]);
    sc.drawImage(
      canvas,
      (i % 4) * 200,
      Math.floor(i / 4) * Math.round((200 * H) / W),
      200,
      Math.round((200 * H) / W),
    );
  }
  fs.writeFileSync(
    path.join(output, name + '-storyboard.jpg'),
    await sheet.encode('jpeg', 88),
  );
  if (process.argv.includes('--storyboard')) return;
  fs.writeFileSync(
    path.join(output, name + '-handoff.png'),
    await curtainPlate.encode('png'),
  );
  frame(0);
  fs.writeFileSync(
    path.join(output, name + '-poster.jpg'),
    await canvas.encode('jpeg', 90),
  );
  const ffmpeg = process.argv[2];
  if (!ffmpeg) throw Error('Pass an ffmpeg executable path');
  const useOpenH264 = process.argv.includes('--openh264');
  const codecArgs = useOpenH264
    ? ['-c:v', 'libopenh264', '-b:v', '4200k', '-pix_fmt', 'yuv420p', '-movflags', '+faststart']
    : ['-c:v', 'libx264', '-threads', '2', '-preset', 'medium', '-crf', '21', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-profile:v', 'high', '-level', '4.2'];
  const encoder = spawn(
    ffmpeg,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'image2pipe',
      '-vcodec',
      'png',
      '-r',
      String(fps),
      '-i',
      'pipe:0',
      '-an',
      ...codecArgs,
      path.join(output, name + '.mp4'),
    ],
    { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true },
  );
  let error = '';
  encoder.stderr.on('data', (b) => (error += b));
  const done = once(encoder, 'close');
  for (let i = 0; i < fps * duration; i++) {
    frame(i / fps);
    const pixels = await canvas.encode('png');
    if (!encoder.stdin.write(pixels)) await once(encoder.stdin, 'drain');
    if (i % 30 === 0) {
      console.log(name, `${i}/${fps * duration}`);
      if (global.gc) global.gc();
    }
  }
  encoder.stdin.end();
  const [code] = await done;
  if (code !== 0) throw Error(error);
  console.log(
    name,
    'complete',
    fs.statSync(path.join(output, name + '.mp4')).size,
    'bytes',
  );
}
(async () => {
  const assets = {
    texture: await loadImage(path.join(output, 'embossed-burgundy.webp')),
    seal: await loadImage(path.join(output, 'acta-gold-seal.webp')),
    curtain: await loadImage(path.join(output, 'curtain-velvet-v1.webp')),
  };
  await render(720, 1280, 'acta-opening-curtain-v2', assets);
  await render(720, 1560, 'acta-opening-curtain-tall-v2', assets);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
