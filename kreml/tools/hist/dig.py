import pickle,cv2,numpy as np
o=pickle.load(open('ocr.pkl','rb'))
P=[];K=[]
for i,(l,v,d,x,y,f,da) in enumerate(o):
    if v>.55 and d is not None and d.shape==(28,24) and d[:,2:20].mean()>.10: P.append(d); K.append(i)
P=np.array(P); print(len(P))
Z=P.reshape(len(P),-1).astype(np.float32); Z=Z-Z.mean(1,keepdims=True); Z/=np.linalg.norm(Z,axis=1,keepdims=True)
cv2.setRNGSeed(3); _,L,C=cv2.kmeans(Z,28,None,(3,60,1e-4),4,cv2.KMEANS_PP_CENTERS); L=L.ravel()
im=np.zeros((28*30,16*26),np.uint8)
for c in range(28):
    ids=np.flatnonzero(L==c); d=((Z[ids]-C[c])**2).sum(1); ids=ids[np.argsort(d)]
    m=P[ids].mean(0); im[c*30:c*30+28,0:24]=np.clip(m*255,0,255)
    for k,j in enumerate(ids[::max(1,len(ids)//15)][:15]): im[c*30:c*30+28,(k+1)*26:(k+1)*26+24]=np.clip(P[j]*255,0,255)
im=cv2.resize(255-im,None,fx=2,fy=2)
for c in range(28): cv2.putText(im,f'{c}:{(L==c).sum()}',(0,c*60+12),0,.4,0,1)
cv2.imwrite('/tmp/s/dig.png',np.hstack([im[:840],im[840:]])); pickle.dump((K,L),open('dig.pkl','wb'))
