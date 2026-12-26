"""Rebuild a Cycles studio around the submitted meshes, without remodelling them."""
from pathlib import Path
import json, math
import bpy, numpy as np
from mathutils import Vector

def stats(mesh):
    n=len(mesh.vertices)
    xyz=np.empty(n*3,np.float32)
    mesh.vertices.foreach_get('co',xyz)
    if not np.isfinite(xyz).all():raise ValueError('Invalid vertices')
    ix=np.empty(len(mesh.loops),np.int32)
    mesh.loops.foreach_get('edge_index',ix)
    counts=np.bincount(ix,minlength=len(mesh.edges))
    return [n,len(mesh.loop_triangles),int(np.count_nonzero(counts==1)),int(np.count_nonzero(counts>2))]

def surface_detail(models,jewel,amount,span):
    # Attach bump nodes only to selected materials. Keep the imported color,
    # normal map and roughness, including non-metal pearl and stone settings.
    if not amount:return 0
    seen=set()
    count=0
    for obj in models:
        if not jewel and not obj.name.startswith(('Draped panels','叠片-','褶带-')):continue
        for material in obj.data.materials:
            if not material or material in seen or not material.node_tree:continue
            seen.add(material)
            tree=material.node_tree
            bsdf=next((n for n in tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
            if not bsdf:continue
            if jewel and bsdf.inputs['Metallic'].default_value<.35:continue
            def add(kind,x,y):
                node=tree.nodes.new(kind)
                node.location=(bsdf.location.x+x,bsdf.location.y+y)
                return node
            tex=add('ShaderNodeTexCoord',-1460,-840)
            source=tex.outputs['Generated' if jewel or not obj.data.uv_layers else 'UV']
            normal=bsdf.inputs['Normal']
            bump=add('ShaderNodeBump',-260,-840)
            bump.label='织我 · 拉丝' if jewel else '织我 · 经线与纬线'
            bump.inputs['Strength'].default_value=amount*(.0032 if jewel else .0065)
            bump.inputs['Distance'].default_value=span*(.00032 if jewel else .00085)
            if normal.is_linked:tree.links.new(normal.links[0].from_socket,bump.inputs['Normal'])
            if jewel:
                scale=add('ShaderNodeVectorMath',-1120,-830)
                scale.operation='MULTIPLY'
                scale.inputs[1].default_value=(3,135,18)
                tree.links.new(source,scale.inputs[0])
                grain=add('ShaderNodeTexNoise',-730,-830)
                grain.inputs['Scale'].default_value=2.8
                grain.inputs['Detail'].default_value=1.5
                tree.links.new(scale.outputs[0],grain.inputs['Vector'])
                height=grain.outputs['Fac']
                anisotropy=bsdf.inputs.get('Anisotropic IOR Level')
                if anisotropy and not anisotropy.is_linked:anisotropy.default_value=.006*amount
            else:
                cross=add('ShaderNodeMath',-620,-840)
                cross.operation='MULTIPLY'
                for i,axis in enumerate(('X','Y')):
                    wave=add('ShaderNodeTexWave',-1090,-720-i*430)
                    wave.wave_type='BANDS'
                    wave.bands_direction=axis
                    wave.inputs['Scale'].default_value=72+i*11
                    wave.inputs['Distortion'].default_value=1.7
                    wave.inputs['Detail'].default_value=2
                    tree.links.new(source,wave.inputs['Vector'])
                    tree.links.new(wave.outputs['Fac'],cross.inputs[i])
                height=cross.outputs[0]
                sheen=bsdf.inputs.get('Sheen Weight')
                if sheen and not sheen.is_linked:sheen.default_value=.0028*amount
            tree.links.new(height,bump.inputs['Height'])
            tree.links.new(bump.outputs['Normal'],normal)
            count+=1
            if count>=64:return count
    return count

def build(o):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=str(Path('work.glb').resolve()))
    bpy.context.view_layer.update()
    models=[m for m in scene.objects if m.type=='MESH']
    if not models:raise ValueError('No visible mesh')
    bounds=[m.matrix_world@Vector(v) for m in models for v in m.bound_box]
    lo=Vector(map(min,zip(*bounds)))
    hi=Vector(map(max,zip(*bounds)))
    span=max(hi-lo)
    if not 1.e-6<span<1.e6:raise ValueError('Bad bounds')
    middle=(lo+hi)/2
    jewel=o['kind']=='jewel'
    # Keep geometry and world transforms intact. Build the rig in model units.
    count=[0,0,0,0]
    bevels=shells=refined=0
    budget=40000
    for m in models:
        m.data.calc_loop_triangles()
        measures=stats(m.data)
        count=[a+b for a,b in zip(count,measures)]
        # Keep yarn, chains and overlapping panels separate. Never weld
        # across folds or move the control mesh stored in the project.
        if (o.get('refine') and o['kind']=='cloth' and m.name.startswith(('Draped panels','叠片-'))
                and 0<measures[1]<=budget and not measures[3]):
            mod=m.modifiers.new('Fabric · refine','SUBSURF')
            mod.subdivision_type='CATMULL_CLARK'
            mod.levels=mod.render_levels=1
            mod.boundary_smooth='PRESERVE_CORNERS'
            mod.uv_smooth='PRESERVE_BOUNDARIES'
            budget-=measures[1]
            refined+=1
        if o['thickness'] and measures[2]:
            mod=m.modifiers.new('Fabric · thickness','SOLIDIFY')
            mod.thickness=span*.0016/max(.001,max(abs(s) for s in m.matrix_world.to_scale()))
            mod.offset=-1
            shells+=1
        if o['bevel'] and any(mat and mat.node_tree and any(
                n.type=='BSDF_PRINCIPLED' and n.inputs['Metallic'].default_value>.6
                for n in mat.node_tree.nodes) for mat in m.data.materials):
            local=span/max(.001,max(abs(s) for s in m.matrix_world.to_scale()))
            # Merge duplicated corner vertices in the evaluated mesh before bevelling.
            weld=m.modifiers.new('Finish · shared edges','WELD')
            weld.merge_threshold=local*.000001
            mod=m.modifiers.new('Finish · edge bevel','BEVEL')
            mod.width=local*.0013;mod.segments=3;mod.limit_method='ANGLE';mod.angle_limit=.55
            bevels+=1
    for im in bpy.data.images:
        if not im.packed_file and im.source=='FILE':im.pack()
    detailed=surface_detail(models,jewel,o.get('surfaceDetail',0),span)
    packed=sum(1 for im in bpy.data.images if im.packed_file)
    report=dict(meshes=len(models),vertices=count[0],triangles=count[1],boundary=count[2],shared=count[3],
                materials=len(bpy.data.materials),packed=packed,bevels=bevels,shells=shells,refined=refined,detailed=detailed,version=bpy.app.version_string)
    scene['WEAVEME_snapshot']=json.dumps(report)
    Path('geometry.json').write_text(json.dumps(report),encoding='utf8')
    scene.render.engine='CYCLES'
    scene.render.resolution_x=scene.render.resolution_y=o['size']
    scene.render.resolution_percentage=100
    scene.render.threads_mode='FIXED'
    scene.render.threads=8
    scene.cycles.samples={600:8,1000:16,1600:28}[o['size']]
    scene.cycles.use_denoising=True
    scene.cycles.max_bounces=9 if jewel else 5
    scene.cycles.transmission_bounces=8
    scene.render.film_transparent=o['transparent']
    scene.render.image_settings.file_format='PNG'
    scene.render.image_settings.color_mode='RGBA'
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.view_settings.exposure=o['exposure']
    black=o['light']=='carbon'
    warm=o['light']=='ivory'
    world=scene.world=bpy.data.worlds.new('Reflections')
    world.color=(.11,.12,.13) if black else (.43,.44,.47)
    rig=bpy.data.collections.new('WEAVEME · Studio')
    scene.collection.children.link(rig)
    def mount(data,offset):
        obj=bpy.data.objects.new(data.name,data);rig.objects.link(obj)
        obj.location=middle+Vector(offset)*span
        obj.rotation_euler=(middle-obj.location).to_track_quat('-Z','Y').to_euler()
        return obj
    cam=bpy.data.cameras.new('Framing')
    camera=mount(cam,(0,-4,0));scene.camera=camera
    cam.type='ORTHO'
    cam.ortho_scale=span*1.19
    cam.clip_start=span*.001;cam.clip_end=span*30
    if not o['transparent']:
        mesh=bpy.data.meshes.new('Seamless')
        mesh.from_pydata([(-4,-4,0),(4,-4,0),(4,4,0),(-4,4,0)],[],[(0,1,2,3)])
        bg=mount(mesh,(0,(hi.y-middle.y)/span+.038,0))
        bg.scale=(span,)*3
        m=bpy.data.materials.new('Backdrop')
        m.use_nodes=True
        bsdf=m.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Base Color'].default_value=(.009,.014,.023,1) if black else (.58,.54,.47,1) if warm else (.73,.75,.77,1)
        bsdf.inputs['Roughness'].default_value=1
        bsdf.inputs['Specular IOR Level'].default_value=0
        mesh.materials.append(m)
    turn=math.radians(o['angle'])
    def box(name,pos,energy,w,h,color):
        data=bpy.data.lights.new(name,'AREA')
        data.energy=energy*span**2
        data.shape='RECTANGLE'
        data.size=w*span;data.size_y=h*span
        data.color=color
        x,y,z=pos
        mount(data,(x*math.cos(turn)-z*math.sin(turn),y,x*math.sin(turn)+z*math.cos(turn)))
    ivory=(1,.885,.735) if warm else (1,.974,.945)
    box('Key',(-1.16,-1.44,1.25),66 if black else 54,1.24,1.54,ivory)
    box('Rim',(1.41,-.29,.49),49,.24,1.52,(.78,.89,1))
    box('Fill',(.85,-1.8,-1.09),18 if black else 29,1,.76,(.85,.94,1))
    if jewel:
        box('Silk',(-.88,-.16,-.41),23,.12,1.21,ivory)
        box('Strip',(.35,-1.15,1.18),35,1.15,.15,(1,1,1))
    scene.render.filepath='//preview.png'
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(Path('studio.blend').resolve()),compress=True,check_existing=False)
    bpy.ops.render.render(write_still=True)
    if (shells or bevels or refined) and len(models)<=256 and count[1]<=350000:
        # Bake only the subject. Keep the staged lights, background and cameras
        # in .blend, and keep source topology intact for the audit.
        try:
            bpy.ops.object.select_all(action='DESELECT')
            for obj in models:obj.select_set(True)
            bpy.context.view_layer.objects.active=models[0]
            bpy.ops.export_scene.gltf(filepath=str(Path('result.glb').resolve()),export_format='GLB',
                                      use_selection=True,export_apply=True,export_animations=False,
                                      export_image_format='AUTO',export_cameras=False,export_lights=False)
        except (RuntimeError,TypeError,ValueError):
            print('Optional evaluated GLB could not be generated')

if __name__=='__main__':
    build(json.loads(Path('options.json').read_text(encoding='utf8')))

