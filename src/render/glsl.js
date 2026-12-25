// One lighting model for the whole mountain, so everything sits in the same air.
export const COMMON = /* glsl */`
precision highp float; precision highp sampler2DShadow;
uniform float uTime,uGlowK,uCloudY,uClouds,uShOn,uDetail; uniform vec3 uCam,uSunDir,uSunCol,uAmb,uBounce,uZen,uHor,uGlow,uFogCol,uCloudC,uRider; uniform vec4 uFogP,uArea,uTrC0,uTrC1;
uniform sampler2D uNoise,uNoiseG,uTr0,uTr1; uniform sampler2DShadow uSh0,uSh1,uSh2; uniform mat4 uShM[3];
#define sat(x) clamp(x,0.,1.)
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
vec3 skyBase(vec3 d){ float h=max(d.y,0.); vec3 c=mix(uHor,uZen,1.-exp(-h*3.4)); float m=max(dot(d,uSunDir),0.);
  c+=uGlow*uGlowK*(.55*pow(m,5.)*exp(-h*1.2)+.55*pow(m,24.)+.9*pow(m,160.)); return mix(c,uFogCol*.9,smoothstep(.02,-.25,d.y)); }
vec3 fogColor(vec3 d){ float m=max(dot(d,uSunDir),0.); return uFogCol+uGlow*uGlowK*(.34*pow(m,4.)+.42*pow(m,20.)); }
vec3 fog(vec3 c,vec3 p){ vec3 v=p-uCam; float L=length(v); vec3 d=v/max(L,1e-3); float fy=uFogP.y*v.y; float k=abs(fy)>1e-3?(1.-exp(-fy))/fy:1.; float o=uFogP.x*L*clamp(k,.0,5.); float f=1.-exp(-o);
  c=mix(c,fogColor(d),f); float cl=sat((uCloudY-p.y)/26.+.1); return mix(c,mix(uCloudC*(.62+.2*uSunDir.y)*mix(vec3(.72,.84,1.),vec3(1.),.6),fogColor(d),.6*smoothstep(80.,400.,L)),cl*cl*sat(L/60.)); }
float shTap(sampler2DShadow s,vec3 q,float r,float a){ float t=0.; for(int i=0;i<9;i++){ float k=(float(i)+.5)/9.,b=a+float(i)*2.39996; t+=texture(s,vec3(q.xy+vec2(cos(b),sin(b))*sqrt(k)*r,q.z)); } return t/9.; }
float shadow(vec3 p,vec3 n,vec2 frag){ if(uShOn<.5) return 1.; float a=fract(52.98*fract(dot(frag,vec2(.0671,.00584))))*6.283; vec3 q; float s=1.;
  q=(uShM[0]*vec4(p+n*.018,1.)).xyz; vec2 e=abs(q.xy-.5); float f0=smoothstep(.5,.44,max(e.x,e.y)); if(f0>0.&&q.z<1.) s=mix(1.,shTap(uSh0,q-vec3(0,0,.0004),.0012,a),f0);
  if(uShOn>1.5){ q=(uShM[1]*vec4(p+n*.09,1.)).xyz; e=abs(q.xy-.5); float f=smoothstep(.5,.45,max(e.x,e.y)); if(f>0.&&q.z<1.) s=min(s,mix(1.,shTap(uSh1,q-vec3(0,0,.0006),.0012,a),f)); else if(uShOn>2.5){ q=(uShM[2]*vec4(p+n*.3,1.)).xyz; e=abs(q.xy-.5); f=smoothstep(.5,.42,max(e.x,e.y)); if(f>0.&&q.z<1.) s=min(s,mix(1.,texture(uSh2,q-vec3(0,0,.0012)),f)); } }
  return s; }
vec3 ambient(vec3 n){ float up=n.y*.5+.5; return mix(uBounce*.62,uAmb,up)+uGlow*uGlowK*.05*max(dot(n,uSunDir),0.); }
vec4 nz(vec2 p){ return texture2D(uNoise,p); }
// three-axis noise for rock, ice and bark
vec4 tri(vec3 p,vec3 n){ vec3 w=pow(abs(n),vec3(4.)); w/=w.x+w.y+w.z; return texture2D(uNoise,p.zy)*w.x+texture2D(uNoise,p.xz)*w.y+texture2D(uNoise,p.xy)*w.z; }
// slopes of the noise in world space: triG(p,n,k,soft,ridge) for heights soft*R + ridge*B sampled at p*k
vec4 ng(vec2 p){ return texture2D(uNoiseG,p); }
vec3 triG(vec3 p,vec3 n,vec3 k,float a,float b){ vec3 w=pow(abs(n),vec3(4.)); w/=w.x+w.y+w.z; vec3 q=p*k; vec4 x=ng(q.zy),y=ng(q.xz),z=ng(q.xy); vec2 X=x.xy*a+x.zw*b,Y=y.xy*a+y.zw*b,Z=z.xy*a+z.zw*b; return (vec3(0.,X.y,X.x)*w.x+vec3(Y.x,0.,Y.y)*w.y+vec3(Z.x,Z.y,0.)*w.z)*k; }
vec3 rel(vec3 n,vec3 g){ return normalize(n-(g-n*dot(g,n))); }
#ifndef VS
vec3 bump(vec3 n,vec3 p,float h,float k){ vec3 dx=dFdx(p),dy=dFdy(p); vec3 r1=cross(dy,n),r2=cross(n,dx); float det=dot(dx,r1); vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(det)*n-k*g); }
#endif
float sparkle(vec3 p,vec3 n,vec3 v,float dist){ // cells of about constant screen size, each with its own tiny mirror
  float lod=log2(max(dist*.0042,.006)); float l0=floor(lod),f=lod-l0,o=0.; vec3 h=normalize(uSunDir+v);
  for(int i=0;i<2;i++){ float s=exp2(l0+float(i)); vec3 c=floor(p/s); vec3 r=h33(c+17.*l0+float(i)*31.); vec3 m=normalize(n+(r-.5)*1.5); vec3 q=fract(p/s)-.5-(r.zxy-.5)*.5; float d=smoothstep(.36,.05,length(q)); o+=d*pow(max(dot(m,h),0.),260.)*(i==0?1.-f:f); } return min(o,1.); }
vec3 snowLight(vec3 p,vec3 n,vec3 v,float sh,float ao,float thin,float grain){ float nl=dot(n,uSunDir); const float w=.36; float D=max(nl+w,0.)/(1.+w); D*=D*.35+.65; float vis=sh*smoothstep(-.36,.02,nl);
  vec3 sss=vec3(.60,.80,1.)*max(w-abs(nl-.06),0.)*.42; vec3 alb=vec3(.905,.93,.965)*(1.-grain*.07);
  float back=pow(max(dot(-v,uSunDir),0.),4.); vec3 c=alb*(uSunCol*(D*.56*vis)+uSunCol*sss*vis*.5+ambient(n)*ao); c+=uSunCol*vec3(1.,.93,.86)*back*thin*mix(.25,1.,sh)*.5;
  vec3 h=normalize(uSunDir+v); float fr=pow(1.-max(dot(n,v),0.),5.); c+=uSunCol*vis*(.05*pow(max(dot(n,h),0.),28.)+fr*.10*back); c+=skyBase(reflect(-v,n))*fr*.12*ao; return c; }
`;
export const SKIN = /* glsl */`
uniform mat4 uBones[19]; attribute vec4 aSi; attribute vec4 aSw;
mat4 skinM(){ return uBones[int(aSi.x+.5)]*aSw.x+uBones[int(aSi.y+.5)]*aSw.y+uBones[int(aSi.z+.5)]*aSw.z+uBones[int(aSi.w+.5)]*aSw.w; }
`;
export const VCOMMON = '#define VS\n' + COMMON;
