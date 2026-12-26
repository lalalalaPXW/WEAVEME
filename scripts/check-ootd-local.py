"""Run a disposable loopback-only Edge check with the built-in clothed fixture."""
import argparse
from pathlib import Path
import subprocess,sys,threading

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'reconstruction'))
from service import Local, ThreadingHTTPServer, fit_ready, ootd_ready, magic_ready, xl_ready

def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('task',choices=['hd','baseline','compare','frozen','guest','magic','magic-frozen','triple','refine-frozen','idm','idm-frozen','kolors','redesign-idm','tweed','coat'])
    cli.add_argument('--retouch',action='store_true',help='Select the projecting necktie before inference')
    options=cli.parse_args()
    task=options.task
    if task=='guest':
        from demo import Site
        server=Site(0,tasks={'try-on'})
        args=['check-photo-try.cjs',server.origin]
    else:
        if task in ('magic','magic-frozen','triple','refine-frozen') and not magic_ready():
            raise SystemExit('Local MagicClothing inpainting data missing')
        if task in ('hd','compare','frozen','triple','refine-frozen') and not ootd_ready():
            raise SystemExit('Local OOTDiffusion HD data missing')
        if task in ('baseline','compare','triple') and not fit_ready():
            raise SystemExit('Local CatVTON data missing')
        if task in ('idm','idm-frozen','redesign-idm') and not xl_ready('idm'):
            raise SystemExit('IDM-VTON and DensePose data missing')
        if task in ('kolors','tweed','redesign-idm','coat') and not xl_ready('kolors'):
            raise SystemExit('Kolors and Canny data missing')
        server=ThreadingHTTPServer(('127.0.0.1',7834),Local)
        args=['check-ootd.cjs',*{'idm':['--idm'],'idm-frozen':['--idm','--frozen'],
              'redesign-idm':['--kolors','--idm'],'kolors':['--kolors'],'tweed':['--kolors','--tweed'],'coat':['--kolors','--tweed','--sketch'],
              'hd':['--model'],'baseline':['--baseline'],
              'magic':['--magic'],'magic-frozen':['--magic','--frozen'],
              'refine-frozen':['--model','--magic','--frozen'],'triple':['--model','--compare','--magic'],'compare':['--model','--compare'],'frozen':['--model','--frozen']}[task]]
    if options.retouch and task in ('hd','baseline','compare','magic','triple','idm','redesign-idm'):
        args.append('--retouch')
    with server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            subprocess.run(['node',str(ROOT/'scripts'/args[0]),*args[1:]],
                           cwd=ROOT/'.retained-check' if task=='guest' else ROOT,check=True)
        finally:
            server.shutdown()


if __name__=='__main__':
    main()
