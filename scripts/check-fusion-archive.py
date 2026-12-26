"""Check a local build against the current checkout. Run after package-fusion.py.
Only bundled project data is opened by the local validator. No archived code runs.
"""
from pathlib import Path
from urllib.parse import unquote
from zipfile import ZipFile
import hashlib, io, posixpath, re, subprocess, tempfile

ROOT=Path(__file__).resolve().parents[1]
ARCHIVE=ROOT/'deliverables/WEAVEME-雾织套装-统一交付.zip'

def sha(stream):
    return hashlib.file_digest(stream,'sha256').hexdigest()


def main():
    with ARCHIVE.open('rb') as archive:
        digest=sha(archive)
    assert ARCHIVE.with_suffix('.sha256').read_text(encoding='utf8').strip()==digest+'  '+ARCHIVE.name
    print('Verified SHA256',digest)
    cache=ROOT/'.studio3'
    cache.mkdir(exist_ok=True)
    with ZipFile(ARCHIVE) as z, tempfile.TemporaryDirectory(dir=cache,prefix='release-check-') as name:
        stage=Path(name)
        entries=set(z.namelist())
        assert len(entries)==len(z.namelist())
        manifest=z.read('SHA256SUMS.txt').decode('utf8').splitlines()
        assert {line.split('  ',1)[1] for line in manifest}==entries-{'SHA256SUMS.txt','请先阅读.txt'}
        for line in manifest:
            expected,key=line.split('  ',1)
            assert (ROOT/key).resolve().is_relative_to(ROOT)
            with z.open(key) as archived, (ROOT/key).open('rb') as tested:
                assert sha(archived)==expected==sha(tested),key
        print(len(manifest),'archived files identical to local versions')
        for key in ['新对话交接.md','docs/开发接力手册.md','docs/功能逐项核对.md','docs/雾织套装复测.md','docs/保留改稿复测.md',
                    'deliverables/开源复用核对.md','deliverables/分侧流苏/验收.md','deliverables/上装试穿/验收.md','deliverables/试穿对照/验收.md','deliverables/改款与浮雕/验收.md']:
            section=z.read(key).decode('utf8').split('## 2026-12-26 · 织纹')[0]
            if key.startswith(('deliverables/试穿对照/','deliverables/上装试穿/')):
                assert '314' in section and '307' in section,key
            elif key.startswith('deliverables/改款与浮雕/'):
                assert '317' in section and '310' in section,key
            elif key=='deliverables/分侧流苏/验收.md':
                assert '320' in section and '313' in section,key
            elif key=='docs/保留改稿复测.md':
                assert '322' in section and '315' in section,key
            else:
                assert '324' in section and '317' in section,key
            for link in re.findall(r'\]\(([^)]+)\)',section):
                if not link.startswith(('https:','http:')):
                    assert posixpath.normpath(posixpath.join(posixpath.dirname(key),unquote(link))) in entries,link
        for key in ['打开织我.html','deliverables/样例目录.html','deliverables/保留改稿/查看对比.html','deliverables/分侧流苏/查看实测.html','deliverables/上装试穿/查看实测.html','deliverables/试穿对照/查看实测.html','deliverables/改款与浮雕/查看实测.html']:
            for u in re.findall(r'(?:href|src)="([^"]+)"',z.read(key).decode('utf8')):
                if not u.startswith('#'):
                    assert posixpath.normpath(posixpath.join(posixpath.dirname(key),unquote(u))) in entries,u
        for item in ['WEAVEME-网页工作室-内部验收.zip','WEAVEME-免登录AI试玩-部署候选.zip']:
            with ZipFile(io.BytesIO(z.read('deliverables/'+item))) as inner:
                assert inner.testzip() is None
                for k in inner.namelist():
                    if k.startswith(('dist/','dist-demo/')):
                        with inner.open(k) as saved, (ROOT/k).open('rb') as local:
                            assert sha(saved)==sha(local),k
        for key in entries:
            if key.endswith('.weaveme'):
                assert key.startswith(('deliverables/','src/studio/samples/'))
                assert (stage/key).resolve().is_relative_to(stage)
                z.extract(key,stage)
        assert len(list(stage.rglob('*.weaveme')))==317
        result=subprocess.run(['node','scripts/check-retained-files.cjs',str(stage)],cwd=ROOT,
                              capture_output=True,encoding='utf8',errors='replace')
        if result.returncode:
            print(result.stderr[-1800:])
            raise SystemExit(result.returncode)
        assert 'compared 317 projects' in result.stdout
        print(result.stdout.splitlines()[-1])
        print('Verified handoff links, catalog, guest and studio builds.')

if __name__=='__main__':
    main()
