// A rider that plays by itself. Used behind the title screen, in the lesson demo and by the tests.
import { neutralIntent } from './intent.js';
import { clamp, wrapPi, smooth } from '../util.js';
export class Bot {
  constructor(mtn, { spin = 2, grab = true, carve = 0.75, seed = 1, flips = false } = {}) { this.m = mtn; this.o = { spin, grab, carve, flips }; this.id = 1e6; this.t = 0; this.phase = 1; this.n = seed; this.steer = 0; this.popFor = null; }
  intent(r, dt) {
    const I = neutralIntent('bot'), m = this.m; this.t += dt; const lat = r.x - m.centre(r.s), look = Math.max(10, r.v * 0.8);
    const k = m.kickers.find((q) => r.s < q.s + 1 && r.s > q.s - 70);
    let goal = k ? k.off * 0.9 : r.s > 2740 ? m.line(r.s + look) : 0;
    const course = Math.atan(m.centreSlope(r.s + look * 0.5)); let want;
    if (k) want = course + clamp((goal - lat) / 22, -0.5, 0.5);
    else { if (Math.sign(this.phase) * (wrapPi(r.psi - course)) > 0.42) this.phase = -this.phase; const edge = Math.abs(lat - goal) > 6; if (edge) this.phase = -Math.sign(lat - goal); want = course + (r.s > 2740 ? clamp((goal - lat) / 14, -0.6, 0.6) : this.phase * 0.55); }
    let st = clamp(wrapPi(want - r.psi) * (k ? 3.2 : 4), -1, 1) * (k ? 0.9 : this.o.carve);
    for (const o of m.near(r.s + 14)) { const ds = o.s - r.s; if (ds < 0.5 || ds > 26) continue; const pass = r.x + Math.tan(r.psi) * ds, d = o.x - pass; if (Math.abs(d) < o.r + 1.5) st = -(Math.sign(d) || 1) * 0.95; }
    if (r.air) { this.popFor = null; const need = this.plan ?? 0, left = need * Math.PI - Math.abs(r.spin); st = left > 0.5 ? this.dir * Math.min(1, 0.35 + left) : 0; if (r.airT > 0.2 && r.tAir - r.airT > 0.3 && this.o.grab && r.tAir > 0.9) I.grab = ['indy', 'melon', 'mute', 'stalefish'][this.n % 4]; if (this.flipNow && r.airT < 0.2) I.flip = true; I.crouch = r.tAir - r.airT < 0.3 ? 1 : 0.25; }
    else if (k) { const d = k.s - r.s; if (d < r.v * 1.1) { I.crouch = 1; I.tuck = 1; } if (d < r.v * 0.045 + 0.3 && this.popFor !== k.s) { this.popFor = k.s; I.pop = { id: ++this.id, power: 1 }; this.lastPop = I.pop; this.n++; this.dir = this.n % 2 ? 1 : -1; this.plan = this.o.spin ? (k.size === 'small' ? Math.min(1, this.o.spin) : k.size === 'medium' ? Math.min(2, this.o.spin) : Math.min(3, this.o.spin)) : 0; this.flipNow = this.o.flips && k.size !== 'small' && this.n % 3 === 0; if (this.flipNow) this.plan = 0; } }
    else { I.tuck = Math.abs(st) < 0.3 ? 0.6 : 0; I.crouch = Math.max(I.tuck, 0.15 + Math.abs(st) * 0.3); }
    this.steer += clamp(st - this.steer, -dt * 6, dt * 6); I.steer = this.steer; if (!I.pop && this.lastPop) I.pop = this.lastPop; return I;
  }
}
