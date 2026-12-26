// Five short poses. Each one completes itself when the player holds still.
import { TRACK as T } from '../config.js'; import { clamp, DEG } from '../util.js'; import { body, torsoAngle, defaultCal, hunch, neck } from './features.js';
export const STEPS = [
  { id: 'frame', title: 'Step back so we see your hips' }, { id: 'stand', title: 'Stand sideways, relaxed' }, { id: 'toe', title: 'Lean toward your toes' }, { id: 'heel', title: 'Lean back on your heels' }, { id: 'tuck', title: 'Crouch like you’re going fast' },
];
export const SEATED = [{ id: 'frame', title: 'Sit where we can see your head and chest' }, { id: 'stand', title: 'Sit up, relaxed' }, { id: 'toe', title: 'Lean to your right' }, { id: 'heel', title: 'Lean to your left' }, { id: 'tuck', title: 'Hunch forward a little' }];
// Lenient on purpose: a step passes on a rough match, works at any camera speed, and after a few seconds
// takes whatever it has seen, so nobody gets stuck. The ride itself re-centres and adapts afterwards.
const HOLD = 0.3, GIVE_UP = { frame: 3, stand: 3, toe: 7, heel: 7, tuck: 7 };
export class Calibrator {
  constructor(seated = false) { this.seated = seated; this.steps = seated ? SEATED : STEPS; this.i = 0; this.c = { ...defaultCal(), seated }; if (seated) this.c.cTuck = 0.16; this.win = []; this.hold = 0; this.need = HOLD; this.done = false; this.t = 0; this.since = 0; this.tip = ''; this.flash = 0; this.lum = 1; this.got = {}; this.peak = 0; this.log = []; }
  get step() { return this.steps[this.i]; }
  _next(how = 'ok') { this.log.push(`${this.step.id} ${how} ${this.since.toFixed(1)}s`); this.i++; this.win = []; this.hold = 0; this.since = 0; this.peak = 0; this.tip = ''; this.flash = 1; if (this.i >= this.steps.length) this.done = true; }
  // the button on screen, and the time limit: keep what was seen, or a sensible default
  skip(how = 'skipped') { if (this.done) return; const id = this.step.id; if (id === 'stand') { if (this.win.length) this._stand(); } else if (id === 'toe' || id === 'heel') this._lean(this._side(id)); else if (id === 'tuck') this._tuck(); this._next(how); }
  _avg(k) { return this.win.reduce((a, q) => a + q[k], 0) / this.win.length; }
  _stand() { const c = this.c; c.L = clamp(this._avg('L'), 0.1, 0.6); c.sy = this._avg('sy'); c.hx = this.seated ? this._avg('x') : this._avg('hx'); c.hy = this.seated ? c.sy + c.L : this._avg('hy'); c.th0 = this.seated ? 0 : this._avg('th'); c.face = this._avg('nose') >= 0 ? 1 : -1; if (this.seated) c.nr = this._avg('nk') / c.L; }
  _side(id) { const want = this.seated ? (id === 'toe' ? 1 : -1) : id === 'toe' ? this.c.face : -this.c.face; return this.got[want] ? -want : want; }
  _lean(side) { const c = this.c, k = side > 0 ? 'pos' : 'neg', m = Math.abs(this.peak); if (m > 5 * DEG) { c.thMax[k] = clamp(m, T.leanClampDeg[0] * DEG, T.leanClampDeg[1] * DEG); c.dMax[k] = clamp((this.peakD || 0) * side, -0.8, 0.8); } this.got[side] = true; }
  _tuck() { const c = this.c; if (this.seated) { if (this.peak > 0.04) c.cTuck = clamp(this.peak * 0.85, ...T.hunch); return; } if (this.peak > 0.08) { c.cTuck = clamp(this.peak, 0.35, 1.3); c.thTuck = clamp(this.peakTh || 0, -0.9, 0.9); } }
  push(lm, aspect, t) {
    if (this.done) return; const dt = Math.min(0.25, Math.max(0, t - this.t)); this.t = t; this.flash = Math.max(0, this.flash - dt * 2); if (!lm) { this.hold = Math.max(0, this.hold - dt); this.tip = this.lum < 0.12 ? 'Turn on a light in front of you' : 'Step into the picture'; return; }
    this.since += dt; const b = (this.b = body(lm, aspect)), s = this.step, c = this.c, w = this.win; w.push({ t, x: b.S.x, sy: b.S.y, hx: b.H.x, hy: b.H.y, th: torsoAngle(b), L: b.torso, nose: b.nose.x - b.S.x, nk: Math.hypot(b.nose.x - b.S.x, b.nose.y - b.S.y) }); while (w.length > 2 && t - w[0].t > 0.5) w.shift(); this.tip = ''; let ok = false;
    const range = (k) => Math.max(...w.map((q) => q[k])) - Math.min(...w.map((q) => q[k]));
    if (s.id === 'frame') { const inX = b.S.x > 0.08 * aspect && b.S.x < 0.92 * aspect; ok = b.S.w > 0.3 && inX && (this.seated || b.H.y < 1); if (!ok) this.tip = this.lum < 0.12 ? 'Turn on a light in front of you' : !inX ? 'Move toward the middle' : b.S.w <= 0.3 ? 'Stand clear of furniture' : 'A little farther back'; }
    else if (s.id === 'stand') { ok = w.length > 1 && range('x') < 0.4 * b.torso && range('sy') < 0.35 * b.torso; }
    else if (s.id === 'toe' || s.id === 'heel') { const H = this.seated ? { x: c.hx, y: c.hy } : b.H, th = Math.atan2(b.S.x - H.x, H.y - b.S.y) - c.th0, side = th >= 0 ? 1 : -1, min = (s.id === 'heel' ? 5 : 7) * DEG; this.lean = th; this.want = this._side(s.id); if (Math.abs(th) > min && this.got[side]) this.tip = 'Now the other way'; else { ok = Math.abs(th) > min; if (ok && Math.abs(th) > Math.abs(this.peak) + 2.5 * DEG) this.hold = Math.max(0, this.hold - dt); /* still going further: wait for the end of the lean */ if (ok && Math.abs(th) > Math.abs(this.peak)) { this.peak = th; this.peakD = (b.H.x - c.hx) / c.L; } if (!ok && this.since > 3) this.tip = 'A little lean is enough'; } if (ok && this.hold + dt >= HOLD) { this._lean(side); this._next(); return; } }
    else if (s.id === 'tuck') { const cr = this.seated ? hunch(b, c) : (b.H.y - c.hy) / c.L; ok = cr > (this.seated ? 0.05 : 0.12); if (cr > this.peak + (this.seated ? 0.02 : 0.06)) this.hold = Math.max(0, this.hold - dt); if (cr > this.peak) { this.peak = cr; this.peakTh = torsoAngle(b) - c.th0; } if (!ok && this.since > 3) this.tip = this.seated ? 'Round your back and let your shoulders drop' : 'Bend your knees a little'; if (ok && this.hold + dt >= HOLD + 0.15) { this._tuck(); this._next(); return; } this.need = HOLD + 0.15; }
    this.hold = ok ? this.hold + dt : Math.max(0, this.hold - dt * 0.5); if (s.id !== 'tuck' && this.hold >= HOLD) { if (s.id === 'stand') this._stand(); if (s.id === 'frame' || s.id === 'stand') { this._next(); return; } }
    if (this.since > GIVE_UP[s.id]) this.skip('timed out');
  }
  result() { return this.c; }
}
// Two-second stand: does the saved profile still fit where the player is standing now?
export function quickCheck(cal, frames) { const L = frames.reduce((a, b) => a + b.torso, 0) / frames.length, a = frames.reduce((q, b) => ({ hx: q.hx + b.H.x / frames.length, hy: q.hy + b.H.y / frames.length, th: q.th + torsoAngle(b) / frames.length, n: q.n + (b.nose.x - b.S.x) / frames.length }), { hx: 0, hy: 0, th: 0, n: 0 }); if (Math.abs(L / cal.L - 1) > 0.7 || (!cal.seated && Math.abs(a.th) > 0.7)) return null; if (cal.seated) { const sx = frames.reduce((q, b) => q + b.S.x / frames.length, 0), sy = frames.reduce((q, b) => q + b.S.y / frames.length, 0); const q = { ...cal, hx: sx, hy: sy + L, sy, th0: 0, L }; q.nr = frames.reduce((v, b) => v + neck(b, q) / frames.length, 0); return q; } return { ...cal, hx: a.hx, hy: a.hy, th0: a.th, L, face: Math.abs(a.n) > 0.04 * L ? (a.n >= 0 ? 1 : -1) : cal.face }; }
