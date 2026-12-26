"""Check the white-on-dark clothed test clip only, never arbitrary designs."""
from pathlib import Path
from PIL import Image
import json, sys
extended = '--extended' in sys.argv

root = Path(__file__).resolve().parents[1] / 'deliverables' / ('联合创作' if extended else '多项迁移')
results = []
for number in range(1, 25 if extended else 13):
    def read(label):
        with Image.open(root / '逐帧' / f'{label}{number}.png') as img:
            assert img.size == (384, 480)
            return img.convert('L')

    mask = read('蒙版').point(lambda p: 255 if p > 191 else 0)
    area = mask.histogram()[255]
    assert 9000 < area < 24000 and mask.getpixel((192,144))
    assert not mask.getpixel((192,72)) and not mask.getpixel((192,308))
    before = sum(read('试穿').histogram(mask)[:110])
    filled = sum(read('补边').histogram(mask)[:110])
    assert before > area * .1 and filled < area * .005, (number,area,before,filled)
    results.append({'frame':number,'selected':area,'before':before,'filled':filled})

report = {'fixture':'wear.png','metric':'mask > 191 and Pillow L < 110','frames':results}
(root/'样片检查.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf8')
print(len(results),'frames passed. Maximum remaining dark pixels',max(r['filled'] for r in results))
