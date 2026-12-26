"""SAM 2.1 video propagation with local weights and the Transformers video session."""
import os
os.environ.update(HF_HUB_OFFLINE='1', TRANSFORMERS_OFFLINE='1', HF_HUB_DISABLE_TELEMETRY='1')
import base64, io, json, sys
from pathlib import Path
import numpy as np
from PIL import Image
import torch
from transformers.models.sam2_video.modeling_sam2_video import Sam2VideoInferenceSession, Sam2VideoModel

folder = Path(__file__).resolve().parent/'sam-model'

def decode(value):
    with Image.open(io.BytesIO(base64.b64decode(value.split(',',1)[1], validate=True)), formats=['JPEG']) as im:
        if min(im.size)<32 or max(im.size)>640: raise ValueError('Frame dimensions')
        return im.convert('RGB')

@torch.inference_mode()
def track(data):
    frames = [decode(v) for v in data['frames']]
    w,h = frames[0].size
    if any(im.size != (w,h) for im in frames): raise ValueError('Mixed dimensions')
    device = 'cuda' if torch.cuda.is_available() else 'cpu'
    if device=='cpu': torch.set_num_threads(min(6,torch.get_num_threads()))
    model, info = Sam2VideoModel.from_pretrained(folder, local_files_only=True, use_safetensors=True, output_loading_info=True)
    if any(info[k] for k in ('missing_keys','mismatched_keys','unexpected_keys')): raise RuntimeError('Incomplete video checkpoint')
    model.eval().to(device)
    size=model.config.image_size
    cfg=json.loads((folder/'preprocessor_config.json').read_bytes())
    mean,std=torch.tensor(cfg['image_mean']),torch.tensor(cfg['image_std'])
    # Equivalent to Sam2VideoProcessor, using PIL so image-only installations need no torchvision.
    session=Sam2VideoInferenceSession(video_height=h,video_width=w,inference_device=device,
        inference_state_device=device,video_storage_device='cpu',dtype=torch.float32)
    for im in frames:
        rgb=torch.from_numpy(np.array(im.resize((size,size),Image.Resampling.BILINEAR))).float()/255
        session.add_new_frame(((rgb-mean)/std).permute(2,0,1).contiguous())
    obj=session.obj_id_to_idx(1)
    keys=sorted(set(p[0] for p in data['points']))
    masks=[None]*len(frames)
    def save(out):
        m=torch.nn.functional.interpolate(out.pred_masks.float(),(h,w),mode='bilinear',align_corners=False)[0,0]
        masks[out.frame_idx]=(torch.sigmoid(m*2)*255).round().byte().cpu().numpy()
    for k in keys:
        pts=[p for p in data['points'] if p[0]==k]
        session.add_point_inputs(obj,k,{'point_coords':torch.tensor([[[[x*size,y*size] for _,x,y,_ in pts]]],dtype=torch.float32),
            'point_labels':torch.tensor([[[label for *_,label in pts]]],dtype=torch.int64)})
        session.obj_with_new_inputs=[1]
        save(model(session,frame_idx=k))
    # Run from each correction towards its nearest unmarked neighbours in both directions.
    for i,k in enumerate(keys):
        start=0 if i==0 else (keys[i-1]+k)//2+1
        end=len(frames)-1 if i+1==len(keys) else (keys[i+1]+k)//2
        for reverse,count in ((True,k-start),(False,end-k)):
            if count:
                for out in model.propagate_in_video_iterator(session,start_frame_idx=k,max_frame_num_to_track=count,reverse=reverse):
                    if out.frame_idx!=k: save(out)
    if not all((masks[k]>127).sum()>=16 for k in keys):raise ValueError('Empty selection')
    for k,x,y,label in data['points']:
        if (masks[k][min(h-1,int(y*h)),min(w-1,int(x*w))]>127)!=bool(label):
            raise ValueError('Ambiguous key frame selection')
    buf=io.BytesIO()
    Image.fromarray(np.concatenate(masks,axis=0)).save(buf,'PNG')
    print('SAM 2.1 video',device,len(frames),keys,'peak MiB',torch.cuda.max_memory_allocated()//2**20 if device=='cuda' else 0,file=sys.stderr)
    return buf.getvalue()

if __name__=='__main__':
    sys.stdout.buffer.write(track(json.load(sys.stdin.buffer)))
