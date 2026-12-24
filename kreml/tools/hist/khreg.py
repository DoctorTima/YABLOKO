# Привязка атласа 1852 года: сдвиги находим корреляцией штриховки домов с домами плана 1937 года, затем плавный изгиб
import sys; sys.path[:0]=['/home/claude/work/hist','/home/claude/work']
import os; os.chdir('/home/claude/work')
from geo import *
import pickle, shapely, streets, json
from shapely.geometry import Polygon
from scipy.interpolate import RBFInterpolator
K=cv2.imread('hist/kh.png',0); 
g=cv2.blur(K,(9,9)); mn=cv2.morphologyEx(K,cv2.MORPH_ERODE,np.ones((5,5))); m=((g<196)&(mn<150)).astype(np.uint8)
m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((9,9),np.uint8)); m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((5,5),np.uint8)); cv2.imwrite('hist/khm.png',m*255)
D=pickle.load(open('hist/b37.pkl','rb')); G=[r[0] for r in D['plan']]+[q[1] for q in D['osm']]
b=json.load(open('raw/bounds.json'))
B=np.zeros(K.shape,np.uint8)
for p in G: cv2.fillPoly(B,[np.stack(toim(*np.array(p.exterior.coords).T),1).round().astype(np.int32)],1)
s=.25; k=cv2.resize(m.astype(np.float32),None,fx=s,fy=s,interpolation=cv2.INTER_AREA); q=cv2.resize(B.astype(np.float32),None,fx=s,fy=s,interpolation=cv2.INTER_AREA); u=R/s
CP=[]
w=int(75/u); r=int(34/u)
for z in range(-760,780,60):
    for x in range(-500,860,60):
        i,j=int((x-X0)/u),int((z-Z0)/u)
        if i-w-r<0 or j-w-r<0 or i+w+r>=k.shape[1] or j+w+r>=k.shape[0]: continue
        T=q[j-w:j+w,i-w:i+w]; S=k[j-w-r:j+w+r,i-w-r:i+w+r]
        if T.mean()<.14 or S.mean()<.12: continue
        c=cv2.matchTemplate(S,T,cv2.TM_CCOEFF_NORMED); _,v,_,(a,b_)=cv2.minMaxLoc(c); dx,dz=(a-r)*u,(b_-r)*u       # KH = истина + (dx,dz)
        c2=c.copy(); cv2.circle(c2,(a,b_),int(8/u),-1,-1); v2=c2.max()
        if abs(dx)<32 and abs(dz)<32: CP.append((x,z,dx,dz,v,v-v2))
CP=np.array(CP); good=CP[(CP[:,4]>.3)&(CP[:,5]>.05)]
# известные точки: башни и стены
man=[(-61.1,-405.3,3.1,-2.2),(19.5,-335.6,3.9,-2.0),(303.3,37.1,14,-4),(358.1,197.5,13,4),(273.1,-35,12,-13),(351.4,-108,-4,9),(541.9,-20,-10,-4),(566.8,69.3,1.5,7),(578.2,120,8,13.7),(-327.8,-740.5,13.5,14),(-18.6,-783.9,12.6,12.6)]
def med(p):
    d=np.hypot(good[:,0]-p[0],good[:,1]-p[1]); n=np.argsort(d)[1:7]; return np.hypot(*(p[2:4]-np.median(good[n,2:4],0)))
good=np.array([p for p in good if med(p)<9])
A_=np.r_[good[:,:4],np.array(man)]; print('точек',len(CP),'надёжных',len(good))
for p in good[::3]: print([int(p[0]),int(p[1]),round(p[2],1),round(p[3],1),round(p[4],2)],end=' ')
f=RBFInterpolator(A_[:,:2],A_[:,2:4],kernel='thin_plate_spline',smoothing=3000,neighbors=None)
pickle.dump(A_,open('hist/khcp.pkl','wb'))
xs=np.arange(X0,X1,20.); zs=np.arange(Z0,Z1,20.); X,Z=np.meshgrid(xs,zs); F=f(np.c_[X.ravel(),Z.ravel()]).reshape(*X.shape,2).astype(np.float32); F=np.clip(F,-34,34)
Fb=cv2.resize(F,None,fx=20/R,fy=20/R,interpolation=cv2.INTER_LINEAR)[:H,:W]; Fb=cv2.copyMakeBorder(Fb,0,H-Fb.shape[0],0,W-Fb.shape[1],cv2.BORDER_REPLICATE)
yy,xx=np.mgrid[0:H,0:W].astype(np.float32); mx=xx+(Fb[...,0])/R; my=yy+(Fb[...,1])/R
cv2.imwrite('hist/khw.png',cv2.remap(K,mx,my,cv2.INTER_LINEAR,borderValue=235)); cv2.imwrite('hist/khwm.png',cv2.remap(m*255,mx,my,cv2.INTER_LINEAR,borderValue=0))
