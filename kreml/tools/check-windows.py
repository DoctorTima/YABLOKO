# глухие стены: python3 blank.py год — большие вертикальные грани, перед которыми нет ни окна, ни двери
import sys,json,numpy as np
Y=sys.argv[1]; F=np.fromfile(f'raw5/{Y}.fin.bin',dtype=np.float32).reshape(-1,3,8)
if Y=='2030': F=np.concatenate([F,np.fromfile('raw/extra.bin',dtype=np.float32).reshape(-1,3,8)])
U=F.view(np.uint32); P=F[:,:,:3].astype(float)*8; ids=F[:,0,7].astype(int); col=U[:,0,6]&0xffffff
bk={v['i']:k for k,v in json.load(open('raw/book.json')).items()}
n=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]); ar=np.linalg.norm(n,axis=1)/2; n/=2*ar[:,None]+1e-12; ver=np.abs(n[:,1])<.12
rgb=lambda h:((h>>16)&255)|(h&0xff00)|((h&255)<<16)
WIN=[rgb(h) for h in (0x435355,0x505963,0x596562,0x84a4a4,0x324342,0x4a5554,0x484441,0x302724,0x4a4a4a,0x493935,0x37474a)]
hh=np.ptp(P[:,:,1],axis=1); w=ver&(np.isin(col,WIN))&(ar<18)&(ar>.12); W=P[w].mean(1)
big=np.nonzero(ver&(ar>30)&~np.isin(col,[rgb(0xafa38f),rgb(0xd4c4a9),rgb(0x8c827d)]))[0]
seen={}; skip={bk.get(i,i):0 for i in ()}
from collections import defaultdict
res=defaultdict(lambda:[0,0,[]])
T=__import__('scipy.spatial',fromlist=['cKDTree']).cKDTree(W[:,[0,2]])
key=set()
for i in big:
    a=P[i]; c=a.mean(0); lo,hi=a.min(0),a.max(0); k=(ids[i],round((lo[0]+hi[0])/2,1),round((lo[2]+hi[2])/2,1),round(hi[1],1))
    if k in key: continue
    key.add(k); L=np.hypot(hi[0]-lo[0],hi[2]-lo[2]); 
    if L<6 or hi[1]-lo[1]<3.5: continue
    m=np.array([(lo[0]+hi[0])/2,(lo[2]+hi[2])/2]); q=W[T.query_ball_point(m,L/2+1)]
    if len(q):
        d=np.abs((q-a[0])@n[i]); al=np.abs((q[:,[0,2]]-m)@np.array([n[i,2],-n[i,0]])); ok=(d<1.6)&(al<L/2+.3)&(q[:,1]>lo[1]-.5)&(q[:,1]<hi[1]+.5); cnt=int(ok.sum())
    else: cnt=0
    r=res[bk.get(ids[i],ids[i])]; r[0]+=1
    if cnt==0: r[1]+=1; r[2].append((round(L*(hi[1]-lo[1])),[round(v) for v in m],round(L),round(hi[1]-lo[1],1),'%06x'%rgb(int(col[i]))))
for k,(a,b,l) in sorted(res.items(),key=lambda x:-sum(v[0] for v in x[1][2])):
    if b: print(k,'граней',a,'глухих',b,sorted(l,reverse=True)[:5])
