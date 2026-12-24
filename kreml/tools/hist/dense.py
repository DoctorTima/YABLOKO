# Уплотнение кварталов 1913 и 1938 годов: raw/hist.pkl → raw/hist.pkl (поля b, fence, lawn, plant, fount). После hplan.py, до hcity.py.
# Там, где на плане дома не распознаны, уличный фронт и дворы застраиваются рядовыми домами, флигелями и сараями — это условная застройка;
# промежутки между домами по улице закрываются глухими заборами с воротами, а крупные дворы становятся садами, если на плане показаны деревья.
import sys; sys.path[:0]=['/home/claude/work/hist','/home/claude/work']
import hplan as P, pickle, random, math, numpy as np, cv2, shapely, os
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union
from geo import *
u,polys,PLATE=P.u,P.polys,P.PLATE
SKVER={1938:Polygon([(72,-792),(80,-758),(88,-722),(98,-676),(114,-652),(138,-642),(162,-646),(190,-660),(205,-680),(206,-702),(194,-752),(184,-792),(120,-792)]),1913:Polygon([(112,-748),(168,-762),(180,-746),(188,-700),(178,-676),(142,-664),(116,-676),(106,-704)])}
TEATR=Polygon([(-12,-800),(60,-845),(212,-820),(222,-760),(232,-704),(250,-688),(226,-672),(196,-650),(170,-618),(150,-606),(128,-600),(96,-592),(70,-606),(62,-640),(74,-672),(62,-712),(48,-748),(30,-770)])
FOUNT=(146,-708); REV=Polygon([(-40,-472),(-62,-484),(-34,-528),(48,-604),(66,-632),(150,-606),(126,-584),(100,-582),(24,-512),(26,-494),(8,-478)]); BOL=Polygon([(-160,740),(-70,696),(20,640),(100,596),(150,566),(180,610),(172,650),(150,668),(80,700),(0,770),(-60,806),(-130,806)])
CLOSED={1938:[Polygon([(300,-52),(470,-80),(478,205),(360,205)]),Polygon([(-330,-560),(-196,-600),(-60,-560),(-20,-552),(22,-520),(26,-492),(-6,-476),(-60,-400),(-330,-330)]),P.Zd,Polygon([(-335,-372),(-262,-390),(-225,-300),(-330,-290)]),Polygon([(-545,268),(-400,262),(-330,400),(-420,372),(-450,340),(-545,330)]),Polygon([(400,336),(486,336),(512,420),(545,520),(470,560),(440,470)])],
        1913:[Polygon([(300,-52),(352,-62),(384,-30),(398,40),(396,205),(330,205)]),Polygon([(-400,262),(-300,292),(-205,400),(-330,402)]),Polygon([(-545,268),(-400,255),(-395,300),(-500,318)])]}
PATH=unary_union([Point(FOUNT).buffer(11.5)]+[LineString([FOUNT,(FOUNT[0]+90*math.cos(k),FOUNT[1]+90*math.sin(k))]).buffer(1.7) for k in(.12,1.42,3.26,4.56)])
def raster(g):
    m=np.zeros((H,W),np.uint8)
    for p in polys(g,.2): cv2.fillPoly(m,[np.stack(toim(*np.array(r.coords).T),1).round().astype(np.int32) for r in[p.exterior,*p.interiors]],1)
    return m
def vector(m,lo=20):
    cs,hi=cv2.findContours(m,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE); f=lambda k:(k[:,0].astype(float)+.5)*R+[X0,Z0]; out=[]
    for i,k in enumerate(cs):
        if hi[0][i][3]>=0 or len(k)<8: continue
        out.append(Polygon(f(k),[f(cs[j]) for j in range(len(cs)) if hi[0][j][3]==i and len(cs[j])>8]).buffer(0))
    return u([g for g in out if g.area>lo])
# деревья на плане 1937 года — мелкие кружки: густые места — сады
_n,_l,_s,_c=cv2.connectedComponentsWithStats((cv2.imread('/home/claude/work/hist/p37.png',0)<140).astype(np.uint8),connectivity=8)
_ok=(_s[:,2]>=4)&(_s[:,2]<=13)&(_s[:,3]>=4)&(_s[:,3]<=13)&(np.abs(_s[:,2]-_s[:,3])<5); _t=np.zeros((H//8+1,W//8+1),np.float32)
for x,y in _c[1:][_ok[1:]]: _t[int(y)//8,int(x)//8]+=1
TREES=cv2.resize(cv2.GaussianBlur(_t,(0,0),3.2),(W,H),interpolation=cv2.INTER_LINEAR)
def joint(ways,sq,H0,y,soft):
    "тупики: конец улицы, который не дошёл до соседней, продолжаем до неё, если на пути нет дома"
    rb=[g if g is not None else l.buffer(w/2,cap_style='flat') for _,w,l,g in ways]; add=[]; HB=H0.buffer(1.); shapely.prepare(HB); HD=H0.difference(soft.buffer(.05)).buffer(1.); shapely.prepare(HD); left=[]
    for i,(n,w,l,g) in enumerate(ways):
        oth=unary_union([rb[j] for j in range(len(rb)) if j!=i and rb[j].distance(l)<45]+[sq]); c=np.array(l.coords)
        for p,q in((l.coords[0],l.interpolate(min(9,l.length*.6))),(l.coords[-1],l.interpolate(max(l.length-9,l.length*.4)))):
            P_=Point(p)
            if oth.distance(P_)<.6 or not PLATE.buffer(-12).contains(P_): continue
            d=np.array([p[0]-q.x,p[1]-q.y]); d/=np.hypot(*d)+1e-9; best=None; wd=w if g is None else max(4.5,min(w,2*g.boundary.distance(l.interpolate(min(9,l.length/2) if p==l.coords[0] else max(l.length-9,l.length/2)))))
            for a,hard in[(a,HB) for a in range(-70,71,10)]+[(a,HD) for a in range(-50,51,10)]:
                if hard is HD and best: break
                r=math.radians(a); e=np.array([d[0]*math.cos(r)-d[1]*math.sin(r),d[0]*math.sin(r)+d[1]*math.cos(r)]); ray=LineString([p,(p[0]+e[0]*46,p[1]+e[1]*46)]); h=ray.intersection(oth)
                if h.is_empty: continue
                k=h.distance(P_); s=LineString([(p[0]-e[0]*1.,p[1]-e[1]*1.),(p[0]+e[0]*(k+3),p[1]+e[1]*(k+3))]).buffer(max(wd/2-.6,2.),cap_style='flat')
                if hard.intersection(s).area>1.5 or hard is HD and k>30: continue
                c_=k*(1+abs(a)/70); 
                if best is None or c_<best[0]: best=(c_,s.union(P_.buffer(max(wd/2-.6,2.))),wd,LineString([p,(p[0]+e[0]*(k+3),p[1]+e[1]*(k+3))]))
            if best: add.append((n,best[2],best[3],best[1]))
            else: left.append((n,round(p[0]),round(p[1])))
    print(y,'улиц продлено',len(add),'тупиков осталось',left); return add
def rect(o,t,n,a0,a1,b0,b1): return Polygon([o+t*a0+n*b0,o+t*a1+n*b0,o+t*a1+n*b1,o+t*a0+n*b1])
def dense(y,res):
    B=res['b']; K=res['keep']
    if y==1913:                                     # проезды вокруг Болотной площади — как на плане 1937 года
        H0=u([b['g'] for b in B]+[K]).buffer(1.7)
        for n,w,l,g in ALL[1938]['ways']:
            if n=='Болотная площадь' and l.within(box(-185,540,190,760)) and l.length>30: res['ways'].append((n,12.,l,max(polys(l.buffer(6.2).difference(H0).buffer(-1.2).buffer(1.2),5),key=lambda q:q.area)))
    n0=len(res['ways'])
    if y==1913: l=LineString([(-150,747),(-186,757),(-214,772),(-238,797)]); res['ways'].append(('Болотная площадь',10.,l,l.buffer(5.4)))
    res['ways']+=joint(res['ways'],u(P.SQ[y]+[TEATR]+([REV,BOL] if y>1920 else [])+[P.RED]),u([b['g'] for b in B]+[K]),y,u([b['g'] for b in B if b['k'] in('kh','fill') and b['g'].area<700])); JN=u([g for _,w,l,g in res['ways'][n0:]])
    for b in B:
        if b['g'].intersects(JN): b['g']=max(polys(b['g'].difference(JN.buffer(1.5)),1) or [b['g'].buffer(-.1)],key=lambda q:q.area)
    B[:]=[b for b in B if b['g'].area>16]
    ways=[(w,l,g) for _,w,l,g in res['ways']]; rnd=random.Random(1937 if y>1920 else 1913)
    WAY=u([g if g is not None else l.buffer(w/2) for w,l,g in ways]); big_=unary_union([P.kept(y,['univ']).convex_hull.buffer(2),P.kept(y,['national']).convex_hull.buffer(9)])
    if y>1920:                                       # новые дома атласа: гостиница «Москва», Совнарком, улица Горького
        HOT=P.kept(y,['hotel']); big_=unary_union([big_,HOT.convex_hull.buffer(34),P.kept(y,['soviet']).buffer(30),P.kept(y,['tver']).buffer(15)]); TV=P.kept(y,['tver']); K=unary_union([K,TV]); res['keep']=K; nb=[]
        for b in B:
            if b['g'].intersection(TV.buffer(1)).area>.12*b['g'].area: continue
            if b['g'].intersects(HOT.convex_hull.buffer(4)):
                if b['k']=='osm': b['L']=6; b['h']=0; b['g']=max(polys(b['g'].difference(HOT.buffer(.3)),1),key=lambda q:q.area)
                if b['g'].area/b['g'].length<4: continue
            nb.append(b)
        B[:]=nb; Hs=u([b['g'] for b in B]+[K])
    sq=u(P.SQ[y]+[TEATR]+([REV,BOL] if y>1920 else [])); sk=SKVER[y]; Hs=u([b['g'] for b in B]+[K])
    # сквер на Театральной и площадь вокруг него
    sq=sq.difference(Hs.buffer(1.5)).difference(sk); ST=unary_union([WAY,sq])
    # на плане улица шире ленты: свободную полосу до линии домов оставляем улице
    m=np.zeros((H,W),np.uint8)
    for w,l,g in ways: cv2.polylines(m,[np.stack(toim(*np.array(l.coords).T),1).round().astype(np.int32)],False,1,1)
    n=np.bincount(P._c[m>0],minlength=P._k); ok=n>34; ok[0]=False; d=cv2.distanceTransform(1-m,cv2.DIST_L2,5)*R; sm=((ok[P._c])&(d<13)).astype(np.uint8)
    sm=cv2.morphologyEx(sm,cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9))); SM=vector(sm,60).simplify(.8).buffer(0)
    if y==1913: SM=SM.difference(P.Z13)
    no=u([big_,ST.buffer(2.),SM,sk.buffer(3),P.WATER.buffer(17),P.KR.buffer(40),P.RED.buffer(5),*[g.buffer(9) for g in P.GARD],Polygon([(-374,-120),(-345,-340),(-262,-330),(-280,-110)]).buffer(5),Polygon([(600,-800),(640,-800),(905,-440),(905,-800)]),*CLOSED[y]]+([P.streets.decks.buffer(4)] if y>1920 else [Polygon([(-215,800),(-190,745),(80,590),(150,545),(205,600),(190,660),(-20,806)])])+([BOL.buffer(4)] if y>1920 else []))
    blk=PLATE.difference(no).buffer(-1.2).buffer(1.2,join_style='mitre'); used=Hs; gard=vector((TREES>.30).astype(np.uint8),350).buffer(-2).buffer(2); add=[]; fence=[]
    mine=[]; parts=[p.simplify(.2) for p in polys(Hs,1)]; tree=shapely.STRtree(parts); BG=[b['g'] for b in B]; bt=shapely.STRtree(BG)
    def put(g,kind,L):
        nonlocal used
        for p in polys(g.difference(used),14):
            if p.buffer(-1.9).area<4: continue
            p=p.simplify(.15); add.append(dict(g=p,L=L,h=0,k=kind,n='',s='')); mine.append(p); used=used.union(p)
    for Bk in polys(blk,60):
        bb=box(*Bk.bounds).buffer(24); used=u([parts[j].intersection(bb) for j in tree.query(bb)]); mine.clear(); front=ST.intersection(bb).buffer(17); shapely.prepare(front); SMl=SM.intersection(bb); B5=Bk.buffer(.5); shapely.prepare(B5); gl=gard.intersection(bb); cen=Bk.centroid; kg=cen.x>90 and cen.y<240          # Китай-город и Зарядье плотнее
        rings=[r for r in[Bk.exterior,*Bk.interiors]]
        if Bk.area<900 and used.intersection(Bk.buffer(6)).area<30: continue      # островок посреди площади — не квартал
        for r in rings:
            r=r.simplify(1.3); c=np.array(r.coords)
            for a,b in zip(c,c[1:]):
                l=float(np.hypot(*(b-a)))
                if l<8: continue
                t=(b-a)/l; nn=np.array([-t[1],t[0]]); mid=(a+b)/2
                if not Bk.contains(Point(mid+nn*.6)): nn=-nn
                if not front.contains(Point(mid)) and SMl.distance(Point(mid))>2.5: continue
                s=0.
                while s<l-7:
                    done=False
                    for w in rnd.sample([25,22,19,16],4)+[13,10.5,8.5]:
                        if s+w>l+.6: continue
                        for dp in((15,13,11.5) if w>14 else (12,10,8.5)):
                            q=rect(a,t,nn,s,s+w,.05,dp)
                            if not B5.contains(q): continue
                            iv=used.intersection(q).area
                            if iv>.05*q.area or used.intersection(rect(a,t,nn,s+1,s+w-1,-3,3)).area>2: continue
                            put(q.buffer(0),'fill',0); done=True; s+=w+(0 if rnd.random()<.72 else 4.2); break
                        if done: break
                    if not done: s+=1.6
        # дворы: флигели и службы, пока остаются большие пустые места
        yard=Bk.difference(used).difference(gl); lim=9.4 if kg else 12.2; big=0
        x0,z0,x1,z1=Bk.bounds; x0-=1; z0-=1; li=lambda q:((np.array(q)-[x0,z0])/R).round().astype(np.int32); fr=np.zeros((int((z1-z0)/R)+4,int((x1-x0)/R)+4),np.uint8)
        for p in polys(yard,.2): cv2.fillPoly(fr,[li(k.coords) for k in[p.exterior,*p.interiors]],1)
        while big<160:
            sub=cv2.copyMakeBorder(fr,1,1,1,1,cv2.BORDER_CONSTANT); dt=cv2.distanceTransform(sub,cv2.DIST_L2,5)*R; _,mx,_,pt=cv2.minMaxLoc(dt)
            if mx<lim: break
            big+=1; o=np.array([(pt[0]-1+.5)*R+x0,(pt[1]-1+.5)*R+z0]); pt_=Point(o)
            br=Bk.boundary; dq=br.project(pt_) if br.geom_type=='LineString' else 0; near=br.interpolate(dq); q2=br.interpolate(dq+3) if br.geom_type=='LineString' else near; near_h=min(mine+[BG[j] for j in bt.query(pt_.buffer(34))],key=lambda g:g.distance(pt_),default=None)
            if near_h is not None: k=np.array(near_h.minimum_rotated_rectangle.exterior.coords); e=k[1]-k[0]; f=k[2]-k[1]; e=e if np.hypot(*e)>np.hypot(*f) else f
            else: e=np.array([q2.x-near.x,q2.y-near.y])
            e=e/(np.hypot(*e)+1e-9) if np.hypot(*e)>0 else np.array([1.,0]); f=np.array([-e[1],e[0]]); best=None; ok_=Bk.intersection(pt_.buffer(24)).difference(used.intersection(pt_.buffer(30)).buffer(3.4)).difference(gl); shapely.prepare(ok_)
            for ax,bx in((e,f),(f,e)):
                for L_ in(28,23,18,14,10):
                    for D_ in(10.5,8.5,7):
                        for of in(0,-6,6):
                            q=rect(o+ax*of,ax,bx,-L_/2,L_/2,-D_/2,D_/2)
                            if ok_.contains(q) and (best is None or q.area>best.area): best=q
            if best is None: cv2.circle(fr,(pt[0]-1,pt[1]-1),int(5/R),0,-1); continue
            put(best,'wing',rnd.choice([1,2,2,2,3]) if best.area>110 else 1); cv2.fillPoly(fr,[li(best.exterior.coords)],0)
        # заборы и ворота между домами по улице
        hh=used.intersection(Bk)
        if Bk.area<420 or hh.area<.14*Bk.area: continue
        hh=hh.buffer(11); shapely.prepare(hh)
        for r in rings:
            ln=r.difference(used.buffer(.9))
            for g in (ln.geoms if hasattr(ln,'geoms') else [ln]):
                if g.is_empty or g.length<1.6: continue
                g=g.simplify(.7); c=np.array(g.coords)
                for a,b in zip(c,c[1:]):
                    if np.hypot(*(b-a))>1.2 and hh.contains(Point(a)) and hh.contains(Point(b)) and (front.contains(Point((a+b)/2)) or SMl.distance(Point((a+b)/2))<2.5): fence.append((tuple(a),tuple(b)))
    out=B+add; H2=u([b['g'] for b in out]+[K]); yards=blk.difference(H2.buffer(2.2)).buffer(-1.6).buffer(1.6)
    green=[]
    for p in polys(yards,130):
        q=p.intersection(gard).buffer(-1.5).buffer(1.5)
        if q.area>90: green+=polys(q.buffer(-3.2).buffer(3.),160); continue
        if rnd.random()<(.25 if p.centroid.x>90 and p.centroid.y<240 else .55): green+=polys(p.buffer(-3.4,quad_segs=2).buffer(2.,quad_segs=2),70)
    res.update(b=out,sq=[g for g in polys(sq,20)],lawn=shapely.to_wkb(u([sk.intersection(PLATE).difference(Hs.buffer(3)).difference(PATH)])),plant=shapely.to_wkb(u(green)),walk=shapely.to_wkb(u([SM])),sqv=shapely.to_wkb(P.SQ[y][2].difference(Hs.buffer(2)) if y==1913 else Polygon()),open=shapely.to_wkb(u(CLOSED[y]+[big_])),fence=fence,fount=[FOUNT])
    import collections; print(y,'домов',len(out),dict(collections.Counter(b['k'] for b in out)),'площадь',round(H2.area),'заборов',len(fence),'сады',round(u(green).area))
    im=np.full((H,W,3),(178,196,206),np.uint8)
    def fp(g,c):
        for p in polys(g,.5): cv2.fillPoly(im,[np.stack(toim(*np.array(r.coords).T),1).round().astype(np.int32) for r in[p.exterior,*p.interiors]],c)
    fp(P.WATER,(190,150,110)); fp(SM,(200,205,210)); fp(sq,(150,150,150)); fp(WAY,(110,110,115)); [fp(g,(120,190,140)) for g in[*P.GARD,sk,u(green)]]; fp(P.KR,(150,190,220)); fp(K,(60,60,160))
    for b in out: fp(b['g'],{'osm':(130,130,60),'church':(40,200,250),'plan':(70,140,210),'kh':(170,90,170),'fill':(90,170,90),'wing':(60,120,60)}[b['k']])
    for a,b in fence: cv2.line(im,*[tuple(int(v) for v in toim(*q)) for q in(a,b)],(40,40,160),2)
    cv2.imwrite(f'/tmp/s/dense{y}.png',cv2.resize(im,None,fx=.31,fy=.31,interpolation=cv2.INTER_AREA))
if __name__=='__main__':
    src='raw/hist0.pkl'
    if '--fresh' in sys.argv or not os.path.exists(src): import shutil; shutil.copy('raw/hist.pkl',src)
    D=pickle.load(open(src,'rb'))
    ALL=D
    for y in(1938,1913): D[y]['ways']=[(n,w,shapely.from_wkb(l),None if g is None else shapely.from_wkb(g)) for n,w,l,g in D[y]['ways']]
    for y in(1913,1938):
        dense(y,D[y]); D[y]['ways']=[(n,w,shapely.to_wkb(l),None if g is None else shapely.to_wkb(g)) for n,w,l,g in D[y]['ways']]
    pickle.dump(D,open('raw/hist.pkl','wb'))
