# an open mouth and closed eyes, drawn on the same face
import numpy as np,cv2
import face as F
X,Y=F.X,F.Y
def jaw(im,D,half=118,cx=777,teeth=True,smile=0.,oval=False):
    """opens the mouth by D px along the line between the lips"""
    t=np.clip((X-cx)/half,-1.35,1.35)
    line=905-14*np.clip(t,-1,1)**2-smile*np.clip(np.abs(t),0,1)**2*30 - 6*np.clip(t,-1,1)
    sh=np.clip(1-np.abs(t)**(2.0 if oval else 2.6),0,1)**(.6 if oval else .75)
    gap=D*sh
    drop=D*.62*np.exp(-(np.clip(np.abs(X-cx)-60,0,None)/210)**2)   # the chin goes down with it
    d=Y-line
    # inverse map: under the gap the lip sits right below it, and the pull fades to the jaw's own drop
    under=d>gap
    k=np.exp(-np.clip(d-gap,0,None)/70)
    shift=np.where(under,gap*k+drop*(1-k),0.)
    # below the jaw (neck) nothing matters: it is cut by the mask
    up=np.where(d<0,0.,0.)
    out=cv2.remap(pre(im),X,(Y-shift-up).astype(np.float32),cv2.INTER_CUBIC,borderMode=cv2.BORDER_CONSTANT)
    out=post(out)
    inside=np.clip(d/3,0,1)*np.clip((gap-d+4)/4,0,1)*(gap>2);inside=cv2.GaussianBlur(inside.astype(np.float32),(0,0),1.1)
    g=np.maximum(gap,1);v=np.clip(d/g,0,1)
    col=np.zeros(im.shape[:2]+(3,),np.float32);col[:]=(22,18,52)
    tongue=np.exp(-((X-cx)/(half*.62))**2-((v-1.02)/.42)**2);col+=tongue[...,None]*(np.array([70,62,150])-np.array([22,18,52]))
    if teeth:
        h=np.minimum(.42*g,30);tt=np.clip((h*(1-.25*t*t)-d)/3,0,1)*np.clip((1-np.abs(t)*1.06)*12,0,1)
        sep=1-.07*np.exp(-((((X-cx)/21)%1-.5)/.07)**2);shade=(.72+.28*np.clip(d/12,0,1))*(1-.33*t*t)*sep
        col=col*(1-tt[...,None])+np.array([204,219,227])*shade[...,None]*tt[...,None]
    out[...,:3]=out[...,:3]*(1-inside[...,None])+col*inside[...,None]
    return out
def pre(im):
    p=im.copy();p[...,:3]*=p[...,3:]/255.;return p
def post(o):
    A=np.clip(o[...,3:],0,255);o=o.copy();o[...,:3]=np.where(A>1,o[...,:3]/np.maximum(A/255.,.01),0).clip(0,255);o[...,3:]=A;return o
def shut(im,which='LR',arc=10):
    """closes an eye: the upper lid comes down over it, a dark line of lashes where it lands"""
    o=im.copy()
    for s,(cx,cy,hw) in dict(L=(630,568,66),R=(893,556,72)).items():
        if s not in which:continue
        t=np.clip((X-cx)/hw,-1,1);w=np.clip(1-np.abs(X-cx)/(hw+4),0,1)**.35
        land=cy+12-arc*(1-t*t)*-1.0+ (0)   # where the lids meet, curved down; smiling eyes curve up
        land=cy+10-arc*(1-t*t)+4
        top=cy-34*(1-t*t)**.5-4      # the crease of the open lid
        bot=cy+30*(1-t*t)**.5
        # lid skin stretched from a strip above the eye
        a=top-20
        v=np.clip((Y-a)/np.maximum(land-a,1),0,1);srcY=a+v*(top-a)*.92
        m1=((Y>a)&(Y<land)).astype(np.float32)*w
        # the lower lid raised to the line, from the strip under the eye
        c=bot+34;v2=np.clip((c-Y)/np.maximum(c-land,1),0,1);srcY2=c-v2*(c-bot)*.9
        m2=((Y>=land)&(Y<c)).astype(np.float32)*w
        A=cv2.remap(o,X,srcY.astype(np.float32),cv2.INTER_LINEAR);B=cv2.remap(o,X,srcY2.astype(np.float32),cv2.INTER_LINEAR)
        m1=cv2.GaussianBlur(m1,(0,0),2)[...,None];m2=cv2.GaussianBlur(m2,(0,0),2)[...,None]
        o[...,:3]=o[...,:3]*(1-m1)+A[...,:3]*m1;o[...,:3]=o[...,:3]*(1-m2)+B[...,:3]*m2
        ln=np.exp(-((Y-land)/3.6)**2)*np.clip(1-np.abs(X-cx)/(hw+2),0,1)**.5
        sh=np.exp(-((Y-land+9)/12)**2)*w*.28
        o[...,:3]=o[...,:3]*(1-sh[...,None])
        o[...,:3]=o[...,:3]*(1-.88*ln[...,None])+np.array([28,34,48])*.88*ln[...,None]
    return o
def laugh(eyes=True):
    f=F.face(k=1.5,big=0);f=jaw(f,62,half=132,smile=1.5)
    return shut(f) if eyes else f
def wink():
    f=F.face(k=1.15);return shut(f,'L')
def wow():
    f=F.face(k=.15,big=.16,extra=[(610,488,0,-20,(85,24)),(930,466,0,-20,(90,24)),(630,400,0,-18,(90,60)),(910,390,0,-18,(90,60))])
    return jaw(f,84,half=84,oval=True,teeth=True)
if __name__=='__main__':
    v=[cv2.resize(F.flat(x)[:1250,400:1260],(560,814),interpolation=cv2.INTER_AREA) for x in (laugh(),wink(),wow())]
    cv2.imwrite('open.jpg',np.hstack(v))
