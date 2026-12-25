// Ice walls and arches, rocks, and the split tower.
import * as THREE from 'three';
import { U } from './env.js'; import { COMMON, VCOMMON } from './glsl.js'; import { Noise2, rng, smooth, clamp01, lerp, window01 } from '../util.js'; import { surface } from './geo.js';

const depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
export const iceMat = () => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U, vertexShader: 'varying vec3 vP,vN; varying vec2 vU; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normal; vU=uv; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: COMMON + /* glsl */`
varying vec3 vP,vN; varying vec2 vU; void main(){ vec3 V=uCam-vP; float dist=length(V); V/=dist; vec3 n=normalize(vN); if(dot(n,V)<-.05) n=-n; float mid=smoothstep(260.,30.,dist),near=smoothstep(40.,5.,dist);
  vec4 a=tri(vP*.034,n),b=tri(vP*vec3(.10,.045,.10)+a.r*.2,n),c=tri(vP*.43,n); vec3 N=rel(n,triG(vP,n,vec3(.034),.5,2.0)+triG(vP,n,vec3(.10,.045,.10),.3,.75)*mid+triG(vP,n,vec3(.43),.10,.05)*near);
  float nv=max(dot(N,V),0.); float sh=shadow(vP,n,gl_FragCoord.xy); float nl=dot(N,uSunDir);
  // depth inside the ice: two parallax layers of cracks and bubbles
  vec3 rd=-V+N*nv*.0; vec3 q1=vP+(-V)*.55,q2=vP+(-V)*1.7; float k1=tri(q1*.13,n).a,k2=tri(q2*.075+.3,n).a,bub=tri(q1*.7,n).g; float crack=(smoothstep(.13,.0,k1)*.55+smoothstep(.10,.0,k2)*.35)*mid; float strata=nz(vec2(vP.y*.055+a.r*.25,vP.z*.002)).b;
  float thick=clamp(.35+.8*(1.-nv)*.4+.75*(a.r-.35)+strata*.35-.25*smoothstep(.7,1.,vU.y),.05,1.6); vec3 absb=exp(-vec3(1.75,.62,.34)*thick*1.25);
  float wrap=max(nl*.6+.4,0.); float through=pow(max(dot(-V,uSunDir)*.5+.5,0.),3.); vec3 inner=absb*(uSunCol*(.36*wrap*mix(.45,1.,sh)+.34*through)+ambient(N)*1.15); inner+=crack*vec3(.55,.80,.92)*(uSunCol*.22*mix(.4,1.,sh)+uAmb*.5); inner=mix(inner,inner*1.25+.02,smoothstep(.62,.8,bub)*.25*near);
  float fr=.04+.96*pow(1.-nv,5.); vec3 R=reflect(-V,N); vec3 c0=mix(inner,skyBase(R)*1.05,fr*.75); vec3 H=normalize(V+uSunDir); c0+=uSunCol*sh*(pow(max(dot(N,H),0.),220.)*2.6+pow(max(dot(N,H),0.),36.)*.16);
  float snow=smoothstep(.40,.66,n.y+(a.r-.5)*.5+(c.r-.5)*.15)*1.; snow=max(snow,smoothstep(.62,.80,N.y+(b.r-.5)*.3)*.7); vec3 sn=snowLight(vP,normalize(mix(N,n,.5)),V,sh,1.,.35,c.g); c0=mix(c0,sn,snow); float frost=smoothstep(.55,.8,b.r+c.g*.2)*.30*(1.-snow); c0=mix(c0,sn*vec3(.86,.95,1.),frost);
  gl_FragColor=vec4(fog(c0,vP),1.); }` });

export const rockMat = (inst) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U, vertexShader: `varying vec3 vP,vN,vL; void main(){ ${inst ? 'mat4 M=modelMatrix*instanceMatrix;' : 'mat4 M=modelMatrix;'} vec4 w=M*vec4(position,1.); vP=w.xyz; vN=mat3(M)*normal; vL=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: COMMON + /* glsl */`
varying vec3 vP,vN,vL; void main(){ vec3 V=uCam-vP; float dist=length(V); V/=dist; vec3 n=normalize(vN); if(dot(n,V)<-.1) n=-n; float mid=smoothstep(420.,40.,dist),near=smoothstep(30.,4.,dist); vec4 a=tri(vP*.045,n),b=tri(vP*.21,n),c=tri(vP*1.1,n); vec3 N=rel(n,triG(vP,n,vec3(.045),.4,2.2)+triG(vP,n,vec3(.21),.18,.26)*mid+triG(vP,n,vec3(1.1),.05,.03)*near);
  float sh=shadow(vP,n,gl_FragCoord.xy); float st=nz(vec2(vP.y*.035+a.r*.35,vP.x*.003)).b; vec3 rc=mix(vec3(.045,.052,.068),vec3(.165,.160,.165),a.r*.5+st*.5); rc=mix(rc,vec3(.16,.105,.075),sat(a.a*1.5-.85)*.7); rc*=.65+.7*b.r; float d=max(dot(N,uSunDir),0.); vec3 k=rc*(uSunCol*d*sh*1.05+ambient(N)*(.5+.5*b.b)); vec3 H=normalize(V+uSunDir); k+=uSunCol*sh*pow(max(dot(N,H),0.),30.)*.05+skyBase(reflect(-V,N))*pow(1.-max(dot(N,V),0.),5.)*.08;
  float back=pow(1.-max(dot(n,V),0.),3.)*pow(max(dot(-V,uSunDir),0.),2.); k+=uSunCol*back*.12;
  float snow=smoothstep(.50,.70,N.y*.6+n.y*.4+(a.r-.5)*.4+(b.r-.5)*.25); k=mix(k,snowLight(vP,normalize(N+n),V,sh,1.,.2,c.g),snow); gl_FragColor=vec4(fog(k,vP),1.); }` });

export class IceGate {
  constructor(m, scene, shadowScenes) {
    const n = new Noise2(31), mat = iceMat(); this.g = new THREE.Group(); scene.add(this.g); const add = (g) => { const o = new THREE.Mesh(g, mat); this.g.add(o); const s = new THREE.Mesh(g, depthMat); for (const k of [1, 2]) shadowScenes[k].add(s.clone()); };
    const S0 = -120, S1 = 905, hAt = (s, side) => { const e = smooth(S0, S0 + 40, s) * (1 - smooth(800, 895, s)); const a = n.fbm(s / 70 + side * 9, side * 4.4, 3), b = n.get(s / 23 + side * 5, 7); return Math.max(0, e * (17 + 30 * a + 7 * b + 9 * Math.exp(-(((s - 30) / 60) ** 2)))); };
    this.hAt = hAt;
    for (const side of [-1, 1]) for (let c = 0; c < 8; c++) { const a = S0 + c * 128, b = a + 128, nu = 108, nv = 34; add(surface(nu, nv, (fu, fv) => { const s = lerp(a, b, fu); const H = hAt(s, side), w = m.halfWidth(s), cx = m.centre(s); const inset = 7.5 + 4.5 * n.get(s / 34 + 3, side * 8) + 2.5 * n.get(s / 11, side * 2);
      const t = fv < 0.72 ? fv / 0.72 : 1, back = fv < 0.72 ? 0 : (fv - 0.72) / 0.28; const y = t * H; const flute = 1.15 * Math.abs(n.get(s / 5.2, y / 26 + side)) + 0.55 * Math.abs(n.get(s / 2.1, y / 9)); const ledge = 1.3 * Math.floor((y + 3 * n.get(s / 18, 2)) / 6.5) * 0.35; const curl = -2.6 * smooth(0.72, 1, t) * smooth(8, 22, H) + 1.6 * Math.sin(t * 3.0);
      const v = w + inset + ledge + flute + curl + back * (13 + H * 0.35); const x = cx + side * v, g = m.height(x, s); const top = m.height(cx + side * (w + inset), s) + H; let yy = lerp(m.height(cx + side * (w + inset), s) - 2.5, top, t); if (back > 0) yy = lerp(top + 1.1 * Math.sin(Math.min(1, back * 3) * 1.57), g - 1.5, back * back); return [x, yy, -s]; }, side > 0)); }
    // two arches of old serac bridging the run
    for (const [s0, rise, th] of [[196, 15, 3.6], [668, 17, 4.2]]) { const cx = m.centre(s0), w = m.halfWidth(s0) + 6.5, yL = m.height(cx - w, s0) - 3, yR = m.height(cx + w, s0) - 3; add(surface(88, 30, (fu, fv) => { const a = Math.PI * (1 - fu), q = fv * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); const px = cx + ca * w, py = lerp(yL, yR, fu) + Math.pow(sa, 0.8) * rise; const r = th * (1.25 - 0.45 * sa) * (1 + 0.3 * n.fbm(fu * 9 + s0, fv * 5, 3) * 1.6 + 0.12 * Math.abs(n.get(fu * 40, fv * 9))); const rx = Math.cos(q) * r, rz = Math.sin(q) * r * 1.35; const hang = -Math.max(0, -Math.cos(q)) * Math.pow(sa, 2) * 1.0 * Math.max(0, n.get(fu * 34, 3)); return [px + rx * ca * 1.0, py + rx * sa + hang * 1.6, -(s0 + rz + 2.2 * n.get(fu * 5, s0))]; }, true)); }
  }
}

export function chisel(seed, planes = 16, detail = 4) { // a boulder cut by random planes
  const r = rng(seed), P = []; for (let i = 0; i < planes; i++) { const z = r() * 2 - 1, a = r() * 6.283, q = Math.sqrt(1 - z * z); P.push([q * Math.cos(a), z, q * Math.sin(a), 0.62 + r() * 0.34]); } const n = new Noise2(seed), g = new THREE.IcosahedronGeometry(1, 14), p = g.attributes.position; void detail;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); let t = 1.05; for (const [a, b, c, d] of P) { const k = x * a + y * b + z * c; if (k > 0.05) t = Math.min(t, d / k); } t *= 1 + 0.05 * n.fbm(x * 2.4 + z, y * 2.4, 3); p.setXYZ(i, x * t, y * t * 0.8, z * t); } g.computeVertexNormals(); return g;
}
export class Rocks {
  constructor(m, scene, shadowScenes) {
    this.g = new THREE.Group(); scene.add(this.g); const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let k = 0; k < 3; k++) { const list = m.rocks.filter((r) => r.kind === k), g = chisel(100 + k, 15), o = new THREE.InstancedMesh(g, rockMat(true), list.length), s = new THREE.InstancedMesh(g, depthMat, list.length); list.forEach((r, i) => { e.set(0.2, r.rot, 0.15); const h = (a, b) => m.height(r.x + a * r.r, r.s + b * r.r), low = Math.min(h(1, 0), h(-1, 0), h(0, 1), h(0, -1)); M4.compose(new THREE.Vector3(r.x, Math.min(r.y - r.r * 0.12, low + r.r * 0.35), -r.s), q.setFromEuler(e), new THREE.Vector3(r.r * 1.12, r.r * 1.15, r.r * 1.12)); o.setMatrixAt(i, M4); s.setMatrixAt(i, M4); }); o.frustumCulled = s.frustumCulled = false; this.g.add(o); shadowScenes[1].add(s); shadowScenes[2].add(s.clone()); }
  }
}
// A tower split down the middle, with a boulder the size of a house wedged in the gap. The sun lines up with the gap as you ride in.
export class SplitTower {
  constructor(m, scene, shadowScenes) {
    const s0 = 2665, u0 = 112, cx = m.centre(s0) + u0, base = m.height(cx, s0) - 30, n = new Noise2(88), mat = rockMat(false); this.g = new THREE.Group(); scene.add(this.g); const add = (g, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); this.g.add(o); const s = new THREE.Mesh(g, depthMat); s.position.copy(o.position); shadowScenes[2].add(s); };
    const spire = (dx, H, R, leanX, seed) => surface(120, 110, (fu, fv) => { const a = fu * Math.PI * 2, y = fv * H - 70 * Math.pow(1 - fv, 14), ca = Math.cos(a), sa = Math.sin(a); let r = R * (Math.pow(1 - fv, 0.72) * 0.86 + 0.14 * (1 - fv) + 0.02) * (1 + 0.5 * Math.pow(1 - fv, 8)); const facet = 0.86 + 0.14 * Math.abs(Math.cos(a * 2.5 + seed + fv * 1.4)); const cr = n.ridged(ca * 1.7 + seed, sa * 1.7 + y / 46, 5), st = n.get(y / 7 + seed, ca * 0.6); r *= facet * (0.72 + 0.42 * cr) * (1 + 0.05 * Math.sign(st)); if (fv > 0.995) r = 0; return [dx + leanX * Math.pow(fv, 1.4) + ca * r, y, sa * r * 1.15]; }, true);
    add(spire(-27, 205, 40, 15, 2.2), cx, base, -s0); add(spire(30, 158, 38, -13, 7.7), cx, base, -s0 - 6); const b = chisel(707, 18); b.scale(12.5, 11, 13); add(b, cx + 2.5, base + 112, -s0 - 2); for (const [dx, H, R, ln, sd, dz] of [[86, 96, 27, 5, 4.1, 30], [-78, 66, 22, -7, 9.4, 14]]) add(spire(dx, H, R, ln, sd), cx, Math.min(m.height(cx + dx, s0 + dz), m.height(cx + dx, s0 + dz + 24)) - 8, -s0 - dz);
  }
}
export { depthMat };
