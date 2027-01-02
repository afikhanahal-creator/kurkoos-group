# Real-ESRGAN (BSD 3) on the processor, free: pip install ncnn pillow numpy; the model files are inside the wheel of realesrgan-ncnn-py on PyPI
import ncnn,numpy as np,sys,time
from PIL import Image
import os
M=os.environ['ESRGAN'] # the path of realesrgan-x4plus without .param and .bin
net=ncnn.Net(); net.opt.use_vulkan_compute=False; net.opt.num_threads=4; net.load_param(M+'.param'); net.load_model(M+'.bin')
def sr(img,tile=160,pad=12):
    a=np.asarray(img.convert('RGB')).astype(np.float32)/255; H,W=a.shape[:2]; out=np.zeros((H*4,W*4,3),np.float32); b=np.pad(a,((pad,pad),(pad,pad),(0,0)),'reflect')
    for y in range(0,H,tile):
        for x in range(0,W,tile):
            h,w=min(tile,H-y),min(tile,W-x); t=b[y:y+h+2*pad,x:x+w+2*pad].transpose(2,0,1).copy(); ex=net.create_extractor(); ex.input('data',ncnn.Mat(t).clone()); _,o=ex.extract('output'); o=np.array(o).transpose(1,2,0); out[y*4:(y+h)*4,x*4:(x+w)*4]=o[pad*4:(pad+h)*4,pad*4:(pad+w)*4]
    return Image.fromarray((out.clip(0,1)*255).round().astype('uint8'))
