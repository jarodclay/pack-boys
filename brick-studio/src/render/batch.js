// Merge many placed parts into a few draw calls (opaque mesh, transparent mesh, outline lines).
import * as THREE from 'three';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { partGeometry, partMatrix } from './geometry.js';
import { COLORS, lineHexFor } from '../data/colors.js';

const linCache = new Map();
export function linear(hex) {
  if (!linCache.has(hex)) { const c = new THREE.Color(hex); linCache.set(hex, [c.r, c.g, c.b]); }
  return linCache.get(hex);
}

const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _m3 = new THREE.Matrix3();

export function mergeParts(parts, idxList, opts = {}) {
  const silAz = opts.silAz;
  const out = { op: { pos: [], nrm: [], col: [] }, tr: { pos: [], nrm: [], col: [] }, ln: { pos: [], col: [] }, marks: opts.marks ? [] : null };
  const ux = silAz == null ? 0 : Math.cos(silAz), uz = silAz == null ? 0 : -Math.sin(silAz);
  for (const i of idxList) {
    const p = parts[i];
    const g = partGeometry(p.p);
    const m = partMatrix(p);
    _m3.getNormalMatrix(m);
    const c = COLORS[p.c] || COLORS.lbg;
    const tgt = c.trans ? out.tr : out.op;
    const rgb = linear(c.hex);
    const lrgb = linear(opts.lineColor || (c.trans ? '#4a6a78' : lineHexFor(p.c)));
    const P = g.pos, N = g.nrm;
    for (let k = 0; k < P.length; k += 3) {
      _v.set(P[k], P[k + 1], P[k + 2]).applyMatrix4(m);
      _n.set(N[k], N[k + 1], N[k + 2]).applyMatrix3(_m3).normalize();
      tgt.pos.push(_v.x, _v.y, _v.z);
      tgt.nrm.push(_n.x, _n.y, _n.z);
      tgt.col.push(rgb[0], rgb[1], rgb[2]);
    }
    const E = g.edges;
    for (let k = 0; k < E.length; k += 3) {
      _v.set(E[k], E[k + 1], E[k + 2]).applyMatrix4(m);
      out.ln.pos.push(_v.x, _v.y, _v.z);
      out.ln.col.push(lrgb[0], lrgb[1], lrgb[2]);
    }
    if (silAz != null) {
      for (const [cx, cz, y0, y1, r0, r1] of g.cyls) {
        _v.set(cx, y0, cz).applyMatrix4(m);
        const wx = _v.x, wy0 = _v.y, wz = _v.z;
        const wy1 = wy0 + (y1 - y0);
        for (const s of [1, -1]) {
          out.ln.pos.push(wx + s * r0 * ux, wy0, wz + s * r0 * uz, wx + s * r1 * ux, wy1, wz + s * r1 * uz);
          out.ln.col.push(...lrgb, ...lrgb);
        }
      }
    }
    // where each part ends in the merged buffers (vertices, vertices, line segments), so a
    // batch can be revealed one part at a time with a draw range
    if (out.marks) out.marks.push([out.op.pos.length / 3, out.tr.pos.length / 3, out.ln.pos.length / 6]);
  }
  return out;
}

export function makeMaterials() {
  return {
    op: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    tr: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    ln: new LineMaterial({ vertexColors: true, linewidth: 1.6, worldUnits: false }),
    lnHi: new LineMaterial({ color: 0xe8541c, linewidth: 2.4, worldUnits: false }),
    white: new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
    black: new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide }),
  };
}

function meshFrom(d, mat) {
  if (!d.pos.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(d.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(d.nrm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(d.col, 3));
  geo.computeBoundingSphere();
  return new THREE.Mesh(geo, mat);
}

export function batchObject(merged, mats, withLines = true) {
  const grp = new THREE.Group();
  const op = meshFrom(merged.op, mats.op);
  const tr = meshFrom(merged.tr, mats.tr);
  if (op) grp.add(op);
  if (tr) { tr.renderOrder = 2; grp.add(tr); }
  let ln = null;
  if (withLines && merged.ln.pos.length) {
    const lg = new LineSegmentsGeometry();
    lg.setPositions(merged.ln.pos);
    lg.setColors(merged.ln.col);
    ln = new LineSegments2(lg, mats.ln);
    ln.renderOrder = 1;
    grp.add(ln);
  }
  grp.userData = { op, tr, ln };
  return grp;
}

export function disposeObject(o) {
  o.traverse(n => { if (n.geometry) n.geometry.dispose(); });
}

// 8 corners of every part's bounding box (for framing)
export function partCorners(parts, idxList) {
  const pts = [];
  for (const i of idxList) {
    const p = parts[i];
    const m = partMatrix(p);
    const g = partGeometry(p.p);
    if (!g._bb) {
      let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
      for (let k = 0; k < g.pos.length; k += 3) {
        x0 = Math.min(x0, g.pos[k]); x1 = Math.max(x1, g.pos[k]);
        y0 = Math.min(y0, g.pos[k + 1]); y1 = Math.max(y1, g.pos[k + 1]);
        z0 = Math.min(z0, g.pos[k + 2]); z1 = Math.max(z1, g.pos[k + 2]);
      }
      g._bb = [x0, y0, z0, x1, y1, z1];
    }
    const [x0, y0, z0, x1, y1, z1] = g._bb;
    for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) {
      _v.set(x, y, z).applyMatrix4(m);
      pts.push(_v.x, _v.y, _v.z);
    }
  }
  return pts;
}
