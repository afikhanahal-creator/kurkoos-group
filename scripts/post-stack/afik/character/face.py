# Israel's drawn head and its expressions. Run from one folder that holds:
#   head.png              the head of Canva MAHfd93MZfk at 1588 x 1590, no background
#   img/isr_<pose>.webp   the bodies: the pictures of images.json as they were before 2.1.2027 (git show c46853b3:public/engine/studio/stack/images.json)
#   new/                  where build.py puts the result; upload it to Cloudinary and put the new addresses in images.json
# python: opencv-python-headless, numpy, scipy.   python build.py sheet.jpg arms coffee ...
# the new head, its expressions
import cv2,numpy as np
H=cv2.imread('head.png',cv2.IMREAD_UNCHANGED).astype(np.float32)
h,w=H.shape[:2]; Y,X=np.mgrid[0:h,0:w].astype(np.float32)
def warp(im,pts):
    mx,my=X.copy(),Y.copy()
    for cx,cy,dx,dy,s in pts:
        sx,sy=(s if isinstance(s,tuple) else (s,s))
        g=np.exp(-((X-cx)**2/(2*sx*sx)+(Y-cy)**2/(2*sy*sy)));mx-=dx*g;my-=dy*g
    a=im[...,3:]/255.;p=im.copy();p[...,:3]*=a
    o=cv2.remap(p,mx,my,cv2.INTER_CUBIC,borderMode=cv2.BORDER_CONSTANT)
    A=np.clip(o[...,3:],0,255);o[...,:3]=np.where(A>1,o[...,:3]/np.maximum(A/255.,.01),0);o[...,3:]=A
    return o.clip(0,255)
def zoom(im,k,yk=None):   # the eyes larger (k=.1 is a tenth), each around its own centre
    yk=k if yk is None else yk;mx,my=X.copy(),Y.copy()
    for cx,cy in ((630,568),(895,555)):
        g=np.exp(-(((X-cx)/78)**2+((Y-cy)/52)**2)**1.3);mx-=(X-cx)*g*k/(1+k);my-=(Y-cy)*g*yk/(1+yk)
    p=im.copy();p[...,:3]*=p[...,3:]/255.;o=cv2.remap(p,mx,my,cv2.INTER_CUBIC);A=np.clip(o[...,3:],0,255)
    o[...,:3]=np.where(A>1,o[...,:3]/np.maximum(A/255.,.01),0);o[...,3:]=A;return o.clip(0,255)
def smooth(im,cx,cy,rx,ry,k=1.,s=26):
    g=np.exp(-(((X-cx)/rx)**2+((Y-cy)/ry)**2)**2)[...,None]*k
    b=cv2.GaussianBlur(im[...,:3],(0,0),s);o=im.copy();o[...,:3]=im[...,:3]*(1-g)+b*g;return o
# the frown goes: creases between the brows softened, brows a little up and apart
relax=[(690,520,-10,-20,(38,30)),(805,505,10,-20,(38,30)),(610,510,0,-10,(60,34)),(930,490,0,-10,(70,34))]
E_BIG=[]  # eyes a touch bigger: an animated look
def eyes(k):
    p=[]
    for cx,cy in ((630,568),(895,555)):
        for ax,ay in ((0,-1),(0,1)): p.append((cx,cy+ay*26,0,ay*k,(62,16)))
    return p
smile=lambda k:[(652,893,-20*k,-34*k,(34,30)),(902,880,20*k,-34*k,(34,30)),(775,915,0,8*k,(50,24)),(600,760,-4*k,-20*k,(60,55)),(960,750,4*k,-20*k,(70,60)),(630,612,0,-9*k,(60,18)),(895,600,0,-9*k,(60,18))]
gaze=lambda dx,dy:[(634,566,dx,dy,(20,20)),(897,553,dx,dy,(20,20))]
def warm(im,k=1.13):   # the skin as warm as the hands of the old drawings
    o=im.copy();g=im[...,:3].mean(2,keepdims=True);sk=np.clip((im[...,2:3]-im[...,0:1]-25)/50,0,1)
    o[...,:3]=(g+(im[...,:3]-g)*(1+(k-1)*sk)).clip(0,255);return o
def face(k=1.,look=(0,0),big=.13,extra=[]):
    im=smooth(warm(H),700,470,16,70,.85);im=smooth(im,778,465,16,70,.85);im=smooth(im,742,535,46,16,.6,18)
    return warp(zoom(im,big*(.7 if big<.2 else 1.25),big),relax+smile(k)+gaze(*look)+extra)
# what belongs to the head: everything but the clothes, and a neck down to the collar
poly=np.array([[440,-5],[1240,-5],[1240,640],[1180,780],[1112,770],[1098,870],[1060,930],[1000,985],[930,1030],[880,1075],[800,1098],[735,1092],[660,1085],[600,1050],[560,1000],[490,900],[470,720],[440,640]],np.int32)
poly2=np.array([[440,-5],[1240,-5],[1240,640],[1180,780],[1104,764],[1096,810],[1078,860],[1044,910],[1000,958],[950,1005],[880,1055],[800,1094],[735,1092],[660,1085],[600,1050],[560,1000],[490,900],[470,720],[440,640]],np.int32)
def mask(neck=True):
    m=np.zeros((h,w),np.uint8);cv2.fillPoly(m,[poly if neck else poly2],255);return cv2.GaussianBlur(m,(0,0),3).astype(np.float32)/255
def head(nk=True,**k):
    f=face(**k);cl=((f[...,0]>f[...,2]+4)&(X<800)&(Y>940)).astype(np.float32);cl=cv2.GaussianBlur(cv2.dilate(cl,np.ones((7,7))),(0,0),2)
    f[...,3]*=mask(nk)*(1-np.clip(cl,0,1));return f
def flat(im,bg=(230,214,207)):
    a=im[...,3:]/255.;return (im[...,:3]*a+np.array(bg)*(1-a)).clip(0,255).astype('uint8')
if __name__=='__main__':
    v=[flat(H)]+[flat(face(**k)) for k in (dict(k=.6),dict(k=1.2),dict(k=1.,look=(0,9)),dict(k=.3,look=(-14,-4)))]+[flat(head(k=1))]
    v=[cv2.resize(x[:1150,400:1260],(430,575),interpolation=cv2.INTER_AREA) for x in v]
    cv2.imwrite('faces.jpg',np.vstack([np.hstack(v[:3]),np.hstack(v[3:])]))
