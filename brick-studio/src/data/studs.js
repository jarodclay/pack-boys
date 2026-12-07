// Where each part has studs (on top) and sockets (underneath), for connection checks and the packer.
import { PARTS, footprint } from './parts.js';

// Positions are in half studs so a centre stud (on a 2 x 2 cone or dome) lands on the grid.
const H2 = v => Math.round(v * 2);

const ALL_STUDS = new Set(['brick', 'plate', 'baseplate', 'invslope', 'round', 'arch', 'window', 'doorframe', 'fence']);
export const CLIPS = { glass: 'window', door: 'doorframe' };

const cells = (w, d, test = () => true) => {
  const out = [];
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) if (test(i, j)) out.push([i + 0.5, j + 0.5]);
  return out;
};

// Local (unrotated) stud positions on top of a part.
export function localStuds(def) {
  const { kind, w, d } = def;
  if (ALL_STUDS.has(kind)) return cells(w, d);
  if (kind === 'slope') return cells(w, 1);                       // the high row only
  if (kind === 'corner' || kind === 'flower') return [[0.5, 0.5]];
  if (kind === 'cone' || kind === 'dome') return w === 1 ? [[0.5, 0.5]] : [[w / 2, d / 2]];
  return [];                                                       // tiles, cheese, ridges, glass, doors
}

// Local socket positions underneath a part (where a stud below can clip in).
export function localSockets(def) {
  const { kind, w, d } = def;
  if (kind === 'baseplate' || kind === 'glass' || kind === 'door') return [];
  let out;
  if (kind === 'invslope') out = cells(w, 1);
  else if (kind === 'arch') out = cells(w, d, i => i === 0 || i === w - 1);
  else out = cells(w, d);
  // a 2-wide part's tubes also take a stud between four studs (offset building)
  if (w >= 2 && d >= 2 && kind !== 'arch' && kind !== 'invslope') {
    for (let j = 1; j < d; j++) for (let i = 1; i < w; i++) out.push([i, j]);
  }
  return out;
}

const localCache = new Map();
export function local(id) {
  if (!localCache.has(id)) { const def = PARTS[id]; localCache.set(id, { studs: localStuds(def), sockets: localSockets(def) }); }
  return localCache.get(id);
}

// Same transform as the renderer's partMatrix, in the x/z plane.
export function toWorld(p, pts) {
  const def = PARTS[p.p];
  const [fw, fd] = footprint(def, p.r);
  const t = -p.r * Math.PI / 2, c = Math.round(Math.cos(t)), s = Math.round(Math.sin(t));
  return pts.map(([lx, lz]) => {
    const dx = lx - def.w / 2, dz = lz - def.d / 2;
    return [H2(p.x + fw / 2 + c * dx + s * dz), H2(p.z + fd / 2 - s * dx + c * dz)];
  });
}

