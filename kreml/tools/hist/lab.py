import sys; sys.path[:0]=['/home/claude/work/hist']
from geo import *
import pickle
from scipy.spatial import cKDTree
from scipy.sparse.csgraph import connected_components
from scipy.sparse import coo_matrix
D=pickle.load(open('seg.pkl','rb')); reg=D['reg']; ink=D['ink']; wall=D['wall']; A=D['A']
n,lab,st,cen=cv2.connectedComponentsWithStats(ink,connectivity=8)
s=np.maximum(st[:,2],st[:,3]); ok=np.flatnonzero((s>=5)&(s<=34)&(st[:,4]>=9)&(np.arange(n)>0))
own=np.zeros(n,int)
for i in ok:
    x,y,w,h,a=st[i]; ys,xs=np.nonzero(lab[y:y+h,x:x+w]==i); own[i]=np.bincount(reg[y+ys,x+xs]).argmax()
# соседние знаки одной области — одна надпись
pts=[];src=[]
for i in ok:
    x,y,w,h,a=st[i]; ys,xs=np.nonzero(lab[y:y+h,x:x+w]==i); q=np.c_[x+xs,y+ys][::2]; pts.append(q); src+= [i]*len(q)
pts=np.concatenate(pts); src=np.array(src); T=cKDTree(pts); pr=T.query_pairs(5.6,output_type='ndarray')
a,b=src[pr[:,0]],src[pr[:,1]]; m=(a!=b)&(own[a]==own[b]); 
nc,cl=connected_components(coo_matrix((np.ones(m.sum()),(a[m],b[m])),shape=(n,n)),directed=False)
from collections import defaultdict
G=defaultdict(list)
for i in ok: G[cl[i]].append(i)
L=[]
for c,ids in G.items():
    q=np.concatenate([np.c_[np.nonzero(lab[st[i][1]:st[i][1]+st[i][3],st[i][0]:st[i][0]+st[i][2]]==i)][:,::-1]+st[i][:2] for i in ids]).astype(np.float32)
    (cx,cy),(w,h),an=cv2.minAreaRect(q); 
    if w<h: w,h,an=h,w,an+90
    an=((an+90)%180)-90            # −90…90: читается слева направо или снизу вверх
    if an>80: an-=180
    L.append(dict(r=int(own[ids[0]]),c=(cx,cy),w=w+1,h=h+1,a=an,n=len(ids),px=len(q)))
pickle.dump(L,open('lab.pkl','wb')); print(len(L)); W_=np.array([l['w'] for l in L]); Hh=np.array([l['h'] for l in L])
print(np.histogram(W_,[0,8,12,16,20,24,28,32,36,40,48,60,100,200])); print(np.histogram(Hh[(W_>14)&(W_<36)],[0,6,8,10,12,14,16,18,20,24,30]))
INK=(ink*255).astype(np.uint8)
def patch(l,W2=40,H2=18,sc=2):
    x0,y0=max(0,int(l['c'][0]-44)),max(0,int(l['c'][1]-44)); I=INK[y0:y0+90,x0:x0+90]; c=(l['c'][0]-x0,l['c'][1]-y0)
    M=cv2.getRotationMatrix2D(c,l['a'],sc); M[0,2]+=W2*sc/2-c[0]; M[1,2]+=H2*sc/2-c[1]
    return cv2.warpAffine(I,M,(W2*sc,H2*sc),flags=cv2.INTER_LINEAR)
if __name__=='__main__':
    S=[l for l in L if 20<=l['w']<=33 and 8<=l['h']<=16]; print('надписей с этажом',len(S))
    rows=[]
    rng=np.random.default_rng(1); pick=rng.permutation(len(S))[:200]
    im=np.zeros((20*40,10*84),np.uint8)
    for k,i in enumerate(pick): p=patch(S[i]); y,x=divmod(k,10); im[y*40:y*40+36,x*84:x*84+80]=p
    cv2.imwrite('/tmp/s/lab.png',255-im)
