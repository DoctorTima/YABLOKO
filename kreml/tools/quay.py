# Набережная: python3 quay.py <год> — берёт raw5/<год>.bin, обрезает землю по воде, добавляет воду, стенку, парапет,
# тротуар и фонари; пишет raw5/<год>.fin.bin и models-список деревьев raw5/<год>.t.json
# Профиль: с 1936 года — наклонная стенка из светло-серого гранита и сплошной каменный парапет, до этого — песчаник и решётка.
import json, math, sys
import numpy as np, shapely, mapbox_earcut as earcut
from shapely.geometry import Polygon, LineString, Point
sys.path.insert(0,'/home/claude/work')
from lvl import level, bank_dist, LINE
Y=int(sys.argv[1]); S=.125
Q=json.load(open('raw/river.json')); QL,WL=Q['QL'],Q['WL']
book=json.load(open('raw/book.json')); RIV,EMB=book['river']['i'],book['emb']['i']; BR={book[k]['i'] for k in ('bkam','bmos')}
def mat(h,k=0): return ((h>>16)&255)|(((h>>8)&255)<<8)|((h&255)<<16)|(k<<24)
river,canal=Polygon(Q['river']),Polygon(Q['canal']); water=shapely.union_all([river,canal])
MOD=Y>=1936
CUT=shapely.union_all([river.buffer(6.2 if MOD else 11.9,join_style='mitre'),canal.buffer(4.4 if MOD else 7.9,join_style='mitre')])
F=np.fromfile(f'raw5/{Y}.bin',dtype=np.float32).reshape(-1,3,8); U=F.view(np.uint32)
ids=F[:,0,7].astype(int)
if 'bek' in book:                            # окна верхнего яруса Беклемишевской башни висели в 60 см от стены — ставим на стену
    i_=np.nonzero(ids==book['bek']['i'])[0]; r_=np.hypot(F[i_,:,0]/S-358.1,F[i_,:,2]/S-197.55); y_=F[i_,:,1]/S; w_=i_[(r_.min(1)>4.4)&(r_.max(1)<4.85)&(y_.min(1)>24)&(y_.max(1)<26.3)]
    k_=1-.56*S/np.hypot(F[w_,:,0]-358.1*S,F[w_,:,2]-197.55*S); F[w_,:,0]=358.1*S+(F[w_,:,0]-358.1*S)*k_; F[w_,:,2]=197.55*S+(F[w_,:,2]-197.55*S)*k_; print('окон башни прижато к стене',len(w_)//2)
X=F[:,:,0]/S; H=F[:,:,1]/S; Z=F[:,:,2]/S
a=np.stack([X,H,Z],-1); n=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]); ln=np.linalg.norm(n,axis=1)+1e-12; up=np.abs(n[:,1])/ln
box=shapely.box(-560,180,900,810)
low=H.max(1)<QL+1.6
cand=(ids==250)|((ids==0)|(ids==EMB)|(ids==105))&low
near=cand&(Z.max(1)>190)
idx=np.nonzero(near)[0]
flat=up[idx]>.05
keep=np.ones(len(F),bool); add=[]
# горизонтальное — вырезаем по кромке, вертикальное (старые бортики берега) — убираем
fi=idx[flat]; polys=shapely.polygons(np.concatenate([np.stack([X[fi],Z[fi]],-1),np.stack([X[fi][:,:1],Z[fi][:,:1]],-1)],1))
shapely.prepare(CUT); hit=shapely.intersects(CUT,polys); full=np.zeros(len(fi),bool); full[hit]=shapely.covers(CUT,polys[hit])
keep[fi[full]]=False; part=np.nonzero(hit&~full)[0]
for k in part:
    i=fi[k]; d=shapely.difference(polys[k],CUT)
    if d.is_empty or d.area<1e-4: keep[i]=False; continue
    if d.area>polys[k].area*.9999: continue
    keep[i]=False; p0=a[i,0]; nn=n[i]
    for g in shapely.get_parts(d):
        if g.geom_type!='Polygon' or g.area<1e-3: continue
        rings=[np.array(g.exterior.coords)[:-1]]+[np.array(r.coords)[:-1] for r in g.interiors]
        v=np.concatenate(rings); e=np.cumsum([len(r) for r in rings]).astype(np.uint32)
        t=earcut.triangulate_float64(v,e).reshape(-1,3)
        yy=p0[1]-((v[:,0]-p0[0])*nn[0]+(v[:,1]-p0[2])*nn[2])/nn[1]
        for q in t: add.append(([ (v[j,0],yy[j],v[j,1]) for j in q],int(U[i,0,6]),int(ids[i])))
vi=idx[~flat]; mx,mz=X[vi].mean(1),Z[vi].mean(1); inside=shapely.contains_xy(water.buffer(5),mx,mz)
keep[vi[inside]]=False
print(Y,'срезано целиком',int(full.sum()),'частично',len(part),'бортиков',int(inside.sum()))
V=[]
def tri(p,q,r,c,i): V.append((p,q,r,c,i))
def quad(p,q,r,s,c,i): tri(p,q,r,c,i); tri(p,r,s,c,i)
for t,c,i in add: V.append((*t,c,0 if i==250 else i))
# вода
def fill(poly,y,c,i):
    for g in shapely.get_parts(poly):
        rings=[np.array(g.exterior.coords)[:-1]]+[np.array(r.coords)[:-1] for r in g.interiors]
        v=np.concatenate(rings); e=np.cumsum([len(r) for r in rings]).astype(np.uint32)
        for q in earcut.triangulate_float64(v,e).reshape(-1,3): tri(*[(v[j,0],y,v[j,1]) for j in q],c,i)
CX,CM=(-545,896),(180,806)
lim=shapely.union_all([shapely.box(CX[0],CM[0],578,CM[1]),shapely.box(CX[0],CM[0],CX[1],552)]); LIM=lim.buffer(.05); shapely.prepare(LIM)      # за Обводным каналом восточнее 578 м земли в макете нет
wpoly=water.buffer(.5).intersection(lim)
WAT=mat(0x73999e,3); BASE=mat(0xd4c4a9)
deep=wpoly.buffer(-7); fill(deep,WL,WAT,RIV)
from shapely.geometry import LineString as _L
edge=shapely.union_all([_L(Q[k]) for k in ('N','S','CN','CS')])
def shade(x,z):
    t=max(0,min(1,edge.distance(Point(x,z))/6.5)); t=t*t*(3-2*t); f=.80+.20*t
    return mat(sum(int(((0x73999e>>s)&255)*f)<<s for s in (16,8,0)),3)
strip=wpoly.difference(deep); shapely.prepare(strip); cells=[]      # режем кромку на клетки 8 м, чтобы тон менялся поперёк берега, а не вдоль
for gx in range(CX[0],CX[1]+8,8):
    for gz in range(CM[0],CM[1]+8,8):
        q=shapely.box(gx,gz,gx+8,gz+8)
        if strip.intersects(q): cells+=[k for k in shapely.get_parts(strip.intersection(q)) if k.geom_type=='Polygon' and k.area>.01]
for g in cells:
    rings=[np.array(g.exterior.coords)[:-1]]+[np.array(r.coords)[:-1] for r in g.interiors]
    v=np.concatenate(rings); e=np.cumsum([len(r) for r in rings]).astype(np.uint32); col=[shade(*q) for q in v]
    for q in earcut.triangulate_float64(v,e).reshape(-1,3): tri(*[(v[j,0],WL,v[j,1]) for j in q],tuple(col[j] for j in q),RIV)
for g in shapely.get_parts(wpoly):          # срез воды на краю макета
    c=np.array(g.exterior.coords)
    for p,q in zip(c,c[1:]):
        for ax,v in ((0,CX[0]),(0,CX[1]),(0,578),(1,CM[1]),(1,552)):
            if abs(p[ax]-v)<.01 and abs(q[ax]-v)<.01: quad((p[0],-5,p[1]),(p[0],WL,p[1]),(q[0],WL,q[1]),(q[0],-5,q[1]),BASE,0)
# площадка под набережной: закрывает щель между рельефом атласа и новой кромкой
land=lim.difference(water.buffer(1.2)).intersection(water.buffer(24)); fill(land,QL-.13,mat(0xc9bfae),0)
GR=mat(0xbdbbb4,11); GRL=mat(0xcfccc4,11); GRD=mat(0xa9a7a1,11); SAND=mat(0xcbb894,11); SANDL=mat(0xdccba9,11); IRON=mat(0x324342); WALK=mat(0xcdc7ba,11); COB=mat(0xb5a995,8); LAMP=mat(0xfff0cf,18)
def ribbon(line,side,prof):
    "Профиль [(отступ от воды, высота, цвет участка)] вдоль линии берега; side=+1 — суша слева по ходу."
    p=np.array(LineString(line).simplify(.05).coords); d=np.diff(p,axis=0); d/=np.hypot(d[:,0],d[:,1])[:,None]
    nr=np.c_[d[:,1],-d[:,0]]*side; m=np.r_[nr[:1],nr[:-1]+nr[1:],nr[-1:]]; m/=np.hypot(m[:,0],m[:,1])[:,None]
    k=np.r_[1,1/np.maximum(.5,(m[1:-1]*nr[1:]).sum(1)),1]; m*=k[:,None]
    for i in range(len(p)-1):
        for (o,y,c),(O,YY,_) in zip(prof,prof[1:]):
            if c is None: continue
            A,B=p[i]+m[i]*o,p[i]+m[i]*O; C,D=p[i+1]+m[i+1]*O,p[i+1]+m[i+1]*o
            if not shapely.contains_xy(LIM,[A[0],D[0],B[0],C[0]],[A[1],D[1],B[1],C[1]]).all(): continue
            quad((A[0],y,A[1]),(B[0],YY,B[1]),(C[0],YY,C[1]),(D[0],y,D[1]),c,EMB)
def along(line,side,step,start=0):
    L=LineString(line); s=start
    while s<L.length:
        p,q=L.interpolate(max(0,s-1)),L.interpolate(min(L.length,s+1)); t=np.array([q.x-p.x,q.y-p.y]); t/=np.hypot(*t); c=L.interpolate(s)
        if shapely.contains_xy(LIM,[c.x-3,c.x+3],[c.y,c.y+3]).all() and -537<c.x<888: yield np.array([c.x,c.y]),t,np.array([t[1],-t[0]])*side
        s+=step
def bx(c,t,m,u0,u1,o0,o1,y0,y1,col):
    P=lambda u,o,y:(c[0]+t[0]*u+m[0]*o,y,c[1]+t[1]*u+m[1]*o)
    A=[P(u0,o0,y0),P(u1,o0,y0),P(u1,o1,y0),P(u0,o1,y0)]; B=[P(u0,o0,y1),P(u1,o0,y1),P(u1,o1,y1),P(u0,o1,y1)]
    quad(B[0],B[1],B[2],B[3],col,EMB)
    for k in range(4): j=(k+1)%4; quad(A[k],A[j],B[j],B[k],col,EMB)
def post(c,m,o,r0,r1,y0,y1,col,n=6):
    x,z=c[0]+m[0]*o,c[1]+m[1]*o
    for k in range(n):
        a0,a1=2*math.pi*k/n,2*math.pi*(k+1)/n
        quad((x+r0*math.cos(a0),y0,z+r0*math.sin(a0)),(x+r1*math.cos(a0),y1,z+r1*math.sin(a0)),(x+r1*math.cos(a1),y1,z+r1*math.sin(a1)),(x+r0*math.cos(a1),y0,z+r0*math.sin(a1)),col,EMB)
def lamp(c,t,m,o,y):
    bx(c,t,m,-.28,.28,o-.28,o+.28,y,y+.75,IRON); post(c,m,o,.13,.08,y+.75,y+6.2,IRON)
    bx(c,t,m,-1.0,1.0,o-.05,o+.05,y+5.7,y+5.8,IRON)
    for u in (-1.0,1.0):
        cc=c+t*u; post(cc,m,o,.12,.27,y+5.5,y+6.15,LAMP); post(cc,m,o,.32,.03,y+6.15,y+6.5,IRON)
banks=[(Q['N'],1,'N'),(Q['S'],-1,'S'),(Q['CN'],1,'CN'),(Q['CS'],-1,'CS')]
T=QL+.40                                     # верх тротуара: чуть выше асфальта атласа
for line,side,k in banks:
    big=k in('N','S')
    if MOD:
        w=6.0 if big else 4.2
        ribbon(line,side,[(-.5,WL-.6,GR),(1.05,T-.34,GR),(1.05,T-.1,GRL),(.92,T-.1,GRL),(.92,T+.06,GRL),(1.12,T+.06,GR),(1.12,T+.82,GRL),(1.0,T+.82,GRL),(1.0,T+1.0,GRL),(1.86,T+1.0,GRL),(1.86,T+.82,GRL),(1.74,T+.82,GR),(1.74,T,WALK),(w,T,GRL),(w+.25,T,GRD),(w+.25,QL-.2,None)])
        for c,t,m in along(line,side,24,7): bx(c,t,m,-.85,.85,.86,2.0,T-.1,T+1.16,GRL); bx(c,t,m,-.95,.95,.78,2.08,T+1.16,T+1.28,GRL)
        if big:
            for c,t,m in along(line,side,36,19): lamp(c,t,m,w-.7,T)
    else:
        ribbon(line,side,[(-.3,WL-.6,SAND),(.75,T-.12,SAND),(.6,T-.12,SANDL),(.6,T+.1,SANDL),(1.5,T+.1,SANDL),(1.5,T,WALK),(3.6,T,SANDL),(3.6,QL+.31,COB),(12 if big else 8,QL+.31,COB),(12 if big else 8,QL-.2,None)])
        ribbon(line,side,[(1.0,T+1.0,IRON),(1.1,T+1.0,IRON),(1.1,T+1.08,IRON),(1.0,T+1.08,IRON),(1.0,T+1.0,None)])
        ribbon(line,side,[(1.02,T+.55,IRON),(1.08,T+.55,IRON),(1.08,T+.6,IRON),(1.02,T+.6,IRON),(1.02,T+.55,None)])
        for c,t,m in along(line,side,3.2 if big else 6.4,2): bx(c,t,m,-.05,.05,1.0,1.1,T+.1,T+1.02,IRON)
        for c,t,m in along(line,side,25.6,2): bx(c,t,m,-.45,.45,.62,1.48,T+.1,T+1.25,SANDL)
# покрытия — заново и сплошь, по сетке рельефа (cover.py)
import streets, cover as COV
allowed=[0]+[book[k]['i'] for k in ('garden','sq','red','manezh','okhot','east','neg','ditch','vas','ivsq','emb','context','univ','tver') if k in book]
V0=len(add); P=np.concatenate([a[keep],np.array([t for t,_,_ in add]).reshape(-1,3,3)]); pid=np.concatenate([ids[keep],[0 if i==250 else i for _,_,i in add]]).astype(int); pc=np.concatenate([U[keep][:,0,6],np.array([c for _,c,_ in add],dtype=np.uint32)]).astype(np.int64)
isT=np.concatenate([ids[keep]==250,[i==250 for _,_,i in add]]).astype(bool)
nn=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]); pu=np.abs(nn[:,1])/(np.linalg.norm(nn,axis=1)+1e-12); par=np.abs(nn[:,1])/2
nk=int(keep.sum())
bi=lambda *k:[book[q]['i'] for q in k if q in book]
c0=P.mean(1); far=(c0[:,0]<-545)|(c0[:,0]>578)|(c0[:,2]<-788)|(c0[:,2]>552); cells=streets.Cells(P[isT&(pu>.05)&far])
def flatpoly(sel):
    q=P[sel][:,:,[0,2]]; g=shapely.make_valid(shapely.polygons(np.concatenate([q,q[:,:1]],1))); return shapely.union_all(shapely.set_precision(g,.01),grid_size=.01).buffer(.05).buffer(-.05) if len(g) else Polygon()
hx=cells.h(P[:,:,0].ravel(),P[:,:,2].ravel()).reshape(-1,3); offv=P[:,:,1]-hx; off=offv.mean(1); lowf=(pu>.9)&(off>.05)&(off<.75)
atlas={k:flatpoly(lowf&np.isin(pid,bi(k))) for k in('red','vas','garden','sq','ivsq','manezh','okhot')} if Y<2000 else {}
if Y<2000:                                   # дороги внутри Кремля: асфальт 1938 года и булыжник 1913-го — из атласа
    cc=lambda *h:np.isin(pc&0xffffff,[mat(k)&0xffffff for k in h]); ins=shapely.contains_xy(Polygon(LINE).buffer(-2),c0[:,0],c0[:,2])
    atlas['roads']=flatpoly(lowf&ins&cc(0x938e88,0xb9aa93,0xada08e,0x686563)&np.isin(pid,allowed))
f13=flatpoly((pu>.7)&(off>.05)&(off<3)&(np.isin(pid,bi('bkam','bmos','btro')))).buffer(.3) if Y==1913 else None
R=COV.build(Y,P,pid,cells,atlas,CUT,[250]+bi('river','emb','bkam','bmos','btro','nem','voices'),bi('bor','spas','nik','gates','kut','walls','kit','life','fair'),f13)
lamps=R['lamps']; UR=R['U'].buffer(.36); extra=R['tri']
# старые накладки атласа (улицы, газоны, дорожки) убираем целыми слоями: одинаковые номер, цвет и высота над землёй
key=pid.astype(np.int64)<<40|(pc&0xffffffff)<<8|np.clip(np.floor(off*10+.25),0,255).astype(np.int64)
kind=pc>>24; keepz=unary=shapely.union_all([COV.ramps,COV.south.buffer(7)]) if Y>1920 else f13
m=np.isin(pid,allowed)&(pu>.85)&(off>.05)&(off<.82)&(np.ptp(offv,axis=1)<.16)&(kind!=17)&((kind!=3)|(P[:,:,0].min(1)>560))&~isT
shapely.prepare(keepz); m&=~shapely.contains_xy(keepz,c0[:,0],c0[:,2])
uq,inv=np.unique(key[m],return_inverse=True); tot=np.zeros(len(uq)); np.add.at(tot,inv,par[m]); drop=np.zeros(len(P),bool); drop[np.nonzero(m)[0][tot[inv]>=(120 if Y<2000 else 90)]]=True
solid=R['cover'].buffer(-.05); shapely.prepare(solid); gi=np.nonzero((pid==250)&(pu>.05))[0]; hid=shapely.contains(solid,shapely.polygons(np.concatenate([P[gi][:,:,[0,2]],P[gi][:,:1,[0,2]]],1))); drop[gi[hid]]=True
gi=np.nonzero(isT&(pid==0)&(pu>.05))[0]; hid2=shapely.contains(solid,shapely.polygons(np.concatenate([P[gi][:,:,[0,2]],P[gi][:,:1,[0,2]]],1))); drop[gi[hid2]]=True
print('накладок убрано',int(drop.sum()),'новое покрытие',len(extra),'рельефа скрыто',int(hid.sum()+hid2.sum()))
kk=np.nonzero(keep)[0]; keep[kk[drop[:nk]]]=False
V=[v for i,v in enumerate(V[:V0]) if not drop[nk+i]]+V[V0:]+extra
if 1936<Y<1960: keep&=~(np.isin(ids,list(BR))&((U[:,0,6]&0xffffff)==(mat(0xf6ebd6)&0xffffff))&(up>.9))    # на мостах 1938 года нет нынешней разметки
K=np.nonzero(keep)[0]; O=F[K].copy(); o=O[:,:,7]; o[o==250]=0
N=np.zeros((len(V),3,8),np.float32); NU=N.view(np.uint32)
for i,(p,q,r,c,k) in enumerate(V):
    m=np.cross(np.subtract(q,p),np.subtract(r,p)); m=m/(np.linalg.norm(m)+1e-12)
    for j,w in enumerate((p,q,r)): N[i,j,:3]=np.array(w)*S; N[i,j,3:6]=m; N[i,j,7]=k
    NU[i,:,6]=c if isinstance(c,int) else list(c)
np.concatenate([O,N]).tofile(f'raw5/{Y}.fin.bin')
print('добавлено треугольников',len(V),'всего',len(O)+len(N))
# ---- деревья: не в воде, не на дороге и не на дорожке, не в стене, не в доме и не в павильоне
from cover import A as OA
wall=LineString(LINE); T0=json.load(open(f'raw5/{Y}.trees.json')); moved=cutn=0
ex=json.load(open('raw/extra.json')).get('clip') if Y>2026 else None
walk=6.6 if MOD else 4
UB=UR.buffer(.9); HB=R['H'].buffer(1.1); shapely.prepare(UB); shapely.prepare(HB); GL=R['lay'].get('lawn',Polygon()); GLB=GL.buffer(.7); shapely.prepare(GLB); SQ=shapely.union_all([R['lay'][k] for k in('sett','serv','cath','pond') if k in R['lay']] or [Polygon()]).buffer(.5); shapely.prepare(SQ); REG=R['region'].buffer(-1.5); shapely.prepare(REG)
cand=[]
if Y>=2026:                                  # настоящие деревья из OpenStreetMap (в парке «Зарядье», на площадях, вдоль улиц)
    import random; rnd=random.Random(7)
    for e in OA:
        t=e.get('t',{})
        if 'p' in e and t.get('n'):
            x,z=e['p'][0]/10,e['p'][1]/10; young=x>480 and -130<z<240
            r=rnd.uniform(1.3,1.9) if young else rnd.uniform(1.9,2.7); cand.append([x,0,z,r,r*(3.4 if young else 3.1),1 if t.get('l')=='n' else 0,rnd.randrange(8),3])
osmn=len(cand); cand+=[t for t in T0 if not(Y>=2026 and t[0]>578)]
if Y>=2026:                                  # роща без отдельных деревьев на карте — заполняем редкой сеткой
    WD=COV.osm(lambda t:t.get('natural') in('wood','scrub')).intersection(GL)
    for g in shapely.get_parts(WD):
        if g.geom_type!='Polygon' or g.area<30: continue
        x0,z0,x1,z1=g.bounds
        for i in range(int((x1-x0)/8)+1):
            for j in range(int((z1-z0)/8)+1):
                x,z=x0+i*8+rnd.uniform(-2,6),z0+j*8+rnd.uniform(-2,6)
                if g.contains(Point(x,z)): cand.append([x,0,z,rnd.uniform(1.8,2.7),rnd.uniform(6.2,8.6),1 if rnd.random()<.07 else 0,rnd.randrange(8),4])
if Y<2000:                                   # деревья во дворах старых кварталов
    import random; rnd=random.Random(5); YD=shapely.union_all([R['lay'].get('yard',Polygon()),R['lay'].get('plant',Polygon()).buffer(.05)]); PLN=R['lay'].get('plant',Polygon()); SKV=shapely.from_wkb(__import__('pickle').load(open('raw/hist.pkl','rb'))[Y]['lawn']).buffer(-2.); shapely.prepare(PLN); YD=YD.difference(shapely.Polygon([(-405,255),(-312,284),(-312,300),(-396,290)])).difference(shapely.box(-560,330,100,810).intersection(water.buffer(16))).buffer(-2.6)
    for g in shapely.get_parts(YD):
        if g.geom_type!='Polygon' or g.area<25: continue
        x0,z0,x1,z1=g.bounds
        for _ in range(int((x1-x0)*(z1-z0)/170)+1):
            x,z=rnd.uniform(x0,x1),rnd.uniform(z0,z1)
            if g.contains(Point(x,z)) and (PLN.contains(Point(x,z)) or rnd.random()<.3): r=rnd.uniform(1.6,2.5); cand.append([x,0,z,r,r*3.2,0,rnd.randrange(8),5])
    for g in shapely.get_parts(SKV):                              # сквер на Театральной: деревья рядами по краю и группами
        if g.geom_type!='Polygon': continue
        for off,st in((0,7.5),(8,8.5)):
            for q in shapely.get_parts(g.buffer(-off)):
                if q.geom_type!='Polygon': continue
                for k in range(int(q.exterior.length/st)):
                    p=q.exterior.interpolate(k*st+off*.4)
                    if p.distance(Point(146,-708))>13: cand.append([p.x,0,p.y,rnd.uniform(1.8,2.4),rnd.uniform(6,7.4),0,rnd.randrange(8),6])
out=[]; grid={}
def near(x,z,d):
    i,j=int(x//6),int(z//6)
    return any(math.hypot(x-p,z-q)<d for a_ in(-1,0,1) for b_ in(-1,0,1) for p,q in grid.get((i+a_,j+b_),()))
for x,y,z,r,h,fir,tone,k in cand:
    p=Point(x,z)
    if bank_dist(x,z)<walk+.6 or not REG.contains(p) or UB.contains(p) or HB.contains(p) or SQ.contains(p) and k!=3 or Y>=2026 and k!=3 and not GLB.contains(p): cutn+=1; continue
    if ex:
        dx,dz=x*S-ex['c'][0],z*S-ex['c'][1]; cs,sn=math.cos(ex['yaw']),math.sin(ex['yaw']); lx,lz=dx*cs+dz*sn,-dx*sn+dz*cs
        if ex['x0']-.15<lx<ex['x1']+.15 and abs(lz)<ex['hz']+.15: cutn+=1; continue
    w=wall.distance(p); need=3.6+r*(.75 if fir else 1.0)
    if w<need:
        c=wall.interpolate(wall.project(p)); vx,vz=x-c.x,z-c.y; l=math.hypot(vx,vz)
        if l<.4: cutn+=1; continue
        x,z=c.x+vx/l*need,c.y+vz/l*need; moved+=1
        if wall.distance(Point(x,z))<need-.3 or UB.contains(Point(x,z)): cutn+=1; continue
    if near(x,z,2.2 if k==3 else 3.6 if Y>=2026 else 6.5 if k==5 else 1.5): cutn+=1; continue
    grid.setdefault((int(x//6),int(z//6)),[]).append((x,z)); out.append([round(x*10),round(float(cells.h(x,z)[0])*10),round(z*10),round(r*10),round(h*10),fir,tone,k])
json.dump(lamps,open(f'raw5/{Y}.l.json','w'),separators=(',',':')); json.dump(out,open(f'raw5/{Y}.t.json','w'),separators=(',',':')); print('деревьев',len(out),'из карты',sum(o[7]==3 for o in out),'из',osmn,'; отодвинуто от стены',moved,'убрано',cutn)
import pickle; pickle.dump({k:R[k] for k in('U','cover','lay','H','region')},open(f'raw5/{Y}.cover.pkl','wb'))
