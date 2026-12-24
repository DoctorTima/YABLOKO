# Дома 1913 и 1938 годов в объёме: python3 hcity.py <год…> — после dump5.mjs и bor.py, до quay.py.
# Контуры — raw/hist.pkl (план 1937 года, атлас 1852 года, OpenStreetMap). Высота — по подписанной на плане этажности;
# где её нет, дом рядовой: 2–4 этажа. Цвет стен и кровель условный.
import sys, math, json, pickle, random, numpy as np, shapely, mapbox_earcut as earcut
sys.path.insert(0,'/home/claude/work')
from shapely.geometry import Polygon, Point, LineString
from shapely.ops import unary_union
from lvl import level, LINE
S=.125; bk={k:v['i'] for k,v in json.load(open('raw/book.json')).items()}; KR=Polygon(LINE).buffer(5)
def mat(h,k=0): return ((h>>16)&255)|(((h>>8)&255)<<8)|((h&255)<<16)|(k<<24)
WALL=[mat(q) for q in(0xead8b8,0xd9c6a8,0xe3c9a0,0xd8b59a,0xdcd3c3,0xe9e0cd,0xcfae92,0xc3c8b6,0xd9c08c,0xe0cfb4,0xcbb7a0,0xd7c9ae)]; BRICK=[mat(q) for q in(0xa65f49,0xb0705a,0x9b5a46)]
ROOF=[mat(q) for q in(0x4b7565,0x3d6456,0x5c8071,0x8a4d3b,0x7f5344,0x965a45,0x76908a,0x6d7a78,0x7c7f7a,0x5d6870)]
# WINY — окна во двор чуть другого цвета: в облегчённой модели для телефонов их нет
WIN=mat(0x435355); WINY=mat(0x445455); DARK=mat(0x3b4346); SHOP=mat(0x55483d); BASE=mat(0xafa38f); TRIM=mat(0xf0e6d2); CHIM=mat(0x9a5a48); WHITE=mat(0xf1ece0); PINK=mat(0xc98469); GOLD=mat(0xe9a42e,2); GRN=mat(0x3f7a62); CROSS=mat(0xe9a42e,2)
def build(Y):
    R=pickle.load(open('raw/hist.pkl','rb'))[Y]; T=[]; rnd=random.Random(Y*0+1913)
    B=R['b']; U=unary_union([shapely.from_wkb(g) if g is not None else shapely.from_wkb(l).buffer(w/2) for _,w,l,g in R['ways']]+R['sq']); shapely.prepare(U)
    def tri(a,b,c,m,i): T.append((a,b,c,m,i))
    def quad(a,b,c,d,m,i): tri(a,b,c,m,i); tri(a,c,d,m,i)
    G=[b['g'] for b in B]
    for b in B:
        g=b['g']; c=np.array(g.exterior.coords); lv=[level(x,z) for x,z in c]; b['lo'],b['hi']=min(lv),max(lv); r=random.Random(int(g.centroid.x*7)*1000+int(g.centroid.y*7)); b['r']=r
        L=b['L']; A=g.area; cx,cz=g.centroid.x,g.centroid.y
        if not L:
            L=r.choices([2,3,4],[5,4,1.2])[0] if b['k']=='fill' else r.choices([2,3,4],[4,5,1.5])[0]
            if A<70: L=min(L,2)
        if Y==1913: L=min(L,6)
        fl=3.55 if L>1 else 4.2; h=b['h'] if b['h'] and b['k']!='church' else L*fl+.9
        if h>25 and Y==1913: h=min(h,24+cx%3); L=min(L,6)
        if b['k']=='church': h,L={True:(12,2),False:(8,1)}[A>350]
        b['L']=L; b['y0']=b['hi']+.12 if b['hi']-b['lo']<3 else (b['hi']+b['lo'])/2+1.2; b['top']=b['y0']+h; b['H']=h
        b['id']=105
        if Y==1913 and b['k']=='kh': b['id']=bk['city'] if cz<-300 else 105
        if Y==1913 and 455<cx<552 and -60<cz<145 and b['k']=='kh': b['id']=bk['lower']
        br=b['k'] in('plan','fill') and L==1 and r.random()<.55 or r.random()<.07; b['w']=r.choice(BRICK) if br else r.choice(WALL); b['rf']=r.choice(ROOF); b['brick']=br
        if b['id']==bk['lower']: b['rf']=ROOF[8]
        if 40<cx<115 and -560<cz<-470 and A>2500: b['w']=mat(0xa7432f); b['brick']=True; b['rf']=ROOF[7]; b['y0']=b['hi']+.12; b['top']=b['y0']+17; b['H']=17; b['L']=3      # бывшая Городская дума, красный кирпич
    tree=shapely.STRtree(G); nwin=0
    for n,b in enumerate(B):
        g=shapely.geometry.polygon.orient(b['g'],1); r=b['r']; i=b['id']; y0,y1=b['y0'],b['top']; lo=b['lo']-.7; L=b['L']; fh=(b['H']-.9)/L; ch=b['k']=='church'; wall=(WHITE if r.random()<.6 else PINK) if ch else b['w']
        for ring in [g.exterior,*g.interiors]:
            c=np.array(ring.coords)
            for p,q in zip(c,c[1:]):
                d=q-p; l=float(np.hypot(*d)); 
                if l<.05: continue
                t=d/l; nr=np.array([t[1],-t[0]]); m=(p+q)/2; o=Point(*(m+nr*.7)); hid=0
                for j in tree.query(o,predicate='intersects'):
                    if j!=n: hid=max(hid,B[j]['top'])
                if hid>=y1-.3: continue
                P=lambda s,y,e=0.: (p[0]+t[0]*s+nr[0]*e,y,p[1]+t[1]*s+nr[1]*e)
                yb=max(lo,hid-.4); quad(P(0,yb),P(l,yb),P(l,y1),P(0,y1),wall,i)
                if l<1.6: continue
                quad(P(0,y1-.42,.1),P(l,y1-.42,.1),P(l,y1,.1),P(0,y1,.1),TRIM,i)
                if hid<y0 : quad(P(0,lo,.07),P(l,lo,.07),P(l,y0+.75,.07),P(0,y0+.75,.07),BASE,i)
                if l<3.2: continue
                front=U.distance(Point(*(m+nr*4)))<9; yard=not front
                if yard and any(j!=n and B[j]['top']>y0+3 for j in tree.query(Point(*(m+nr*2.6)).buffer(.9),predicate='intersects')): continue      # в щель между домами окна не выходят
                step=(3.15 if front else 4.8)*(1.12 if b['brick'] else 1); N=max(1,round(l/step)); dx=l/N
                for v in range(L):
                    a=y0+.9+v*fh; 
                    if a+.4<hid: continue
                    if yard and v==0 and L>2 and l<9: continue
                    for k in range(N):
                        s=(k+.5)*dx
                        if v==0 and front and not ch and L>1:
                            if (k*5+n)%6==1: w,ya,yb_,mt=1.35,y0+.05,a+2.35,SHOP
                            elif b['k']!='osm' and (n%3): w,ya,yb_,mt=min(2.1,dx*.7),a-.1,a+2.15,DARK
                            else: w,ya,yb_,mt=1.15,a+.3,a+2.1,WIN
                        elif ch: w,ya,yb_,mt=.9,a+1.2,a+3.6,WIN
                        else: w,ya,yb_,mt=(1.12,a+.42,a+.42+min(1.95,fh*.54),WIN) if front else (1.0,a+.55,a+.55+min(1.6,fh*.46),WINY)
                        quad(P(s-w/2,ya,.06),P(s+w/2,ya,.06),P(s+w/2,yb_,.06),P(s-w/2,yb_,.06),mt,i); nwin+=1
        # кровля: скаты к коньку
        e=g.buffer(.28,join_style='mitre',mitre_limit=2.5); e=max(shapely.get_parts(e),key=lambda q:q.area); hw=g.area/g.length*1.9; big=g.area>1500 or L>=6
        roof=GRN if ch else b['rf']; ok=False
        for f in((.94,.7,.45) if not big else (.5,.3)):
            dd=min(hw*f,7.); inn=e.buffer(-dd,join_style='mitre',mitre_limit=3); ps=[q for q in shapely.get_parts(inn) if q.geom_type=='Polygon' and q.area>.4]
            if not ps: continue
            rise=dd*(.44 if not big else .3); ann=e.difference(unary_union(ps)); E=e.boundary; shapely.prepare(E)
            for q in shapely.get_parts(ann):
                if q.geom_type!='Polygon' or q.area<.05: continue
                rs=[np.array(k.coords)[:-1] for k in [q.exterior,*q.interiors]]; vv=np.concatenate(rs); ix=earcut.triangulate_float64(vv,np.cumsum([len(k) for k in rs]).astype(np.uint32)).reshape(-1,3); on=shapely.distance(E,shapely.points(vv))<.03; yy=np.where(on,y1-.05,y1-.05+rise)
                for k in ix: tri(*[(vv[j,0],yy[j],vv[j,1]) for j in k],roof,i)
            for q in ps:
                rs=[np.array(k.coords)[:-1] for k in [q.exterior,*q.interiors]]; vv=np.concatenate(rs)
                for k in earcut.triangulate_float64(vv,np.cumsum([len(k) for k in rs]).astype(np.uint32)).reshape(-1,3): tri(*[(vv[j,0],y1-.05+rise,vv[j,1]) for j in k],roof,i)
            ok=True; break
        if not ok:
            rs=[np.array(k.coords)[:-1] for k in [e.exterior,*e.interiors]]; vv=np.concatenate(rs); rise=0
            for k in earcut.triangulate_float64(vv,np.cumsum([len(k) for k in rs]).astype(np.uint32)).reshape(-1,3): tri(*[(vv[j,0],y1,vv[j,1]) for j in k],roof,i)
        def box(x,z,w,ya,yb_,mt,t=(1,0)):
            t=np.array(t); q=np.array([-t[1],t[0]]); c=[np.array([x,z])+t*a_*w/2+q*b_*w/2 for a_,b_ in((-1,-1),(1,-1),(1,1),(-1,1))]
            for k in range(4): a_,b_=c[k],c[(k+1)%4]; quad((a_[0],ya,a_[1]),(b_[0],ya,b_[1]),(b_[0],yb_,b_[1]),(a_[0],yb_,a_[1]),mt,i)
            quad(*[(k[0],yb_,k[1]) for k in c],mt,i)
        if not ch and L<=5 and g.area>60 and r.random()<.7:
            q=g.buffer(-hw*.45); q=q if not q.is_empty else g; pt=q.representative_point(); box(pt.x+r.uniform(-1,1),pt.y+r.uniform(-1,1),.8,y1,y1+rise+1.3,CHIM)
        if ch:                                              # храм: барабан с главой и колокольня
            m=g.minimum_rotated_rectangle; c=np.array(m.exterior.coords); a=c[1]-c[0]; b_=c[2]-c[1]; ax=a if np.hypot(*a)>np.hypot(*b_) else b_; ln=float(np.hypot(*ax)); ax=ax/ln
            if ax[0]<0: ax=-ax
            C0=np.array([g.centroid.x,g.centroid.y]); big_=g.area>350; rr=min(4.2,.12*math.sqrt(g.area)+1.1); col=GOLD if r.random()<.45 else GRN
            def rev(cx,cz,prof,mt,n_=10):
                for (r0,h0),(r1,h1) in zip(prof,prof[1:]):
                    for k in range(n_):
                        u0,u1=2*math.pi*k/n_,2*math.pi*(k+1)/n_; pt=lambda r_,h_,u_:(cx+r_*math.cos(u_),h_,cz+r_*math.sin(u_))
                        if r0>1e-3: tri(pt(r0,h0,u0),pt(r0,h0,u1),pt(r1,h1,u1),mt,i)
                        if r1>1e-3: tri(pt(r0,h0,u0),pt(r1,h1,u1),pt(r1,h1,u0),mt,i)
            def head(cx,cz,y,R_,dr,mt): rev(cx,cz,[(R_*.78,y),(R_*.78,y+dr)],WHITE); rev(cx,cz,[(R_*.8,y+dr),(R_*1.02,y+dr+R_*.45),(R_*.95,y+dr+R_*.95),(R_*.5,y+dr+R_*1.55),(R_*.12,y+dr+R_*2.05),(0,y+dr+R_*2.3)],mt); box(cx,cz,.14,y+dr+R_*2.2,y+dr+R_*2.2+1.7,CROSS)
            q0=C0+ax*(ln*.12 if big_ else 0); head(*q0,y1+rise*.6,rr,4.2 if big_ else 2.6,col)
            if big_:
                for sx in(-1,1):
                    for sz in(-1,1): q=q0+ax*sx*rr*1.5+np.array([-ax[1],ax[0]])*sz*rr*1.3; 
                w_=min(6.,.16*ln+1.5); q=C0-ax*(ln/2-w_/2); q=q if g.buffer(2).contains(Point(*q)) else C0-ax*(ln*.3); yt=y1+11; box(*q,w_,y1-1,yt,wall,ax); box(*q,w_+.5,yt,yt+.5,TRIM,ax); rev(*q,[(w_*.52,yt+.5),(w_*.4,yt+3.2),(.35,yt+9)],GRN,8); head(*q,yt+8.8,.75,.9,GOLD)
    # глухие заборы и ворота между домами
    fr=random.Random(7); FC=[mat(q) for q in(0xd8c7a6,0xcfb691,0xa8664f,0xb9ab95)]
    for a,b in R.get('fence',[]):
        a,b=np.array(a),np.array(b); l=float(np.hypot(*(b-a))); t=(b-a)/l; nr=np.array([-t[1],t[0]])*.16; m=fr.choice(FC); N=max(1,int(l/9)); hf=2.35
        for k in range(N):
            p,q=a+t*l*k/N,a+t*l*(k+1)/N; la,lb=level(*p),level(*q); c=[p-nr,q-nr,q+nr,p+nr]; lv=[la,lb,lb,la]
            for j in(0,2): u_,v_=c[j],c[(j+1)%4]; quad((u_[0],lv[j]-.3,u_[1]),(v_[0],lv[(j+1)%4]-.3,v_[1]),(v_[0],lv[(j+1)%4]+hf,v_[1]),(u_[0],lv[j]+hf,u_[1]),m,105)
            quad(*[(c[j][0],lv[j]+hf,c[j][1]) for j in range(4)],TRIM,105)
        if l>5 and l<30 and fr.random()<.5:                 # ворота
            c=(a+b)/2; w=1.7; la=level(*c)
            for sd in(1,-1): o=nr*sd*1.35; p,q=c-t*w+o,c+t*w+o; quad((p[0],la-.1,p[1]),(q[0],la-.1,q[1]),(q[0],la+2.75,q[1]),(p[0],la+2.75,p[1]),SHOP,105)
    # фонтан Витали на Театральной площади
    for x,z in R.get('fount',[]):
        y=level(x,z)+.1; n_=24
        def rev2(prof,mt,i=105):
            for (r0,h0),(r1,h1) in zip(prof,prof[1:]):
                for k in range(n_):
                    u0,u1=2*math.pi*k/n_,2*math.pi*(k+1)/n_; pt=lambda r_,h_,u_:(x+r_*math.cos(u_),y+h_,z+r_*math.sin(u_))
                    if r0>1e-3: tri(pt(r0,h0,u0),pt(r0,h0,u1),pt(r1,h1,u1),mt,i)
                    if r1>1e-3: tri(pt(r0,h0,u0),pt(r1,h1,u1),pt(r1,h1,u0),mt,i)
        rev2([(7.2,-.4),(7.2,.75),(6.6,.75),(6.6,.3)],BASE); rev2([(6.6,.45),(0,.45)],mat(0x7ba6ab,3)); rev2([(1.5,.3),(1.2,1.6),(.8,2.2),(.8,3.4),(2.3,4.1),(2.3,4.35),(0,4.35)],mat(0x6f5a48)); rev2([(1.,.35),(.6,5.),(1.1,5.4),(0,5.5)],mat(0x6f5a48))
    print(Y,'домов',len(B),'окон',nwin,'треугольников',len(T)); return T
if __name__=='__main__':
    for Y in map(int,sys.argv[1:]):
        F=np.fromfile(f'raw5/{Y}.bin',dtype=np.float32).reshape(-1,3,8); ids=F[:,0,7].astype(int); P=F[:,:,:3].astype(float)/S; c=P.mean(1); gl=np.array([level(x,z) for x,z in c[:,[0,2]]]); out=~shapely.contains_xy(KR,c[:,0],c[:,2]); hi=P[:,:,1].max(1)>gl+.95
        drop=out&np.isin(ids,[bk[k] for k in('life','context')+(('city','lower','tver') if Y==1913 else ())])&(hi|(P[:,:,1].max(1)>gl+.02))|(ids>=900)
        if Y==1913:                                         # церковь Параскевы Пятницы стояла посреди Охотного Ряда, у дома Благородного собрания
            m=(ids==bk['okhot'])&(c[:,0]<-100)&(c[:,2]<-640)
            if m.any() and P[m][:,:,0].min()<-150: d=np.array([65.,level(-88,-691)-level(-153,-691),0.]); F[m,:,:3]+=(d*S).astype(np.float32); print('церковь перенесена',int(m.sum()))
        T=build(Y); N=np.zeros((len(T),3,8),np.float32); NU=N.view(np.uint32); A=np.array([t[:3] for t in T]); nn=np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]); nn/=np.linalg.norm(nn,axis=1)[:,None]+1e-12; N[:,:,:3]=A*S; N[:,:,3:6]=nn[:,None]; N[:,:,7]=np.array([t[4] for t in T])[:,None]; NU[:,:,6]=np.array([t[3] for t in T],dtype=np.uint32)[:,None]
        np.concatenate([F[~drop],N]).tofile(f'raw5/{Y}.bin'); print(Y,'условных домиков убрано',int(drop.sum()),'тр.')
