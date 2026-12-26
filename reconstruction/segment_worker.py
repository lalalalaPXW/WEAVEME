"""Isolated SAM 2.1 image worker. Accept only the local studio's padded square PNG."""
import os
os.environ.update(HF_HUB_OFFLINE='1', TRANSFORMERS_OFFLINE='1')
import sys, json, io, base64
from pathlib import Path
import torch
import numpy as np
from PIL import Image
from transformers import Sam2Model, Sam2Config

folder=Path(__file__).resolve().parent/'sam-model'

@torch.inference_mode()
def predict(data):
    points=data['points']
    with Image.open(io.BytesIO(base64.b64decode(data['image'].split(',',1)[1],validate=True)),formats=['PNG']) as src:
        if src.size!=(960,960):raise ValueError('Expected 960 square')
        image=src.convert('RGBA')
    rgb=Image.new('RGB',image.size,(235,235,235))
    rgb.paste(image,mask=image.getchannel('A'))
    device='cuda' if torch.cuda.is_available() else 'cpu'
    config=json.loads((folder/'preprocessor_config.json').read_bytes())
    # Use only the image subnetwork of Meta's video checkpoint.
    cfg=Sam2Config.from_dict(json.loads((folder/'config.json').read_bytes()))
    model,info=Sam2Model.from_pretrained(folder,config=cfg,local_files_only=True,use_safetensors=True,output_loading_info=True)
    if info['missing_keys'] or info['mismatched_keys']:raise RuntimeError('Incomplete checkpoint')
    model.eval().to(device)
    image_tensor=torch.from_numpy(np.array(rgb.resize((1024,1024),Image.Resampling.BILINEAR))).float()/255
    norm=(image_tensor-torch.tensor(config['image_mean']))/torch.tensor(config['image_std'])
    prompts=torch.tensor([[[[x*1024/960,y*1024/960] for x,y,_ in points]]],device=device)
    labels=torch.tensor([[[k for _,_,k in points]]],device=device)
    out=model(pixel_values=norm.permute(2,0,1)[None].to(device),input_points=prompts,input_labels=labels,multimask_output=True)
    masks=torch.nn.functional.interpolate(out.pred_masks[0].float(),(960,960),mode='bilinear',align_corners=False)[0]
    quality=out.iou_scores[0,0].float().clone()
    for x,y,k in points:quality-=((masks[:,y,x]>0)!=bool(k)).float()
    # Keep SAM's candidate masks, best point agreement first. The opt-in
    # response packs grayscale tiles horizontally, preserving legacy PNGs.
    candidates=[]
    for index in quality.argsort(descending=True):
        mask=(torch.sigmoid(masks[index]*2)*255).round().byte().cpu().numpy()
        mask=np.minimum(mask,np.asarray(image.getchannel('A')))
        fg=mask>127
        if fg.sum()<64:continue
        if any((fg^(other>127)).sum()<64 for other in candidates):continue
        candidates.append(mask)
        if not data.get('alternatives'):break
    if not candidates:raise ValueError('Empty selection')
    mask=np.concatenate(candidates,axis=1)
    buf=io.BytesIO()
    Image.fromarray(mask).save(buf,'PNG')
    print('SAM 2.1 image',device,file=sys.stderr)
    return buf.getvalue()

if __name__=='__main__':
    sys.stdout.buffer.write(predict(json.load(sys.stdin.buffer)))
