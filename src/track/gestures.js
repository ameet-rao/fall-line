// Turns a stream of poses into a PlayerIntent. Holds all timing rules from the PRD: pops, grabs, brake, flips, dropouts.
import { TRACK as T } from '../config.js'; import { clamp, clamp01, Spring, DEG } from '../util.js'; import { OneEuro } from './filter.js'; import { body, features, shape } from './features.js'; import { neutralIntent } from '../sim/intent.js';
let popId = 5e6;
export class BodyReader {
  constructor(cal, opts = {}) { this.opts = { oneHand: false, ...opts }; this.setCal(cal); this.listeners = { pop: [] }; this.stats = { frames: 0, low: 0, pops: 0 }; }
  setCal(cal) { this.cal = cal; this.fs = new OneEuro(T.steer.minCutoff, T.steer.beta); this.fc = new OneEuro(4, 2); this.fg = new OneEuro(T.popMinCutoff, 1.2, 6); this.fr = new OneEuro(T.popMinCutoff, 1.2, 6); this.fa = new OneEuro(4, 1.5); this.fb = new OneEuro(4, 1.5); this.u = 0; this.crouch = 0; this.tuck = false; this.tuckT = 0; this.pop = null; this.lastPop = -9; this.lowT = null; this.t = 0; this.lastGood = 0; this.last = null; this.crouchPeak = []; this.grabL = 0; this.grabR = 0; this.grab = null; this.upT = 0; this.bothUp = false; this.conf = 0; this.air = false; this.airStart = -9; this.sp = new Spring(0, 60); this.ready = false; this.arms = { front: 0, back: 0 }; this.f = null; }
  setAir(on, t) { if (on && !this.air) this.airStart = t; this.air = on; }
  push(lm, aspect, t) { // t seconds
    this.stats.frames++; const dt = Math.min(0.1, Math.max(0.001, t - this.t)); this.t = t; if (!lm) { this.stats.low++; this.conf *= 0.5; return; } const b = body(lm, aspect), c = this.cal, f = features(b, c);
    if (this.last && t - this.lastGood < 0.4 && Math.hypot(b.H.x - this.last.x, b.H.y - this.last.y) > 0.9 * c.L && !c.seated) { this.stats.low++; return; } // somebody else, or a glitch
    this.conf = f.conf; if (f.conf < T.minConfidence) { this.stats.low++; return; } this.last = b.H; this.lastGood = t; this.ready = true; this.b = b; this.f = f;
    // steering
    const u = shape(clamp(f.uraw * T.sensitivity, -1, 1)); this.fs.mc = T.steer.minCutoff; this.fs.b = T.steer.beta; const uf = this.fs.push(u, t); this.u = uf; this.du = this.fs.dx;
    // crouch and tuck
    const cr = this.fc.push(f.crouch, t); this.crouch = cr; const tucking = cr > (this.tuck ? T.tuckOff : T.tuckOn); this.tuckT = tucking ? this.tuckT + dt : 0; this.tuck = this.tuckT > T.tuckHoldS;
    // pop: crouched a moment ago, then standing up fast
    this.fr.push(f.rise, t); const rise = -this.fr.dx / c.L; this.rise = rise; this.fg.push(f.shrug, t); const shrug = this.fg.dx / c.L; this.crouchPeak.push([t, f.crouch]); while (this.crouchPeak.length && t - this.crouchPeak[0][0] > T.popWindowS) this.crouchPeak.shift(); const was = Math.max(...this.crouchPeak.map((q) => q[1]));
    if (t - this.lastPop > T.popCooldownS && (c.seated ? shrug > T.shrugRise || (was > T.tuckOn && rise > T.hunchRise && f.crouch < was - 0.3) : was > T.popCrouch && rise > T.popRise && f.crouch < was - 0.1)) { this.lastPop = t; this.stats.pops++; this.pop = { id: ++popId, power: clamp(c.seated ? 0.8 + rise * 0.25 : 0.75 + (rise - T.popRise) * 0.18, 0.75, 1.15) }; for (const l of this.listeners.pop) l(this.pop); }
    // hands
    const both = f.handUpL > 0 && f.handUpR > 0 && f.visL > 0.4 && f.visR > 0.4; this.bothUp = both; this.upT = both ? this.upT + dt : 0; const D = T.grabDrop; this.grabL = f.dropL > D && f.visL > 0.3 ? this.grabL + dt : 0; this.grabR = f.dropR > D && f.visR > 0.3 ? this.grabR + dt : 0; const g = Math.max(this.grabL, this.grabR);
    if (g > T.grabHoldS) { if (!this.grab) { const left = this.grabL >= this.grabR, v = left ? f.visL : f.visR, front = left === (c.face > 0), toe = (left ? f.reachL : f.reachR) > 0; this.grab = this.opts.oneHand ? 'indy' : v < 0.6 ? 'generic' : front ? (toe ? 'mute' : 'melon') : toe ? 'indy' : 'stalefish'; } } else this.grab = null;
    const lift = (w) => clamp((b.H.y - w.wr.y) / c.L - 0.25, -0.6, 1.3), fr = c.face > 0 ? b.L : b.R, bk = c.face > 0 ? b.R : b.L; this.arms = { front: this.fa.push(lift(fr), t), back: this.fb.push(lift(bk), t) };
    // slow re-centring while riding straight, to absorb drift
    if (!this.air && Math.abs(u) < 0.12 && Math.abs(cr) < 0.15) { const k = dt / T.recenterS; c.th0 += f.theta * k; if (c.seated) { c.hy += f.craw * c.L * k; /* settling into the chair is not a crouch */ } else { c.hx += (b.H.x - c.hx) * k; c.hy += (b.H.y - c.hy) * k; } }
  }
  // state: ok | hold | weak | lost
  health(t) { const gap = t - this.lastGood; return gap < 0.2 ? 'ok' : gap < T.holdS ? 'hold' : gap < T.pauseS ? 'weak' : 'lost'; }
  intent(t, dt) {
    const I = neutralIntent('body'), h = this.health(t), gap = t - this.lastGood; let u = this.u + clamp((this.du || 0) * T.predictS, -T.predictMax, T.predictMax); if (h === 'weak' || h === 'lost') u *= clamp01(1 - (gap - T.holdS) / (T.pauseS - T.holdS)); I.steer = clamp(this.sp.step(clamp(u, -1, 1), dt), -1, 1); I.crouch = clamp01(this.crouch); I.tuck = this.tuck ? clamp01(0.5 + (this.crouch - T.tuckOff)) : 0; I.pop = this.pop; I.grab = this.air ? this.grab : null; I.flip = this.air && this.bothUp && t - this.airStart < T.flipWindowS; I.brake = !this.air && this.upT > T.handsUpBrakeS; I.arms = this.arms; I.confidence = h === 'ok' ? this.conf : h === 'hold' ? 0.5 : 0; I.t = t * 1000; return I;
  }
}
// Hands-free menus: raise one hand and it becomes a pointer.
export class HandPointer {
  constructor() { this.fx = new OneEuro(1.4, 1.2); this.fy = new OneEuro(1.4, 1.2); this.on = false; }
  push(lm, aspect, t) { this.on = false; if (!lm) return this; const b = body(lm, aspect); if (b.conf < 0.4) return this; const L = Math.max(0.12, b.torso), w = [b.L, b.R].filter((q) => q.wr.w > 0.4 && q.wr.y < b.S.y + 0.22 * L).sort((p, q) => p.wr.y - q.wr.y)[0]; if (!w) { this.fx.reset(); this.fy.reset(); return this; } this.on = true; this.x = clamp01(this.fx.push(0.5 + (w.wr.x - b.S.x) / (L * 2.6), t)); this.y = clamp01(this.fy.push(0.52 + (w.wr.y - (b.S.y - 0.25 * L)) / (L * 1.7), t)); return this; }
}
void DEG;
