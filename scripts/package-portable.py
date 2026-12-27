"""Create the double-clickable public studio archive after npm run offline."""
from pathlib import Path
import hashlib
from zipfile import ZipFile, ZIP_DEFLATED
import json

root=Path(__file__).resolve().parents[1]
out=root/'deliverables'
target=out/'WEAVEME-Portable.zip'
offline=out/'WEAVEME-工作室-v5.html'
with ZipFile(target,'w',compression=ZIP_DEFLATED,compresslevel=4) as z:
    z.write(offline,'WEAVEME.html')
    z.writestr('WEAVEME-Online.url','[InternetShortcut]\r\nURL=https://weaveme-studio.alightmoss65536.chatgpt.site/\r\n')
    z.write(root/'QUICKSTART.md','START-HERE.txt')
    for sample in ['雾织披肩','绛穗右披']:
        p=out/'雾织套装'/(sample+'.weaveme')
        with ZipFile(p) as archive:
            assert not json.loads(archive.read('project.json'))['assets']
        z.write(p,'Samples/'+p.name)
    z.write(out/'第三方软件说明.txt','Notices/ThirdParty.txt')
    for folder in [out,root/'vendor',root/'src/studio/samples']:
        for p in folder.glob('*.txt'):
            if p.is_file() and p.name.endswith(('LICENSE.txt','ThirdPartyNotices.txt')):
                z.write(p,'Notices/'+folder.name+'/'+p.name)
    for name in ['@decartai/sdk','livekit-client']:
        z.write(root/'node_modules'/name/'LICENSE','Notices/'+name.split('/')[-1]+'-LICENSE.txt')
with ZipFile(target) as z:
    assert z.testzip() is None
    assert z.read('WEAVEME.html')==offline.read_bytes()
    assert len(set(z.namelist()))==len(z.namelist())
    print('Checked',len(z.namelist()),'portable entries')
with target.open('rb') as f:
    checksum=hashlib.file_digest(f,'sha256').hexdigest()
target.with_suffix('.zip.sha256').write_text(checksum+'  '+target.name+'\n',encoding='utf8')
print(target.name,target.stat().st_size,checksum)
