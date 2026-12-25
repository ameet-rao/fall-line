// Small math helpers with no dependencies, shared by the simulation, the worker and the renderer.
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const window01 = (a, b, f, x) => smooth(a - f, a, x) * (1 - smooth(b, b + f, x)); // 1 inside [a,b], fades over f
export const DEG = Math.PI / 180;
export const wrapPi = (a) => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

export function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class Noise2 { // gradient noise, about -1..1
  constructor(seed) {
    const r = rng(seed); this.p = new Uint8Array(512); const t = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [t[i], t[j]] = [t[j], t[i]]; }
    for (let i = 0; i < 512; i++) this.p[i] = t[i & 255];
    this.gx = new Float64Array(256); this.gy = new Float64Array(256);
    for (let i = 0; i < 256; i++) { const a = r() * Math.PI * 2; this.gx[i] = Math.cos(a) * 1.5; this.gy[i] = Math.sin(a) * 1.5; }
  }
  get(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255, p = this.p;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const a = p[p[X] + Y], b = p[p[X + 1] + Y], c = p[p[X] + Y + 1], d = p[p[X + 1] + Y + 1], gx = this.gx, gy = this.gy;
    const n0 = gx[a] * xf + gy[a] * yf, n1 = gx[b] * (xf - 1) + gy[b] * yf, n2 = gx[c] * xf + gy[c] * (yf - 1), n3 = gx[d] * (xf - 1) + gy[d] * (yf - 1);
    const q = n0 + (n1 - n0) * u; return q + (n2 + (n3 - n2) * u - q) * v;
  }
  fbm(x, y, o) { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * this.get(x, y); x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; a *= 0.5; } return s; }
  ridged(x, y, o) { let s = 0, a = 0.55, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(this.get(x, y)); n *= n; s += a * n * w; w = clamp01(n * 1.6); x = x * 2.07 + 5.3; y = y * 2.07 + 13.9; a *= 0.5; } return s; }
}

export class Spring { // critically damped
  constructor(x = 0, omega = 12) { this.x = x; this.v = 0; this.w = omega; }
  step(target, dt) { const w = this.w, e = Math.exp(-w * dt), d = this.x - target, t = (this.v + w * d) * dt; this.v = (this.v - w * t) * e; this.x = target + (d + t) * e; return this.x; }
}

// Shortest-path helpers for the DOM and text
export const fmt = (n) => Math.round(n).toLocaleString('en-US');
export const timeStr = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
