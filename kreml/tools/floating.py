# Поиск висящих в воздухе предметов и деревьев/фонарей не на месте: python3 floating.py <год>
import sys, json, numpy as np, shapely, pickle
from collections import defaultdict
Y=int(sys.argv[1]); F=np.fromfile(f'raw5/{Y}.fin.bin',dtype=np.float32).reshape(-1,3,8); P=F[:,:,:3].astype(float)*8; ids=F[:,0,7].astype(int)
if Y>2026: E=np.fromfile('raw/extra.bin',dtype=np.float32).reshape(-1,3,8); P=np.concatenate([P,E[:,:,:3].astype(float)*8]); ids=np.concatenate([ids,E[:,0,7].astype(int)])
bk={v['i']:k for k,v in json.load(open('raw/book.json')).items()}
q=np.round(P.reshape(-1,3)*50).astype(np.int64); _,inv=np.unique(q,axis=0,return_inverse=True); inv=inv.reshape(-1,3)
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
n=inv.max()+1; e=np.concatenate([inv[:,[0,1]],inv[:,[1,2]]]); _,lab=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(n,n)),directed=False); c=lab[inv[:,0]]
N=c.max()+1; lo=np.full((N,3),1e9); hi=-lo; np.minimum.at(lo,c,P.min(1)); np.maximum.at(hi,c,P.max(1)); cid=np.zeros(N,int); cid[c]=ids
T=shapely.STRtree(shapely.box(P[:,:,0].min(1)-.12,P[:,:,2].min(1)-.12,P[:,:,0].max(1)+.12,P[:,:,2].max(1)+.12)); tl,th=P[:,:,1].min(1)-.3,P[:,:,1].max(1)+.3
R=pickle.load(open(f'raw5/{Y}.cover.pkl','rb'))
size=hi-lo; bx=shapely.box(lo[:,0],lo[:,2],hi[:,0],hi[:,2]); small=np.nonzero(size[:,[0,2]].max(1)<70)[0]
a,b=T.query(bx[small],predicate='intersects'); a=small[a]
ok=(c[b]!=a)&(tl[b]<=hi[a,1])&(th[b]>=lo[a,1]); m,lb=connected_components(coo_matrix((np.ones(ok.sum()),(a[ok],c[b[ok]])),shape=(N,N)),directed=False)
cnt=np.bincount(lb); root=np.argmax(cnt); L=np.full((m,3),1e9); H=-L; np.minimum.at(L,lb,lo); np.maximum.at(H,lb,hi)
print(Y,'деталей',N,'связок',m,'висит в воздухе:')
for k in np.argsort(-cnt):
    if k==root or (H[k]-L[k]).max()<.3: continue
    w=np.nonzero(lb==k)[0]; print('  ',sorted({bk.get(cid[j],str(cid[j])) for j in w}),'деталей',cnt[k],'центр',np.round((L[k]+H[k])/2,1).tolist(),'размер',np.round(H[k]-L[k],1).tolist())
