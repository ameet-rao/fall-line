import * as THREE from 'three';
import { U, SUN_KEYS, sunDirAt } from './env.js';
import { COMMON, VCOMMON } from './glsl.js';
import { CHUNK, S_MIN, S_MAX, buildChunk } from '../sim/chunker.js';

const VERT = VCOMMON + /* glsl */`
attribute vec4 aN; attribute vec4 aInfo; varying vec3 vP; varying vec3 vN; varying float vVis; varying vec4 vI;
void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=aN.xyz; vVis=aN.w; vI=aInfo; gl_Position=projectionMatrix*viewMatrix*w; }`;
const FRAG = COMMON + /* glsl */`
varying vec3 vP; varying vec3 vN; varying float vVis; varying vec4 vI;
vec4 trailAt(vec2 p,out float k){ vec2 q=(p-uTrC0.xy)/uTrC0.z; float e=max(abs(q.x),abs(q.y)); vec2 q1=(p-uTrC1.xy)/uTrC1.z; float e1=max(abs(q1.x),abs(q1.y)); float a=smoothstep(.5,.44,e); vec4 c=vec4(0.); k=a; if(e1<.5) c=texture2D(uTr1,q1+.5)*smoothstep(.5,.42,e1); if(e<.5) c=mix(c,texture2D(uTr0,q+.5),a); return c; }
float H(vec2 p){ vec2 q=(p-uTrC0.xy)/uTrC0.z+.5; vec4 t=texture2D(uTr0,q); return t.g*.085-t.r*.17; }
float H1(vec2 p){ vec2 q=(p-uTrC1.xy)/uTrC1.z+.5; vec4 t=texture2D(uTr1,q); return t.g*.07-t.r*.15; }
void main(){
  vec3 V=uCam-vP; float dist=length(V); V/=dist; vec3 N0=normalize(vN),N=N0; vec2 p=vP.xz; float steep=1.-N0.y;
  float near=smoothstep(60.,8.,dist), mid=smoothstep(260.,40.,dist);
  // the carved trench: parallax first, so close-ups have real depth
  float inTr=0.; vec2 tp=p; float tk; 
  { vec2 q=abs(p-uTrC0.xy)/uTrC0.z; if(max(q.x,q.y)<.47&&uDetail>.5&&dist<16.){ vec2 st=-V.xz/max(V.y,.22)*.19/8.; float h=.06; vec2 c=p-st*2.6; for(int i=0;i<8;i++){ h-=.028; if(H(c)>h-.0) break; c+=st; } tp=mix(p,c,smoothstep(16.,9.,dist)); } }
  vec4 tr=trailAt(tp,tk);
  // fine relief: wind crust, ripples, grain
  vec4 a=nz(p*.071),b=nz(p*.31+.37),g=nz(p*1.7); float rip=nz(vec2(p.x*.035+a.r*.16,p.y*.17)).b, rip2=nz(vec2(p.x*.11+a.r*.3,p.y*.52)).b; float ridge=uArea.y*.0+vI.w;
  float und=1.-sat(max(tr.r,tr.g)*1.5), far=mix(.25,1.,smoothstep(900.,120.,dist))*mix(.45,1.,und);
  vec4 g1=ng(p*.017),g2=ng(p*.071),g3=ng(p*.31+.37),g4=ng(vec2(p.x*.035+a.r*.16,p.y*.17)),g5=ng(vec2(p.x*.11+a.r*.3,p.y*.52)),g6=ng(p*1.7),g7=ng(p*5.3);
  vec2 G=g1.xy*.017*1.9+g2.xy*.071*.34+g3.xy*.31*.042*mid+g4.zw*vec2(.035,.17)*(.05+.20*ridge)*mid+g5.zw*vec2(.11,.52)*(.014+.045*ridge)*near; if(uDetail>.5&&dist<16.) G+=(g6.xy*1.7*.008+g7.xy*5.3*.0028)*smoothstep(16.,3.,dist);
  N=normalize(N0-vec3(G.x,0.,G.y)*far);
  float ao=1.,tsh=1.;
  if(tr.r+tr.g>.004){ bool n0=tk>.5; float e=n0?.045:.17; vec2 g0; if(n0) g0=vec2(H(tp+vec2(e,0))-H(tp-vec2(e,0)),H(tp+vec2(0,e))-H(tp-vec2(0,e))); else g0=vec2(H1(tp+vec2(e,0))-H1(tp-vec2(e,0)),H1(tp+vec2(0,e))-H1(tp-vec2(0,e)));
    g0/=2.*e; N=normalize(N-vec3(g0.x,0.,g0.y)*1.25); ao=1.-tr.r*.42; N=normalize(N+vec3(g.g-.5,0.,g.r-.5)*.5*(tr.r+tr.g*1.4)*near);
    if(n0&&uDetail>.5){ vec2 L=uSunDir.xz/max(length(uSunDir.xz),.01); float tn=uSunDir.y/max(length(uSunDir.xz),.01),h0=H(tp); for(int i=1;i<7;i++){ float t=.055*float(i); tsh=min(tsh,1.-sat((H(tp+L*t)-h0-tn*t*.8)*30.)); } } }
  // rock where it is too steep for snow to hold
  float rn=tri(vP*.021,N0).r, rr=tri(vP*.09,N0).b; float rock=smoothstep(.30,.40,steep+(rn-.5)*.42+(rr-.5)*.16+vI.z*.03-.02*(1.-vI.z)); rock*=smoothstep(.16,.24,steep);
  float nl=dot(N0,uSunDir); float sh=smoothstep(.12,.88,vVis)*smoothstep(-.06,.05,nl); float dyn=dist<240.?shadow(vP,N0,gl_FragCoord.xy):1.; sh=min(sh,dyn)*tsh;
  float thin=smoothstep(.015,.09,(rip2-.5)*.2*ridge+tr.g*.5)*.6+.10;
  vec3 c=snowLight(vP,N,V,sh,ao,thin,g.g);
  // fresh glitter
  if(dist<70.){ float s=sparkle(vP,N,V,dist)*smoothstep(70.,12.,dist)*(1.-rock)*smoothstep(-.05,.2,dot(N,uSunDir)); c+=uSunCol*s*(.10+sh)*2.6; }
  // groomers' blue dye on the jump lips
  float dye=smoothstep(.35,.8,vI.x+ (b.r-.5)*.5)*step(.02,vI.x); c=mix(c,c*vec3(.16,.42,.92),dye*.72*(1.-tr.r*.6));
  if(rock>.001){ vec4 r1=tri(vP*.055,N0),r2=tri(vP*.27,N0); float st=nz(vec2(vP.y*.05+r1.r*.4,vP.x*.004)).b; vec3 rc=mix(vec3(.050,.056,.070),vec3(.155,.150,.152),r1.r*.55+st*.45); rc=mix(rc,vec3(.13,.095,.075),sat(r1.a*1.4-.7)*.6); vec3 rnm=rel(N0,triG(vP,N0,vec3(.055),.8,1.6)+triG(vP,N0,vec3(.021,.030,.021),2.4,3.5)+triG(vP,N0,vec3(.27),.16,.15)*mid); float d=max(dot(rnm,uSunDir),0.);
    vec3 rk=rc*(uSunCol*d*sh*1.05+ambient(rnm)*.9*(.55+.45*r1.b)); float ledge=smoothstep(.62,.80,rnm.y+(r2.r-.5)*.3); rk=mix(rk,snowLight(vP,rnm,V,sh,1.,.1,0.),ledge*.85); c=mix(c,rk,rock); }
  gl_FragColor=vec4(fog(c,vP),1.);
}`;

export class Terrain {
  constructor(mtn, scene, { onReady } = {}) {
    this.m = mtn; this.group = new THREE.Group(); scene.add(this.group); this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: U }); this.count = Math.ceil((S_MAX - S_MIN) / CHUNK); this.slots = Array.from({ length: this.count }, () => ({ lods: [], shown: null })); this.pending = new Map(); this.sunAt = (s) => sunDirAt(mtn.areaWeights(s)); this.workers = []; this.queue = []; this.maxLod0 = 2;
    try { for (let i = 0; i < 2; i++) { const w = new Worker(new URL('../sim/chunk.worker.js', import.meta.url), { type: 'module' }); w.busy = false; w.up = false; w.onmessage = (e) => { if (e.data.ready) { w.up = true; this.pump(); return; } w.busy = false; this._add(e.data); this.pump(); }; w.onerror = () => { w.dead = true; w.busy = false; for (const k of [...this.pending.keys()]) if (this.pending.get(k) === w) this.pending.delete(k); }; w.postMessage({ seed: mtn.seed, sun: SUN_KEYS }); this.workers.push(w); } } catch { this.workers = []; }
  }
  _add(d) { this.pending.delete(d.index * 8 + d.lod); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3)); g.setAttribute('aN', new THREE.BufferAttribute(d.nrm, 4, true)); g.setAttribute('aInfo', new THREE.BufferAttribute(d.info, 4, true)); g.setIndex(new THREE.BufferAttribute(d.idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (d.lo + d.hi) / 2, -CHUNK / 2), Math.hypot(432, CHUNK, (d.hi - d.lo) / 2)); const o = new THREE.Mesh(g, this.mat); o.position.set(d.x, d.y, d.z); o.visible = false; o.matrixAutoUpdate = false; o.updateMatrix(); this.group.add(o); this.slots[d.index].lods[d.lod] = o; }
  _want(s, cb) { for (let i = 0; i < this.count; i++) { const a = S_MIN + i * CHUNK, d = Math.max(0, a - s, s - a - CHUNK); if (a + CHUNK < s - 330) continue; if (d > 2100) continue; cb(i, d < 12 + 40 * (this.maxLod0 - 1) ? 0 : d < 190 ? 1 : d < 560 ? 2 : 3, d); } }
  pump() { for (const w of this.workers) { if (w.busy || !w.up || w.dead || !this.queue.length) continue; const q = this.queue.shift(), key = q.index * 8 + q.lod; if (this.pending.has(key)) continue; this.pending.set(key, w); w.busy = true; w.postMessage(q); } }
  update(s, sync = false) {
    const q = []; this._want(s, (i, lod, d) => { const S = this.slots[i]; if (!S.lods[lod]) q.push({ index: i, lod, d: d + (S.lods.some(Boolean) ? 40 : 0) }); if (lod > 0 && d < 260 && !S.lods[lod - 1]) q.push({ index: i, lod: lod - 1, d: d + 300 }); let use = S.lods[lod]; if (!use) for (let k = 1; k < 4 && !use; k++) use = S.lods[lod + k] || S.lods[lod - k]; if (use !== S.shown) { if (S.shown) S.shown.visible = false; if (use) use.visible = true; S.shown = use || null; } });
    for (let i = 0; i < this.count; i++) { const a = S_MIN + i * CHUNK, S = this.slots[i]; if (a + CHUNK < s - 330 || a - s > 2100) { if (S.shown) { S.shown.visible = false; S.shown = null; } for (let k = 0; k < 2; k++) if (S.lods[k]) { S.lods[k].geometry.dispose(); this.group.remove(S.lods[k]); S.lods[k] = null; } } }
    q.sort((a, b) => a.d - b.d); this.queue = q.filter((o) => !this.pending.has(o.index * 8 + o.lod)); const alive = this.workers.some((w) => !w.dead);
    if (sync || !alive) { let n = sync ? 1e9 : 1; while (this.queue.length && n-- > 0) { const o = this.queue.shift(); this._add(buildChunk(this.m, o.index, o.lod, this.sunAt)); } if (sync) this.update(s); } else this.pump();
  }
  ready(s) { let have = 0, need = 0; this._want(s, (i, lod) => { need++; if (this.slots[i].lods.some(Boolean)) have++; }); return have / need; }
}
