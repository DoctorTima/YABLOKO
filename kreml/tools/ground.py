# Пересборка покрытий (газоны, дорожки, улицы, площади): каждый слой — единый контур, разрезанный по той же сетке, что и рельеф.
# Слои становятся строго параллельны земле: не протыкаются, не дают щелей на стыках и весят втрое меньше.
import numpy as np, shapely, mapbox_earcut as earcut, base64, json
from lvl import _v,_n,_h,_D,_g,QL
_v=np.asarray(_v,float)
sm=lambda x: (lambda t:t*t*(3-2*t))(np.clip(x,0,1))
def levelv(x,z):
    a=np.clip((x+550)*.1,0,_n-1.00001); b=np.clip((z+790)*.1,0,_h-1.00001); i=np.floor(b).astype(int)*_n+np.floor(a).astype(int); u=a-np.floor(a); v=b-np.floor(b)
    h=4+(_v[i]*(1-u)+_v[i+1]*u)*(1-v)+(_v[i+_n]*(1-u)+_v[i+_n+1]*u)*v
    h=np.where(z>526,h+(6.13-h)*sm((z-526)/26),h); h=np.where(z>552,6.13,h)
    a=(x-_g['x0'])/_g['step']; b=(z-_g['z0'])/_g['step']; ok=(a>=0)&(b>=0)&(a<_g['nx']-1)&(b<_g['nz']-1); A=np.where(ok,a,0); B=np.where(ok,b,0)
    i=A.astype(int); j=B.astype(int); u=A-i; v=B-j; d=(_D[j,i]*(1-u)+_D[j,i+1]*u)*(1-v)+(_D[j+1,i]*(1-u)+_D[j+1,i+1]*u)*v; d=np.where(ok,d,999.)
    hh=np.where(d>0,np.maximum(h,5.3-1.8*sm((d-60)/30)),h); return np.where(d>=90,h,QL+(hh-QL)*sm((d-13)/17))
X0,X1,Z0,Z1,NX,NZ=-545.,578.,-788.,552.,142,168
gx=X0+(X1-X0)*np.arange(NX+1)/NX; gz=Z0+(Z1-Z0)*np.arange(NZ+1)/NZ
GH=levelv(*np.meshgrid(gx,gz))                     # [j,i]
def mesh_h(x,z):
    "высота рельефа на его собственной сетке: клетка делится диагональю (i,j)–(i+1,j+1)"
    a=np.clip((x-X0)/(X1-X0)*NX,0,NX-1e-6); b=np.clip((z-Z0)/(Z1-Z0)*NZ,0,NZ-1e-6); i=a.astype(int); j=b.astype(int); u=a-i; v=b-j
    p,q,r,s=GH[j,i],GH[j+1,i],GH[j+1,i+1],GH[j,i+1]     # a b c d
    return np.where(v>=u,p+(q-p)*v+(r-q)*u,p+(s-p)*u+(r-s)*v)
_c=[]
for j in range(NZ):
    for i in range(NX):
        a,b,c,d=(gx[i],gz[j]),(gx[i],gz[j+1]),(gx[i+1],gz[j+1]),(gx[i+1],gz[j]); _c+=[(a,b,c,a),(a,c,d,a)]
CELLS=shapely.polygons(np.array(_c)); TREE=shapely.STRtree(CELLS)
def rebuild(P,ids,cols,up,allowed,mask=None):
    "P: [n,3,3] в метрах. Возвращает (маска убранных, новые треугольники [(p,q,r,цвет,id)], покрытие)"
    x,y,z=P[:,:,0],P[:,:,1],P[:,:,2]; off=y-levelv(x,z)
    kind=cols>>24
    m=np.isin(ids,allowed)&(up>.9)&(off.min(1)>.08)&(off.max(1)<.68)&(np.ptp(off,axis=1)<.03)&(x.min(1)>=X0-.01)&(x.max(1)<=X1+.01)&(z.max(1)<=Z1+.01)&(z.min(1)>=Z0-.01)&(kind!=17)&(kind!=3)
    # знаки и тонкие детали не трогаем: берём только цвета, занимающие заметную площадь
    e1=P[:,1]-P[:,0]; e2=P[:,2]-P[:,0]; ar=np.abs(e1[:,0]*e2[:,2]-e1[:,2]*e2[:,0])/2
    key=ids.astype(np.int64)<<40|cols.astype(np.int64)<<8|np.clip(np.floor(off.mean(1)*10),0,255).astype(np.int64)
    out=[]; drop=np.zeros(len(P),bool); cover=[]
    ASPH,KERB=0x888e93,0xb5cfde           # 938e88 и decfb5 в порядке BGR
    rgb=cols&0xffffff; r=np.nonzero(m&(rgb==ASPH))[0]
    road=shapely.union_all(shapely.set_precision(shapely.make_valid(shapely.polygons(np.stack([x[r],z[r]],-1))),.01),grid_size=.01).buffer(.03).buffer(-.12) if len(r) else None
    for k in np.unique(key[m]):
        s=np.nonzero(m&(key==k))[0]
        if ar[s].sum()<150: continue
        o=float(np.median(off[s])); tri=np.stack([x[s],z[s]],-1); pol=shapely.polygons(np.concatenate([tri,tri[:,:1]],1)); pol=pol[ar[s]>1e-4]
        U=shapely.union_all(shapely.set_precision(shapely.make_valid(pol),.01),grid_size=.01); U=U.buffer(.03,join_style='mitre').buffer(-.03,join_style='mitre')
        U=shapely.simplify(U,.04)
        if road is not None and ids[s[0]]==105 and rgb[s[0]]==KERB: U=U.difference(road)      # бортик одной улицы не лежит поверх проезжей части другой
        if mask is not None and not U.is_empty: U=U.difference(mask)                          # под проезжей частью ничего не лежит
        parts=np.array([g for g in shapely.get_parts(U) if g.geom_type=='Polygon' and g.area>.2]); 
        if not len(parts):
            if mask is not None and shapely.union_all(pol).difference(mask).area<1: drop[s]=True
            continue
        drop[s]=True; cover.append(shapely.multipolygons(parts)); shapely.prepare(parts)
        pi,ci=TREE.query(parts,predicate='intersects'); full=shapely.contains(parts[pi],CELLS[ci])
        c=int(cols[s[0]]); i=int(ids[s[0]])
        def emit(v,t):
            hh=mesh_h(v[:,0],v[:,1])+o
            for q in t: out.append((*[(v[w,0],hh[w],v[w,1]) for w in q],c,i))
        for w in ci[full]:
            v=np.array(CELLS[w].exterior.coords)[:3]; emit(v,[(0,1,2)])
        I=shapely.intersection(parts[pi[~full]],CELLS[ci[~full]])
        for g,w in zip(I,ci[~full]):
            cen=np.array(CELLS[w].centroid.coords[0])
            for h in shapely.get_parts(g):
                if h.geom_type!='Polygon' or h.area<1e-3: continue
                rings=[np.array(h.exterior.coords)[:-1]]+[np.array(r.coords)[:-1] for r in h.interiors]; v=np.concatenate(rings)
                t=earcut.triangulate_float64(v,np.cumsum([len(r) for r in rings]).astype(np.uint32)).reshape(-1,3)
                # высоту берём чуть внутри своей клетки — на границе двух клеток она одинакова
                q=v+(cen-v)*1e-6; hh=mesh_h(q[:,0],q[:,1])+o
                for a_ in t: out.append((*[(v[k_,0],hh[k_],v[k_,1]) for k_ in a_],c,i))
    return drop,out,shapely.union_all(cover) if cover else None
