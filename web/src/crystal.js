// crystal.js - THE CRYSTAL: "a route has to be walked; coordinates are simply opened".
// The world's ACEAPEX archive is shown as what it is: 157 independent 256 KiB blocks (tiles; each tile's thickness is
// its real compressed size from the archive's block table) packed in a crystal (compressed data resident in memory).
// The same world as ONE zstd frame is a thread: relative back-references, so it can only be decoded from the start.
// Click a cell: the measured cost of reaching it both ways - one ACEAPEX block vs the zstd stream from byte 0 to that
// block - replayed slowed by one stated factor for both sides. "Unfold all" draws ACEAPEX blocks leaving together:
// that is the format's independence (GPU decoders use it), drawn - on this page decoding runs on one CPU thread.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { hwLine } from "./ui.js";

const G = 13, PITCH = 1.0, LX = -10.5, RX = 10.5, CY = 7.2, CAP_MS = 14000, ACE_FLIGHT_MS = 900;
const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export class CrystalData {                       // measurements: no WebGL needed
  constructor(M, A, route) {
    this.M = M; this.A = A; this.bs = A.bs; this.raw = A.meta.sizes.raw; this.nb = Math.ceil(this.raw / this.bs);
    this.comp = []; for (let k = 0; k < this.nb; k++) this.comp.push(A.blockOff[k + 1] - A.blockOff[k]);
    this.buf = M._malloc(this.bs); this.rp = M._malloc(route.length); M.HEAPU8.set(route, this.rp); this.routeLen = route.length;
    if (M._zs1_open(this.rp, route.length) !== 0) throw new Error("the zstd route could not be opened");
    this.sha = []; const out = M._malloc(32);
    for (let k = 0; k < this.nb; k++) { const n = this.len(k); if (M._ax_region(this.buf, k * this.bs, n) !== n) throw new Error("block " + k + " failed");
      M._sha256(this.buf, n, out); let h = ""; for (let i = 0; i < 4; i++) h += M.HEAPU8[out + i].toString(16).padStart(2, "0"); this.sha.push(h); }
  }
  len(k) { return Math.min(this.bs, this.raw - k * this.bs); }
  // one block: averaged over 24 blocks spread from k (repeating one block would time the decoder's cache), decode only
  blockUs(k) { const M = this.M, t0 = performance.now(); let j = 0, el = 0;     // >= 24 blocks and >= 10 ms (coarse timers)
    while (j < 24 || el < 10) { const b = (k + j * 37) % this.nb, n = this.len(b); if (M._ax_region(this.buf, b * this.bs, n) !== n) throw new Error("block failed"); j++; el = performance.now() - t0; }
    this.lastReps = j; return el / j * 1000; }
  routeMs(k) { const upto = Math.min(this.raw, (k + 1) * this.bs), t0 = performance.now(), r = this.M._zs1_stream(upto), ms = performance.now() - t0;
    if (r < upto) throw new Error("zstd route failed"); this.lastDone = r; return ms; }   // r: bytes really decoded (1 MiB steps)
  allAceMs() { const M = this.M, t0 = performance.now(); for (let k = 0; k < this.nb; k++) M._ax_region(this.buf, k * this.bs, this.len(k)); return performance.now() - t0; }
}

function label(text, color) {
  const c = document.createElement("canvas"), F = "bold 34px system-ui, sans-serif"; let x = c.getContext("2d"); x.font = F;
  c.width = Math.ceil(x.measureText(text).width) + 40; c.height = 64; x = c.getContext("2d");                    /* width follows the text */
  x.font = F; x.textAlign = "center"; x.textBaseline = "middle"; x.shadowColor = color; x.shadowBlur = 12; x.fillStyle = color; x.fillText(text, c.width / 2, 32);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false })); s.userData.aspect = c.width / 64; s.scale.set(0.8 * s.userData.aspect, 0.8, 1); return s;
}

export class CrystalView {
  constructor(canvas, D, onPick) {
    this.D = D; this.c = canvas; this.onPick = onPick; const nb = D.nb;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); r.setPixelRatio(Math.min(matchMedia("(pointer: coarse)").matches ? 1.5 : 2, window.devicePixelRatio || 1));   /* phones: lighter */
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    const S = this.scene = new THREE.Scene(); S.background = new THREE.Color(0x05080d); S.fog = new THREE.Fog(0x05080d, 40, 90);
    this.cam = new THREE.OrthographicCamera(-20, 20, 10, -10, 0.1, 200); this.orbit = 0;
    S.add(new THREE.HemisphereLight(0x9fd8ff, 0x10131a, 0.9)); const sun = new THREE.DirectionalLight(0xfff1dc, 2.2); sun.position.set(-8, 18, 10); S.add(sun);
    const rim = new THREE.PointLight(0x3fd8ff, 60, 30); rim.position.set(0, CY, 0); S.add(rim); this.rim = rim;
    // two floating islands (slabs) with glowing rims
    const slab = (x, col) => { const g = new THREE.BoxGeometry(G * PITCH + 1.2, 1.4, G * PITCH + 1.2), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x141a24, roughness: 0.9 }));
      m.position.set(x, -0.75, 0); S.add(m); const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.55 })); e.position.copy(m.position); S.add(e);
      const grid = new THREE.GridHelper(G * PITCH, G, col, col); grid.material.transparent = true; grid.material.opacity = 0.18; grid.position.set(x, 0.01, 0); S.add(grid); return m; };
    this.floors = [slab(LX, 0xffa53a), slab(RX, 0x3fd8ff)];
    // the crystal: an elongated octahedron, translucent, with bright edges
    const cg = new THREE.OctahedronGeometry(3.4, 0); cg.scale(1, 1.9, 1);
    this.crystal = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: 0x0b3a52, emissive: 0x0a5a7a, emissiveIntensity: 0.5, transparent: true, opacity: 0.32, roughness: 0.15, metalness: 0.2, depthWrite: false }));
    this.crystal.position.set(0, CY, 0); S.add(this.crystal);
    this.cedges = new THREE.LineSegments(new THREE.EdgesGeometry(cg), new THREE.LineBasicMaterial({ color: 0x9fe8ff })); this.cedges.position.copy(this.crystal.position); S.add(this.cedges);
    // tiles: thickness = compressed bytes of the block; colour by how compressible it is
    const maxc = Math.max(...D.comp); this.h = D.comp.map(c => 0.18 + 1.5 * c / maxc);
    const box = new THREE.BoxGeometry(0.84, 1, 0.84); box.translate(0, 0.5, 0);
    const inst = (col, em) => { const m = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: em, emissiveIntensity: 0.0, roughness: 0.45, metalness: 0.1 }), nb);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let k = 0; k < nb; k++) m.setColorAt(k, col(k)); S.add(m); return m; };
    const ratio = (k) => D.comp[k] / D.len(k);
    this.aceT = inst(k => new THREE.Color().setHSL(0.53 - 0.18 * ratio(k), 0.85, 0.42 + 0.25 * (1 - ratio(k))), 0x0c5f80);
    this.zT = inst(k => new THREE.Color().setHSL(0.08 + 0.04 * (1 - ratio(k)), 0.9, 0.38 + 0.22 * (1 - ratio(k))), 0x5a2a00);
    this.aceT.material.emissiveIntensity = 0.35; this.zT.material.emissiveIntensity = 0.25;
    // packed positions inside the crystal (6 x 6 x 5 lattice, small)
    this.packed = []; for (let k = 0; k < nb; k++) { const i = k % 6, j = Math.floor(k / 6) % 6, l = Math.floor(k / 36); this.packed.push(new THREE.Vector3((i - 2.5) * 0.52, CY - 1.5 + l * 0.62, (j - 2.5) * 0.52)); }
    // the thread: one tube through the left cells in decode order (serpentine), grown with drawRange
    const pts = [new THREE.Vector3(LX - 7.6, 0.6, -6.6)]; for (let k = 0; k < nb; k++) pts.push(this.slotPos(LX, k, 0.25 + this.h[k]));
    this.curve = new THREE.CatmullRomCurve3(pts, false, "centripetal"); this.tubeSeg = nb * 8;
    const tg = new THREE.TubeGeometry(this.curve, this.tubeSeg, 0.07, 6, false); this.tubeIdxPerSeg = 6 * 6;
    this.tube = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0xffb35a })); tg.setDrawRange(0, 0); S.add(this.tube);
    this.clew = new THREE.Mesh(new THREE.TorusKnotGeometry(0.9, 0.28, 160, 12, 3, 7), new THREE.MeshStandardMaterial({ color: 0xffa53a, emissive: 0xff7a00, emissiveIntensity: 0.6, roughness: 0.5 }));
    this.clew.position.set(LX - 7.6, 1.4, -6.6); S.add(this.clew);
    // titles on the islands
    const t1 = label("ROUTE · zstd", "#ffb35a"), t2 = label("COORDINATES · ACEAPEX", "#9fe8ff"); t1.position.set(LX, 0.4, 8.3); t2.position.set(RX, 0.4, 8.3); t1.scale.set(1.3 * t1.userData.aspect, 1.3, 1); t2.scale.set(1.3 * t2.userData.aspect, 1.3, 1); S.add(t1, t2);
    this.cursor = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.04, 0.98), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 })); this.cursor.visible = false; S.add(this.cursor);
    this.labels = [];
    // post: bloom
    this.comp = new EffectComposer(r); this.comp.addPass(new RenderPass(S, this.cam)); this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.45, 0.7); this.comp.addPass(this.bloom); this.comp.addPass(new OutputPass());
    // state: 0 = in the crystal, 1 = landed; per tile flight [t0, dur]
    this.aceState = new Float32Array(nb); this.zState = new Float32Array(nb); this.fly = []; this.thread = null; this.t = 0; this.last = performance.now();
    this.dummy = new THREE.Object3D(); this.layout();
    // picking
    this.ray = new THREE.Raycaster(); canvas.onpointerdown = (e) => { const k = this.pick(e); if (k >= 0) onPick(k); };
    canvas.onpointermove = (e) => { const k = this.pick(e); this.hover = k; }; canvas.onpointerleave = () => { this.hover = -1; };
  }
  slotPos(x0, k, y = 0) { const row = Math.floor(k / G), col0 = k % G, col = row % 2 ? G - 1 - col0 : col0;   // serpentine: the thread runs continuously
    return new THREE.Vector3(x0 + (col - (G - 1) / 2) * PITCH, y, (row - (G - 1) / 2) * PITCH); }
  pick(e) { const r = this.c.getBoundingClientRect(), v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(v, this.cam); const hit = this.ray.intersectObjects(this.floors)[0]; if (!hit) return -1;
    const x0 = hit.object === this.floors[0] ? LX : RX, col = Math.round((hit.point.x - x0) / PITCH + (G - 1) / 2), row = Math.round(hit.point.z / PITCH + (G - 1) / 2);
    if (col < 0 || col >= G || row < 0 || row >= G) return -1; const k = row * G + (row % 2 ? G - 1 - col : col); return k < this.D.nb ? k : -1; }
  reset() { this.aceState.fill(0); this.zState.fill(0); this.fly = []; this.thread = null; this.tube.geometry.setDrawRange(0, 0); for (const l of this.labels) this.scene.remove(l); this.labels = []; }
  addr(k) { return "0x" + (k * this.D.bs).toString(16).toUpperCase().padStart(7, "0"); }
  // replay: ACEAPEX tiles `ks` fly together in aceMs; the thread grows from cell 0 to cell `upto` in zMs (same slow-motion factor)
  play(ks, aceMs, upto, zMs) {
    this.reset(); const now = performance.now(); this.fly = ks.map(k => ({ k, t0: now, dur: aceMs }));   // every replay starts both sides from zero
    for (const k of ks.length > 1 ? ks.filter((_, i) => i % 16 === 3) : ks) { const s = label(this.addr(k), "#9fe8ff"); s.scale.set(0.62 * s.userData.aspect, 0.62, 1); s.userData = { k, t0: now, dur: aceMs }; s.material.opacity = 0; this.scene.add(s); this.labels.push(s); }
    this.thread = { t0: now, dur: zMs, from: -1, upto, reached: -1 };
  }
  layout() {
    const D = this.D, now = performance.now(), d = this.dummy;
    for (let k = 0; k < D.nb; k++) {
      // ACEAPEX: crystal -> slot along an arc
      let s = this.aceState[k]; const f = this.fly.find(q => q.k === k); if (f) { s = Math.min(1, (now - f.t0) / f.dur); if (s >= 1) this.aceState[k] = 1; }
      const a = this.packed[k], b = this.slotPos(RX, k), e = ease(s), p = a.clone().lerp(b, e); p.y += Math.sin(Math.PI * e) * 4.5;
      const sc = 0.55 + 0.45 * e; d.position.copy(p); d.rotation.set(0, (1 - e) * (k * 0.7 + this.t * 0.6), (1 - e) * 0.6); d.scale.set(sc, this.h[k] * (0.35 + 0.65 * e), sc); d.updateMatrix(); this.aceT.setMatrixAt(k, d.matrix);
      // zstd: a cell appears only when the thread has reached it
      const zs = this.zState[k], zp = this.slotPos(LX, k); d.position.copy(zp); d.rotation.set(0, 0, 0); d.scale.set(zs ? 1 : 0.001, zs ? this.h[k] : 0.001, zs ? 1 : 0.001); d.updateMatrix(); this.zT.setMatrixAt(k, d.matrix);
    }
    this.aceT.instanceMatrix.needsUpdate = true; this.zT.instanceMatrix.needsUpdate = true;
  }
  frame() {
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.t += dt;
    const w = this.c.clientWidth, h = this.c.clientHeight; if (!w) return;
    if (this.c.width !== Math.round(w * this.renderer.getPixelRatio())) { this.renderer.setSize(w, h, false); this.comp.setSize(w, h); }
    const asp = w / h, half = Math.max(10.2, 21.5 / asp);   /* narrow (phone) screens: fit the width, both islands stay in view */ this.cam.left = -half * asp; this.cam.right = half * asp; this.cam.top = half; this.cam.bottom = -half; this.cam.updateProjectionMatrix();
    this.orbit = Math.sin(this.t * 0.12) * 0.22; const R = 40; this.cam.position.set(Math.sin(0.0 + this.orbit) * R, 30, Math.cos(this.orbit) * R); this.cam.lookAt(0, 3.0, 0);
    this.crystal.rotation.y += dt * 0.25; this.cedges.rotation.y = this.crystal.rotation.y; this.clew.rotation.y += dt * 0.8; this.clew.rotation.x += dt * 0.3;
    this.rim.intensity = 50 + 25 * Math.sin(this.t * 2);
    if (this.thread) { const T = this.thread, s = Math.min(1, (now - T.t0) / Math.max(1, T.dur)), reach = Math.floor(T.from + (T.upto - T.from) * s + 1e-9);
      for (let k = Math.max(0, T.from + 1); k <= reach; k++) this.zState[k] = 1; T.reached = Math.max(T.reached, reach);
      const seg = Math.round((reach + 1) / this.D.nb * this.tubeSeg); this.tube.geometry.setDrawRange(0, seg * this.tubeIdxPerSeg);
      this.clew.scale.setScalar(1 - 0.6 * (reach + 1) / this.D.nb); }
    for (const l of this.labels) { const u = l.userData, s = Math.min(1, (now - u.t0) / u.dur), p = this.slotPos(RX, u.k, 2.2 + this.h[u.k]); l.position.copy(p); l.material.opacity = s < 1 ? s : Math.max(0, 1 - (now - u.t0 - u.dur) / 2500); }
    if (this.hover >= 0 && this.hover !== undefined) { this.cursor.visible = true; this.cursor.position.copy(this.slotPos(RX, this.hover, 0.03)); } else this.cursor.visible = false;
    this.layout(); this.comp.render();
  }
  start() { if (this.on) return; this.on = true; const loop = () => { if (!this.on) return; this.frame(); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  stop() { this.on = false; }
}

const fmt = (us) => us < 1000 ? `${us.toFixed(us < 10 ? 1 : 0)} µs` : `${(us / 1000).toFixed(us < 1e4 ? 2 : 1)} ms`;
export function crystalHtml(D, r) {
  if (!r) return `<p>The world (${(D.raw / 1e6).toFixed(1)} MB) twice: <b style="color:#9fe8ff">ACEAPEX</b> — ${D.nb} independent blocks of 256 KiB, every one knows where it belongs;
    <b style="color:#ffb35a">zstd</b> — one stream (${(D.routeLen / 1e6).toFixed(2)} MB), whose back-references point back into what was already decoded. Click any cell.</p>`;
  const ratio = r.zMs * 1000 / r.aceUs;
  return `<p>Block <b>${r.k}</b> · address <b>${"0x" + (r.k * D.bs).toString(16).toUpperCase()}</b> · ${(D.comp[r.k] / 1024).toFixed(1)} KiB compressed → ${(D.len(r.k) / 1024).toFixed(0)} KiB · sha256 ${D.sha[r.k]}…</p>
    <table class="bench"><tr><th>To reach this block</th><th>decoded</th><th>time</th></tr>
    <tr><td style="color:#9fe8ff">ACEAPEX — open it by its coordinate</td><td>${(D.len(r.k) / 1024).toFixed(0)} KiB (1 block)</td><td><b>${fmt(r.aceUs)}</b> <small>(avg of ${D.lastReps} blocks)</small></td></tr>
    <tr><td style="color:#ffb35a">zstd, one stream — walk the route from byte 0</td><td>${(r.zDone / 1e6).toFixed(1)} MB <small>(from byte 0, in 1 MiB steps)</small></td><td><b>${fmt(r.zMs * 1000)}</b></td></tr></table>
    <p class="verdict">A route has to be walked; coordinates are simply opened — here the walk costs <b>${ratio.toFixed(0)}×</b> the opening.
    Replay slowed ×${r.F.toFixed(0)} for both sides${r.capped ? ` (the route is cut to ${CAP_MS / 1000} s on screen; measured above)` : ""}.</p>`;
}
export function allHtml(D, a) {
  return `<p class="verdict">Unfold all: ACEAPEX ${D.nb} blocks — <b>${a.aceMs.toFixed(1)} ms</b> on one CPU thread here; zstd one stream — <b>${a.zMs.toFixed(1)} ms</b>.
    On screen the ACEAPEX blocks leave together: none waits for another — that independence is what GPU decoders use. <i>This part is a picture, not a measurement</i>: on this page decoding runs on one CPU thread.</p>`;
}
export const CRYSTAL_FOOT = `<small>To our knowledge, the combination is ours: compressed data resident in GPU memory, parallel decoding on absolute offsets, and a block found in under 1 ms
  (H100: one absolute coordinate through both layers in 0.334 ms — article 3, arXiv 2606.24531). Seekable GPU LZ77 by itself is not new (Gompresso, 2016).
  zstd here is one frame without a seek table; zstd's seekable format and bgzip also open blocks by an index. ${""}</small>`;
export const crystalHw = () => `<small>${hwLine()}</small>`;
