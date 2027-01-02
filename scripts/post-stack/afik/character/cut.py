# exact alpha from the same picture on black and on white, then one file per figure
import cv2,numpy as np,sys
from scipy import ndimage as nd
k=sys.argv[1]; b=cv2.imread(f'{k}b.png').astype(np.float32); w=cv2.imread(f'{k}w.png').astype(np.float32)
a=np.clip(1-(w-b).mean(2)/255,0,1); rgb=np.where(a[...,None]>.02,b/np.maximum(a,.02)[...,None],0).clip(0,255)
o=np.dstack([rgb,a*255]).round().astype('uint8'); m=nd.binary_dilation(a>.35,iterations=3); l,n=nd.label(m); S=nd.sum(a,l,range(1,n+1))
big=[i+1 for i in range(n) if S[i]>a.size*.01]; big.sort(key=lambda i:nd.center_of_mass(l==i)[1]); print(k,o.shape,'parts',n,'figures',len(big))
for j,i in enumerate(big):
    y,x=np.where(l==i); f=o.copy(); f[l!=i]=0; c=f[y.min():y.max()+1,x.min():x.max()+1]; cv2.imwrite(f'{k}{j+1}.png',c); print(' ',j+1,c.shape[1],c.shape[0],'at',x.min(),y.min())
