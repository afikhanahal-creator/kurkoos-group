# Shlomi, a pose that looks at us: the head of the approved picture (sh_c_arms) is put on the sharpened body, so it is the same face in every post (owner, 2027-01-02: "like the original")
# python head.py <pose>... writes up/<pose>_h.png. A new pose needs one line in CFG: the two eyes in pixels of up/<pose>.png, size, shift, and how far down the old head goes (None: under a helmet, only the face)
import numpy as np,sys
from PIL import Image,ImageDraw,ImageFilter
# the head of the approved picture (arms) put on a sharpened body. EYES: the two eyes and the chin in the body picture, in pixels of up/<k>.png
SRC=Image.open('lib/sh_c_arms.webp').convert('RGBA'); E0=(np.array([261,206.]),np.array([367,203.]))
JAW=[(90,0),(560,0),(560,215),(478,300),(462,318),(440,345),(405,372),(350,386),(300,384),(255,366),(215,338),(195,318),(178,300),(90,215)]
# under a helmet only the face is put: from above the eyebrows to the chin, without the hair and the ears
FACE=[(196,128),(436,122),(446,170),(448,300),(430,340),(400,362),(350,376),(300,374),(258,356),(222,330),(200,300),(192,180)]
CFG={'s1':((487,150),(567,147),.96,(0,9),330),'s5':((391,199),(491,198),1.0,(0,-6),262),'s3':((319,153),(397,155),.99,(0,9),330),'s2':((244,151),(323,146),.97,(0,9),330),'h6':((354,189),(428,184),1.0,(0,2),None),'h4':((500,187),(574,185),1.0,(0,2),None)}
def trim(b,n=7): # the light line around the cut-out goes: the edge moves in by 3 pixels. Padded first, or the border of the picture keeps its line
    from PIL import ImageOps
    b=b.copy(); a=ImageOps.expand(b.getchannel('A'),9,0).filter(ImageFilter.MinFilter(n)).filter(ImageFilter.GaussianBlur(1)); b.putalpha(a.crop((9,9,9+b.width,9+b.height))); return b
def put(k,e1,e2,z=1,d=(0,0),low=300):
    b=trim(Image.open(f'up/{k}.png').convert('RGBA')); e1,e2=np.array(e1,float),np.array(e2,float); u=E0[1]-E0[0]; v=e2-e1; s=np.hypot(*v)/np.hypot(*u)*z; r=np.arctan2(v[1],v[0])-np.arctan2(u[1],u[0]); c0=(E0[0]+E0[1])/2; c=(e1+e2)/2+np.array(d)
    R=np.array([[np.cos(r),np.sin(r)],[-np.sin(r),np.cos(r)]])/s; t=c0-R@c; A=(R[0,0],R[0,1],t[0],R[1,0],R[1,1],t[1])
    m=Image.new('L',SRC.size,0); ImageDraw.Draw(m).polygon(JAW if low else FACE,fill=255); m=m.filter(ImageFilter.GaussianBlur(3 if low else 7)); h=SRC.copy(); al=np.asarray(SRC.getchannel('A')).astype(float)*np.asarray(m)/255
    al=np.asarray(Image.fromarray(al.astype('uint8')).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1))).astype(float); h.putalpha(Image.fromarray(al.astype('uint8'))); H=h.transform(b.size,Image.AFFINE,A,Image.BICUBIC)
    if not low: from PIL import ImageChops; H.putalpha(ImageChops.multiply(H.getchannel('A'),b.getchannel('A')))
    # the old head goes: everything of the body above the line of the jaw. `low` is how far down it goes at the sides, in pixels of the head picture (the shoulders begin there)
    yy,xx=np.mgrid[0:b.height,0:b.width]; X=R[0,0]*xx+R[0,1]*yy+t[0]; Y=R[1,0]*xx+R[1,1]*yy+t[1]; e=np.clip(((low or -999)+np.where(np.abs(X-315)<118,(118-np.abs(X-315))*.0,0)-Y)*s/3+.5,0,1)
    a=np.asarray(b).copy(); a[...,3]=(a[...,3]*(1-e)).astype('uint8'); o=Image.fromarray(a); o.alpha_composite(H); return o
if __name__=='__main__':
    R=[]
    for k in sys.argv[1:]:
        o=put(k,*CFG[k]); o.save(f'up/{k}_h.png'); R.append(o)
    w=Image.new('RGB',(900*len(R),900),(16,85,114))
    for j,(k,o) in enumerate(zip(sys.argv[1:],R)):
        cx=(CFG[k][0][0]+CFG[k][1][0])//2; q=o.crop((cx-300,0,cx+300,600)).resize((900,900),3); w.paste(q,(j*900,0),q)
    w.save('X1.png')
