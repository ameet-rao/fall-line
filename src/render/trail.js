// The carved line. Two top-down targets follow the rider (40 m sharp, 160 m soft). Each frame the old picture is
// shifted by whole texels and new board strokes are cut into it. R = depth, G = thrown lip, B = scuffed snow.
import * as THREE from 'three';
import { U } from './env.js';
const MAX = 6;
const FRAG = /* glsl */`
precision highp float; uniform sampler2D uPrev; uniform vec2 uShift,uCentre; uniform float uSize,uFade; uniform vec4 uSeg[${MAX}]; uniform vec4 uPar[${MAX}]; uniform int uN; uniform sampler2D uNoise; varying vec2 vUv;
void main(){ vec2 uv=vUv+uShift; vec4 c=(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)?vec4(0.):texture2D(uPrev,uv); c.rgb*=uFade; vec2 p=uCentre+(vUv-.5)*uSize; float j=texture2D(uNoise,p*.9).r-.5,j2=texture2D(uNoise,p*3.1).g-.5;
  for(int i=0;i<${MAX};i++){ if(i>=uN) break; vec4 s=uSeg[i],q=uPar[i]; vec2 d=s.zw-s.xy; float l=max(dot(d,d),1e-5),t=clamp(dot(p-s.xy,d)/l,0.,1.); vec2 e=p-(s.xy+d*t); float side=sign(d.x*e.y-d.y*e.x)*length(e); float w=q.x*(1.+j*.5+j2*.35); float a=abs(side)/w;
    float depth=smoothstep(1.,.45,a)*q.y; float lipS=side*q.w>0.?1.:.35; float lip=smoothstep(.85,1.15,a)*smoothstep(1.15+1.5*lipS+j*2.,1.1,a)*q.z*lipS*(1.+j2*1.6); c.r=max(c.r,depth); c.g=max(c.g*(1.-depth*.9),clamp(lip,0.,1.)*(1.-smoothstep(0.,.2,c.r))); c.b=max(c.b,smoothstep(2.6,1.,a)*.5); }
  gl_FragColor=c; }`;
class Layer {
  constructor(size, res) { this.size = size; this.res = res; const o = { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; this.a = new THREE.WebGLRenderTarget(res, res, o); this.b = new THREE.WebGLRenderTarget(res, res, o); this.cx = 0; this.cz = 0; }
}
export class Trail {
  constructor(renderer, res = 1024) {
    this.r = renderer; this.layers = [new Layer(40, res), new Layer(160, res)]; this.segs = []; this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: FRAG, uniforms: { uPrev: { value: null }, uShift: { value: new THREE.Vector2() }, uCentre: { value: new THREE.Vector2() }, uSize: { value: 40 }, uFade: { value: 1 }, uSeg: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uPar: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uN: { value: 0 }, uNoise: U.uNoise } });
    this.scene = new THREE.Scene(); const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); m.frustumCulled = false; this.scene.add(m); this.cam = new THREE.Camera(); this.clear();
  }
  clear() { const t = this.r.getRenderTarget(), c = this.r.getClearColor(new THREE.Color()), a = this.r.getClearAlpha(); this.r.setClearColor(0, 0); for (const l of this.layers) for (const x of [l.a, l.b]) { this.r.setRenderTarget(x); this.r.clear(true, false, false); } this.r.setRenderTarget(t); this.r.setClearColor(c, a); this.segs.length = 0; }
  // width = half width in metres, depth/lip 0..1, side = which way the snow was thrown
  stroke(x0, z0, x1, z1, width, depth, lip, side) { if (this.segs.length < 24) this.segs.push([x0, z0, x1, z1, width, depth, lip, side]); }
  update(x, z) {
    const u = this.mat.uniforms, old = this.r.getRenderTarget(), n = Math.min(this.segs.length, MAX), use = this.segs.splice(0, n);
    this.layers.forEach((l, i) => { const tx = l.size / l.res, nx = Math.round(x / tx) * tx, nz = Math.round(z / tx) * tx; u.uPrev.value = l.a.texture; u.uShift.value.set((nx - l.cx) / l.size, (nz - l.cz) / l.size); u.uCentre.value.set(nx, nz); u.uSize.value = l.size; u.uN.value = n; use.forEach((s, k) => { u.uSeg.value[k].set(s[0], s[1], s[2], s[3]); u.uPar.value[k].set(i ? Math.max(s[4], 0.17) : s[4], s[5], s[6], s[7]); }); l.cx = nx; l.cz = nz; this.r.setRenderTarget(l.b); this.r.render(this.scene, this.cam); [l.a, l.b] = [l.b, l.a]; });
    this.r.setRenderTarget(old); U.uTr0.value = this.layers[0].a.texture; U.uTr1.value = this.layers[1].a.texture; U.uTrC0.value.set(this.layers[0].cx, this.layers[0].cz, 40, 1); U.uTrC1.value.set(this.layers[1].cx, this.layers[1].cz, 160, 1);
  }
}
