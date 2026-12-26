from pathlib import Path
import io, json, struct, sys
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / 'lib'))
import numpy as np
import onnxruntime as ort
from PIL import Image
from skimage.measure import marching_cubes
from scipy.ndimage import binary_dilation, maximum_filter, gaussian_filter, distance_transform_edt
from scipy.sparse import coo_matrix

def session(name):
    options = ort.SessionOptions()
    options.intra_op_num_threads = 4
    options.inter_op_num_threads = 1
    options.log_severity_level = 3
    return ort.InferenceSession(str(ROOT / 'models' / (name + '.verified.onnx')), options, providers=['CPUExecutionProvider'])

def preprocess(data):
    im = Image.open(io.BytesIO(data))
    if im.width * im.height > 16777216:
        raise ValueError('Image too large')
    im = im.convert('RGBA')
    bbox = im.getchannel('A').point(lambda v: 255 if v > 80 else 0).getbbox()
    if not bbox:
        raise ValueError('Empty mask')
    im = im.crop(bbox)
    im.thumbnail((435,435), Image.Resampling.LANCZOS)
    bg = Image.new('RGB',(512,512),(128,128,128))
    bg.paste(im,((512-im.width)//2,(512-im.height)//2),im)
    return np.ascontiguousarray(np.asarray(bg,dtype=np.float32).transpose(2,0,1)[None]/255)

def register(vertices, faces, rgb, data):
    # Match the foreground and the low-frequency colour across candidate azimuths.
    # Camera orientation is inferred; nothing behind the visible surface is measured.
    im=Image.open(io.BytesIO(data)).convert('RGBA')
    im=im.crop(im.getchannel('A').point(lambda v: 255 if v>80 else 0).getbbox())
    side=112
    thumb=np.asarray(im.resize((side,side),Image.Resampling.LANCZOS))
    mask=thumb[:,:,3]>100
    target=thumb[:,:,:3].astype(np.float32)/255
    best=None
    for angle in np.arange(24)*np.pi/12:
        a,b=np.cos(angle),np.sin(angle)
        xyz=vertices@np.array([[a,0,b],[b,0,-a],[0,1,0]],np.float32)
        size=np.ptp(xyz,axis=0)
        uv=(xyz[:,:2]-xyz[:,:2].min(0))/np.maximum(size[:2],1e-6)
        uv[:,1]=1-uv[:,1]
        x,y=np.rint(uv*(side-1)).astype(int).T
        depth=np.full((side,side),-9,dtype=np.float32)
        np.maximum.at(depth,(y,x),xyz[:,2])
        top=maximum_filter(depth,size=5)
        visible=xyz[:,2]>=top[y,x]-.045
        match=visible&mask[y,x]
        cover=binary_dilation(depth>-8,iterations=2)
        iou=np.count_nonzero(cover&mask)/max(1,np.count_nonzero(cover|mask))
        aspect=abs(np.log(max(.01,size[0]/max(.001,size[1]))*im.height/im.width))
        error=np.mean(abs(target[y[match],x[match]]-rgb[match])) if match.any() else 1
        score=iou-.24*aspect-.8*error
        if best is None or score>best[0]:best=(score,xyz,uv,match)
    _,xyz,uv,match=best
    mapped=match[faces].all(axis=1)
    # Project only front-facing, observed triangles. Unseen triangles retain model colors.
    a,b,c=xyz[faces].transpose(1,0,2)
    facing=np.cross(b-a,c-a)[:,2]
    if np.sum(facing[mapped])<0:
        faces=faces[:,::-1]
        facing=-facing
    mapped&=facing>0
    im.thumbnail((1024,1024),Image.Resampling.LANCZOS)
    buf=io.BytesIO()
    im.convert('RGB').save(buf,'PNG')
    return xyz,faces[~mapped],faces[mapped],uv,buf.getvalue()

def weave_detail(data):
    # Use only local, high-frequency detail from an opaque interior swatch.
    im=Image.open(io.BytesIO(data)).convert('RGBA')
    im.thumbnail((960,960))
    img=np.asarray(im)
    d=distance_transform_edt(np.pad(img[:,:,3]>220,1))[1:-1,1:-1]
    y,x=np.unravel_index(d.argmax(),d.shape)
    radius=min(90,int(d[y,x]*.65))
    if radius<10:return None
    sample=img[y-radius:y+radius,x-radius:x+radius,:3].mean(2)
    detail=(sample-gaussian_filter(sample,5))/np.maximum(gaussian_filter(sample,5),45)
    tile=np.clip(208+detail*205,118,255).astype('uint8')
    tile=np.concatenate((tile,tile[:,::-1]),axis=1)
    tile=np.concatenate((tile,tile[::-1]),axis=0)
    buf=io.BytesIO()
    Image.fromarray(tile).convert('RGB').save(buf,'PNG')
    return buf.getvalue()

def pack(vertices, triangles, colors,front=None,uv=None,photo=None,detail=None,metal=False):
    vertices = np.ascontiguousarray(vertices,dtype='<f4')
    triangles = np.ascontiguousarray(triangles,dtype='<u4')
    colors = np.ascontiguousarray(np.clip(colors,0,1),dtype='<f4')
    if not np.isfinite(vertices).all() or not np.isfinite(colors).all():
        raise ValueError('Invalid model')
    arrays=[vertices,colors,triangles]
    raw=b''.join(v.tobytes() for v in arrays)
    hdr={'asset':{'version':'2.0','generator':'WEAVEME / inferred geometry'},'scene':0,'scenes':[{'nodes':[0]}],
         'nodes':[{'mesh':0}], 'buffers':[{'byteLength':len(raw)}],
         'bufferViews':[{'buffer':0,'byteOffset':sum(a.nbytes for a in arrays[:i]),'byteLength':v.nbytes,'target':34963 if i==2 else 34962} for i,v in enumerate(arrays)],
         'accessors':[{'bufferView':0,'componentType':5126,'count':len(vertices),'type':'VEC3','min':vertices.min(0).tolist(),'max':vertices.max(0).tolist()},
                      {'bufferView':1,'componentType':5126,'count':len(colors),'type':'VEC3'},
                      {'bufferView':2,'componentType':5125,'count':triangles.size,'type':'SCALAR'}],
         'materials':[{'doubleSided':True,'pbrMetallicRoughness':{'metallicFactor':0.03,'roughnessFactor':0.68}}],
         'meshes':[{'primitives':[{'attributes':{'POSITION':0,'COLOR_0':1},'indices':2,'material':0}]}]}
    if front is not None and front.size:
        texcoords=uv.astype('<f4').tobytes()
        indices=front.astype('<u4').tobytes()
        for blob in (texcoords,indices,photo):
            hdr['bufferViews'].append({'buffer':0,'byteOffset':len(raw),'byteLength':len(blob)})
            raw+=blob+b'\x00'*(-len(blob)%4)
        hdr['buffers'][0]['byteLength']=len(raw)
        hdr['accessors']+= [{'bufferView':3,'componentType':5126,'count':len(vertices),'type':'VEC2'},
                             {'bufferView':4,'componentType':5125,'count':front.size,'type':'SCALAR'}]
        hdr['images']=[{'bufferView':5,'mimeType':'image/png'}]
        hdr['textures']=[{'source':0,'sampler':0}]
        hdr['samplers']=[{'wrapS':33071,'wrapT':33071}]
        hdr['materials'].append({'doubleSided':True,'pbrMetallicRoughness':{'baseColorTexture':{'index':0},'roughnessFactor':.68,'metallicFactor':.03}})
        hdr['meshes'][0]['primitives'].append({'attributes':{'POSITION':0,'TEXCOORD_0':3},'indices':4,'material':1})
    def attribute(values,kind):
        blob=np.ascontiguousarray(values,dtype='<f4').tobytes()
        hdr['bufferViews'].append({'buffer':0,'byteOffset':sum(len(t) for t in chunks),'byteLength':len(blob),'target':34962})
        hdr['accessors'].append({'bufferView':len(hdr['bufferViews'])-1,'componentType':5126,'count':len(values),'type':kind})
        chunks.append(blob)
        return len(hdr['accessors'])-1
    chunks=[raw]
    faces=np.vstack((triangles,front)) if front is not None else triangles
    a,b,c=vertices[faces].transpose(1,0,2)
    face_normals=np.cross(b-a,c-a)
    normals=np.zeros_like(vertices)
    for column in faces.T:np.add.at(normals,column,face_normals)
    normals/=np.maximum(np.linalg.norm(normals,axis=1,keepdims=True),1.e-9)
    normal_index=attribute(normals,'VEC3')
    for primitive in hdr['meshes'][0]['primitives']:primitive['attributes']['NORMAL']=normal_index
    if detail:
        st=vertices[:,:2].copy()
        st[:,0]+=.45*vertices[:,2]
        st[:,1]+=.37*vertices[:,2]
        hdr['meshes'][0]['primitives'][0]['attributes']['TEXCOORD_0']=attribute(st*2.6,'VEC2')
        hdr['bufferViews'].append({'buffer':0,'byteOffset':sum(len(t) for t in chunks),'byteLength':len(detail)})
        hdr.setdefault('images',[]).append({'bufferView':len(hdr['bufferViews'])-1,'mimeType':'image/png'})
        hdr.setdefault('textures',[]).append({'source':len(hdr['images'])-1})
        hdr['materials'][0]['pbrMetallicRoughness']['baseColorTexture']={'index':len(hdr['textures'])-1}
        chunks.append(detail+b'\x00'*(-len(detail)%4))
    if metal:
        for i,m in enumerate(hdr['materials']):
            m['pbrMetallicRoughness'].update(metallicFactor=.78 if i==0 else .36,roughnessFactor=.29)
    raw=b''.join(chunks)
    hdr['buffers'][0]['byteLength']=len(raw)
    meta=json.dumps(hdr,separators=(',',':')).encode()
    meta+=b' '*(-len(meta)%4)
    return struct.pack('<4sIIII',b'glTF',2,28+len(meta)+len(raw),len(meta),0x4e4f534a)+meta+struct.pack('<II',len(raw),0x004e4942)+raw

def reconstruct(data,n=112,metal=False):
    tokens=session('encoder').run(None,{'image':preprocess(data)})[0]
    planes=session('backbone').run(None,{'image_tokens':np.ascontiguousarray(tokens.transpose(0,2,1))})[0][0]
    decoder=session('decoder')
    def query(points,index):
        result=[]
        for i in range(0,len(points),8192):
            batch=np.ascontiguousarray(points[i:i+8192],dtype=np.float32)
            result.append(decoder.run(None,{'triplane':planes,'points':batch})[index])
        return np.concatenate(result)
    axis=np.linspace(-.87,.87,n,dtype=np.float32)
    samples=np.stack(np.meshgrid(axis,axis,axis,indexing='ij'),axis=-1).reshape(-1,3)
    field=query(samples,0).reshape(n,n,n)
    field[[0,-1],:,:]=0
    field[:,[0,-1],:]=0
    field[:,:,[0,-1]]=0
    if not np.isfinite(field).all() or field.max()<=25:
        raise ValueError('No recoverable surface')
    field=gaussian_filter(np.log1p(np.maximum(field,0)),.54)
    v,f,_,_=marching_cubes(field,level=np.log1p(25.),allow_degenerate=False)
    edges=np.concatenate((f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]))
    adj=coo_matrix((np.ones(len(edges),np.float32),edges.T),shape=(len(v),len(v))).tocsr()
    adj=adj+adj.T
    deg=np.maximum(adj.sum(1).A,1)
    for step in [.52,-.48]*5:
        v+=step*((adj@v)/deg-v)
    v=v*(1.74/(n-1))-.87
    rgb=np.clip(query(v,1),0,1)
    for i in range(4):rgb=.42*rgb+.58*((adj@rgb)/deg)
    source=np.asarray(Image.open(io.BytesIO(data)).convert('RGBA'))
    valid=source[source[:,:,3]>210,:3]/255
    if len(valid):
        tint=np.median(valid,axis=0)
        rgb=np.clip(rgb*.63+.37*tint,0,1)
        if np.std(tint)<.04:rgb=.22*rgb+.78*rgb.mean(1,keepdims=True)
    colors=np.where(rgb<=.04045,rgb/12.92,((rgb+.055)/1.055)**2.4)
    if not metal:colors*=1.45
    xyz,back,front,uv,photo=register(v,f,rgb,data)
    return pack(xyz,back,colors,front,uv,photo,None if metal else weave_detail(data),metal)

if __name__=='__main__':
    src=Path(sys.argv[1])
    target=Path(sys.argv[2])
    output=reconstruct(src.read_bytes())
    with target.open('xb') as out:out.write(output)
