import json, math, numpy as np
_R=json.load(open('/home/claude/work/raw/wall_line.json'))
LINE=_R['line']; HW=_R['heightwall']; _d=_R['dem']; _n=_d['n']; _h=_d['h']; _v=_d['values']
def _cl(x): return max(0,min(1,x))
def _sm(x): return _cl(x)*_cl(x)*(3-2*_cl(x))
def level0(x,z):
    "высота рельефа в единицах атласа (≈метры); x,z — тоже в единицах атласа"
    if z>552: return 6.13
    a=max(0,min(_n-1.00001,(x+550)*.1)); b=max(0,min(_h-1.00001,(z+790)*.1))
    i=math.floor(b)*_n+math.floor(a); u=a-math.floor(a); v=b-math.floor(b)
    v0=4+(_v[i]*(1-u)+_v[i+1]*u)*(1-v)+(_v[i+_n]*(1-u)+_v[i+_n+1]*u)*v
    return v0+(6.13-v0)*_sm((z-526)/26) if z>526 else v0


import base64
_Q=json.load(open('/home/claude/work/raw/river.json')); _g=_Q['grid']; _D=np.frombuffer(base64.b64decode(_g['b64']),dtype='<i2').reshape(_g['nz'],_g['nx'])/100.0
QL=_Q['QL']; WL=_Q['WL']
def bank_dist(x,z):
    "расстояние до берега, м; в воде отрицательное; далеко — 999"
    a=(x-_g['x0'])/_g['step']; b=(z-_g['z0'])/_g['step']
    if a<0 or b<0 or a>=_g['nx']-1 or b>=_g['nz']-1: return 999.0
    i=int(a); j=int(b); u=a-i; v=b-j
    return float((_D[j,i]*(1-u)+_D[j,i+1]*u)*(1-v)+(_D[j+1,i]*(1-u)+_D[j+1,i+1]*u)*v)
def level(x,z):
    "рельеф атласа, но у воды — ровная площадка набережной без ям"
    h=level0(x,z); d=bank_dist(x,z)
    if d>=90: return h
    h=max(h, 5.3-1.8*_sm((d-60)/30)) if d>0 else h
    return QL+(h-QL)*_sm((d-13)/17)
