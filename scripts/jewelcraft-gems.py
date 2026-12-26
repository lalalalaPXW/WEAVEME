"""Extract JewelCraft gemlib.py data for the browser without loading Blender."""
import ast
import json
from pathlib import Path

directory = Path(__file__).resolve().parents[1] / 'vendor' / 'jewelcraft'
module = ast.parse((directory / 'lib' / 'gemlib.py').read_text(encoding='utf-8'))
numbers = {}
tables = {}
for node in module.body:
    if not isinstance(node, ast.Assign):
        continue
    key = node.targets[0].id
    if isinstance(node.value, ast.Constant):
        numbers[key] = node.value.value
    if key in ('STONES', 'CUTS'):
        rows = {}
        for name, call in zip(node.value.keys, node.value.values):
            args = [numbers[arg.id] if isinstance(arg, ast.Name) else ast.literal_eval(arg) for arg in call.args]
            rows[name.value] = dict(zip(('name','density','color') if key == 'STONES' else
                                         ('name','shape','volume','correction','trait'), args))
        tables[key] = rows
(directory/'gems.json').write_text(json.dumps(tables, indent=2)+'\n', encoding='utf-8', newline='\n')
