// Records a run as small whole numbers and plays it back as a faint rider.
import { mixView } from './sim/view.js'; import { clamp } from './util.js';
const HZ = 20, N = 11, Q = [['x', 50], ['y', 20], ['z', 8], ['psi', 5000], ['yaw', 2000], ['edge', 10000], ['crouch', 10000], ['tuck', 10000], ['flipA', 2000], ['v', 500]], GR = [null, 'indy', 'mute', 'melon', 'stalefish', 'generic'];
const REST = { u: 0, turn: 0, airT: 0, tAir: 0, airH: 0, vy: 0, spinRate: 0, landT: 9, landHit: 0, crashT: 0, wobble: 0, load: 0, popFlash: 0, brake: false, land: false, arms: null };
const wrap = (a) => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };
export class GhostRecorder {
  constructor() { this.a = []; this.t = 0; this.yaw0 = 0; }
  push(v, time) { while (this.t <= time) { for (const [k, q] of Q) this.a.push(clamp(Math.round((k === 'yaw' || k === 'psi' ? wrap(v[k]) : v[k]) * q), -32767, 32767)); this.a.push((v.air ? 1 : 0) | (v.crash ? 2 : 0) | (v.goofy ? 4 : 0) | (Math.max(0, GR.indexOf(v.grab)) << 3)); this.t += 1 / HZ; } }
  pack() { const b = new Uint8Array(new Int16Array(this.a).buffer); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); }
}
export class GhostPlayer {
  constructor(str) { const s = atob(str), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); this.a = new Int16Array(b.buffer); this.n = Math.floor(this.a.length / N); this.airT = 0; }
  _f(i) { const o = { ...REST }, k = i * N; for (let j = 0; j < Q.length; j++) o[Q[j][0]] = this.a[k + j] / Q[j][1]; const f = this.a[k + 10]; o.air = !!(f & 1); o.crash = !!(f & 2); o.goofy = !!(f & 4); o.grab = GR[f >> 3] || null; return o; }
  at(t, dt) { const p = t * HZ, i = Math.floor(p); if (i < 0 || i >= this.n - 1) return null; const o = mixView(this._f(i), this._f(i + 1), p - i); this.airT = o.air ? this.airT + dt : 0; o.airT = this.airT; o.tAir = o.air ? Math.max(1, this.airT + 0.4) : 0; this.crT = o.crash ? (this.crT || 0) + dt : 0; o.crashT = this.crT; return o; }
}
