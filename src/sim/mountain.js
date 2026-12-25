// The mountain: one deterministic height function plus everything placed on it.
// Pure math, shared by physics (main thread) and the chunk mesher (worker).
// s is distance down the course in meters, world z = -s, x is right, u = x - centre(s).
import { Noise2, rng, clamp, clamp01, lerp, smooth, window01, DEG } from '../util.js';

const S0 = -400, S1 = 5200;
// slope in degrees at control points along s
const SLOPES = [[-400, 6], [-40, 7], [-8, 13], [6, 24], [70, 22], [120, 13.5], [500, 13], [880, 14], [1000, 13], [1700, 13.2], [1850, 16], [2100, 15.5], [2650, 16.5], [2760, 13.5], [3300, 13], [3560, 12], [3640, 7], [3760, 3], [3900, 2.5], [4300, 5], [5200, 6]];

export const KICKERS = [ // lip position, lip angle above horizontal, ramp length, half width, landing slope, side offset
  { s: 330, lip: 3, len: 9, hw: 9, land: 16, off: 0, size: 'small' },
  { s: 540, lip: 4, len: 10, hw: 8, land: 16.5, off: -2, size: 'small' },
  { s: 745, lip: 5, len: 10, hw: 8, land: 17, off: 2, size: 'small' },
  { s: 1070, lip: 8, len: 13, hw: 8, land: 18, off: 0, size: 'medium' },
  { s: 1275, lip: 8, len: 13, hw: 8, land: 18, off: 4, size: 'medium' },
  { s: 1480, lip: 8.5, len: 14, hw: 8, land: 18.5, off: -4, size: 'medium' },
  { s: 1690, lip: 9, len: 14, hw: 8.5, land: 19, off: 0, size: 'medium' },
  { s: 1935, lip: 11, len: 16, hw: 8.5, land: 21, off: 0, size: 'big' },
  { s: 2420, lip: 12, len: 17, hw: 8.5, land: 22, off: 0, size: 'big' },
  { s: 2620, lip: 9, len: 14, hw: 8, land: 20, off: 0, size: 'medium' },
  { s: 2850, lip: 6, len: 11, hw: 7.5, land: 17, off: 0, size: 'small' },
  { s: 3040, lip: 8, len: 13, hw: 7.5, land: 18, off: 0, size: 'medium' },
  { s: 3225, lip: 8, len: 13, hw: 7.5, land: 18, off: 0, size: 'medium' },
  { s: 3425, lip: 14, len: 19, hw: 8.5, land: 22, off: 0, size: 'big' },
];
export const PIPE = { from: 2085, to: 2300 };
export const FINISH_S = 3600;

const blendArea = (s) => { // soft weights of the four areas
  const a = smooth(840, 960, s), b = smooth(1740, 1860, s), c = smooth(2640, 2760, s);
  return [1 - a, a * (1 - b), b * (1 - c), c];
};
const mix4 = (w, a, b, c, d) => w[0] * a + w[1] * b + w[2] * c + w[3] * d;

export class Mountain {
  constructor(seed = 1) {
    this.seed = seed; this.n = new Noise2(seed); this.n2 = new Noise2(seed + 77);
    const r = rng(seed + 5); this.ph = [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28];
    this.kickers = KICKERS.map((k) => ({ ...k }));
    this._tables(); this._place();
  }

  // ---- profile tables, 1 m steps -------------------------------------------------
  _tables() {
    const N = S1 - S0 + 1; this.N = N;
    this.tBase = new Float64Array(N); this.tC = new Float64Array(N); this.tW = new Float64Array(N);
    this.tSmooth = new Float64Array(N); // how calm the ground is (jump lines are groomed)
    this.tA = [0, 1, 2, 3].map(() => new Float64Array(N));
    let h = 0, j = 0; const slope = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const s = S0 + i; while (j < SLOPES.length - 2 && s > SLOPES[j + 1][0]) j++;
      const [a, da] = SLOPES[j], [b, db] = SLOPES[j + 1]; slope[i] = Math.tan(lerp(da, db, smooth(a, b, s)) * DEG);
    }
    let calm;
    for (const k of this.kickers) { // steeper landings, then a gentle give-back so the average holds
      const reach = k.size === 'big' ? 78 : k.size === 'medium' ? 58 : 42;
      let extra = 0;
      for (let s = k.s + 5; s < k.s + reach + 14; s++) { const w = window01(k.s + 12, k.s + reach, 8, s), i = s - S0; const add = Math.max(0, Math.tan(k.land * DEG) - slope[i]) * w; slope[i] += add; extra += add; }
      const back = 70; for (let s = k.s + reach + 14; s < k.s + reach + 14 + back; s++) { const w = Math.sin(((s - k.s - reach - 14) / back) * Math.PI); slope[s - S0] -= (extra / back) * w * 1.15; }
    }
    const i0 = -S0;
    for (let i = 0; i < N; i++) {
      const s = S0 + i; h -= slope[i];
      calm = 0; for (const k of this.kickers) calm = Math.max(calm, window01(k.s - 45, k.s + (k.size === 'big' ? 95 : 70), 18, s));
      this.tSmooth[i] = calm;
      const w = blendArea(s); for (let q = 0; q < 4; q++) this.tA[q][i] = w[q];
      const rolling = (1 - calm) * smooth(110, 190, s) * (1 - smooth(3480, 3560, s));
      const roll = mix4(w, 0.75, 0.55, 0.4, 0.7) * Math.sin(s / 7.4 + this.ph[0]) * rolling + 0.5 * rolling * Math.sin(s / 13.1 + this.ph[1]);
      this.tBase[i] = h + roll;
      const env = smooth(60, 260, s) * (1 - smooth(3380, 3560, s));
      const straight = 1 - 0.0 * calm;
      this.tC[i] = env * straight * (20 * Math.sin(s / 92 + this.ph[2]) + 26 * Math.sin(s / 171 + this.ph[3]));
      this.tW[i] = mix4(w, 15, 24, 15, 21) * (1 + 0.12 * Math.sin(s / 60 + 1)) + 20 * smooth(3540, 3660, s);
    }
    const y0 = this.tBase[i0]; for (let i = 0; i < N; i++) this.tBase[i] -= y0;
    this.slopeT = slope;
  }
  _t(t, s) { // smooth (Catmull-Rom) lookup so slopes are continuous
    let f = s - S0; if (f < 1) f = 1; else if (f > this.N - 3) f = this.N - 3.001;
    const i = f | 0, q = f - i, a = t[i - 1], b = t[i], c = t[i + 1], d = t[i + 2];
    return b + 0.5 * q * (c - a + q * (2 * a - 5 * b + 4 * c - d + q * (3 * (b - c) + d - a)));
  }
  _l(t, s) { let f = clamp(s - S0, 0, this.N - 2); const i = f | 0; return t[i] + (t[i + 1] - t[i]) * (f - i); }
  centre(s) { return this._t(this.tC, s); }
  centreSlope(s) { return (this._t(this.tC, s + 1) - this._t(this.tC, s - 1)) * 0.5; }
  halfWidth(s) { return this._l(this.tW, s); }
  areaWeights(s) { return this.tA.map((t) => this._l(t, s)); }
  areaIndex(s) { return clamp(Math.floor(s / 900), 0, 3); }

  kickerExtra(u, s) {
    let y = 0;
    for (const k of this.kickers) {
      const d = s - k.s; if (d < -k.len - 1 || d > 7) continue;
      const lat = 1 - smooth(k.hw - 0.4, k.hw + 2.4, Math.abs(u - k.off)); if (lat <= 0) continue;
      const g = Math.tan(k.lip * DEG) + this.slopeT[k.s - S0], top = g * k.len / 2;
      let q; if (d <= 0) { const t = clamp01((d + k.len) / k.len); q = top * t * t; } else q = top * (1 - smooth(0, 5.5, d));
      y += q * lat;
    }
    return y;
  }

  height(x, s) {
    const c = this._t(this.tC, s), u = x - c, au = Math.abs(u), w = this._l(this.tW, s), n = this.n;
    const a0 = this._l(this.tA[0], s), a1 = this._l(this.tA[1], s), a2 = this._l(this.tA[2], s), a3 = this._l(this.tA[3], s);
    let y = this._t(this.tBase, s);
    const calm = this._l(this.tSmooth, s) * (1 - smooth(9, 15, au)), v = Math.max(0, au - w), right = u > 0;
    // bowl: the run is very slightly dished so gravity helps you stay in it
    y += 0.0022 * (au < w ? u * u : w * w + (au - w) * 2 * w) * (1 - a1 * 0.4);
    // half-pipe
    if (s > PIPE.from - 60 && s < PIPE.to + 60) { const p = window01(PIPE.from, PIPE.to, 45, s); if (p > 0) { const t = clamp01((au - 4) / 11); y += p * (6.2 * t * t * (1.6 - 0.6 * t) - 0.8); } }
    // sides
    if (v > 0) {
      const R = right ? a0 * 0.55 + a1 * -0.42 + a2 * 0.8 + a3 * 0.16 : a0 * 0.55 + a1 * 0.5 + a2 * 0.8 + a3 * (0.3 - 0.2 * smooth(3330, 3480, s));
      let rise = (v * v) / (v + 14); if (rise > 90) rise = 90 + (rise - 90) * 0.45;
      y += R * rise;
      if (right && a1 > 0) { const b = (v - 7) / 5; y += a1 * 2.6 * Math.exp(-b * b); } // wind lip before the drop-off
      const far = smooth(4, 90, v), amp = a0 * 16 + a1 * 14 + a2 * 26 + a3 * 15;
      y += far * amp * n.fbm(x / 130 + 3.1, s / 130, 4) * 1.4;
      if (a2 > 0.01) { const cr = smooth(6, 48, v); y += a2 * cr * (58 * n.ridged(x / 105 + 9, s / 88, 5) - 22); }
      if (a1 > 0.01 && !right) y += a1 * smooth(25, 140, v) * 34 * n.ridged(x / 190 + 2, s / 230, 3);
      if (a0 > 0.01) y += a0 * smooth(20, 80, v) * 18 * n.ridged(x / 80, s / 80, 3);
    }
    // small shapes on the run itself
    const q = 1 - calm * 0.92;
    y += q * (0.3 * n.get(x / 17, s / 21 + 40) + 0.55 * this.n2.get(x / 46, s / 52) + 0.05 * n.get(x / 4.1, s / 5.3)) ;
    // wind waves on Sun Ridge
    if (a1 > 0.01) { const f = s * 0.32 + u * 0.12 + 1.8 * n.get(x / 19, s / 26); y += a1 * q * 0.085 * (1 - Math.abs(Math.sin(f))) * (0.6 + 0.6 * n.get(x / 31 + 7, s / 31)); }
    if (au < 14) y += this.kickerExtra(u, s);
    return y;
  }
  normal(x, s, e = 0.35, out = [0, 1, 0]) { // world space, z = -s
    const hx = (this.height(x + e, s) - this.height(x - e, s)) / (2 * e), hs = (this.height(x, s + e) - this.height(x, s - e)) / (2 * e);
    const l = 1 / Math.hypot(hx, 1, hs); out[0] = -hx * l; out[1] = l; out[2] = hs * l; return out;
  }

  // ---- placed things --------------------------------------------------------------
  _clear(u, s, pad = 0) { // jump approaches and landings stay open
    for (const k of this.kickers) { const L = k.size === 'big' ? 120 : 90; if (s > k.s - 65 && s < k.s + L && Math.abs(u - k.off) < k.hw + 2.5 + pad) return true; }
    return false;
  }
  line(s) { return 5.5 * Math.sin(s / 48 + this.ph[1]) * smooth(150, 300, s) * (1 - this._l(this.tSmooth, s)); } // the open line through the trees
  _place() {
    const r = rng(this.seed + 11), n = this.n2; this.trees = []; this.rocks = [];
    const cell = 7.6;
    for (let s = 860; s < 4300; s += cell) for (let u = -230; u < 230; u += cell) {
      const jx = u + (r() - 0.5) * (cell - 7) * 2 + (Math.floor(s / cell) % 2) * cell * 0.5, js = s + (r() - 0.5) * (cell - 7) * 2, dice = r(), size = r(), kind = r(), rot = r();
      const w = this.halfWidth(js), a = this.areaWeights(js), v = Math.abs(jx) - w, m = n.fbm(jx / 60 + 40, js / 60, 3);
      let d = 0;
      if (v < 0) { const line = Math.abs(jx - this.line(js)); d = a[3] * (line > 7.5 ? 0.2 : 0); if (js > 3520 || js < 2745) d = 0; }
      else { d = a[3] * (0.5 + m * 1.1) + a[1] * (jx < 0 ? 0.13 + m * 0.55 : v > 18 ? 0.16 + m * 0.5 : 0) + a[2] * (v < 14 ? 0.03 : 0.05 + m * 0.2); if (v > 120) d *= 0.6; }
      if (js > 3520 && Math.abs(jx) < 44) d = 0;
      if (dice > d || this._clear(jx, js)) continue;
      const x = jx + this.centre(js), y = this.height(x, js); const nn = this.normal(x, js, 1.5); if (nn[1] < 0.72) continue;
      this.trees.push({ x, s: js, u: jx, y, h: lerp(6.5, 15.5, size * size * 0.7 + 0.3 * size) * (v < 0 ? 0.85 : 1), kind: Math.floor(kind * 3), rot: rot * 6.283, r: 0.34, inRun: v < 6, id: this.trees.length });
    }
    for (let s = 1000; s < 2760; s += 9) for (const side of [-1, 1]) {
      const a = this.areaWeights(s), dice = r(), p = a[2] * 0.5 + a[1] * 0.07 + a[3] * 0.1, off = r(), size = r(), rot = r(), kind = r();
      if (dice > p) continue; const w = this.halfWidth(s); const u = side * (w * 0.68 + off * off * 26); if (this._clear(u, s, 1) || (s > PIPE.from - 40 && s < PIPE.to + 60 && Math.abs(u) < 46)) continue;
      const x = u + this.centre(s), rad = lerp(0.7, Math.abs(u) > w ? 4.2 : 1.6, size * size); this.rocks.push({ x, s, u, y: this.height(x, s), r: rad, rot: rot * 6.283, kind: Math.floor(kind * 3), inRun: Math.abs(u) < w + 6, id: 10000 + this.rocks.length });
    }
    // pylons of an old cable car along the left shoulder of Sun Ridge
    this.pylons = []; for (let s = 960; s <= 1760; s += 160) { const u = -(this.halfWidth(s) + 13), x = u + this.centre(s); this.pylons.push({ x, s, u, y: this.height(x, s), r: 0.9, inRun: false, id: 20000 + s }); }
    // sun flags: three before each kicker, plus gentle arcs on the open pitches
    this.flags = []; const flag = (u, s) => { const x = u + this.centre(s); this.flags.push({ x, s, u, y: this.height(x, s), id: this.flags.length }); };
    const ks = this.kickers; let prev = 120;
    for (const k of ks) {
      const a = prev, b = k.s - 80; if (b - a > 50) { const m = Math.min(5, Math.floor((b - a) / 20)); const side = r() < 0.5 ? -1 : 1; for (let i = 0; i < m; i++) { const s = lerp(a + 8, b, (i + 0.5) / m); const lu = this.areaWeights(s)[3] > 0.5 ? this.line(s) : side * 6 * Math.sin((i + 0.5) / m * Math.PI * 1.6); flag(lu, s); } }
      for (const d of [58, 40, 22]) flag(k.off * 0.9, k.s - d); prev = k.s + (k.size === 'big' ? 125 : 95);
    }
    // spatial bins of things you can hit
    this.bins = new Map(); const add = (o, type) => { o.type = type; if (Math.abs(o.u) > 60) return; const b = Math.floor(o.s / 16); if (!this.bins.has(b)) this.bins.set(b, []); this.bins.get(b).push(o); };
    this.trees.forEach((t) => add(t, 'tree')); this.rocks.forEach((t) => add(t, 'rock')); this.pylons.forEach((t) => add(t, 'pylon'));
  }
  near(s) { const b = Math.floor(s / 16), o = []; for (let i = b - 1; i <= b + 1; i++) { const l = this.bins.get(i); if (l) for (const q of l) o.push(q); } return o; }
}
