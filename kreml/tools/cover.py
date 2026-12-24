# Сплошное покрытие земли v7: каждый метр макета — проезжая часть, тротуар, брусчатка, газон, двор или вода; без пустот и наложений.
# 2026 и 2030 — площади и борта из OpenStreetMap; 1913 и 1938 — старая сеть улиц, площади и сады атласа.
import json, math, numpy as np, shapely
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union, split
import streets, kerbs
from streets import mat, polys, ways, marks, OSM, LINE, KREM, decks, ramps, south, ends, rect, DECK, ROAD, TOP, ASPH, COB, KERB, KERBS, SIDE, STONE
from osmareas import A, pick, pts, under, rings
SETT=mat(0x8c827d,8); SETT13=mat(0xb6a997,13); LAWN=mat(0xa6b979); WOOD=mat(0x9db16f); SERV=mat(0x97928b); PAVE=mat(0xddd4c3,11); CATH=mat(0xe4d9c4,11); YARD=mat(0xcbc2b2,11); POND=mat(0x7ba6ab,3); PLAY=mat(0xc09b84); VAS38=mat(0x95897b,8); GARD=mat(0xafb58c); SQ38=mat(0xb8afa0,11)
IN=Polygon(LINE)
def u(L): return unary_union([g for g in L if g is not None and not g.is_empty]) if L else Polygon()
def smooth(g,r=1.,q=3): return g.buffer(r,quad_segs=q).buffer(-2*r,quad_segs=q).buffer(r,quad_segs=q)
def osm(f): return u([p.buffer(0) for _,p in pick(f)])
def lines(f,w,dflt=2.2):
    out=[]
    for e in OSM:
        t=e.get('t')
        if t and f(t) and not under(t) and len(e['g'])>3: out.append(LineString(pts(e['g'])).buffer((float(t.get('width','0').replace(',','.') or 0) if t.get('width','0').replace('.','').isdigit() else 0 or w or dflt)/2 or dflt/2,join_style='round'))
    return u(out)
def gaps(U,veh):
    "просветы между встречными проезжими частями и заштрихованные клинья — тоже асфальт, если между ними нет борта"
    g=U.buffer(6.5,quad_segs=3).buffer(-6.5,quad_segs=3).difference(U.buffer(.01)); K=u([l.buffer(.12) for l in kerbs.KL if l.distance(U)<9]); R=u([r for r in kerbs.RINGS])
    out=[]
    for p in shapely.get_parts(g.difference(K)):
        if p.geom_type!='Polygon' or p.area<.5: continue
        if p.intersection(R).area>p.area*.3: continue
        if K.intersection(p.boundary.buffer(.2)).area/.24>p.length*.3: continue
        out.append(p.buffer(.15))
    return u(out)
def tiles(g,s=63.2):
    "режем большие контуры на квадраты: раскладка по рельефу идёт в разы быстрее"
    x0,z0,x1,z1=g.bounds; shapely.prepare(g); B=np.array([box(x0+i*s,z0+j*s,x0+(i+1)*s,z0+(j+1)*s) for i in range(int((x1-x0)//s)+1) for j in range(int((z1-z0)//s)+1)]); B=B[shapely.intersects(g,B)]
    return shapely.intersection(g,B)
def gate(U):
    "дорога от Боровицкой площади к воротам башни"
    from shapely.ops import nearest_points
    a=Point(-392,272); q=nearest_points(U,a)[0]; d=np.array([q.x-a.x,q.y-a.y]); l=np.hypot(*d); P=[(-392,272),(-365,275.5),(-335,279.5),(-319.4,285.2)]
    if .1<l<60: P=[tuple(np.array([q.x,q.y])+d/l*4)]+P
    return LineString(P).buffer(4.2,cap_style='flat')
def build(Y,P,ids,cells,atlas,river,skip,gate_ids,flat13=None):
    out=[]; mod=Y>=2026; W=ways(Y); ground=cells.h
    region=shapely.union_all(cells.P,grid_size=.01).buffer(.05).buffer(-.07)
    H=streets.obstacles(P,ids,skip+gate_ids,ground)
    solid=unary_union([ramps,south]) if Y!=1913 else flat13
    sq=lambda w:mod and w.t.get('surface')=='sett' and ('Красная' in w.name or 'Васильевский' in w.name)
    veh=[w for w in W if not w.ped and not sq(w) and not(w.bridge and w.L.intersection(decks).length>w.L.length*.4)]
    if mod:
        walls=[l for g in polys(H.buffer(-.2)) for l in [LineString(g.exterior.coords)]]; wt=(walls,shapely.STRtree(walls))
        rb=[]
        for w in veh:
            g,side=kerbs.ribbon(w.L,w.w,walls=wt); rb.append(g)
        U=u(rb).buffer(1.2).buffer(-1.2); U=unary_union([U,gaps(U,veh)]).buffer(.8,quad_segs=3).buffer(-2.2,quad_segs=4).buffer(1.4,quad_segs=5)
        bx=box(372,165,432,216); U=unary_union([U,U.intersection(bx).buffer(12).buffer(-12).intersection(bx)])     # у Беклемишевской башни асфальт примыкает к брусчатке без борта: спрямляем край
        bad=unary_union([H.buffer(.5),river,solid])
    else:
        import pickle
        HP=pickle.load(open('raw/hist.pkl','rb'))[Y]          # улицы 1913 и 1938 годов: hist/hplan.py, ширина — от дома до дома по плану
        U=u([shapely.from_wkb(g) if g is not None else shapely.from_wkb(l).buffer(w/2,cap_style='flat',join_style='round').union(Point(shapely.from_wkb(l).coords[0]).buffer(w/2-.6)).union(Point(shapely.from_wkb(l).coords[-1]).buffer(w/2-.6)) for _,w,l,g in HP['ways']]+HP['sq']+([atlas['manezh'].buffer(9).buffer(-9)] if Y>1920 and 'manezh' in atlas else [])).buffer(2.4).buffer(-3.6).buffer(1.2)
        bad=unary_union([H.buffer(1.3),river,solid,IN.buffer(4.5)])
    U=U.intersection(region).difference(bad).buffer(-1.,quad_segs=4).buffer(1.,quad_segs=4).simplify(.17); U=u([p for p in polys(U) if p.area>60])
    if not mod: skv=shapely.from_wkb(HP['lawn']); plant=shapely.from_wkb(HP['plant']); walk=unary_union([shapely.from_wkb(HP['walk']),shapely.from_wkb(HP['open'])]); U=unary_union([U.difference(skv.buffer(2.6)),gate(U)]).difference(H.buffer(.4)).buffer(2).buffer(-2) if Y<2000 else U
    if not mod: U=u([Polygon(p.exterior,[r for r in p.interiors if Polygon(r).area>(500 if Y>1920 else 900) or Polygon(r).intersects(skv) or Polygon(r).intersection(H).area>40]) for p in polys(U)])
    if Y>1920: U=unary_union([U]+[e.buffer(1.2) for e in ends]).buffer(.8).buffer(-.8).difference(unary_union([ramps,south]))
    free=region.difference(unary_union([U,river,solid]))        # под домами покрытие сплошное: вырезы под каждый дом давали треть всех треугольников земли
    # ---- виды покрытий по старшинству
    lay=[]; near=U
    if mod:
        square=smooth(osm(lambda t:t.get('name') in('Красная площадь','площадь Васильевский Спуск') and 'highway' in t),1.2)
        square=unary_union([square]+[kerbs.ribbon(w.L,w.w,more=3)[0] for w in W if sq(w)]+[lines(lambda t:t.get('name')=='Кремлёвский проезд',9)])
        isl=u([r for r in kerbs.RINGS if r.area>60]+[Polygon(r) for p in polys(U) for r in p.interiors if Polygon(r).area<9000])
        square=unary_union([square]+[p for _,p in pick(lambda t:t.get('area:highway')=='service') if 370<p.centroid.x<450 and 130<p.centroid.y<230]); square=square.buffer(9).buffer(-9).difference(isl).difference(H); square=smooth(square,.6)
        bits=[p for p in polys(free.difference(square.buffer(.05))) if p.area<900 and p.intersection(box(330,-60,440,235)).area>p.area*.9 and p.boundary.intersection(square.buffer(.3)).length>p.length*.55 and p.intersection(H.buffer(2)).area<5 and p.distance(IN)>14]; square=unary_union([square,*bits]).buffer(.1)
        mans=osm(lambda t:t.get('name')=='Манежная площадь' and 'highway' in t)
        cath=osm(lambda t:t.get('name')=='Соборная площадь')
        green=osm(lambda t:t.get('landuse') in('grass','flowerbed') or t.get('natural') in('grassland','wood','scrub'))
        play=osm(lambda t:t.get('leisure')=='playground')
        pond=u([p for e,p in pick(lambda t:t.get('natural')=='water') if p.area<2500 and p.centroid.x>470 and -60<p.centroid.y<230])
        # склон кремлёвского холма южнее внутренней дороги — сплошной газон
        rd=[LineString(pts(e['g'])) for e in OSM if e.get('i') in(221877764,'w221877764')]; inner=IN.buffer(-1.5)
        srv=lambda t:t.get('highway')=='service'
        serv=unary_union([osm(lambda t:t.get('area:highway')=='service' and t.get('name')!='площадь Васильевский Спуск'),lines(lambda t:srv(t),4.6).intersection(IN),lines(lambda t:srv(t) and (t.get('name')=='Боровицкая улица'),7.2)])
        hill=Polygon([(-305,288),(-216,257),(-161,241),(-40,208),(58,176),(84,140),(84,84),(100,60),(160,4),(236,-62),(262,-90),(345,-90),(345,420),(-330,420)]).buffer(0).intersection(inner)
        corner=Polygon([(-323,291),(-398,276),(-330,392),(-215,392),(-215,372)]).buffer(0).difference(IN.buffer(2.4))
        wallside=IN.boundary.buffer(9).difference(IN).intersection(osm(lambda t:t.get('leisure')=='park').union(box(-420,-420,-60,420)))
        path=lines(lambda t:t.get('highway') in('footway','path','steps','cycleway') and t.get('footway') not in('crossing','sidewalk'),0,2.2)
        ped=unary_union([osm(lambda t:t.get('area:highway') in('pedestrian','footway') or t.get('highway')=='pedestrian' and 'area:highway' in t),u([w.L.buffer(w.w/2) for w in W if w.ped])])
        G=unary_union([smooth(green.buffer(.6).buffer(-.6),1.4)]); G=unary_union([G,hill.difference(unary_union([serv,ped,path]).buffer(.3)),wallside.difference(unary_union([serv,ped,path,square]).buffer(.2)),corner.difference(unary_union([serv,ped,path,U.buffer(3.2)]).buffer(.2))])
        G=G.difference(unary_union([path,serv.buffer(.4),square.buffer(.3)])).buffer(-.5,quad_segs=2).buffer(.5,quad_segs=3); G=u([p for p in polys(G) if p.area>14])
        lay=[(pond,POND,'pond'),(square,SETT,'sett'),(play,PLAY,'play'),(G,LAWN,'lawn'),(cath,CATH,'cath'),(serv,SERV,'serv'),(ped,PAVE,'ped'),(IN,PAVE,'in')]
        near=unary_union([U,ped,square,serv]); open_=unary_union([osm(lambda t:t.get('leisure')=='park' or t.get('place')=='square'),box(372,-120,900,215)]+[Polygon(r).buffer(.5) for p in polys(U) for r in p.interiors if Polygon(r).area<9000 and Polygon(r).intersection(H).area<60])
    else:
        red,vas,garden,sq_,ivs,man,ok=[atlas.get(k,Polygon()) for k in('red','vas','garden','sq','ivsq','manezh','okhot')]
        if Y==1913:                             # Красная площадь и Васильевский спуск — одна мостовая, без обрыва у собора
            br=Polygon([(284,-72),(334,-82),(347,-68),(352,-40),(346,-8),(332,16),(312,16),(296,-34)]); vas=unary_union([vas,br,shapely.from_wkb(HP['sqv'])]).buffer(7).buffer(-7).difference(unary_union([IN.buffer(8),H.buffer(2.2),red,river]))
            vas=u([p for p in polys(vas) if p.area>150]); U=U.difference(unary_union([vas,red]).buffer(.02)); free=region.difference(unary_union([U,river,solid]))
        G=unary_union([smooth(garden,3.),skv]); hillg=unary_union([osm(lambda t:t.get('landuse')=='grass' or t.get('natural') in('wood','scrub','grassland')).intersection(box(-60,20,330,300)).intersection(IN)]).buffer(6).buffer(-7).buffer(1)
        serv=lines(lambda t:t.get('highway')=='service' and 'lanes' in t or t.get('i')==221877764,7).intersection(IN); G=unary_union([G,hillg]).difference(red)
        inroad=unary_union(([LineString([(247,-58),(236,-92),(228.5,-108)]).buffer(3.6).difference(H.buffer(.3))] if Y==1913 else [])+[LineString(pts(e['g'])).buffer(3.6) for e in OSM if e.get('i') in(221877764,179946610,292770471) and 't' in e]+[smooth(atlas.get('roads',Polygon()).buffer(.4),1.2)]).buffer(1.5).buffer(-1.5)
        c=np.array([LineString(pts(e['g'])) for e in OSM if e.get('i')==221877764][0].coords); G=unary_union([G,Polygon([(-300,290),(-216,262),(-161,246),(-40,212),(58,180),(88,140),(92,84),(130,50),(236,20),(345,20),(345,420),(-330,420)]).buffer(0).intersection(IN.buffer(-1.5)),osm(lambda t:t.get('landuse')=='grass' or t.get('natural') in('wood','scrub')).intersection(box(-330,150,350,400)).difference(IN).buffer(3).buffer(-3)]).difference(red); hillg=Polygon()
        man=man.buffer(9).buffer(-9)
        lay=[(red,SETT if Y>1920 else SETT13,'sett'),(vas,VAS38 if Y>1920 else SETT13,'sett'),(G.difference(inroad),LAWN,'lawn'),(sq_,CATH,'cath'),(inroad.intersection(IN),SERV if Y>1920 else COB,'serv'),(unary_union([ivs,man,ok]),SQ38 if Y>1920 else SETT13,'ped'),(IN,STONE if Y<1920 else PAVE,'in')]
        lay.insert(3,(plant.difference(H.buffer(.8)),GARD,'plant')); near=unary_union([U,red,vas,man,ok,walk.intersection(region)]); open_=u([Polygon(r).buffer(.5) for p in polys(U) for r in p.interiors if Polygon(r).area<9000 and Polygon(r).intersection(H).area<60]) if Y>1920 else Polygon()
    front=unary_union([near.buffer(13 if Y>1920 else 7,quad_segs=3),open_])
    lay+=[(front,SIDE if Y>1920 else STONE,'side'),(region,YARD,'yard')]
    # ---- высоты: у мостов покрытие плавно поднимается к настилу
    tips=unary_union(ends+[south.boundary.intersection(rect('bmos',250,254,17))]) if Y>1920 else Point(5000,5000)
    def ramp(x,z): d=shapely.distance(tips,shapely.points(x,z)); t=np.clip(1-(d-1)/26,0,1); return .345*t*t*(3-2*t)
    road=lambda x,z:ROAD+ramp(x,z); top=lambda x,z:TOP+ramp(x,z)
    for g in tiles(U): cells.emit(g,road,ASPH if Y>1920 else COB,0,out)
    n1=len(out); rest=free; res={}; stat=[]
    for g,c,name in lay:
        if g.is_empty: continue
        q=shapely.set_precision(rest.intersection(g.simplify({'lawn':.32,'side':.8}.get(name,.22)).buffer(0)),.001); q=u(polys(q,.05)); 
        if q.is_empty: continue
        rest=rest.difference(q); res[name]=unary_union([res[name],q]) if name in res else q; k=len(out)
        for t in tiles(q): cells.emit(t,top,c,0,out)
        stat.append(f'{name} {round(q.area)} м² / {len(out)-k}')
    n2=len(out)
    # ---- бортовой камень
    def ring(co):
        c=np.array(co); d=np.hypot(*np.diff(c,axis=0).T); s=np.r_[0,np.cumsum(d)]; L=s[-1]; t=np.unique(np.concatenate([s,np.arange(0,L,7.5)])); q=np.c_[np.interp(t,s,c[:,0]),np.interp(t,s,c[:,1])]; return q[np.r_[True,np.hypot(*np.diff(q,axis=0).T)>.05]]
    cut=unary_union([ramps,south,river] if Y>1920 else [river,flat13]).buffer(.25)
    flush=res.get('sett',Polygon()).buffer(.4) if mod else Polygon()          # у брусчатки площади борта нет: асфальт примыкает вровень
    for p in polys(U):
        for ri,r in enumerate([p.exterior,*p.interiors]):
            q=ring(r.coords)
            if len(q)<4: continue
            a=q[:-1]; nx=np.roll(a,-1,0)-a; nx/=np.hypot(nx[:,0],nx[:,1])[:,None]+1e-9; N=np.c_[nx[:,1],-nx[:,0]]; m=N+np.roll(N,1,0); m/=np.hypot(m[:,0],m[:,1])[:,None]+1e-9
            if r.is_ccw==(ri>0): m=-m
            if p.contains(Point(a[0]+m[0]*.2)): m=-m
            t=a+m*.35; g0=ground(a[:,0],a[:,1]); y0=g0+road(a[:,0],a[:,1]); y1=g0+top(a[:,0],a[:,1])+.02; y2=ground(t[:,0],t[:,1])+top(t[:,0],t[:,1])+.02
            hid=shapely.contains_xy(cut,a[:,0],a[:,1])
            for k in range(len(a)):
                j=(k+1)%len(a)
                if hid[k] and hid[j]: continue
                Aa,B=(a[k,0],y0[k]-.02,a[k,1]),(a[j,0],y0[j]-.02,a[j,1]); C,D=(a[j,0],y1[j],a[j,1]),(a[k,0],y1[k],a[k,1]); E,F=(t[j,0],y2[j],t[j,1]),(t[k,0],y2[k],t[k,1])
                out.append((Aa,B,C,KERBS,0)); out.append((Aa,C,D,KERBS,0)); out.append((D,C,E,KERB,0)); out.append((D,E,F,KERB,0))
    n3=len(out)
    if mod: marks(veh,U,ground,road,out)
    print('  проезжая часть',round(U.area),'м²',n1,'тр.; борт',n3-n2,'разметка',len(out)-n3); print('  '+'; '.join(stat))
    lamps=[]
    if mod:
        no2=unary_union([U.buffer(.5),H.buffer(.3),river,decks,south,IN.boundary.buffer(4)]); shapely.prepare(no2); shapely.prepare(region)
        for e in OSM:
            if e.get('n')!='street_lamp': continue
            x,z=e['p'][0]/10,e['p'][1]/10; q=Point(x,z)
            if not region.contains(q) or no2.contains(q): continue
            lamps.append([round(x*10),round((float(ground(x,z)[0])+TOP)*10),round(z*10)])
        print('  фонарей',len(lamps))
    return dict(tri=out,U=U,cover=unary_union([U,free]),lay=res,H=H,lamps=lamps,region=region)
