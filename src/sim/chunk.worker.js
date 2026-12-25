import { Mountain } from './mountain.js'; import { buildChunk } from './chunker.js';
let m = null, sun = null;
self.onmessage = (e) => { const d = e.data; if (d.seed !== undefined) { m = new Mountain(d.seed); const K = d.sun, D = Math.PI / 180; sun = (s) => { const w = m.areaWeights(s); let az = 0, el = 0; for (let i = 0; i < 4; i++) { az += K[i][0] * w[i]; el += K[i][1] * w[i]; } az *= D; el *= D; return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)]; }; self.postMessage({ ready: true }); return; }
  const c = buildChunk(m, d.index, d.lod, sun); self.postMessage(c, [c.pos.buffer, c.nrm.buffer, c.info.buffer, c.idx.buffer]); };
