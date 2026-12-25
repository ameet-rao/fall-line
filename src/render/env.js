// Light, fog and grade for each area, blended by distance down the course.
import * as THREE from 'three';
import { DEG, lerp } from '../util.js';
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; }; // THREE.Color converts sRGB hex to linear
// az: 0 is straight downhill, + is right. el: height above the horizon.
const K = [
  { az: -58, el: 23, sun: [2.75, 2.48, 2.12], amb: lin('#6f93c4'), bounce: lin('#8fb0d6'), zen: lin('#3f7cc0'), hor: lin('#cfe0ec'), glow: [1.0, 0.93, 0.8], glowK: 0.42, fog: lin('#c3d8ea'), dens: 0.00085, fall: 0.012, exp: 0.86, sat: 1.1, lift: [0.0, 0.004, 0.012], gain: [1.0, 1.0, 1.02], clouds: 0.5, cloudC: [1.25, 1.24, 1.22], rays: 0.25, haze: 0 },
  { az: 9, el: 11, sun: [3.5, 2.55, 1.55], amb: lin('#7486b4'), bounce: lin('#b9b2b0'), zen: lin('#5f86ba'), hor: lin('#e8d3b4'), glow: [1.5, 1.08, 0.62], glowK: 0.8, fog: lin('#e2d3bd'), dens: 0.0013, fall: 0.012, exp: 0.62, sat: 1.04, lift: [0.006, 0.004, 0.006], gain: [1.03, 1.0, 0.96], clouds: 0.3, cloudC: [1.5, 1.32, 1.08], rays: 0.85, haze: 1 },
  { az: 13, el: 16, sun: [3.15, 2.86, 2.5], amb: lin('#4f72b4'), bounce: lin('#6c8cc4'), zen: lin('#0c2a6b'), hor: lin('#6c92cc'), glow: [1.25, 1.12, 0.98], glowK: 0.42, fog: lin('#6486be'), dens: 0.0007, fall: 0.014, exp: 0.86, sat: 1.12, lift: [0.0, 0.002, 0.012], gain: [0.99, 1.0, 1.04], clouds: 0.12, cloudC: [1.2, 1.2, 1.25], rays: 0.5, haze: 0.1 },
  { az: -52, el: 11, sun: [4.3, 2.62, 1.02], amb: lin('#4f5f92'), bounce: lin('#6f6d8c'), zen: lin('#34406f'), hor: lin('#d8a07c'), glow: [1.7, 0.86, 0.36], glowK: 0.8, fog: lin('#94808f'), dens: 0.0021, fall: 0.016, exp: 0.88, sat: 1.1, lift: [0.008, 0.002, 0.012], gain: [1.03, 0.99, 0.98], clouds: 0.85, cloudC: [1.55, 0.86, 0.62], rays: 0.7, haze: 0.5 },
];
export const sunDirAt = (w) => { let az = 0, el = 0; for (let i = 0; i < 4; i++) { az += K[i].az * w[i]; el += K[i].el * w[i]; } az *= DEG; el *= DEG; return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)]; };
const V = (n) => ({ value: new THREE.Vector3(...n) });
export const U = { // shared by reference across every material
  uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uSunDir: V([0, 1, 0]), uSunCol: V([1, 1, 1]), uAmb: V([0, 0, 0]), uBounce: V([0, 0, 0]), uZen: V([0, 0, 0]), uHor: V([0, 0, 0]), uGlow: V([0, 0, 0]), uGlowK: { value: 0.5 },
  uFogCol: V([0, 0, 0]), uFogP: { value: new THREE.Vector4() }, uCloudY: { value: -1e4 }, uCloudC: V([1, 1, 1]), uClouds: { value: 0.3 }, uArea: { value: new THREE.Vector4(1, 0, 0, 0) }, uNoise: { value: null }, uNoiseG: { value: null },
  uSh0: { value: null }, uSh1: { value: null }, uSh2: { value: null }, uShM: { value: [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()] }, uShOn: { value: 3 },
  uTr0: { value: null }, uTr1: { value: null }, uTrC0: { value: new THREE.Vector4(0, 0, 40, 1) }, uTrC1: { value: new THREE.Vector4(0, 0, 160, 1) }, uRider: { value: new THREE.Vector3() }, uDetail: { value: 1 },
};
export const LOOK = { exp: 1, sat: 1, lift: new THREE.Vector3(), gain: new THREE.Vector3(1, 1, 1), rays: 0.5, haze: 0 };
export function applyEnv(w, inCloud = 0) {
  const g = (k) => K[0][k] * w[0] + K[1][k] * w[1] + K[2][k] * w[2] + K[3][k] * w[3], v = (k, i) => K[0][k][i] * w[0] + K[1][k][i] * w[1] + K[2][k][i] * w[2] + K[3][k][i] * w[3], set = (o, k) => o.set(v(k, 0), v(k, 1), v(k, 2));
  U.uSunDir.value.set(...sunDirAt(w)); set(U.uSunCol.value, 'sun'); set(U.uAmb.value, 'amb'); set(U.uBounce.value, 'bounce'); set(U.uZen.value, 'zen'); set(U.uHor.value, 'hor'); set(U.uGlow.value, 'glow'); U.uGlowK.value = g('glowK'); set(U.uFogCol.value, 'fog'); set(U.uCloudC.value, 'cloudC'); U.uClouds.value = g('clouds');
  U.uSunCol.value.multiplyScalar(1 - inCloud * 0.45); U.uFogP.value.set(lerp(g('dens'), 0.02, inCloud), g('fall'), 0, 0); U.uArea.value.set(...w);
  LOOK.exp = g('exp'); LOOK.sat = g('sat'); set(LOOK.lift, 'lift'); set(LOOK.gain, 'gain'); LOOK.rays = g('rays'); LOOK.haze = g('haze');
}
export const SUN_KEYS = K.map((k) => [k.az, k.el]);
