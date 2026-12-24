import sys; sys.path[:0]=['/home/claude/work/hist']
from lab import *
S=[l for l in L if 20<=l['w']<=33 and 8<=l['h']<=16]; pick=np.random.default_rng(1).permutation(len(S))[:200]
good=[(3,1),(3,2),(4,0),(4,2),(4,4),(4,8),(7,6),(8,2),(9,3),(9,5),(10,4),(11,8),(12,2),(12,6),(14,6),(16,4),(17,2),(19,1),(19,2),(3,6),(0,2),(1,9)]
P0=np.array([patch(S[pick[r*10+c]]) for r,c in good]).astype(np.float32)/255
bl=lambda p:cv2.GaussianBlur(p,(0,0),1.3)
P0=np.array([bl(p) for p in P0]); T_=P0.mean(0)[4:32,26:74]
for it in range(4):
    al=[]
    for p in P0:
        q=cv2.copyMakeBorder(p,6,6,8,8,cv2.BORDER_CONSTANT); r=cv2.matchTemplate(q,T_,cv2.TM_CCOEFF_NORMED); _,v,_,(x,y)=cv2.minMaxLoc(r); al.append(q[y:y+28,x:x+48])
    T_=np.mean(al,0)
cv2.imwrite('/tmp/s/tpl.png',(255-T_*255).repeat(4,0).repeat(4,1))
def find(l,flip=False):
    M=dict(l); 
    if flip: M['a']=l['a']+180
    p=bl(patch(M,60,26).astype(np.float32)/255); r=cv2.matchTemplate(p,T_,cv2.TM_CCOEFF_NORMED); _,v,_,(x,y)=cv2.minMaxLoc(r); return v,p[y:y+28,max(0,x-22):x+2] if x>=18 else None,x,y
C=[l for l in L if 11<=l['w']<=60 and 6<=l['h']<=30 and l['px']>40]
out=[]
for l in C:
    best=(-1,)
    for da in (0,-8,8):
        for f in (False,True):
            q=dict(l); q['a']+=da; v=find(q,f); 
            if f: v=(v[0]-.05,*v[1:])
            if v[0]>best[0]: best=(*v,f,da)
    out.append((l,*best))
v=np.array([o[1] for o in out]); print(np.histogram(v,[-1,.2,.3,.4,.45,.5,.55,.6,.65,.7,.8,1]))
pickle.dump(out,open('ocr.pkl','wb'))
o=sorted([o for o in out if .38<o[1]<.62],key=lambda o:o[1])[::7][:120]
if 0: pass
im=np.zeros((12*40,10*84),np.uint8)
for k,q in enumerate(o):
    l=dict(q[0]); l['a']+=q[6]+(180 if q[5] else 0); y,x=divmod(k,10); im[y*40:y*40+36,x*84:x*84+80]=patch(l)
cv2.imwrite('/tmp/s/amb.png',255-im); print(len(o),[round(q[1],2) for q in o[::10]])
