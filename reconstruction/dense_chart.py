"""Local DensePose foreground chart for one selected person.

Uses the public Detectron2 R50-FPN s1x parameters and architecture (Apache 2.0,
https://github.com/facebookresearch/detectron2/tree/main/projects/DensePose).
The editor provides the selected person box instead of running a proposal
detector. No Detectron2 extension, executable deserialization or model imports.
"""
from pathlib import Path
import hashlib

ROOT=Path(__file__).resolve().parent/'dense-models'
NAME='densepose-162be9.data'


def arrays(device):
    import numpy as np
    import torch
    from dense_index import INDEX
    from fetch_dense import FILES
    with (ROOT/NAME).open('rb') as stream:
        if hashlib.file_digest(stream,'sha256').hexdigest()!=FILES[NAME][2]:
            raise ValueError('DensePose data failed verification')
        # Only fixed ranges of little-endian floats are read, never object data.
        params={}
        for name,(offset,count) in INDEX.items():
            if name.startswith(('roi_heads.densepose_predictor.u_', 'roi_heads.densepose_predictor.v_')):
                continue
            stream.seek(offset)
            raw=np.fromfile(stream,dtype='<f4',count=count)
            if len(raw)!=count:raise ValueError('Truncated chart weights')
            params[name]=torch.from_numpy(raw).to(device)
        return params


def region_align(features,box):
    """Detectron2 legacy ROIAlign, stride 4, two samples per bin each axis."""
    import torch
    import torch.nn.functional as F
    x,y,r,b=box
    h,w=features.shape[2:]
    positions=(torch.arange(56,device=features.device)+.5)/56
    xs=((x+(r-x)*positions)/4+.5)*2/w-1
    ys=((y+(b-y)*positions)/4+.5)*2/h-1
    xx,yy=torch.meshgrid(xs,ys,indexing='xy')
    sampled=F.grid_sample(features,torch.stack((xx,yy),-1)[None],padding_mode='border',align_corners=False)
    return F.avg_pool2d(sampled,2)


def predict(frame, box, device='cuda'):
    import torch
    import torch.nn.functional as F
    import numpy as np
    from PIL import Image
    w,h=frame.size
    x,y,r,b=box
    if not (0<=x<r<=w and 0<=y<b<=h and min(r-x,b-y)>24):
        raise ValueError('Invalid subject bounds')
    weights=arrays(device)
    def conv(source,name,kernel,stride=1):
        weight=weights[name+'.weight'].view(-1,source.shape[1],kernel,kernel)
        return F.conv2d(source,weight,weights.get(name+'.bias'),stride,kernel//2)
    def frozen(z,name,kernel,stride=1):
        key='backbone.bottom_up.'+name
        z=conv(z,key,kernel,stride)
        norm=key+'.norm.'
        return F.batch_norm(z,weights[norm+'running_mean'],weights[norm+'running_var'],
                            weights[norm+'weight'],weights[norm+'bias'],training=False)
    def expand(z):
        return F.interpolate(z,scale_factor=2,mode='bilinear',align_corners=False)

    ratio=min(800/min(w,h),1333/max(w,h))
    W,H=round(w*ratio),round(h*ratio)
    image=frame.convert('RGB').resize((W,H),Image.Resampling.BILINEAR)
    pixel=np.array(image,dtype=np.float32)[:,:,::-1].copy()
    pixel-=[103.530,116.280,123.675]
    z=torch.from_numpy(pixel).permute(2,0,1)[None].to(device)
    z=F.pad(z,(0,-W%32,0,-H%32))
    z=F.max_pool2d(frozen(z,'stem.conv1',7,2).relu_(),3,2,1)
    lateral={}
    for level,blocks in enumerate((3,4,6,3),2):
        for j in range(blocks):
            base=f'res{level}.{j}.'
            stride=2 if j==0 and level!=2 else 1
            skip=frozen(z,base+'shortcut',1,stride) if j==0 else z
            z=frozen(z,base+'conv1',1,stride).relu_()
            z=frozen(z,base+'conv2',3).relu_()
            z=(frozen(z,base+'conv3',1)+skip).relu_()
        lateral[level]=conv(z,'backbone.fpn_lateral'+str(level),1)

    combined=None
    for level in range(5,1,-1):
        merged=lateral[level]
        if level<5:merged=merged+F.interpolate(last,scale_factor=2,mode='nearest')
        last=merged
        value=conv(merged,'backbone.fpn_output'+str(level),3)
        for i in range(max(1,level-2)):
            value=conv(value,f'roi_heads.decoder.p{level}.{2*i}',3).relu_()
            if level>2:value=expand(value)
        combined=value if combined is None else combined+value
    feature=conv(combined,'roi_heads.decoder.predictor',1)
    roi=region_align(feature,(x*W/w,y*H/h,r*W/w,b*H/h))
    for i in range(1,9):
        roi=conv(roi,'roi_heads.densepose_head.body_conv_fcn'+str(i),3).relu_()

    def classes(part):
        key='roi_heads.densepose_predictor.'+part+'_lowres'
        k=weights[key+'.weight'].view(512,-1,4,4)
        scores=F.conv_transpose2d(roi,k,weights[key+'.bias'],stride=2,padding=1)
        return F.interpolate(expand(scores),size=(b-y,r-x),mode='bilinear',align_corners=False).argmax(1)[0]
    labels=classes('index_uv')*classes('ann_index')
    result=np.zeros((h,w),dtype=np.uint8)
    result[y:b,x:r]=labels.byte().cpu().numpy()
    if (result>0).sum()<(r-x)*(b-y)*.04:
        raise ValueError('No reliable body chart')
    return result


def guidance(frame,box,device='cuda'):
    import cv2
    import numpy as np
    from PIL import Image
    ids=predict(frame,box,device)
    colors=cv2.applyColorMap((ids.astype(float)*255/24).astype('uint8'),cv2.COLORMAP_PARULA)
    gray=cv2.cvtColor(np.asarray(frame.convert('RGB')),cv2.COLOR_RGB2GRAY)
    background=np.repeat(gray[:,:,None],3,axis=2)
    mask=ids>0
    background[mask]=(.7*colors[mask,::-1]+.3*background[mask]).astype('uint8')
    return Image.fromarray(background)

