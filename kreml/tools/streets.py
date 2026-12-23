# Улицы вокруг Кремля по данным OpenStreetMap (© участники OpenStreetMap, ODbL): проезжая часть по числу полос,
# бортовой камень, тротуары, разметка — полосы, двойная сплошная, стоп-линии, стрелки, «зебры», полоса «А».
# 1938 год — та же сеть главных улиц без современной разметки.
import json, math, collections
import numpy as np, shapely, cv2
from shapely.geometry import LineString, Polygon, Point, MultiLineString
from shapely.ops import linemerge, unary_union
import mapbox_earcut as earcut
from ground import CELLS as MAIN, GH, gx, gz, NX, NZ, X0, X1, Z0, Z1, mesh_h
def mat(h,k=0): return ((h>>16)&255)|(((h>>8)&255)<<8)|((h&255)<<16)|(k<<24)
ASPH=mat(0x686563); KERB=mat(0xc9c4b8); KERBS=mat(0xaaa59a); SIDE=mat(0xd9d1c1,11); PAVE=mat(0xd3c9b6,11); MARK=mat(0xf4efe4); OLD=ASPH
COB=mat(0xa89c8a,8); STONE=mat(0xcbbfa9,11)
OLD13={'Моховая улица':13,'Большая Никитская улица':10,'улица Воздвиженка':12,'улица Знаменка':10,'улица Волхонка':11,'Никольская улица':9,'улица Ильинка':10,'улица Варварка':9,'улица Балчуг':10,'улица Большая Дмитровка':10,'Лебяжий переулок':6,'улица Ленивка':7,'Газетный переулок':7,'Никитский переулок':7,'Романов переулок':7,'Хрустальный переулок':7,'Рыбный переулок':7,'Ветошный переулок':7,'Богоявленский переулок':7,'Старопанский переулок':6,'Большой Черкасский переулок':8,'Фалеевский переулок':6,'1-й Раушский переулок':6,'Садовническая улица':9,'Георгиевский переулок':7,'Камергерский переулок':7}
ROAD,TOP=.27,.42                            # проезжая часть и тротуар над рельефом
OSM=json.load(open('osm/roads.json')); LINE=json.load(open('raw/wall_line.json'))['line']
KREM=Polygon(LINE).buffer(4.5)
DECK={'bmos':(441.41,269.26,86.45,-209,250,3,91.32),'bkam':(-366.37,447.54,65.13,-125,350,74,102.5)}
def rect(k,t0,t1,b):
    x,z,a,*_=DECK[k]; c,s=math.cos(math.radians(a)),math.sin(math.radians(a))
    return Polygon([(x+t*c-w*s,z+t*s+w*c) for t,w in ((t0,-b),(t1,-b),(t1,b),(t0,b))])
decks=unary_union([rect(k,DECK[k][3],DECK[k][4],20.6) for k in DECK])
ramps=unary_union([rect(k,DECK[k][3],DECK[k][5]-DECK[k][6],20.6) for k in DECK]+[rect(k,DECK[k][5]+DECK[k][6],DECK[k][4],20.6) for k in DECK])
south=LineString([(456.9,518.8),(459.5,554),(460,573),(460,591),(462,629),(458,644),(444,668),(443.6,706.6),(460,806)]).buffer(16.2,cap_style='flat')   # спуск Москворецкого моста и мост через канал остаются из атласа
ends=[rect(k,DECK[k][3]-.5,DECK[k][3]+.5,15) for k in DECK]+[rect('bkam',DECK['bkam'][4]-.5,DECK['bkam'][4]+.5,15)]
SKIP={'Красная площадь','Троицкие ворота','проезд Воскресенские Ворота','Кремлёвский проезд'}
MAINC={'primary','secondary','primary_link','secondary_link'}
def num(v):
    try: return int(float(str(v).split(';')[0]))
    except Exception: return 0
class Way: pass
def ways(Y):
    out=[]
    old=[{'i':1,'t':{'highway':'tertiary','name':'Моховая улица'},'g':[-5112,1780,-5140,2340,-5190,2750,-5262,3160]}] if Y==1913 else []     # до 1930-х Моховая выходила прямо к Волхонке
    for e in OSM+old:
        t=e.get('t')
        if not t: continue
        h=t.get('highway')
        ped=h=='pedestrian' and t.get('area')!='yes'
        if not ped and h not in MAINC|{'tertiary','tertiary_link','unclassified','residential'}: continue
        if t.get('tunnel') or t.get('name') in SKIP: continue
        g=np.array(e['g']).reshape(-1,2)/10
        if len(g)<2: continue
        w=Way(); w.id=e['i']; w.t=t; w.name=t.get('name',''); w.ped=ped; w.cls=h; w.L=LineString(g); w.one=t.get('oneway')=='yes'
        n=num(t.get('lanes')) or (1 if w.one or h in('unclassified','residential') else 2)
        w.big=h in MAINC; lw=3.3 if w.big else 3.1
        w.n=n; w.lw=lw; w.w=n*lw+.5 if n>1 else (4.4 if w.one else 5.4)
        if ped: w.w=9 if w.name=='Никольская улица' else 7
        if ped and Y<1960: w.ped=False; w.w=8 if w.name=='Никольская улица' else 6; w.n=1     # пешеходными эти улицы стали в XXI веке
        w.b=0 if w.one else (num(t.get('lanes:backward')) or n//2)
        w.psv=num(t.get('lanes:psv') or t.get('lanes:psv:forward') or 0); w.bridge=bool(t.get('bridge'))
        w.turn=(t.get('turn:lanes') or t.get('turn:lanes:forward') or '').split('|') if (t.get('turn:lanes') or t.get('turn:lanes:forward')) else []
        if Y==1913:
            if w.name not in OLD13: continue
            w.ped=False; w.w=OLD13[w.name]; w.n=1; w.big=False
        out.append(w)
    return out
def polys(g,least=1):
    "все многоугольники, в том числе вложенные в сборные фигуры"
    if g is None or g.is_empty: return []
    st=[g if g.is_valid else shapely.make_valid(g)]; out=[]
    while st:
        q=st.pop()
        if q.geom_type=='Polygon':
            if q.area>least: out.append(q)
        elif q.geom_type in('MultiPolygon','GeometryCollection'): st.extend(shapely.get_parts(q))
    return out
def obstacles(P,ids,skip,ground):
    "пятна зданий: всё, что выше земли на 2 м и шире метра"
    S=2; x0,z0=-560,-900; W,H=int(1470*S),int(1720*S); im=np.zeros((H,W),np.uint8)
    lo=P[:,:,1].min(1); c=P.mean(1); m=~np.isin(ids,skip)&(lo>ground(c[:,0],c[:,2])+2.0)
    q=((P[m][:,:,[0,2]]-[x0,z0])*S*16).round().astype(np.int32)
    for t in q: cv2.fillConvexPoly(im,t,255,cv2.LINE_8,4)
    im[int((160-z0)*S):int((245-z0)*S),int((690-x0)*S):int((870-x0)*S)]=0        # парящий мост над набережной — не препятствие
    im=cv2.morphologyEx(cv2.morphologyEx(im,cv2.MORPH_CLOSE,np.ones((3,3))),cv2.MORPH_OPEN,np.ones((4,4)))
    cs,_=cv2.findContours(im,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
    return unary_union([Polygon(c[:,0]/S+[x0,z0]).buffer(0).simplify(.6) for c in cs if len(c)>3 and cv2.contourArea(c)>12])
class Cells:
    "все треугольники рельефа с их плоскостями: полигон режется по ним и ложится ровно на землю"
    def __init__(s,extra):   # extra: [n,3,3] земля вне основной сетки (уже опущена на 0,1)
        c=[]; 
        for j in range(NZ):
            for i in range(NX):
                a,b,cc,d=[(gx[i],GH[j,i],gz[j]),(gx[i],GH[j+1,i],gz[j+1]),(gx[i+1],GH[j+1,i+1],gz[j+1]),(gx[i+1],GH[j,i+1],gz[j])]; c+=[(a,b,cc),(a,cc,d)]
        E=extra.copy(); E[:,:,1]+=.1; T=np.concatenate([np.array(c),E]); n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); ok=np.abs(n[:,1])>1e-6; T,n=T[ok],n[ok]
        s.pl=np.c_[-n[:,0]/n[:,1],-n[:,2]/n[:,1],T[:,0,1]+(n[:,0]*T[:,0,0]+n[:,2]*T[:,0,2])/n[:,1]]
        s.P=shapely.polygons(np.concatenate([T[:,:,[0,2]],T[:,:1,[0,2]]],1)); s.tree=shapely.STRtree(s.P); s.T=T
    def h(s,x,z):
        x,z=np.atleast_1d(np.asarray(x,float)),np.atleast_1d(np.asarray(z,float)); r=mesh_h(x,z); o=np.nonzero((x<X0)|(x>X1)|(z<Z0)|(z>Z1))[0]
        if len(o):
            pi,ci=s.tree.query(shapely.points(x[o],z[o]),predicate='intersects'); r[o]=6.13
            r[o[pi]]=s.pl[ci,0]*x[o[pi]]+s.pl[ci,1]*z[o[pi]]+s.pl[ci,2]
        return r
    def emit(s,g,off,c,i,out):
        ps=np.array(polys(g,.02)); 
        if not len(ps): return
        shapely.prepare(ps); pi,ci=s.tree.query(ps,predicate='intersects'); full=shapely.contains(ps[pi],s.P[ci])
        def put(v,t,w):
            y=s.pl[w,0]*v[:,0]+s.pl[w,1]*v[:,1]+s.pl[w,2]+off(v[:,0],v[:,1])
            for q in t: out.append((*[(v[k,0],y[k],v[k,1]) for k in q],c,i))
        for w in ci[full]: put(s.T[w][:,[0,2]],[(0,1,2)],w)
        I=shapely.intersection(ps[pi[~full]],s.P[ci[~full]])
        for g_,w in zip(I,ci[~full]):
            for h in polys(g_,2e-3):
                rs=[np.array(h.exterior.coords)[:-1]]+[np.array(r.coords)[:-1] for r in h.interiors]; v=np.concatenate(rs)
                put(v,earcut.triangulate_float64(v,np.cumsum([len(r) for r in rs]).astype(np.uint32)).reshape(-1,3),w)
def build(Y,P,ids,cells,plaza,lawn,river,skip,flat13=None):
    out=[]; mod=Y>=2026; W=ways(Y)
    ground=cells.h; region=unary_union(cells.P).buffer(.05).buffer(-1.2) if False else shapely.union_all(cells.P,grid_size=.01).buffer(.05).buffer(-.6)
    H=obstacles(P,ids,skip,ground); print('  здания-препятствия',round(H.area),'м²')
    solid=unary_union([ramps,south,KREM]) if Y!=1913 else unary_union([KREM,flat13])
    veh=[w for w in W if not w.ped and not(w.bridge and w.L.intersection(decks).length>w.L.length*.4)]
    U=unary_union([w.L.buffer(w.w/2,cap_style='flat',join_style='round') for w in veh]+[Point(w.L.coords[k]).buffer(w.w/2-.6) for w in veh for k in (0,-1) if any(o is not w and w.L.distance(o.L)<.2 and Point(w.L.coords[k]).distance(o.L)<.2 for o in veh)])
    U=U.buffer(4.5).buffer(-6).buffer(1.5)
    bad=unary_union([H.buffer(1.5),river,solid]); U=U.intersection(region).difference(bad).buffer(-1.2,quad_segs=4).buffer(1.2,quad_segs=5).simplify(.1)
    U=unary_union([p for p in polys(U) if p.area>60])
    if not mod: U=unary_union([Polygon(p.exterior,[r for r in p.interiors if Polygon(r).area>(500 if Y>1920 else 1500)]) for p in polys(U)])     # островки безопасности — современные
    if Y>1920:                                # съезды с мостов стыкуются с настилом без щели
        U=unary_union([U]+[e.buffer(1.2) for e in ends]).buffer(.8).buffer(-.8).difference(unary_union([decks.intersection(ramps),south]))
    ws=lambda w:2.4 if Y<1920 else 5.2 if w.big else 3.2 if w.cls.startswith('tert') else 2.2
    S=unary_union([w.L.buffer(w.w/2+ws(w),join_style='round') for w in veh]).buffer(2.5).buffer(-2.5)
    HU=unary_union([H,U]); S=unary_union([S,HU.buffer(6.5).buffer(-6.5).difference(HU).intersection(U.buffer(15))])      # тротуар доходит до домов
    PD=unary_union([w.L.buffer(w.w/2) for w in W if w.ped]).buffer(2).buffer(-2) if any(w.ped for w in W) else Polygon()
    no=unary_union([U.buffer(.35),river,solid,plaza]); S=unary_union([S,PD]).intersection(region).difference(unary_union([no,H.buffer(-.4),lawn])).buffer(-.35,quad_segs=2).buffer(.35,quad_segs=2).simplify(.09)
    S=unary_union([p for p in polys(S) if p.area>6])
    tips=unary_union(ends+[south.boundary.intersection(rect('bmos',250,254,17))]) if Y>1920 else Point(5000,5000)
    def ramp(x,z):                              # у мостов настил выше: последние 26 м плавно поднимаются к нему
        d=shapely.distance(tips,shapely.points(x,z)); t=np.clip(1-(d-1)/26,0,1); return .345*t*t*(3-2*t)
    road=lambda x,z:ROAD+ramp(x,z); top=lambda x,z:TOP+ramp(x,z)
    cells.emit(U,road,ASPH if Y>1920 else COB,0,out); n1=len(out); cells.emit(S,top,SIDE if Y>1920 else STONE,0,out); n2=len(out)
    # бортовой камень: верх 35 см и вертикальная грань
    def ring(co):
        c=np.array(co); d=np.hypot(*np.diff(c,axis=0).T); s=np.r_[0,np.cumsum(d)]; L=s[-1]; 
        t=np.unique(np.concatenate([s,np.arange(0,L,5.)])); q=np.c_[np.interp(t,s,c[:,0]),np.interp(t,s,c[:,1])]; return q[np.r_[True,np.hypot(*np.diff(q,axis=0).T)>.05]]
    cut=unary_union([ramps,south,river] if Y>1920 else [river,flat13]).buffer(.25)
    for p in polys(U):
        for ri,r in enumerate([p.exterior,*p.interiors]):
            q=ring(r.coords); 
            if len(q)<4: continue
            a=q[:-1]; nx=np.roll(a,-1,0)-a; nx/=np.hypot(nx[:,0],nx[:,1])[:,None]+1e-9; N=np.c_[nx[:,1],-nx[:,0]]; m=N+np.roll(N,1,0); m/=np.hypot(m[:,0],m[:,1])[:,None]+1e-9
            if r.is_ccw==(ri>0): m=-m           # наружу от проезжей части
            t=a+m*.5*.7
            if p.contains(Point(a[0]+m[0]*.2)): m=-m; t=a+m*.35
            y0=ground(a[:,0],a[:,1])+road(a[:,0],a[:,1]); y1=ground(a[:,0],a[:,1])+top(a[:,0],a[:,1])+.015; y2=ground(t[:,0],t[:,1])+top(t[:,0],t[:,1])+.015
            hid=shapely.contains_xy(cut,a[:,0],a[:,1])
            for k in range(len(a)):
                j=(k+1)%len(a)
                if hid[k] and hid[j]: continue
                A,B=(a[k,0],y0[k]-.02,a[k,1]),(a[j,0],y0[j]-.02,a[j,1]); C,D=(a[j,0],y1[j],a[j,1]),(a[k,0],y1[k],a[k,1]); E,F=(t[j,0],y2[j],t[j,1]),(t[k,0],y2[k],t[k,1])
                out.append((A,B,C,KERBS,0)); out.append((A,C,D,KERBS,0)); out.append((D,C,E,KERB,0)); out.append((D,E,F,KERB,0))
    n3=len(out)
    if mod: marks(veh,U,ground,road,out)
    print('  улицы: проезжая часть',round(U.area),'м², треугольников',n1,'тротуары',n2-n1,'борт',n3-n2,'разметка',len(out)-n3)
    lamps=[]
    if mod:                                     # фонари — на местах из OpenStreetMap
        no2=unary_union([U.buffer(.5),H.buffer(.3),river,decks,south,Polygon(LINE).boundary.buffer(4)]); shapely.prepare(no2); shapely.prepare(region)
        for e in OSM:
            if e.get('n')!='street_lamp': continue
            x,z=e['p'][0]/10,e['p'][1]/10; q=Point(x,z)
            if not region.contains(q) or no2.contains(q): continue
            up=S.contains(q); lamps.append([round(x*10),round((float(ground(x,z)[0])+(TOP if up else .3))*10),round(z*10)])
        print('  фонарей',len(lamps))
    return out,U,S,lamps
# ---------------------------------------------------------------- разметка
def marks(veh,U,ground,road,out):
    UU=U.buffer(-.25); shapely.prepare(UU)
    def quad(p):
        p=np.array(p); y=ground(p[:,0],p[:,1])+road(p[:,0],p[:,1])+.035; q=[(p[k,0],y[k],p[k,1]) for k in range(len(p))]
        for k in range(1,len(p)-1): out.append((q[0],q[k],q[k+1],MARK,0))
    def strip(p,q,w):
        d=np.subtract(q,p); l=np.hypot(*d)
        if l<.05: return
        n=np.array([-d[1],d[0]])/l*w/2; m=max(1,int(l//5.5)); 
        for k in range(m):
            a,b=np.add(p,d*k/m),np.add(p,d*(k+1)/m); quad([a+n,b+n,b-n,a-n])
    def runs(line):
        g=line.intersection(UU); return [l for l in shapely.get_parts(g) if l.geom_type=='LineString' and l.length>1]
    def solid(line,w=.16):
        for l in runs(line):
            c=np.array(l.simplify(.05).coords)
            for p,q in zip(c,c[1:]): strip(p,q,w)
    def dash(line,on=3.,off=6.,w=.16):
        for l in runs(line):
            n=int(l.length//(on+off)); pad=(l.length-n*(on+off)+off)/2 if n else 0
            for k in range(max(n,0)):
                s=pad+k*(on+off); a,b=l.interpolate(s),l.interpolate(s+on); strip((a.x,a.y),(b.x,b.y),w)
    for w in veh: w.poly=w.L.buffer(w.w/2-.15,cap_style='flat')
    tree=shapely.STRtree([w.poly for w in veh])
    dirs=lambda L,p:(lambda s:(lambda a,b:np.array([b.x-a.x,b.y-a.y])/max(1e-6,math.hypot(b.x-a.x,b.y-a.y)))(L.interpolate(max(0,s-3)),L.interpolate(min(L.length,s+3))))(L.project(p))
    # переходы
    zeb=[]; sig=[np.array(e['p'])/10 for e in OSM if e.get('n')=='crossing' and 'signal' in e['m']]; sig=np.array(sig)
    for e in OSM:
        t=e.get('t') or {}
        if t.get('footway')!='crossing' or t.get('tunnel') or t.get('bridge') or t.get('crossing') in('no','unmarked') or t.get('crossing:markings')=='no': continue
        g=LineString(np.array(e['g']).reshape(-1,2)/10).intersection(U)
        for l in shapely.get_parts(g):
            if l.geom_type!='LineString' or l.length<3.2: continue
            c=np.array(l.coords); a,b=c[0],c[-1]
            hit=[w for w in (veh[k] for k in tree.query(l,predicate='intersects')) if w.poly.intersection(l).length>1.5]
            if not hit: continue
            w=max(hit,key=lambda w:w.poly.intersection(l).length); r=dirs(w.L,Point((a+b)/2)); s=(b-a)/np.hypot(*(b-a))
            if abs(s@r)>.8: continue
            s2=np.array([-r[1],r[0]]); s2=s2 if s2@s>0 else -s2       # «зебра» — строго вдоль движения
            zeb.append((a,b,r,s,bool(len(sig)) and min(np.hypot(*(sig-(a+b)/2).T))<14))
    Z=[]
    for a,b,r,s,lit in zeb:
        q=Polygon([a-r*2.1,b-r*2.1,b+r*2.1,a+r*2.1])
        if any(q.intersection(o).area>q.area*.35 for o in Z): continue
        Z.append(q); L=np.hypot(*(b-a)); n=int((L-.3)//1.1)
        for k in range(n):
            u=(L-n*1.1)/2+k*1.1+.25; p,q_=a+s*u,a+s*(u+.6); quad([p-r*2,q_-r*2,q_+r*2,p+r*2])
    ZZ=unary_union([z.buffer(.4) for z in Z]) if Z else Polygon()
    lit=[(a,b,r) for a,b,r,s,l in zeb if l]
    for k,w in enumerate(veh):
        near=[veh[i] for i in tree.query(w.poly,predicate='intersects') if veh[i] is not w]; cut=[ZZ.buffer(.6)]
        for o in near:
            x=o.poly.intersection(w.poly)
            if x.area<.5: continue
            d1,d2=dirs(w.L,x.centroid),dirs(o.L,x.centroid); cr=abs(d1[0]*d2[1]-d1[1]*d2[0]); same=d1@d2>0
            if cr>.42: cut.append(o.poly.buffer(1.0))
            elif (o.w,o.L.length,o.id)>(w.w,w.L.length,w.id): cut.append(o.poly)
        cut=unary_union(cut); C=w.L; n,lw=w.n,w.lw
        side=lambda x:C.offset_curve(-x) if abs(x)>.01 else C          # x — вправо по ходу
        def keep(x):
            try: g=side(x)
            except Exception: return []
            return [l for l in shapely.get_parts(g.difference(cut)) if l.geom_type=='LineString' and l.length>4] if not g.is_empty else []
        # стоп-линии и сплошные перед ними
        stops=[]
        for a,b,r in lit:
            z=LineString([a,b]); x=z.intersection(C)
            if x.is_empty: continue
            s=C.project(x.centroid); d=dirs(C,x.centroid); stops.append(s)
            for fwd in ([1] if w.one else [1,-1]):
                m=n-w.b if fwd>0 else w.b
                if not m: continue
                S=s-fwd*3.9
                if S<1 or S>C.length-1: continue
                p=C.interpolate(S); d=dirs(C,p)*1; nr=np.array([-d[1],d[0]]); o0=-n*lw/2+(w.b*lw if fwd>0 else 0); o1=o0+m*lw; c0=np.array([p.x,p.y])
                A,B=c0+nr*(o0+.25),c0+nr*(o1-.25); 
                if cut.distance(Point(c0))<.05: continue
                quad([A-d*.2,B-d*.2,B+d*.2,A+d*.2])
        zone=unary_union([shapely.ops.substring(C,max(0,s-24),max(0,s-4.1)).buffer(w.w) for s in stops if s>6]) if stops else None
        for j in range(1,n):
            x=-n*lw/2+j*lw
            for l in keep(x):
                if not w.one and j==w.b:
                    if n>=3: 
                        for f in (-.17,.17): solid(l.offset_curve(f),.13)
                    elif w.big or w.cls.startswith('tert'): solid(l,.14)
                    else: dash(l,2,4,.13)
                elif w.one and w.psv and j==n-w.psv: solid(l,.2)
                else:
                    if zone is not None:
                        for q in shapely.get_parts(l.intersection(zone)):
                            if q.geom_type=='LineString': solid(q,.15)
                        l=l.difference(zone)
                    for q in shapely.get_parts(l):
                        if q.geom_type=='LineString' and q.length>5: dash(q)
        if w.one and n>1:                                              # встречное направление рядом — сплошная слева
            opp=[o for o in veh if o is not w and o.one and o.L.distance(w.L)<(o.w+w.w)/2+4 and dirs(o.L,w.L.interpolate(.5,True))@dirs(w.L,w.L.interpolate(.5,True))<-.8]
            if opp:
                zone2=unary_union([o.L.buffer((o.w+w.w)/2+4,cap_style='flat') for o in opp])
                for l in keep(-n*lw/2-.02):
                    for q in shapely.get_parts(l.intersection(zone2)):
                        if q.geom_type=='LineString' and q.length>3: solid(q,.14)
        if w.psv and w.one and C.length>30:                              # буква «А» на полосе автобусов
            for s in np.arange(18,C.length-8,55):
                p=C.interpolate(s); 
                if cut.distance(p)<3 or not UU.contains(p.buffer(1.7)): continue
                d=dirs(C,p); nr=np.array([-d[1],d[0]]); o=np.array([p.x,p.y])+nr*(n*lw/2-lw/2); G=lambda u,v:tuple(o+nr*u+d*v)
                strip(G(-.8,-1.6),G(0,1.6),.22); strip(G(.8,-1.6),G(0,1.6),.22); strip(G(-.5,-.4),G(.5,-.4),.3)
        if w.turn and len(w.turn)==(n if w.one else n-w.b):              # стрелки перед перекрёстком
            stopat=max([s for s in stops if s>C.length-40] or [C.length]); 
            for back in (9,34):
                s=stopat-(5 if stops else 2)-back
                if s<4: continue
                p=C.interpolate(s); d=dirs(C,p); nr=np.array([-d[1],d[0]])
                for j,v in enumerate(w.turn):
                    x=-n*lw/2+((0 if w.one else w.b)+j+.5)*lw; o=np.array([p.x,p.y])+nr*x
                    if cut.distance(Point(o))<1.5 or not UU.contains(Point(o)): continue
                    G=lambda u,q:tuple(o+nr*u+d*q); v=v.split(';')
                    if any('through' in q for q in v): strip(G(0,-2.4),G(0,1.2),.2); quad([G(-.42,1.1),G(0,2.6),G(.42,1.1)])
                    for q in v:
                        f=1 if 'right' in q and 'merge' not in q else -1 if 'left' in q and 'merge' not in q else 0
                        if not f: continue
                        strip(G(0,-2.4),G(0,.2),.2); strip(G(0,.1),G(f*.62,.62),.2); quad([G(f*.45,.98),G(f*1.25,.98),G(f*.86,.02)] if f>0 else [G(f*.86,.02),G(f*1.25,.98),G(f*.45,.98)])
