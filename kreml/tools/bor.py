# Боровицкая башня заново: python3 bor.py <год…> — правит raw5/<год>.bin после dump5.mjs.
# Контур, ярусы и высоты — из OpenStreetMap (building:part), детали — по фотографиям: слева от башни стрельница той же высоты,
# что и нижний ярус; ворота в её скошенном фасаде, внутри Кремля — вторая арка; выше четыре яруса с карнизами, восьмерик и шатёр.
import sys, math, numpy as np, mapbox_earcut as earcut
sys.path.insert(0,'/home/claude/work')
from lvl import level
S=.125; ID=21
def mat(h,k=0): return ((h>>16)&255)|(((h>>8)&255)<<8)|((h&255)<<16)|(k<<24)
BR=mat(0xb64c38,20); BRD=mat(0x9a3c2c); WH=mat(0xf6ebd6); LIME=mat(0xe9dfca,11); WIN=mat(0x3a4648); DARK=mat(0x2a2524); GRN=mat(0x2d594b); GRL=mat(0x4d7d6a); ROOF=mat(0x5d5f58); GOLD=mat(0xe9a42e,2); SOF=mat(0xb77a58,11); IRON=mat(0x324342)
O=np.array([(-302.9,294.1),(-314.4,301.1),(-321.6,289.0),(-318.0,280.9),(-312.2,278.1)]); H=16.5; TC=(-312.32,290.9); ANG=math.radians(-30.64)
Y0=level(-312.6,291)+.39
T=[]
def tri(a,b,c,m): T.append((a,b,c,m))
def quad(a,b,c,d,m): tri(a,b,c,m); tri(a,c,d,m)
class Fr:
    "фасад: x — вдоль, y — вверх от подошвы, z — наружу"
    def __init__(s,o,d,n): s.o,s.d,s.n=np.array(o,float),np.array(d,float),np.array(n,float)
    def P(s,x,y,z=0.): p=s.o+s.d*x+s.n*z; return (p[0],Y0+y,p[1])
    def box(s,x0,x1,y0,y1,z0,z1,m,back=False):
        P=s.P; A=[P(x0,y0,z1),P(x1,y0,z1),P(x1,y1,z1),P(x0,y1,z1)]; B=[P(x0,y0,z0),P(x1,y0,z0),P(x1,y1,z0),P(x0,y1,z0)]
        quad(*A,m); quad(A[3],A[2],B[2],B[3],m); quad(A[1],A[0],B[0],B[1],m); quad(A[0],A[3],B[3],B[0],m); quad(A[2],A[1],B[1],B[2],m)
        if back: quad(*B[::-1],m)
    def flat(s,p,z,m):
        v=np.array(p,float); 
        for q in earcut.triangulate_float64(v,np.array([len(v)],dtype=np.uint32)).reshape(-1,3): tri(*[s.P(*v[k],z) for k in q],m)
    def arch(s,x,y,w,h,z,m,n=8): s.flat(prof(x,y,w,h,n),z,m)
    def ring(s,x,y,w,h,b,z,m,n=10,t=0.,foot=None):
        "наличник шириной b вокруг арки w×h; t — выступ"
        a,c=prof(x,y,w,h,n),prof(x,y,w+2*b,h+b,n)
        for k in range(len(a)-1):
            quad(s.P(*a[k],z),s.P(*c[k],z),s.P(*c[k+1],z),s.P(*a[k+1],z),m)
            if t: quad(s.P(*c[k],z),s.P(*c[k],z-t),s.P(*c[k+1],z-t),s.P(*c[k+1],z),m)
    def disc(s,x,y,r,z,m,n=14,r0=0):
        c=[(x+r*math.cos(2*math.pi*k/n),y+r*math.sin(2*math.pi*k/n)) for k in range(n)]
        for k in range(n):
            j=(k+1)%n
            if r0: i0,i1=[(x+(q[0]-x)*r0/r,y+(q[1]-y)*r0/r) for q in(c[k],c[j])]; quad(s.P(*i0,z),s.P(*c[k],z),s.P(*c[j],z),s.P(*i1,z),m)
            else: tri(s.P(x,y,z),s.P(*c[k],z),s.P(*c[j],z),m)
def prof(x,y,w,h,n=8):
    r=w/2; ys=y+h-r; return [(x-r,y)]+[(x-r*math.cos(math.pi*k/n),ys+r*math.sin(math.pi*k/n)) for k in range(n+1)]+[(x+r,y)]
cen=O.mean(0)
def facade(i):
    a,b=O[i],O[(i+1)%5]; d=(b-a)/np.hypot(*(b-a)); n=np.array([d[1],-d[0]]); 
    if n@(a-cen)<0: n=-n
    f=Fr(a,d,n); f.L=float(np.hypot(*(b-a))); return f
RIV,WEST,OUT,NOR,INN=[facade(i) for i in range(5)]      # к реке, на запад, ворота наружу, северный торец, внутренний
GW,GH=4.6,6.7                                              # ширина и высота проезда
gx_out,gx_in=OUT.L*.49,3.95                        # ось ворот вдоль фасада
def wall(f,holes=()):
    p=[(0,-3.6)]
    for x in holes: p+=prof(x,-3.6,GW,GH+3.6,12)
    p+=[(f.L,-3.6),(f.L,H),(0,H)]; f.flat(p,0,BR)
    cuts=[(0,f.L)]
    for x in holes: cuts=[(0,x-GW/2-.55),(x+GW/2+.55,f.L)]
    for a,b in cuts:
        if b-a>.15: f.box(a-(.14 if a==0 else 0),b+(.14 if b==f.L else 0),-3.6,1.15,0,.14,LIME)
    f.box(-.1,f.L+.1,12.75,12.97,0,.1,WH)
    f.box(-.16,f.L+.16,15.45,15.62,0,.16,WH); f.box(-.3,f.L+.3,15.95,H,0,.3,BR); f.box(-.36,f.L+.36,H,H+.14,-.4,.36,WH)
    n=int(f.L/.86)
    for k in range(n): x=(k+.5)*f.L/n; f.box(x-.17,x+.17,15.62,15.95,0,.26,BRD)
def window(f,x,y,w=.72,h=1.2,trim=True):
    f.arch(x,y,w,h,.05,WIN,6)
    if trim: f.ring(x,y,w,h,.13,.07,WH,6)
for f in(RIV,WEST,NOR): wall(f)
wall(OUT,[gx_out]); wall(INN,[gx_in])
for y in(4.3,8.0,10.8):
    for q in(.24,.5,.76): window(RIV,RIV.L*q,y)
for y in(4.6,8.4):
    for q in(.3,.62): window(WEST,WEST.L*q,y)
window(WEST,WEST.L*.3,10.9); window(WEST,WEST.L*.62,10.9)
for y,qs in((4.4,(8.6,10.6,13.4,15.4)),(8.0,(8.6,12.0,15.4)),(10.9,(8.6,12.0,15.4))):
    for x in qs: window(INN,x,y,.62,1.0,y>5)
INN.arch(gx_in,8.6,1.7,3.0,.03,BRD); INN.ring(gx_in,8.6,1.7,3.0,.18,.09,BR,8,.09)
for x in(gx_out-1.9,gx_out+1.9): OUT.box(x-.12,x+.12,9.2,10.6,0,.03,DARK)
OUT.disc(gx_out,10.05,.62,.1,mat(0xd9c9a0)); OUT.disc(gx_out,10.05,.95,.14,WH,16,.62)                      # круглая икона над воротами
for f,x in((OUT,1.05),(OUT,OUT.L-1.05),(WEST,WEST.L-1.1)): f.box(x-.42,x+.42,9.5,10.5,0,.1,WH); f.box(x-.3,x+.3,9.62,10.38,.1,.13,mat(0xcfc2a6))   # белокаменные плиты с гербами
for f in(OUT,WEST,INN,RIV,NOR):                             # угловые лопатки
    for a,b in((0,.55),(f.L-.55,f.L)): f.box(a-.12*(a==0),b+.12*(b==f.L),1.15,15.45,0,.12,BR)
for f,x in((OUT,gx_out),(INN,gx_in)):
    f.ring(x,-1.2,GW,GH+1.2,.5,.2,WH,14,.2)
    for s in(-1,1): f.box(x+s*(GW/2+.28)-.32,x+s*(GW/2+.28)+.32,-3.6,1.5,0,.27,LIME)
# своды проезда: от наружного фасада внутрь, с поворотом
P0=OUT.o+OUT.d*gx_out; P1=INN.o+INN.d*gx_in; n0,n1=-OUT.n,INN.n
M=np.array([[n0[0],n1[0]],[n0[1],n1[1]]]); t,s_=np.linalg.solve(M,P1-P0); K=P0+n0*t; print('поворот проезда',K.round(2),'ходы',round(t,2),round(s_,2))
c=np.array([n0,n1]); lat=lambda d:np.array([-d[1],d[0]]); m=lat(n0)+lat(n1); m=m/np.hypot(*m); m=m/(m@lat(n0))
pr=prof(0,-1.2,GW,GH+1.2,12); st=[(P0,lat(n0)),(K,m),(P1,lat(n1))]
for (a,la),(b,lb) in zip(st,st[1:]):
    for (x0,y0),(x1,y1) in zip(pr,pr[1:]):
        w=lambda p,l,x,y:(p[0]+l[0]*x,Y0+y,p[1]+l[1]*x); side=max(y0,y1)<=GH-GW/2+.01
        if side:                                            # белокаменный цоколь и кирпич выше
            lo,hi=min(y0,y1),max(y0,y1); x=x0
            quad(w(a,la,x,lo),w(b,lb,x,lo),w(b,lb,x,1.3),w(a,la,x,1.3),LIME); quad(w(a,la,x,1.3),w(b,lb,x,1.3),w(b,lb,x,hi),w(a,la,x,hi),BR)
        else: quad(w(a,la,x0,y0),w(b,lb,x0,y0),w(b,lb,x1,y1),w(a,la,x1,y1),SOF)
# плоская кровля нижнего яруса
for q in earcut.triangulate_float64(O,np.array([5],dtype=np.uint32)).reshape(-1,3): tri(*[(O[k][0],Y0+H,O[k][1]) for k in q],ROOF)
# ярусы
ax=np.array([math.cos(ANG),math.sin(ANG)]); az=np.array([-ax[1],ax[0]]); C=np.array(TC)
def sides(hx,hz):
    for d,n,l,o in((az,ax,hz,hx),(-ax,az,hx,hz),(-az,-ax,hz,hx),(ax,-az,hx,hz)):
        f=Fr(C+n*o-d*l,d,n); f.L=2*l; yield f
def tier(hx,hz,y0,y1,nw,wh,yw,big):
    for f in sides(hx,hz):
        f.flat([(0,y0),(f.L,y0),(f.L,y1),(0,y1)],0,BR)
        f.box(-.1,f.L+.1,y0+.02,y0+.42,0,.1,LIME)
        f.box(-.1,f.L+.1,y1-1.16,y1-1.02,0,.1,WH); f.box(-.2,f.L+.2,y1-.62,y1-.12,0,.2,BR); f.box(-.3,f.L+.3,y1-.12,y1+.06,-.3,.3,WH)
        k=int(f.L/.62)
        for i in range(k): x=(i+.5)*f.L/k; f.box(x-.13,x+.13,y1-1.02,y1-.62,0,.17,WH if big else BRD)
        n=nw if f.L>hx+hz-.01 else max(2,nw-1)
        for i in range(n):
            x=f.L*(i+.5)/n; window(f,x,y0+yw,.78,wh); f.box(x-.62,x+.62,y0+yw-.2,y0+yw-.04,0,.14,WH)
            a,b,c=f.P(x-.72,y0+yw+wh+.16,.12),f.P(x+.72,y0+yw+wh+.16,.12),f.P(x,y0+yw+wh+.62,.12); tri(a,b,c,WH)
    r=[C+ax*i*hx+az*j*hz for i,j in((1,1),(-1,1),(-1,-1),(1,-1))]; quad(*[(p[0],Y0+y1,p[1]) for p in r],ROOF)
tier(4.61,5.355,H,21.0,3,1.35,1.15,False); tier(3.49,4.215,21.0,25.2,3,1.2,1.0,True); tier(3.0,3.74,25.2,30.0,3,1.7,1.1,True)
# восьмерик с арками звона, кокошники и шатёр
A8=2.83; W8=2*A8*math.tan(math.pi/8)
def eight(a):
    for k in range(8):
        t=ANG+math.pi/8+k*math.pi/4; n=np.array([math.cos(t),math.sin(t)]); d=np.array([-n[1],n[0]]); w=2*a*math.tan(math.pi/8); f=Fr(C+n*a-d*w/2,d,n); f.L=w; yield f
for f in eight(A8):
    w=f.L; f.flat([(0,30),(w,30),(w,35.2),(0,35.2)],0,BR); f.arch(w/2,30.75,1.12,3.35,.04,DARK,8); f.ring(w/2,30.75,1.12,3.35,.16,.1,BR,8,.1)
    f.box(-.08,w+.08,30.0,30.35,0,.14,WH); f.box(-.12,.2,30.35,34.5,0,.14,BR); f.box(w-.2,w+.12,30.35,34.5,0,.14,BR)
    f.box(-.1,w+.1,34.5,34.68,0,.18,WH); f.box(-.16,w+.16,35.0,35.2,-.3,.28,WH)
    g=[(-.05,35.2),(w+.05,35.2),(w/2,37.9)]; tri(*[f.P(*q,.2) for q in g],BR)
    for (a,b) in((g[0],g[2]),(g[2],g[1])):
        nx,ny=(b[1]-a[1]),-(b[0]-a[0]); l=math.hypot(nx,ny); nx,ny=nx/l*.2,ny/l*.2
        if ny>0: nx,ny=-nx,-ny
        quad(f.P(*a,.26),f.P(*b,.26),f.P(b[0]+nx*(b is not g[2]),b[1]+ny*1.3,.26),f.P(a[0]+nx*(a is not g[2]),a[1]+ny*1.3,.26),WH)
        r=(35.2,2.72,51.0,.2)                               # кровелька кокошника уходит в шатёр
        ap=g[2]; zz=lambda y:r[1]+(r[3]-r[1])*(y-r[0])/(r[2]-r[0])-A8
        e=a if a is not ap else b; quad(f.P(*e,.26),f.P(*ap,.26),f.P(*ap,zz(37.9)-.05),f.P(e[0],e[1],zz(35.2)-.4),GRN)
R0,R1=2.72/math.cos(math.pi/8),.2/math.cos(math.pi/8)
pt=lambda r,y,k:(C[0]+r*math.cos(ANG+k*math.pi/4),Y0+y,C[1]+r*math.sin(ANG+k*math.pi/4)); rad=lambda y:R0+(R1-R0)*(y-35.2)/(51-35.2)
for k in range(8):
    quad(pt(R0,35.2,k),pt(R0,35.2,k+1),pt(R1,51,k+1),pt(R1,51,k),GRN)
    for ya,yb in((35.4,51.0),):                             # светлые рёбра шатра
        e=.055; quad(pt(rad(ya)+.05,ya,k-e),pt(rad(ya)+.05,ya,k+e),pt(rad(yb)+.03,yb,k+e*4),pt(rad(yb)+.03,yb,k-e*4),GRL)
def dorm(k,y,w,h):
    t=ANG+math.pi/8+k*math.pi/4; n=np.array([math.cos(t),math.sin(t)]); d=np.array([-n[1],n[0]]); a=rad(y)*math.cos(math.pi/8); f=Fr(C+n*(a-.45),d,n); z=.62
    f.flat([(-w/2,y),(w/2,y),(w/2,y+h),(0,y+h*1.75),(-w/2,y+h)],z,GRL); f.arch(0,y+.12,w*.55,h*.95,z+.03,DARK,5)
    for s in(-1,1): quad(f.P(s*w/2,y,z),f.P(s*w/2,y,-.5),f.P(s*w/2,y+h,-.5),f.P(s*w/2,y+h,z),GRL); quad(f.P(s*(w/2+.08),y+h-.1,z+.08),f.P(0,y+h*1.75+.05,z+.08),f.P(0,y+h*1.75+.05,-.6),f.P(s*(w/2+.08),y+h-.1,-.6),GRN)
for k in range(8): dorm(k,38.6,.8,.95)
for k in range(0,8,2): dorm(k,42.4,.6,.75)
for y,r in((50.9,.34),):
    for a in range(8):
        for (y0,r0),(y1,r1) in(((y,.2),(y+.25,r)),((y+.25,r),(y+.5,.12))): quad(*[(C[0]+q*math.cos(w*math.pi/4),Y0+h,C[1]+q*math.sin(w*math.pi/4)) for q,h,w in((r0,y0,a),(r0,y0,a+1),(r1,y1,a+1),(r1,y1,a))],GOLD)
# ---- замена в выгрузке атласа
def planes(poly):
    out=[]
    for a,b in zip(poly,np.roll(poly,-1,0)):
        d=(b-a)/np.hypot(*(b-a)); n=np.array([d[1],-d[0]]); n=n if n@(a-poly.mean(0))>0 else -n; out.append((n,n@a))
    return out
def outside(tri3,PL):
    "части треугольника вне призмы"
    poly=[np.array(p,float) for p in tri3]; res=[]
    for n,c in PL:
        g=[n@p[[0,2]]-c for p in poly]; o,i=[],[]
        for k in range(len(poly)):
            a,b,ga,gb=poly[k],poly[(k+1)%len(poly)],g[k],g[(k+1)%len(poly)]
            (o if ga>=0 else i).append(a)
            if (ga>=0)!=(gb>=0): q=a+(b-a)*(ga/(ga-gb)); o.append(q); i.append(q)
        for k in range(2,len(o)): res.append((o[0],o[k-1],o[k]))
        poly=i
        if len(poly)<3: break
    return res,len(poly)>=3
if __name__=='__main__':
    N=np.zeros((len(T),3,8),np.float32); NU=N.view(np.uint32)
    for i,(a,b,c,m) in enumerate(T):
        n=np.cross(np.subtract(b,a),np.subtract(c,a)); n=n/(np.linalg.norm(n)+1e-12)
        for j,p in enumerate((a,b,c)): N[i,j,:3]=np.array(p)*S; N[i,j,3:6]=n; N[i,j,7]=ID
        NU[i,:,6]=m
    PL=planes(O)
    for y in sys.argv[1:]:
        F=np.fromfile(f'raw5/{y}.bin',dtype=np.float32).reshape(-1,3,8); ids=F[:,0,7].astype(int); P=F[:,:,:3]/S
        keep=~((ids==ID)&(P[:,:,1].min(1)<Y0+50.2)); add=[]; w=np.nonzero((ids==2)&(P[:,:,0].min(1)<-301)&(P[:,:,2].max(1)>277)&(P[:,:,2].min(1)<302))[0]; cutn=0
        for i in w:
            r,hit=outside(P[i],PL)
            if not hit: continue
            keep[i]=False; cutn+=1
            for t3 in r:
                q=np.repeat(F[i:i+1,:1],3,1)[0].copy(); q[:,:3]=np.array(t3)*S; add.append(q)
        np.concatenate([F[keep],np.array(add,np.float32).reshape(-1,3,8),N]).astype(np.float32).tofile(f'raw5/{y}.bin'); print(y,'башня',len(T),'тр.; убрано',int((~keep).sum()),'кладки внутри стрельницы разрезано',cutn)
