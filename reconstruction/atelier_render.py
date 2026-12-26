"""Local, parameter-only Blender/Cycles fashion study. No network or user scripts."""
import bpy, math, random, sys, json
from math import sin, cos, pi, exp
from mathutils import Vector
from pathlib import Path

def build(plan,output,archive=None,quality=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.samples=24 if quality else 7
    scene.cycles.max_bounces=4
    scene.cycles.use_denoising=True
    scene.render.resolution_x,scene.render.resolution_y=(1000,1250) if quality else (528,660)
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG'
    scene.render.threads_mode='FIXED'
    scene.render.threads=8
    scene.render.filepath=str(Path(output).resolve())
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    world=bpy.data.worlds.new('Studio')
    scene.world=world
    world.color=(.34,.37,.42)
    rng=random.Random(plan['seed'])
    rand=rng.uniform
    origin=plan['seed']/65535
    coat=plan['shape'] in ('裹身长衣','短外套')
    cape=plan['shape']=='披风'
    gown=plan['shape']=='单肩礼裙'
    fur=plan['lapel']=='绒领'
    satin=plan['fabric']=='缎面'
    fringed=plan['trim']=='流苏'
    extent={'长':1.37,'中':1.12,'短':.82}[plan['length']]
    wide={'大摆':.61,'自然':.49,'收身':.397}[plan['volume']]
    mirror=-1 if plan['direction']=='偏右' else 1
    delta=0 if plan['direction']=='居中' else plan['slope']
    peak=1.596
    def rgba(hexcode,factor=1):
        return (*(min(1,(int(hexcode[i:i+2],16)/255)**2.2*factor) for i in (1,3,5)),1)
    def cloth(name,hexcode,factor=1,rough=.75,woven=True):
        m=bpy.data.materials.new(name)
        m.use_nodes=True
        nt=m.node_tree
        bsdf=nt.nodes.get('Principled BSDF')
        def param(k,value):
            if k in bsdf.inputs:bsdf.inputs[k].default_value=value
        m.diffuse_color=rgba(hexcode,factor)
        param('Base Color',m.diffuse_color)
        param('Roughness',rough)
        param('Sheen Weight',(.39 if satin else .24) if woven else .06)
        param('Specular IOR Level',.29)
        if satin and woven:
            param('Anisotropic IOR Level',.59)
            param('Coat Weight',.025)
        if woven:
            tex=nt.nodes.new('ShaderNodeTexCoord')
            noise=nt.nodes.new('ShaderNodeTexNoise')
            noise.inputs['Scale'].default_value=275 if satin else 173 if plan['fabric']=='粗花呢' else 260
            noise.inputs['Detail'].default_value=3
            nt.links.new(tex.outputs['Object'],noise.inputs['Vector'])
            ramp=nt.nodes.new('ShaderNodeValToRGB')
            r=ramp.color_ramp
            r.elements[0].position=.29
            r.elements[1].position=.71
            mult=.08 if satin else .84 if plan['fabric']=='粗花呢' else .46
            r.elements[0].color=rgba(hexcode,factor*(1-mult))
            r.elements[1].color=rgba(hexcode,factor*(1+mult))
            nt.links.new(noise.outputs['Fac'],ramp.inputs[0])
            nt.links.new(ramp.outputs[0],bsdf.inputs['Base Color'])
            bump=nt.nodes.new('ShaderNodeBump')
            bump.inputs['Strength'].default_value=.08 if satin else .65
            bump.inputs['Distance'].default_value=.0006 if satin else .0028
            nt.links.new(noise.outputs['Fac'],bump.inputs['Height'])
            nt.links.new(bump.outputs['Normal'],bsdf.inputs['Normal'])
        return m
    main=cloth('01 · '+plan['fabric'],plan['base'],.77,.443 if satin else .76)
    dark=cloth('02 · 里襟',plan['lining'],.46,.47 if satin else .8)
    trim=cloth('03 · '+plan['lapel'],plan['accent'],.94,.466 if satin else .91)
    accent=cloth('04 · 斜襟',plan['lining'],.91,.459 if satin else .73)
    yarn=[cloth('Yarn '+str(i),c,f,.87,False) for i,(c,f) in enumerate([(plan['base'],.36),(plan['accent'],.91),(plan['lining'],.83),(plan['base'],.83),(plan['accent'],.68)])]
    def mount(data,name):
        obj=bpy.data.objects.new(name,data)
        scene.collection.objects.link(obj)
        return obj
    def surface(name,fn,n,k,mat,thick=.003,sub=True):
        points=[tuple(fn(i/n,j/k)) for j in range(k+1) for i in range(n+1)]
        faces=[]
        for j in range(k):
            for i in range(n):
                a=j*(n+1)+i
                faces.append((a,a+n+1,a+n+2,a+1))
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(points,[],faces)
        mesh.materials.append(mat)
        mesh.update()
        for q in mesh.polygons:q.use_smooth=True
        o=mount(mesh,name)
        if sub:
            md=o.modifiers.new('Smooth cut','SUBSURF')
            md.levels=1
            md.render_levels=1
        if thick:
            md=o.modifiers.new('Textile thickness','SOLIDIFY')
            md.thickness=thick
            md.offset=0
        return o
    def curve_group(name,materials):
        cv=bpy.data.curves.new(name,'CURVE')
        cv.dimensions='3D'
        cv.bevel_depth=.001
        cv.bevel_resolution=1 if quality else 0
        cv.resolution_u=1
        for m in materials:cv.materials.append(m)
        mount(cv,name)
        def add(pts,radius,slot=0,end=.7):
            s=cv.splines.new('POLY')
            s.material_index=slot
            s.points.add(len(pts)-1)
            for i,p in enumerate(pts):
                s.points[i].co=(*p,1)
                s.points[i].radius=radius*(1+(end-1)*(i/(len(pts)-1))**4)
        return add
    piping=curve_group('Piped edges',[main,trim,dark,accent])
    fibers=curve_group('Curled wool',yarn)
    falls=curve_group('Suspended strands',yarn)
    def seam(fn,r=.95,slot=0,n=120):
        piping([fn(i/n) for i in range(n+1)],r,slot)
    def fuzz(fn,count,radius):
        for i in range(count):
            t,w=rand(.005,.995),rand(.01,.99)
            root=Vector(fn(t,w))
            u=Vector((rand(-1,1),rand(-.8,.2),rand(-1,1))).normalized()
            v=Vector((rand(-1,1),rand(-.85,.15),rand(-1,1))).normalized()
            span=rand(.36,1.28)*radius
            fibers([root+span*(u*sin(a*5.3)*.7+v*(1-cos(a*5.3))*.54+Vector((0,-.68,-.3))*a) for a in [j/7 for j in range(8)]],rand(.26,.84),rng.choice([1,1,1,4,4,3]),.32)
    def fringe(fn,count,drop,drift=0):
        for i in range(count):
            t=(i+.5)/count
            start=Vector(fn(t))
            phase=rand(0,6.28)
            length=drop*rand(.5,1.24)*(.72+.28*sin(3.14*t+1.1))
            lean=rand(-.027,.027)+drift
            col=rng.choice([1,2,2,2,0,3,4])
            style=plan.get('fringeStyle')
            if style=='混纱穗':
                for k in range(6):
                    bend=rand(.006,.019)
                    span=length*rand(.67,1.15)
                    loop=k==0 and i%3==1
                    shade=col if k<4 else rng.choice([1,2,4])
                    pts=[]
                    for j in range(29):
                        u=j/28
                        q=sin(pi*u) if loop else u
                        shift=.018*sin(2*pi*u) if loop else .002*(k-2.5)*q
                        wave=sin(phase+12*q+k*.41)*bend+.003*cos(23*q+phase)
                        pts.append((start.x+q*lean+shift+wave*min(1,q*7),start.y-q*.029+.01*sin(phase+8*q)*q,start.z-span*q))
                    falls(pts,rand(1.75,3.4) if k<2 else rand(.48,1.21),shade,1 if loop else .24)
                continue
            if style in ('卷穗','绞穗'):
                twisted=style=='绞穗'
                for k in range(3):
                    points=[]
                    for j in range(45):
                        t=j/44
                        spin=phase+t*pi*(10 if twisted else 6)+k*(2*pi/3 if twisted else .19)
                        width=(.004 if twisted else .012)*min(1,12*t)*(1-.32*t)
                        points.append((start.x+t*lean+width*cos(spin),start.y-.018*t+width*sin(spin),start.z-length*t))
                    falls(points,2.18 if twisted else 1.96,col if k<2 else 4,.46)
                continue
            for k in range(5):
                bend=rand(.004,.013)
                x,y,z=start
                nudge=rand(-.013,.013)
                slot=col if k<4 else rng.choice([1,2,4])
                l=length*rand(.82,1.24)
                pts=[]
                for j in range(23):
                    a=j/22
                    curve=sin(phase+a*12+k*.14)*bend*sin(a*pi*.76)
                    pts.append((x+a*lean+curve+nudge*a,y-.016*sin(a*2.4)-.005*k-.01*sin(a*11+phase)*a,z-l*a+.004*sin(a*22+phase)))
                falls(pts,rand(.62,1.73),slot,.14)
    def blend(a,b,t):return a+(b-a)*t
    def shape(keys,t):
        for i,(y,val) in enumerate(keys[1:]):
            if t<=y:
                a,v=keys[i]
                q=max(0,(t-a)/(y-a))
                return blend(v,val,q*q*(3-2*q))
        return keys[-1][1]
    # Dress on an invisible form. Open front edges are independent curves.
    def mantle(u,v):
        theta=(u-.5)*2*pi
        neck=.79 if coat else 0
        y=v*extent
        sweep=max(0,min(1,(y-.46)/(extent-.46)))
        opening=neck*max(0,1-y/.405)**1.27
        opening+=(-.27+.67*sweep)*min(1,y/.42) if coat else 0
        theta=opening+u*(2*pi-2*opening)
        theta-=mirror*(.43*exp(-((y-.515)/.27)**2)+.25*sweep) if coat else 0
        sn,cs=sin(theta),cos(theta)
        shoulder=abs(sn)
        neck_drop=(.19*(1+sn*mirror)*.5 if gown else .064*shoulder-.015*cs)
        z=peak-y-neck_drop*(1-v)**3
        z+=sweep**2*(delta*(.62-.62*sn*mirror)+.048*cs+.012*sin(8*theta))
        if cape:
            xr=.157+(.53+wide*.31)*v**.86
            yr=.132+.25*v
        else:
            xr=shape([(0,.244),(.103,.247),(.24,.207),(.429,.16),(.644,.224)],y)
            yr=shape([(0,.104),(.13,.148),(.238,.18),(.421,.122),(.675,.164)],y)
            xr+=max(0,(wide-.223))*sweep**1.48
            yr+=max(0,(wide*.74-.164))*sweep**1.58
        n=21 if plan['trim']=='褶裥' else 13
        f=theta*n+sin(theta*4+origin*4)*.64+sin(y*5+theta*3)*.44
        pleats=(.004+.034*sweep**1.5+(.014 if cape else 0))*(sin(f)+.39*sin(2*f+.72)+.217*cos(3*f))
        pleats+=.009*sin(74*y-4*theta)*exp(-((y-.443)/.11)**2)
        depth=.018*exp(-((u-.02)/.05)**2) if coat else 0
        return Vector((sn*(xr+pleats),-cs*(yr+pleats+depth),z))
    surface('01 · 成衣主体',mantle,172,92,main,.006)
    seam(lambda t:mantle(t,1),1.55,2,240)
    if coat:
        for end in (0,1):seam(lambda t:mantle(end,t),1.8,2)
        # Inner placket and shaped sleeves with flared cuffs.
        def sleeve(side,u,v):
            a=u*2*pi
            arm=.55 if plan['length']!='短' else .435
            cap=.118*(1-v)**5
            x=side*(.191+.229*v**.83)
            z=1.42-arm*v+cap
            r=.104+.008*sin(4*v)+.047*v**3
            r+=.012*sin(a*8+v*4)*v+.009*sin(38*v+a*3)*sin(pi*v)**2
            r*=1-.51*(1-v)**6
            return Vector((x+side*r*cos(a),-.027-.07*v+r*sin(a),z+.047*cos(a)*v+.014*sin(4*a)*v))
        for side in (-1,1):
            surface('袖身 '+str(side),lambda u,v:sleeve(side,u,v),60,46,main,.006)
            def cuff(u,v):
                p=sleeve(side,u,.904+.096*v)
                a=2*pi*u
                return p+Vector((side*cos(a),sin(a),0))*(.004+.011*sin(v*pi))
            surface('卷袖口 '+str(side),cuff,64,10,trim if fur else accent,.004)
            seam(lambda t:cuff(t,.98),1.9,1)
            if fur:fuzz(cuff,1450,.012)
            if fringed and '袖' in plan['sites'] and plan.get('cuffSide','双') in ('双','左' if side<0 else '右'):
                fringe(lambda t:cuff(t,.81),81,plan['drop']*1.46,.035*side)
    def collar(t,u,side=1):
        x=2*u-1
        wrap=side*mirror
        if cape or gown:
            p=mantle(t,.008)
            width=.159 if gown else .101
            flare=u*width*(.67+.45*sin(t*2*pi+1))
            a=2*pi*t
            z=flare*(.22+.54*sin(20*pi*t+u*1.7+sin(t*4*pi))+.12*sin(34*pi*t))
            return p+Vector((sin(a)*flare,-cos(a)*flare,z-.091*u))
        width=(.051+.049*sin(t*pi)**.73)*(1-.58*t**4)
        ripple=.006*sin(49*t+x*3)*sin(t*pi)
        if plan['lapel']=='荷叶边':
            ripple+=sin(78*t+u*2)*.038*u
        xx=wrap*(.098+.022*sin(pi*t*1.43)-(.196 if side>0 else .115)*t**1.73)+x*width
        y=-.069-.119*sin(t*pi*.787)-.026*(side>0)-.03*(1-x*x)-ripple*.57
        z=1.629-(.466 if side>0 else .4)*t+.047*x*wrap*t+ripple
        return Vector((xx,y,z))
    if plan['lapel']!='净边':
        if gown and plan['lapel']=='荷叶边':
            def falling(t,u):
                p=mantle(t,.074+.068*u)
                a=2*pi*t
                flare=.077*u*(1+.27*sin(11*a+2*u))
                return p+Vector((sin(a)*flare,-cos(a)*flare,.038*sin(9*a+u)*u))
            surface('倾斜花边',falling,146,16,accent,.004)
        if coat:
            def neckband(t,u):
                a=pi*t
                return Vector((.139*cos(a),-.07+.164*sin(a),1.636-.121*u+.018*sin(a)))
            surface('后领',neckband,52,16,trim,.012)
            if fur:fuzz(neckband,1300,.015)
        for side in ((-1,1) if coat else (1,)):
            f=lambda t,u:collar(t,u,side)
            surface('翻卷领边 '+str(side),f,108,22,trim,.015 if fur else .006)
            seam(lambda t:f(t,0),1.35,1)
            seam(lambda t:f(t,1),1.35,1)
            if fur:fuzz(f,8300 if quality else 5700,.023)
    if not cape and plan['sash']:
        def belt(t,u):
            a=t*pi*2
            x=sin(a)
            d=.016*sin(19*u+sin(3*a)*1.3)+.005*sin(u*36-3*a)
            y=.195+.015*abs(u-.5)+d
            return Vector(((.188+d)*x,-y*cos(a),1.114+.108*u+.071*x*mirror+.012*sin(a*3+u*1.3)))
        surface('偏斜束腰',belt,96,36,accent,.004)
        def knot(t,u):
            x=2*u-1
            return Vector((mirror*(-.152-.13*t+.041*sin(6*t)+x*(.062+.049*t)), -.162-.053*sin(t*pi)-.023*sin(3*pi*x+t*3),1.165-(.33 if extent<1 else .51)*t+.064*x*t))
        surface('垂挂腰结',knot,48,32,dark,.004)
        seam(lambda t:knot(t,0),1.5,3)
        if fringed and '腰' in plan['sites']:fringe(lambda t:knot(.9,t),51,plan['drop']*1.6,-mirror*.04)
    if fringed and '肩' in plan['sites']:
        chosen=None if gown else plan.get('shoulderSide')
        for side in {'左':(-1,),'右':(1,),'双':(-1,1)}.get(chosen,(-mirror,)):
            fringe(lambda t:Vector((side*(.135+.182*t),-.18+.044*t,1.515-.112*t)),56,plan['drop']*1.69,side*.05)
    if fringed and '摆' in plan['sites']:
        def cascade(t):
            v=.426+.31*t
            p=mantle((1-.126*t if mirror==1 else .126*t),v)
            p.y-=.034
            return p
        seam(cascade,4,3)
        fringe(cascade,92,plan['drop']*1.44,-mirror*.051)
    for side in {'左':(-1,),'右':(1,),'双':(-1,1)}.get(plan.get('shawlSide'),()):
        # A draped shoulder piece runs from the back over the sleeve cap.
        # Piping and fringe sample precisely the same front boundary.
        drop=plan.get('shawlDrop',.168)
        def shoulder(t,v):
            a=2*v-1
            height=abs(a)**1.55
            scallop=sin(10*pi*t+1.85*height+.76*sin(19*t+2*a)+.48*sin(9*a+4*t))
            fold=.013*(scallop+.52*sin(26*pi*t+a*3))*height
            x=.115+.22*t+height*((.099 if a>0 else .049)*t-.045)+.021*sin(pi*t)
            y=-(.155+.095*(1-t)+.024*sin(t*pi))*sin(a*pi*.57)-fold
            fall=drop*(1.02+.86*t+.17*sin(2*pi*t))*(1.0 if a>0 else .72)
            z=1.61-.141*t**1.55-height*fall+.018*scallop*(.45+height)+.012*sin(5*pi*v+t*2)
            return Vector((side*x,y,z))
        surface('披肩 · '+('左' if side<0 else '右'),shoulder,88,46,trim,.009)
        seam(lambda t:shoulder(t,1),2.8,1)
        seam(lambda t:shoulder(1,t),2.3,3)
        if not satin:fuzz(shoulder,4800,.023)
        if fringed:
            fringe(lambda t:shoulder(t,1),84,plan['drop']*1.36,side*.054)
            fringe(lambda t:shoulder(1,t),36,plan['drop']*.92,side*.032)
    # Seamless studio cove, no image textures or external assets.
    background=cloth('Studio plaster','#b8b5ad',1,.98,False)
    def cove(t,u):
        if u<.5:return (12*t-6,12*u-5,0)
        a=(u-.5)*pi
        return (12*t-6,1+1.4*sin(a),1.4*(1-cos(a))+max(0,u-.975)*220)
    surface('Studio backdrop',cove,3,100,background,0,False)
    look=Vector((0,-.03,(peak*2-extent)/2+.013))
    def face(o,pos,target=look):
        o.location=pos
        o.rotation_euler=(target-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    def light(name,pos,power,radius,color):
        l=bpy.data.lights.new(name,'AREA')
        l.energy=power;l.shape='DISK';l.size=radius;l.color=color
        face(mount(l,name),pos)
    light('Window',(-2.2,-2.4,3.31),186,2.05,(1,.94,.81))
    light('Edge light',(1.67,1.08,2.5),228,1.5,(1,.96,.86))
    light('Softbox',(1.78,-2,1.62),62,2.2,(.76,.85,1))
    cam=bpy.data.cameras.new('Portrait')
    cam.type='ORTHO'
    cam.ortho_scale=max(1.85 if cape else 1.66,extent*1.35)
    scene.camera=mount(cam,'Portrait')
    face(scene.camera,(.97,-5.7,look.z+.39))
    scene['WEAVEME']=json.dumps(plan,ensure_ascii=False)
    if archive:
        scene.render.filepath='//study.png'
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(archive).resolve()),check_existing=False,compress=True)
        scene.render.filepath=str(Path(output).resolve())
    if '--archive-only' not in sys.argv:bpy.ops.render.render(write_still=True)

if __name__=='__main__':
    options=json.loads(sys.stdin.buffer.read())
    build(options,sys.argv[1],sys.argv[2] if len(sys.argv)>2 and sys.argv[2]!='--quality' else None,len(sys.argv)>2)

