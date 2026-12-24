import numpy as np, math, cv2, json, sys
sys.path.insert(0,'/home/claude/work')
from pyproj import Transformer
T=Transformer.from_crs('+proj=aeqd +lat_0=55.7515 +lon_0=37.6175 +datum=WGS84','EPSG:4326',always_xy=True)
Ti=Transformer.from_crs('EPSG:4326','+proj=aeqd +lat_0=55.7515 +lon_0=37.6175 +datum=WGS84',always_xy=True)
X0,Z0,X1,Z1=-640,-820,940,800; R=.34
W,H=int((X1-X0)/R),int((Z1-Z0)/R)
def px(z,x0,y0,X,Z):
    lon,lat=T.transform(X,-Z); n=2**z; r=np.radians(lat)
    return ((lon+180)/360*n-x0)*256,((1-np.log(np.tan(r)+1/np.cos(r))/np.pi)/2*n-y0)*256
def grid():
    return np.meshgrid(X0+(np.arange(W)+.5)*R,Z0+(np.arange(H)+.5)*R)
def warp(im,z,x0,y0,fix=None,interp=cv2.INTER_AREA):
    X,Z=grid()
    if fix is not None: X,Z=fix(X,Z)
    u,v=px(z,x0,y0,X.ravel(),Z.ravel()); u=u.reshape(H,W).astype(np.float32)-.5; v=v.reshape(H,W).astype(np.float32)-.5
    return cv2.remap(im,u,v,cv2.INTER_LINEAR,borderValue=255 if im.ndim==2 else (255,255,255))
def toim(x,z): return ((np.asarray(x)-X0)/R,(np.asarray(z)-Z0)/R)
