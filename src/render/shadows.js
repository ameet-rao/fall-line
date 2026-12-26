// Three sun shadow maps: 9 m around the rider (sharp), 45 m ahead, and 170 m ahead. Terrain shadows are baked per vertex.
import * as THREE from 'three';
import { U } from './env.js';
export class Shadows {
  constructor(renderer, size = 2048) {
    this.r = renderer; this.scene = new THREE.Scene(); this.levels = [[7, 0], [46, 26], [175, 120]].map(([half, ahead], i) => { const n = i === 2 ? size / 2 : size; const rt = new THREE.WebGLRenderTarget(n, n, { colorSpace: THREE.NoColorSpace, format: THREE.RedFormat, type: THREE.UnsignedByteType }); rt.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); rt.depthTexture.compareFunction = THREE.LessEqualCompare; rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.LinearFilter; const cam = new THREE.OrthographicCamera(-half, half, half, -half, 1, 900); return { half, ahead, rt, cam, n }; });
    U.uSh0.value = this.levels[0].rt.depthTexture; U.uSh1.value = this.levels[1].rt.depthTexture; U.uSh2.value = this.levels[2].rt.depthTexture; this.bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1); this.frame = 0;
    // Give every map real depth storage now. Lower qualities never draw the far ones, and an empty one breaks every material that reads shadows.
    const old = renderer.getRenderTarget(); for (const v of this.levels) { renderer.setRenderTarget(v.rt); renderer.clear(true, true, false); } renderer.setRenderTarget(old);
  }
  // casters: list of per-level arrays of objects living in their own scenes
  render(scenes, target, fwd) {
    const L = U.uSunDir.value, on = U.uShOn.value, old = this.r.getRenderTarget(); if (!on) return; this.frame++; const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), L).normalize(), up = new THREE.Vector3().crossVectors(L, right);
    this.levels.forEach((v, i) => { if (i >= on) return; if (i === 2 && this.frame % 3 !== 1) return; const c = target.clone().addScaledVector(fwd, v.ahead), tx = (v.half * 2) / v.n, a = Math.round(c.dot(right) / tx) * tx, b = Math.round(c.dot(up) / tx) * tx, d = c.dot(L); const p = new THREE.Vector3().addScaledVector(right, a).addScaledVector(up, b).addScaledVector(L, d + 450); v.cam.position.copy(p); v.cam.up.copy(up); v.cam.lookAt(p.clone().sub(L)); v.cam.updateMatrixWorld(); v.cam.updateProjectionMatrix(); U.uShM.value[i].multiplyMatrices(this.bias, v.cam.projectionMatrix).multiply(v.cam.matrixWorldInverse); this.r.setRenderTarget(v.rt); this.r.clear(true, true, false); for (const s of scenes[i]) this.r.render(s, v.cam); });
    this.r.setRenderTarget(old);
  }
}
