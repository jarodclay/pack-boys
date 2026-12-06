// Procedural part geometry: flat-shaded faces + crisp outline edges, in the part's local frame
// (origin at the footprint's min corner, y = 0 at the bottom, unrotated). 1 unit = 1 stud.
import * as THREE from 'three';
import { PARTS } from '../data/parts.js';

export const PH = 0.4;          // plate height in studs
const G = 0.012;                // gap so neighbouring parts read as separate pieces
const STUD_R = 0.3, STUD_H = 0.18;
const LIP = 0.15;

class Geo {
  constructor() { this.pos = []; this.nrm = []; this.edges = []; this.cyls = []; this._ek = new Set(); this.center = [0, 0, 0]; }
  tri(a, b, c, n) {
    if (!n) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const l = Math.hypot(...n) || 1; n = n.map(v => v / l);
    }
    this.pos.push(...a, ...b, ...c);
    this.nrm.push(...n, ...n, ...n);
  }
  // convex polygon, oriented away from hint point (default: geometry centre)
  poly(pts, opts = {}) {
    if (pts.length < 3) return;
    let n = faceNormal(pts);
    const fc = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length, a[2] + p[2] / pts.length], [0, 0, 0]);
    const ref = opts.out ? opts.out : [fc[0] - this.center[0], fc[1] - this.center[1], fc[2] - this.center[2]];
    if (n[0] * ref[0] + n[1] * ref[1] + n[2] * ref[2] < 0) { pts = pts.slice().reverse(); n = n.map(v => -v); }
    for (let i = 1; i < pts.length - 1; i++) this.tri(pts[0], pts[i], pts[i + 1], n);
    if (opts.edges !== false) for (let i = 0; i < pts.length; i++) this.edge(pts[i], pts[(i + 1) % pts.length]);
  }
  edge(a, b) {
    const k1 = key(a) + '|' + key(b), k2 = key(b) + '|' + key(a);
    if (this._ek.has(k1) || this._ek.has(k2)) return;
    this._ek.add(k1);
    this.edges.push(...a, ...b);
  }
  box(x0, y0, z0, x1, y1, z1, opts = {}) {
    const c = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]];
    const save = this.center;
    this.center = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
    if (opts.bottom !== false) this.poly([c[0], c[1], c[2], c[3]]);
    this.poly([c[4], c[5], c[6], c[7]]);
    this.poly([c[0], c[1], c[5], c[4]]);
    this.poly([c[1], c[2], c[6], c[5]]);
    this.poly([c[2], c[3], c[7], c[6]]);
    this.poly([c[3], c[0], c[4], c[7]]);
    this.center = save;
  }
  // vertical (frustum) cylinder with smooth sides
  cyl(cx, cz, y0, y1, r0, r1, segs = 16, opts = {}) {
    const ring = (y, r) => Array.from({ length: segs }, (_, i) => { const a = (i / segs) * Math.PI * 2; return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]; });
    const A = ring(y0, r0), B = ring(y1, r1);
    const slope = (r0 - r1) / Math.max(1e-6, y1 - y0);
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      const a0 = (i / segs) * Math.PI * 2, a1 = (j / segs) * Math.PI * 2;
      const n0 = norm([Math.cos(a0), slope, Math.sin(a0)]), n1 = norm([Math.cos(a1), slope, Math.sin(a1)]);
      this.pos.push(...A[i], ...B[j], ...A[j], ...A[i], ...B[i], ...B[j]);
      this.nrm.push(...n0, ...n1, ...n1, ...n0, ...n0, ...n1);
    }
    if (opts.top !== false && r1 > 0.001) for (let i = 0; i < segs; i++) this.tri([cx, y1, cz], B[(i + 1) % segs], B[i], [0, 1, 0]);
    if (opts.bottom) for (let i = 0; i < segs; i++) this.tri([cx, y0, cz], A[i], A[(i + 1) % segs], [0, -1, 0]);
    if (opts.edgeTop !== false && r1 > 0.001) for (let i = 0; i < segs; i++) this.edges.push(...B[i], ...B[(i + 1) % segs]);
    if (opts.edgeBottom !== false) for (let i = 0; i < segs; i++) this.edges.push(...A[i], ...A[(i + 1) % segs]);
    this.cyls.push([cx, cz, y0, y1, r0, r1]);
  }
  stud(cx, y, cz) { this.cyl(cx, cz, y, y + STUD_H, STUD_R, STUD_R, 14); }
  studs(w, d, y, filter) {
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) if (!filter || filter(i, j)) this.stud(i + 0.5, y, j + 0.5);
  }
  // extrude a 2D profile (u, v) along axis. axis 'x': u = z, v = y. axis 'z': u = x, v = y.
  prism(profile, axis, a0, a1, opts = {}) {
    const to3 = (u, v, a) => (axis === 'x' ? [a, v, u] : [u, v, a]);
    const shape = profile.map(([u, v]) => new THREE.Vector2(u, v));
    if (THREE.ShapeUtils.isClockWise(shape)) shape.reverse();
    const prof = shape.map(p => [p.x, p.y]);
    const tris = THREE.ShapeUtils.triangulateShape(shape, []);
    const capN0 = axis === 'x' ? [-1, 0, 0] : [0, 0, -1];
    const capN1 = axis === 'x' ? [1, 0, 0] : [0, 0, 1];
    for (const [i, j, k] of tris) {
      this.tri(to3(...prof[i], a0), to3(...prof[k], a0), to3(...prof[j], a0), capN0);
      this.tri(to3(...prof[i], a1), to3(...prof[j], a1), to3(...prof[k], a1), capN1);
    }
    const n = prof.length;
    for (let i = 0; i < n; i++) {
      const p = prof[i], q = prof[(i + 1) % n];
      // outward normal of a CCW profile edge
      let nu = q[1] - p[1], nv = -(q[0] - p[0]);
      const l = Math.hypot(nu, nv) || 1; nu /= l; nv /= l;
      const N = axis === 'x' ? [0, nv, nu] : [nu, nv, 0];
      const A = to3(...p, a0), B = to3(...q, a0), C = to3(...q, a1), D = to3(...p, a1);
      this.tri(A, B, C, N); this.tri(A, C, D, N);
      this.edges.push(...A, ...B, ...D, ...C);
    }
    // longitudinal edges at sharp profile corners
    const soft = opts.soft || 0.35;
    for (let i = 0; i < n; i++) {
      const pr = prof[(i - 1 + n) % n], p = prof[i], nx = prof[(i + 1) % n];
      const d1 = norm2([p[0] - pr[0], p[1] - pr[1]]), d2 = norm2([nx[0] - p[0], nx[1] - p[1]]);
      const cos = d1[0] * d2[0] + d1[1] * d2[1];
      if (cos < Math.cos(soft)) this.edges.push(...to3(...p, a0), ...to3(...p, a1));
    }
  }
  build() {
    return {
      pos: new Float32Array(this.pos),
      nrm: new Float32Array(this.nrm),
      edges: new Float32Array(this.edges),
      cyls: this.cyls,
    };
  }
}

const key = p => p.map(v => Math.round(v * 1000)).join(',');
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const norm2 = v => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l]; };
function faceNormal(pts) {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return norm([nx, ny, nz]);
}

const cache = new Map();

export function partGeometry(id) {
  if (cache.has(id)) return cache.get(id);
  const def = PARTS[id];
  const g = new Geo();
  const w = def.w, d = def.d, H = def.h * PH;
  g.center = [w / 2, H / 2, d / 2];
  switch (def.kind) {
    case 'brick': case 'plate':
      g.box(G, 0, G, w - G, H, d - G); g.studs(w, d, H); break;
    case 'baseplate':
      g.box(0, 0.16, 0, w, H, d); g.studs(w, d, H); break;
    case 'tile': {
      g.box(G, 0, G, w - G, H, d - G);
      const y = 0.07; // bottom groove
      const pts = [[G, y, G], [w - G, y, G], [w - G, y, d - G], [G, y, d - G]];
      for (let i = 0; i < 4; i++) g.edge(pts[i], pts[(i + 1) % 4]);
      break;
    }
    case 'slope': {
      g.prism([[G, 0], [d - G, 0], [d - G, LIP], [1, H], [G, H]], 'x', G, w - G);
      for (let i = 0; i < w; i++) g.stud(i + 0.5, H, 0.5);
      break;
    }
    case 'ridge':
      g.prism([[G, 0], [d - G, 0], [d - G, LIP], [d / 2, H], [G, LIP]], 'x', G, w - G, { soft: 0.2 });
      break;
    case 'invslope':
      g.prism([[G, 0], [1, 0], [d - G, H - LIP * 1.6], [d - G, H], [G, H]], 'x', G, w - G);
      g.studs(w, d, H);
      break;
    case 'cheese':
      g.prism([[G, 0], [d - G, 0], [d - G, 0.06], [G, H]], 'x', G, w - G);
      break;
    case 'corner': {
      const E = 2 - G, L = LIP;
      g.poly([[G, H, G], [1, H, G], [1, H, 1], [G, H, 1]]);
      g.poly([[G, H, 1], [1, H, 1], [E, L, E], [G, L, E]]);
      g.poly([[1, H, G], [E, L, G], [E, L, E], [1, H, 1]]);
      g.poly([[G, 0, E], [E, 0, E], [E, L, E], [G, L, E]]);
      g.poly([[E, 0, G], [E, 0, E], [E, L, E], [E, L, G]]);
      g.poly([[G, 0, G], [E, 0, G], [E, L, G], [1, H, G], [G, H, G]]);
      g.poly([[G, 0, G], [G, H, G], [G, H, 1], [G, L, E], [G, 0, E]]);
      g.poly([[G, 0, G], [E, 0, G], [E, 0, E], [G, 0, E]]);
      g.stud(0.5, H, 0.5);
      break;
    }
    case 'round': {
      const r = w / 2 - 0.025;
      g.cyl(w / 2, d / 2, 0, H, r, r, w > 1 ? 28 : 18, { bottom: true });
      g.studs(w, d, H);
      break;
    }
    case 'roundtile': {
      const r = w / 2 - 0.025;
      g.cyl(w / 2, d / 2, 0, H, r, r, w > 1 ? 28 : 18, { bottom: true });
      break;
    }
    case 'cone': {
      const r0 = w / 2 - 0.03, r1 = w > 1 ? 0.42 : 0.24;
      g.cyl(w / 2, d / 2, 0, H - 0.16, r0, r1, w > 1 ? 28 : 18, { bottom: true, edgeTop: false });
      g.cyl(w / 2, d / 2, H - 0.16, H, r1, r1, 16);
      break;
    }
    case 'dome': {
      const c = w / 2;
      g.cyl(c, c, 0, 0.4, 0.97, 0.97, 28, { bottom: true, top: false, edgeTop: false });
      g.cyl(c, c, 0.4, 0.78, 0.97, 0.86, 28, { top: false, edgeTop: false, edgeBottom: false });
      g.cyl(c, c, 0.78, 1.02, 0.86, 0.6, 28, { top: false, edgeTop: false, edgeBottom: false });
      g.cyl(c, c, 1.02, H, 0.6, 0.3, 28, { edgeBottom: false });
      g.stud(c, H, c);
      break;
    }
    case 'flower': {
      const pts = [];
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; const r = i % 2 ? 0.34 : 0.48; pts.push([0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r]); }
      for (let i = 0; i < 10; i++) {
        const a = pts[i], b = pts[(i + 1) % 10];
        g.tri([0.5, H, 0.5], [b[0], H, b[1]], [a[0], H, a[1]], [0, 1, 0]);
        const A = [a[0], 0, a[1]], B = [b[0], 0, b[1]], C = [b[0], H, b[1]], D = [a[0], H, a[1]];
        g.poly([A, B, C, D], { out: [(a[0] + b[0]) / 2 - 0.5, 0, (a[1] + b[1]) / 2 - 0.5] });
      }
      g.stud(0.5, H, 0.5);
      break;
    }
    case 'arch': {
      const span = w - 2, a = span / 2, bH = w > 4 ? 0.92 : 0.82, cx = w / 2;
      const prof = [[G, 0], [1, 0]];
      const seg = 14;
      for (let i = 1; i < seg; i++) { const t = Math.PI - (i / seg) * Math.PI; prof.push([cx + Math.cos(t) * a, Math.sin(t) * bH]); }
      prof.push([w - 1, 0], [w - G, 0], [w - G, H], [G, H]);
      g.prism(prof, 'z', G, d - G, { soft: 0.3 });
      g.studs(w, d, H);
      break;
    }
    case 'window': {
      const t = 0.22;
      g.box(G, 0, G, w - G, 0.3, d - G);
      g.box(G, H - 0.4, G, w - G, H, d - G);
      g.box(G, 0.3, G, t, H - 0.4, d - G, { bottom: false });
      g.box(w - t, 0.3, G, w - G, H - 0.4, d - G, { bottom: false });
      g.studs(w, d, H);
      break;
    }
    case 'glass':
      g.box(0.2, 0.28, 0.44, w - 0.2, H - 0.38, 0.56); break;
    case 'doorframe': {
      const t = 0.3;
      g.box(G, H - 0.4, G, w - G, H, d - G);
      g.box(G, 0, G, t, H - 0.4, d - G, { bottom: false });
      g.box(w - t, 0, G, w - G, H - 0.4, d - G, { bottom: false });
      g.box(t, 0, G, w - t, 0.06, d - G);
      g.studs(w, d, H);
      break;
    }
    case 'door': {
      const x0 = 0.34, x1 = w - 0.34, y0 = 0.07, y1 = H - 0.42, z0 = 0.4, z1 = 0.6;
      g.box(x0, y0, z0, x1, y1, z1);
      // four panes outlined on both faces
      for (const z of [z0 - 0.002, z1 + 0.002]) for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
        const px0 = x0 + 0.35 + c * ((x1 - x0 - 0.7) / 2 + 0.05), px1 = px0 + (x1 - x0 - 0.8) / 2;
        const py0 = y1 - 0.4 - (r + 1) * 1.3 + 0.1, py1 = py0 + 1.15;
        const q = [[px0, py0, z], [px1, py0, z], [px1, py1, z], [px0, py1, z]];
        for (let i = 0; i < 4; i++) g.edge(q[i], q[(i + 1) % 4]);
      }
      g.cyl(x1 - 0.35, z1 + 0.09, 3.0, 3.18, 0.09, 0.09, 8);
      break;
    }
    case 'fence': {
      g.box(G, H - 0.4, 0.2, w - G, H, 0.8);
      g.box(G, 0, 0.2, w - G, 0.24, 0.8);
      for (let i = 0; i <= 8; i++) { const x = 0.12 + i * ((w - 0.24) / 8); g.box(x - 0.07, 0.24, 0.43, x + 0.07, H - 0.4, 0.57, { bottom: false }); }
      g.studs(w, d, H);
      break;
    }
    default:
      g.box(G, 0, G, w - G, H, d - G);
  }
  const out = g.build();
  cache.set(id, out);
  return out;
}

// Rotation r (quarter turns) about the footprint centre, then translation to (x, y, z).
export function partMatrix(p) {
  const def = PARTS[p.p];
  const [fw, fd] = (p.r & 1) ? [def.d, def.w] : [def.w, def.d];
  const m = new THREE.Matrix4();
  const theta = -p.r * Math.PI / 2;
  m.makeTranslation(p.x + fw / 2, p.y * PH, p.z + fd / 2);
  m.multiply(new THREE.Matrix4().makeRotationY(theta));
  m.multiply(new THREE.Matrix4().makeTranslation(-def.w / 2, 0, -def.d / 2));
  return m;
}
