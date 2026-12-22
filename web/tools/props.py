"""Decimate CC0 scans and props to game budgets and export GLB with their maps.
tools/bl.sh --python tools/props.py -- SLUG NAME OBJECT_REGEX TRIANGLES [join]
"""
import bpy, sys, re, pathlib
from mathutils import Vector, Matrix
slug, name, rx, tris = sys.argv[sys.argv.index('--')+1:][:4]; root = pathlib.Path(__file__).resolve().parents[1]
bpy.ops.wm.open_mainfile(filepath=str(root/f'sources/models/{slug}/{slug}.blend'), use_scripts=False)
objs = [o for o in bpy.data.objects if o.type == 'MESH' and re.fullmatch(rx, o.name)]
print('PICK', name, [o.name for o in objs]); dg = bpy.context.evaluated_depsgraph_get(); made = []
for o in objs:
    m = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); m.transform(o.matrix_world); n = bpy.data.objects.new(o.name+'x', m); made.append(n)
for o in list(bpy.data.objects):
    if o not in made: bpy.data.objects.remove(o, do_unlink=True)
for o in made: bpy.context.scene.collection.objects.link(o)
bpy.ops.object.select_all(action='DESELECT')
for o in made: o.select_set(True)
bpy.context.view_layer.objects.active = made[0]
if len(made) > 1: bpy.ops.object.join()
o = bpy.context.view_layer.objects.active; n = sum(len(p.vertices)-2 for p in o.data.polygons)
if n > int(tris): d = o.modifiers.new('d', 'DECIMATE'); d.ratio = int(tris)/n; bpy.ops.object.modifier_apply(modifier='d')
P = [v.co for v in o.data.vertices]; lo = Vector([min(p[i] for p in P) for i in range(3)]); hi = Vector([max(p[i] for p in P) for i in range(3)])
o.data.transform(Matrix.Translation(-Vector(((lo.x+hi.x)/2, (lo.y+hi.y)/2, lo.z)))); o.name = name
for p in o.data.polygons: p.use_smooth = True
(root/'sources/props').mkdir(exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(root/f'sources/props/{name}.glb'), export_format='GLB', use_selection=True, export_yup=True)
print('PROP', name, n, '->', sum(len(p.vertices)-2 for p in o.data.polygons), [round(x, 2) for x in hi-lo], [m.name for m in o.data.materials])
