import glob,sys
from PIL import Image, ImageDraw
d=sys.argv[1]
fs=sorted(glob.glob(d+'/t*.jpg'),key=lambda f:float(f.rsplit('/t',1)[1][:-4]))
for n in range(0,len(fs),6):
  sh=Image.new('RGB',(300*6,533),'black')
  for i,f in enumerate(fs[n:n+6]):
    im=Image.open(f).convert('RGB'); dr=ImageDraw.Draw(im)
    for y in (250,1480): dr.line([(0,y),(1080,y)],fill=(0,255,0),width=4)
    dr.line([(80,0),(80,1920)],fill=(0,255,0),width=3); dr.line([(1000,0),(1000,1920)],fill=(0,255,0),width=3)
    sh.paste(im.resize((300,533)),(300*i,0))
  sh.save(f'{d}/safe{n//6}.jpg',quality=85)
