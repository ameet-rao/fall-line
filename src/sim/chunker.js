// Turns the height function into mesh chunks. Runs in a worker, or on the main thread if workers are blocked.
import { clamp01 } from '../util.js';
export const CHUNK = 64, S_MIN = -192, S_MAX = 4480, LODS = [0.5, 1, 2.5, 6.4];
const lateral = (st) => { const pos = []; const inner = st <= 0.5 ? 24 : st <= 1 ? 26 : 30, grow = st <= 0.5 ? 1.075 : st <= 1 ? 1.1 : st <= 2.5 ? 1.13 : 1.2; let x = st / 2 > 0.3 ? 0 : 0; while (x < inner) { pos.push(x); x += st; } let d = st; while (x < 430) { pos.push(x); d = Math.min(26, d * grow); x += d; } pos.push(430); return [...pos.slice(1).reverse().map((q) => -q), ...pos]; };
const LAT = LODS.map(lateral);
const visGrid = (() => { const p = []; let x = 0, d = 2; while (x < 40) { p.push(x); x += 2; } while (x < 430) { p.push(x); d = Math.min(30, d * 1.25); x += d; } p.push(430); return [...p.slice(1).reverse().map((q) => -q), ...p]; })();

// How much sun reaches the ground, from marching the height field. Soft at the edge like a real penumbra.
function sunGrid(m, s0, sunAt) {
  const ns = CHUNK / 2 + 1, nu = visGrid.length, out = new Float32Array(ns * nu);
  for (let j = 0; j < ns; j++) { const s = s0 + j * 2, L = sunAt(s), hl = Math.hypot(L[0], L[2]), dx = L[0] / hl, ds = -L[2] / hl, tan = L[1] / hl, c = m.centre(s);
    for (let i = 0; i < nu; i++) { const x = c + visGrid[i], y = m.height(x, s) + 0.12; let v = 1, t = 1.6; for (let k = 0; k < 26 && t < 520; k++) { const gap = y + tan * t - m.height(x + dx * t, s + ds * t); const q = 0.5 + gap / (t * 0.035 + 0.12); if (q < v) { v = q; if (v <= 0) { v = 0; break; } } t *= 1.27; } out[j * nu + i] = v; } }
  return out;
}
export function buildChunk(m, index, lod, sunAt) {
  const st = LODS[lod], lat = LAT[lod], nu = lat.length, ns = Math.round(CHUNK / st) + 1, s0 = S_MIN + index * CHUNK, rows = ns + 2, cx0 = m.centre(s0 + CHUNK / 2), y0 = m.height(cx0, s0 + CHUNK / 2);
  const N = rows * nu, pos = new Float32Array(N * 3), nrm = new Int16Array(N * 4), info = new Uint8Array(N * 4), vis = sunGrid(m, s0, sunAt), vn = visGrid.length; let lo = 1e9, hi = -1e9;
  const vi = lat.map((u) => { let i = 0; while (i < vn - 2 && visGrid[i + 1] <= u) i++; return [i, clamp01((u - visGrid[i]) / (visGrid[i + 1] - visGrid[i]))]; }), n = [0, 1, 0];
  for (let r = 0; r < rows; r++) { const skirt = r === 0 || r === rows - 1, j = Math.min(ns - 1, Math.max(0, r - 1)), s = s0 + j * st, c = m.centre(s), w = m.halfWidth(s), g = j * st / 2, gj = Math.min(CHUNK / 2 - 1, Math.floor(g)), gf = g - gj; const a = m.areaWeights(s);
    for (let i = 0; i < nu; i++) { const u = lat[i], x = c + u, k = r * nu + i, y = m.height(x, s); pos[k * 3] = x - cx0; pos[k * 3 + 1] = y - y0 - (skirt ? 0.4 + st : 0); pos[k * 3 + 2] = -(s - s0); if (y < lo) lo = y; if (y > hi) hi = y; m.normal(x, s, Math.max(0.3, Math.abs(u) > 60 ? 2 : 0.3), n);
      const [q, f] = vi[i], v0 = vis[gj * vn + q] * (1 - f) + vis[gj * vn + q + 1] * f, v1 = vis[(gj + 1) * vn + q] * (1 - f) + vis[(gj + 1) * vn + q + 1] * f; nrm[k * 4] = n[0] * 32767; nrm[k * 4 + 1] = n[1] * 32767; nrm[k * 4 + 2] = n[2] * 32767; nrm[k * 4 + 3] = clamp01(v0 + (v1 - v0) * gf) * 32767;
      let dye = 0; for (const K of m.kickers) { const d = s - K.s; if (d > -K.len - 1 && d < 1) { const du = Math.abs(u - K.off); if (du < K.hw + 0.3 && d <= 0.3) dye = Math.max(dye, d > -0.9 ? 1 : du > K.hw - 0.9 ? 0.75 : 0); } }
      info[k * 4] = dye * 255; info[k * 4 + 1] = clamp01(Math.abs(u) / (w * 2)) * 255; info[k * 4 + 2] = a[2] * 255; info[k * 4 + 3] = a[1] * 255; } }
  const idx = new Uint32Array((rows - 1) * (nu - 1) * 6); let o = 0; for (let r = 0; r < rows - 1; r++) for (let i = 0; i < nu - 1; i++) { const a = r * nu + i, b = a + 1, c = a + nu, d = c + 1; idx[o++] = a; idx[o++] = b; idx[o++] = c; idx[o++] = b; idx[o++] = d; idx[o++] = c; }
  return { index, lod, pos, nrm, info, idx, x: cx0, y: y0, z: -s0, lo: lo - y0, hi: hi - y0 };
}
