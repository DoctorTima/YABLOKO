# Дома 1937 года: по каждой подписи «3кж» находим замкнутый контур, выпрямляем углы; уцелевшие дома — точные контуры OpenStreetMap
import sys; sys.path[:0]=['/home/claude/work/hist','/home/claude/work']
import os; os.chdir('/home/claude/work')
from geo import *
import pickle, json, shapely, re, math
from shapely.geometry import Polygon, LineString, Point, box
from shapely import affinity
from shapely.ops import unary_union
PLATE=unary_union([box(-545,-788,578,806),box(-545,-884,-145,-788),box(578,-788,896,552)])
P=cv2.imread('hist/p37.png',0); ink=(P<140).astype(np.uint8)
n,lab,st,_=cv2.connectedComponentsWithStats(ink,connectivity=8); big=np.zeros(n,bool); big[1:]=np.maximum(st[1:,2],st[1:,3])>26; line=big[lab].astype(np.uint8)
def dirclose(src,Ln,lim):
    w=src.copy()
    for a_ in range(12):
        t=np.pi*a_/12; q=np.zeros((Ln,Ln),np.uint8); c_=Ln//2; cv2.line(q,(int(round(c_-c_*np.cos(t))),int(round(c_-c_*np.sin(t)))),(int(round(c_+c_*np.cos(t))),int(round(c_+c_*np.sin(t)))),1,1)
        m=cv2.morphologyEx(line,cv2.MORPH_CLOSE,q); d=((m>0)&(src==0)).astype(np.uint8); k,l,s,_=cv2.connectedComponentsWithStats(d,connectivity=8); ok=s[:,4]<lim; ok[0]=False; w|=ok[l].astype(np.uint8)
    return w
W0=cv2.morphologyEx(line,cv2.MORPH_CLOSE,np.ones((3,3),np.uint8)); W1=cv2.morphologyEx(line,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5))); Vs=[W0,W1,dirclose(W1,9,30),dirclose(W1,15,60)]
CC=[cv2.connectedComponentsWithStats((1-w).astype(np.uint8),connectivity=4) for w in Vs]
o=pickle.load(open('hist/ocr.pkl','rb')); K,Lk=pickle.load(open('hist/dig.pkl','rb')); dg={i:c for i,c in zip(K,Lk)}
FL={2:3,3:3,14:3,16:3,12:2,13:2,10:5,21:4,24:4,6:4,8:4,5:2,0:2,22:3}
fx=json.load(open('hist/fix.json')) if os.path.exists('hist/fix.json') else dict(on=[],off=[],add=[])
seeds=[]
for i,(l,v,d,x,y,f,da) in enumerate(o):
    if v>.6 and 13<=l['w']<=40: seeds.append((l['c'],FL.get(dg.get(i),2) if l['w']>=23 else 2 if l['w']>=16 else 1,v,0,l['a']))
for l in pickle.load(open('hist/lab.pkl','rb')):
    if 7<=l['w']<=13 and 7<=l['h']<=13 and l['px']>50 and l['px']/(l['w']*l['h'])>.55: seeds.append((l['c'],1,.5,1,None))
for q in fx['on']: u,v=toim(*q[:2]); seeds.append(((float(u),float(v)),q[2] if len(q)>2 else 2,9,2,None))
R=json.load(open('osm/roads.json')); im=np.zeros(P.shape,np.uint8)
for e in R:
    t=e.get('t')
    if not t or t.get('tunnel') or t.get('highway') not in('primary','secondary','tertiary','unclassified','residential','pedestrian') or len(e.get('g',[]))<4 or t.get('area')=='yes': continue
    p=np.array(e['g']).reshape(-1,2)/10; u,v=toim(p[:,0],p[:,1]); cv2.polylines(im,[np.stack([u,v],1).round().astype(np.int32)],False,1,1)
RD=[np.bincount(c[1][im>0],minlength=c[0])*.34 for c in CC]
# деревья на плане — кружки: область, где их много, — сад или двор
gl,gh_=cv2.findContours(ink*(1-line),cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE); TR=[np.zeros(c[0]) for c in CC]
for i,k in enumerate(gl):
    if gh_[0][i][3]>=0 or gh_[0][i][2]<0: continue
    x,y,w,h=cv2.boundingRect(k); 
    if 6<=max(w,h)<=15 and min(w,h)>=5:
        for t_,c_ in zip(TR,CC): v_=c_[1][max(0,y-3):y+h+3,max(0,x-3):x+w+3].ravel(); v_=v_[v_>0]; t_[np.bincount(v_).argmax() if len(v_) else 0]+=1
elev=[np.zeros(c[0]) for c in CC]
for l,v,*_ in o:
    if l['w']>38 and l['n']>=3 and v>.4:
        for t_,c_ in zip(elev,CC): v_=c_[1][max(0,int(l['c'][1])-6):int(l['c'][1])+7,max(0,int(l['c'][0])-6):int(l['c'][0])+7]; t_[v_.max() if v_.size else 0]+=1
GARD=[Polygon([(-200,-470),(-100,-480),(-62,-470),(-180,-100),(-300,240),(-320,290),(-400,262),(-335,-85),(-297,-112),(-292,-140),(-252,-290),(-205,-390)]),Polygon([(-392,280),(-300,292),(-205,400),(-310,402)])]
def growrect(c,a):
    "прямоугольник вокруг подписи: расширяем каждую сторону, пока она не ляжет на линию плана"
    best=None
    for th in ([a,a+90] if a is not None else []):
        t=math.radians(th); d=np.array([math.cos(t),math.sin(t)]); n=np.array([-d[1],d[0]]); e=[14.,14.,6.,6.]; done=[0,0,0,0]
        def side(k,r):
            o_,p,q=((d,-e[3],e[2]) if k==0 else (-d,-e[3],e[2]) if k==1 else (n,-e[1],e[0]) if k==2 else (-n,-e[1],e[0])); al=n if k<2 else d
            s_=np.arange(p+1,q-1,1.); 
            if len(s_)<5: return 0
            X=np.array(c)+o_*r; pt=X+al*s_[:,None]; u=np.clip(pt[:,0].round().astype(int),0,W-1); v=np.clip(pt[:,1].round().astype(int),0,H-1); return float(line[v,u].mean())
        for it in range(110):
            for k in range(4):
                if done[k]: continue
                e[k]+=1
                if side(k,e[k])>.42 : done[k]=1
                elif e[k]>95: done[k]=-1
            if all(done): break
        w,h=(e[0]+e[1])*.34,(e[2]+e[3])*.34; good=sum(x==1 for x in done)
        if good>=3 and 5<w<34 and 5<h<34 and (best is None or good>best[0]): best=(good,[np.array(c)+d*x+n*y for x,y in((e[0],e[2]),(-e[1],e[2]),(-e[1],-e[3]),(e[0],-e[3]))])
    if best is None: return None
    return Polygon([(p[0]*.34+X0,p[1]*.34+Z0) for p in best[1]]).buffer(0)
def region(cx,cy):
    x,y=int(cx),int(cy)
    for k,(m,L,s,_) in enumerate(CC):
        w=L[max(0,y-9):y+10,max(0,x-9):x+10].ravel(); w=w[w>0]
        if not len(w): continue
        r=np.bincount(w).argmax(); A=s[r][4]*.1156
        if A<7: continue
        rect=A/(s[r][2]*s[r][3]*.1156)
        if A>4200 or (A>1500 and rect<.4) or (A>420 and rect<.5 and k>=2) or TR[k][r]>=3+A/900 or elev[k][r] and A>500 or (RD[k][r]>10 and RD[k][r]>.3*math.sqrt(A)): continue
        return k,int(r),A
    return None
def grow(k,r):
    "маска области, доведённая до линий плана без утечки в разрывы"
    m,L,s,_=CC[k]; x,y,w,h,_=s[r]; x0,y0=max(0,x-14),max(0,y-14); M=(L[y0:y+h+14,x0:x+w+14]==r).astype(np.uint8); F=1-W0[y0:y+h+14,x0:x+w+14]; e=np.ones((3,3),np.uint8)
    if k>=2:
        for _i in range(7): M=cv2.dilate(M,e)&F
    M=cv2.copyMakeBorder(M,8,8,8,8,cv2.BORDER_CONSTANT)
    cs,_h=cv2.findContours(M,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); F2=np.zeros_like(M)      # буквы и внутренние штрихи заливаем, большие дворы оставляем
    cv2.drawContours(F2,cs,-1,1,-1); hol=((F2>0)&(M==0)).astype(np.uint8); hol=cv2.morphologyEx(hol,cv2.MORPH_OPEN,np.ones((9,9),np.uint8)); q,l2,s2,_=cv2.connectedComponentsWithStats(hol); 
    for i in range(1,q):
        if s2[i][4]*.1156>40: F2[l2==i]=0
    M=cv2.morphologyEx(F2,cv2.MORPH_OPEN,np.ones((5,5),np.uint8)); M=cv2.dilate(M,e)     # + половина толщины линии
    return M,x0-8,y0-8
def ortho(p):
    "спрямление: если дом почти прямоугольный — прямоугольник, иначе стороны по двум главным направлениям"
    m=p.minimum_rotated_rectangle
    if p.area/m.area>.8: 
        s=math.sqrt(p.area/m.area); return affinity.scale(m,s,s)
    q=p.simplify(1.3).buffer(0); q=max(shapely.get_parts(q),key=lambda g:g.area); c=np.array(q.exterior.coords); d=np.diff(c,axis=0); l=np.hypot(*d.T); a=np.arctan2(d[:,1],d[:,0]); th=math.atan2((l*np.sin(4*a)).sum(),(l*np.cos(4*a)).sum())/4
    if abs((l*np.exp(4j*(a-th))).sum())/l.sum()<.72: return q
    def fixr(r):
        c=np.array(r.coords)[:-1]; R_=np.array([[math.cos(th),math.sin(th)],[-math.sin(th),math.cos(th)]]); c=c@R_.T; n=len(c); E=[]
        for i in range(n):
            a_,b_=c[i],c[(i+1)%n]; dx,dy=abs(b_-a_); t='h' if dy<.42*dx else 'v' if dx<.42*dy else 'd'; E.append([t,a_,b_,(a_[1]+b_[1])/2 if t=='h' else (a_[0]+b_[0])/2,math.hypot(dx,dy)])
        G=[]                                                      # подряд идущие стороны одного направления — в одну
        for e in E:
            if G and G[-1][0]==e[0]!='d' and abs(G[-1][3]-e[3])<1.6: g=G[-1]; g[3]=(g[3]*g[4]+e[3]*e[4])/(g[4]+e[4]); g[4]+=e[4]; g[2]=e[2]
            else: G.append(list(e))
        if len(G)>2 and G[0][0]==G[-1][0]!='d' and abs(G[0][3]-G[-1][3])<1.6: g=G.pop(); G[0][3]=(G[0][3]*G[0][4]+g[3]*g[4])/(G[0][4]+g[4]); G[0][1]=g[1]
        out=[]; m=len(G)
        for i in range(m):
            g,hh=G[i],G[(i+1)%m]
            if g[0]=='h' and hh[0]=='v': out.append((hh[3],g[3]))
            elif g[0]=='v' and hh[0]=='h': out.append((g[3],hh[3]))
            elif g[0]==hh[0]!='d': 
                x=(g[2]+hh[1])/2; out+= [(x[0],g[3]),(x[0],hh[3])] if g[0]=='h' else [(g[3],x[1]),(hh[3],x[1])]
            else: x=g[2]; out.append((x[0],g[3]) if g[0]=='h' else (g[3],x[1]) if g[0]=='v' else (x[0],hh[3]) if hh[0]=='h' else (hh[3],x[1]) if hh[0]=='v' else tuple(x))
        return np.array(out)@R_
    try:
        e=Polygon(fixr(q.exterior)).buffer(0); hs=[Polygon(fixr(r)).buffer(0) for r in q.interiors if Polygon(r).area>25]
        g=e.difference(unary_union(hs)) if hs else e; g=max(shapely.get_parts(g),key=lambda g:g.area)
        if g.area>0 and g.symmetric_difference(p).area<.3*p.area: return g
    except Exception: pass
    return q
used={}; out=[]
late=[]
for (c,f,v,t,a) in sorted(seeds,key=lambda s:-s[2]):
    r=region(*c)
    if r is None and t!=1: late.append((c,f,v,t,a))
    if r is None or (t==1 and r[2]>420): continue
    key=r[:2]
    if key in used: continue
    used[key]=1; M,x0,y0=grow(*key); cs,hi=cv2.findContours(M,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE)
    for i,k in enumerate(cs):
        if hi[0][i][3]>=0 or len(k)<8: continue
        fn=lambda k:(k[:,0].astype(float)+[x0+.5,y0+.5])*.34+[X0,Z0]
        p=Polygon(fn(k),[fn(cs[j]) for j in range(len(cs)) if hi[0][j][3]==i and cv2.contourArea(cs[j])*.1156>28]).buffer(0)
        if p.area<16 or not PLATE.intersects(p): continue
        g=ortho(max(shapely.get_parts(p),key=lambda g:g.area)).buffer(0)
        if g.is_empty: continue
        g=max(shapely.get_parts(g),key=lambda g:g.area); out.append([g,f,v,t])
# наложения: старше тот, у кого подпись увереннее
res=[]; tree=None
for g,f,v,t in sorted(out,key=lambda q:(-(q[3]==2),-q[2])):
    for h,*_ in res:
        if h.intersects(g): g=g.difference(h.buffer(.02))
        if g.is_empty: break
    ps=[p for p in shapely.get_parts(g) if p.geom_type=='Polygon' and p.area>16 and p.buffer(-1.2).area>2]
    for p in ps: res.append((p,f,v,t))
nl=0
for c,f,v,t,a in late:
    p=Point(c[0]*.34+X0,c[1]*.34+Z0)
    if any(r[0].distance(p)<1 for r in res): continue
    g=growrect(c,a)
    if g is None or not PLATE.intersects(g): continue
    for h,*_ in res:
        if h.intersects(g): g=g.difference(h.buffer(.02))
    ps=[p_ for p_ in shapely.get_parts(g) if p_.geom_type=='Polygon' and p_.area>25 and p_.buffer(-1.6).area>4]
    for p_ in ps: res.append((p_,f,v,3)); nl+=1
print('вторым проходом',nl)
for q in fx.get('add',[]):
    g=Polygon(q[0]).buffer(0)
    for h,*_ in res:
        if h.intersects(g): g=g.difference(h.buffer(.02))
    res+=[(p_,q[1],9,2) for p_ in shapely.get_parts(g) if p_.geom_type=='Polygon' and p_.area>20]
import streets
NO=unary_union([Polygon(streets.LINE).buffer(3),*GARD,*[Polygon(q) for q in fx.get('clear',[])]]); res=[r for r in res if r[0].intersection(NO).area<.35*r[0].area]
for q in fx['off']: res=[r for r in res if not r[0].contains(Point(*q[:2]))]
print('домов с плана',len(res),round(sum(r[0].area for r in res)),'м²')
# ---- уцелевшие дома: контур OSM лежит на линиях плана
DT=cv2.distanceTransform(1-line,cv2.DIST_L2,5)*.34
def onplan(g):
    L=g.exterior.length; s=np.arange(0,L,1.); q=shapely.get_coordinates(shapely.line_interpolate_point(g.exterior,s)); u,v=toim(q[:,0],q[:,1]); u=np.clip(u.astype(int),0,W-1); v=np.clip(v.astype(int),0,H-1); return float((DT[v,u]<1.9).mean())
from osmareas import A as OA, rings, under
osm=[]
for b in json.load(open('osm/buildings.json')):
    t=b['t']
    if under(t) or 'building' not in t or t['building'] in('roof','service','kiosk','construction'): continue
    ps=[Polygon(np.array(r).reshape(-1,2)/10,).buffer(0) for r in b['g'][:1] if len(r)>6]
    if ps and ps[0].area>45: osm.append([b['i'],ps[0],t])
for e in OA:
    if e.get('r') and 'building' in e['t'] and not under(e['t']):
        g=rings(e['o']); g=g.difference(rings(e['n'])) if e['n'] else g
        if not g.is_empty: osm.append(['r%d'%e['i'],max(shapely.get_parts(g),key=lambda q:q.area),e['t']])
U=unary_union([r[0] for r in res]); keep=[]
for i,g,t in osm:
    y=re.search(r'(1[4-9]\d\d|20\d\d)',str(t.get('start_date',''))); y=int(y[1]) if y else 0; s=onplan(g); cov=g.intersection(U).area/g.area
    c_=g.centroid; zar=470<c_.x<896 and -105<c_.y<230 or -330<c_.x<-60 and -560<c_.y<-380
    ok=(y and y<=1937) or (not y and not zar and (s>.8 or s>.64 and cov>.55)); ok=ok and not NO.intersects(g.centroid)
    if ok and PLATE.intersects(g): keep.append((i,g,t,y,round(s,2),round(cov,2)))
print('уцелевших домов',len(keep),'из',len(osm))
pickle.dump(dict(plan=res,osm=keep,all=osm),open('hist/b37.pkl','wb'))
