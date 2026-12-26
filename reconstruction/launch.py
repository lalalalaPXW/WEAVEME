"""Start the local studio, or reopen a verified running instance."""
import http.client
import os
from pathlib import Path
import socket
import subprocess
import sys
import time
import webbrowser

ROOT = Path(__file__).resolve().parent.parent
HOST = '127.0.0.1'
URL = 'http://127.0.0.1:7835/'


def listening(port):
    with socket.socket() as sock:
        sock.settimeout(.3)
        return sock.connect_ex((HOST, port)) == 0


def ready(port):
    """Check the actual local endpoints, without system proxies or redirects."""
    conn = http.client.HTTPConnection(HOST, port, timeout=1)
    try:
        if port == 7834:
            conn.request('OPTIONS', '/try-on', headers={'Origin': URL.rstrip('/')})
            response = conn.getresponse()
            return (response.status == 204 and
                    response.getheader('Access-Control-Allow-Origin') == URL.rstrip('/') and
                    'X-Weaveme-Local' in response.getheader('Access-Control-Allow-Headers', ''))
        conn.request('GET', '/')
        response = conn.getresponse()
        return (response.status == 200 and
                b'<title>WEAVEME' in response.read(4096) and
                response.getheader('X-Content-Type-Options') == 'nosniff')
    except (OSError, http.client.HTTPException):
        return False
    finally:
        conn.close()


def open_studio(edge_only=False):
    if not edge_only:
        try:
            if webbrowser.open(URL):
                return True
        except (OSError, webbrowser.Error):
            pass
    for name in ('ProgramFiles(x86)', 'ProgramFiles', 'LOCALAPPDATA'):
        if not os.environ.get(name):
            continue
        edge = Path(os.environ[name]) / 'Microsoft/Edge/Application/msedge.exe'
        if edge.is_file():
            try:
                subprocess.Popen([str(edge), URL])
                return True
            except OSError:
                continue
    print('未能自动打开浏览器。请在浏览器地址栏输入', URL, flush=True)
    return False


def main():
    children = {}
    no_open = '--no-open' in sys.argv
    interactive = os.name == 'nt' and sys.stdin.isatty() and not no_open
    if interactive:
        import msvcrt
    try:
        for port in (7835, 7834):
            if listening(port):
                if not ready(port):
                    raise SystemExit(f'端口 {port} 已被占用，未确认是织我服务。请检查占用该端口的程序。')
                print(f'已找到运行中的织我服务，复用端口 {port}。', flush=True)
                continue
            if port == 7835:
                # The local inference service allows this exact browser origin.
                env = dict(os.environ, PORT='7835', WEAVEME_ORIGIN=URL.rstrip('/'))
                cmd = ['node', 'server/start.mjs']
            else:
                env = None
                cmd = [sys.executable, 'reconstruction/service.py']
            children[port] = subprocess.Popen(cmd, cwd=ROOT, env=env)

        deadline = time.monotonic() + 20
        pending = set(children)
        while pending:
            for port, process in children.items():
                if process.poll() is not None:
                    raise SystemExit(f'服务 {port} 启动失败，请检查上方报错。')
            pending = {port for port in pending if not ready(port)}
            if time.monotonic() >= deadline and pending:
                raise SystemExit(f'等待服务超时，端口 {sorted(pending)}。')
            if pending:
                time.sleep(.15)

        print('工作室已就绪，请在浏览器打开', URL, flush=True)
        if not no_open and not open_studio() and not children:
            raise SystemExit(1)
        if not children:
            return
        print('请保留本窗口。按 Ctrl+C 停止本次启动的服务。', flush=True)
        if interactive:
            print('浏览器未出现时，在这里按 E 用 Edge 打开。', flush=True)
        while True:
            for port, process in children.items():
                if process.poll() is not None:
                    raise SystemExit(f'服务 {port} 意外结束，请检查上方报错。')
            if interactive and msvcrt.kbhit() and msvcrt.getwch().lower() == 'e':
                open_studio(edge_only=True)
            time.sleep(.25)
    except KeyboardInterrupt:
        pass
    finally:
        for process in children.values():
            if process.poll() is None:
                process.terminate()
            process.wait()


if __name__ == '__main__':
    main()
