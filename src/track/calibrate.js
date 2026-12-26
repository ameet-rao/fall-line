// Five short poses. Each one completes itself when the player holds still.
import { TRACK as T } from '../config.js'; import { clamp, DEG } from '../util.js'; import { body, torsoAngle, defaultCal, hunch, neck } from './features.js';
export const STEPS = [
  { id: 'frame', title: 'Step back so we see your hips' }, { id: 'stand', title: 'Stand sideways, relaxed' }, { id: 'toe', title: 'Lean toward your toes' }, { id: 'heel', title: 'Lean back on your heels' }, { id: 'tuck', title: 'Crouch like you’re going fast' },
];
export const SEATED = [{ id: 'frame', title: 'Sit where we can see your head and chest' }, { id: 'stand', title: 'Sit up, relaxed' }, { id: 'toe', title: 'Lean to your right' }, { id: 'heel', title: 'Lean to your left' }, { id: 'tuck', title: 'Hunch forward a little' }];
// The player decides when each step ends: a raised hand, a key or the button calls next(). Nothing moves on by itself and
// nothing blocks: a step that was never read keeps a sensible default. Each pose is remembered while it is held, so walking
// to the keyboard or lifting a hand afterwards does not spoil it.
const LEAN = 6 * DEG, TIPS = { stand: 'Hold still for a moment', toe: 'A little lean is enough', heel: 'A little lean is enough', tuck: 'Bend your knees a little' };
export class Calibrator {
  constructor(seated = false) { this.seated = seated; this.steps = seated ? SEATED : STEPS; this.i = 0; this.c = { ...defaultCal(), seated }; if (seated) this.c.cTuck = 0.16; this.win = []; this.done = false; this.t = 0; this.since = 0; this.tip = ''; this.flash = 0; this.lum = 1; this.got = {}; this.log = []; this.hold = 0; this.need = T.handHoldS; this.armed = false; this._clear(); }
  _clear() { this.win = []; this.since = 0; this.peak = 0; this.peakD = 0; this.peakTh = 0; this.still = null; this.run = 0; this.now = 0; this.prev = 0; this.ready = false; this.hold = 0; this.tip = ''; }
  get step() { return this.steps[this.i]; }
  next() {
    if (this.done) return; const id = this.step.id; if (id === 'stand') this._stand(); else if (id === 'toe' || id === 'heel') this._lean(id); else if (id === 'tuck') this._tuck();
    this.log.push(`${id} ${this.ready ? 'read' : 'not read'} ${this.since.toFixed(1)}s`); this.i++; this._clear(); this.armed = false; this.flash = 1; if (this.i >= this.steps.length) this.done = true;
  }
  _mean() { const w = this.win, o = {}; for (const k in w[0]) o[k] = w.reduce((a, q) => a + q[k], 0) / w.length; return o; }
  _stand() { const c = this.c, q = this.still || (this.win.length ? this._mean() : null); if (!q) return; c.L = clamp(q.L, 0.1, 0.6); c.sy = q.sy; c.hx = this.seated ? q.x : q.hx; c.hy = this.seated ? c.sy + c.L : q.hy; c.th0 = this.seated ? 0 : q.th; c.face = q.nose >= 0 ? 1 : -1; if (this.seated) c.nr = q.nk / c.L; this.stood = true; }
  _side(id) { const want = this.seated ? (id === 'toe' ? 1 : -1) : id === 'toe' ? this.c.face : -this.c.face; return this.got[want] ? -want : want; }
  _lean(id) { const c = this.c, m = Math.abs(this.peak), side = m > LEAN ? Math.sign(this.peak) : this._side(id), k = side > 0 ? 'pos' : 'neg'; if (m > LEAN) { c.thMax[k] = clamp(m, T.leanClampDeg[0] * DEG, T.leanClampDeg[1] * DEG); c.dMax[k] = clamp(this.peakD * side, -0.8, 0.8); } this.got[side] = true; }
  _tuck() { const c = this.c; if (this.seated) { if (this.peak > 0.04) c.cTuck = clamp(this.peak * 0.85, ...T.hunch); return; } if (this.peak > 0.08) { c.cTuck = clamp(this.peak, 0.35, 1.3); c.thTuck = clamp(this.peakTh, -0.9, 0.9); } }
  // one hand above the head, held: go to the next step. It has to come down again before it counts for another step.
  _hand(b, dt) { const up = (w) => w.w > 0.3 && w.y < b.nose.y - 0.15 * b.torso, on = up(b.L.wr) || up(b.R.wr); if (!on) { this.armed = true; this.hold = Math.max(0, this.hold - dt * 3); } else if (this.armed) this.hold += dt; return this.hold >= this.need; }
  push(lm, aspect, t) {
    if (this.done) return; const gap = this.t ? clamp(t - this.t, 0, 1) : 0, dt = Math.min(0.4, gap); this.t = t; this.since += gap; this.flash = Math.max(0, this.flash - dt * 2); const dark = this.lum < 0.12 ? 'Turn on a light in front of you' : '';
    if (!lm) { this.hold = Math.max(0, this.hold - dt); this.tip = dark || 'Looking for you'; return; }
    const b = (this.b = body(lm, aspect)), id = this.step.id, c = this.c, w = this.win; if (this._hand(b, dt)) { this.next(); return; }
    const lifted = [b.L.wr, b.R.wr].some((h) => h.w > 0.3 && h.y < b.S.y); if (!lifted) { w.push({ t, x: b.S.x, sy: b.S.y, hx: b.H.x, hy: b.H.y, th: torsoAngle(b), L: b.torso, nose: b.nose.x - b.S.x, nk: Math.hypot(b.nose.x - b.S.x, b.nose.y - b.S.y) }); while (w.length > 2 && t - w[0].t > 0.5) w.shift(); } // a raised arm lifts the shoulder, so those frames are not used
    const range = (k) => Math.max(...w.map((q) => q[k])) - Math.min(...w.map((q) => q[k])), near = !this.stood || Math.abs(b.torso / c.L - 1) < 0.45; // near: still standing where the setup began
    this.tip = '';
    if (id === 'frame') { const inX = b.S.x > 0.08 * aspect && b.S.x < 0.92 * aspect; this.ready = b.S.w > 0.3 && inX && (this.seated || b.H.y < 1); if (!this.ready) this.tip = dark || (!inX ? 'Move toward the middle' : b.S.w <= 0.3 ? 'Stand clear of furniture' : 'A little farther back'); }
    else if (!lifted && w.length > 1) {
      if (id === 'stand') { const calm = range('x') < 0.25 * b.torso && range('sy') < 0.2 * b.torso; this.now = calm ? (this.now || 0) + dt : 0; if (calm && this.now > 0.4 && this.now > this.run) { this.run = this.now; this.still = this._mean(); this.ready = true; } }
      else if (near) { // the reading counts once it has been held for two pictures, so a single glitch cannot set the range
        let v, extra; if (id === 'tuck') { v = this.seated ? hunch(b, c) : (b.H.y - c.hy) / c.L; extra = torsoAngle(b) - c.th0; } else { const H = this.seated ? { x: c.hx, y: c.hy } : b.H; v = Math.atan2(b.S.x - H.x, H.y - b.S.y) - c.th0; if (Math.abs(v) > LEAN && this.got[v >= 0 ? 1 : -1]) { this.tip = this.ready ? '' : 'Now the other way'; v = 0; } }
        const p = this.prev ?? 0, held = v * p > 0 ? (Math.abs(v) < Math.abs(p) ? v : p) : 0; this.prev = v; if (Math.abs(held) > Math.abs(this.peak) && (id !== 'tuck' || held > 0)) { this.peak = held; this.peakD = (b.H.x - c.hx) / c.L; if (extra !== undefined) this.peakTh = extra; } this.ready = Math.abs(this.peak) > (id !== 'tuck' ? LEAN : this.seated ? 0.05 : 0.12);
      }
    }
    if (this.ready) this.tip = 'Got it. Go on when you’re ready'; else if (!this.tip && this.since > 3) this.tip = id === 'tuck' && this.seated ? 'Round your back and let your shoulders drop' : TIPS[id] || '';
  }
  result() { return this.c; }
}
// Saved profile, new spot: does it still fit where the player is standing now?
export function quickCheck(cal, frames) { const L = frames.reduce((a, b) => a + b.torso, 0) / frames.length, a = frames.reduce((q, b) => ({ hx: q.hx + b.H.x / frames.length, hy: q.hy + b.H.y / frames.length, th: q.th + torsoAngle(b) / frames.length, n: q.n + (b.nose.x - b.S.x) / frames.length }), { hx: 0, hy: 0, th: 0, n: 0 }); if (Math.abs(L / cal.L - 1) > 0.7 || (!cal.seated && Math.abs(a.th) > 0.7)) return null; if (cal.seated) { const sx = frames.reduce((q, b) => q + b.S.x / frames.length, 0), sy = frames.reduce((q, b) => q + b.S.y / frames.length, 0); const q = { ...cal, hx: sx, hy: sy + L, sy, th0: 0, L }; q.nr = frames.reduce((v, b) => v + neck(b, q) / frames.length, 0); return q; } return { ...cal, hx: a.hx, hy: a.hy, th0: a.th, L, face: Math.abs(a.n) > 0.04 * L ? (a.n >= 0 ? 1 : -1) : cal.face }; }
