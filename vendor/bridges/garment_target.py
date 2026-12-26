"""Build a Garment3DGen target from WEAVEME mounted panel positions. Run inside a trusted upstream checkout."""
import argparse
import json
from pathlib import Path
import subprocess
import sys

root = Path(__file__).resolve().parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--config', type=Path, default=Path('example_config.yml'))
parser.add_argument('--base', type=Path, help='Optional replacement for the upstream base garment OBJ')
parser.add_argument('--run', action='store_true')
args = parser.parse_args()
data = json.loads((root/'design.json').read_text(encoding='utf8'))
if data.get('kind') != 'paper' or not data.get('mounted') or not data.get('faces'):
    parser.error('Only a WEAVEME paper package can be converted')
mesh = root/'mounted.obj'
with mesh.open('x',encoding='ascii') as stream:
    stream.write('# Preview only, units: '+data['unit']+'\n')
    for x,y,z in data['mounted']:
        stream.write(f'v {x} {z} {-y}\n')
    for a,b,c in data['faces']:
        stream.write(f'f {a+1} {b+1} {c+1}\n')
print('Y-up target:',mesh,'faces:',len(data['faces']))
if not args.run:
    print('Preview only. Inspect mesh scale, open boundaries and overlaps before fitting.')
else:
    import yaml
    config = yaml.safe_load(args.config.read_text(encoding='utf8'))
    base = args.base or Path(config['mesh'])
    if not base.is_file() or not Path('main.py').is_file():
        parser.error('Run inside Garment3DGen with a valid base OBJ')
    config.update(mesh=str(base.resolve()), target_mesh=str(mesh), output_path=str(root/'fitted'))
    path = root/'weaveme.yml'
    with path.open('x',encoding='utf8') as stream:
        yaml.safe_dump(config, stream)
    subprocess.run([sys.executable,'main.py','--config',str(path)],check=True)
