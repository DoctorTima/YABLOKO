# Проезжая часть по настоящим бортам из OpenStreetMap: от оси улицы в обе стороны до ближайшего борта.
import json, math, numpy as np, shapely
from shapely.geometry import LineString, Polygon, Point
from shapely.ops import unary_union, polygonize
from osmareas import A, pts, under, pick
KL=[LineString(pts(e['g'])) for e in A if 'g' in e and e['t'].get('barrier')=='kerb' and len(e['g'])>3 and not under(e['t'])]
KL+=[l for e in A if e.get('r') and e['t'].get('landuse') in('grass','flowerbed') for g in e['o'] if len(g)>3 for l in [LineString(pts(g))]]
KT=shapely.STRtree(KL)
RINGS=[p for p in polygonize(unary_union([l for l in KL if l.is_ring])) if 6<p.area<4000]
def ribbon(L,w,more=5.,less=2.4,walls=None):
    "полоса вокруг оси L: полуширина — до борта, если он рядом, иначе по числу полос"
    n=max(2,int(math.ceil(L.length/1.))+1); s=np.linspace(0,L.length,n); p=shapely.get_coordinates(shapely.line_interpolate_point(L,s))
    a=shapely.get_coordinates(shapely.line_interpolate_point(L,np.clip(s-1.5,0,L.length))); b=shapely.get_coordinates(shapely.line_interpolate_point(L,np.clip(s+1.5,0,L.length)))
    d=b-a; d/=np.hypot(*d.T)[:,None]+1e-9; N=np.c_[-d[:,1],d[:,0]]; side=[]
    for sg in (-1,1):
        far=w/2+more; q=p+N*sg*far; ray=shapely.linestrings(np.stack([p,q],1)); h=np.full(n,np.nan)
        for tree,geo in ((KT,KL),)+(((walls[1],walls[0]),) if walls else ()):
            ri,ki=tree.query(ray,predicate='intersects')
            for r,k in zip(ri,ki):
                x=ray[r].intersection(geo[k])
                for g in shapely.get_parts(x):
                    c=np.array(g.representative_point().coords[0]); t=float((c-p[r])@(N[r]*sg))
                    if t>=max(1.1,w/2-less) and not h[r]<t: h[r]=t
        ok=~np.isnan(h)
        if ok.sum()>=3:                       # дыры (въезды, переходы) — по соседям, выбросы — медианой
            i=np.arange(n); near=np.array([np.abs(i[ok]-k).min() for k in i]); f=np.interp(i,i[ok],h[ok]); h=np.where(ok,h,np.where(near<=14,f,w/2))
            k=5; e=np.pad(h,k,mode='edge'); h=np.median(np.stack([e[j:j+n] for j in range(2*k+1)]),0)
            k=2; e=np.pad(h,k,mode='edge'); h=np.mean(np.stack([e[j:j+n] for j in range(2*k+1)]),0)
        else: h=np.full(n,w/2)
        side.append(p+N*sg*h[:,None])
    qs=[Polygon([side[0][k],side[0][k+1],side[1][k+1],side[1][k]]).buffer(0) for k in range(n-1)]
    return unary_union([q.buffer(.02) for q in qs]),np.array(side)
