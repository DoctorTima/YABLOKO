# Плавная линия берегов Москвы-реки и ровная площадка набережной.
# Берёт точки берегов из атласа (GEO.banks, EXT6.banks, bankZ6), убирает уступы причалов и опор мостов,
# сглаживает и пишет raw/river.json: берега, многоугольники воды, сетку расстояний до берега для level().
import json, math, base64
import numpy as np
from shapely.geometry import Polygon, LineString, Point
import shapely
G=json.load(open('/home/claude/work/raw/GEO.json')); E=json.load(open('/home/claude/work/raw/EXT6.json'))
QL, WL = 6.13, 3.2            # отметка набережной и воды (в атласе вода 4,11 — почти вровень с землёй)

def resample(p, step=3.0):
    p=np.array(p,float); d=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]
    n=max(2,int(round(d[-1]/step))); s=np.linspace(0,d[-1],n+1)
    return np.c_[np.interp(s,d,p[:,0]),np.interp(s,d,p[:,1])]
def smooth(p, sigma, step=3.0, rounds=2):
    p=resample(p,step); k=int(3*sigma/step); w=np.exp(-.5*(np.arange(-k,k+1)*step/sigma)**2); w/=w.sum()
    for _ in range(rounds):
        a=2*p[0]-p[1:k+1][::-1]; b=2*p[-1]-p[-k-1:-1][::-1]
        q=np.r_[a,p,b]; p=np.c_[np.convolve(q[:,0],w,'valid'),np.convolve(q[:,1],w,'valid')]
    return p
drop={(401.86,224.63),(402.0,225.66),(456.64,222.12),(456.35,220.35),(468.59,319.57),(468.33,317.21),
      (-21.95,410.77),(-23.41,407.49),(-30.82,410.79),(-32.23,407.63),(-54.87,417.69),(-53.45,420.88),(-59.73,423.66),(-58.65,426.09)}
f=lambda L:[p for p in L if tuple(p) not in drop]
zn=[[587,204.5],[656,204.4],[720,212],[793,221.4],[845,226.5],[896,235.1],[960,247]]
zs=[[617,300.4],[679,300.6],[740,304.5],[797,313.6],[850,326],[896,338.4],[960,356]]
N=f(E['banks'][0][::-1])[:-1]+f(G['banks'][0])+zn          # северный (кремлёвский) берег, с запада на восток
S=f(E['banks'][1][::-1])[:-1]+f(G['banks'][1])[::-1]+zs    # южный берег, с запада на восток
N=[[-590,790]]+N; S=[[-512,842]]+S
N=smooth(N,16); S=smooth(S,16)
clip=shapely.box(-545,-900,896,806)
river=Polygon(np.r_[N,S[::-1]]).buffer(0).intersection(clip)
canalN=smooth([[-60,838],[-13,806],[68,755],[195,683],[300,645],[438,598],[534,574],[578,567],[640,558]],14)
canalS=smooth([[60,860],[132,806],[227,736],[344,670],[479,623],[578,604],[640,594]],14)
clip2=shapely.box(-545,540,578,806)
canal=Polygon(np.r_[canalN,canalS[::-1]]).buffer(0).intersection(clip2)
# сдвиг линии относительно исходной
o=LineString(f(G['banks'][0])); print('сдвиг берега, м: сред', round(float(np.mean([o.distance(Point(p)) for p in N if -430<p[0]<570])),2),'макс',round(max(o.distance(Point(p)) for p in N if -430<p[0]<570),2))
wid=[Point(p).distance(LineString(S)) for p in N if -430<p[0]<890]; print('ширина реки', round(min(wid)),round(max(wid)))
# сетка расстояний (со знаком: внутри воды отрицательное), шаг 4 м
X=np.arange(-548,900.1,4); Z=np.arange(150,812.1,4)
xx,zz=np.meshgrid(X,Z); pts=shapely.points(xx,zz)
both=shapely.union_all([river,canal]); lines=shapely.union_all([LineString(N),LineString(S),LineString(canalN),LineString(canalS)])
d=shapely.distance(pts,lines); d=np.where(shapely.contains(both,pts),-d,d)
g=np.clip(np.round(d*100),-32000,32000).astype('<i2')
json.dump(dict(QL=QL,WL=WL,N=N.round(3).tolist(),S=S.round(3).tolist(),CN=canalN.round(3).tolist(),CS=canalS.round(3).tolist(),
  river=np.array(river.exterior.coords).round(3).tolist(),canal=np.array(canal.exterior.coords).round(3).tolist(),
  grid=dict(x0=-548,z0=150,step=4,nx=len(X),nz=len(Z),b64=base64.b64encode(g.tobytes()).decode())),open('raw/river.json','w'))
print(len(N),len(S),g.shape, river.geom_type, canal.geom_type)
