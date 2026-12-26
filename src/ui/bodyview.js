// Draws the player: the small tile during a ride and the large picture during setup.
import { body } from '../track/features.js'; import { clamp } from '../util.js';
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [24, 26], [25, 27], [26, 28]];
const seen = (p) => (p.visibility ?? 1) > 0.4;
function stick(x, lm, map, w, color) { x.strokeStyle = color; x.fillStyle = color; x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); for (const [a, b] of BONES) if (seen(lm[a]) && seen(lm[b])) { x.moveTo(...map(lm[a])); x.lineTo(...map(lm[b])); } x.stroke(); }
export class Tile {
  constructor(cv) { this.cv = cv; this.x = cv.getContext('2d'); this.c = null; }
  draw(stream, mode) {
    const { x, cv } = this, W = cv.width, H = cv.height, v = stream.video, vw = v.videoWidth || 640, vh = v.videoHeight || 480, lm = stream.landmarks; let cx = 0.5, cy = 0.5, h = 1; if (lm) { const b = body(lm, vw / vh); cx = 1 - b.H.x / (vw / vh); cy = b.H.y - b.torso * 0.35; h = clamp(b.torso * 3.6, 0.45, 1); } if (!this.c) this.c = { cx, cy, h }; const c = this.c; c.cx += (cx - c.cx) * 0.05; c.cy += (cy - c.cy) * 0.05; c.h += (h - c.h) * 0.05;
    const sh = c.h * vh, sw = Math.min(vw, sh * W / H), sx = clamp(c.cx * vw - sw / 2, 0, vw - sw), sy = clamp(c.cy * vh - sh / 2, 0, vh - sh); if (mode === 'video') { x.save(); x.translate(W, 0); x.scale(-1, 1); x.drawImage(v, sx, sy, sw, sh, 0, 0, W, H); x.restore(); } else { x.fillStyle = '#22304a'; x.fillRect(0, 0, W, H); }
    if (lm) { const map = (p) => [W - ((p.x * vw - sx) / sw) * W, ((p.y * vh - sy) / sh) * H]; if (mode === 'video') { x.globalAlpha = 0.75; stick(x, lm, map, 4, '#f7eedd'); x.globalAlpha = 1; } else { stick(x, lm, map, 13, '#f7eedd'); const n = map(lm[0]); x.beginPath(); x.arc(n[0], n[1] - 6, 24, 0, 7); x.fill(); } }
  }
}
// target poses in torso lengths from the hips: x toward the way the player faces, y down
const POSE = {
  stand: { sh: [0, -1], hd: [0.1, -1.55], kn: [[0.12, 0.85], [-0.02, 0.85]], ft: [[0, 1.7], [-0.1, 1.7]], el: [0.02, -0.42], wr: [0.14, 0.02] }, toe: { sh: [0.46, -0.88], hd: [0.76, -1.34], kn: [[0.14, 0.85], [0, 0.85]], ft: [[-0.08, 1.7], [-0.18, 1.7]], el: [0.5, -0.32], wr: [0.62, 0.1] }, heel: { sh: [-0.36, -0.93], hd: [-0.42, -1.46], kn: [[0.24, 0.8], [0.1, 0.8]], ft: [[0.12, 1.62], [0.02, 1.62]], el: [-0.12, -0.45], wr: [0.26, -0.3] }, tuck: { sh: [0.62, -0.72], hd: [1.02, -1.0], kn: [[0.62, 0.32], [0.5, 0.36]], ft: [[0.02, 1.02], [-0.08, 1.02]], el: [0.62, -0.12], wr: [0.98, -0.04] },
  hunch: { sh: [0.16, -0.84], hd: [0.42, -1.24], kn: [], ft: [], el: [0.24, -0.32], wr: [0.42, 0.04] },
};
export class SetupView {
  constructor(cv) { this.cv = cv; this.x = cv.getContext('2d'); this.o = document.createElement('canvas'); this.o.width = cv.width; this.o.height = cv.height; this.p = null; }
  draw(stream, cal, t) {
    const { x, cv } = this, W = cv.width, H = cv.height, v = stream.video, vw = v.videoWidth || 640, vh = v.videoHeight || 480, k = Math.max(W / vw, H / vh), dw = vw * k, dh = vh * k, ox = (W - dw) / 2, oy = (H - dh) / 2; x.fillStyle = '#1a2742'; x.fillRect(0, 0, W, H); if (vw) { x.save(); x.translate(W, 0); x.scale(-1, 1); x.filter = 'saturate(.75) brightness(.86)'; try { x.drawImage(v, ox, oy, dw, dh); } catch { /* no frame yet */ } x.restore(); } x.filter = 'none'; const lm = stream.landmarks, map = (p) => [W - (p.x * dw + ox), p.y * dh + oy], px = (bx, by) => [bx * dh + (W - dw) / 2, by * dh + oy];
    if (!cal || !cal.step) return; const s = cal.step, prog = clamp(cal.hold / (cal.need || 0.6), 0, 1);
    if (s.id === 'frame') { const w = W * 0.42, h = H * 0.93; x.lineWidth = 6; x.setLineDash([26, 18]); x.strokeStyle = cal.tip ? '#ff9a2e' : '#f7eedd'; x.beginPath(); x.roundRect((W - w) / 2, (H - h) / 2, w, h, 40); x.stroke(); x.setLineDash([]); }
    else { const c = cal.c, L = c.L || 0.28, face = s.id === 'stand' ? (cal.b && cal.b.nose.x < cal.b.S.x ? -1 : 1) : c.face; let key = s.id, f = face; if (cal.seated) { key = 'stand'; } let hx = c.hx, hy = c.hy; if (s.id === 'stand' && cal.b) { hx = cal.b.H.x; hy = cal.b.H.y; this.L = cal.b.torso; } const T = (s.id === 'stand' ? this.L || L : L) * dh, lift = s.id === 'tuck' && !cal.seated ? T * 0.62 : 0; let P = POSE[key]; if (cal.seated && s.id !== 'stand') { P = s.id === 'tuck' ? POSE.hunch : POSE.toe; f = s.id === 'heel' ? -1 : 1; } this._sil(P, px(hx, hy), T, f, lift, cal.seated, prog); }
    if (lm) { x.globalAlpha = 0.9; stick(x, lm, map, 5, '#57c2b4'); x.globalAlpha = 1; }
    const R = 46, X = W - 84, Y = 84; x.lineWidth = 13; x.lineCap = 'round'; x.strokeStyle = 'rgba(247,238,221,.35)'; x.beginPath(); x.arc(X, Y, R, 0, 7); x.stroke(); if (prog > 0) { x.strokeStyle = '#ff9a2e'; x.beginPath(); x.arc(X, Y, R, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2); x.stroke(); } if (cal.flash > 0) { x.fillStyle = `rgba(87,194,180,${cal.flash * 0.35})`; x.fillRect(0, 0, W, H); } void t;
  }
  _sil(P, [X, Y], T, f, lift, seated, prog) { const { o } = this, c = o.getContext('2d'), q = ([a, b]) => [X + a * T * f, Y + b * T + lift]; const limbs = (g, col) => { c.strokeStyle = col; c.fillStyle = col; c.lineCap = 'round'; c.lineJoin = 'round'; const l = (w, ...p) => { c.lineWidth = w * T + g; c.beginPath(); c.moveTo(...q(p[0])); for (const r of p.slice(1)) c.lineTo(...q(r)); c.stroke(); }; if (!seated) P.kn.forEach((k, i) => l(0.26, [0, 0], k, P.ft[i], [P.ft[i][0] + 0.2, P.ft[i][1] + 0.03])); l(0.46, [0, -0.08], P.sh); l(0.19, [P.sh[0], P.sh[1] + 0.08], P.el, P.wr); l(0.16, P.sh, P.hd); const h = q(P.hd); c.beginPath(); c.arc(h[0], h[1], 0.27 * T + g / 2, 0, 7); c.fill(); }; c.clearRect(0, 0, o.width, o.height); limbs(12, prog > 0 ? '#ff9a2e' : '#f7eedd'); c.globalCompositeOperation = 'destination-out'; limbs(0, '#000'); c.globalCompositeOperation = 'source-over'; this.x.globalAlpha = 0.95; this.x.drawImage(o, 0, 0); this.x.globalAlpha = 1; }
}
