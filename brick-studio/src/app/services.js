// Rendering services: box-art thumbnails (queued), the instruction booklet and part icons.
import { BrickRenderer } from '../render/renderer.js';
import { buildPageList, renderPage, PW, PHT } from '../booklet/pages.js';
import { getModel, versionKey, prefs } from './store.js';
import { getBrand } from '../brand.js';

export const fontsReady = (async () => {
  try {
    await Promise.all(['900 40px Nunito', '800 40px Nunito', '700 40px Nunito', '600 20px Nunito'].map(f => document.fonts.load(f)));
  } catch {}
})();

const idle = () => new Promise(r => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 200 }) : setTimeout(r, 16)));
const tick = () => new Promise(r => setTimeout(r, 0));
const paint = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));

// ---------------------------------------------------------------- thumbnails
let thumbR = null;
const thumbCache = new Map();
const waiting = new Map(); // key -> {spec, prio, cbs}
let pumping = false;
const brandKey = () => { const b = getBrand(); return b.name + b.product + b.color; };

export function thumbKey(spec) { return versionKey(spec) + '|' + brandKey(); }
export function cachedThumb(spec) { return thumbCache.get(thumbKey(spec)) || null; }

export function requestThumb(spec, cb, prio = 0) {
  const key = thumbKey(spec);
  const hit = thumbCache.get(key);
  if (hit) { cb(hit); return; }
  const w = waiting.get(key);
  if (w) { w.cbs.push(cb); w.prio = Math.max(w.prio, prio); }
  else waiting.set(key, { spec, prio, cbs: [cb] });
  pump();
}

async function pump() {
  if (pumping) return;
  pumping = true;
  await fontsReady;
  while (waiting.size) {
    let bestK = null, best = null;
    for (const [k, w] of waiting) if (!best || w.prio > best.prio) { best = w; bestK = k; }
    waiting.delete(bestK);
    try {
      await idle();
      const url = await renderCoverThumb(best.spec);
      thumbCache.set(bestK, url);
      best.cbs.forEach(cb => cb(url));
    } catch (e) {
      console.warn('thumbnail failed', e);
      best.cbs.forEach(cb => cb(null));
    }
    await tick();
  }
  pumping = false;
}

async function renderCoverThumb(spec) {
  if (!thumbR) thumbR = new BrickRenderer();
  const model = getModel(spec);
  thumbR.setModel(model);
  const page = await renderPage({ type: 'cover', n: 1 }, { R: thumbR, model, opts: {} });
  const c = document.createElement('canvas');
  c.width = 880; c.height = Math.round(880 * PHT / PW);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(page, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.86);
}

export function clearThumbs() { thumbCache.clear(); }

// ---------------------------------------------------------------- booklet
// One renderer for the open set. All work on it goes through a queue so pages,
// icons and PDF export never interleave.
let bookR = null;
let chain = Promise.resolve();
function serial(fn) { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; }

export class Booklet {
  constructor(model) {
    this.model = model;
    this.pages = buildPageList(model, { pairing: prefs.pairing });
    this.urls = new Map();
    this.ready = serial(async () => {
      if (!bookR) bookR = new BrickRenderer();
      await paint();
      bookR.setModel(model);
      await paint();
      bookR.chooseViews();
      this.R = bookR;
    });
    this.highlight = prefs.highlight;
  }
  setPairing(on) {
    this.pages = buildPageList(this.model, { pairing: on });
    this.clearUrls();
  }
  setHighlight(on) { this.highlight = on; this.clearUrls(); }
  clearUrls() { for (const u of this.urls.values()) if (typeof u === 'string') URL.revokeObjectURL(u); this.urls.clear(); }
  async canvas(i) {
    await this.ready;
    await fontsReady;
    return serial(async () => {
      if (bookR.model !== this.model) { bookR.setModel(this.model); bookR.chooseViews(); }
      return renderPage(this.pages[i], { R: bookR, model: this.model, opts: { highlight: this.highlight } });
    });
  }
  async pageURL(i) {
    const hit = this.urls.get(i);
    if (hit) return hit;
    const p = (async () => {
      const c = await this.canvas(i);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
      const url = URL.createObjectURL(blob);
      this.urls.set(i, url);
      return url;
    })();
    this.urls.set(i, p);
    try { return await p; } catch (e) { this.urls.delete(i); throw e; }
  }
  async icon(p, c, scale = 26) {
    await this.ready;
    return serial(() => {
      const cv = bookR.partIcon(p, c, scale);
      return cv.toDataURL('image/png');
    });
  }
  dispose() { this.clearUrls(); }
}
