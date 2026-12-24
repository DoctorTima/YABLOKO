import math,numpy as np,shapely
from shapely.geometry import Polygon
from shapely import affinity
from shapely.ops import unary_union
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
