// Landmarks in, plain numbers out. Pure functions, so recorded pose files can test them.
// Coordinates: x is mirrored once here so + is always screen right; both axes are in image heights; y points down.
import { TRACK } from '../config.js'; import { clamp, DEG } from '../util.js';
export const LM = { nose: 0, shL: 11, shR: 12, elL: 13, elR: 14, wrL: 15, wrR: 16, hipL: 23, hipR: 24, knL: 25, knR: 26 };
const vis = (p) => (p.visibility === undefined ? 1 : p.visibility);
export function body(lm, aspect) {
  const P = (i) => ({ x: (1 - lm[i].x) * aspect, y: lm[i].y, w: vis(lm[i]) }), mid = (a, b) => { const w = a.w + b.w + 1e-6; return { x: (a.x * a.w + b.x * b.w) / w, y: (a.y * a.w + b.y * b.w) / w, w: Math.max(a.w, b.w) }; };
  const S = mid(P(11), P(12)), H = mid(P(23), P(24)); return { S, H, nose: P(0), L: { wr: P(15), el: P(13), sh: P(11) }, R: { wr: P(16), el: P(14), sh: P(12) }, conf: Math.min(1, S.w * 0.5 + H.w * 0.5), torso: Math.hypot(S.x - H.x, S.y - H.y), kneeSeen: Math.max(vis(lm[25]), vis(lm[26])) > 0.5 && Math.min(lm[25].y, lm[26].y) < 1 };
}
export const torsoAngle = (b) => Math.atan2(b.S.x - b.H.x, b.H.y - b.S.y);
// default calibration: used by tests and as a safe fallback
export const defaultCal = () => ({ hx: 0.6, hy: 0.6, th0: 0, L: 0.28, sy: 0.32, face: 1, thMax: { pos: 26 * DEG, neg: 22 * DEG }, dMax: { pos: 0.35, neg: 0.35 }, cTuck: 0.8, thTuck: 0, seated: false });
// Seated crouch: rounding the back brings the shoulders closer to the hips and the head closer to the shoulders.
// Both are measured as distances, so a sideways lean does not count.
export const neck = (b, c) => Math.hypot(b.nose.x - b.S.x, b.nose.y - b.S.y) / c.L;
export function hunch(b, c) { const s = 1 - Math.hypot(b.S.x - c.hx, b.S.y - c.hy) / c.L; return c.nr && b.nose.w > 0.4 ? s + 0.4 * clamp(c.nr - neck(b, c), 0, 0.3) : s; }
export function features(b, c) {
  const H = c.seated ? { x: c.hx, y: c.hy } : b.H, th = Math.atan2(b.S.x - H.x, H.y - b.S.y) - c.th0, d = c.seated ? 0 : (b.H.x - c.hx) / c.L; const craw = c.seated ? hunch(b, c) : (b.H.y - c.hy) / c.L, cr = clamp(craw / c.cTuck, -0.5, 1); const thc = th - Math.max(cr, 0) * c.thTuck; const s = thc >= 0 ? 'pos' : 'neg', dir = thc >= 0 ? 1 : -1, k = c.dMax[s];
  const lean = clamp(thc / clamp(c.thMax[s], TRACK.leanClampDeg[0] * DEG, TRACK.leanClampDeg[1] * DEG) / TRACK.reach, -2, 2);
  // hips move with the lean for some people and against it for others, so the sideways shift is read the way calibration saw it
  const mix = c.seated || Math.abs(k) < 0.12 ? lean : TRACK.leanWeight * lean + TRACK.shiftWeight * dir * clamp((d * dir) / k, -1, 1);
  const uraw = Math.tanh(TRACK.leanGain * mix); // quick near upright, and still growing at a big lean
  const up = (w) => (b.nose.y - w.wr.y) / c.L, down = (w) => (w.wr.y - H.y) / c.L, reach = (w) => ((w.wr.x - H.x) / c.L) * c.face;
  return { theta: th, thc, d, craw, crouch: cr, uraw, rise: c.seated ? craw * c.L : b.H.y, shrug: Math.hypot(b.S.x - H.x, b.S.y - H.y), handUpL: up(b.L), handUpR: up(b.R), dropL: down(b.L), dropR: down(b.R), reachL: reach(b.L), reachR: reach(b.R), visL: b.L.wr.w, visR: b.R.wr.w, conf: c.seated ? b.S.w : b.conf };
}
export const shape = (u) => { const a = Math.max(Math.abs(u) - TRACK.deadZone, 0) / (1 - TRACK.deadZone); return Math.sign(u) * Math.pow(a, TRACK.curve); };
