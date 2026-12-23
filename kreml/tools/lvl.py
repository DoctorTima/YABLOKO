import json, math, numpy as np
_R=json.load(open('/home/claude/work/raw/wall_line.json'))
LINE=_R['line']; HW=_R['heightwall']; _d=_R['dem']; _n=_d['n']; _h=_d['h']; _v=_d['values']
def _cl(x): return max(0,min(1,x))
def _sm(x): return _cl(x)*_cl(x)*(3-2*_cl(x))
def level(x,z):
    "высота рельефа в единицах атласа (≈метры); x,z — тоже в единицах атласа"
    if z>552: return 6.13
    a=max(0,min(_n-1.00001,(x+550)*.1)); b=max(0,min(_h-1.00001,(z+790)*.1))
    i=math.floor(b)*_n+math.floor(a); u=a-math.floor(a); v=b-math.floor(b)
    v0=4+(_v[i]*(1-u)+_v[i+1]*u)*(1-v)+(_v[i+_n]*(1-u)+_v[i+_n+1]*u)*v
    return v0+(6.13-v0)*_sm((z-526)/26) if z>526 else v0
