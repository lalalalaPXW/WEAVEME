"""Local-only disposable test server for the studio and agent exercises."""
from pathlib import Path
import sys, threading, subprocess
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'reconstruction'))
from service import Local, ThreadingHTTPServer

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',7834),Local) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            for file in (sys.argv[1:] or ['scene']):
                if file not in ['scene','studio-tools','manual-plan','deep','skirt','layer-draft','trim-render','fringe-sides','garment-work','migrations','fabric']:raise ValueError(file)
                subprocess.run(['node','scripts/check-'+file+'.cjs'],cwd=root,check=True)
        finally:server.shutdown()
