# SPDX-License-Identifier: GPL-2.0-only
# Run in an empty Blender session. No network, no installation.
from pathlib import Path
import json
import math
import bpy
import bmesh

# Thomas Kole, Seams to Sewing Pattern, op_quick_clothsim.py (GPL-2.0)
# https://github.com/fjardon/thomaskole-blender-seams-to-sewing-pattern
# Source blob 16f02952d0eec3d20d6fd6dbfc522ed8ffd542d8
import bpy
from bpy.types import Operator
from bpy.props import (
    BoolProperty,
    EnumProperty,
    FloatProperty,
    FloatVectorProperty,
    IntProperty,
)


class ObjectModeOperator:
    @classmethod
    def poll(cls, context):
        return context.mode == 'OBJECT'

class QuickClothsim(ObjectModeOperator, Operator):
    """Add clothsim setup to the selected objects"""
    bl_idname = "object.quick_clothsim"
    bl_label = "Quick Clothsim"
    bl_options = {'REGISTER', 'UNDO'}

    use_sewing: BoolProperty(
        name="Sewing",
        description="Enable Shape > Sewing",
        default=True,
    )
    use_gravity: BoolProperty(
        name="Gravity",
        description="Use world gravity",
        default=False,
    )
    pressure_style: EnumProperty(
        name="Pressure",
        items=(
            ('OFF', "Off", "No pressure"),
            ('MEDIUM', "Medium", "Medium pressure"),
            ('HIGH', "High", "High pressure")
        ),
        default='MEDIUM',
    )
    air_visc: BoolProperty(
        name="Increase Air Viscosity",
        description="Increas Physical Properties > Air Viscosity. Use when the objects collapses in on itself during simulation",
        default=True,
    )

    def execute(self, context):
        objects = bpy.context.selected_objects
        if objects is not None :
            for obj in objects:
                    cloth_mod = obj.modifiers.new(name = 'Cloth', type = 'CLOTH')
                    #pressure
                    if (self.pressure_style != 'OFF'):
                        cloth_mod.settings.use_pressure = True
                    if (self.pressure_style == 'MEDIUM'):
                        cloth_mod.settings.uniform_pressure_force = 10
                    if (self.pressure_style == 'HIGH'):
                        cloth_mod.settings.uniform_pressure_force = 50
                        
                    #sewing
                    cloth_mod.settings.use_sewing_springs = self.use_sewing
                    if (self.pressure_style == 'MEDIUM'):
                        cloth_mod.settings.sewing_force_max = 5
                    if (self.pressure_style == 'HIGH'):
                        cloth_mod.settings.sewing_force_max = 15
                    
                    #viscosity
                    if (self.air_visc == True):
                        cloth_mod.settings.air_damping = 10
                    if (self.use_gravity == False):
                        cloth_mod.settings.effector_weights.gravity = 0
        return {'FINISHED'}


ROOT = Path(__file__).resolve().parent


def mesh_object(name, points, edges, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, edges, faces)
    if mesh.validate():
        raise ValueError("Invalid mesh data")
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    return obj


def inspect(obj):
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    bm = bmesh.new()
    try:
        bm.from_mesh(evaluated.data)
        return dict(volume_mm3=bm.calc_volume(), faces=len(bm.faces),
                    nonmanifold=sum(not e.is_manifold for e in bm.edges),
                    euler=len(bm.verts)-len(bm.edges)+len(bm.faces))
    finally:
        bm.free()


def finish(name, color, stone=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    rgb = tuple((int(color[k:k+2], 16) / 255) ** 2.2 for k in (1, 3, 5)) + (1,)
    mat.diffuse_color = rgb
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = rgb
    shader.inputs['Metallic'].default_value = 0 if stone else 1
    shader.inputs['Roughness'].default_value = .05 if stone else .17
    if stone:
        shader.inputs['Transmission Weight'].default_value = .85
        shader.inputs['IOR'].default_value = 2.38
    return mat


def settings(data, band):
    from mathutils.bvhtree import BVHTree
    metal = finish('Metal', data['metal'])
    band.data.materials.append(metal)
    stones, overlaps = {}, []
    report_path = Path(__file__).resolve().parent / 'gem-report.json'
    groups = json.loads(report_path.read_text('utf-8'))['gems'] if report_path.is_file() else []
    inventory = {code: g for g in groups for code in g['ids']}
    for seat in data['seats']:
        key = seat['id']
        parent = bpy.data.objects.new('Seat-' + key, None)
        bpy.context.collection.objects.link(parent)
        center = next(o for o in seat['objects'] if o['name'] == 'faceted-stone')['vertices']
        parent.location = [sum(v[j] for v in center)/len(center) for j in range(3)]
        for part in seat['objects']:
            vertices = part['vertices']
            faces = part['faces']
            gem = part['name'] == 'faceted-stone'
            if gem:
                tree = BVHTree.FromPolygons(vertices, faces, all_triangles=True)
                for name, other in stones.items():
                    if other.overlap(tree):
                        overlaps.append([key, name])
                stones[key] = tree
            obj = mesh_object(key+'-'+part['name'], vertices, [], faces)
            obj.data.materials.append(finish(key, seat['color'], True) if gem else metal)
            if gem and key in inventory:
                record = inventory[key]
                obj['WEAVEME_ID'] = key
                obj['WEAVEME_CUT'] = record['cut']
                obj['WEAVEME_STONE_SAMPLE'] = record['stone']
                if record['ct'] is not None:
                    obj['WEAVEME_ESTIMATE_CT'] = record['ct']
            obj.parent = parent
            obj.location = -parent.location
            obj.select_set(False)
    bpy.context.view_layer.objects.active = band
    return dict(stones=len(stones), stone_surface_overlaps=overlaps)


def make_ring(data):
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 0.001
    scene.unit_settings.length_unit = 'MILLIMETERS'
    band = mesh_object('Shank', data['vertices'], [], data['faces'])
    bm = bmesh.new()
    bm.from_mesh(band.data)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.00001)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(band.data)
    bm.free()
    before = inspect(band)
    for hole in data['holes']:
        a, r = hole['angle'], hole['r']
        mid = (hole['start'] + hole['end']) / 2
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=r, depth=hole['end']-hole['start'],
            location=(mid*math.sin(a), mid*math.cos(a), hole['z']),
            rotation=(-math.pi/2, 0, -a))
        drill = bpy.context.object
        drill.name = 'Bore-' + hole['id']
        drill.display_type = 'WIRE'
        drill.hide_render = True
        drill.hide_set(True)
        mod = band.modifiers.new(drill.name, 'BOOLEAN')
        mod.operation = 'DIFFERENCE'
        mod.object = drill
        mod.solver = 'EXACT'
    bpy.context.view_layer.objects.active = band
    band.select_set(True)
    bpy.context.view_layer.update()
    after = inspect(band)
    ok = not before['nonmanifold'] and not after['nonmanifold'] and after['volume_mm3'] > 0
    ok = ok and after['euler'] == -2*len(data['holes'])
    if data['holes']:
        ok = ok and after['volume_mm3'] < before['volume_mm3']
    report = dict(before=before, after=after, holes=len(data['holes']), topology_ok=ok)
    if not ok:
        raise ValueError('Check bore topology: ' + str(report))
    report.update(settings(data, band))
    return report


def make_paper(data):
    obj = mesh_object('Pattern', data['vertices'], data['seams'], data['faces'])
    mesh = obj.data
    uv = mesh.uv_layers.new(name='Pattern')
    for loop in mesh.loops:
        uv.data[loop.index].uv = data['uv'][loop.vertex_index]
    boundary = set()
    for face in mesh.polygons:
        for e in face.edge_keys:
            boundary.symmetric_difference_update([e])
    for edge in mesh.edges:
        edge.use_seam = edge.key in boundary
    for name, indices in data['groups'].items():
        obj.vertex_groups.new(name=name).add(indices, 1, 'REPLACE')
    obj.shape_key_add(name='Flat')
    mounted = obj.shape_key_add(name='Mounted preview')
    for point, value in zip(mounted.data, data['mounted']):
        point.co = value
    bpy.utils.register_class(QuickClothsim)
    try:
        bpy.ops.object.quick_clothsim(use_sewing=True, use_gravity=False, pressure_style='OFF')
    finally:
        bpy.utils.unregister_class(QuickClothsim)
    obj.modifiers[-1].show_viewport = False
    obj.modifiers[-1].show_render = False
    mesh.update()
    return dict(pieces=len(data['groups']), sewing_edges=sum(e.is_loose for e in mesh.edges),
                boundary=len(boundary), faces=len(mesh.polygons), unit=data['unit'])


def main():
    data = json.loads((ROOT / 'design.json').read_text(encoding='utf-8'))
    target = ROOT / 'WEAVEME.blend'
    if target.exists() or (ROOT / 'report.json').exists():
        raise FileExistsError('Use a new output directory')
    if not bpy.app.background:
        raise RuntimeError('Run with blender --background in a separate process')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    report = make_ring(data) if data['kind'] == 'ring' else make_paper(data)
    bpy.ops.wm.save_as_mainfile(filepath=str(target))
    (ROOT / 'report.json').write_text(json.dumps(report, indent=2))
    print(report)


if __name__ == '__main__':
    main()
