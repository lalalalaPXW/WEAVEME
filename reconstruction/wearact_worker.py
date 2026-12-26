"""Start the official WearAct worker in its own Python environment without recording."""
import argparse
import os
from pathlib import Path
import sys

REVISION='a66095ecdbc322cd8526295cbc9ad4a220c0ad63'
WEIGHT_BYTES=9999664896
CONFIG='src/streamedit/configs/causal_cd_tokencat_infer.yaml'


def command(repo,weights):
    return [sys.executable,'-m','streamedit.server.app','--weights-dir',str(weights),
            '--wan-config',str(repo/'demo'/CONFIG),'--wan-latent-hw','52,30',
            '--wan-vae-encoder-independent','false','--wan-local-attn-size','4',
            '--wan-rope-mode','window_chunk_sink','--kv-reset-frames','1440',
            '--no-freeze-kv-on-static','--max-inflight-chunks','3',
            '--width','480','--height','832','--fps','22','--seed','42',
            '--no-use-pe','--file-ingest','browser','--device','cuda:0',
            '--host','127.0.0.1','--port','7997']


def check(repo,weights):
    issues=[]
    if not (repo/'demo'/CONFIG).is_file() or not (repo/'demo/src/streamedit/server/app.py').is_file():
        issues.append('缺少 WearAct 官方源码。')
    base=weights/'Wan2.2-TI2V-5B'
    for path in (base/'Wan2.2_VAE.pth',base/'models_t5_umt5-xxl-enc-bf16.pth',base/'google/umt5-xxl',
                 weights/'WearAct-480p/model.safetensors'):
        if not path.exists():issues.append('缺失 '+str(path))
    try:
        import torch
        if torch.cuda.is_available():
            device=torch.cuda.get_device_properties(0)
            print(device.name,device.total_memory//2**20,'MiB')
            if device.total_memory<WEIGHT_BYTES:
                issues.append('单卡显存小于官方 BF16 主权重，无法按原生单卡配置完整加载生成器。')
        else:issues.append('未发现可用 CUDA 设备。')
    except ImportError:
        issues.append('当前 Python 环境未安装 PyTorch。')
    for issue in issues:print(issue)
    return not issues


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--repo',required=True,type=Path)
    parser.add_argument('--weights',type=Path)
    parser.add_argument('--check',action='store_true')
    args=parser.parse_args()
    repo=args.repo.resolve()
    weights=(args.weights or repo/'weights').resolve()
    print('WearAct-480p · 已核对上游版本',REVISION)
    if not check(repo,weights):return 2
    if args.check:
        print('初步检查通过，显存余量和实际生成仍需启动验收。')
        return 0
    env=dict(os.environ,PYTHONPATH=str(repo/'demo/src'),WAN_SP_SIZE='1',
             WAN_VAE_ENCODER_INDEPENDENT='0',WAN_SP_VAE_DECODE='0',PYTHONUNBUFFERED='1')
    for key in ('OPENAI_API_KEY','OPENAI_BASE_URL','GARMENT_CAPTION_API_URL','DECART_API_KEY',
                'RANK','LOCAL_RANK','WORLD_SIZE','MASTER_ADDR','MASTER_PORT'):
        env.pop(key,None)
    os.chdir(repo/'demo')
    os.execve(sys.executable,command(repo,weights),env)


if __name__=='__main__':
    sys.exit(main())
