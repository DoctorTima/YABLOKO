# Дома вокруг Кремля: в атласе часть контуров обрезана по границам участков, часть домов пропущена.
# Берём полные контуры из OpenStreetMap → raw/city5.json {fix:{id:poly}, add:[запись CITY7]}; poly = [кольца, треугольники]
import json, re, numpy as np, shapely, mapbox_earcut as earcut
from shapely.geometry import Polygon, box
from shapely.ops import unary_union
from osmareas import A, pick, rings, under
C=json.load(open('raw/CITY7.json'))['b']; M=json.load(open('raw/GEO.json')); LINE=Polygon(json.load(open('raw/wall_line.json'))['line'])
Q=json.load(open('raw/river.json')); WATER=unary_union([Polygon(Q['river']),Polygon(Q['canal'])]).buffer(7)
PLATE=unary_union([box(-545,-788,578,806),box(-545,-884,-145,-788),box(578,-788,896,552)]).buffer(-.05); OLDP=box(-545,-788,577.9,806)
def osm():
    out={}
    for b in json.load(open('osm/buildings.json')):
        t=b['t']
        if under(t) or 'building' not in t: continue
        ps=[Polygon(np.array(r).reshape(-1,2)/10).buffer(0) for r in b['g'][:1] if len(r)>6]
        if ps and ps[0].area>25: out[b['i']]=(ps[0],t)
    for e in A:
        if e.get('r') and 'building' in e['t'] and not under(e['t']):
            o=rings(e['o']); o=o.difference(rings(e['n'])) if e['n'] else o
            if not o.is_empty: out['r%d'%e['i']]=(o,e['t'])
    return out
O=osm()
def conv(g):
    "полигон → [кольца, треугольники] в порядке атласа"
    g=max(shapely.get_parts(g),key=lambda p:p.area).simplify(.15); g=shapely.geometry.polygon.orient(g,-1)
    rs=[np.array(r.coords)[:-1] for r in [g.exterior,*[h for h in g.interiors if Polygon(h).area>6]]]; v=np.concatenate(rs)
    ix=earcut.triangulate_float64(v,np.cumsum([len(r) for r in rs]).astype(np.uint32)).tolist()
    if ix and np.sign(float(np.linalg.det(np.stack([v[ix[1]]-v[ix[0]],v[ix[2]]-v[ix[0]]]))))!=TS: ix=[ix[i+d] for i in range(0,len(ix),3) for d in(0,2,1)]
    return [[np.round(r,2).tolist() for r in rs],ix]
pol=lambda q:Polygon(q[0][0],q[0][1:]).buffer(0)
# направление обхода в атласе
sg=lambda r:np.sign(sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(r,r[1:]+r[:1]))); print('обход внешних колец в атласе:',{s:sum(1 for c in C if sg(c[0][0][0])==s) for s in(-1,1)},'дыр:',{s:sum(1 for c in C for h in c[0][0][1:] if sg(h)==s) for s in(-1,1)})
s0=C[0][0]; v=np.array(s0[0][0]); TS=np.sign(float(np.linalg.det(np.stack([v[s0[1][1]]-v[s0[1][0]],v[s0[1][2]]-v[s0[1][0]]])))); print('треугольник атласа',TS)
fix={}
for q,L,h,k,dt,ad,ti in C:
    if k not in O or k=='r452031': continue          # Средние ряды в атласе нарисованы отдельно
    P=pol(q); F=O[k][0].intersection(PLATE)
    if F.is_empty: continue
    F=max(shapely.get_parts(F),key=lambda p:p.area)
    if F.difference(P).area>40 and len([1 for c in C if c[3]==k])==1: fix[k]=conv(F); print('дополнен',k,ad,ti,round(P.area),'→',round(F.area))
year=lambda t:(lambda m:int(m.group(1)) if m else None)(re.search(r'(1[4-9]\d\d|20\d\d)',str(t.get('start_date',''))))
have=unary_union([pol(q) for ps in M['fig'].values() for q in ps if isinstance(q,list)]+[Polygon(fix[c[3]][0][0]).buffer(0) if c[3] in fix else pol(c[0]) for c in C]).buffer(.5)
# пятна всего, что уже стоит в сегодняшней модели
from streets import obstacles
add=[]; NEW={'w1330444728','w1330444729','r18245695','r9975364','w253040750','r8888901','r7259815'}      # без даты в карте: как и в атласе, считаем, что стоят с 1938 года
import lvl
F=np.fromfile('raw/2026.bin',dtype=np.float32).reshape(-1,3,8); P3=F[:,:,:3].astype(float)*8; ids=F[:,0,7].astype(int); bk={k:v['i'] for k,v in json.load(open('raw/book.json')).items()}
c=P3.mean(1); lo=P3[:,:,1].min(1); hi=P3[:,:,1].max(1)
import cv2
S=2; x0,z0=-560,-900; im=np.zeros((1720*S,1470*S),np.uint8)
gh=np.array([lvl.level(x,z) for x,z in zip(c[:,0],c[:,2])]); m=~np.isin(ids,[250,bk['river'],bk['emb']])&(lo>gh+2.0)
for t in ((P3[m][:,:,[0,2]]-[x0,z0])*S*16).round().astype(np.int32): cv2.fillConvexPoly(im,t,255,cv2.LINE_8,4)
im=cv2.morphologyEx(im,cv2.MORPH_CLOSE,np.ones((5,5)))
def busy(g):
    a=np.zeros_like(im); cv2.fillPoly(a,[((np.array(p.exterior.coords)-[x0,z0])*S).round().astype(np.int32) for p in shapely.get_parts(g)],255); return float((im[a>0]>0).mean()) if a.any() else 1
for k,(g,t) in O.items():
    if t['building'] in('roof','kiosk','service','fence','ruins','construction') and k!='w309712523' or g.area<70: continue
    if k in {x[3] for x in C} or not PLATE.contains(g.centroid) or LINE.buffer(3).intersects(g) or WATER.intersects(g): continue
    G=g.intersection(PLATE); b=busy(G)
    if b>.12: continue
    G=G.difference(have)
    if G.is_empty or G.area<60: continue
    G=max(shapely.get_parts(G),key=lambda p:p.area); L=max(1,round(float(re.sub(r'[^\d.].*','',t.get('building:levels','')) or 2.4))); h=float(re.sub(r'[^\d.].*','',t.get('height','')) or L*3.5+1)
    add.append([conv(G),int(L),round(h,2),k,year(t) or (2015 if k in NEW else 1938),(t.get('addr:street','')+' '+t.get('addr:housenumber','')).strip(),t.get('name','')])
    print('добавлен',k,t.get('name',''),t.get('addr:street',''),t.get('addr:housenumber',''),round(G.area),'м²',L,'эт.',t.get('start_date',''),'занято',round(b,2),[round(v) for v in G.bounds])
gd=O['w52495096'][0]; old=[[conv(gd.intersection(OLDP)),3,12.5,'gostiny',1830,'улица Ильинка 4','Гостиный двор']]
aux={}
for k,ps in M['fig'].items():                # здания, вылезающие за край макета, обрезаем по краю
    if k not in M['aux']: continue
    r=[]
    for q in ps:
        g=pol(q); d=g.difference(PLATE).area
        if d>30: g=g.intersection(PLATE); w=conv(g); m=g.minimum_rotated_rectangle; r.append([*w,q[2]])
        else: r.append(q)
    if any(a is not b for a,b in zip(r,ps)): aux[k]=r; print('обрезан по краю макета',k,[round(v) for v in pol(ps[0]).bounds])
json.dump(dict(fix=fix,add=add,old=old,aux=aux),open('raw/city5.json','w'),ensure_ascii=False,separators=(',',':')); print('дополнено',len(fix),'добавлено',len(add))
