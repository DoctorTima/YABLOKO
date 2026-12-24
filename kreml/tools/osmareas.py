# Площади из OpenStreetMap (osm/areas.json, osm/roads.json): собирает мультиполигоны, газоны, мощение, площадки
import json, numpy as np, shapely
from shapely.geometry import Polygon, LineString, Point, MultiPolygon
from shapely.ops import unary_union, polygonize, linemerge
A=json.load(open('/home/claude/work/osm/areas.json'))
def pts(g): return np.array(g).reshape(-1,2)/10
def rings(lst):
    L=[LineString(pts(g)) for g in lst if len(g)>3]
    closed=[Polygon(l.coords) for l in L if l.is_ring and len(l.coords)>3]; op=[l for l in L if not l.is_ring]
    if op: closed+=list(polygonize(unary_union(op)))
    return unary_union([p.buffer(0) for p in closed]) if closed else Polygon()
def under(t): return t.get('tunnel') in('yes','building_passage') or str(t.get('layer','0')).startswith('-') or t.get('location')=='underground' or t.get('indoor')=='yes' or str(t.get('level','0')).startswith('-')
def poly(e):
    if 'p' in e: return None
    if 'g' in e:
        g=pts(e['g']); 
        return Polygon(g).buffer(0) if len(g)>3 and np.hypot(*(g[0]-g[-1]))<.05 else None
    o=rings(e['o']); return o.difference(rings(e['n'])) if e['n'] else o
def pick(f):
    r=[]
    for e in A:
        if 'p' in e or under(e['t']) or not f(e['t']): continue
        p=poly(e)
        if p is not None and not p.is_empty: r.append((e,p))
    return r
