import cv2,numpy as np,sys,math
import face as F
from scipy import ndimage as nd
CH=(770,1090)   # the chin of the new head
def place(im,size,chin,s,rot=0,mir=False,ss=1):
    f=cv2.flip(im,1) if mir else im
    cx=(F.w-1-CH[0]) if mir else CH[0]
    M=cv2.getRotationMatrix2D((cx,CH[1]),-rot,s);M[0,2]+=chin[0]-cx;M[1,2]+=chin[1]-CH[1]
    p=f.copy();p[...,:3]*=p[...,3:]/255.
    # shrink in steps so that the beard stays crisp, not jagged
    k=max(1,int(1/s/1.5));
    if k>1:p=cv2.GaussianBlur(p,(0,0),.42/s*.8)
    return cv2.warpAffine(p,M,size,flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT)   # premultiplied
def over(b,t):  # both premultiplied
    return t+b*(1-t[...,3:]/255.)
def pm(x):
    x=x.astype(np.float32).copy();x[...,:3]*=x[...,3:]/255.;return x
def un(x):
    a=np.maximum(x[...,3:]/255.,1e-3);o=x.copy();o[...,:3]=np.where(x[...,3:]>.5,x[...,:3]/a,0);return o.clip(0,255).round().astype('uint8')
def polym(shape,pts,bl=.8):
    m=np.zeros(shape[:2],np.uint8)
    for p in pts:cv2.fillPoly(m,[np.array(p,np.int32)],255)
    return cv2.GaussianBlur(m,(0,0),bl).astype(np.float32)/255
import open as O
def cut(f):
    m=F.mask();f=f.copy();cl=((f[...,0]>f[...,2]+4)&(F.X<800)&(F.Y>940)).astype(np.float32);cl=cv2.GaussianBlur(cv2.dilate(cl,np.ones((7,7))),(0,0),2)
    f[...,3]*=m*(1-np.clip(cl,0,1));return f
PH=[(252,232),(250,205),(268,186),(280,196),(330,272),(345,300),(350,340),(342,420),(300,520),(100,520),(100,300),(200,245)]
P={
'phone':dict(nk=False,chin=(424,390),s=.382,rot=-2,line=[(0,520),(250,520),(345,345),(352,345),(365,382),(440,400),(500,384),(526,335),(534,300),(900,300)],front=[[(267,187),(274,187),(338,290),(352,350),(340,420),(330,540),(100,540),(100,250),(225,300),(250,262),(255,232)]],neck=[([(345,345),(352,400),(450,410),(450,320)],(40,70,130)),([(430,330),(430,420),(508,400),(524,330),(516,300)],(31,72,155))],f=dict(k=.9,look=(9,-3))),
'laugh':dict(nk=False,chin=(434,360),s=.35,rot=-5,line=[(0,520),(300,520),(350,330),(385,345),(400,360),(490,350),(540,300),(548,278),(900,275)],front=[[(270,192),(282,190),(330,282),(346,318),(346,334),(340,380),(330,540),(100,540),(100,250),(225,300),(264,235)]],neck=[([(365,335),(385,385),(450,400),(450,310)],(40,70,130)),([(430,310),(430,400),(510,375),(536,306),(518,285)],(38,83,172))],draw=lambda:cut(O.laugh())),
 # chin, scale, turn, mirrored, the line under which the body stays, what stays in front, the expression
'think':dict(nk=False,chin=(412,402),s=.385,rot=-4,mir=True,line=[(0,350),(335,362),(350,372),(420,372),(520,345),(535,320),(900,320)],
  front=[[(343,337),(362,341),(376,352),(386,372),(394,392),(408,372),(432,352),(468,326),(498,319),(510,325),(515,334),(515,345),(503,354),(512,370),(508,392),(518,404),(517,424),(526,442),(516,478),(480,540),(300,540),(330,505),(362,490),(366,430),(355,385),(345,360)]],
  neck=[(352,374),(356,420),(520,420),(530,345),(480,330)],nc=(40,72,135),f=dict(k=.35,look=(-13,-7))),
'walk':dict(nk=False,kill=[(498,340),(600,300),(560,362),(540,374),(505,372)],chin=(484,368),s=.355,mir=True,line=[(0,345),(355,340),(372,330),(385,345),(520,372),(545,365),(900,365)],neck=[(364,338),(376,300),(400,285),(510,300),(520,345),(530,372),(520,420),(380,420)],nc=(40,82,160),f=dict(k=.8,look=(-6,0))),
'glasses':dict(kill=[(566,325),(612,325),(606,352),(592,368),(574,372)],chin=(432,490),s=.468,rot=-3,line=[(0,440),(352,440),(372,475),(470,490),(552,462),(600,385),(606,360),(900,360)],front=[[(100,540),(140,540),(300,540),(300,430),(296,395),(318,385),(312,345),(300,326),(280,320),(200,345),(130,430),(135,520)]],neck=[([(345,430),(368,488),(436,488),(430,400),(370,400)],(196,150,122)),([(440,520),(440,470),(480,380),(570,350),(600,372),(580,430),(550,480)],(44,84,152))],jaw=24,f=dict(k=.35),post='specs'),
'field':dict(chin=(420,412),s=.405,mir=True,line=[(0,380),(240,380),(260,350),(330,420),(430,420),(470,425),(900,300)],
  hide=[(0,0),(900,0),(900,90),(585,88),(470,98),(400,108),(300,146),(215,194),(180,230),(0,300)],
  front=[[(60,355),(60,290),(150,200),(150,60),(240,-5),(400,-5),(470,70),(590,60),(592,106),(470,104),(400,113),(300,151),(215,200),(188,232),(186,262),(200,300),(222,326),(200,345)],[(590,95),(612,98),(740,170),(790,260),(900,330),(900,420),(640,420),(636,232),(600,226),(550,210),(516,184),(498,172),(472,151),(443,147),(434,134),(437,122),(462,112)]],
  nk=False,kill=[(430,330),(520,330),(520,416),(436,420)],neck=[([(184,200),(300,135),(310,300),(262,338),(222,333),(180,345),(150,300)],(51,92,153)),([(252,404),(262,345),(300,300),(450,300),(438,395),(425,425),(425,470),(262,470)],(46,92,172))],f=dict(k=.75,look=(-12,-3))),
'f_call':dict(chin=(158,153),s=.149,line=[(0,200),(118,200),(122,135),(140,140),(150,145),(200,125),(210,115),(333,115)],front=[[(111,73),(114,72),(118,112),(122,140),(120,200),(60,200),(60,120),(100,97),(107,88)]],f=dict(k=.95)),
'f_crate':dict(chin=(160,195),s=.186,line=[(0,160),(120,158),(133,178),(215,160),(222,140),(369,140)],neck=[(118,155),(133,200),(170,205),(170,160)],f=dict(k=.7,look=(-3,12))),
'f_lean':dict(chin=(146,154),s=.149,rot=-6,line=[(0,135),(108,135),(122,146),(175,135),(184,122),(286,122)],neck=[(114,142),(124,160),(150,162),(150,130)],jaw=45,f=dict(k=.95)),
'f_sit':dict(chin=(252,196),s=.187,line=[(0,150),(200,150),(215,175),(305,165),(312,145),(500,145)],neck=[([(204,160),(217,205),(260,205),(260,160)],(196,150,122)),([(250,205),(250,150),(310,142),(305,200)],(42,76,140))],jaw=55,f=dict(k=.7)),
'f_spade':dict(chin=(219,158),s=.151,line=[(0,142),(190,142),(200,150),(255,135),(264,125),(399,125)],neck=[(195,147),(200,165),(225,165),(225,130)],jaw=36,f=dict(k=1.)),
'f_up':dict(kill=[(150,160),(174,160),(174,186),(158,190)],chin=(138,200),s=.135,rot=-13,mir=True,line=[(0,190),(92,192),(105,200),(160,199),(176,186),(426,-20)],front=[[(200,300),(200,150),(340,60),(380,-5),(426,-5),(426,300)]],neck=[(94,186),(98,215),(150,215),(158,196),(140,170)],nc=(45,84,155),f=dict(k=1.1,look=(-12,-9))),
'f_crouch':dict(chin=(152,240),s=.226,rot=5,line=[(0,205),(60,205),(130,205),(180,215),(235,195),(250,95),(517,80)],neck=[([(190,120),(190,235),(238,215),(252,150),(254,112)],(46,86,158)),([(120,215),(165,262),(200,250),(200,200)],(196,150,122))],jaw=40,f=dict(k=.35,look=(-9,12))),
'f_stride':dict(chin=(232,154),s=.147,mir=True,rot=2,line=[(0,122),(160,122),(172,130),(232,160),(262,160),(447,150)],nk=False,kill=[(226,90),(300,90),(300,158),(246,162),(236,156)],neck=[(170,128),(186,106),(244,110),(246,150),(240,165),(226,165)],nc=(46,87,175),f=dict(k=.7,look=(-13,0))),
'arms':dict(chin=(447,423),s=.4,line=[(0,400),(385,392),(400,412),(560,350),(590,300),(900,300)],f=dict(k=.55)),
'coffee':dict(jaw=34,neck=[(366,370),(375,425),(470,425),(470,330),(385,330)],chin=(440,404),s=.385,line=[(0,375),(365,372),(385,392),(540,335),(562,300),(900,300)],f=dict(k=.8)),
'doubt':dict(jaw=44,neck=[(325,392),(352,440),(368,480),(480,490),(480,380),(360,372)],chin=(440,470),s=.462,rot=-4,line=[(0,400),(345,420),(365,445),(545,380),(585,335),(900,335)],f=dict(k=-.1)),
'iphone':dict(jaw=22,neck=[(372,362),(380,420),(470,425),(470,330),(385,330)],chin=(442,405),s=.388,rot=1,line=[(0,370),(370,365),(390,385),(540,330),(562,300),(900,300)],f=dict(k=.6)),
'look':dict(jaw=20,neck=[(368,402),(385,470),(470,480),(470,390),(385,385)],chin=(446,470),s=.455,rot=1,line=[(0,400),(365,405),(385,440),(560,410),(585,370),(900,370)],f=dict(k=.9,look=(0,10))),
'plan':dict(jaw=34,neck=[(336,362),(345,420),(440,425),(440,330),(350,330)],chin=(415,402),s=.39,line=[(0,370),(335,365),(355,385),(520,340),(540,300),(900,300)],f=dict(k=.6)),
'point':dict(jaw=50,neck=[(300,368),(318,395),(350,440),(430,440),(430,350),(310,350)],chin=(392,420),s=.408,rot=-1,line=[(0,370),(300,372),(330,400),(490,360),(500,330),(900,330)],f=dict(k=.9)),
'thumb':dict(jaw=34,neck=[(350,425),(358,480),(460,490),(460,390),(365,385)],chin=(432,463),s=.45,rot=-2,line=[(0,420),(350,425),(370,450),(545,400),(566,345),(900,345)],f=dict(k=1.05)),
}
def body(n,c):
    o=cv2.imread(f'img/isr_{n}.webp',cv2.IMREAD_UNCHANGED).astype(np.float32);h,w=o.shape[:2]
    L=c['line'];ly=np.interp(np.arange(w),[p[0] for p in L],[p[1] for p in L]);up=np.arange(h)[:,None]<ly[None,:]
    b,r=o[...,0],o[...,2];cloth=(b>r+8)&(o[...,3]>40)
    lab,_=nd.label(cloth);keep=np.unique(lab[(~up)&cloth]);sz=np.bincount(lab.ravel());keep=[k for k in keep if k and sz[k]>400]
    cloth=nd.binary_dilation(nd.binary_fill_holes(np.isin(lab,keep)),iterations=1)
    er=up&~cloth
    if c.get('kill'):er|=polym(o.shape,[c['kill']],.1)>.5
    if c.get('front'):er&=~(polym(o.shape,c['front'],.1)>.5)
    m=cv2.GaussianBlur((~er).astype(np.float32),(0,0),.7);m[~er&(m>.5)]=np.maximum(m[~er&(m>.5)],.96)
    b2=o.copy();b2[...,3]*=np.where(er,0,m);return o,b2
def specs(r):   # the reading glasses, low on the nose, held by the hand
    h,w=r.shape[:2];z=4;m=np.zeros((h*z,w*z),np.uint8);g=np.zeros_like(m)
    def lens(cx,cy,a):
        t=np.linspace(0,2*np.pi,90);x=50*np.sign(np.cos(t))*np.abs(np.cos(t))**.72;y=27*np.sign(np.sin(t))*np.abs(np.sin(t))**.72
        q=np.radians(a);return (np.stack([cx+x*np.cos(q)-y*np.sin(q),cy+x*np.sin(q)+y*np.cos(q)],1)*z).astype(np.int32)
    A=LENS
    for cx,cy in A['c']:
        L=lens(cx,cy,A['a']);cv2.fillPoly(g,[L],255);cv2.polylines(m,[L],True,255,int(5*z))
    for a,b,t in A['l']:cv2.line(m,(int(a[0]*z),int(a[1]*z)),(int(b[0]*z),int(b[1]*z)),255,int(t*z),cv2.LINE_AA)
    m=cv2.resize(m,(w,h),interpolation=cv2.INTER_AREA).astype(np.float32)/255;g=cv2.resize(g,(w,h),interpolation=cv2.INTER_AREA).astype(np.float32)/255
    sh=cv2.GaussianBlur(np.roll(m,5,0),(0,0),3)*.35*(r[...,3]/255)
    o=r.copy();o[...,:3]*=(1-sh[...,None]);o[...,:3]=o[...,:3]*(1-.10*g[...,None])+.10*g[...,None]*255*(r[...,3:]/255)
    t=np.zeros_like(o);t[...,:3]=np.array((34,36,44))*m[...,None];t[...,3]=m*255;return over(o,t)
LENS=dict(c=[(372,352),(482,340)],a=-6,l=[((421,345),(433,344),5),((322,357),(292,352),5),((532,333),(562,300),4)])
def bust(n,f):   # a face close up, cut like the old ones: 600 x 900, rounded at the shoulders
    s=.665;r=place(f,(600,900),(286,1090*s-24),s)
    Y,X=np.mgrid[0:900,0:600].astype(np.float32);e=np.clip((Y-560)/340,0,1)
    L=np.interp(Y[:,0],[0,560,690,740,800,900],[-50,-50,100,58,30,-4]);R=np.interp(Y[:,0],[0,548,549,600,680,760,900],[660,660,522,538,566,586,606])
    m=np.clip((X-L[:,None])/2,0,1)*np.clip((R[:,None]-X)/2,0,1)
    r=r*m[...,None];cv2.imwrite(f'new/isr_{n}.png',un(r));return un(r)
def make(n):
    if n.startswith('face_'):return cv2.imread(f'img/isr_{n}.webp',-1),bust(n,dict(face_laugh=O.laugh,face_wink=O.wink,face_wow=O.wow)[n]())
    c=P[n];o,b=body(n,c);h,w=o.shape[:2]
    fk=dict(c.get('f',{}));j=c.get('jaw',0)
    if j:fk['extra']=fk.get('extra',[])+[(575,930,-j,j*.45,(60,110)),(650,1040,-j*.5,j*.3,(60,60))]
    fk['nk']=c.get('nk',True)
    hd=c['draw']() if c.get('draw') else F.head(**fk);u=pm(b)
    if c.get('neck'):   # what the smaller beard uncovers between the jaw and the collar: the neck, in its shadow
        for pts,col in (c['neck'] if isinstance(c['neck'][0][0],(list,)) else [(c['neck'],c.get('nc',(196,150,122)))]):
            m=polym(o.shape,[pts],1.);t=np.zeros_like(u);t[...,:3]=np.array(col)*m[...,None];t[...,3]=m*255;u=over(t,u)
    q=place(hd,(w,h),c['chin'],c['s'],c.get('rot',0),c.get('mir',False))
    if c.get('hide'):q=q*(1-polym(o.shape,[c['hide']],1.2))[...,None]
    if c.get('neck'):
        z=c['s']/.4;al=u[...,3]/255.;sk=(np.clip((u[...,2]-u[...,0]-30)/40,0,1)*al).astype(np.float32);ps=c['neck'] if isinstance(c['neck'][0][0],list) else [(c['neck'],0)]
        reg=cv2.GaussianBlur(cv2.dilate(polym(o.shape,[p for p,_ in ps],.1),np.ones((int(25*z)|1,)*2)),(0,0),5*z)*sk*(np.arange(h)[:,None]>c['chin'][1]-130*z)
        bl=cv2.GaussianBlur(u[...,:3]*sk[...,None],(0,0),11*z)/np.maximum(cv2.GaussianBlur(sk,(0,0),11*z),.02)[...,None]
        u[...,:3]=u[...,:3]*(1-reg[...,None])+bl*al[...,None]*reg[...,None]
    k=c['s']/.4;sd=cv2.GaussianBlur(np.roll(q[...,3],int(16*k),0),(0,0),9*k)/255.;sk=np.clip((u[...,2]-u[...,0]-20)/40,0,1);u[...,:3]*=(1-.42*sd*sk)[...,None]
    r=over(u,q)
    if c.get('front'):
        t=o.copy();t[...,3]*=polym(o.shape,c['front']);r=over(r,pm(t))
    if c.get('post')=='specs':r=specs(r)
    x=un(r);cv2.imwrite(f'new/isr_{n}.png',x);return o.astype('uint8'),x
if __name__=='__main__':
    ns=sys.argv[2:] or list(P);v=[]
    for n in ns:
        a,x=make(n);z=560/(900 if n.startswith('face_') else 620 if a.shape[1]>600 else 330)
        H=900 if n.startswith('face_') else 620 if a.shape[1]>600 else 330
        v.append(np.hstack([cv2.resize(F.flat(q.astype(np.float32))[:H,:min(a.shape[1],860)],None,fx=z*.9,fy=z*.9,interpolation=cv2.INTER_AREA if z<1 else cv2.INTER_CUBIC) for q in (a,x)]))
    W=max(q.shape[1] for q in v);v=[cv2.copyMakeBorder(q,0,8,0,W-q.shape[1]+8,cv2.BORDER_CONSTANT,value=(255,255,255)) for q in v]
    hh=max(q.shape[0] for q in v);v=[cv2.copyMakeBorder(q,0,hh-q.shape[0],0,0,cv2.BORDER_CONSTANT,value=(255,255,255)) for q in v]
    if len(v)%2:v.append(np.full_like(v[0],255))
    cv2.imwrite(sys.argv[1],np.vstack([np.hstack(v[i:i+2]) for i in range(0,len(v),2)]))
