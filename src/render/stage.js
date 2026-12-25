// Puts the whole picture together: owns the renderer, the mountain meshes, light, trail, spray and post effects.
import * as THREE from 'three';
import { U, applyEnv } from './env.js'; import { noiseTexture } from './noise.js'; import { Terrain } from './terrain.js'; import { Trail } from './trail.js'; import { Shadows } from './shadows.js'; import { Sky } from './sky.js'; import { IceGate, Rocks, SplitTower } from './stone.js'; import { Trees } from './trees.js'; import { Props } from './props.js'; import { Spray } from './spray.js'; import { Post } from './post.js'; import { Figure, loadFigure } from '../rider/figure.js'; import { clamp, clamp01, smooth, damp, DEG } from '../util.js';

export const QUALITY = {
  high: { scale: 1, dust: 40000, spray: 1, shadows: 3, shadow: 2048, ao: true, rays: true, trail: 1024, msaa: 4, detail: 1, near: 60, flakes: 0.75 },
  medium: { scale: 0.8, dust: 15000, spray: 0.5, shadows: 2, shadow: 2048, ao: false, rays: true, trail: 1024, msaa: 4, detail: 1, near: 40, flakes: 0.5 },
  low: { scale: 0.65, dust: 3000, spray: 0.16, shadows: 1, shadow: 1024, ao: false, rays: false, trail: 512, msaa: 0, detail: 0, near: 16, flakes: 0.3 },
};
const V3 = THREE.Vector3;
export class Stage {
  constructor(canvas, mtn, quality = 'high') {
    this.m = mtn; const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false })); r.autoClear = false; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; r.debug.checkShaderErrors = !!globalThis.__DEV; this.q = QUALITY[quality]; this.qname = quality; this.scene = new THREE.Scene(); this.shadowScenes = [new THREE.Scene(), new THREE.Scene(), new THREE.Scene()]; this.cam = new THREE.PerspectiveCamera(60, 1.7, 0.12, 16000); this.dyn = 1; this.blur = 0; this.inCloud = 0; this.camPrev = new V3(); this.seaY = mtn.height(mtn.centre(905), 905) + 14;
  }
  async build(onStep = () => {}) {
    const step = async (t, f) => { onStep(t); await new Promise((r) => setTimeout(r)); return f(); };
    await step('Laying down noise', () => { [U.uNoise.value, U.uNoiseG.value] = noiseTexture(512); });
    this.trail = new Trail(this.r, this.q.trail); this.shadows = new Shadows(this.r, this.q.shadow); this.post = new Post(this.r); this.setQuality(this.qname);
    await step('Raising the far ranges', () => { this.sky = new Sky(this.scene); });
    this.terrain = new Terrain(this.m, this.scene);
    await step('Freezing the ice walls', () => { this.ice = new IceGate(this.m, this.scene, this.shadowScenes); });
    await step('Splitting the tower', () => { this.rocks = new Rocks(this.m, this.scene, this.shadowScenes); this.tower = new SplitTower(this.m, this.scene, this.shadowScenes); });
    await step('Planting pines', () => { this.trees = new Trees(this.m, this.r, this.scene, this.shadowScenes); this.trees.maxNear = this.q.near; });
    await step('Setting the flags', () => { this.props = new Props(this.m, this.scene, this.shadowScenes); });
    this.spray = new Spray(this.scene, this.q.dust); this.spray.scale = this.q.spray; this.spray.amt.value = this.q.flakes;
    await step('Waxing the board', async () => { this.figData = await loadFigure(new URL('../../assets/rider.json', import.meta.url)); }); this.rider = new Figure(this.figData, this.scene, this.shadowScenes); this.ghost = new Figure(this.figData, this.scene, this.shadowScenes, { ghost: true }); this.ghost.visible = false;
  }
  setQuality(name) { this.qname = name; const q = (this.q = QUALITY[name]); U.uShOn.value = q.shadows; U.uDetail.value = q.detail; this.post.opt = { ao: q.ao, rays: q.rays, msaa: q.msaa }; if (this.spray) { this.spray.scale = q.spray; this.spray.amt.value = q.flakes; } if (this.trees) { this.trees.maxNear = q.near; this.trees.lastS = -1e9; } this._size(); }
  resize(w, h, dpr = 1) { this.cw = w; this.ch = h; this.dpr = dpr; this._size(); }
  _size() { if (!this.cw) return; const k = this.dpr * this.q.scale * this.dyn, cap = Math.min(1, Math.sqrt(3.2e6 / (this.cw * this.ch * k * k))); const w = Math.max(320, Math.round((this.cw * k * cap) / 2) * 2), h = Math.max(200, Math.round((this.ch * k * cap) / 2) * 2); if (w === this.rw && h === this.rh && this.post.ms === this.post.opt.msaa) return; this.rw = w; this.rh = h; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.post.size(w, h); }
  ground(x, z) { return this.m.height(x, -z); }
  // a view state from the simulation or a recording, plus how much time passed on screen
  frame(vs, dt, { spray = true, ghost = null, hideRider = false, draw = true } = {}) {
    U.uTime.value += dt; const s = -vs.z, m = this.m, cam = this.cam; const w = m.areaWeights(s); const cy = cam.position.y; const seaA = 1 - smooth(1010, 1090, s), dc = (cy - this.seaY); this.inCloud = seaA > 0 ? clamp01(1 - Math.abs(dc + 2) / 26) * seaA * (s > 500 ? 1 : 0) : 0; const under = seaA * smooth(-4, -40, dc); applyEnv(w, Math.max(this.inCloud, under * 0.35)); U.uCloudY.value = s < 1000 && dc > -30 ? this.seaY - 4 : -1e5; if (this.inCloud > 0) U.uCloudY.value -= this.inCloud * 60; 
    U.uRider.value.set(vs.x, vs.y, vs.z); this.nn = this.nn || [0, 1, 0]; m.normal(vs.x, s, 0.4, this.nn); vs.n = (this._n = this._n || new V3()).set(...this.nn); if (vs.air) vs.n.lerp(new V3(0, 1, 0), 0.5).normalize();
    this.rider.visible = !hideRider; if (!hideRider) this.rider.pose(vs, dt); if (ghost) { this.ghost.visible = true; const g = [0, 1, 0]; m.normal(ghost.x, -ghost.z, 0.4, g); ghost.n = new V3(...g); this.ghost.pose(ghost, dt); const gd = Math.hypot(ghost.x - vs.x, ghost.z - vs.z); this.ghost.mat.uniforms.uGhost.value = 0.75 * smooth(1.2, 4, gd); } else this.ghost.visible = false;
    if (spray && dt > 0) this._effects(vs, dt); this.trail.update(vs.x, vs.z); if (!draw) { this.spray.flush(); return; }
    this.terrain.update(-cam.position.z > s + 200 || -cam.position.z < s - 200 ? -cam.position.z : s); this.trees.update(s, vs.x); this.sky.update(cam.position, this.seaY, seaA); this.spray.flush(); U.uCam.value.copy(cam.position); if (dt > 0) { const vel = new V3().subVectors(cam.position, this.camPrev).divideScalar(dt); if (vel.length() < 80) this.spray.camV.value.lerp(vel, 0.3); } this.camPrev.copy(cam.position);
    cam.updateMatrixWorld(); const f = new V3(); cam.getWorldDirection(f); f.y = 0; f.normalize(); this.shadows.render(this.shadowScenes.map((q) => [q]), new V3(vs.x, vs.y + 0.7, vs.z), f); this.r.info.reset(); const vp = new V3(vs.x, vs.y + 0.9, vs.z).project(cam); this.post.render(this.scene, cam, { blur: this.blur, vp: new THREE.Vector2(clamp(vp.x * 0.5 + 0.5, 0.2, 0.8), clamp(vp.y * 0.5 + 0.5, 0.2, 0.8)) });
  }
  _effects(vs, dt) {
    const f = this.rider, sp = this.spray, X = f.X, Z = f.Z, n = vs.n; this.spray.plane.value.set(-n.x / n.y, -n.z / n.y, 0, 0); const dir = new V3(Math.sin(vs.psi), 0, -Math.cos(vs.psi)); dir.addScaledVector(n, -dir.dot(n)).normalize(); const right = new V3().crossVectors(dir, n).normalize();
    if (!vs.air && !vs.crash && vs.v > 0.8) { const e = Math.abs(vs.edge), sideS = Math.sign(vs.edge) || 1, w = 0.135, bx = right.clone().multiplyScalar(sideS * w * Math.min(1, e * 2)); const p = f.P.clone().add(bx); const slide = Math.abs(Math.sin(vs.yaw - vs.psi)); if (this.lastCut) { const L = this.lastCut, d = Math.hypot(p.x - L.x, p.z - L.z); if (d > 0.05 && d < 4) { const hw = (0.145 - 0.085 * Math.min(1, e * 1.4)) + slide * 0.6; this.trail.stroke(L.x, L.z, p.x, p.z, hw, clamp(0.34 + e * 0.75 + (vs.landT < 0.2 ? vs.landHit * 0.5 : 0), 0, 1), clamp(0.25 + e * 0.9 + slide * 0.4, 0, 1), -sideS); this.lastCut = p; } else if (d >= 4) this.lastCut = p; } else this.lastCut = p;
      const load = vs.load + (vs.v > 6 ? 0.05 : 0) + slide * vs.v * 0.05; if (load > 0.03) { const out = right.clone().multiplyScalar(-sideS); if (vs.brake) out.copy(dir); const c = f.P.clone().addScaledVector(n, 0.0); sp.carve({ x: c.x, y: c.y - 0.03, z: c.z, fx: dir.x, fy: dir.y, fz: dir.z, sx: out.x, sy: out.y, sz: out.z, v: vs.v, load, half: 0.72, edge: -0.10 }, dt); } } else this.lastCut = null;
    if (vs.land) { sp.burst(vs.x, vs.y, vs.z, 0.35 + vs.landHit * 0.9, dir.x * vs.v, dir.z * vs.v); const p = f.P; this.trail.stroke(p.x - X.x * 0.7, p.z - X.z * 0.7, p.x + X.x * 0.7, p.z + X.z * 0.7, 0.2 + vs.landHit * 0.15, 0.9, 1, 1); }
    if (vs.crash) { this._cr = (this._cr || 0) + dt; if (vs.crashT < 0.05 && !this._cb) { sp.burst(vs.x, vs.y, vs.z, 1.35, dir.x * vs.v, dir.z * vs.v, 0.6); this._cb = true; } if (this._cr > 0.07 && vs.v > 1.5) { this._cr = 0; sp.burst(vs.x, vs.y, vs.z, 0.32, dir.x * vs.v, dir.z * vs.v); this.trail.stroke(vs.x, vs.z, vs.x + dir.x, vs.z + dir.z, 0.42, 0.7, 1, 1); } f.mat.uniforms.uSnowy.value = Math.min(0.8, f.mat.uniforms.uSnowy.value + dt * 0.9); } else { this._cb = false; f.mat.uniforms.uSnowy.value = damp(f.mat.uniforms.uSnowy.value, 0.14, 0.12, dt); }
    void Z; this._dr = (this._dr || 0) + dt; const a = U.uArea.value, k = a.y * 1 + a.z * 0.7 + a.x * 0.3; if (this._dr > 0.16 && k > 0.2) { this._dr = 0; const d = 8 + Math.random() * 40, sx = (Math.random() - 0.5) * 34, x = vs.x + dir.x * d + right.x * sx, z = vs.z + dir.z * d + right.z * sx; sp.drift(x, this.ground(x, z), z, k); }
    this._sm = (this._sm || 0) + dt; if (this._sm > 0.18 && -vs.z > 3250) { this._sm = 0; for (const q of this.props.smoke) sp.puffs.put(q.x, q.y, q.z, U.uTime.value, 0.5, 2.2, 0.3, 4.5, 0.5, Math.random(), q.y - 9, 1); }
  }
  shake(o) { this.trees.mat.uniforms.uShake.value.set(o.x, o.y, -o.s, 1); } 
  clearSnow() { this.trail.clear(); this.spray.clear(); this.lastCut = null; this.rider.mat.uniforms.uSnowy.value = 0.12; for (const r of this.rider.rib) r.first = true; }
  // warm every shader so the first seconds of a run never stall
  async warm() { if (this.r.compileAsync) { try { await this.r.compileAsync(this.scene, this.cam); } catch { /* older drivers compile on demand */ } } }
}
export { DEG };
