"""WEAVEME local interchange. Dry-run by default. Run in the installed upstream repo's Python environment."""
import argparse
import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
MODELS = ('ootd', 'instantmesh', 'matfuse', 'fabric-texture', 'fabric-print', 'trellis', 'trellis2', 'fitdit', 'idm-vton', 'magic', 'kolors')


def command(name, source, dest, weights, category, prompt):
    if name == 'magic':
        return ['inference.py', '--cloth_path', str(source/'cloth.png'), '--model_path', str(weights),
                '--output_path', str(dest), '--enable_cloth_guidance']
    if name == 'kolors':
        return ['controlnet/sample_controlNet.py', (source/'cloth.png').as_posix(), prompt, 'Canny']
    if name == 'ootd':
        return ['run_ootd.py', '--model_path', str(source/'person.png'), '--cloth_path', str(source/'cloth.png'),
                '--model_type', 'dc', '--category', str(category), '--scale', '2.0', '--sample', '1']
    if name == 'instantmesh':
        return ['run.py', 'configs/instant-mesh-large.yaml', str(source/'cutout.png'), '--no_rembg', '--export_texmap']
    if name == 'matfuse':
        return ['src/scripts/run_diffusers_inference.py', '--model_path', str(weights),
                '--image', str(source/'reference.png'), '--output_dir', str(dest)]
    if name.startswith('fabric-'):
        task = name[7:]
        return ['inference_'+task+'.py', '--'+task+'_checkpoint', str(weights),
                '--src_dir', str(dest/'samples'), '--save_dir', str(dest/'results'), '--n_samples', '1']
    return []


def reconstruct(name, weights, dest):
    # Adapted from Microsoft's TRELLIS and TRELLIS.2 public examples, MIT.
    from PIL import Image
    image = Image.open(ROOT/'cutout.png').convert('RGBA')
    if name == 'trellis':
        from trellis.pipelines import TrellisImageTo3DPipeline
        from trellis.utils import postprocessing_utils
        pipeline = TrellisImageTo3DPipeline.from_pretrained(str(weights))
        pipeline.cuda()
        assets = pipeline.run(image, seed=1)
        gs = assets['gaussian'][0]
        model = postprocessing_utils.to_glb(gs, assets['mesh'][0], simplify=.95, texture_size=1024)
        gs.save_ply(str(dest/'object.ply'))
    else:
        from trellis2.pipelines import Trellis2ImageTo3DPipeline
        import o_voxel
        pipeline = Trellis2ImageTo3DPipeline.from_pretrained(str(weights))
        pipeline.cuda()
        mesh = pipeline.run(image)[0]
        mesh.simplify(16777216)
        model = o_voxel.postprocess.to_glb(vertices=mesh.vertices, faces=mesh.faces, attr_volume=mesh.attrs,
            coords=mesh.coords, attr_layout=mesh.layout, voxel_size=mesh.voxel_size,
            aabb=[[-.5]*3, [.5]*3], decimation_target=85000, texture_size=1024,
            remesh=True, remesh_band=1, remesh_project=0, verbose=True)
    model.export(str(dest/'object.glb'))


def fitdit(weights, category, dst):
    import numpy as np
    from PIL import Image
    sys.path.insert(0, str(Path.cwd()))
    from gradio_sd3 import FitDiTGenerator
    model = FitDiTGenerator(str(weights), offload=True, with_fp16=True)
    person = str(ROOT/'person.png')
    info, pose = model.generate_mask(person, ['Upper-body','Lower-body','Dresses'][category], 0, 0, 0, 0)
    # FitDiT reads alpha rather than luminance from the first ImageEditor layer.
    alpha = np.asarray(Image.open(ROOT/'mask.png').convert('L'))
    info['layers'][0][:,:,3] = alpha
    results = model.process(person, str(ROOT/'cloth.png'), info, np.asarray(pose), 20, 2, 1, 1, '768x1024')
    results[0].save(dst/'result.png')


def aligned_inputs(person, mask):
    from PIL import Image
    if mask.size != person.size:
        raise ValueError('Mask and person dimensions differ')
    w, h = person.size
    ratio = min(768 / w, 1024 / h)
    width, height = max(1, round(w * ratio)), max(1, round(h * ratio))
    x, y = (769-width)//2, (1025-height)//2
    image = Image.new('RGB', (768,1024), 'white')
    layer = Image.new('L', image.size)
    image.paste(person.resize((width,height), Image.Resampling.LANCZOS), (x,y))
    layer.paste(mask.resize((width,height), Image.Resampling.LANCZOS), (x,y))
    return image, layer, (x,y,x+width,y+height)


def prepare(name, source, dst):
    from PIL import Image
    if name.startswith('fabric-'):
        textile = Image.open(source/'reference.png').convert('RGB').resize((256,256))
        dst.mkdir()
        textile.save(dst/'patch.png')
        return
    if name == 'trellis2':
        import numpy as np
        cutout = Image.open(source/'cutout.png').convert('RGBA')
        if cutout.getchannel('A').getextrema()[0] == 255:
            raise ValueError('Provide a cutout with a transparent background')
        if max(cutout.size) > 1024:
            scale = 1024 / max(cutout.size)
            cutout = cutout.resize(tuple(max(1, int(v*scale)) for v in cutout.size), Image.Resampling.LANCZOS)
        box = cutout.getchannel('A').point(lambda v: 255 if v>204 else 0).getbbox()
        if not box:
            raise ValueError('No visible foreground')
        x,y,right,bottom = box
        radius = (max(right-x,bottom-y)-1)//2
        if not radius:
            raise ValueError('Foreground too small')
        cx,cy = (x+right-1)/2,(y+bottom-1)/2
        crop = cutout.crop((cx-radius,cy-radius,cx+radius,cy+radius))
        rgba = np.asarray(crop, dtype=np.float32)/255
        subject = Image.fromarray((rgba[:,:,:3]*rgba[:,:,3:]*255).astype(np.uint8))
        dst.mkdir()
        subject.save(dst/'input.png')
        return
    if name == 'magic':
        import numpy as np
        image = Image.open(source/'cloth.png').resize((384,512), Image.Resampling.LANCZOS).convert('RGB')
        values = np.asarray(image,dtype=np.float32)/127.5-1
        dst.mkdir()
        image.save(dst/'input.png')
        np.save(dst/'cloth.npy', values.transpose(2,0,1)[None], allow_pickle=False)
        return
    if name not in ('ootd','fitdit','idm-vton','kolors'):
        raise ValueError('No independent preparation step for '+name)
    cloth = Image.open(source/'cloth.png').convert('RGB')
    if name == 'kolors':
        import cv2
        import numpy as np
        ratio = 1024 / max(cloth.size)
        dims = tuple(max(64, round(n * ratio / 64) * 64) for n in cloth.size)
        image = cloth.resize(dims, Image.Resampling.LANCZOS if ratio > 1 else Image.Resampling.BILINEAR)
        edge = Image.fromarray(cv2.Canny(np.asarray(image), 100, 200)).convert('RGB')
        dst.mkdir()
        image.save(dst/'input.png')
        edge.save(dst/'canny.png')
        return
    person = Image.open(source/'person.png').convert('RGB')
    mask = Image.open(source/'mask.png').convert('L')
    image, layer, box = aligned_inputs(person,mask)
    dst.mkdir()
    image.save(dst/'person.png')
    layer.save(dst/'mask.png')
    if name == 'fitdit':
        rgba = Image.new('RGBA',layer.size,'black')
        rgba.putalpha(layer)
        rgba.save(dst/'layer.png')
    if name == 'idm-vton':
        layer.point(lambda v: 255 if v else 0).save(dst/'binary.png')
    cloth, _, _ = aligned_inputs(cloth, Image.new('L',cloth.size))
    cloth.save(dst/'cloth.png')
    (dst/'frame.json').write_text(json.dumps(dict(size=person.size,crop=box)),encoding='utf8')


def restore_frame(image, box, size, dest):
    if image.size != (768,1024):
        raise ValueError('Expected 768 x 1024 result')
    image.crop(box).resize(size).save(dest)


def idm(port, prompt, dst):
    from gradio_client import Client, handle_file
    from PIL import Image
    # Supply a padded 3:4 canvas. Undo padding before local masked compositing.
    person = Image.open(ROOT/'person.png').convert('RGB')
    mask = Image.open(ROOT/'mask.png').convert('L')
    bg, layer, box = aligned_inputs(person, mask)
    bg.save(dst/'background.png')
    layer.save(dst/'layer.png')
    client = Client('http://127.0.0.1:'+str(port), verbose=False)
    editor = dict(background=handle_file(str(dst/'background.png')), layers=[handle_file(str(dst/'layer.png'))], composite=None)
    result, _ = client.predict(editor, handle_file(str(ROOT/'cloth.png')), prompt, False, False, 30, 1, api_name='/tryon')
    restore_frame(Image.open(result), box, person.size, dst/'result.png')


def prepare_all(source):
    """Prepare every applicable independent adapter. No fallback downloads, no inference."""
    import tempfile
    from PIL import Image
    fabric = (source/'reference.png').is_file()
    photos = (source/'person.png').is_file()
    if not (fabric or photos):
        raise ValueError('Missing local interchange inputs')
    report = {}
    dest = source/'prepared-all'
    if dest.exists():
        raise FileExistsError(dest)
    with tempfile.TemporaryDirectory(dir=source) as work:
        tmp = Path(work)
        def attempt(name):
            try:
                prepare(name, source, tmp/name)
                report[name] = 'prepared'
            except (ImportError, ValueError, OSError) as exc:
                import shutil
                if (tmp/name).exists(): shutil.rmtree(tmp/name)
                report[name] = 'skipped: '+type(exc).__name__
        if photos:
            kind = json.loads((source/'category.json').read_text('utf8'))['kind']
            if kind not in ('upper','lower','overall'):
                raise ValueError('Unsupported garment category')
            for name in ('ootd','fitdit','idm-vton','magic','kolors','trellis2'):
                if name == 'idm-vton' and kind != 'upper':
                    report[name]='skipped: upper only'
                else:
                    attempt(name)
        if fabric:
            for name in ('fabric-texture','fabric-print'):
                attempt(name)
            try:
                with Image.open(source/'prepared/flux.png', formats=['PNG']) as inp, Image.open(source/'prepared/flux-mask.png', formats=['PNG']) as mask:
                    if (inp.size != mask.size or any(d%16 or d>2048 for d in inp.size)):
                        raise ValueError('Invalid Flux dimensions')
                    inp.load()
                    mask.load()
                    (tmp/'flux').mkdir()
                    inp.save(tmp/'flux/input.png')
                    mask.convert('L').save(tmp/'flux/mask.png')
                report['flux']='prepared'
            except (ValueError,OSError) as exc:
                report['flux']='skipped: '+type(exc).__name__
        if 'prepared' not in report.values():
            raise ValueError('No usable model inputs')
        (tmp/'manifest.json').write_text(json.dumps({'inference':False,'inputs':report},indent=2),encoding='utf8')
        tmp.rename(dest)
    return report


def collect_all(source):
    """Validate completed upstream exports and stage the usable results in one batch.
    No inference or network. Do not execute or follow references embedded in assets.
    """
    import tempfile
    from PIL import Image
    dest = source/'reviewed'
    if dest.exists():
        raise FileExistsError(dest)
    report = {}
    def read(p):
        with Image.open(p, formats=['PNG','JPEG','WEBP']) as im:
            if max(im.size)>4096 or im.width*im.height>12_000_000:
                raise ValueError('Oversized image')
            return im.convert('RGB')

    def reframe(path, output, kind):
        person = read(source/'person.png')
        mask = read(source/'mask.png').convert('L')
        category = json.loads((source/'category.json').read_text(encoding='utf8'))['kind']
        if category not in ('upper','lower','overall') or (kind=='idm-vton' and category!='upper'):
            raise ValueError('Wrong garment category')
        if mask.size!=person.size or not mask.getbbox() or mask.getextrema()[0]==255:
            raise ValueError('Invalid mask')
        image = read(path)
        if image.size!=person.size:
            if image.size!=(768,1024):
                raise ValueError('Not an original or padded export')
            _, _, box = aligned_inputs(person, mask)
            image = image.crop(box).resize(person.size, Image.Resampling.LANCZOS)
        Image.composite(image, person, mask).save(output)

    def extension(path, output):
        canvas = read(source/'prepared/flux.png')
        mask = read(source/'prepared/flux-mask.png').convert('L')
        image = read(path)
        if canvas.size!=mask.size or image.size!=canvas.size or any(v%16 for v in canvas.size):
            raise ValueError('Wrong padded textile dimensions')
        if not mask.getbbox() or mask.getextrema()[0]==255:
            raise ValueError('Missing protected swatch or extension')
        Image.composite(image, canvas, mask).save(output)

    def object_file(path, output):
        import struct
        if not 28<=path.stat().st_size<=128*1024**2:
            raise ValueError('Invalid GLB size')
        with path.open('rb') as stream:
            magic,version,total,size,tag = struct.unpack('<4sIII4s',stream.read(20))
            if (magic!=b'glTF' or tag!=b'JSON' or version!=2 or total!=path.stat().st_size
                or not 0<size<=min(total-28,8*1024**2) or size%4):
                raise ValueError('Invalid GLB header')
            obj = json.loads(stream.read(size))
            length,tag = struct.unpack('<I4s',stream.read(8))
            if tag!=b'BIN\x00' or not length or length%4 or total!=28+size+length:
                raise ValueError('Invalid binary section')
            if not obj.get('meshes') or obj.get('asset',{}).get('version')!='2.0':
                raise ValueError('Expected a mesh')
            buffers=obj.get('buffers',[])
            if len(buffers)!=1 or not 0<buffers[0]['byteLength']<=length:
                raise ValueError('Missing embedded mesh data')
            def links(value):
                if isinstance(value,list):return any(links(item) for item in value)
                if isinstance(value,dict):return 'uri' in value or any(links(item) for item in value.values())
                return False
            if links(obj):
                raise ValueError('External resources are not supported')
            stream.seek(0)
            import shutil
            with output.open('xb') as target:
                shutil.copyfileobj(stream,target)

    with tempfile.TemporaryDirectory(dir=source) as work:
        stage = Path(work)
        for name in ('ootd','fitdit','idm-vton','kolors','trellis2','flux'):
            mesh = name=='trellis2'
            path = source/('result-'+name)/('object.glb' if mesh else 'result.png')
            if not path.is_file():
                continue
            output = stage/(name+('.glb' if mesh else '.png'))
            try:
                if not path.resolve().is_relative_to(source.resolve()):
                    raise ValueError('Result outside the export')
                if mesh:
                    object_file(path,output)
                elif name=='flux':
                    extension(path,output)
                elif name=='kolors':
                    read(path).save(output)
                else:
                    reframe(path,output,name)
                report[name]=output.name
            except (ValueError,OSError,KeyError,TypeError,AttributeError,RecursionError,Image.DecompressionBombError) as exc:
                if output.is_file():output.unlink()
                report[name]='rejected: '+type(exc).__name__
        if not any(stage.iterdir()):
            raise ValueError('No usable result: '+str(report))
        (stage/'manifest.json').write_text(json.dumps({'inference':False,'outputs':report},indent=2),encoding='utf8')
        stage.rename(dest)
    return report


def doctor():
    """List requirements visible to this Python interpreter. No service probes."""
    import platform
    from importlib.util import find_spec
    requirements = {
        'fitdit': ('torch','gradio','diffusers','transformers','onnxruntime','cv2','accelerate'),
        'idm-vton': ('gradio_client','PIL'),
        'kolors': ('torch','diffusers','transformers','cv2','accelerate'),
        'trellis2': ('torch','trellis2','o_voxel'),
        'flux': ('torch','diffusers','transformers','comfy'),
    }
    external = {
        'fitdit':'FitDiT repository, model directory, two CLIP encoders',
        'idm-vton':'configured local IDM-VTON Gradio server, upper body only',
        'kolors':'Kolors, ChatGLM and ControlNet-Canny checkpoints',
        'trellis2':'Linux, compatible CUDA GPU, TRELLIS.2 and DINOv3 weights',
        'flux':'ComfyUI, FluxInpainting extension and approved model access'
    }
    print(json.dumps({'inference':False,'os':platform.system(),'python':platform.python_version(),
        'checks':{name:{'missing':[p for p in packages if find_spec(p) is None],
                        'verify_manually':external[name]} for name,packages in requirements.items()}},indent=2))


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('model', choices=MODELS+('all',))
    cli.add_argument('--weights', type=Path)
    action = cli.add_mutually_exclusive_group()
    action.add_argument('--collect', action='store_true', help='Group finished local model outputs for review')
    action.add_argument('--doctor', action='store_true', help='Report visible Python modules and external requirements')
    action.add_argument('--prepare', action='store_true', help='Write inputs locally, no inference and no network')
    action.add_argument('--run', action='store_true', help='Execute in the currently installed upstream environment')
    cli.add_argument('--prompt', default='a detailed garment, studio product photo')
    cli.add_argument('--idm-local-port', type=int, help='Port of your own local IDM-VTON app')
    args = cli.parse_args()
    name = args.model
    if (args.doctor or args.collect) and name!='all':
        cli.error('Use all for batch checks or collection')
    if name == 'all':
        if args.doctor:return doctor()
        if args.collect:
            try:print(json.dumps(collect_all(ROOT),indent=2))
            except (ValueError,OSError) as exc:cli.error(str(exc))
            return
        if not args.prepare:cli.error('all requires --prepare, never --run')
        try: print(json.dumps(prepare_all(ROOT),indent=2))
        except (ValueError, KeyError, OSError) as exc:cli.error(str(exc))
        return
    if name in ('fitdit', 'idm-vton'):
        inputs = ['person.png', 'cloth.png', 'mask.png', 'category.json']
    elif name == 'ootd':
        inputs = ['person.png', 'cloth.png', 'category.json']
    elif name in ('magic', 'kolors'):
        inputs = ['cloth.png']
    else:
        inputs = ['reference.png'] if name.startswith(('matfuse','fabric-')) else ['cutout.png']
    if any(not (ROOT/p).is_file() for p in inputs):
        cli.error('Use a matching WEAVEME export with '+', '.join(inputs))
    category = 0
    if 'category.json' in inputs:
        labels = json.loads((ROOT/'category.json').read_text(encoding='utf8'))
        category = ['upper','lower','overall'].index(labels['kind'])
    if args.prepare:
        if name in ('trellis','instantmesh','matfuse'):
            cli.error('No independent preparation step for '+name)
        if name == 'idm-vton' and category != 0:
            cli.error('IDM-VTON requires an upper-body garment')
        prepared = ROOT / ('prepared-'+name)
        try:
            prepare(name, ROOT, prepared)
        except (ValueError, OSError) as exc:
            cli.error(str(exc))
        print('Prepared inputs only:', prepared)
        return
    dst = ROOT / ('result-'+name)
    weights = args.weights.resolve() if args.weights else None
    cmd = command(name, ROOT, dst, weights, category, args.prompt)
    print('Inputs:',inputs,'Adapter:',name,'Arguments:',cmd)
    if not args.run:
        print('Preview only. No model loaded.')
        return
    if name not in ('instantmesh','ootd','idm-vton','kolors') and (not weights or not weights.exists()):
        cli.error('Provide --weights with an existing local checkpoint path')
    if cmd and not Path(cmd[0]).is_file():
        cli.error('Start in the configured upstream directory ('+cmd[0]+')')
    if name == 'idm-vton' and not (args.idm_local_port and 0 < args.idm_local_port < 65536 and category == 0):
        cli.error('Upper-body only. Provide --idm-local-port for your own running IDM-VTON instance')
    if name == 'fitdit' and not Path('gradio_sd3.py').is_file():
        cli.error('Start in the configured FitDiT repository')
    if name == 'ootd':
        outputs = Path('images_output')
        outputs.mkdir(exist_ok=True)
        if any((outputs/n).exists() for n in ('out_dc_0.png','mask.jpg')):
            cli.error('Move prior OOTDiffusion images before running')
        prepare(name, ROOT, dst)
        cmd = command(name, dst, dst, weights, category, args.prompt)
    if name == 'kolors':
        outputs = Path('controlnet/outputs')
        outputs.mkdir(exist_ok=True)
        if any(outputs.glob('Canny_cloth*.jpg')):
            cli.error('Move existing Canny_cloth outputs before running')
    if name.startswith('fabric-') or not cmd or name in ('magic','matfuse'):
        dst.mkdir()
    if name.startswith('fabric-'):
        (dst/'samples').mkdir()
        (dst/'samples'/'reference.png').write_bytes((ROOT/'reference.png').read_bytes())
    if cmd:
        subprocess.run([sys.executable,*cmd],check=True)
        if name == 'ootd':
            from PIL import Image
            frame = json.loads((dst/'frame.json').read_text(encoding='utf8'))
            restore_frame(Image.open(outputs/'out_dc_0.png'),frame['crop'],tuple(frame['size']),dst/'result.png')
    elif name == 'idm-vton':
        idm(args.idm_local_port,args.prompt,dst)
    elif name == 'fitdit':
        fitdit(weights,category,dst)
    else:
        reconstruct(name,weights,dst)


if __name__ == '__main__':
    main()
