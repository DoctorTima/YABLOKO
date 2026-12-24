# Трамвай на Тверской 1913 года: в атласе он идёт по оси нынешней, расширенной в 1930-х улицы. Переносим на ось старой, узкой Тверской
# (между домами плана 1937 года и атласа 1852-го) и продолжаем до края макета. python3 tram13.py <вход.bin> <выход.bin> — до hist/hplan.py.
import sys, json, numpy as np
from lvl import level
bk={k:v['i'] for k,v in json.load(open('raw/book.json')).items()}
F=np.fromfile(sys.argv[1],dtype=np.float32).reshape(-1,3,8); ids=F[:,0,7].astype(int)
ax=np.array([(-137.4,-559.8),(-178,-604),(-222,-652),(-292,-738),(-345,-815),(-385,-884),(-420,-945)],float); sg=np.diff(ax,axis=0); ln=np.hypot(*sg.T); cum=np.r_[0,np.cumsum(ln)]; t=sg/ln[:,None]; n=np.c_[-t[:,1],t[:,0]]
def so(p):
    d=p[:,None]-ax[None,:-1]; a=np.clip((d*t).sum(2),0,ln); q=ax[:-1]+a[...,None]*t; e=np.hypot(*(p[:,None]-q).transpose(2,0,1)); k=e.argmin(1); i=np.arange(len(p)); s=cum[k]+(d[i,k]*t[k]).sum(1); return s-60,(d[i,k]*n[k]).sum(1)
sm=np.linspace(0,cum[-1],700); C=np.stack([np.interp(sm,cum,ax[:,k]) for k in(0,1)],1); ker=np.ones(41)/41
Cs=np.stack([np.convolve(np.pad(C[:,k],20,mode='edge'),ker,'valid') for k in(0,1)],1); Ts=np.gradient(Cs,axis=0); Ts/=np.hypot(*Ts.T)[:,None]
def back(s,o): s=s+60; c=np.stack([np.interp(s,sm,Cs[:,k]) for k in(0,1)],1); T=np.stack([np.interp(s,sm,Ts[:,k]) for k in(0,1)],1); return c+np.c_[-T[:,1],T[:,0]]*o[:,None]
cen=lambda s:np.interp(s,[-60,45,75,105,135,165,195,225],[14.5,14.5,14.8,14.3,13.8,11.9,9.3,5.7]); AX=-5.
P=F[:,:,:3].astype(float)*8; c=P.mean(1); m=(ids==bk['line5'])&(c[:,2]<-555)&(c[:,0]<-110)&(c[:,0]>-430); T0=P[m]; v=T0.reshape(-1,3); s,o=so(v[:,[0,2]]); ok=(np.abs(o)<60)&(s>-58)
f=np.clip((s+45)/90,0,1); f=f*f*(3-2*f); new=back(s,o+(AX-cen(s))*f); L=lambda q:np.array([level(x,z) for x,z in q]); y=v[:,1]+L(new)-L(v[:,[0,2]]); w=np.where((ok&(f>0))[:,None],np.c_[new[:,0],y,new[:,1]],v)
G=F[m].copy(); G[:,:,:3]=(w.reshape(-1,3,3)/8).astype(np.float32); add=[]; s3=s.reshape(-1,3); o3=o.reshape(-1,3)
src=(s3.min(1)>=150)&(s3.max(1)<=212)&(np.abs(o3).max(1)<40)
for k in(1,2,3):
    ss=s3[src]+60*k; oo=o3[src]+AX-cen(s3[src]); keep=(ss.min(1)>208)&(ss.max(1)<352); q=back(ss[keep].ravel(),oo[keep].ravel()); g=F[m][src][keep].copy(); yy=v[:,1].reshape(-1,3)[src][keep].ravel()+L(q)-L(v[:,[0,2]].reshape(-1,3,2)[src][keep].reshape(-1,2)); g[:,:,:3]=(np.c_[q[:,0],yy,q[:,1]].reshape(-1,3,3)/8).astype(np.float32); add.append(g)
end=s3.max(1)>214; G=G[~end]; F=np.concatenate([F[~m],G,*add]); F.tofile(sys.argv[2]); print('трамвай: сдвинуто',int((f>0).sum()/3),'продлено',sum(len(a) for a in add),'снято',int(end.sum()))
