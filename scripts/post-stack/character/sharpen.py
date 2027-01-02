# python sharpen.py <pose>...: lib/sh_c_<pose>.webp, a pose that was enlarged from a small picture, becomes up/<pose>.png, 1.5 times larger and sharp. .34 is how far it is shrunk first, to the size it was drawn in
import sys,os; from sr import *
from PIL import ImageFilter
net.opt.num_threads=1
def bleed(i):
    a=np.asarray(i).astype(np.float32); m=(a[...,3:]>200).astype(np.float32); c=a[...,:3]*m; 
    for r in (3,6,12,24,48,96):
        k=Image.fromarray((m[...,0]*255).astype('uint8')).filter(ImageFilter.BoxBlur(r)); w=np.asarray(k).astype(np.float32)[...,None]/255
        b=np.stack([np.asarray(Image.fromarray(c[...,j]).filter(ImageFilter.BoxBlur(r))) if 0 else np.asarray(Image.fromarray(np.clip(c[...,j],0,255).astype('uint8')).filter(ImageFilter.BoxBlur(r))) for j in range(3)],-1).astype(np.float32)
        new=(m<.5)&(w>.02); c=np.where(new,b/np.maximum(w,.02),c); m=np.maximum(m,new.astype(np.float32))
    return Image.fromarray(np.where(m>.5,c,120).clip(0,255).astype('uint8'))
for k in sys.argv[1:]:
    i=Image.open(f'lib/sh_c_{k}.webp').convert('RGBA'); f=.5 if k[0]=='q' else .34; W,H=i.size; rgb=bleed(i).resize((round(W*f),round(H*f)),Image.LANCZOS); o=sr(rgb).resize((round(W*1.5),round(H*1.5)),Image.LANCZOS)
    al=i.getchannel('A').filter(ImageFilter.GaussianBlur(1.6)).resize(o.size,Image.BICUBIC); al=al.point(lambda v:max(0,min(255,int((v-140)*3.2+110)))); o.putalpha(al); o.save(f'up/{k}.png'); print(k,o.size,flush=True)
