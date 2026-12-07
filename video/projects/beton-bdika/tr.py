import json,sys
from faster_whisper import WhisperModel
m=WhisperModel("ivrit-ai/whisper-large-v3-turbo-ct2",device="cpu",compute_type="int8")
import subprocess,numpy as np
a=np.frombuffer(subprocess.check_output(["ffmpeg","-v","error","-i",sys.argv[1],"-ar","16000","-ac","1","-f","f32le","-"]),np.float32)
segs,_=m.transcribe(a,language="he",word_timestamps=True,beam_size=5)
out=[]
for s in segs:
    print(round(s.start,2),round(s.end,2),s.text,flush=True)
    for w in s.words: out.append({"w":w.word.strip(),"s":round(w.start,3),"e":round(w.end,3)})
json.dump(out,open(sys.argv[2],"w"),ensure_ascii=False,indent=0)
