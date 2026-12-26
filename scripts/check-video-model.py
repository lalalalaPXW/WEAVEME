"""Prove both temporal directions using a translated, fully clothed studio fixture."""
from pathlib import Path
from PIL import Image, ImageChops
import base64,io,json,sys,time
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'reconstruction'))
from service import track_video
def encode(im):
    f=io.BytesIO()
    im.save(f,'JPEG',quality=94)
    return 'data:image/jpeg;base64,'+base64.b64encode(f.getvalue()).decode('ascii')
im=Image.open(root/'public/photos/wear.png').convert('RGB').resize((384,480))
frames=[encode(ImageChops.offset(im,9*(i-5),0)) for i in range(12)]
data={'user_consent_upload':True,'frames':frames,'points':[[5,.5,.30,1],[5,.5,.17,0],[9,.594,.30,1]]}
t=time.monotonic()
code,png=track_video(json.dumps(data).encode())
assert code==200,code
mask=Image.open(io.BytesIO(png))
assert mask.size==(384,480*12)
def one(i):
    m=mask.crop((0,i*480,384,i*480+480)).point(lambda x: 255 if x>=128 else 0)
    return ImageChops.offset(m,9*(5-i),0)
ref=one(5)
scores=[]
for i in range(12):
    m=one(i)
    scores.append(round(ImageChops.darker(ref,m).histogram()[255]/max(1,ImageChops.lighter(ref,m).histogram()[255]),3))
print('Mask IoU, aligned to key frame',scores,'time',round(time.monotonic()-t,2))
assert ref.getpixel((192,144)) and not ref.getpixel((192,81)) and min(scores)>.7
