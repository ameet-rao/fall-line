// Chase, speed and air cameras during play; low, front and edge shots for replays.
import * as THREE from 'three';
import { clamp, clamp01, damp, lerp, smooth, wrapPi } from '../util.js';
const V3 = THREE.Vector3;
export class CameraRig {
  constructor(cam, mtn) { this.cam = cam; this.m = mtn; this.pos = new V3(); this.look = new V3(); this.psi = 0; this.back = 4.5; this.up = 1.6; this.fov = 60; this.roll = 0; this.kick = 0; this.first = true; this.calm = false; this.y = 0; }
  cut() { this.first = true; }
  _clear(p, min = 0.55) { const g = this.m.height(p.x, -p.z); if (p.y < g + min) p.y = g + min; for (const o of this.m.near(-p.z)) { const dx = p.x - o.x, dz = p.z + o.s, d = Math.hypot(dx, dz), r = o.type === 'tree' ? Math.min(1.5, o.h * 0.1) : o.r + 0.6; if (d < r && p.y < o.y + (o.h || o.r)) { const k = (r - d) / (d || 1); p.x += dx * k; p.z += dz * k; } } return p; }
  chase(vs, dt) {
    const d = this.first ? 1e3 : dt; const fast = smooth(20, 29, vs.v), air = vs.air ? smooth(0.25, 0.9, vs.airT) * (vs.tAir > 0.8 ? 1 : 0.25) : 0; const course = Math.atan(this.m.centreSlope(-vs.z + 14)); const want = lerp(vs.psi, course, 0.42); this.psi += wrapPi(want - this.psi) * (1 - Math.exp(-(vs.air ? 2.2 : 4.2) * d)); this.back = damp(this.back, lerp(lerp(4.6, 4.2, fast), 7, air), 2.6, d); this.up = damp(this.up, lerp(lerp(1.75, 1.3, fast), 2.5, air), 2.6, d); this.fov = damp(this.fov, this.calm ? 62 : lerp(60, 76, fast) + air * 3, 2.4, d);
    const sx = Math.sin(this.psi), sz = -Math.cos(this.psi); this.y = this.first ? vs.y : damp(this.y, vs.y, vs.air ? 7 : 13, dt); const slope = (this.m.height(vs.x + sx * 8, -vs.z - sz * 8) - this.m.height(vs.x - sx * 3, -vs.z + sz * 3)) / 11; this.sl = this.first ? slope : damp(this.sl, slope, 3.5, dt);
    const side = clamp(-vs.u * 0.35, -0.4, 0.4); this.sd = this.first ? side : damp(this.sd, side, 3, dt); const p = new V3(vs.x - sx * this.back - sz * this.sd, this.y + this.up - this.sl * this.back * 0.92, vs.z - sz * this.back + sx * this.sd); this._clear(p); const l = new V3(vs.x + sx * 6, this.y + 1.05 + this.sl * 6 * 0.86 - air * 0.9, vs.z + sz * 6);
    this.kick = damp(this.kick, 0, 7, dt); if (vs.land) this.kick = vs.landHit; if (!this.calm) { p.y -= this.kick * 0.22; const sh = fast * 0.012 + this.kick * 0.03 + (vs.crash ? 0.05 * clamp01(1 - vs.crashT) : 0), t = performance.now() * 0.001; p.x += Math.sin(t * 31) * sh; p.y += Math.sin(t * 37 + 1) * sh; }
    this.pos.copy(p); this.look.copy(l); this.roll = damp(this.roll, this.calm || vs.air ? 0 : -vs.edge * 0.105, 3.5, d); this.first = false; this._apply();
  }
  shot(kind, vs, t, dt) { // replay cameras
    const f = new V3(Math.sin(vs.psi), 0, -Math.cos(vs.psi)), r = new V3(-f.z, 0, f.x), P = new V3(vs.x, vs.y, vs.z), g = (p) => this._clear(p, 0.22); let p, l, fov = 42;
    if (kind === 'side') { p = P.clone().addScaledVector(r, -4.6 + t * 0.25).addScaledVector(f, 1.6 - t * 0.5); p.y += 0.35 + (vs.air ? -0.2 : 0); l = P.clone().addScaledVector(f, 0.35); l.y += 0.85; fov = 44; }
    else if (kind === 'front') { p = P.clone().addScaledVector(f, 4.4).addScaledVector(r, 1.5 - t * 0.35); p.y = this.m.height(p.x, -p.z) + 0.65; l = P.clone(); l.y += 0.85; fov = 46; }
    else if (kind === 'edge') { const s = Math.sign(vs.edge) || 1; p = P.clone().addScaledVector(f, 1.35).addScaledVector(r, -s * 1.15); p.y = Math.max(vs.y - 0.25, this.m.height(p.x, -p.z)) + 0.36; l = P.clone().addScaledVector(f, 0.1); l.y += 0.12; fov = 38; }
    else if (kind === 'orbit') { const a = t * 0.16 + 2.4; p = P.clone().addScaledVector(f, Math.cos(a) * 4.6).addScaledVector(r, Math.sin(a) * 4.6); p.y += 0.95; l = P.clone(); l.y += 0.85; fov = 44; }
    else { p = P.clone().addScaledVector(f, -5.4).addScaledVector(r, 2.4); p.y += 2.2; l = P.clone().addScaledVector(f, 3); l.y += 0.6; fov = 52; }
    fov *= this.wide || 1; g(p); p.sub(P); l.sub(P); if (this.first || !this.op) { this.op = p.clone(); this.ol = l.clone(); } else { this.op.lerp(p, 1 - Math.exp(-6 * dt)); this.ol.lerp(l, 1 - Math.exp(-9 * dt)); } this.pos.copy(P).add(this.op); this.look.copy(P).add(this.ol); this._clear(this.pos, 0.16); this.fov = this.first ? fov : damp(this.fov, fov, 5, dt); this.roll = damp(this.roll, 0, 4, dt); this.first = false; this._apply();
  }
  _apply() { const c = this.cam; c.position.copy(this.pos); c.up.set(Math.sin(this.roll), Math.cos(this.roll), 0); c.lookAt(this.look); if (Math.abs(c.fov - this.fov) > 0.01) { c.fov = this.fov; c.updateProjectionMatrix(); } }
}
