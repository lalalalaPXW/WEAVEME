"""DensePose tensor archive, treated as opaque data. Never deserialize or execute it."""
import argparse
from pathlib import Path
from fetch_ootd import install_files

ROOT = Path(__file__).resolve().parent / 'dense-models'
FILES = {'densepose-162be9.data': ('https://huggingface.co/yisol/IDM-VTON/resolve/585a32e74aee241cbc0d0cc3ab21392ca58c916a/densepose/model_final_162be9.pkl',
                           255757821,
                           'b8a7382001b16e453bad95ca9dbc68ae8f2b839b304cf90eaf5c27fbdb4dae91')}


def install(workers=6):
    install_files(ROOT, FILES, workers)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--workers', type=int, choices=range(1,9), default=6)
    install(cli.parse_args().workers)
