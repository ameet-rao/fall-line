// One Euro filter (Casiez, Roussel, Vogel 2012): calm when still, quick when you move.
export class OneEuro {
  constructor(minCutoff = 1.2, beta = 0.6, dCutoff = 1) { this.mc = minCutoff; this.b = beta; this.dc = dCutoff; this.reset(); }
  reset() { this.x = null; this.dx = 0; this.t = 0; }
  static a(fc, dt) { return 1 / (1 + 1 / (2 * Math.PI * fc * dt)); }
  push(x, t) { // t in seconds
    if (this.x === null || t - this.t > 0.5) { this.x = x; this.dx = 0; this.t = t; return x; } const dt = Math.max(1e-3, t - this.t); this.t = t; const d = (x - this.x) / dt; this.dx += OneEuro.a(this.dc, dt) * (d - this.dx); this.x += OneEuro.a(this.mc + this.b * Math.abs(this.dx), dt) * (x - this.x); return this.x;
  }
}
