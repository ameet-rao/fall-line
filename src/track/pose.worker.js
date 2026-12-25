import { PoseCore } from './pose-core.js';
const core = new PoseCore((m) => self.postMessage(m)); let boot = null;
self.onmessage = async (e) => { const d = e.data; try { if (d.init) { boot = core.init(); await boot; } else if (d.upgrade) await core.upgrade(); else if (d.lite) await core.lite(); else if (d.img) { await boot; const r = core.detect(d.img, d.t); d.img.close(); self.postMessage({ res: r, t: d.t }); } } catch (err) { if (d.img) d.img.close?.(); self.postMessage({ error: String((err && err.message) || err), init: !!d.init, frame: !!d.img }); } };
