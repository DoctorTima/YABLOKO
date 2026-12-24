# Город 1913 и 1938 годов в плане: дома, улицы, площади → raw/hist.pkl
# 1938 — план Москвы 1:2000 1937 года (контуры и этажность); 1913 — он же без построек 1917–1937 годов, а кварталы, снесённые
# до 1937 года (Охотный Ряд, Моисеевская площадь, Васильевская площадь, подходы к новым мостам), — по атласу А. Хотева 1852 года.
import sys; sys.path[:0]=['/home/claude/work/hist','/home/claude/work']
import os; os.chdir('/home/claude/work')
from geo import *
import pickle, json, math, re, shapely, lvl
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union
import streets
from poly2f import ortho
from streets import polys
D=pickle.load(open('hist/b37.pkl','rb')); PLATE=unary_union([box(-545,-788,578,806),box(-545,-884,-145,-788),box(578,-788,896,552)]).buffer(-.3)
Q=json.load(open('raw/river.json')); WATER=unary_union([Polygon(Q['river']),Polygon(Q['canal'])]); KR=Polygon(lvl.LINE)
bk={k:v['i'] for k,v in json.load(open('raw/book.json')).items()}
def u(L): L=[g for g in L if g is not None and not g.is_empty]; return unary_union(L) if L else Polygon()
def one(g): g=[p for p in polys(g,.5)]; return max(g,key=lambda p:p.area) if g else Polygon()
# ---- зоны, где к 1937 году старые кварталы уже снесли
Za=Polygon([(-322,-352),(-262,-460),(-312,-492),(-240,-592),(-196,-600),(-325,-752),(-352,-820),(-300,-884),(-60,-884),(-60,-820),(-15,-790),(38,-735),(80,-700),(60,-600),(18,-538),(-40,-490),(-75,-470),(-110,-432),(-200,-396),(-250,-300),(-290,-310)])
Zb=Polygon([(300,-52),(352,-58),(400,-66),(505,-98),(520,-92),(528,-30),(541,20),(553,60),(572,128),(588,205),(372,205),(335,110)])
Zc=Polygon([(395,340),(528,340),(545,430),(552,560),(480,640),(395,625)])
Zd=Polygon([(-350,520),(-262,520),(-205,568),(-168,640),(-120,700),(-120,806),(-400,806),(-330,690)])
Z13=u([Za,Zb,Zc,Zd])
KH=cv2.imread('hist/khw.png',0); KM=cv2.imread('hist/khwm.png',0)
NOK=u([WATER.buffer(15),Polygon([(395,600),(395,640),(560,640),(560,585)]),Polygon([(318,-60),(372,-60),(398,60),(396,205),(330,205),(300,40)]),Polygon([(-215,-548),(-196,-596),(-96,-606),(-92,-588),(-135,-552)])])
def khotev():
    "дома атласа 1852 года: штриховка → контуры"
    m=(KM>127).astype(np.uint8); z=np.zeros_like(m)
    for g in polys(Z13): cv2.fillPoly(z,[np.stack(toim(*np.array(g.exterior.coords).T),1).round().astype(np.int32)],1)
    m&=z; m=cv2.dilate(m,np.ones((3,3),np.uint8)); m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((13,13),np.uint8))
    cs,hi=cv2.findContours(m,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE); out=[]
    f=lambda k:(k[:,0].astype(float)+.5)*R+[X0,Z0]
    for i,k in enumerate(cs):
        if hi[0][i][3]>=0 or len(k)<12: continue
        p=Polygon(f(k),[f(cs[j]) for j in range(len(cs)) if hi[0][j][3]==i and cv2.contourArea(cs[j])*R*R>45]).buffer(0)
        for g in polys(p.difference(NOK),95):
            if g.buffer(-2.6).area<9: continue
            out.append(ortho(g).buffer(0))
    big=u([g for g in out if g.area>260]).buffer(5)
    return [g for g in out if g.area>260 or g.intersects(big)]
# ---- объекты атласа, которые остаются на своих местах
def kept(y,names):
    F=np.fromfile(f'raw5/{y}.bin',dtype=np.float32).reshape(-1,3,8); P=F[:,:,:3].astype(float)*8; ids=F[:,0,7].astype(int); im=np.zeros((H,W),np.uint8)
    m=np.isin(ids,[bk[n] for n in names]); c=P[m].mean(1); g=np.array([lvl.level(x,z) for x,z in c[:,[0,2]]]); q=P[m][P[m][:,:,1].max(1)>g+2.2]
    for t in np.stack(toim(q[:,:,0],q[:,:,2]),-1).round().astype(np.int32): cv2.fillConvexPoly(im,t,1)
    im=cv2.morphologyEx(im,cv2.MORPH_CLOSE,np.ones((5,5),np.uint8)); cs,_=cv2.findContours(im,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
    return u([Polygon((k[:,0].astype(float)+.5)*R+[X0,Z0]).buffer(0) for k in cs if len(k)>3 and cv2.contourArea(k)*R*R>8])
KEEP={1913:['basil','minin','lob','gum','middle','gim','gates','kazan','man','kut','btro','bkam','bmos','kit','national','univ','grot'],
      1938:['basil','minin','lob','gum','middle','gim','man','kut','btro','bkam','bmos','hotel','national','univ','soviet','mau','nec','grot']}
year=lambda t:(lambda m:int(m.group(1)) if m else 0)(re.search(r'(1[4-9]\d\d|20\d\d)',str(t.get('start_date',''))))
num=lambda v,d:float(re.sub(r'[^\d.].*','',str(v or '')) or d)
CH=lambda t:t.get('building') in('church','cathedral','chapel','monastery') or bool(re.match(r'(Собор|Храм|Церковь|Часовня)',t.get('name','')))
SQ={1913:[Polygon([(-20,-800),(60,-845),(165,-800),(120,-690),(80,-645),(40,-735)]),                             # Театральная
          Polygon([(-108,-520),(-60,-480),(-42,-478),(20,-535),(12,-552),(-55,-498),(-95,-545),(-190,-590),(-215,-545),(-140,-548)]),
          Polygon([(335,-72),(352,-62),(398,40),(398,110),(396,196),(372,200),(345,100),(322,20)]),              # Васильевская
          Polygon([(-130,760),(90,590),(150,560),(180,610),(150,650),(-40,790)])],1938:[]}
GARD=[Polygon([(-200,-470),(-100,-480),(-62,-470),(-60,-410),(-180,-100),(-300,240),(-320,290),(-400,262),(-335,-85),(-297,-112),(-292,-140),(-252,-290),(-205,-390)]),Polygon([(-392,280),(-300,292),(-205,400),(-310,402)])]
RED=Polygon([(40,-372),(110,-430),(140,-372),(372,-160),(395,-70),(300,-52),(250,-100)])
def base(y):
    K=kept(y,KEEP[y]); tram=Polygon()
    if y==1913:
        F=np.fromfile(f'raw5/{y}.bin',dtype=np.float32).reshape(-1,3,8); m=F[:,0,7].astype(int)==bk['line5']; P=F[m][:,:,[0,2]].astype(float)*8; h=F[m][:,:,1].astype(float)*8; lo=h.max(1)<np.array([lvl.level(x,z) for x,z in P.mean(1)])+1.; q=P[lo]; q=q[np.ptp(q,axis=1).max(1)<30]; tram=shapely.union_all(shapely.set_precision(shapely.make_valid(shapely.polygons(np.concatenate([q,q[:,:1]],1))),.05)).buffer(1.6)
    no=u([tram,KR.buffer(3.5),*[g.buffer(1) for g in GARD],RED,WATER.buffer(9 if y>1936 else 12.5)])
    out=[]; used=Polygon()
    def put(g,L,h,kind,name='',src=''):
        nonlocal used
        g=g.intersection(PLATE).difference(unary_union([K.buffer(.6),no]))
        for p in polys(g,16):
            if p.buffer(-1.3).area<3: continue
            if used.intersects(p):
                p=p.difference(used.buffer(.02)); 
                if p.is_empty: continue
                p=one(p)
                if p.area<16 or p.buffer(-1.3).area<3: continue
            out.append(dict(g=p,L=int(L),h=h,k=kind,n=name,s=src)); used=unary_union([used,p])
    plan=D['plan']; tree=shapely.STRtree([r[0] for r in plan])
    for i,g,t,yy,s,c in D['osm']:
        if y==1913 and (yy>1914 or Z13.contains(g.centroid) and not(yy and yy<1914)): continue
        if t.get('name')=='Памятник' or g.area<30 or i=='w0': continue
        L=num(t.get('building:levels'),0); near=[plan[j] for j in tree.query(g,predicate='intersects')]; near=[r for r in near if r[0].intersection(g).area>.3*g.area and r[2]>.6]
        if near and not L: L=max(near,key=lambda r:r[0].intersection(g).area)[1]
        L=min(max(1,round(L or 3)),11); put(g,L,num(t.get('height'),0) if yy and yy<1960 else 0,'church' if CH(t) else 'osm',t.get('name',''),i)
    for g,f,v,t in plan:
        if y==1913 and Z13.contains(g.centroid): continue
        if y==1913 and f>=6 and g.centroid.x<0 and g.centroid.y<-560: continue
        put(g,min(max(f,1),7),0,'plan')
    if y==1913:
        for g in khotev():
            r=g.minimum_rotated_rectangle; c=np.array(r.exterior.coords)[:4]; e=[c[1]-c[0],c[2]-c[1]]; L=[float(np.hypot(*v)) for v in e]; low=455<g.centroid.x<552 and -60<g.centroid.y<145
            if g.area<620 or low: put(g,1 if low else 0,0,'kh'); continue
            n=[max(1,round(v/27)) for v in L]; tt=[v/l for v,l in zip(e,L)]
            for i in range(n[0]):
                for j in range(n[1]):
                    q=[c[0]+e[0]*a_/n[0]+e[1]*b_/n[1] for a_,b_ in((i,j),(i+1,j),(i+1,j+1),(i,j+1))]
                    for p in polys(g.intersection(Polygon(q)),20): put(p,0,0,'kh')
    return out,used,K,no
LAN={1913:[('Моховая улица',[(-347,-338),(-300,-420),(-255,-497),(-207,-578),(-180,-600)],13),('Неглинная',[(-262,-292),(-238,-345),(-207,-392),(-130,-437),(-78,-470),(-35,-508),(20,-566),(75,-632)],12),('Большой Лоскутный переулок',[(-262,-392),(-245,-401),(-138,-464),(-62,-506)],6),('',[(-292,-322),(-272,-352),(-250,-396)],6),('Обжорный ряд',[(-192,-456),(-130,-546)],6),('Малый Лоскутный переулок',[(-146,-464),(-98,-533)],5),
           ('Моисеевская площадь',[(-212,-552),(-150,-560),(-96,-592)],16),('Охотный Ряд',[(-182,-600),(-138,-607),(-48,-683),(2,-738),(40,-792)],18),('Тверская улица',[(-181.8, -600.5), (-225.8, -648.5), (-226.0, -648.7), (-296.0, -734.7), (-296.3, -735.1), (-349.3, -812.1), (-349.5, -812.4), (-389.5, -881.4)],15),
           ('Москворецкая улица',[(396,-72),(405,-55),(428,10),(452,85),(478,160),(487,214)],12),('Мытный переулок',[(462,64),(530,41)],7),('Мокринский переулок',[(480,140),(567,128)],7),('улица Балчуг',[(489,345),(512,414),(533,521),(556,580)],13),('Всехсвятская улица',[(-332,672),(-300,704),(-240,790),(-230,806)],13),('Неглинная улица',[(-402,276),(-332,404)],9),('Васильевская площадь',[(338,-66),(350,10),(378,110),(384,200)],14)],
     1938:[('Мокринский переулок',[(487,136),(567,128)],7),('Лебяжий переулок',[(-452,392),(-476,444),(-512,497)],7)],
     0:[('Зарядьевский переулок',[(508,-90),(528,-30),(541,20),(553,60),(569,126)],7),('Елецкий переулок',[(528,-27),(600,-27),(700,-31),(770,-37)],7),('Максимовский переулок',[(643,-96),(645,-30)],6),('Ершов переулок',[(550,62),(600,56),(680,50),(770,50)],7),('Мокринский переулок',[(568,128),(620,131),(700,139),(765,144),(838,156)],7),('Псковский переулок',[(775,-112),(772,-50),(768,20),(762,90),(757,140),(759,182)],8),('Кривой переулок',[(853,-104),(868,-40),(878,20),(872,60),(850,112),(828,156),(822,186)],8)]}
NOT13={'Лебяжий переулок','Боровицкая площадь','площадь Васильевский Спуск','Москворецкая улица','Тверская улица','улица Охотный Ряд','улица Балчуг','улица Серафимовича','Всехсвятский проезд','Моховая улица','Манежная улица','Театральный проезд','Лубочный переулок','Болотная площадь','Красная площадь','Кремлёвский проезд','проезд Воскресенские Ворота','Безымянный переулок','1-й Раушский переулок','','Большой Москворецкий мост','Большой Каменный мост','Лубянский проезд','площадь Ильинские Ворота'}
SPEC13=[('Лебяжий переулок',[(-430,292),(-442,380),(-470,440),(-512,497)],7),('Моховая улица',[(-526,316),(-519,275),(-514,234),(-511,178),(-490,90),(-463,-10),(-430,-130),(-395,-235),(-347,-338)],13),('Манежная улица',[(-398,264),(-372,150),(-340,0),(-318,-92),(-285,-120),(-262,-215),(-252,-300)],9),('Боровицкая площадь',[(-520,300),(-470,285),(-400,278)],14),('Театральный проезд',[(40,-812),(120,-840),(215,-884)],16),('Лубянский проезд',[(655,-788),(720,-690),(790,-590),(870,-470),(896,-432)],14)]
def ways(y,H):
    out=[]; W=streets.ways(1938)
    L=[]
    for w in W:
        if y==1913 and w.name in NOT13 or w.name=='Лебяжий переулок': continue
        if w.bridge or w.L.intersects(streets.decks) and w.L.intersection(streets.decks).length>.3*w.L.length and y==1938: L.append((w,None)); continue
        L.append((w,w.L))
    for n,p,wd in LAN[y]+LAN[0]+(SPEC13 if y==1913 else []):
        w=streets.Way(); w.name=n; w.w=wd; w.L=LineString(p); w.ped=False; w.big=wd>9; w.id=0; w.t={}; w.bridge=False; w.n=1; w.one=False; w.cls='residential'; L.append((w,w.L))
    HU=H.buffer(0); shapely.prepare(HU); edges=shapely.STRtree(shapely.get_parts(HU)); parts=shapely.get_parts(HU)
    for w,l in L:
        if l is None or y==1938 and w.big and w.id: out.append((w,None)); continue
        cap={1913:max(4.2,w.w/2+1.2) if w.w>=9 else 4.6,1938:max(w.w/2,3.6)}[y]; n=max(2,int(l.length/5)); s=np.linspace(0,l.length,n+1); A=[]
        for d in s:
            p,a,b=l.interpolate(d),l.interpolate(max(0,d-1)),l.interpolate(min(l.length,d+1)); t=np.array([b.x-a.x,b.y-a.y]); t/=np.hypot(*t)+1e-9; m=np.array([-t[1],t[0]]); r=[]
            for sg in(1,-1):
                ray=LineString([(p.x,p.y),(p.x+sg*m[0]*18,p.y+sg*m[1]*18)]); hit=[parts[j].intersection(ray).distance(p) for j in edges.query(ray,predicate='intersects')]; r.append(min(hit) if hit else 18)
            A.append((p.x,p.y,m,r))
        r=np.array([q[3] for q in A]); 
        for c in(0,1):
            z=r[:,c]; r[:,c]=[np.median(z[max(0,i-1):i+2]) for i in range(len(z))]
        sw=1.7 if y==1913 else 2.; hw=np.clip(r-sw,2.1,cap); a=[(q[0]+q[2][0]*h[0],q[1]+q[2][1]*h[0]) for q,h in zip(A,hw)]; b=[(q[0]-q[2][0]*h[1],q[1]-q[2][1]*h[1]) for q,h in zip(A,hw)]
        g=unary_union([Polygon([*a[i:i+2],*b[i:i+2][::-1]]).buffer(.05) for i in range(len(a)-1)]+[Point(l.coords[0]).buffer(min(hw[0])),Point(l.coords[-1]).buffer(min(hw[-1]))]); out.append((w,g))
    return out
_i=(cv2.imread('hist/p37.png',0)<140).astype(np.uint8); _n,_l,_s,_=cv2.connectedComponentsWithStats(_i,connectivity=8); _b=np.maximum(_s[:,2],_s[:,3])>40; _b[0]=False; ink=_b[_l].astype(np.float32)
_w=cv2.morphologyEx(_b[_l].astype(np.uint8),cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5))); _f=cv2.morphologyEx(1-_w,cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(15,15))); _k,_c,_t,_=cv2.connectedComponentsWithStats(_f,connectivity=4)
def streetmask(WY):
    r=np.zeros((H,W),np.uint8)
    for w,g in WY: cv2.polylines(r,[np.stack(toim(*np.array(w.L.coords).T),1).round().astype(np.int32)],False,1,1)
    n=np.bincount(_c[r>0],minlength=_k); ok=n>34; ok[0]=False; d=cv2.distanceTransform(1-r,cv2.DIST_L2,5)*R; return cv2.dilate((ok[_c]&(d<17)).astype(np.uint8),np.ones((9,9),np.uint8))
PARK=u([Polygon([(-374,-120),(-345,-340),(-262,-330),(-280,-110)]).buffer(6),*[g.buffer(16) for g in GARD],KR.buffer(48),WATER.buffer(17),RED.buffer(6),Polygon([(-215,800),(-190,745),(80,590),(150,545),(205,600),(190,660),(-20,806)]),Polygon([(600,-800),(640,-800),(905,-440),(905,-800)]),Polygon([(-318,-330),(-268,-330),(-300,-110),(-360,-118)]).buffer(8)])
def infill(y,out,used,K,no,WY):
    "пустой уличный фронт, где на плане видны линии домов, застраиваем рядовыми домами"
    U=u([g if g is not None else w.L.buffer(w.w/2) for w,g in WY]+SQ[y]); Hh=unary_union([used,K]); blk=PLATE.difference(PARK).difference(unary_union([U.buffer(1.9),no,streets.decks.buffer(4) if y==1938 else Polygon(),*(SQ[y])])); n0=len(out); add=[]; SM=streetmask(WY)
    if y==1938: blk=blk.difference(u([Polygon([(300,-52),(470,-80),(478,205),(360,205)]),Polygon([(-330,-560),(-60,-560),(-60,-400),(-330,-330)]),Polygon([(-60,-884),(180,-884),(180,-640),(60,-560),(-60,-640)]),Zc,Zd]))
    if y==1913: blk=blk.difference(u([Zb,Zd,Zc.buffer(-6),Za]))
    for B in polys(blk,500):
        if B.intersection(Hh).area<.09*B.area: continue
        fr=B.difference(B.buffer(-11.5)).intersection(U.buffer(17)); fr=fr.difference(Hh.buffer(2.2)); fr=fr.buffer(-3.1).buffer(3.0,join_style='mitre')
        for g in polys(fr,75):
            x,z=shapely.get_coordinates(g.representative_point())[0]; q=np.stack(toim(*np.array(g.exterior.coords).T),1).round().astype(np.int32); a,b=np.maximum(q.min(0),0),np.minimum(q.max(0),[W-1,H-1]); m=np.zeros((b[1]-a[1]+1,b[0]-a[0]+1),np.uint8); cv2.fillPoly(m,[q-a],1)
            if m.any() and float(SM[a[1]:b[1]+1,a[0]:b[0]+1][m>0].mean())>.3: continue
            if not m.any() or float(ink[a[1]:b[1]+1,a[0]:b[0]+1][m>0].mean())<.062: continue
            # режем длинный фронт на дома по 14–26 м
            r=g.minimum_rotated_rectangle; c=np.array(r.exterior.coords)[:4]; e=[c[1]-c[0],c[2]-c[1]]; L=[np.hypot(*v) for v in e]; i=int(L[1]>L[0]); k=max(1,round(L[i]/21)); t=e[i]/L[i]; nrm=np.array([-t[1],t[0]]); mid=c[:4].mean(0)
            for j in range(k):
                o=mid+t*(-L[i]/2+L[i]*(j+.5)/k); hh=L[i]/k/2-.06; cell=Polygon([o+t*a_+nrm*b_ for a_,b_ in((-hh,-90),(hh,-90),(hh,90),(-hh,90))])
                for p in polys(g.intersection(cell),45):
                    if p.buffer(-2).area>4: add.append(p.simplify(.4))
    for p in add: out.append(dict(g=p,L=0,h=0,k='fill',n='',s=''))
    return len(add)
if __name__=='__main__':
    import rev
    res={}
    for y in(1938,1913):
        out,used,K,no=base(y); W1=ways(y,unary_union([used,K])); U1=u([g for w,g in W1 if g is not None]+[w.L.buffer(w.w/2+.5) for w,g in W1 if g is None])
        # дома, стоящие поперёк улицы, — ошибка распознавания: обрезаем или убираем
        fin=[]
        for b in out:
            c=b['g'].difference(U1.buffer(.8)) if b['k'] in('plan','kh') else b['g']; p=one(c)
            if p.area<16 or p.area<.45*b['g'].area: continue
            b['g']=p.buffer(-.4).buffer(.4,join_style='mitre') if b['k']=='kh' else p; b['g']=one(b['g'])
            if b['g'].area>14: fin.append(b)
        out=fin; used=u([b['g'] for b in out]); n=infill(y,out,used,K,no,W1); H2=unary_union([u([b['g'] for b in out]),K]); W2=ways(y,H2)
        res[y]=dict(b=out,ways=W2,sq=SQ[y],keep=K); import collections; print(y,'домов',len(out),dict(collections.Counter(b['k'] for b in out)),'площадь',round(H2.area),'дорог',len(W2))
        S=[(b['g'],{'osm':9,'church':6,'plan':2,'kh':4,'fill':1}[b['k']]) for b in out]
        im=np.full((H,W,3),(178,196,206),np.uint8)
        def fp(g,c): 
            for p in polys(g,.5): cv2.fillPoly(im,[np.stack(toim(*np.array(r.coords).T),1).round().astype(np.int32) for r in[p.exterior,*p.interiors]],c)
        fp(WATER,(190,150,110)); [fp(g,(150,150,150)) for g in SQ[y]]; [fp(g if g is not None else w.L.buffer(w.w/2),(110,110,115)) for w,g in W2]; [fp(g,(120,190,140)) for g in GARD]; fp(KR,(150,190,220)); fp(K,(60,60,160))
        for g,c in S: fp(g,{9:(130,130,60),6:(40,200,250),2:(70,140,210),4:(170,90,170),1:(90,170,90)}[c])
        cv2.imwrite(f'/tmp/s/plan{y}.png',cv2.resize(im,None,fx=.31,fy=.31,interpolation=cv2.INTER_AREA))
    pickle.dump({y:dict(r,ways=[(w.name,w.w,shapely.to_wkb(w.L),None if g is None else shapely.to_wkb(g)) for w,g in r['ways']]) for y,r in res.items()},open('raw/hist.pkl','wb'))
