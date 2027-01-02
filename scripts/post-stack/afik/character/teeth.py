# small heads: the ragged row of teeth becomes one clean row. Finds the bright pixels of the mouth, fits a smooth curve to their upper and lower edge, and draws the row between them.
import cv2,numpy as np
B={'G1':(155,90,48,34),'G2':(108,88,52,36),'G3':(85,86,52,36),'G4':(84,126,52,38),'H1':(184,86,54,34),'H2':(170,84,54,36),'H3':(116,86,50,34),'H4':(86,98,56,42)}
S=8
# where the row was too broken to find by itself: points along its middle
ROW={'G2':[(136,105.6),(143.3,103.9),(149,101.3),(154.5,97.8)],'G3':[(104.9,101.6),(112.2,102.2),(119.5,100.5),(124.1,98.2),(128.4,95.9)],'G4':[(110.4,145.5),(117.7,146.2),(124.3,144.3),(130.3,140.5)]}
def fix(n,f):
    x0,y0,w,h=B[n]; c=f[y0:y0+h,x0:x0+w].astype(np.float32); big=cv2.resize(c[...,:3],None,fx=S,fy=S,interpolation=cv2.INTER_CUBIC).clip(0,255); hsv=cv2.cvtColor(big.astype('uint8'),cv2.COLOR_BGR2HSV); b,g,r=[big[...,i] for i in range(3)]
    m=((r>150)&(b>118)&(r-b<85)&(hsv[...,1]<95)).astype('uint8'); H,W=m.shape; m[:int(H*.22)]=0; m[int(H*.66):]=0; m[:,:int(W*.14)]=0; m[:,int(W*.9):]=0
    m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((5,S*3),np.uint8)); nn,l,st,_=cv2.connectedComponentsWithStats(m); k=1+np.argmax(st[1:,4]); keep=np.zeros_like(m)
    cy=lambda i:st[i,1]+st[i,3]/2
    for i in range(1,nn):
        if st[i,4]>S*S*.6 and (i==k or (abs(st[i,0]+st[i,2]/2-(st[k,0]+st[k,2]/2))<W*.42)): keep[l==i]=1
    if n in ROW:
        P=(np.array(ROW[n])-[x0,y0]+.5)*S; p=np.polyfit(P[:,0],P[:,1],2); X=np.arange(P[0,0],P[-1,0]).astype(int); band=np.zeros_like(m); [cv2.line(band,(x,int(np.polyval(p,x)-2.2*S)),(x,int(np.polyval(p,x)+2.2*S)),1) for x in X]; keep=((r>135)&(b>95)&(r-b<95)).astype('uint8')&band
        keep|=cv2.morphologyEx(band,cv2.MORPH_ERODE,np.ones((int(3*S),1),np.uint8))
    xs=np.where(keep.any(0))[0]; t=np.array([np.where(keep[:,x])[0][0] for x in xs]); bt=np.array([np.where(keep[:,x])[0][-1] for x in xs]); mid=(t+bt)/2
    for _ in range(4):
        p=np.polyfit(xs,mid,2); e=np.abs(np.polyval(p,xs)-mid); ok=e<max(S*.9,np.percentile(e,80)); xs,mid,t,bt=xs[ok],mid[ok],t[ok],bt[ok]
    if n in ROW: p=np.polyfit(P[:,0],P[:,1],2); xs=X; bt,t=np.polyval(p,X)+1.5*S,np.polyval(p,X)-1.5*S
    a,z=xs[0],xs[-1]; X=np.arange(a-2,z+3); u=(X-a)/(z-a); c0=np.polyval(p,X); th=np.median(bt-t); th=np.clip(th,2.9*S,4.3*S); half=th/2*(1-np.abs(2*u-1).clip(0,1)**3.2*.55)
    pts=np.vstack([np.c_[X,c0-half],np.c_[X,c0+half][::-1]]); M=np.zeros((H,W),np.uint8); cv2.fillPoly(M,[np.round(pts*16).astype(np.int32)],255,cv2.LINE_AA,4); M=cv2.GaussianBlur(M.astype(np.float32)/255,(0,0),S*.22)
    # under the row: what stayed of the old teeth goes, the colour of the lip above it comes in
    old=cv2.dilate(keep,np.ones((S*2+1,S*2+1),np.uint8)); hole=((old>0)&(M<.5)).astype('uint8'); base=cv2.inpaint(big.astype('uint8'),cv2.dilate(hole,np.ones((3,3),np.uint8)),S,cv2.INPAINT_TELEA).astype(np.float32); base=cv2.GaussianBlur(base,(0,0),S*.35)*hole[...,None]+big*(1-hole[...,None])
    xx=np.arange(W)[None,:].repeat(H,0); yy=np.arange(H)[:,None].repeat(W,1); uu=((xx-a)/(z-a)).clip(0,1); cc=np.polyval(p,xx); v=((yy-cc)/(th/2)).clip(-1,1)
    L=238-46*np.abs(2*uu-1)**2.6-22*(v<0)*v*v-8*(v>0)*v*v
    # quiet lines between the teeth: wider in the middle
    q=np.abs(2*uu-1); ph=np.sign(uu-.5)*(q*1.0+.28*q*q)*3.1; d=np.abs(ph-np.round(ph)); L-=15*np.exp(-(d/.085)**2)*(1-.3*q)
    T=np.dstack([L*.955,L*.985,L]); o=base*(1-M[...,None])+T*M[...,None]; o=cv2.resize(o,(w,h),interpolation=cv2.INTER_AREA); out=f.copy(); out[y0:y0+h,x0:x0+w,:3]=o.clip(0,255).round(); print(n,'row',round((z-a)/S,1),'x',round(th/S,1)); return out
if __name__=='__main__':
    R=[]
    for n in B:
        f=cv2.imread(f'{n}.png',-1); g=fix(n,f)
        if n=='H3':
            q=np.zeros(g.shape[:2],np.uint8); cv2.circle(q,(180,72),3,1,-1); q[g[...,3]<250]=0; g[...,:3]=cv2.inpaint(g[...,:3].copy(),q,2,cv2.INPAINT_TELEA)
        cv2.imwrite(f'{n}t.png',g); x,y,w,h=B[n]; A=[]
        for q in (f,g):
            c=q[max(0,y-92):y+h+14,max(0,x-32):x+w+28].astype(np.float32); al=c[...,3:]/255; c=c[...,:3]*al+np.array([238,210,201])*(1-al); A.append(cv2.resize(c.astype('uint8'),(440,540),interpolation=cv2.INTER_CUBIC))
        R.append(np.vstack(A))
    cv2.imwrite('teeth.jpg',np.vstack([np.hstack(R[:4]),np.hstack(R[4:])]),[1,92])
