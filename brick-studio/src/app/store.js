// Scenes (built-in + the viewer's own creations), model cache and small preferences.
import { LIBRARY, LIBRARY_VERSION } from '../scenes/library.js';
import { buildModel } from '../engine/model.js';
import { COLOR_KEYS } from '../data/colors.js';

const KEY = 'brickstudio.creations.v1';
const PREF = 'brickstudio.prefs.v1';
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};

// mosaic grids are stored as one character per stud to keep storage small
const CH = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
function packGrid(grid) { return grid.map(k => CH[COLOR_KEYS.indexOf(k)] || '0').join(''); }
function unpackGrid(s) { return [...s].map(c => COLOR_KEYS[CH.indexOf(c)] || 'black'); }

let creations = ls.get(KEY, []).map(c => (c.mosaic && typeof c.mosaic.grid === 'string' ? { ...c, mosaic: { ...c.mosaic, grid: unpackGrid(c.mosaic.grid) } } : c));
function persist() {
  const out = creations.map(c => (c.mosaic ? { ...c, mosaic: { ...c.mosaic, grid: packGrid(c.mosaic.grid) } } : c));
  return ls.set(KEY, out);
}

export const prefs = { pairing: true, highlight: false, ...ls.get(PREF, {}) };
export function savePrefs() { ls.set(PREF, prefs); }

export function creationsList() { return creations; }
export function allScenes() { return [...creations, ...LIBRARY]; }
export function sceneById(id) { return creations.find(c => c.id === id) || LIBRARY.find(s => s.id === id) || null; }
export function isCreation(id) { return creations.some(c => c.id === id); }

export function saveCreation(spec) {
  const now = Date.now();
  const s = { ...spec, id: spec.id || 'my-' + now.toString(36), created: spec.created || now, updated: now };
  const i = creations.findIndex(c => c.id === s.id);
  if (i >= 0) creations[i] = s; else creations.unshift(s);
  models.delete(s.id);
  const ok = persist();
  return { spec: s, stored: ok };
}
export function deleteCreation(id) {
  creations = creations.filter(c => c.id !== id);
  models.delete(id);
  persist();
}

const models = new Map();
export function getModel(spec) {
  const key = spec.id;
  const hit = models.get(key);
  if (hit && hit.spec === spec) return hit;
  const m = buildModel(spec);
  m.id = spec.id;
  models.set(key, m);
  return m;
}
export function clearModels() { models.clear(); }

export function versionKey(spec) {
  return spec.id + ':' + (spec.updated || LIBRARY_VERSION);
}

export { ls };
