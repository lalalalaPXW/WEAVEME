"""Run guest mesh inference in a separate bounded-lifetime process."""
from pathlib import Path
import sys, io
sys.path.insert(0,str(Path(__file__).resolve().parent))
from engine import reconstruct
from PIL import Image
data=sys.stdin.buffer.read()
with Image.open(io.BytesIO(data)) as im:
    if im.format!='PNG' or max(im.size)>4096:raise ValueError('unsupported image')
sys.stdout.buffer.write(reconstruct(data,metal=sys.argv[1]=='1'))
