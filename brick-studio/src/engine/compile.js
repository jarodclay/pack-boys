// Scene spec -> placed parts.
// A scene spec is plain JSON (hand-written in scenes/library.js or designed by Claude).
// All x/z values are studs from the base's north-west corner. Low-level heights (y, h) are in
// plates; building/tower heights are in bricks (1 brick = 3 plates).
import { Builder, hashString } from './builder.js';
import { resolveColor } from '../data/colors.js';
import { PARTS, footprint } from '../data/parts.js';
import { repairConnections } from './repair.js';

const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && isFinite(+v) ? +v : d));
const int = (v, d = 0) => Math.round(num(v, d));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const col = (c, d) => resolveColor(c, d);

export const BASE_SIZES = [16, 24, 32, 40, 48];

export function compileScene(spec) {
  const W = clamp(int(spec.size?.[0] ?? spec.width, 32), 8, 64);
  const D = clamp(int(spec.size?.[1] ?? spec.depth, W), 8, 64);
  const seed = hashString((spec.name || 'scene') + (spec.seed || ''));
  const b = new Builder(W, D, 260, seed);
  const base = spec.base || {};
  let style = base.style || 'display';
  if (style === 'baseplate' && !(W === D && [16, 32, 48].includes(W))) style = 'display';
  const ground = col(base.color, 'brightgreen');
  const G = style === 'none' ? 0 : style === 'baseplate' ? 1 : 2;
  const ctx = { b, W, D, G, style, ground, rand: b.rand, spec, surface: style === 'baseplate' ? 1 : 1 };

  // ---- base
  if (style === 'display') {
    const border = col(base.border, 'black');
    b.group('Display base', { kind: 'base' }, () => {
      b.box(0, 0, 0, W, 1, D, border, { mode: 'plate' });
      b.box(1, 1, 1, W - 2, 1, D - 2, ground, { mode: 'plate' });
      b.box(0, 1, 0, W, 1, D, border, { mode: 'plate', hollow: true });
      b.box(0, 2, 0, W, 1, D, border, { mode: 'tile', hollow: true });
    });
  } else if (style === 'baseplate') {
    b.group('Baseplate', { kind: 'base' }, () => {
      b.part({ 16: '3867', 32: '3811', 48: '4186' }[W], ground, 0, 0, 0, 0);
    });
  }
  ctx.baseGroup = b.groups.length - 1;

  const els = Array.isArray(spec.elements) ? spec.elements : [];
  // ground-type elements are built with the base (bag 1)
  const GROUNDISH = new Set(['ground', 'water', 'path', 'road', 'plaza']);
  const ordered = [...els.filter(e => e && GROUNDISH.has(e.type)), ...els.filter(e => e && !GROUNDISH.has(e.type))];
  for (const e of ordered) {
    const fn = ELEMENTS[e.type];
    if (!fn) { b.warnings.push('Unknown element type: ' + e.type); continue; }
    try {
      if (GROUNDISH.has(e.type) && style !== 'none') {
        const prev = b.g; b.g = ctx.baseGroup; fn(ctx, e); b.g = prev;
      } else fn(ctx, e);
    } catch (err) {
      b.warnings.push(`Element ${e.type} failed: ${err.message}`);
      console.warn(err);
    }
  }
  const parts = repairConnections(b.pack(), b.groups);
  return { parts, groups: b.groups, warnings: b.warnings, W, D, G };
}

// ------------------------------------------------------------------ helpers
function cellsOf(e, W, D) {
  // returns predicate (x,z)=>bool and bounding rect for rect / ellipse / polygon / cells
  if (Array.isArray(e.points) && e.points.length >= 3 && e.type !== 'path' && e.type !== 'road') {
    const pts = e.points.map(p => [num(p[0]), num(p[1])]);
    const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
    const x0 = Math.floor(Math.min(...xs)), z0 = Math.floor(Math.min(...zs));
    const x1 = Math.ceil(Math.max(...xs)), z1 = Math.ceil(Math.max(...zs));
    return { x0, z0, w: x1 - x0, d: z1 - z0, test: (x, z) => pointInPoly(x + 0.5, z + 0.5, pts) };
  }
  const x0 = int(e.x), z0 = int(e.z), w = Math.max(1, int(e.w, 4)), d = Math.max(1, int(e.d, w));
  if (e.shape === 'ellipse' || e.shape === 'circle' || e.shape === 'round') {
    const cx = x0 + w / 2, cz = z0 + d / 2;
    return { x0, z0, w, d, test: (x, z) => (((x + 0.5 - cx) / (w / 2)) ** 2 + ((z + 0.5 - cz) / (d / 2)) ** 2) <= 1.0 };
  }
  return { x0, z0, w, d, test: () => true };
}

function pointInPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function distSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const L = dx * dx + dz * dz;
  let t = L ? ((px - ax) * dx + (pz - az) * dz) / L : 0;
  t = clamp(t, 0, 1);
  const qx = ax + t * dx, qz = az + t * dz;
  return [Math.hypot(px - qx, pz - qz), t];
}

function forRect(x0, z0, w, d, fn) {
  for (let z = z0; z < z0 + d; z++) for (let x = x0; x < x0 + w; x++) fn(x, z);
}

const courseLs = (y, base) => base + 3 * Math.floor((y - base) / 3);

// Set a column of cells as bricks aligned to courses starting at `base`
function brickCol(b, x, z, y0, h, c, base = y0) {
  for (let y = y0; y < y0 + h; y++) b.set(x, y, z, c, 'brick', courseLs(y, base));
}

// Ground surface: replace surface cells and optionally add a finish on top.
function surfaceCell(ctx, x, z, c, finish, finishColor) {
  const { b, G, style } = ctx;
  if (x < 0 || z < 0 || x >= ctx.W || z >= ctx.D) return;
  if (style === 'display') {
    if (x === 0 || z === 0 || x === ctx.W - 1 || z === ctx.D - 1) return;
    b.set(x, 1, z, c, 'plate');
    if (finish === 'tile') b.set(x, G, z, finishColor || c, 'tile');
    else if (finish === 'plate') b.set(x, G, z, finishColor || c, 'plate');
  } else if (style === 'baseplate') {
    b.set(x, 1, z, c, 'plate');
    if (finish === 'tile') b.set(x, 2, z, finishColor || c, 'tile');
  } else {
    b.set(x, 0, z, c, 'plate');
    if (finish === 'tile') b.set(x, 1, z, finishColor || c, 'tile');
  }
}
const finishTop = (ctx, finish) => ctx.G + (finish === 'tile' || finish === 'plate' ? 1 : 0);

// Place a run of slope pieces along a line, falling back to smaller pieces on collision.
// kind: 'slope' | 'ridge'. dir: rotation r. axis 'x' => run grows along x.
function slopeRun(b, kind, c, x, y, z, len, axis, r, startOffset = 0, avoid) {
  const pieces = kind === 'ridge' ? [[2, '3043'], [1, '3044']] : [[4, '3037'], [2, '3039'], [1, '3040']];
  let i = 0;
  let first = true;
  while (i < len) {
    let placed = false;
    for (const [L, id] of pieces) {
      if (i + L > len) continue;
      if (first && startOffset && L > startOffset && len - i > startOffset) continue;
      const px = axis === 'x' ? x + i : x, pz = axis === 'x' ? z : z + i;
      if (avoid && avoidHit(avoid, px, pz, axis, L, kind)) continue;
      if (b.part(id, c, px, y, pz, r, { avoidVoxels: true })) { i += L; placed = true; break; }
    }
    first = false;
    if (!placed) i++;
  }
}
function avoidHit(avoid, px, pz, axis, L) {
  for (let k = 0; k < L; k++) {
    for (let a = 0; a < 2; a++) {
      const x = axis === 'x' ? px + k : px + a, z = axis === 'x' ? pz + a : pz + k;
      if (avoid(x, z)) return true;
    }
  }
  return false;
}

// ------------------------------------------------------------------ roofs
// Gable roof over rect, starting at y (on top of a ceiling layer). across must be even.
function roofGable(ctx, x0, y, z0, w, d, axis, color, fill, avoid) {
  const { b } = ctx;
  const A = axis === 'x' ? d : w; // across
  const L = axis === 'x' ? w : d; // along
  const rLow = axis === 'x' ? 2 : 1, rHigh = axis === 'x' ? 0 : 3, rRidge = axis === 'x' ? 0 : 1;
  const at = (i, j) => (axis === 'x' ? [x0 + j, z0 + i] : [x0 + i, z0 + j]);
  let k = 0;
  for (; A - 2 * k >= 4; k++) {
    const yc = y + 3 * k;
    const off = k % 2 ? 2 : 0;
    // low-index side
    let [sx, sz] = at(k, 0);
    slopeRun(b, 'slope', color, sx, yc, sz, L, axis === 'x' ? 'x' : 'z', rLow, off, avoid);
    [sx, sz] = at(A - 2 - k, 0);
    slopeRun(b, 'slope', color, sx, yc, sz, L, axis === 'x' ? 'x' : 'z', rHigh, off, avoid);
    // fill rows (hollow): the rows just inside the slopes + gable ends
    for (let i = k + 2; i <= A - 3 - k; i++) {
      for (let j = 0; j < L; j++) {
        const edgeRow = i === k + 2 || i === A - 3 - k;
        const endCol = j === 0 || j === L - 1;
        if (!edgeRow && !endCol) continue;
        const [cx, cz] = at(i, j);
        if (avoid && avoid(cx, cz)) continue;
        for (let dy = 0; dy < 3; dy++) b.set(cx, yc + dy, cz, fill, 'brick', yc);
      }
    }
  }
  const yr = y + 3 * k;
  const rem = A - 2 * k;
  const [rx, rz] = at(k, 0);
  if (rem === 2) slopeRun(b, 'ridge', color, rx, yr, rz, L, axis === 'x' ? 'x' : 'z', rRidge, 0, avoid);
  return yr + 3;
}

// Hip / pyramid roof
function roofHip(ctx, x0, y, z0, w, d, color, fill, finial) {
  const { b } = ctx;
  let k = 0;
  for (; Math.min(w, d) - 2 * k >= 4; k++) {
    const yc = y + 3 * k;
    const X0 = x0 + k, Z0 = z0 + k, X1 = x0 + w - 1 - k, Z1 = z0 + d - 1 - k;
    b.part('3045', color, X0, yc, Z0, 2);
    b.part('3045', color, X1 - 1, yc, Z0, 3);
    b.part('3045', color, X1 - 1, yc, Z1 - 1, 0);
    b.part('3045', color, X0, yc, Z1 - 1, 1);
    const lenX = X1 - X0 + 1 - 4, lenZ = Z1 - Z0 + 1 - 4;
    const off = k % 2 ? 2 : 0;
    if (lenX > 0) {
      slopeRun(b, 'slope', color, X0 + 2, yc, Z0, lenX, 'x', 2, off);
      slopeRun(b, 'slope', color, X0 + 2, yc, Z1 - 1, lenX, 'x', 0, off);
    }
    if (lenZ > 0) {
      slopeRun(b, 'slope', color, X0, yc, Z0 + 2, lenZ, 'z', 1, off);
      slopeRun(b, 'slope', color, X1 - 1, yc, Z0 + 2, lenZ, 'z', 3, off);
    }
    // inner support ring
    const iw = X1 - X0 + 1 - 4, id = Z1 - Z0 + 1 - 4;
    if (iw > 0 && id > 0) b.box(X0 + 2, yc, Z0 + 2, iw, 3, id, fill, { mode: 'brick', hollow: true });
  }
  const yc = y + 3 * k;
  const X0 = x0 + k, Z0 = z0 + k, rw = w - 2 * k, rd = d - 2 * k;
  if (rw === 2 && rd === 2) {
    if (finial === 'cone') { b.part('4032', color, X0, yc, Z0, 0); b.part('3942', finial === 'cone' ? color : finial, X0, yc + 1, Z0, 0); return yc + 7; }
    b.part('3068b', color, X0, yc, Z0, 0); return yc + 1;
  }
  if (rw === 2) { slopeRun(b, 'ridge', color, X0, yc, Z0, rd, 'z', 1); return yc + 3; }
  if (rd === 2) { slopeRun(b, 'ridge', color, X0, yc, Z0, rw, 'x', 0); return yc + 3; }
  if (rw > 0 && rd > 0) { b.box(X0, yc, Z0, rw, 1, rd, color, { mode: 'plate' }); b.box(X0, yc + 1, Z0, rw, 1, rd, color, { mode: 'tile' }); return yc + 2; }
  return yc;
}

// Stepped dome of plates. cx, cz = centre (may be .5), R radius in studs.
function dome(ctx, cx, y, cz, R, color, opts = {}) {
  const { b } = ctx;
  const Hd = Math.max(2, Math.round(R * (opts.squash || 2.2)));
  const x0 = Math.floor(cx - R - 1), z0 = Math.floor(cz - R - 1);
  const size = Math.ceil(2 * R + 2);
  const rAt = i => R * Math.sqrt(Math.max(0, 1 - (i / Hd) ** 2));
  let top = y;
  for (let i = 0; i < Hd; i++) {
    const r = rAt(i + 0.5), rUp = rAt(i + 1.5);
    let any = false;
    for (let z = z0; z < z0 + size; z++) for (let x = x0; x < x0 + size; x++) {
      const dd = Math.hypot(x + 0.5 - cx, z + 0.5 - cz);
      if (dd > r) continue;
      const shell = dd > r - 1.6 || dd > rUp - 0.3 || i === Hd - 1;
      if (!shell && !opts.solid) continue;
      b.set(x, y + i, z, color, 'plate');
      any = true;
    }
    if (any) top = y + i + 1;
  }
  return top;
}

// Stepped cone of plates
function coneRoof(ctx, cx, y, cz, R, Hc, color, tip) {
  const { b } = ctx;
  const x0 = Math.floor(cx - R - 1), z0 = Math.floor(cz - R - 1), size = Math.ceil(2 * R + 3);
  let topY = y;
  for (let i = 0; i < Hc; i++) {
    const r = R * (1 - i / Hc) + 0.25;
    const rUp = R * (1 - (i + 1) / Hc) + 0.25;
    let n = 0;
    for (let z = z0; z < z0 + size; z++) for (let x = x0; x < x0 + size; x++) {
      const dd = Math.hypot(x + 0.5 - cx, z + 0.5 - cz);
      if (dd > r) continue;
      if (dd < rUp - 1.4 && i < Hc - 1) continue;
      b.set(x, y + i, z, color, 'plate'); n++;
    }
    if (!n) break;
    topY = y + i + 1;
  }
  if (tip) {
    const odd = Math.abs((cx % 1) - 0.5) < 0.01;
    if (odd) b.part('4589', tip, Math.floor(cx), topY, Math.floor(cz), 0);
    else b.part('4073', tip, Math.round(cx) - 1, topY, Math.round(cz) - 1, 0);
  }
  return topY;
}

function roof(ctx, r, x0, y, z0, w, d, wallColor) {
  const { b } = ctx;
  if (!r || r.type === 'none') return y;
  const type = r.type || 'gable';
  const color = col(r.color, 'darkred');
  const under = col(r.under, wallColor);
  const ov = clamp(int(r.overhang, type === 'flat' ? 0 : 1), 0, 2);
  if (type === 'flat') {
    b.box(x0, y, z0, w, 1, d, under, { mode: 'plate' });
    b.box(x0, y + 1, z0, w, 1, d, col(r.color, 'dbg'), { mode: 'tile' });
    const par = r.parapet !== false;
    if (par) {
      b.box(x0, y + 1, z0, w, 3, d, col(r.parapetColor, wallColor), { mode: 'brick', hollow: true });
      b.box(x0, y + 4, z0, w, 1, d, col(r.capColor, 'lbg'), { mode: 'tile', hollow: true });
    }
    // rooftop details
    if (r.details !== false && w >= 6 && d >= 6) {
      b.box(x0 + 2, y + 1, z0 + 2, 2, 3, 2, 'lbg');
      b.part('3068b', 'dbg', x0 + 2, y + 4, z0 + 2, 0);
      b.part('3024', 'dbg', x0 + w - 3, y + 1, z0 + d - 3, 0);
      b.part('4073', 'lbg', x0 + w - 3, y + 2, z0 + d - 3, 0);
    }
    return y + (par ? 5 : 2);
  }
  if (type === 'dome' || type === 'onion') {
    b.box(x0, y, z0, w, 1, d, under, { mode: 'plate' });
    const R = Math.min(w, d) / 2 - (r.inset ?? 0.5);
    const t = dome(ctx, x0 + w / 2, y + 1, z0 + d / 2, R, color, { squash: type === 'onion' ? 3 : 2.5 });
    const fin = col(r.finial, 'gold');
    const odd = (Math.min(w, d) % 2) === 1;
    if (odd) { b.part('3062b', fin, Math.floor(x0 + w / 2), t, Math.floor(z0 + d / 2)); b.part('4589', fin, Math.floor(x0 + w / 2), t + 3, Math.floor(z0 + d / 2)); }
    else b.part('4032', fin, Math.round(x0 + w / 2) - 1, t, Math.round(z0 + d / 2) - 1);
    return t + 3;
  }
  if (type === 'cone' || type === 'spire') {
    const R = Math.min(w, d) / 2 + ov * 0.5;
    const Hc = int(r.height, Math.round(R * (type === 'spire' ? 6 : 3.5)));
    return coneRoof(ctx, x0 + w / 2, y, z0 + d / 2, R, Hc, color, col(r.tip, 'gold'));
  }
  // ceiling layer with overhang
  let axis = r.axis === 'x' || r.axis === 'z' ? r.axis : (w >= d ? 'x' : 'z');
  if (type === 'hip' || type === 'pyramid') {
    let rx = x0 - ov, rz = z0 - ov, rw = w + 2 * ov, rd = d + 2 * ov;
    b.box(rx, y, rz, rw, 1, rd, under, { mode: 'plate' });
    return roofHip(ctx, rx, y + 1, rz, rw, rd, color, under, r.finial === undefined ? (type === 'pyramid' ? 'cone' : null) : r.finial);
  }
  // gable
  let rx = x0, rz = z0, rw = w, rd = d;
  if (axis === 'x') { rz -= ov; rd += 2 * ov; if (rd % 2) rd += 1; }
  else { rx -= ov; rw += 2 * ov; if (rw % 2) rw += 1; }
  b.box(rx, y, rz, rw, 1, rd, under, { mode: 'plate' });
  let avoid = null;
  const chim = r.chimney;
  let chimRect = null;
  if (chim) {
    const cw = 2;
    const cx = axis === 'x' ? x0 + w - 3 : x0 + 1, cz = axis === 'x' ? z0 + 1 : z0 + d - 3;
    chimRect = [cx, cz, cw];
    avoid = (x, z) => x >= cx && x < cx + cw && z >= cz && z < cz + cw;
  }
  const top = roofGable(ctx, rx, y + 1, rz, rw, rd, axis, color, col(r.gable, wallColor), avoid);
  if (chimRect) {
    const [cx, cz, cw] = chimRect;
    const chc = col(typeof chim === 'string' ? chim : r.chimneyColor, 'darkred');
    b.box(cx, y + 1, cz, cw, top - y - 1 + 3, cw, chc, { mode: 'brick' });
    const ct = y + 1 + Math.floor((top - y - 1 + 3) / 3) * 3;
    b.box(cx, ct, cz, cw, 1, cw, 'dbg', { mode: 'plate' });
  }
  return top;
}

// ------------------------------------------------------------------ elements
const ELEMENTS = {};

ELEMENTS.ground = (ctx, e) => {
  const c = col(e.color, 'tan');
  const { x0, z0, w, d, test } = cellsOf(e, ctx.W, ctx.D);
  const mix = Array.isArray(e.mix) ? e.mix.map(m => col(m)) : null;
  forRect(x0, z0, w, d, (x, z) => {
    if (!test(x, z)) return;
    const fc = mix && ctx.rand() < (e.mixAmount ?? 0.3) ? mix[Math.floor(ctx.rand() * mix.length)] : col(e.finishColor, c);
    surfaceCell(ctx, x, z, c, e.finish || 'plate', fc);
  });
};
ELEMENTS.plaza = (ctx, e) => ELEMENTS.ground(ctx, { finish: 'tile', color: 'lbg', mix: ['tan', 'lbg', 'dbg'], mixAmount: 0.25, ...e });

ELEMENTS.water = (ctx, e) => {
  const c = col(e.color, 'darkazure');
  const shimmer = (e.shimmer || ['medazure', 'tlightblue', 'darkazure']).map(s => col(s));
  const { x0, z0, w, d, test } = cellsOf(e, ctx.W, ctx.D);
  forRect(x0, z0, w, d, (x, z) => {
    if (!test(x, z)) return;
    const r = ctx.rand();
    const edge = !test(x - 1, z) || !test(x + 1, z) || !test(x, z - 1) || !test(x, z + 1);
    const fc = edge && e.foam !== false && r < 0.35 ? 'white' : r < 0.55 ? c : shimmer[Math.floor(ctx.rand() * shimmer.length)];
    surfaceCell(ctx, x, z, col(e.bed, 'blue'), 'tile', fc);
  });
};

function strokeCells(ctx, pts, width, fn) {
  const P = pts.map(p => [num(p[0]), num(p[1])]);
  const xs = P.map(p => p[0]), zs = P.map(p => p[1]);
  const x0 = Math.floor(Math.min(...xs) - width), x1 = Math.ceil(Math.max(...xs) + width);
  const z0 = Math.floor(Math.min(...zs) - width), z1 = Math.ceil(Math.max(...zs) + width);
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    let best = 1e9, bt = 0, bi = 0;
    for (let i = 0; i < P.length - 1; i++) {
      const [dd, t] = distSeg(x + 0.5, z + 0.5, P[i][0], P[i][1], P[i + 1][0], P[i + 1][1]);
      if (dd < best) { best = dd; bt = t; bi = i; }
    }
    if (best <= width / 2) fn(x, z, best, bi + bt);
  }
}

ELEMENTS.path = (ctx, e) => {
  const c = col(e.color, 'tan');
  const pts = e.points || [[e.x, e.z], [num(e.x) + num(e.w, 4), num(e.z) + num(e.d, 0)]];
  const mix = e.mix ? e.mix.map(m => col(m)) : [col('darktan')];
  strokeCells(ctx, pts, num(e.width, 2), (x, z) => {
    const fc = ctx.rand() < (e.mixAmount ?? 0.25) ? mix[Math.floor(ctx.rand() * mix.length)] : c;
    surfaceCell(ctx, x, z, c, e.finish || 'tile', fc);
  });
};

ELEMENTS.road = (ctx, e) => {
  const c = col(e.color, 'dbg');
  const mark = e.marking === false ? null : col(e.marking, 'white');
  const pts = e.points || [[e.x, e.z], [num(e.x) + num(e.w, 8), num(e.z)]];
  const width = num(e.width, 6);
  strokeCells(ctx, pts, width, (x, z, dd, t) => {
    let fc = c;
    if (mark && dd < 0.5 && Math.floor(t * 4 + (x + z) * 0.5) % 2 === 0) fc = mark;
    if (e.curb !== false && dd > width / 2 - 1) fc = col(e.curb, 'lbg');
    surfaceCell(ctx, x, z, c, 'tile', fc);
  });
};

ELEMENTS.box = (ctx, e) => {
  const { b, G } = ctx;
  const unit = e.unit || e.mode || 'brick';
  const h = Math.max(1, int(e.h, unit === 'brick' ? 3 : 1));
  const x = int(e.x), y = G + int(e.y), z = int(e.z), w = Math.max(1, int(e.w, 2)), d = Math.max(1, int(e.d, 2));
  const c = col(e.color, 'lbg');
  b.group(e.name || 'Block', { kind: 'struct', sub: !!e.sub }, () => {
    b.box(x, y, z, w, h, d, c, { mode: unit, hollow: !!e.hollow });
    if (e.bevel) bevelTop(ctx, x, y + h, z, w, d, col(e.bevel === true ? e.color : e.bevel, c), col(e.under, c), e.top ? col(e.top) : null);
    else if (e.top) b.box(x, y + h, z, w, 1, d, col(e.top, 'lbg'), { mode: 'tile' });
  });
};

// Chamfered top: a ceiling plate, a ring of 45 degree slopes and a tiled deck.
function bevelTop(ctx, x, y, z, w, d, color, under, deck) {
  const { b } = ctx;
  b.box(x, y, z, w, 1, d, under, { mode: 'plate' });
  if (w < 4 || d < 4) { b.box(x, y + 1, z, w, 1, d, deck || color, { mode: 'tile' }); return y + 2; }
  const X1 = x + w - 1, Z1 = z + d - 1, yc = y + 1;
  b.part('3045', color, x, yc, z, 2);
  b.part('3045', color, X1 - 1, yc, z, 3);
  b.part('3045', color, X1 - 1, yc, Z1 - 1, 0);
  b.part('3045', color, x, yc, Z1 - 1, 1);
  if (w > 4) { slopeRun(b, 'slope', color, x + 2, yc, z, w - 4, 'x', 2); slopeRun(b, 'slope', color, x + 2, yc, Z1 - 1, w - 4, 'x', 0); }
  if (d > 4) { slopeRun(b, 'slope', color, x, yc, z + 2, d - 4, 'z', 1); slopeRun(b, 'slope', color, X1 - 1, yc, z + 2, d - 4, 'z', 3); }
  if (w > 4 && d > 4) {
    b.box(x + 2, yc, z + 2, w - 4, 3, d - 4, color, { mode: 'brick' });
    b.box(x + 2, yc + 3, z + 2, w - 4, 1, d - 4, deck || color, { mode: 'tile' });
    return yc + 4;
  }
  return yc + 3;
}

// Specific pieces at exact positions (round bricks, domes, cones, slopes, tiles...).
ELEMENTS.parts = (ctx, e) => {
  const { b, G } = ctx;
  b.group(e.name || 'Details', { kind: 'detail', sub: !!e.sub }, () => {
    for (const it of Array.isArray(e.items) ? e.items : []) {
      if (!it || !PARTS[it.part]) { if (it && it.part) b.warnings.push('Unknown part ' + it.part); continue; }
      b.part(String(it.part), col(it.color, 'lbg'), int(it.x), G + int(it.y), int(it.z), int(it.r));
    }
  });
};

// Several elements built as one assembly (one bag group / one sub-build), optionally offset.
ELEMENTS.group = (ctx, e) => {
  const { b } = ctx;
  const ox = int(e.x), oy = int(e.y), oz = int(e.z);
  const shift = c => {
    const o = { ...c };
    if (o.x !== undefined) o.x = num(o.x) + ox;
    if (o.z !== undefined) o.z = num(o.z) + oz;
    o.y = num(o.y) + oy;
    if (Array.isArray(o.items)) o.items = o.items.map(it => ({ ...it, x: num(it.x) + ox, y: num(it.y) + oy, z: num(it.z) + oz }));
    if (Array.isArray(o.from)) o.from = [num(o.from[0]) + ox, num(o.from[1]) + oz];
    if (Array.isArray(o.to)) o.to = [num(o.to[0]) + ox, num(o.to[1]) + oz];
    return o;
  };
  b.group(e.name || 'Assembly', { kind: 'struct', sub: !!e.sub }, () => {
    const orig = b.group;
    b.group = (n, o, fn) => { (typeof o === 'function' ? o : fn)(); return b.g; };
    try {
      for (const c of Array.isArray(e.elements) ? e.elements : []) {
        const fn = c && ELEMENTS[c.type];
        if (!fn || c.type === 'group' || c.type === 'custom') continue;
        fn(ctx, shift(c));
      }
    } finally { b.group = orig; }
  });
};

ELEMENTS.cylinder = (ctx, e) => {
  const { b, G } = ctx;
  const r = Math.max(0.5, num(e.r, 2));
  const cx = num(e.x), cz = num(e.z);
  const y = G + int(e.y), h = Math.max(1, int(e.h, 6));
  const unit = e.unit || 'brick';
  b.group(e.name || 'Cylinder', { kind: 'struct', sub: !!e.sub }, () => {
    const x0 = Math.floor(cx - r - 1), z0 = Math.floor(cz - r - 1), s = Math.ceil(2 * r + 2);
    const inC = (x, z) => Math.hypot(x + 0.5 - cx, z + 0.5 - cz) <= r;
    b.shape(x0, y, z0, s, s, h, col(e.color, 'lbg'), (x, z) => inC(x, z) && (!e.hollow || !inC(x - 1, z) || !inC(x + 1, z) || !inC(x, z - 1) || !inC(x, z + 1)), unit);
  });
};

ELEMENTS.blob = (ctx, e) => {
  const { b, G } = ctx;
  const rx = Math.max(0.6, num(e.rx ?? e.r, 2)), ry = Math.max(0.6, num(e.ry ?? e.r, 2)) * 2.5, rz = Math.max(0.6, num(e.rz ?? e.r, 2));
  const cx = num(e.x), cy = G + num(e.y, ry / 2.5), cz = num(e.z);
  const colors = Array.isArray(e.colors) ? e.colors.map(c => col(c)) : null;
  b.group(e.name || 'Shape', { kind: 'struct', sub: !!e.sub }, () => {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const v = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 + ((z + 0.5 - cz) / rz) ** 2;
      if (v > 1 || y < G) continue;
      const c = colors ? colors[Math.floor(ctx.rand() * colors.length)] : col(e.color, 'green');
      b.set(x, y, z, c, 'plate');
    }
  });
};

ELEMENTS.voxels = (ctx, e) => {
  const { b, G } = ctx;
  const unit = e.unit === 'plate' ? 'plate' : 'brick';
  const lh = unit === 'brick' ? 3 : 1;
  const key = e.key || {};
  const layers = Array.isArray(e.layers) ? e.layers : [];
  const x0 = int(e.x), z0 = int(e.z), y0 = G + int(e.y);
  b.group(e.name || 'Sculpture', { kind: 'struct', sub: !!e.sub }, () => {
    layers.forEach((rows, li) => {
      if (typeof rows === 'string') rows = rows.split('\n');
      if (!Array.isArray(rows)) return;
      rows.forEach((row, zi) => {
        String(row).split('').forEach((ch, xi) => {
          if (ch === '.' || ch === ' ' || ch === '_') return;
          const c = key[ch];
          if (!c) return;
          const y = y0 + li * lh;
          for (let k = 0; k < lh; k++) b.set(x0 + xi, y + k, z0 + zi, col(c), unit, y);
        });
      });
    });
  });
};

ELEMENTS.hill = (ctx, e) => {
  const { b, G, rand } = ctx;
  const { x0, z0, w, d } = cellsOf({ ...e, shape: 'rect' }, ctx.W, ctx.D);
  const top = col(e.color, 'green'), side = col(e.side, 'darktan');
  const Hm = Math.max(1, int(e.height, 12));
  let hm = null;
  if (Array.isArray(e.heightmap)) {
    hm = e.heightmap.map(r => String(r).split('').map(ch => (/[0-9]/.test(ch) ? +ch : /[a-z]/.test(ch) ? ch.charCodeAt(0) - 87 : 0)));
  }
  const cx = x0 + w / 2, cz = z0 + d / 2;
  const H = (x, z) => {
    if (hm) {
      const row = hm[Math.floor(((z - z0) / d) * hm.length)] || [];
      const v = row[Math.floor(((x - x0) / w) * row.length)] || 0;
      return Math.round((v / 9) * Hm);
    }
    const dd = Math.hypot((x + 0.5 - cx) / (w / 2), (z + 0.5 - cz) / (d / 2));
    if (dd > 1) return 0;
    const s = Math.cos((dd * Math.PI) / 2);
    return Math.round(Hm * Math.pow(s, e.shape === 'mesa' ? 0.3 : 0.9) + (rand() - 0.5) * 1.2);
  };
  const hh = [];
  for (let z = 0; z < d; z++) { hh.push([]); for (let x = 0; x < w; x++) hh[z].push(Math.max(0, H(x0 + x, z0 + z))); }
  const at = (x, z) => (x < 0 || z < 0 || x >= w || z >= d ? 0 : hh[z][x]);
  b.group(e.name || 'Hillside', { kind: 'terrain' }, () => {
    for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
      const h = hh[z][x];
      if (!h) continue;
      const minN = Math.min(at(x - 1, z), at(x + 1, z), at(x, z - 1), at(x, z + 1));
      for (let k = 0; k < h; k++) {
        const y = G + k;
        const exposedSide = k >= minN;
        const nearTop = k >= h - 2;
        if (!exposedSide && !nearTop && k < h - 4) {
          // interior: keep a 2-stud shell only
          const deep = Math.min(at(x - 2, z), at(x + 2, z), at(x, z - 2), at(x, z + 2));
          if (k < deep - 3) continue;
        }
        const c = nearTop ? top : (k >= h - 4 && rand() < 0.5 ? top : side);
        const brickOk = k < h - 2 && (k % 3 === 0 ? k + 2 < h - 2 : true);
        b.set(x0 + x, y, z0 + z, c, brickOk ? 'brick' : 'plate', courseLs(y, G));
      }
    }
  });
};

ELEMENTS.rocks = (ctx, e) => {
  const { b, G, rand } = ctx;
  const { x0, z0, w, d, test } = cellsOf(e, ctx.W, ctx.D);
  const colors = (e.colors || ['dbg', 'lbg', 'dbg']).map(c => col(c));
  const n = Math.max(1, int(e.count, Math.round((w * d) / 10)));
  b.group(e.name || 'Rocks', { kind: 'detail' }, () => {
    for (let i = 0; i < n; i++) {
      const rx = x0 + Math.floor(rand() * w), rz = z0 + Math.floor(rand() * d);
      if (!test(rx, rz)) continue;
      const r = 0.8 + rand() * num(e.size, 1.6);
      const h = 1 + Math.floor(rand() * num(e.height, 4));
      const c = colors[Math.floor(rand() * colors.length)];
      for (let z = Math.floor(rz - r); z <= rz + r; z++) for (let x = Math.floor(rx - r); x <= rx + r; x++) {
        const dd = Math.hypot(x - rx, z - rz) / r;
        if (dd > 1 || !test(x, z)) continue;
        const hh = Math.max(1, Math.round(h * (1 - dd * 0.7)));
        for (let k = 0; k < hh; k++) b.set(x, G + k, z, c, 'plate');
      }
    }
  });
};

ELEMENTS.flowers = (ctx, e) => {
  const { b, G, rand } = ctx;
  const { x0, z0, w, d, test } = cellsOf(e, ctx.W, ctx.D);
  const colors = (e.colors || ['red', 'yellow', 'white', 'pink', 'lavender']).map(c => col(c));
  const leaves = (e.leaves || ['brightgreen', 'green', 'lime']).map(c => col(c));
  const dens = clamp(num(e.density, 0.35), 0.02, 1);
  const y = G + int(e.y);
  b.group(e.name || 'Flower beds', { kind: 'detail' }, () => {
    forRect(x0, z0, w, d, (x, z) => {
      if (!test(x, z) || rand() > dens) return;
      if (b.filled(x, y, z)) return;
      if (rand() < 0.62) b.part('33291', colors[Math.floor(rand() * colors.length)], x, y, z);
      else if (rand() < 0.6) b.part('4073', leaves[Math.floor(rand() * leaves.length)], x, y, z);
      else { b.part('3062b', leaves[0], x, y, z); b.part('33291', colors[Math.floor(rand() * colors.length)], x, y + 3, z); }
    });
  });
};

ELEMENTS.hedge = (ctx, e) => {
  const { b, G, rand } = ctx;
  const { x0, z0, w, d, test } = cellsOf(e, ctx.W, ctx.D);
  const h = Math.max(1, int(e.h, 4));
  const c = col(e.color, 'green');
  b.group(e.name || 'Hedge', { kind: 'detail' }, () => {
    forRect(x0, z0, w, d, (x, z) => {
      if (!test(x, z)) return;
      for (let k = 0; k < h; k++) b.set(x, G + k, z, k === h - 1 && rand() < 0.3 ? col(e.accent, 'brightgreen') : c, 'plate');
    });
  });
};

ELEMENTS.tree = (ctx, e) => {
  const { b, G, rand } = ctx;
  const x = int(e.x), z = int(e.z), y0 = G + int(e.y);
  const style = e.style || 'round';
  const size = clamp(num(e.size, 2), 1, 4);
  const trunk = col(e.trunk, style === 'palm' ? 'darktan' : 'brown');
  const leaf = col(e.color, style === 'pine' ? 'darkgreen' : style === 'blossom' ? 'pink' : style === 'autumn' ? 'orange' : 'green');
  const accent = col(e.accent, style === 'blossom' ? 'white' : style === 'autumn' ? 'yellow' : style === 'pine' ? 'green' : 'brightgreen');
  b.group(e.name || (style === 'pine' ? 'Pine tree' : style === 'palm' ? 'Palm tree' : 'Tree'), { sub: true, kind: 'tree' }, () => {
    if (style === 'bush') {
      const r = 0.9 + size * 0.5;
      blobAt(b, rand, x + 0.5, y0 + r * 1.6, z + 0.5, r, r * 2, r, [leaf, leaf, accent], y0);
      return;
    }
    const tH = style === 'palm' ? 3 + Math.round(size * 1.5) : style === 'pine' ? Math.max(1, Math.round(size * 0.7)) : 1 + Math.round(size * 0.7);
    for (let i = 0; i < tH; i++) b.part('3062b', trunk, x, y0 + i * 3, z);
    const yt = y0 + tH * 3;
    if (style === 'pine') {
      const tiers = 2 + Math.round(size);
      let r = 1.2 + size * 0.75, yy = yt;
      for (let t = 0; t < tiers; t++) {
        for (let k = 0; k < 3; k++) {
          const more = t < tiers - 1 && r - 0.7 >= 0.6;
          const rr = k === 2 && more ? Math.max(1.0, r - 1) : Math.max(0.5, r - k * 0.5);
          for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
            if (Math.hypot(dx, dz) > rr) continue;
            b.set(x + dx, yy + k, z + dz, (k === 0 && rand() < 0.25) ? accent : leaf, 'plate');
          }
        }
        yy += 3; r -= 0.7;
        if (r < 0.6) break;
      }
      b.part('4589', leaf, x, yy, z);
      return;
    }
    if (style === 'palm') {
      // two crossed layers of fronds + sloped tips
      for (let k = -2; k <= 2; k++) { b.set(x + k, yt, z, leaf, 'plate'); }
      for (let k = -2; k <= 2; k++) { b.set(x, yt + 1, z + k, leaf, 'plate'); }
      b.part('3040', accent, x, yt + 2, z - 2, 2);
      b.part('3040', accent, x, yt + 2, z + 1, 0);
      b.part('3040', accent, x - 2, yt + 1, z, 1);
      b.part('3040', accent, x + 1, yt + 1, z, 3);
      b.part('4073', 'brown', x - 1, yt - 1, z);
      b.part('4073', 'brown', x + 1, yt - 1, z);
      b.part('4073', leaf, x, yt + 2, z);
      return;
    }
    const r = 1.1 + size * 0.75;
    blobAt(b, rand, x + 0.5, yt + r * 2.2 - 1, z + 0.5, r, r * 2.4, r, [leaf, leaf, leaf, accent], yt);
    if (e.fruit) {
      const fc = col(e.fruit, 'red');
      for (let i = 0; i < 4; i++) {
        const a = rand() * Math.PI * 2;
        const fx = Math.round(x + Math.cos(a) * r), fz = Math.round(z + Math.sin(a) * r);
        let fy = yt + Math.round(r * 2);
        while (fy < yt + r * 5 && b.filled(fx, fy, fz)) fy++;
        if (b.filled(fx, fy - 1, fz)) b.part('4073', fc, fx, fy, fz);
      }
    }
  });
};

function blobAt(b, rand, cx, cy, cz, rx, ry, rz, colors, minY) {
  // bricks where a whole course is inside the blob, plates elsewhere (keeps part counts sane)
  const inside = (x, y, z) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 + ((z + 0.5 - cz) / rz) ** 2 <= 1;
  const yA = Math.max(minY, Math.floor(cy - ry)), yB = Math.ceil(cy + ry);
  const X0 = Math.floor(cx - rx - 1), X1 = Math.ceil(cx + rx), Z0 = Math.floor(cz - rz - 1), Z1 = Math.ceil(cz + rz);
  // drop one-stud spurs that would hang in the air: a cell stays if something is under it, or if it
  // sits between neighbours and one of them is supported (so a longer piece can reach back over it)
  const keep = new Set();
  const K = (x, y, z) => x + ',' + y + ',' + z;
  for (let y = yA; y <= yB; y++) {
    const layer = [];
    for (let z = Z0; z <= Z1; z++) for (let x = X0; x <= X1; x++) if (inside(x, y, z)) layer.push([x, z]);
    const here = new Set(layer.map(([x, z]) => x + ',' + z));
    const held = (x, z) => y === yA || keep.has(K(x, y - 1, z));
    for (const [x, z] of layer) {
      if (held(x, z)) { keep.add(K(x, y, z)); continue; }
      const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => [x + dx, z + dz]).filter(([a, c]) => here.has(a + ',' + c));
      if (nb.length >= 2 && nb.some(([a, c]) => held(a, c))) keep.add(K(x, y, z));
    }
  }
  for (let yc = yA; yc <= yB; yc += 3) for (let z = Z0; z <= Z1; z++) for (let x = X0; x <= X1; x++) {
    const ins = [0, 1, 2].map(k => yc + k <= yB && keep.has(K(x, yc + k, z)));
    if (!ins.some(Boolean)) continue;
    const c = colors[Math.floor(rand() * colors.length)];
    if (ins.every(Boolean)) { for (let k = 0; k < 3; k++) b.set(x, yc + k, z, c, 'brick', yc); }
    else ins.forEach((v, k) => { if (v) b.set(x, yc + k, z, c, 'plate'); });
  }
}

ELEMENTS.lamp = (ctx, e) => {
  const { b, G } = ctx;
  const x = int(e.x), z = int(e.z), y0 = G + int(e.y);
  const h = clamp(int(e.height, 3), 1, 8);
  const c = col(e.color, 'black');
  b.group(e.name || 'Street lamp', { sub: true, kind: 'lamp' }, () => {
    b.part('4073', c, x, y0, z);
    for (let i = 0; i < h; i++) b.part('3062b', c, x, y0 + 1 + i * 3, z);
    const yt = y0 + 1 + h * 3;
    b.part('3062b', col(e.light, 'tyellow'), x, yt, z);
    b.part('4589', c, x, yt + 3, z);
  });
};

ELEMENTS.fence = (ctx, e) => {
  const { b, G } = ctx;
  const c = col(e.color, 'white');
  const [ax, az] = e.from || [e.x, e.z];
  const [bx, bz] = e.to || [num(e.x) + num(e.w, 4), num(e.z)];
  const y = G + int(e.y);
  b.group(e.name || 'Fence', { kind: 'detail' }, () => {
    const alongX = Math.abs(bx - ax) >= Math.abs(bz - az);
    const len = Math.round(Math.abs(alongX ? bx - ax : bz - az));
    const sx = Math.round(Math.min(ax, bx)), sz = Math.round(Math.min(az, bz));
    let i = 0;
    while (i < len) {
      const px = alongX ? sx + i : Math.round(ax), pz = alongX ? Math.round(az) : sz + i;
      if (len - i >= 4 && b.part('3633', c, px, y, pz, alongX ? 0 : 1)) { i += 4; continue; }
      b.part('3062b', c, px, y, pz); i++;
    }
  });
};

ELEMENTS.wall = (ctx, e) => {
  const { b, G } = ctx;
  const c = col(e.color, 'lbg');
  const [ax, az] = e.from || [e.x, e.z];
  const [bx, bz] = e.to || [num(e.x) + num(e.w, 8), num(e.z)];
  const t = clamp(int(e.thickness, 1), 1, 4);
  const hb = clamp(int(e.height, 3), 1, 40);
  const y = G + int(e.y);
  b.group(e.name || 'Wall', { kind: 'struct' }, () => {
    const cells = new Set();
    strokeCells(ctx, [[ax + 0.5, az + 0.5], [bx + 0.5, bz + 0.5]], t, (x, z) => cells.add(x + ',' + z));
    let k = 0;
    for (const key of cells) {
      const [x, z] = key.split(',').map(Number);
      brickCol(b, x, z, y, hb * 3, c, y);
      if (e.cap === 'crenel' || e.crenellated) { if ((x + z) % 2 === 0) brickCol(b, x, z, y + hb * 3, 3, c, y + hb * 3); else b.set(x, y + hb * 3, z, col(e.capColor, c), 'tile'); }
      else if (e.cap !== 'none') b.set(x, y + hb * 3, z, col(e.capColor, c), 'tile');
      k++;
    }
  });
};

ELEMENTS.colonnade = (ctx, e) => {
  const { b, G } = ctx;
  const c = col(e.color, 'white');
  const [ax, az] = e.from || [e.x, e.z];
  const [bx, bz] = e.to || [num(e.x) + num(e.w, 8), num(e.z)];
  const hb = clamp(int(e.height, 3), 1, 20);
  const sp = clamp(int(e.spacing, 2), 1, 6);
  const y = G + int(e.y);
  b.group(e.name || 'Colonnade', { kind: 'struct' }, () => {
    const alongX = Math.abs(bx - ax) >= Math.abs(bz - az);
    const len = Math.round(Math.abs(alongX ? bx - ax : bz - az)) + 1;
    const sx = Math.round(Math.min(ax, bx)), sz = Math.round(Math.min(az, bz));
    for (let i = 0; i < len; i++) {
      const px = alongX ? sx + i : Math.round(ax), pz = alongX ? Math.round(az) : sz + i;
      b.set(px, y, pz, col(e.baseColor, c), 'plate');
      if (i % sp === 0 || i === len - 1) for (let k = 0; k < hb; k++) b.part('3062b', c, px, y + 1 + k * 3, pz);
      const yt = y + 1 + hb * 3;
      b.set(px, yt, pz, c, 'plate');
      brickCol(b, px, pz, yt + 1, 3, col(e.beamColor, c), yt + 1);
      b.set(px, yt + 4, pz, col(e.capColor, c), 'tile');
    }
  });
};

ELEMENTS.stairs = (ctx, e) => {
  const { b, G } = ctx;
  const c = col(e.color, 'lbg');
  const x = int(e.x), z = int(e.z), w = Math.max(1, int(e.w, 2));
  const steps = clamp(int(e.steps, 4), 1, 30), rise = clamp(int(e.rise, 2), 1, 3);
  const dir = e.dir || 'N';
  const y = G + int(e.y);
  b.group(e.name || 'Stairs', { kind: 'struct' }, () => {
    for (let s = 0; s < steps; s++) {
      const h = (s + 1) * rise;
      for (let k = 0; k < w; k++) {
        let px, pz;
        if (dir === 'N') { px = x + k; pz = z + steps - 1 - s; }
        else if (dir === 'S') { px = x + k; pz = z + s; }
        else if (dir === 'E') { px = x + s; pz = z + k; }
        else { px = x + steps - 1 - s; pz = z + k; }
        for (let yy = 0; yy < h - 1; yy++) b.set(px, y + yy, pz, c, 'plate');
        b.set(px, y + h - 1, pz, col(e.top, c), 'tile');
      }
    }
  });
};

ELEMENTS.bench = (ctx, e) => {
  const { b, G } = ctx;
  const x = int(e.x), z = int(e.z), y = G + int(e.y);
  const alongX = (e.dir || 'x') === 'x';
  b.group('Bench', { sub: true, kind: 'furniture' }, () => {
    b.part('4073', 'black', x, y, z); b.part('4073', 'black', alongX ? x + 3 : x, y, alongX ? z : z + 3);
    b.part('3710', col(e.color, 'brown'), x, y + 1, z, alongX ? 0 : 1);
    b.part('2431', col(e.color, 'brown'), x, y + 2, z, alongX ? 0 : 1);
  });
};

ELEMENTS.table = (ctx, e) => {
  const { b, G } = ctx;
  const x = int(e.x), z = int(e.z), y = G + int(e.y);
  b.group('Table', { sub: true, kind: 'furniture' }, () => {
    b.part('3062b', col(e.leg, 'dbg'), x, y, z);
    b.part('4032', col(e.color, 'white'), x, y + 3, z);
    b.part('14769', col(e.top, e.color || 'white'), x, y + 4, z);
    if (e.chairs !== false) {
      for (const [dx, dz] of [[-1, 0], [2, 1]]) {
        b.part('3005', col(e.chair, 'brown'), x + dx, y, z + dz);
        b.part('3070b', col(e.chair, 'brown'), x + dx, y + 3, z + dz);
      }
    }
  });
};

ELEMENTS.umbrella = (ctx, e) => {
  const { b, G } = ctx;
  const x = int(e.x), z = int(e.z), y = G + int(e.y);
  const c1 = col(e.color, 'red'), c2 = col(e.color2, 'white');
  b.group('Patio umbrella', { sub: true, kind: 'furniture' }, () => {
    b.part('4073', 'dbg', x, y, z);
    for (let i = 0; i < 3; i++) b.part('3062b', 'white', x, y + 1 + i * 3, z);
    const yt = y + 10;
    for (let dx = -1; dx <= 1; dx++) b.part('3623', c1, x + dx, yt, z - 1, 1);
    for (let dz = -1; dz <= 1; dz++) b.part('3623', dz ? c2 : c1, x - 1, yt + 1, z + dz, 0);
    b.part('4073', c2, x, yt + 2, z);
  });
};

ELEMENTS.flag = (ctx, e) => {
  const { b, G } = ctx;
  const x = int(e.x), z = int(e.z), y = G + int(e.y);
  const h = clamp(int(e.height, 4), 2, 12);
  b.group('Flag pole', { sub: true, kind: 'detail' }, () => {
    for (let i = 0; i < h; i++) b.part('3062b', col(e.pole, 'lbg'), x, y + i * 3, z);
    b.part('3004', col(e.color, 'red'), x, y + h * 3, z, 0);
    b.part('3023', col(e.color2, e.color || 'white'), x, y + h * 3 + 3, z, 0);
    b.part('4073', 'gold', x, y + h * 3 + 4, z);
  });
};

ELEMENTS.balloons = (ctx, e) => {
  const { b, G, rand } = ctx;
  const x = int(e.x), z = int(e.z), y0 = G + int(e.y);
  const lift = clamp(int(e.lift, 6), 1, 30);
  const r = clamp(num(e.r, 3), 1.5, 6);
  const colors = (e.colors || ['red', 'yellow', 'blue', 'brightgreen', 'orange', 'pink', 'medazure', 'lavender', 'lime', 'white']).map(c => col(c));
  b.group(e.name || 'Balloon cluster', { kind: 'balloons' }, () => {
    for (let i = 0; i < lift; i++) b.part('3062b', 'tclear', x, y0 + i * 3, z);
    const cy = y0 + lift * 3 + r * 2.5;
    const ry = r * 2.6;
    for (let yy = Math.floor(cy - ry); yy <= cy + ry; yy += 3) for (let zz = Math.floor(z - r); zz <= z + r; zz++) for (let xx = Math.floor(x - r); xx <= x + r; xx++) {
      const v = ((xx - x) / r) ** 2 + ((yy + 1.5 - cy) / ry) ** 2 + ((zz - z) / r) ** 2;
      if (v > 1) continue;
      const shell = v > 0.45;
      if (shell) b.part('3062b', colors[Math.floor(rand() * colors.length)], xx, yy, zz);
      else for (let k = 0; k < 3; k++) b.set(xx, yy + k, zz, 'white', 'brick', yy);
    }
  });
};

ELEMENTS.dome = (ctx, e) => {
  const { b, G } = ctx;
  const R = clamp(num(e.r, 3), 1, 20);
  b.group(e.name || 'Dome', { kind: 'struct' }, () => {
    const t = dome(ctx, num(e.x), G + int(e.y), num(e.z), R, col(e.color, 'white'), { squash: num(e.squash, 2.2) });
    if (e.finial !== false) {
      const fx = Math.floor(num(e.x)), fz = Math.floor(num(e.z));
      b.part('4073', col(e.finial, 'gold'), fx, t, fz);
      b.part('4589', col(e.finial, 'gold'), fx, t + 1, fz);
    }
  });
};

ELEMENTS.pyramid = (ctx, e) => {
  const { b, G } = ctx;
  const x = int(e.x), z = int(e.z), w = Math.max(4, int(e.w, 8)), d = Math.max(4, int(e.d, w));
  const c = col(e.color, 'tan');
  b.group(e.name || 'Pyramid', { kind: 'struct' }, () => {
    if (e.stepped) {
      let k = 0;
      for (; Math.min(w, d) - 2 * k > 0; k++) b.box(x + k, G + 3 * k, z + k, w - 2 * k, 3, d - 2 * k, c, { hollow: true, shell: 2 });
      return;
    }
    roofHip(ctx, x, G + int(e.y), z, w, d, c, col(e.fill, c), e.finial === undefined ? null : e.finial);
  });
};

ELEMENTS.roof = (ctx, e) => {
  const { b, G } = ctx;
  b.group(e.name || 'Roof', { kind: 'roof' }, () => {
    roof(ctx, e, int(e.x), G + int(e.y), int(e.z), Math.max(2, int(e.w, 4)), Math.max(2, int(e.d, 4)), col(e.wall, 'white'));
  });
};

ELEMENTS.tower = (ctx, e) => {
  const { b, G } = ctx;
  const x0 = int(e.x), z0 = int(e.z), w = clamp(int(e.w, 4), 1, 30);
  const shape = e.shape || 'round';
  const hb = clamp(int(e.height, 8), 1, 70);
  const wall = col(e.wall || e.color, 'lbg');
  const bands = Array.isArray(e.bands) ? e.bands.map(c => col(c)) : null;
  const win = e.windows === false ? null : { color: col(e.windows?.color, 'black'), every: clamp(int(e.windows?.every, 3), 2, 10) };
  const name = e.name || 'Tower';
  const y0 = G + int(e.y);
  const R = w / 2, cx = x0 + R, cz = z0 + R;
  const inside = (x, z) => shape === 'square' ? x >= x0 && z >= z0 && x < x0 + w && z < z0 + w
    : shape === 'octagon' ? (x >= x0 && z >= z0 && x < x0 + w && z < z0 + w && Math.abs(x + 0.5 - cx) + Math.abs(z + 0.5 - cz) <= R * 1.42)
      : Math.hypot(x + 0.5 - cx, z + 0.5 - cz) <= R + 0.05;
  const shell = (x, z) => inside(x, z) && (w <= 3 || !inside(x - 1, z) || !inside(x + 1, z) || !inside(x, z - 1) || !inside(x, z + 1));
  const segs = Math.max(1, Math.ceil(hb / 8));
  let yTop = y0;
  for (let s = 0; s < segs; s++) {
    const kFrom = Math.round((s * hb) / segs), kTo = Math.round(((s + 1) * hb) / segs);
    b.group(segs > 1 ? `${name}: section ${s + 1}` : name, { kind: 'struct' }, () => {
      for (let k = kFrom; k < kTo; k++) {
        const yc = y0 + k * 3;
        const c = bands ? bands[k % bands.length] : (e.band && k % 4 === 3 ? col(e.band) : wall);
        forRect(x0 - 1, z0 - 1, w + 2, w + 2, (x, z) => {
          if (!shell(x, z)) return;
          let cc = c;
          if (win && k % win.every === Math.floor(win.every / 2) && k > 0 && k < hb - 1) {
            const onAxis = (Math.abs(x + 0.5 - cx) < 0.6 && (z === z0 || z === z0 + w - 1)) || (Math.abs(z + 0.5 - cz) < 0.6 && (x === x0 || x === x0 + w - 1));
            if (onAxis) cc = win.color;
          }
          for (let dy = 0; dy < 3; dy++) b.set(x, yc + dy, z, cc, 'brick', yc);
        });
      }
    });
  }
  yTop = y0 + hb * 3;
  const r = e.roof || { type: shape === 'round' ? 'cone' : 'pyramid' };
  b.group(`${name}: roof`, { kind: 'roof' }, () => {
    if (r.type === 'crenellated' || r.type === 'battlement') {
      forRect(x0 - 1, z0 - 1, w + 2, w + 2, (x, z) => {
        if (!inside(x, z)) return;
        b.set(x, yTop, z, col(r.floor, 'dbg'), 'plate');
        if (shell(x, z) && (x + z) % 2 === 0) brickCol(b, x, z, yTop + 1, 3, wall, yTop + 1);
      });
      return;
    }
    if (r.type === 'cone' || r.type === 'spire') {
      forRect(x0 - 1, z0 - 1, w + 2, w + 2, (x, z) => { if (inside(x, z) || Math.hypot(x + 0.5 - cx, z + 0.5 - cz) <= R + 1) b.set(x, yTop, z, col(r.under, 'dbg'), 'plate'); });
      const Hc = int(r.height, Math.round((R + 1) * (r.type === 'spire' ? 6 : 3.4)));
      coneRoof(ctx, cx, yTop + 1, cz, R + 0.7, Hc, col(r.color, 'darkblue'), col(r.tip, 'gold'));
      return;
    }
    roof(ctx, { overhang: 1, ...r }, x0, yTop, z0, w, w, wall);
  });
};

ELEMENTS.building = (ctx, e) => {
  const { b, G } = ctx;
  const x0 = int(e.x), z0 = int(e.z);
  const w = clamp(int(e.w, 8), 3, 60), d = clamp(int(e.d, 6), 3, 60);
  const y0 = G + int(e.y);
  const scale = e.scale || 'minifig';
  const micro = scale === 'micro';
  const floors = clamp(int(e.floors, 1), 1, 20);
  const fb = clamp(int(e.floorHeight, micro ? 2 : 7), 1, 14);
  const wall = col(e.wall || e.color, 'white');
  const trim = e.trim ? col(e.trim) : null;
  const foundation = e.foundation === false ? null : col(e.foundation, micro ? null : 'dbg');
  const name = e.name || 'Building';
  const wspec = e.windows === false ? null : (e.windows || {});
  const wcol = wspec ? col(wspec.color, micro ? 'tlightblue' : 'white') : null;
  const wsp = wspec ? clamp(int(wspec.spacing, micro ? 2 : 4), 2, 10) : 0;
  const shutters = wspec?.shutters ? col(wspec.shutters) : null;
  const boxes = !!wspec?.boxes;
  const sides = wspec?.sides || ['N', 'S', 'E', 'W'];
  const doorSpec = e.door === false ? null : (e.door || {});
  const doorSide = doorSpec ? (doorSpec.side || 'S') : null;
  const interior = e.interior !== false && !micro;

  const perim = (x, z) => x === x0 || z === z0 || x === x0 + w - 1 || z === z0 + d - 1;
  const sideCells = side => {
    const out = [];
    if (side === 'N') for (let x = x0; x < x0 + w; x++) out.push([x, z0, 0, -1]);
    if (side === 'S') for (let x = x0; x < x0 + w; x++) out.push([x, z0 + d - 1, 0, 1]);
    if (side === 'W') for (let z = z0; z < z0 + d; z++) out.push([x0, z, -1, 0]);
    if (side === 'E') for (let z = z0; z < z0 + d; z++) out.push([x0 + w - 1, z, 1, 0]);
    return out;
  };
  const corner = (x, z) => (x === x0 || x === x0 + w - 1) && (z === z0 || z === z0 + d - 1);
  const quoin = (x, z, k) => {
    if (!trim || e.quoins === false) return false;
    const cxn = x === x0 || x === x0 + w - 1, czn = z === z0 || z === z0 + d - 1;
    if (cxn && czn) return true;
    if (k % 2 === 0) return czn && (x === x0 + 1 || x === x0 + w - 2);
    return cxn && (z === z0 + 1 || z === z0 + d - 2);
  };
  // door position along its side
  let door = null;
  if (doorSpec) {
    const L = doorSide === 'N' || doorSide === 'S' ? w : d;
    const dw = micro || fb < 6 ? 2 : 4;
    const off = clamp(int(doorSpec.offset, Math.floor((L - dw) / 2)), 1, Math.max(1, L - dw - 1));
    door = { side: doorSide, off, dw, color: col(doorSpec.color, 'red'), frame: col(doorSpec.frame, trim || 'white') };
  }
  const inDoor = (side, i) => door && door.side === side && i >= door.off - 1 && i < door.off + door.dw + 1;

  let y = y0;
  let awningAt = null;
  if (foundation) {
    b.group(`${name}: foundation`, { kind: 'struct' }, () => {
      for (let z = z0; z < z0 + d; z++) for (let x = x0; x < x0 + w; x++) if (perim(x, z)) brickCol(b, x, z, y, 3, foundation, y);
      if (door && !micro && fb >= 6) {
        // front step
        sideCells(door.side).forEach(([x, z, ox, oz], i) => {
          if (i >= door.off && i < door.off + door.dw) { brickCol(b, x + ox, z + oz, y, 3, foundation, y); b.set(x + ox, y + 3, z + oz, col(doorSpec.step, 'lbg'), 'tile'); }
        });
      }
    });
    y += 3;
  }
  for (let f = 0; f < floors; f++) {
    const yf = y;
    const last = f === floors - 1;
    const fwall = col(e.floorColors?.[f], wall);
    b.group(floors > 1 ? `${name}: level ${f + 1}` : name, { kind: 'struct' }, () => {
      for (let k = 0; k < fb; k++) {
        const yc = yf + k * 3;
        for (let z = z0; z < z0 + d; z++) for (let x = x0; x < x0 + w; x++) {
          if (!perim(x, z)) continue;
          const c = quoin(x, z, k) ? trim : fwall;
          for (let dy = 0; dy < 3; dy++) b.set(x, yc + dy, z, c, 'brick', yc);
        }
      }
      // door
      if (f === 0 && door) {
        const cells = sideCells(door.side);
        const [dx, dz] = cells[door.off];
        const r = door.side === 'N' || door.side === 'S' ? 0 : 1;
        if (door.dw === 4) {
          b.part('60596', door.frame, dx, yf, dz, r);
          b.part('60623', door.color, dx, yf, dz, r, { share: true });
        } else {
          const dh = Math.min(fb * 3 - (micro ? 0 : 3), 6);
          for (let i = 0; i < door.dw; i++) { const [cx, cz] = cells[door.off + i]; for (let yy = 0; yy < dh; yy++) b.set(cx, yf + yy, cz, door.color, 'brick', courseLs(yf + yy, yf)); }
        }
        if (e.sign) {
          const sc = col(e.sign.color || e.sign, 'darkgreen');
          const ys = Math.max(yf + fb * 3 - 2, e.awning ? yf + 18 + 2 : 0);
          cells.forEach(([x, z, ox, oz], i) => { if (i >= door.off - 1 && i < door.off + door.dw + 1) { b.set(x + ox, ys - 1, z + oz, 'black', 'plate'); b.set(x + ox, ys, z + oz, sc, 'tile'); b.set(x, ys - 1, z, 'black', 'plate'); } });
        }
      }
      // windows
      if (wspec) {
        for (const side of sides) {
          const cells = sideCells(side);
          const L = cells.length;
          const r = side === 'N' || side === 'S' ? 0 : 1;
          if (micro) {
            const wh = clamp(int(wspec.height, Math.max(1, fb * 3 - 2)), 1, fb * 3);
            for (let i = 1; i < L - 1; i++) {
              if ((i - 1) % wsp !== 0 || i === L - 1) continue;
              if (f === 0 && inDoor(side, i)) continue;
              const [x, z] = cells[i];
              const yb = yf + Math.floor((fb * 3 - wh) / 2);
              for (let yy = yb; yy < yb + wh; yy++) b.set(x, yy, z, wcol, wh % 3 === 0 && (yy - yf) % 3 === 0 ? 'brick' : 'plate', courseLs(yy, yf));
              if (wh % 3 === 0 && (yb - yf) % 3 === 0) for (let yy = yb; yy < yb + wh; yy++) b.set(x, yy, z, wcol, 'brick', courseLs(yy, yb));
              else for (let yy = yb; yy < yb + wh; yy++) b.set(x, yy, z, wcol, 'plate');
            }
            continue;
          }
          const tall = fb >= 6;
          const wh = tall ? 9 : fb >= 4 ? 6 : 0;
          if (!wh) continue;
          const winId = wh === 9 ? '60593' : '60592', glassId = wh === 9 ? '60602' : '60601';
          const n = L >= 4 ? Math.floor((L - 3) / wsp) + 1 : 0;
          const total = n * 2 + (n - 1) * (wsp - 2);
          const start = Math.floor((L - total) / 2);
          const yw = yf + 3;
          for (let wI = 0; wI < n; wI++) {
            const i = start + wI * wsp;
            if (i < 1 || i + 1 > L - 2) continue;
            if (f === 0 && (inDoor(side, i) || inDoor(side, i + 1))) continue;
            const [x, z, ox, oz] = cells[i];
            const [x2, z2] = cells[i + 1];
            if (!b.part(winId, wcol, Math.min(x, x2), yw, Math.min(z, z2), r)) continue;
            b.part(glassId, col(wspec.glass, 'tclear'), Math.min(x, x2), yw, Math.min(z, z2), r, { share: true });
            const sill = col(wspec.sill, trim || 'lbg');
            for (const [cx, cz] of [[x, z], [x2, z2]]) {
              b.set(cx, yw - 1, cz, sill, 'plate');
              b.set(cx + ox, yw - 1, cz + oz, sill, 'plate');
              if (boxes) b.part('33291', ['red', 'yellow', 'pink', 'white'][Math.floor(ctx.rand() * 4)], cx + ox, yw, cz + oz);
              else b.set(cx + ox, yw, cz + oz, sill, 'tile');
            }
            if (yw + wh < yf + fb * 3) {
              for (let t = -1; t <= 2; t++) {
                const c = cells[i + t];
                if (!c || corner(c[0], c[1])) continue;
                b.set(c[0], yw + wh, c[1], col(wspec.lintel, trim || wall), 'plate');
              }
            }
            if (shutters) {
              for (const t of [-1, 2]) {
                const c = cells[i + t];
                if (!c || corner(c[0], c[1])) continue;
                for (let yy = yw; yy < yw + wh; yy++) b.set(c[0], yy, c[1], shutters, 'brick', courseLs(yy, yf));
              }
            }
          }
        }
      }
      if (f === 0 && door && e.awning) awningAt = { cells: sideCells(door.side), ya: yf + (door.dw === 4 ? 18 : Math.min(18, fb * 3)) };
      // floor / belt course
      if (!last) {
        const yb = yf + fb * 3;
        for (let z = z0; z < z0 + d; z++) for (let x = x0; x < x0 + w; x++) {
          // one colour across walls and floor, so each floor plate reaches onto the walls and clips on
          if (perim(x, z) || interior) b.set(x, yb, z, col(e.belt, trim || fwall), 'plate');
        }
      }
    });
    y = yf + fb * 3 + (last ? 0 : 1);
  }
  const rs = e.roof === undefined ? { type: micro ? 'flat' : 'gable' } : e.roof;
  if (rs && rs.type !== 'none') {
    b.group(`${name}: roof`, { kind: 'roof' }, () => {
      roof(ctx, rs, x0, y, z0, w, d, wall);
    });
  }
  // the awning goes on last, one plate above the door, so nothing built later can cut its stripes off the wall
  if (awningAt) {
    const a1 = col(e.awning.color, 'red'), a2 = col(e.awning.color2, 'white');
    const { cells, ya } = awningAt;
    b.group(`${name}: awning`, { kind: 'detail' }, () => {
      cells.forEach(([x, z, ox, oz], i) => {
        if (i === 0 || i === cells.length - 1) return;
        const c = i % 2 ? a1 : a2;
        b.set(x, ya, z, c, 'plate'); b.set(x + ox, ya, z + oz, c, 'plate'); b.set(x + 2 * ox, ya, z + 2 * oz, c, 'plate');
        b.set(x + 2 * ox, ya - 1, z + 2 * oz, c, 'plate');
      });
    });
  }
};

// Free-form code element for hand-authored scenes only (never from JSON).
ELEMENTS.custom = (ctx, e) => {
  if (typeof e.fn === 'function') e.fn(ctx, { ELEMENTS, roof, roofGable, roofHip, dome, coneRoof, brickCol, slopeRun, courseLs, col, surfaceCell });
};

export const ELEMENT_TYPES = Object.keys(ELEMENTS);
export { ELEMENTS, roof, roofGable, roofHip, dome, coneRoof, brickCol, slopeRun, courseLs };
