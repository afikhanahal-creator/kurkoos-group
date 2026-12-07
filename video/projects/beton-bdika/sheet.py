import sys,glob
from PIL import Image
d=sys.argv[1]; fs=sorted(glob.glob(d+'/t*.jpg'),key=lambda f:float(f.rsplit('/t',1)[1][:-4]))
for n in range(0,len(fs),5):
  ims=[Image.open(f).resize((360,640)) for f in fs[n:n+5]]
  sh=Image.new('RGB',(360*5,640),'black')
  for i,im in enumerate(ims): sh.paste(im,(360*i,0))
  sh.save(f'{d}/sheet{n//5}.jpg',quality=85)
print(len(fs))
