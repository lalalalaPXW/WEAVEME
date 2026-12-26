"""Launch disposable loopback services for the local browser checks only."""
from pathlib import Path
import sys, subprocess, threading
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'reconstruction'))
from service import Local, ThreadingHTTPServer
from demo import Site

def run(server,*args):
    with server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            script='check-rail-command.cjs' if 'spacing' in sys.argv else 'check-cross-chain.cjs' if 'cross' in sys.argv else 'check-flex.cjs' if 'flex' in sys.argv else 'check-linked.cjs' if 'linked' in sys.argv else 'check-creative.cjs' if 'creative' in sys.argv else 'check-migrations.cjs' if 'migrations' in sys.argv else 'check-garment-agent.cjs'
            subprocess.run(['node','scripts/'+script,*(['--local'] if 'spacing' in sys.argv else args)],cwd=root,check=True)
        finally:server.shutdown()
if 'guest' not in sys.argv:
    run(ThreadingHTTPServer(('127.0.0.1',7834),Local))
if 'spacing' not in sys.argv and 'local' not in sys.argv and 'migrations' not in sys.argv and 'creative' not in sys.argv and 'linked' not in sys.argv and 'flex' not in sys.argv and 'cross' not in sys.argv:
    site=Site(0,tasks={'advice'})
    run(site,site.origin)

