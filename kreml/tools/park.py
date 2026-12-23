# Газоны: у некоторых контуров края «гребёнкой» (полосы по 1–2 м) — смыкаем их в ровный контур. → raw/park5.json {номер: [кольца, треугольники]}
import json, numpy as np, shapely, mapbox_earcut as earcut
from shapely.geometry import Polygon
M=json.load(open('raw/GEO.json')); out={}
for i,(q,t) in enumerate(M['park']):
    if t: continue
    P=Polygon(q[0][0],q[0][1:]).buffer(0); C=P.buffer(1.5,quad_segs=3).buffer(-2.7,quad_segs=3).buffer(1.2,quad_segs=3).simplify(.15)
    d=C.symmetric_difference(P).area
    if d<5 or P.area<120 or C.is_empty: continue
    g=max(shapely.get_parts(C),key=lambda g:g.area)
    if g.geom_type!='Polygon' or g.area<P.area*.86: print('пропуск',i,g.area,P.area); continue
    rings=[np.array(g.exterior.coords)[:-1]]+[np.array(r.coords)[:-1] for r in g.interiors if Polygon(r).area>3]
    v=np.concatenate(rings); e=np.cumsum([len(r) for r in rings]).astype(np.uint32)
    ix=earcut.triangulate_float64(v,e).tolist()
    a0=Polygon(q[0][0]); s=lambda k:float(np.cross(v[ix[k+1]]-v[ix[k]],v[ix[k+2]]-v[ix[k]]))
    out[i]=[[np.round(r,2).tolist() for r in rings],ix]
json.dump(out,open('raw/park5.json','w'),separators=(',',':')); print('газонов исправлено',len(out),'из',sum(1 for _,t in M['park'] if not t))
