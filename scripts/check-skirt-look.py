"""Compare the same inner fabric patch of each 1440 × 960 Edge capture."""
from pathlib import Path
from statistics import mean
from PIL import Image

folder = Path(__file__).resolve().parents[1] / 'deliverables' / '自由裙摆'


def variation(name, x0, y0):
    im = Image.open(folder / (name + '.png'))
    assert im.size == (1440, 960)
    pix = im.convert('RGB').load()
    values = []
    # Bright specular highlights can be neutral even inside the fabric.
    colors = []
    for x in range(x0, x0 + 90):
        for y in range(y0, y0 + 95):
            red, _, blue = pix[x,y]
            colors.append(red > blue if x0 == 760 else blue > red)
            values.append(abs(2*sum(pix[x,y]) - sum(pix[x-1,y]) - sum(pix[x+1,y])) / 3)
    assert mean(colors) > .95, 'Expected the red or blue fabric in this patch'
    return mean(values)


for old, new, x, y in [('缎面调整前', '半裙试画', 760, 435), ('蓝裙调整前', '原稿', 775, 462)]:
    before, after = variation(old,x,y), variation(new,x,y)
    print(new, (x, y), 'horizontal second difference %.3f -> %.3f' % (before, after))
    assert after < .5 * before, 'Coarse weave reappeared'

