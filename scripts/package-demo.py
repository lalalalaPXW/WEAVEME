"""Stage a private guest-site build. Do not publish without reviewing redistribution."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root=Path(__file__).resolve().parents[1]
dest=root/'deliverables'/'WEAVEME-免登录AI试玩-部署候选.zip'
required=['dist-demo/index.html','dist-demo/assets/collection.json','reconstruction/demo.py',
          'reconstruction/wearact_site.py','reconstruction/wearact_worker.py','reconstruction/trial_budget.py','reconstruction/live_token.py','reconstruction/live_preview.py','reconstruction/demo_mesh.py','reconstruction/assistant_api.py','reconstruction/service.py',
          'reconstruction/engine.py','reconstruction/requirements.txt','DEVELOPMENT.md',
          'reconstruction/advice_worker.py','reconstruction/voice_worker.py','reconstruction/segment_worker.py',
          'reconstruction/fit_worker.py','reconstruction/pbr_worker.py']
with ZipFile(dest,'w',compression=ZIP_DEFLATED,compresslevel=5) as z:
    for item in required:z.write(root/item,item)
    for sub in ('assets','pose','depth','notices'):
        for file in sorted((root/'dist-demo'/sub).iterdir()):
            if file.is_file() and file.suffix in {'.txt','.js','.css','.mjs','.json','.onnx','.wasm','.task','.tflite'}:
                key=file.relative_to(root).as_posix()
                if key not in required:z.write(file,key)
    z.write(root/'dist-demo/studio.hdr','dist-demo/studio.hdr')
with ZipFile(dest) as z:
    assert not z.testzip() and set(required).issubset(z.namelist())
    assert all(not name.endswith(('.sqlite','.db','.weaveme','.env','.safetensors')) for name in z.namelist())
print(dest.name,dest.stat().st_size)
