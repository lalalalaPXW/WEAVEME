"""GarmentCode pattern assembly, fixed component allowlist. No external design YAML or files."""
import sys,os,json,contextlib,random
from pathlib import Path
ROOT=Path(__file__).resolve().parent
SOURCE=ROOT.parent/'vendor/garmentcode'
sys.path[:0]=[str(SOURCE),str(ROOT/'pattern-lib')]
os.environ.update(OPENBLAS_NUM_THREADS='1',OMP_NUM_THREADS='1')
bodies={'A':'mean_female','B':'mean_male','C':'mean_all'}
styles={'shirt':('Shirt',None),'fitted':('FittedShirt',None),'circle':(None,'SkirtCircle'),
        'asymmetric':(None,'AsymmSkirtCircle'),'pants':(None,'Pants'),'panels':(None,'SkirtManyPanels'),'godet':(None,'GodetSkirt'),'levels':(None,'SkirtLevels'),'jumpsuit':('FittedShirt','Pants'),'dress':('Shirt','SkirtCircle'),
        'pencil':(None,'PencilSkirt'),'skirt':(None,'Skirt2'),'flare':('Shirt','AsymmSkirtCircle')}
necks={'round':'CircleNeckHalf','v':'VNeckHalf','square':'SquareNeckHalf','curve':'CurvyNeckHalf'}
trims={'plain':None,'turtle':'Turtle','lapel':'SimpleLapel','hood':'Hood2Panels'}
def valid(r):
    if not isinstance(r,dict) or set(r)-{'left','trim','bottom'}!={'style','body','neck','sleeve','width','length','flare'}:return False
    if not all(type(r[k]) is str and r[k] in choices for k,choices in [('body',bodies),('style',styles),('neck',necks)]):return False
    if type(r.get('trim','plain')) is not str or r.get('trim','plain') not in trims:return False
    left=r.get('left',-1)
    if type(left) is not int or left not in [-1,0] and not 10<=left<=110:return False
    if type(r.get('bottom',50)) is not int or not 20<=r.get('bottom',50)<=90:return False
    return all(type(r[k]) is int and lo<=r[k]<=hi for k,lo,hi in (
        ('sleeve',0,110),('width',100,130),('length',60,200),('flare',70,160))) and (r['sleeve']==0 or r['sleeve']>=10)

def assemble(r):
    if not valid(r): raise ValueError('Unknown design')
    import yaml,numpy as np
    from assets.garment_programs.meta_garment import MetaGarment
    from assets.bodies.body_params import BodyParameters
    random.seed(47)
    np.random.seed(47)
    body=BodyParameters(str(SOURCE/'assets/bodies'/(bodies[r['body']]+'.yaml')))
    design=yaml.safe_load((SOURCE/'assets/design_params/t-shirt.yaml').read_bytes())['design']
    upper,lower=styles[r['style']]
    design['meta']['upper']['v']=upper
    design['meta']['bottom']['v']=lower
    design['collar']['f_collar']['v']=necks[r['neck']]
    design['sleeve']['sleeveless']['v']=not r['sleeve']
    design['sleeve']['length']['v']=(r['sleeve'] or 30)/100
    for prop in ('width','length','flare'):design['shirt'][prop]['v']=r[prop]/100
    if 'bottom' in r:
        for key in ['skirt','flare-skirt','pencil-skirt','pants','levels-skirt']:
            design[key]['length']['v']=r['bottom']/100
    if upper:
        left=r.get('left',-1)
        design['collar']['component']['style']['v']=trims[r.get('trim','plain')]
        if left>=0 and left!=r['sleeve']:
            import copy
            other=design['left']
            other['enable_asym']['v']=True
            for block in ('shirt','collar','sleeve'):
                for k in other[block]:other[block][k]=copy.deepcopy(design[block][k])
            other['collar']=copy.deepcopy(design['collar'])
            other['sleeve']['sleeveless']['v']=not left
            other['sleeve']['length']['v']=(left or 30)/100
    piece=MetaGarment('weaveme',body,design)
    pattern=piece.assembly().pattern
    return {'pattern':pattern,'properties':{'units_in_meter':100,'curvature_coords':'relative'}}

if __name__=='__main__':
    with contextlib.redirect_stdout(sys.stderr):
        pattern=assemble(json.load(sys.stdin.buffer))
    sys.stdout.buffer.write(json.dumps(pattern,allow_nan=False,default=lambda n:n.tolist()).encode())
