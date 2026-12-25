// Packs the MediaPipe runtime and models as JSON text, because the artifact host only serves binary types as downloads.
// node tools/pack_vendor.mjs <tasks-vision dir> <dir with .task files>
import fs from 'fs'; import zlib from 'zlib'; const [, , V, M] = process.argv, out = new URL('../vendor/', import.meta.url).pathname;
const pack = (src, dst) => { const b = zlib.gzipSync(fs.readFileSync(src), { level: 9 }); fs.writeFileSync(out + dst, JSON.stringify(b.toString('base64'))); console.log(dst, (fs.statSync(out + dst).size / 1e6).toFixed(1), 'MB'); };
pack(V + '/wasm/vision_wasm_module_internal.wasm', 'vision_wasm.json'); pack(M + '/pose_landmarker_lite.task', 'pose_lite.json'); pack(M + '/pose_landmarker_full.task', 'pose_full.json');
fs.writeFileSync(out + 'vision_bundle.js', fs.readFileSync(V + '/vision_bundle.mjs', 'utf8').replace(/\/\/# sourceMappingURL.*/, '')); fs.copyFileSync(V + '/wasm/vision_wasm_module_internal.js', out + 'vision_wasm_module.js'); fs.copyFileSync(V + '/LICENSE', out + 'MEDIAPIPE_LICENSE.txt');
