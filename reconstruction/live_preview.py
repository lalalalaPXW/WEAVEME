"""Interactive loopback-only Decart preflight. No credentials in files or argv."""
import getpass
import os
import sys
import webbrowser
from pathlib import Path


def main():
    if not sys.stdin.isatty():
        raise SystemExit('请在本机终端运行，禁止重定向输入密钥。')
    if not (Path(__file__).resolve().parent.parent/'dist-demo'/'index.html').is_file():
        raise SystemExit('缺少试玩站文件，请先构建或完整解压部署包。')
    print('织我 · Decart 本机联调。真实试穿可能产生服务商费用。')
    print('仅点击开启云端试穿后才申请凭据。试穿将向 Decart 发送无声视频和选定衣物图。')
    key = os.environ.pop('DECART_API_KEY', '').strip() or getpass.getpass(
        '请输入 Decart API 密钥（输入不回显，直接回车退出） ').strip()
    if not key:
        return
    if not key.isascii() or not key.isprintable() or ' ' in key:
        raise SystemExit('密钥格式异常，请检查复制内容。')
    os.environ['WEAVEME_LIVE_DB'] = str(Path(__file__).resolve().parent.parent/'.workspace-data'/'live-preview.sqlite')
    from demo import Site
    try:
        site = Site(7842)
    except OSError:
        raise SystemExit('本机 7842 端口不可用。请先关闭之前的联调窗口。') from None
    with site:
        site.live.key = key
        site.live.cap = 1
        print('本机联调每 24 小时最多签发一次 30 秒凭据。按 Ctrl+C 退出。')
        print(site.origin)
        webbrowser.open(site.origin)
        try:
            site.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
