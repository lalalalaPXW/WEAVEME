from pathlib import Path
import sys, threading, subprocess

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'reconstruction'))
from demo import Site

if __name__=='__main__':
    with Site(0,tasks=set()) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            subprocess.run(['node',str(root/'scripts/check-photo-try.cjs'),server.origin],cwd=root/'.studio3',check=True)
        finally:
            server.shutdown()
