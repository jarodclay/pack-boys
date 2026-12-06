// Off-screen renderer for instruction steps, part callout icons and box art.
import * as THREE from 'three';
import { mergeParts, makeMaterials, batchObject, disposeObject, partCorners } from './batch.js';
import { visibleParts } from '../engine/steps.js';

export const VIEW_AZ = -0.62;  // camera azimuth (front-left)
export const VIEW_EL = 0.52;   // camera elevation

function makeRenderer() {
  const canvas = document.createElement('canvas');
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1);
  r.setClearColor(0x000000, 0);
  return r;
}

function lights(scene, camera) {
  scene.add(new THREE.AmbientLight(0xffffff, 2.05));
  const key = new THREE.DirectionalLight(0xffffff, 1.45);
  key.position.set(-0.35, 1.0, 0.75);
  camera.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.35);
  fill.position.set(1, 0.2, 0.4);
  camera.add(fill);
  scene.add(camera);
}

function setView(camera, center, az, el, dist = 400) {
  camera.position.set(
    center.x + Math.sin(az) * Math.cos(el) * dist,
    center.y + Math.sin(el) * dist,
    center.z + Math.cos(az) * Math.cos(el) * dist,
  );
  camera.up.set(0, 1, 0);
  camera.lookAt(center);
  camera.updateMatrixWorld();
}

// Fit an orthographic camera to points (flat xyz array) for a w x h viewport.
function fitOrtho(camera, pts, w, h, az, el, pad = 0.06, align = 'center') {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < pts.length; i += 3) {
    x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]);
    y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]);
    z0 = Math.min(z0, pts[i + 2]); z1 = Math.max(z1, pts[i + 2]);
  }
  if (!isFinite(x0)) { x0 = y0 = z0 = 0; x1 = y1 = z1 = 1; }
  const c = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  setView(camera, c, az, el);
  const inv = camera.matrixWorldInverse;
  const v = new THREE.Vector3();
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let i = 0; i < pts.length; i += 3) {
    v.set(pts[i], pts[i + 1], pts[i + 2]).applyMatrix4(inv);
    u0 = Math.min(u0, v.x); u1 = Math.max(u1, v.x); v0 = Math.min(v0, v.y); v1 = Math.max(v1, v.y);
  }
  let cw = (u1 - u0) * (1 + pad * 2), ch = (v1 - v0) * (1 + pad * 2);
  const aspect = w / h;
  if (cw / ch > aspect) ch = cw / aspect; else cw = ch * aspect;
  const mu = (u0 + u1) / 2;
  let mv = (v0 + v1) / 2;
  if (align === 'bottom') mv = v0 - (v1 - v0) * pad + ch / 2;
  camera.left = mu - cw / 2; camera.right = mu + cw / 2;
  camera.top = mv + ch / 2; camera.bottom = mv - ch / 2;
  camera.near = -2000; camera.far = 2000;
  camera.updateProjectionMatrix();
  return cw / w; // world units per pixel
}

export class BrickRenderer {
  constructor() {
    this.r = makeRenderer();
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 2000);
    lights(this.scene, this.camera);
    this.mats = makeMaterials();
    this.batches = [];
    this.extra = new Map();
    this.iconR = null;
    this.iconCache = new Map();
    this.maskRT = new THREE.WebGLRenderTarget(200, 150);
  }

  setModel(model) {
    for (const b of this.batches) if (b) { this.scene.remove(b.obj); disposeObject(b.obj); }
    for (const o of this.extra.values()) disposeObject(o);
    this.extra.clear();
    this.batches = [];
    this.model = model;
    const parts = model.parts;
    for (const s of model.steps) {
      const obj = batchObject(mergeParts(parts, s.parts, { silAz: VIEW_AZ }), this.mats);
      obj.visible = false;
      this.scene.add(obj);
      this.batches[s.i] = { obj, kind: s.kind, sub: s.sub };
    }
    // framing per bag (main) and per sub-assembly
    this.bagFrame = new Map();
    for (const bag of model.bags) {
      const lastMain = [...bag.steps].reverse().find(si => model.steps[si].kind !== 'sub');
      const idx = lastMain === undefined ? [] : visibleParts(model, lastMain);
      this.bagFrame.set(bag.n, partCorners(parts, idx));
    }
    this.subFrame = new Map();
    for (const sub of model.subs) this.subFrame.set(sub.id, partCorners(parts, sub.parts));
    this.fullFrame = partCorners(parts, parts.map((_, i) => i));
  }

  _size(w, h) {
    const c = this.r.domElement;
    if (c.width !== w || c.height !== h) this.r.setSize(w, h, false);
    this.mats.ln.resolution.set(w, h);
    this.mats.lnHi.resolution.set(w, h);
  }

  _showStep(si, highlight = false) {
    const s = this.model.steps[si];
    for (let i = 0; i < this.batches.length; i++) {
      const b = this.batches[i];
      if (!b) continue;
      if (s.kind === 'sub') b.obj.visible = b.kind === 'sub' && b.sub === s.sub && i <= si;
      else b.obj.visible = b.kind !== 'sub' && i <= si;
      const ln = b.obj.userData.ln;
      if (ln) ln.material = highlight && i === si ? this.mats.lnHi : this.mats.ln;
    }
  }

  _hideAll() { for (const b of this.batches) if (b) b.obj.visible = false; }

  // Render step si into the shared canvas (copy it out before the next call).
  renderStep(si, w, h, opts = {}) {
    const s = this.model.steps[si];
    this._size(w, h);
    this._showStep(si, opts.highlight);
    const view = opts.view || s.view || 'front';
    const az = view === 'back' ? VIEW_AZ + Math.PI : VIEW_AZ;
    const frame = s.kind === 'sub' ? this.subFrame.get(s.sub) : (opts.frame || this.bagFrame.get(s.bag) || this.fullFrame);
    fitOrtho(this.camera, frame, w, h, az, VIEW_EL, opts.pad ?? 0.05);
    this.r.render(this.scene, this.camera);
    return this.r.domElement;
  }

  // Render the finished model (box art / final page)
  renderFull(w, h, opts = {}) {
    this._size(w, h);
    const last = this.model.steps.length - 1;
    for (let i = 0; i < this.batches.length; i++) {
      const b = this.batches[i];
      if (!b) continue;
      b.obj.visible = b.kind !== 'sub' && i <= last;
      if (b.obj.userData.ln) b.obj.userData.ln.material = this.mats.ln;
    }
    const az = opts.view === 'back' ? VIEW_AZ + Math.PI : VIEW_AZ;
    fitOrtho(this.camera, this.fullFrame, w, h, az, opts.el ?? VIEW_EL, opts.pad ?? 0.04, opts.align);
    this.r.render(this.scene, this.camera);
    return this.r.domElement;
  }

  // Render an arbitrary set of parts in isolation (sub-assembly callouts)
  renderSet(key, idx, w, h) {
    this._size(w, h);
    this._hideAll();
    let o = this.extra.get(key);
    if (!o) { o = batchObject(mergeParts(this.model.parts, idx, { silAz: VIEW_AZ }), this.mats); this.extra.set(key, o); }
    this.scene.add(o);
    fitOrtho(this.camera, partCorners(this.model.parts, idx), w, h, VIEW_AZ, VIEW_EL, 0.08);
    this.r.render(this.scene, this.camera);
    this.scene.remove(o);
    return this.r.domElement;
  }

  // Decide front/back view for each step: rotate the model when new parts would be hidden.
  chooseViews() {
    const model = this.model;
    let prev = 'front';
    const W = 200, H = 150;
    const buf = new Uint8Array(W * H * 4);
    const count = () => {
      this.r.readRenderTargetPixels(this.maskRT, 0, 0, W, H, buf);
      let n = 0; for (let i = 0; i < buf.length; i += 4) if (buf[i] > 128) n++;
      return n;
    };
    const mask = (si, az, alone) => {
      const s = model.steps[si];
      for (let i = 0; i < this.batches.length; i++) {
        const b = this.batches[i];
        if (!b) continue;
        const vis = b.kind !== 'sub' && i <= si && (!alone || i === si);
        b.obj.visible = vis;
        const { op, tr, ln } = b.obj.userData;
        if (op) op.material = i === si ? this.mats.white : this.mats.black;
        if (tr) { tr.material = i === si ? this.mats.white : this.mats.black; tr.visible = i === si; }
        if (ln) ln.visible = false;
      }
      fitOrtho(this.camera, this.bagFrame.get(s.bag) || this.fullFrame, W, H, az, VIEW_EL, 0.05);
      this.r.setRenderTarget(this.maskRT);
      this.r.render(this.scene, this.camera);
      this.r.setRenderTarget(null);
      return count();
    };
    for (const s of model.steps) {
      if (s.kind === 'sub') { s.view = 'front'; continue; }
      const ratio = az => { const alone = mask(s.i, az, true); return alone ? mask(s.i, az, false) / alone : 1; };
      const front = ratio(VIEW_AZ);
      let view = 'front';
      if (front < 0.5) {
        const back = ratio(VIEW_AZ + Math.PI);
        if (back > front + 0.15) view = 'back';
      }
      if (prev === 'back' && view === 'front' && front < 0.75) {
        const back = ratio(VIEW_AZ + Math.PI);
        if (back >= front) view = 'back';
      }
      s.view = view;
      prev = view;
    }
    // restore materials
    for (const b of this.batches) {
      if (!b) continue;
      const { op, tr, ln } = b.obj.userData;
      if (op) op.material = this.mats.op;
      if (tr) { tr.material = this.mats.tr; tr.visible = true; }
      if (ln) ln.visible = true;
    }
  }

  // Callout icon for one part/colour, drawn at a fixed scale (px per stud) and cropped.
  partIcon(p, c, scale = 30) {
    const k = p + '|' + c + '|' + scale;
    if (this.iconCache.has(k)) return this.iconCache.get(k);
    if (!this.iconR) {
      this.iconR = makeRenderer();
      this.iconScene = new THREE.Scene();
      this.iconCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 2000);
      lights(this.iconScene, this.iconCam);
    }
    const parts = [{ p, c, x: 0, y: 0, z: 0, r: 0 }];
    const obj = batchObject(mergeParts(parts, [0], { silAz: VIEW_AZ }), this.mats);
    this.iconScene.add(obj);
    const pts = partCorners(parts, [0]);
    // measure projected size at unit scale
    setView(this.iconCam, new THREE.Vector3(0, 0, 0), VIEW_AZ, VIEW_EL);
    const inv = this.iconCam.matrixWorldInverse, v = new THREE.Vector3();
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let i = 0; i < pts.length; i += 3) { v.set(pts[i], pts[i + 1], pts[i + 2]).applyMatrix4(inv); u0 = Math.min(u0, v.x); u1 = Math.max(u1, v.x); v0 = Math.min(v0, v.y); v1 = Math.max(v1, v.y); }
    let s = scale;
    const maxPx = 260;
    if ((u1 - u0) * s > maxPx) s = maxPx / (u1 - u0);
    const w = Math.ceil((u1 - u0) * s) + 8, h = Math.ceil((v1 - v0) * s) + 8;
    this.iconR.setSize(w, h, false);
    this.mats.ln.resolution.set(w, h);
    fitOrtho(this.iconCam, pts, w, h, VIEW_AZ, VIEW_EL, 4 / Math.max(w, h));
    this.iconR.render(this.iconScene, this.iconCam);
    const out = document.createElement('canvas');
    out.width = w; out.height = h;
    out.getContext('2d').drawImage(this.iconR.domElement, 0, 0);
    this.iconScene.remove(obj);
    disposeObject(obj);
    this.iconCache.set(k, out);
    return out;
  }

  dispose() {
    this.setModel({ parts: [], steps: [], bags: [], subs: [] });
    this.r.dispose();
    if (this.iconR) this.iconR.dispose();
  }
}
