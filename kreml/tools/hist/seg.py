import sys; sys.path[:0]=['/home/claude/work/hist','/home/claude/work']
from geo import *
import pickle
P=cv2.imread('/home/claude/work/hist/p37.png',0)
ink=(P<140).astype(np.uint8)
# толстые точки шума убираем, мелкие разрывы линий смыкаем
n,lab,st,_=cv2.connectedComponentsWithStats(ink,connectivity=8)
big=np.zeros(n,bool); big[1:]=(np.maximum(st[1:,2],st[1:,3])>26)      # линии и связанные с ними контуры
small=(~big)&(np.arange(n)>0)
line=big[lab].astype(np.uint8); glyph=small[lab].astype(np.uint8)
k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5))
wall=cv2.morphologyEx(line,cv2.MORPH_CLOSE,k)
# разрывы вдоль линии: смыкаем отрезком в 12 направлениях
Ln=15
for a_ in range(12):
    t=np.pi*a_/12; q=np.zeros((Ln,Ln),np.uint8); c_=Ln//2; cv2.line(q,(int(round(c_-c_*np.cos(t))),int(round(c_-c_*np.sin(t)))),(int(round(c_+c_*np.cos(t))),int(round(c_+c_*np.sin(t)))),1,1)
    m=cv2.morphologyEx(line,cv2.MORPH_CLOSE,q); 
    # берём только тонкие перемычки, а не заливку узких проходов
    d=((m>0)&(wall==0)).astype(np.uint8); n_,l_,s_,_=cv2.connectedComponentsWithStats(d,connectivity=8)
    ok=(s_[:,4]<60); ok[0]=False; wall|=ok[l_].astype(np.uint8)
free=(1-wall).astype(np.uint8)
m,reg,rs,rc=cv2.connectedComponentsWithStats(free,connectivity=4)
print('линий',big.sum(),'значков',small.sum(),'областей',m)
A=rs[:,4]*R*R
# значки внутри областей
gh=np.zeros(m,int); ga=np.zeros(m); gb=np.zeros(m,int)
for i in np.flatnonzero(small):
    x,y,w,h,a=st[i]; 
    ys,xs=np.nonzero(lab[y:y+h,x:x+w]==i); r=np.bincount(reg[y+ys,x+xs]).argmax()
    s=max(w,h)
    if 7<=s<=26 and a>=12: gh[r]+=1; ga[r]+=a
    elif s<7: gb[r]+=1
pickle.dump(dict(reg=reg,rs=rs,rc=rc,A=A,gh=gh,ga=ga,gb=gb,wall=wall,ink=ink),open('/home/claude/work/hist/seg.pkl','wb'))
print(np.histogram(A,[0,3,8,15,30,60,120,300,800,2000,6000,1e7]))
