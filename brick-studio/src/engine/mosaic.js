// Photo -> brick mosaic (art panel built from 16 x 16 plates covered in 1 x 1 tiles).
import { COLORS, MOSAIC_PALETTE, hexToRgb } from '../data/colors.js';

function srgbToLinear(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
function rgbToLab([r, g, b]) {
  r = srgbToLinear(r); g = srgbToLinear(g); b = srgbToLinear(b);
  let x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  let y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  let z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  x = f(x); y = f(y); z = f(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

// rgb: Uint8ClampedArray RGBA of N x N pixels. Returns array of colour keys (row-major).
export function quantize(rgba, N, opts = {}) {
  const palette = (opts.palette || MOSAIC_PALETTE).filter(k => COLORS[k]);
  const pal = palette.map(k => ({ k, rgb: hexToRgb(COLORS[k].hex), lab: rgbToLab(hexToRgb(COLORS[k].hex)) }));
  const buf = new Float32Array(N * N * 3);
  for (let i = 0; i < N * N; i++) {
    const a = rgba[i * 4 + 3] / 255;
    for (let c = 0; c < 3; c++) buf[i * 3 + c] = rgba[i * 4 + c] * a + 255 * (1 - a);
  }
  const out = new Array(N * N);
  const dither = opts.dither ?? true;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    const px = [buf[i * 3], buf[i * 3 + 1], buf[i * 3 + 2]].map(v => Math.max(0, Math.min(255, v)));
    const lab = rgbToLab(px);
    let best = pal[0], bd = Infinity;
    for (const p of pal) {
      const d = (lab[0] - p.lab[0]) ** 2 + (lab[1] - p.lab[1]) ** 2 + (lab[2] - p.lab[2]) ** 2;
      if (d < bd) { bd = d; best = p; }
    }
    out[i] = best.k;
    if (dither) {
      const err = [px[0] - best.rgb[0], px[1] - best.rgb[1], px[2] - best.rgb[2]].map(e => e * 0.75);
      const spread = (dx, dy, f) => {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || xx >= N || yy >= N) return;
        const j = (yy * N + xx) * 3;
        buf[j] += err[0] * f; buf[j + 1] += err[1] * f; buf[j + 2] += err[2] * f;
      };
      spread(1, 0, 7 / 16); spread(-1, 1, 3 / 16); spread(0, 1, 5 / 16); spread(1, 1, 1 / 16);
    }
  }
  return out;
}

export function generateMosaic(m) {
  const N = m.size;
  const grid = m.grid;
  const tile = m.style === 'square' ? '3070b' : '98138';
  const parts = [];
  const groups = [{ name: 'Base plates', kind: 'base' }];
  const sec = 16;
  const ns = Math.ceil(N / sec);
  for (let sz = 0; sz < ns; sz++) for (let sx = 0; sx < ns; sx++) parts.push({ p: '91405', c: m.backing || 'black', x: sx * sec, y: 0, z: sz * sec, r: 0, g: 0 });
  for (let sz = 0; sz < ns; sz++) for (let sx = 0; sx < ns; sx++) {
    const g = groups.length;
    groups.push({ name: `Section ${String.fromCharCode(65 + sz)}${sx + 1}`, kind: 'mosaic' });
    for (let z = sz * sec; z < Math.min(N, (sz + 1) * sec); z++) for (let x = sx * sec; x < Math.min(N, (sx + 1) * sec); x++) {
      parts.push({ p: tile, c: grid[z * N + x], x, y: 1, z, r: 0, g });
    }
  }
  return { parts, groups, W: ns * sec, D: ns * sec, warnings: [] };
}
