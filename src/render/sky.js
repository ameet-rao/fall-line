import * as THREE from 'three';
import { U } from './env.js'; import { COMMON, VCOMMON } from './glsl.js'; import { Noise2, smooth } from '../util.js';

export class Sky {
  constructor(scene) {
    this.g = new THREE.Group(); scene.add(this.g);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(9000, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: U,
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: COMMON + /* glsl */`varying vec3 vD; void main(){ vec3 d=normalize(vD); vec3 c=skyBase(d); float m=max(dot(d,uSunDir),0.);
        float h=max(d.y,.0)+.09; vec2 q=d.xz/h; vec4 a=nz(q*.020+uTime*.00025),b=nz(q*vec2(.055,.14)+a.r*.22-uTime*.0004),e=nz(q*.31+b.r*.4); float cl=smoothstep(1.02-uClouds*.62,1.36-uClouds*.45,a.r*.75+b.r*.55+(e.r-.5)*.16); cl*=smoothstep(.0,.16,d.y)*(1.-.35*smoothstep(.5,.9,d.y));
        vec3 cc=mix(uAmb*1.05+uHor*.32,uCloudC*(.62+.55*b.r),.38+.62*pow(m,1.6))+uGlow*uGlowK*pow(m,9.)*.7; c=mix(c,cc,cl*.86);
        float s=acos(clamp(dot(d,uSunDir),-1.,1.)); c+=uSunCol*(smoothstep(.0165,.0125,s)*22.+exp(-s*34.)*1.1)*(1.-cl*.55); c+=uSunCol*.035*smoothstep(.03,.0,abs(s-.385))*uArea.z*smoothstep(0.,.1,d.y); gl_FragColor=vec4(c,1.); }` }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10; this.g.add(this.sky); this._ranges(); this._sea(scene);
  }
  _ranges() { // three rings of far mountains, always on the horizon
    const n = new Noise2(5); this.rings = [];
    [[2600, 520, 0.0016, 3, -420], [4600, 900, 0.001, 9, -560], [7400, 1500, 0.00062, 21, -760]].forEach(([R, amp, f, o, y0], ri) => {
      const A = 420, Q = 26, pos = new Float32Array((A + 1) * Q * 3), idx = []; const depth = R * 0.34;
      for (let j = 0; j < Q; j++) for (let i = 0; i <= A; i++) { const a = (i / A) * Math.PI * 2, t = j / (Q - 1), r = R - depth * (1 - t), x = Math.cos(a) * r, z = Math.sin(a) * r, w = 0.55 + 0.75 * n.fbm(Math.cos(a) * 2.2 + o, Math.sin(a) * 2.2 + o, 2); const h = n.ridged(x * f + o, z * f - o, 6); const y = y0 + amp * Math.max(0, smooth(0, 0.85, t)) * (0.25 + h * 0.95) * Math.max(0.12, w); const k = (j * (A + 1) + i) * 3; pos[k] = x; pos[k + 1] = y; pos[k + 2] = z; if (j < Q - 1 && i < A) { const p = j * (A + 1) + i; idx.push(p, p + 1, p + A + 1, p + 1, p + A + 2, p + A + 1); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, uRing: { value: ri } }, vertexShader: 'varying vec3 vP,vN,vL; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vL=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*w; }',
        fragmentShader: COMMON + /* glsl */`uniform float uRing; varying vec3 vP,vN,vL; void main(){ vec3 n=normalize(vN); if(n.y<0.) n=-n; float k=1./(1.+uRing); vec4 a=tri(vL*.0011*k,n),b=tri(vL*.0052*k,n); vec3 N=rel(n,triG(vL,n,vec3(.0011*k),50./k,62./k)+triG(vL,n,vec3(.0037*k),5./k,3.5/k)); float snow=smoothstep(.42,.66,N.y+(b.r-.5)*.35+uArea.z*-.06); vec3 V=normalize(uCam-vP); float d=max(dot(N,uSunDir)*.85+.15,0.);
          vec3 rock=mix(vec3(.05,.06,.085),vec3(.03,.035,.05),uArea.w); vec3 c=mix(rock,vec3(.86,.89,.95),snow*(1.-.45*uArea.w))*(uSunCol*d*.55+ambient(N)); float L=1.15+.5*uRing; vec3 dir=-V; float fo=1.-exp(-L*(.55+uFogP.x*300.)); fo=mix(fo,1.,smoothstep(120.,-420.,vL.y)*.85); c=mix(c,mix(fogColor(dir),skyBase(vec3(dir.x,max(dir.y,.02),dir.z)),.55),fo); gl_FragColor=vec4(c,1.); }` }));
      m.frustumCulled = false; m.renderOrder = -9 + (2 - ri) * 0.1; this.g.add(m); this.rings.push(m); });
  }
  _sea(scene) {
    const g = new THREE.CircleGeometry(8600, 96, 0, Math.PI * 2); const rings = 60, seg = 128, pos = [], idx = []; for (let j = 0; j <= rings; j++) { const r = 8600 * Math.pow(j / rings, 2.2); for (let i = 0; i <= seg; i++) { const a = (i / seg) * 6.28318; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); if (j < rings && i < seg) { const p = j * (seg + 1) + i; idx.push(p, p + 1, p + seg + 1, p + 1, p + seg + 2, p + seg + 1); } } }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setIndex(idx); g.dispose();
    this.seas = [0, 1].map((k) => { const m = new THREE.Mesh(gg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, uLayer: { value: k }, uSeaA: { value: 1 } },
      vertexShader: VCOMMON + `uniform float uLayer; varying vec3 vP; varying float vH; void main(){ vec4 w=modelMatrix*vec4(position,1.); vec2 q=w.xz*.00042+uTime*.00018*(1.+uLayer); vH=texture2D(uNoise,q).r*.7+texture2D(uNoise,q*3.1).r*.3; float dd=length(w.xz-uCam.xz); w.y+=(vH-.5)*170.*smoothstep(120.,1900.,dd)-14.*(1.-smoothstep(60.,700.,dd))+uLayer*(4.+12.*smoothstep(200.,1200.,dd)); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: COMMON + /* glsl */`uniform float uLayer,uSeaA; varying vec3 vP; varying float vH; void main(){ vec3 V=uCam-vP; float L=length(V); V/=L; vec2 q=vP.xz*.0011+uTime*.0004; vec4 a=nz(q),b=nz(q*3.3+a.r*.3),e=nz(q*9.7+b.r*.2); float h=vH*1.1+(a.r-.5)*.5+(b.r-.5)*.26+(e.r-.5)*.1; vec4 ga=ng(q),gb=ng(q*3.3+a.r*.3),ge=ng(q*9.7+b.r*.2); vec3 n=normalize(vec3(-(ga.x*.105+gb.x*.12+ge.x*.10),1.,-(ga.y*.105+gb.y*.12+ge.y*.10))); float d=dot(n,uSunDir)*.5+.5; float back=pow(max(dot(-V,uSunDir),0.),3.);
        vec3 c=mix(uAmb*vec3(.98,1.04,1.12)+.12,uCloudC*vec3(1.,.985,.96),smoothstep(.22,.92,d*.7+h*.38))+uGlow*back*.45; c=mix(c,skyBase(normalize(vec3(-V.x,.015,-V.z))),smoothstep(2600.,8200.,L)); float al=uLayer<.5?smoothstep(50.,230.,L):smoothstep(.46,.78,h)*.75*smoothstep(160.,600.,L); gl_FragColor=vec4(c,al*uSeaA*smoothstep(8600.,7600.,length(vP.xz-uCam.xz))); }` })); m.frustumCulled = false; m.renderOrder = -5 + k; scene.add(m); return m; });
  }
  update(cam, seaY, seaA) { this.g.position.copy(cam); this.g.position.y = cam.y; for (const s of this.seas) { s.visible = seaA > 0.01; s.position.set(cam.x, seaY, cam.z); s.material.uniforms.uSeaA.value = seaA; } }
}
