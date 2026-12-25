"""Sculpts the rider as signed distance fields, meshes it, skins it to our own skeleton and packs it.
Run: python3 tools/build_rider.py assets/rider.json    (numpy, scipy, scikit-image, fast-simplification)
Rider faces +Z in the bind pose, +Y up, left hand on +X. Metres. Boot soles sit on y = 0."""
import sys, json, base64, gzip
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
from skimage.measure import marching_cubes
import fast_simplification
F = np.float32
J = dict(hips=(0,.93,0), spine=(0,1.06,0), chest=(0,1.22,0), neck=(0,1.45,-.005), head=(0,1.54,.01),
  clavL=(.05,1.41,0), armL=(.185,1.40,0), foreL=(.385,1.20,0), handL=(.57,1.015,0),
  clavR=(-.05,1.41,0), armR=(-.185,1.40,0), foreR=(-.385,1.20,0), handR=(-.57,1.015,0),
  thighL=(.10,.90,0), shinL=(.145,.50,.02), footL=(.18,.10,-.01), thighR=(-.10,.90,0), shinR=(-.145,.50,.02), footR=(-.18,.10,-.01))
TIP = dict(hips='spine', spine='chest', chest='neck', neck='head', head=(0,1.75,.01), clavL='armL', armL='foreL', foreL='handL', handL=(.65,.935,0), thighL='shinL', shinL='footL', footL=(.18,.05,.14))
NAMES = list(J)
def tip(n):
    b = n[:-1]+'L' if n[-1]=='R' and n!='hips' else n
    t = TIP[b]; t = J[t] if isinstance(t,str) else t
    return np.array(t)*(np.array([-1,1,1]) if n[-1]=='R' else 1)
rs = np.random.RandomState(4)
G = gaussian_filter(rs.randn(64,64,64), 1.6, mode='wrap'); G = (G/G.std()*.5).astype(F)
def noise(p, sx, sy=None, sz=None, o=(0,0,0)):
    sy = sy or sx; sz = sz or sx
    c = [((p[i]/s + o[i])*8) % 64 for i,s in enumerate((sx,sy,sz))]
    return map_coordinates(G, [np.ravel(a) for a in c], order=1, mode='wrap').reshape(p[0].shape).astype(F)
def smin(a,b,k): h = np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*h - k*h*(1-h)
def smax(a,b,k): return -smin(-a,-b,k)
def ell(p,c,r):
    q=[(p[i]-c[i]) for i in range(3)]; k0=np.sqrt(sum((q[i]/r[i])**2 for i in range(3))); k1=np.sqrt(sum((q[i]/(r[i]**2))**2 for i in range(3)))+1e-6; return k0*(k0-1)/k1
def box(p,c,b,r):
    q=[np.abs(p[i]-c[i])-b[i]+r for i in range(3)]; return np.sqrt(sum(np.maximum(a,0)**2 for a in q))+np.minimum(np.maximum(np.maximum(q[0],q[1]),q[2]),0)-r
def cone(p,a,b,ra,rb,sz=1.):  # tapered capsule, returns distance and parameter
    a=np.array(a,F); b=np.array(b,F); d=b-a; L=float(d@d); q=[p[i]-a[i] for i in range(3)]; t=np.clip(sum(q[i]*d[i] for i in range(3))/L,0,1); e=[q[i]-t*d[i] for i in range(3)]; e[2]=e[2]*sz
    return np.sqrt(sum(x*x for x in e))-(ra+(rb-ra)*t), t
def ax(p): return [np.abs(p[0]),p[1],p[2]]  # mirror
def S(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)

# ---------------------------------------------------------------- parts
def torso_core(p, grow=0.):
    # rounded, slightly boxy trunk
    y=p[1]; hw=np.interp(y,[.78,.86,1.0,1.18,1.34,1.42,1.47],[.178,.188,.176,.19,.185,.135,.075]).astype(F); hd=np.interp(y,[.78,.86,1.0,1.18,1.34,1.43,1.47],[.132,.138,.128,.138,.125,.095,.07]).astype(F)
    e=2.5; r=(np.abs(p[0]/hw)**e+np.abs((p[2]+.004)/hd)**e)**(1/e); d=(r-1)*np.minimum(hw,hd)*.92
    d=smax(d, .795-y, .03); d=smax(d, y-1.475, .03); return d-grow
def jacket(p):
    q=ax(p); y=p[1]
    d=torso_core(p,.008)
    puff=np.sqrt(np.abs(np.sin(np.pi*(y-.80+.006*noise(p,.25))/.074))+.02); lower=1-S(1.215,1.245,y+.05*np.abs(p[0]))
    d=d-(.020*puff-.008)*lower
    d=d-.004*noise(p,.16,.05,.16)*(1-lower) - .006*noise(p,.10,.035,.10,(3,1,2))*lower
    # hem band
    d=smin(d, np.maximum(torso_core(p,-.002), np.abs(y-.80)-.018), .01)
    # sleeves
    s1,t1=cone(q,J['armL'],J['foreL'],.080,.068); s2,t2=cone(q,J['foreL'],J['handL'],.070,.054)
    al=t1*.28; be=t2*.262
    s1=s1-(.013*np.sqrt(np.abs(np.sin(np.pi*(al+.01)/.066))+.02)-.004)*S(.0,.25,t1); s2=s2-(.012*np.sqrt(np.abs(np.sin(np.pi*(be+.018)/.062))+.02)-.004)*(1-S(.86,.95,t2))
    fold=.007*noise(q,.05,.05,.12,(1,5,2)); sl=smin(s1-fold,s2-fold,.03)
    d=smin(d,sl,.045)
    # collar and folded hood on the back
    col=np.sqrt((p[0])**2+((p[2]+.002)*1.05)**2); c=np.maximum(np.abs(col-.078)-.017, np.abs(y-1.475+.12*p[2])-.045)-.006; d=smin(d,c,.02)
    h=ell(p,(0,1.44,-.118),(.135,.058,.075)); h=h-.010*noise(p,.09,.05,.09,(2,2,8)); hr=np.sqrt((np.sqrt(p[0]**2+(p[2]+.045)**2)-.118)**2+((y-1.475)*1.1)**2)-.026; hr=np.maximum(hr,p[2]-.02)
    d=smin(d,smin(h,hr,.03),.03)
    # storm flap, chest pocket
    d=smin(d, np.maximum(torso_core(p,.016+.010*lower), np.maximum(np.abs(p[0]-.012)-.018, -p[2])), .006)
    d=smin(d, box(p,(.095,1.30,.131),(.042,.032,.012),.008), .008)
    return d
def pants(p):
    q=ax(p); y=p[1]
    a,t1=cone(q,(.092,.90,0),(.140,.50,.02),.112,.094); b,t2=cone(q,(.140,.50,.02),(.178,.115,-.005),.094,.108)
    d=smin(a,b,.05); hip=ell(p,(0,.885,-.012),(.178,.115,.128)); d=smin(d,hip,.05)
    knee=np.exp(-((y-.50)/.10)**2); cuff=1-S(.13,.34,y)
    d=d-.010*noise(q,.10,.045,.10,(4,0,1))*(.4+knee+cuff) - .008*np.sin(y*88+6*noise(q,.12)+p[2]*18)*cuff*.8 - .005*noise(q,.05,.14,.05,(7,3,3))
    d=smin(d, box(q,(.222,.70,.0),(.016,.075,.058),.012), .012); d=smin(d, box(q,(.231,.765,.0),(.014,.016,.062),.007), .005)
    d=smin(d, box(q,(.146,.505,.105),(.052,.082,.018),.016), .02)
    d=smax(d, .098-y+.03*p[2], .012); return smax(d, y-.955, .02)
def boots(p):
    q=ax(p); x=q[0]-.18-.06*(q[2]); y=p[1]; z=p[2]
    pp=[x,y,z]
    foot=box(pp,(0,.058,.040),(.052,.048,.152),.045); shaft,_=cone(pp,(0,.08,-.055),(0,.27,-.045),.070,.066,.85); d=smin(foot,shaft,.05)
    d=smax(d,.014-y,.01); sole=box(pp,(0,.014,.036),(.056,.014,.158),.013); d=smin(d,sole,.004)
    lace=np.maximum(np.abs(x)-.022,-(z-.02)); d=d-.005*(np.abs(np.sin((y*.8-z*.6)*105)))*(lace<0)*S(.08,.12,y)
    return d
def bindings(p):
    q=ax(p); x=q[0]-.18-.06*q[2]; y=p[1]; z=p[2]; pp=[x,y,z]
    base=box(pp,(0,-.004,.0),(.062,.010,.125),.008)
    hb=np.maximum(np.abs(np.sqrt((x*.95)**2+(z+.045)**2)-.090)-.006, np.maximum(z+.075, np.abs(y-.135)-.125)); hb=smax(hb,np.abs(x)-.062+.12*np.maximum(y-.12,0),.01)
    side=np.maximum(np.abs(np.abs(x)-.064)-.005, np.maximum(np.abs(z+.02)-.10, np.abs(y-.018)-.022))
    def strap(zc,yc,w,tilt):
        s=boots_strap(pp); return np.maximum(np.abs(s-.004)-.005, np.maximum(np.abs((z-zc)*np.cos(tilt)+(y-yc)*np.sin(tilt))-w, .02-y))
    s1=strap(.085,.09,.020,.25); s2=strap(-.01,.13,.024,.85); return np.minimum.reduce([base,hb,side,s1,s2])
def boots_strap(pp):
    foot=box(pp,(0,.058,.040),(.052,.048,.152),.045); shaft,_=cone(pp,(0,.08,-.055),(0,.27,-.045),.070,.066,.85); return smin(foot,shaft,.05)
def mitts(p):
    q=ax(p); a=np.array(J['handL'],F); ux=np.array([.7071,-.7071,0],F); vy=np.array([.7071,.7071,0],F)
    r=[q[0]-a[0],q[1]-a[1],q[2]]; l=r[0]*ux[0]+r[1]*ux[1]; m=r[0]*vy[0]+r[1]*vy[1]; pp=[l,m,r[2]]
    palm=ell(pp,(.068,-.002,.006),(.078,.034,.052)); fing=ell(pp,(.118,-.014,.004),(.052,.031,.048)); th,_=cone(pp,(.035,-.004,.040),(.092,-.014,.078),.021,.018)
    d=smin(smin(palm,fing,.03),th,.018); cuff=np.maximum(np.sqrt(m*m+r[2]**2)-(.057+.10*np.maximum(-l,0)), np.abs(l+.018)-.034)-.004; d=smin(d,cuff,.012); return d-.003*noise(pp,.05,.05,.05)
def helmet(p):
    c=(0,1.665,-.004); y=p[1]; z=p[2]
    o=ell(p,c,(.121,.128,.142)); i=ell(p,c,(.103,.112,.124)); d=np.maximum(o,-i)
    d=smax(d, (1.585-y)-.9*np.maximum(-z,0)*.35, .012)
    face=box(p,(0,1.60,.14),(.088,.082,.10),.05); d=smax(d,-face,.012)
    brim=np.maximum(np.abs(ell(p,c,(.126,.133,.150)))-.006, np.maximum(np.abs(y-1.694)-.012-.05*np.maximum(z-.1,0), .06-z)); d=smin(d,brim,.012)
    q=ax(p); ear=ell(q,(.108,1.585,-.012),(.030,.062,.050)); d=smin(d,ear,.018)
    for x0 in (.030,.066): d=smax(d,-(box(q,(x0,1.785-.35*x0,-.02),(.007,.022,.055),.006)),.006)
    return d
def gaiter(p):
    y=p[1]; d=ell(p,(0,1.592,.024),(.082,.092,.092)); nose=ell(p,(0,1.612,.112),(.018,.026,.022)); d=smin(d,nose,.03); nk=np.maximum(np.sqrt(p[0]**2+(p[2]+.005)**2)-.066, np.abs(y-1.50)-.055); d=smin(d,nk,.05)
    return d-.006*np.sin(y*150+7*noise(p,.12))*(1-S(1.53,1.60,y)) - .003*noise(p,.06)
def head_fill(p): return ell(p,(0,1.655,.004),(.095,.11,.105))
def gshape(p,g=0.): # goggle outline on a curved front
    return ell(p,(0,1.655,.022),(.103+g,.150,.112+g*.8))
def gband(p): # outline in front view
    x=np.abs(p[0]); y=p[1]-1.655; nose=.030*np.exp(-(x/.022)**2); return np.maximum(np.sqrt(np.maximum(x-.052,0)**2+(np.maximum(np.abs(y)-.012,0))**2)-.034, -(y+.040-nose))
def lens(p): return smax(smax(np.abs(gshape(p,.012))-.004, gband(p)+.005,.003), .035-p[2],.004)
def frame(p):
    b=gband(p); f=np.maximum(np.maximum(np.abs(gshape(p,.004))-.013, np.abs(b)-.007), .030-p[2])
    y=p[1]-1.655+.02*np.minimum(p[2],0); st=np.maximum(np.maximum(np.abs(ell(p,(0,1.665,-.004),(.125,.132,.146)))-.004, np.abs(y)-.019), p[2]-.055); return np.minimum(f,st)
def pack(p):
    y=p[1]; z=p[2]
    b=box(p,(0,1.185,-.205),(.118,.155,.062),.045); b=b-.008*noise(p,.12,.09,.12); fl=box(p,(0,1.312,-.205),(.122,.040,.070),.030); d=smin(b,fl,.008); pk=box(p,(0,1.125,-.262),(.085,.070,.022),.018); d=smin(d,pk,.008)
    q=ax(p); st=np.maximum(np.maximum(np.abs(torso_core(p,.030))-.007, np.abs(q[0]-.098-.10*np.maximum(1.30-y,0))-.021), np.maximum(1.08-y, y-1.50)); st=np.maximum(st, np.where(z<-.10,1.0,-1.0)); ch=np.maximum(np.maximum(np.abs(torso_core(p,.034))-.005, np.abs(y-1.255)-.011), np.maximum(q[0]-.10,-z))
    return np.minimum(np.minimum(d,st),ch)
def roll(p): # little rolled blanket strapped on the pack
    r=np.sqrt((p[1]-1.385)**2+(p[2]+.222)**2); th=np.arctan2(p[1]-1.385,p[2]+.222); return np.maximum(r-.046-.003*np.sin(r*700+th), np.abs(p[0])-.135+.1*r)-.004-.003*noise(p,.08)

C = {k: np.array([int(v[i:i+2],16) for i in (0,2,4)]) for k,v in dict(rasp='B3123F',raspd='8E0E35',ink='16233F',ink2='243558',cream='EFE3CC',sand='C98A2B',sandd='A36C1E',choc='3A2A26',black='15171C',mint='2FA79B',coral='FF6A3D',grey='5B6472').items()}
def pick(cond,a,b): return np.where(cond[:,None],a,b)
def col_jacket(v):
    x,y,z=v.T; ax_=np.abs(x); c=np.tile(C['rasp'],(len(v),1)); sl=ax_>.21
    yoke=(y+.05*ax_>1.232)&~sl; c=pick(yoke,C['ink'],c); c=pick((np.abs(y+.05*ax_-1.226)<.009)&(ax_<.215),C['cream'],c); al=(ax_-.185)/.7071
    c=pick(sl&(al<.085),C['ink'],c); c=pick(sl&(np.abs(al-.095)<.010),C['cream'],c); c=pick(al>.51,C['ink'],c); c=pick(y<.822,C['ink'],c); c=pick((np.abs(x-.012)<.019)&(z>.08)&(y<1.23),C['raspd'],c); c=pick((y>1.40)&(z<-.10)&~sl,C['rasp'],c); return c
def col_pants(v): x,y,z=v.T; c=np.tile(C['sand'],(len(v),1)); c=pick((np.abs(np.abs(x)-.146)<.055)&(z>.095)&(np.abs(y-.505)<.085),C['sandd'],c); return pick(y<.135,C['choc'],c)
def col_boots(v): x,y,z=v.T; c=np.tile(C['cream'],(len(v),1)); c=pick(y<.028,C['choc'],c); return pick((np.abs(np.abs(x)-.18-.06*z)<.022)&(z>.02),C['ink'],c)
def col_mitts(v): l=(np.abs(v[:,0])-.57)*.7071-(v[:,1]-1.015)*.7071; return pick(l<.012,C['ink'],np.tile(C['cream'],(len(v),1)))
def col_helmet(v): x,y,z=v.T; c=np.tile(C['cream'],(len(v),1)); c=pick(np.abs(x)<.013,C['rasp'],c); return pick(y<1.625-.0*z,C['ink'],c)
def col_pack(v): x,y,z=v.T; c=np.tile(C['ink2'],(len(v),1)); c=pick((y>1.275)&(z<-.13),C['mint'],c); return pick((z<-.276)&(np.abs(x)<.012)|(z>-.1),C['black'],c)
one = lambda k: (lambda v: np.tile(C[k],(len(v),1)))
ARMS=['chest','clavL','armL','foreL','handL','clavR','armR','foreR','handR']
# name, sdf, bounds, voxel, target triangles, color, material (0 puffer 1 canvas 2 leather 3 hard shell 4 lens 5 knit), bones
PARTS=[('jacket',jacket,((-.66,.66),(.75,1.56),(-.26,.23)),.0062,15000,col_jacket,0,['hips','spine','chest','neck']+ARMS[1:]),
 ('pants',pants,((-.32,.32),(.06,.99),(-.19,.19)),.0062,9000,col_pants,1,['hips','thighL','shinL','thighR','shinR']),
 ('boots',boots,((-.32,.32),(-.01,.35),(-.17,.24)),.0055,4200,col_boots,2,['footL','footR','shinL','shinR']),
 ('bindings',bindings,((-.32,.32),(-.03,.28),(-.18,.17)),.0040,5200,one('black'),3,['footL','footR']),
 ('mitts',mitts,((-.76,.76),(.83,1.10),(-.09,.13)),.0050,3600,col_mitts,2,['handL','handR','foreL','foreR']),
 ('helmet',helmet,((-.16,.16),(1.49,1.83),(-.18,.18)),.0038,5200,col_helmet,3,['head']),
 ('gaiter',lambda p: np.minimum(gaiter(p),head_fill(p)),((-.12,.12),(1.42,1.78),(-.12,.16)),.0045,2600,one('ink2'),5,['head','neck']),
 ('frame',frame,((-.16,.16),(1.58,1.73),(-.18,.17)),.0032,3600,one('black'),3,['head']),
 ('lens',lens,((-.11,.11),(1.60,1.71),(.02,.17)),.0030,1800,one('coral'),4,['head']),
 ('pack',pack,((-.17,.17),(1.0,1.53),(-.31,.20)),.0052,5600,col_pack,1,['chest','spine']),
 ('roll',roll,((-.16,.16),(1.31,1.46),(-.29,-.15)),.0050,900,one('coral'),5,['chest'])]
def union(P):
    p=[P[:,0].astype(F),P[:,1].astype(F),P[:,2].astype(F)]; d=None
    for n,f,b,*_ in PARTS:
        if n in('lens','frame'): continue
        m=np.all([(p[i]>b[i][0]-.12)&(p[i]<b[i][1]+.12) for i in range(3)],axis=0); v=np.full(len(P),.12,F); 
        if m.any(): v[m]=f([a[m] for a in p])
        d=v if d is None else np.minimum(d,v)
    return d
def weights(v,bones):
    D=[]
    for b in bones:
        a=np.array(J[b]); t=tip(b); d=t-a; q=v-a; s=np.clip((q@d)/(d@d),0,1); D.append(np.linalg.norm(q-s[:,None]*d,axis=1))
    D=np.array(D).T; m=D.min(1,keepdims=True); W=np.exp(-(D-m)/.028); 
    for j,b in enumerate(bones): # no bleeding across the body
        if b[-1]=='L' and b!='hips': W[:,j]*=v[:,0]>-.01
        if b[-1]=='R': W[:,j]*=v[:,0]<.01
        if b.startswith('clav'): W[:,j]*=.6
    o=np.argsort(-W,axis=1)[:,:4]; w=np.take_along_axis(W,o,1); 
    if o.shape[1]<4: pad=4-o.shape[1]; o=np.pad(o,((0,0),(0,pad))); w=np.pad(w,((0,0),(0,pad)))
    w/=w.sum(1,keepdims=True); idx=np.array([NAMES.index(b) for b in bones])[o]; wi=np.round(w*255).astype(int); wi[:,0]+=255-wi.sum(1); return idx.astype(np.uint8),wi.astype(np.uint8)
out={'bones':NAMES,'joints':[list(map(float,J[n])) for n in NAMES],'tips':[list(map(float,tip(n))) for n in NAMES],'parts':[]}
buf=dict(pos=[],nrm=[],col=[],si=[],sw=[],idx=[]); base=0
for name,f,b,h,target,col,mat,bones in PARTS:
    axes=[np.arange(b[i][0],b[i][1]+h,h,dtype=F) for i in range(3)]; P=np.meshgrid(*axes,indexing='ij'); d=f(P).astype(F)
    if not (d<0).any(): print('EMPTY',name); continue
    v,t,_,_=marching_cubes(d,0,spacing=(h,)*3); v=v+np.array([b[i][0] for i in range(3)]); n0=len(t)
    if n0>target: v,t=fast_simplification.simplify(v.astype(F),t.astype(np.int32),1-target/n0,agg=4)
    g=np.zeros_like(v); e=h*.9
    for i in range(3):
        a=v.astype(F).copy(); a[:,i]+=e; c=v.astype(F).copy(); c[:,i]-=e; g[:,i]=f([a[:,0],a[:,1],a[:,2]])-f([c[:,0],c[:,1],c[:,2]])
    n=g/(np.linalg.norm(g,axis=1,keepdims=True)+1e-9)
    fn=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]); flip=(np.einsum('ij,ij->i',fn,n[t[:,0]]+n[t[:,1]]+n[t[:,2]])<0); t=t.copy(); t[flip]=t[flip][:,::-1]
    ao=np.ones(len(v))
    for r,w in((.012,.35),(.03,.35),(.065,.3)): ao-=w*np.clip(1-union(v+n*r)/r,0,1)
    ao=np.clip(ao,.12,1); si,sw=weights(v,bones); c=col(v)
    buf['pos'].append(np.round(v*17000).astype(np.int16)); buf['nrm'].append(np.concatenate([np.round(n*127),np.round(ao[:,None]*127)],1).astype(np.int8)); buf['col'].append(np.concatenate([c,np.full((len(v),1),mat*40)],1).astype(np.uint8)); buf['si'].append(si); buf['sw'].append(sw); buf['idx'].append((t+base).astype(np.uint32))
    out['parts'].append(dict(name=name,start=sum(len(q) for q in buf['idx'][:-1])*3,count=len(t)*3)); base+=len(v); print(name,n0,'->',len(t),len(v))
for k in buf: out[k]=base64.b64encode(gzip.compress(np.concatenate(buf[k]).tobytes(),9)).decode()
json.dump(out,open(sys.argv[1],'w')); print('verts',base,'json KB',len(json.dumps(out))//1024)
