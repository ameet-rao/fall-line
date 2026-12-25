// A tiling noise texture baked at boot: R = soft fbm, G = grain, B = ridges, A = cells. Cheaper than computing noise per pixel.
import * as THREE from 'three';
import { rng } from '../util.js';
export function noiseTexture(size = 512) {
  const layer = (seed, base, oct, fold) => { const out = new Float32Array(size * size); let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++) { const n = base << o, r = rng(seed + o * 91), g = new Float32Array(n * n * 2); for (let i = 0; i < n * n; i++) { const a = r() * 6.2831; g[i * 2] = Math.cos(a); g[i * 2 + 1] = Math.sin(a); }
      for (let y = 0; y < size; y++) { const fy = (y / size) * n, iy = Math.floor(fy), ty = fy - iy, v = ty * ty * ty * (ty * (ty * 6 - 15) + 10), y0 = iy * n, y1 = ((iy + 1) % n) * n;
        for (let x = 0; x < size; x++) { const fx = (x / size) * n, ix = Math.floor(fx), tx = fx - ix, u = tx * tx * tx * (tx * (tx * 6 - 15) + 10), x1 = (ix + 1) % n; const a = (y0 + ix) * 2, b = (y0 + x1) * 2, c = (y1 + ix) * 2, d = (y1 + x1) * 2;
          const p = g[a] * tx + g[a + 1] * ty, q = g[b] * (tx - 1) + g[b + 1] * ty, s = g[c] * tx + g[c + 1] * (ty - 1), t = g[d] * (tx - 1) + g[d + 1] * (ty - 1); let k = p + (q - p) * u; k += (s + (t - s) * u - k) * v; k *= 1.41; out[y * size + x] += amp * (fold ? 1 - Math.abs(k) * 2 : k); } }
      tot += amp; amp *= 0.52; }
    let lo = 1e9, hi = -1e9; for (const q of out) { if (q < lo) lo = q; if (q > hi) hi = q; } for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo); return out; };
  const cells = () => { const n = 24, r = rng(7), px = [], out = new Float32Array(size * size); for (let i = 0; i < n * n; i++) px.push([r(), r()]); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const fx = (x / size) * n, fy = (y / size) * n, ix = Math.floor(fx), iy = Math.floor(fy); let d1 = 9, d2 = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = px[((iy + j + n) % n) * n + ((ix + i + n) % n)], dx = ix + i + q[0] - fx, dy = iy + j + q[1] - fy, d = Math.hypot(dx, dy); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } out[y * size + x] = Math.min(1, (d2 - d1) * 1.6); } return out; };
  const L = [layer(1, 4, 6, false), layer(50, 48, 3, false), layer(99, 5, 5, true), cells()], data = new Uint8Array(size * size * 4); for (let i = 0; i < size * size; i++) for (let k = 0; k < 4; k++) data[i * 4 + k] = L[k][i] * 255;
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  // filtered slopes of R and B, so relief shades cleanly at any distance instead of breaking into pixels
  const half = THREE.DataUtils.toHalfFloat, gd = new Uint16Array(size * size * 4); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const xl = (x + size - 1) % size, xr = (x + 1) % size, yl = ((y + size - 1) % size) * size, yr = ((y + 1) % size) * size, k = (y * size + x) * 4; [0, 2].forEach((c, i) => { gd[k + i * 2] = half((L[c][y * size + xr] - L[c][y * size + xl]) * size * 0.5); gd[k + i * 2 + 1] = half((L[c][yr + x] - L[c][yl + x]) * size * 0.5); }); }
  const g = new THREE.DataTexture(gd, size, size, THREE.RGBAFormat, THREE.HalfFloatType); g.wrapS = g.wrapT = THREE.RepeatWrapping; g.minFilter = THREE.LinearMipmapLinearFilter; g.magFilter = THREE.LinearFilter; g.generateMipmaps = true; g.anisotropy = 8; g.needsUpdate = true; return [t, g];
}
