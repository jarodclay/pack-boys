// Interactive 3D model viewer (orbit, zoom, build-step scrubber).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mergeParts, makeMaterials, batchObject, disposeObject, partCorners } from './batch.js';

export class Viewer {
  constructor(container) {
    this.container = container;
    this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.r.setClearColor(0x000000, 0);
    container.appendChild(this.r.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.5, 5000);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 2.1));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(-0.4, 1, 0.7);
    this.camera.add(key);
    this.scene.add(this.camera);
    this.mats = makeMaterials();
    this.mats.ln.linewidth = 1.1;
    this.controls = new OrbitControls(this.camera, this.r.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.screenSpacePanning = true;
    this.batches = [];
    this.lines = true;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.dirty = true;
    this.controls.addEventListener('change', () => { this.dirty = true; });
    this._loop = () => { this.raf = requestAnimationFrame(this._loop); const moved = this.controls.update(); if (moved || this.dirty) { this.dirty = false; this.r.render(this.scene, this.camera); } };
    this._loop();
  }

  setModel(model) {
    for (const b of this.batches) { this.scene.remove(b.obj); disposeObject(b.obj); }
    this.batches = [];
    this.model = model;
    // one batch per main step (sub-assembly parts appear at their attach step)
    for (const s of model.steps) {
      if (s.kind === 'sub') continue;
      const obj = batchObject(mergeParts(model.parts, s.parts), this.mats, true);
      this.scene.add(obj);
      this.batches.push({ i: s.i, obj });
    }
    const pts = partCorners(model.parts, model.parts.map((_, i) => i));
    const box = new THREE.Box3();
    for (let i = 0; i < pts.length; i += 3) box.expandByPoint(new THREE.Vector3(pts[i], pts[i + 1], pts[i + 2]));
    this.box = box;
    this.resetCamera();
    this.showStep(model.steps.length - 1);
  }

  resetCamera() {
    const c = this.box.getCenter(new THREE.Vector3());
    const size = this.box.getSize(new THREE.Vector3()).length();
    const d = size * 1.25;
    this.camera.position.set(c.x - d * 0.55, c.y + d * 0.55, c.z + d * 0.75);
    this.camera.near = size / 100; this.camera.far = size * 20; this.camera.updateProjectionMatrix();
    this.controls.target.copy(c);
    this.controls.update();
    this.dirty = true;
  }

  showStep(si, highlight = false) {
    this.step = si;
    for (const b of this.batches) {
      b.obj.visible = b.i <= si;
      const ln = b.obj.userData.ln;
      if (ln) { ln.visible = this.lines; ln.material = highlight && b.i === si ? this.mats.lnHi : this.mats.ln; }
    }
    this.dirty = true;
  }

  setLines(on) { this.lines = on; this.showStep(this.step); this.dirty = true; }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.r.setSize(w, h, false);
    this.r.domElement.style.width = w + 'px'; this.r.domElement.style.height = h + 'px';
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const pr = this.r.getPixelRatio();
    this.mats.ln.resolution.set(w * pr, h * pr);
    this.mats.lnHi.resolution.set(w * pr, h * pr);
    this.dirty = true;
  }

  snapshot() { this.r.render(this.scene, this.camera); return this.r.domElement.toDataURL('image/png'); }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    for (const b of this.batches) disposeObject(b.obj);
    this.controls.dispose();
    this.r.dispose();
    this.r.domElement.remove();
  }
}
