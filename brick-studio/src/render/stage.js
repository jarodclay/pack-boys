// The virtual build: the model on a turntable, built piece by piece like a stop-motion film.
//
// The turntable spins a full 360 degrees: drag sideways to turn it (it keeps rolling a little
// when you let go), drag up and down to tilt the camera, scroll or pinch to zoom. The build runs
// at 12 frames a second, the way a stop-motion animation is shot: each piece drops into place
// over a few frames with a slight hand-placed wobble, step by step and page by page, in the order
// of the instruction booklet. Sub-assemblies are built in place at the step that attaches them.
//
// Each instruction step is one merged mesh whose parts are stored in placement order, so a step
// is revealed piece by piece with a draw range and the whole model stays a few hundred draw calls.
import * as THREE from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { mergeParts, makeMaterials, batchObject, disposeObject, partCorners } from './batch.js';
import { partBox } from '../check/connect.js';

const FPS = 12;
const DROP = [3.2, 1.3, 0.4];                 // studs above the landing spot, frame by frame
const SPIN_STEP = (1.5 * Math.PI) / 180;      // auto-spin: 1.5 degrees a frame, 18 degrees a second
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class BuildStage {
  constructor(container, hooks = {}) {
    this.container = container;
    this.hooks = hooks;           // onStep(batch), onProgress(shown, total), onAngle(deg), onPlay(playing)
    this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
    this.r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.r.setClearColor(0x000000, 0);
    container.appendChild(this.r.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.5, 5000);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x8899aa, 2.1);
    this.scene.add(this.hemi);
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(-0.4, 1, 0.7);
    this.camera.add(key);
    this.scene.add(this.camera);
    this.mats = makeMaterials();
    this.mats.ln.linewidth = 1.1;
    this.flagMats = {
      op: new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.4, depthTest: false }),
      ln: new LineMaterial({ color: 0xff2020, linewidth: 3, worldUnits: false, depthTest: false, transparent: true }),
    };
    this.flagMats.tr = this.flagMats.op;
    this.lineMats = [this.mats.ln, this.mats.lnHi, this.flagMats.ln];

    this.table = new THREE.Group();            // the platter: turns, carries the model
    this.scene.add(this.table);
    this.modelGroup = new THREE.Group();
    this.table.add(this.modelGroup);
    this.view = { elev: 0.5, dist: 100, min: 10, max: 400 };
    this.target = new THREE.Vector3();
    this.batches = [];
    this.falling = [];
    this.spin = true;
    this.playing = false;
    this.rate = 10;
    this.lines = true;
    this.vel = 0;
    this.acc = 0;
    this.dirty = true;
    this._bindPointer();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this._loop = t => {
      this.raf = requestAnimationFrame(this._loop);
      const dt = this._t ? Math.min(0.1, (t - this._t) / 1000) : 0;
      this._t = t;
      if (!this.dragging && Math.abs(this.vel) > 1e-4) { this.table.rotation.y += this.vel; this.vel *= 0.93; this.dirty = true; }
      this.acc += dt;
      if (this.acc >= 1 / FPS) { this.acc = this.acc > 2 / FPS ? 0 : this.acc - 1 / FPS; this._tick(); }
      if (this.dirty) { this.dirty = false; this._render(); }
    };
    this.raf = requestAnimationFrame(this._loop);
  }

  // ------------------------------------------------------------------ model
  setModel(model) {
    this._clearModel();
    this.model = model;
    const P = model.parts;
    this.order = [];
    this.stepOf = [];
    for (const s of model.steps) {
      if (s.kind === 'sub') continue;           // sub-builds are built in place at their attach step
      const ps = s.parts.slice().sort((a, b) => P[a].y - P[b].y || P[a].z - P[b].z || P[a].x - P[b].x);
      if (!ps.length) continue;
      const merged = mergeParts(P, ps, { marks: true });
      const obj = batchObject(merged, this.mats, true);
      this.modelGroup.add(obj);
      const b = { i: s.i, step: s, start: this.order.length, n: ps.length, obj, marks: merged.marks, parts: ps };
      ps.forEach(() => this.stepOf.push(this.batches.length));
      this.order.push(...ps);
      this.batches.push(b);
    }
    this.total = this.order.length;

    const pts = partCorners(P, P.map((_, i) => i));
    const box = new THREE.Box3();
    for (let i = 0; i < pts.length; i += 3) box.expandByPoint(new THREE.Vector3(pts[i], pts[i + 1], pts[i + 2]));
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    this.modelGroup.position.set(-c.x, 0, -c.z);
    this.radius = Math.hypot(size.x, size.z) / 2 + 1.5;
    this.height = size.y;
    this.home = new THREE.Vector3(0, Math.max(size.y * 0.36, 1), 0);
    this.target.copy(this.home);
    const fit = Math.max(size.length(), this.radius * 2) * 1.42;
    this.view = { elev: 0.5, dist: fit, min: fit * 0.25, max: fit * 3, fit };
    this._buildTurntable();
    this.table.rotation.y = 0.63;               // start on the booklet's front-left view
    this.seek(this.total);
  }

  _buildTurntable() {
    const R = this.radius;
    const seg = 128;
    const mat = hex => new THREE.MeshLambertMaterial({ color: hex });
    // fixed plinth with a pointer at the front
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(R + 1.4, R + 1.9, 2.4, seg), mat(0x24282f));
    plinth.position.y = -1.3 - 1.2;
    const pointer = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.2, 3), mat(0xf6cc2e));
    pointer.rotation.x = -Math.PI / 2;
    pointer.position.set(0, -1.15, R + 1.1);
    pointer.rotation.z = Math.PI;
    this.fixed = new THREE.Group();
    this.fixed.add(plinth, pointer);
    this.scene.add(this.fixed);
    // the platter: a disc, a lighter rim and degree marks every 5 (longer every 30, orange at 0)
    const platter = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 1.3, seg), mat(0x3a4048));
    platter.position.y = -0.65 - 0.02;
    const rim = new THREE.Mesh(new THREE.RingGeometry(R - 1.6, R, seg), mat(0x4d555f));
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = -0.015;
    const tickGeo = new THREE.BoxGeometry(0.14, 0.02, 1);
    const ticks = new THREE.InstancedMesh(tickGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), 72);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const col = new THREE.Color();
    for (let k = 0; k < 72; k++) {
      const a = (k * 5 * Math.PI) / 180;
      const major = k % 6 === 0;
      const len = major ? 1.3 : 0.6;
      const w = k === 0 ? 2.6 : major ? 1.6 : 1;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);
      p.set(Math.sin(a) * (R - 0.15 - len / 2), 0, Math.cos(a) * (R - 0.15 - len / 2));
      s.set(w, 1, len);
      m.compose(p, q, s);
      ticks.setMatrixAt(k, m);
      ticks.setColorAt(k, col.set(k === 0 ? 0xf6cc2e : major ? 0xe8eaee : 0x9aa2ad));
    }
    this.platter = new THREE.Group();
    this.platter.add(platter, rim, ticks);
    this.table.add(this.platter);
  }

  _clearModel() {
    this._dropFalling();
    for (const b of this.batches) { this.modelGroup.remove(b.obj); disposeObject(b.obj); }
    this.batches = [];
    this.clearFlag();
    if (this.platter) { this.table.remove(this.platter); disposeObject(this.platter); this.platter = null; }
    if (this.fixed) { this.scene.remove(this.fixed); disposeObject(this.fixed); this.fixed = null; }
  }

  // ------------------------------------------------------------------ timeline
  // Show the first n pieces of the build (in build order).
  seek(n) {
    this._dropFalling();
    this._reveal(clamp(Math.round(n), 0, this.total));
    this.next = this.shown;
    this.cur = this.shown > 0 ? this.stepOf[this.shown - 1] : -1;
    this.hold = 0;
    this.spawnAcc = 0;
    this._emitStep(this.cur >= 0 ? this.cur : 0);
  }

  _reveal(n) {
    this.shown = n;
    for (const b of this.batches) {
      const k = clamp(n - b.start, 0, b.n);
      b.obj.visible = k > 0;
      if (!k) continue;
      const { op, tr, ln } = b.obj.userData;
      const full = k === b.n;
      const mk = b.marks[k - 1];
      if (op) op.geometry.setDrawRange(0, full ? Infinity : mk[0]);
      if (tr) tr.geometry.setDrawRange(0, full ? Infinity : mk[1]);
      if (ln) { ln.geometry.instanceCount = full ? Infinity : mk[2]; ln.visible = this.lines; }
    }
    this.dirty = true;
    this.hooks.onProgress?.(n, this.total);
  }

  // Positions in the build where each booklet page ends, for page-by-page stepping.
  pageStops(pages) {
    const endOfStep = new Map();
    const startOfAttach = new Map();
    for (const b of this.batches) {
      endOfStep.set(b.i, b.start + b.n);
      if (b.step.kind === 'attach') startOfAttach.set(b.step.sub, b.start);
    }
    const stops = [];
    for (const pg of pages) {
      if (pg.type !== 'steps') continue;
      let at = 0;
      for (const si of pg.steps) {
        const s = this.model.steps[si];
        at = Math.max(at, s.kind === 'sub' ? (startOfAttach.get(s.sub) ?? 0) : (endOfStep.get(si) ?? 0));
      }
      stops.push({ page: pg.n, steps: pg.steps, at });
    }
    return stops;
  }

  play() {
    if (!this.total) return;
    if (this.shown >= this.total && !this.falling.length) this.seek(0);
    this.playing = true;
    this.hooks.onPlay?.(true);
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    this._reveal(Math.max(this.shown, this.next));
    this._dropFalling();
    this.hooks.onPlay?.(false);
  }

  setRate(r) { this.rate = r; }
  setSpin(on) { this.spin = on; }
  setLines(on) {
    this.lines = on;
    for (const b of this.batches) if (b.obj.userData.ln) b.obj.userData.ln.visible = on;
    this.dirty = true;
  }

  _emitStep(bi) {
    const b = this.batches[bi];
    if (b) this.hooks.onStep?.(b);
  }

  _spawn(g) {
    const pi = this.order[g];
    const obj = batchObject(mergeParts(this.model.parts, [pi]), this.mats, this.lines);
    this.modelGroup.add(obj);
    const f = { g, f: 0, obj, jx: (Math.random() - 0.5) * 0.2, jz: (Math.random() - 0.5) * 0.2, jr: (Math.random() - 0.5) * 0.08 };
    this._pose(f);
    this.falling.push(f);
  }

  // a hand-placed look: the piece wobbles a little on its way down and lands square
  _pose(f) {
    const k = f.f / DROP.length;
    f.obj.position.set(f.jx * (1 - k), DROP[f.f], f.jz * (1 - k));
    f.obj.rotation.y = f.jr * (1 - k);
  }

  _dropFalling() {
    for (const f of this.falling) { this.modelGroup.remove(f.obj); disposeObject(f.obj); }
    this.falling = [];
  }

  _tick() {
    if (this.spin && !this.dragging && Math.abs(this.vel) < 0.002) { this.table.rotation.y += SPIN_STEP; this.dirty = true; }
    if (!this.playing) return;
    // pieces in the air move down a frame; the ones that reach the model join it
    for (const f of this.falling) f.f++;
    const landed = this.falling.filter(f => f.f >= DROP.length);
    if (landed.length) {
      for (const f of landed) { this.modelGroup.remove(f.obj); disposeObject(f.obj); }
      this.falling = this.falling.filter(f => f.f < DROP.length);
      this._reveal(this.falling.length ? this.falling[0].g : this.next);
    }
    for (const f of this.falling) this._pose(f);
    // light flickers a touch from frame to frame, like a real stop-motion shoot
    this.hemi.intensity = 2.1 * (1 + (Math.random() - 0.5) * 0.025);
    this.dirty = true;

    if (this.hold > 0) this.hold--;
    else {
      this.spawnAcc = Math.min(this.spawnAcc + this.rate / FPS, Math.max(1, this.rate / FPS) + 1);
      while (this.spawnAcc >= 1 && this.next < this.total) {
        const bi = this.stepOf[this.next];
        if (bi !== this.cur) {
          if (this.falling.length && this.rate <= 40) break;   // finish the step before turning the page
          this.cur = bi;
          this._emitStep(bi);
          this.hold = this.rate <= 6 ? 6 : this.rate <= 16 ? 4 : this.rate <= 40 ? 2 : 0;
          if (this.hold) break;
        }
        this._spawn(this.next++);
        this.spawnAcc -= 1;
      }
    }
    if (this.next >= this.total && !this.falling.length) {
      this.playing = false;
      this._reveal(this.total);
      this.hooks.onPlay?.(false);
    }
  }

  // ------------------------------------------------------------------ flagged pieces
  // Outline pieces in red (seen through the model) and turn the table so they face the camera.
  flag(partIdx, { turn = true } = {}) {
    this.clearFlag();
    if (!partIdx.length) return;
    const obj = batchObject(mergeParts(this.model.parts, partIdx), this.flagMats, true);
    obj.renderOrder = 10;
    obj.traverse(n => { n.renderOrder = 10; });
    this.flagObj = obj;
    this.modelGroup.add(obj);
    if (turn) {
      let x = 0, z = 0;
      for (const i of partIdx) { const b = partBox(this.model.parts[i]); x += (b.x0 + b.x1) / 2; z += (b.z0 + b.z1) / 2; }
      x = x / partIdx.length + this.modelGroup.position.x;
      z = z / partIdx.length + this.modelGroup.position.z;
      if (Math.hypot(x, z) > 1) {
        // the camera looks from +z; rotate so the flagged pieces come round to the front
        const want = -Math.atan2(x, z);
        let d = (want - this.table.rotation.y) % TAU;
        if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU;
        this.table.rotation.y += d;
      }
      // and move in a little closer, looking at them
      let y = 0;
      for (const i of partIdx) { const b = partBox(this.model.parts[i]); y += ((b.y0 + b.y1) / 2) * 0.4; }
      this.target.set(0, y / partIdx.length, Math.hypot(x, z) * 0.6);
      this.view.dist = clamp(this.view.fit * 0.6, this.view.min, this.view.max);
      this.vel = 0;
      this.spin = false;
    }
    this.dirty = true;
  }

  clearFlag() {
    if (this.flagObj) { this.modelGroup.remove(this.flagObj); disposeObject(this.flagObj); this.flagObj = null; this.dirty = true; }
  }

  // ------------------------------------------------------------------ camera and input
  angle() { return ((((this.table.rotation.y * 180) / Math.PI) % 360) + 360) % 360; }

  turnBy(deg) { this.vel = 0; this.table.rotation.y += (deg * Math.PI) / 180; this.dirty = true; }
  tiltBy(rad) { this.view.elev = clamp(this.view.elev + rad, 0.04, 1.45); this.dirty = true; }
  zoom(f) { this.view.dist = clamp(this.view.dist * f, this.view.min, this.view.max); this.dirty = true; }

  resetView() {
    this.vel = 0;
    this.view.elev = 0.5;
    this.view.dist = this.view.fit || this.view.dist;
    if (this.home) this.target.copy(this.home);
    this.table.rotation.y = 0.63;
    this.dirty = true;
  }

  _bindPointer() {
    const el = this.r.domElement;
    el.style.touchAction = 'none';
    el.style.cursor = 'grab';
    const pts = new Map();
    let lastT = 0, pinch = 0;
    const spread = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    el.addEventListener('pointerdown', e => {
      el.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.dragging = true; this.vel = 0; lastT = performance.now();
      el.style.cursor = 'grabbing';
      if (pts.size === 2) pinch = spread();
    });
    el.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 1) {
        const now = performance.now(), dt = Math.max(8, now - lastT);
        lastT = now;
        const da = (dx / Math.max(320, el.clientWidth)) * TAU * 0.9;   // one width of drag ≈ a full turn
        this.table.rotation.y += da;
        this.vel = clamp((da / dt) * 16.7, -0.25, 0.25);
        this.tiltBy(dy * 0.006);
        this.dirty = true;
      } else if (pts.size === 2) {
        const d = spread();
        if (pinch && d) this.zoom(pinch / d);
        pinch = d;
      }
    });
    const up = e => {
      pts.delete(e.pointerId);
      if (performance.now() - lastT > 80) this.vel = 0;    // let go after stopping: no fling
      if (!pts.size) { this.dragging = false; el.style.cursor = 'grab'; }
      pinch = pts.size === 2 ? spread() : 0;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
  }

  _render() {
    const { elev, dist } = this.view;
    const t = this.target;
    this.camera.position.set(t.x, t.y + dist * Math.sin(elev), t.z + dist * Math.cos(elev));
    this.camera.near = Math.max(0.1, dist / 200);
    this.camera.far = dist * 12;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(t);
    this.r.render(this.scene, this.camera);
    this.hooks.onAngle?.(this.angle());
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.r.setSize(w, h, false);
    this.r.domElement.style.width = w + 'px';
    this.r.domElement.style.height = h + 'px';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const pr = this.r.getPixelRatio();
    for (const m of this.lineMats) m.resolution.set(w * pr, h * pr);
    this.dirty = true;
  }

  snapshot() { this._render(); return this.r.domElement.toDataURL('image/png'); }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this._clearModel();
    this.r.dispose();
    this.r.domElement.remove();
  }
}

