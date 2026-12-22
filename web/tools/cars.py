"""Game-ready cars from the licensed .blend files (kept outside Git).
Blender -b --factory-startup --disable-autoexec --python tools/cars.py -- NAME OUTPUT_DIR
Every part is sorted into a small set of named surfaces; src/cars.js owns the
physically based shading for those names. Nose ends up at glTF +Z, ground at 0.
"""
import bpy, sys, math, pathlib, bmesh, re
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
name, out = sys.argv[sys.argv.index('--')+1:][:2]
lib = pathlib.Path.home()/'blenderkit_data/models'
SRC = {'sedan':'generic-sport-se_*', 'coupe':'generic-sportsca_*', 'muscle':'muscle-car_*', 'pickup':'jotun-*', 'gt':'concept-styled-s_*'}
# Type 4 by Jorgeferrer is CC0: https://blendswap.com/blend/33230
blend = pathlib.Path('sources/models/type4/type4.blend') if name == 'type4' else next(next(lib.glob(SRC[name])).glob('*.blend'))
bpy.ops.wm.open_mainfile(filepath=str(blend), use_scripts=False)
SKIP = {'Roundcube.001', 'Roundcube.002', 'camera', 'stub', 'number'} | ({'Plane.003', 'SUB_D.030', 'SUB_D.005', 'Cube.004', 'Cube.002'} if name == 'type4' else set())
# Maker names and badges never ship.
MARKS = re.compile(r'retopo_text|jotun|retopo_plane.002|logo|emblem|badge|wordmark', re.I)
sub = {'sedan':2, 'pickup':2, 'coupe':2, 'muscle':2, 'gt':2, 'type4':3}[name]
parts = []
for o in bpy.data.objects:
    if o.type == 'MESH' and (name == 'gt' or not o.hide_render) and o.name not in SKIP:
        for m in o.modifiers:
            if m.type == 'BOOLEAN' and m.object and MARKS.search(m.object.name): m.show_viewport = m.show_render = False; print('MARK cut', o.name)
            if m.type == 'SUBSURF': m.levels = m.render_levels = min(m.levels, 1 if o.name in ('Circle.008', 'Circle.003') else 3 if o.name.startswith('SUB_D') else 2) if name == 'type4' else min(max(m.levels, m.render_levels), sub)
deps = bpy.context.evaluated_depsgraph_get(); deps.update()
keep = []
for o in list(bpy.data.objects):
    if o.type != 'MESH' or (name != 'gt' and o.hide_render) or o.name in SKIP: continue
    if MARKS.search(o.name) or (o.data.materials and all(m and re.search(r'emblem|logo', m.name, re.I) for m in o.data.materials)): print('MARK', o.name); continue
    me = bpy.data.meshes.new_from_object(o.evaluated_get(deps), depsgraph=deps, preserve_all_data_layers=True)
    if not len(me.polygons): continue
    me.transform(o.matrix_world)
    if o.matrix_world.determinant() < 0: me.flip_normals()
    keep.append((o.name, me))
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
for n, me in keep:
    o = bpy.data.objects.new(n, me); bpy.context.scene.collection.objects.link(o); parts.append(o)

def surface(raw, obj):
    n = raw.lower(); ob = obj.lower()
    if name == 'pickup' and ob.startswith('tire'): return 'rubber'
    if 'emissive tl' in n: return 'tail'
    if name == 'type4':
        if n.startswith('car paint'): return {'003': 'paint', '007': 'paint', '019': 'glass', '020': 'glass'}.get(n[-3:], 'gloss')
        if n.startswith('carbon'): return 'carbon'
        if n.startswith('brake_disc') or n.startswith('black matte'): return 'chrome'
        if n == 'green.004': return 'paint'
        k = int(n[-3:]) if re.match(r'material\.\d{3}$', n) else -1
        for s_, ks in {'rubber': (16, 45), 'head': (2, 3, 21), 'lens': (10,), 'alloy': (4, 15, 18, 19, 24, 26, 28, 32, 44), 'chrome': (31, 43), 'gloss': (35, 5, 6, 22), 'trim': (9, 48)}.items():
            if k in ks: return s_
        return 'carbon'
    if name == 'gt':
        if 'main body black' in n: return 'paint'
        if 'main body 2' in n: return 'panel'
        if 'lamp cover' in n or 'main lamp covers' in n: return 'lens'
        if 'rear lights' in n or 'brake' in n: return 'tail'
        if 'interior' in n and 'light' in n: return 'interior'
        if 'emission' in n or 'light emission' in n: return 'head'
        if 'indicat' in n: return 'amber'
        if 'window' in n or 'glass' in n: return 'glass'
        if 'screen' in n: return 'interior'
        if 'tyre' in n or 'charcoal' in n: return 'rubber'
        if 'alloy' in n: return 'alloy'
        if 'metal' in n: return 'chrome'
        if 'grill' in n: return 'grille'
        if 'leather' in n or 'interior' in n: return 'interior'
        return 'trim'
    if name == 'muscle':
        if n.startswith('car paint.003'): return 'paint'
        if n.startswith('car paint'): return 'chrome'
        if n.startswith('material.003'): return 'glass'
    if 'red' in n and 'glass' in n or 'red car lights' in n: return 'tail'
    if 'drl' in n or 'led' in n.split('.')[0].split() or n.startswith('led') or 'emissive' in n or 'emission' in n: return 'head'
    if 'indicator' in n or 'orange' in n: return 'amber'
    if 'carlight' in n: return 'reflector'
    if 'paint' in n:
        if name == 'pickup' and not n.startswith('car paint'): return 'trim'
        if 'rim' in n: return 'alloy'
        if re.match(r'^(grey|blue|white|red|black) paint', n): return 'trim'
        return 'paint'
    if 'caliper' in n: return 'caliper'
    if 'glass' in n or 'sunroof' in n: return 'glass'
    if 'rubber' in n or 'sidewall' in n: return 'rubber'
    if 'wheel' in n and 'arch' not in n or 'alumini' in n or 'rim' in n.split(): return 'alloy'
    if any(x in n for x in ('chrome', 'nickel', 'steel', 'mirror')) or n.startswith('metal'): return 'chrome'
    if 'carbon' in n: return 'carbon'
    if any(x in n for x in ('leather', 'fabric', 'cloth', 'burlington', 'seat', 'interior', 'alcantara')): return 'interior'
    if any(x in n for x in ('license', 'licence', 'plate')): return 'plate'
    if 'mesh' in n or 'grill' in n: return 'grille'
    if 'piano' in n or 'lack' in n or 'gloss' in n: return 'gloss'
    return 'trim'
seen = {}; pool = {}
for o in parts:
    for i, m in enumerate(o.data.materials):
        s = surface(m.name if m else 'none', o.name); seen.setdefault(s, set()).add(m.name if m else 'none')
        if s not in pool: pool[s] = bpy.data.materials.new('surface_'+s)
        o.data.materials[i] = pool[s]
for s, m in pool.items(): m.name = s
print('SURFACES', {k: sorted(v) for k, v in seen.items()})

if name == 'gt':
    P = [v.co for o in parts for v in o.data.vertices]
    lo = Vector([min(v[i] for v in P) for i in range(3)]); hi = Vector([max(v[i] for v in P) for i in range(3)])
    k = 4.65/(hi.y-lo.y); c = (lo+hi)/2
    for o in parts:
        wheel = 'tyres' in o.name or 'alloys' in o.name; hub = sum(v.co.y for v in o.data.vertices)/len(o.data.vertices)
        for v in o.data.vertices:
            p = v.co; y = (hub-c.y)+(p.y-hub)*.86 if wheel else p.y-c.y
            v.co = Vector((-(p.x-c.x)*k*.82, -y*k, (p.z-lo.z)*k*.86))
    more = []
    for o in list(parts):
        if 'tyres' not in o.name and 'alloys' not in o.name: continue
        for sgn in (-1, 1):
            me = o.data.copy(); bm = bmesh.new(); bm.from_mesh(me)
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.x*sgn < 0], context='VERTS'); bm.to_mesh(me); bm.free()
            n = bpy.data.objects.new(o.name+str(sgn), me); bpy.context.scene.collection.objects.link(n); more.append(n)
        parts.remove(o); bpy.data.objects.remove(o, do_unlink=True)
    parts += more
elif name == 'type4':
    # The source nose is +X; a slight tilt puts both axles on one road plane.
    base = Matrix.Rotation(-math.pi/2, 4, 'Z') @ Matrix.Translation((.068, 0, .043)) @ Matrix.Rotation(-.00584, 4, 'Y')
    for o in parts: o.data.transform(base)
    lamps = bpy.data.materials['head']; tail = bpy.data.materials.new('tail')
    for o in list(parts):
        slots = [i for i, m in enumerate(o.data.materials) if m == lamps]
        if slots:
            o.data.materials.append(tail); t = len(o.data.materials)-1
            for p in o.data.polygons:
                if p.material_index in slots and p.center.y > 0: p.material_index = t
        if o.name in {'Plane.014', 'Plane.010', 'Circle.008', 'Circle.003'} or (o.name.startswith('uploads files') and o.name[-3:] in ('043', '067', '002', '003')):
            for sgn in (-1, 1):
                me = o.data.copy(); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.x*sgn < 0], context='VERTS'); bm.to_mesh(me); bm.free()
                n = bpy.data.objects.new(o.name+str(sgn), me); bpy.context.scene.collection.objects.link(n); parts.append(n)
            parts.remove(o); bpy.data.objects.remove(o, do_unlink=True)
elif name == 'muscle':
    for o in parts: o.data.transform(Matrix.Rotation(math.pi, 4, 'Z'))
bpy.context.view_layer.update()
def box(objs):
    P = [Vector(c) for o in objs for c in o.bound_box]
    return Vector([min(p[i] for p in P) for i in range(3)]), Vector([max(p[i] for p in P) for i in range(3)])
lo, hi = box(parts); shift = Vector(((lo.x+hi.x)/2, (lo.y+hi.y)/2, lo.z if name != 'type4' else .0))
if name == 'type4': shift.z = (base @ Vector((1.348, 0, .332))).z-.332
for o in parts: o.data.transform(Matrix.Translation(-shift))
bpy.context.view_layer.update()
if name == 'type4':
    for o in parts:
        if o.name.startswith('Cube.001'):
            bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if max(v.co.z for v in f.verts) < .1], context='FACES'); bm.to_mesh(o.data); bm.free()
# Tyres locate the hubs: rubber with a round side profile near the ground.
hubs = {}
for o in parts:
    a, b = box([o]); d = b-a
    if any(m and m.name == 'rubber' for m in o.data.materials) and .5 < d.y < .95 and abs(d.y-d.z) < .12 and d.x < .5 and a.z < .1:
        c = (a+b)/2; key = ('F' if c.y < 0 else 'R')+('L' if c.x < 0 else 'R')
        if key not in hubs or d.y > hubs[key][1]: hubs[key] = (c, d.y)
if name == 'type4':
    for x, y, z, k in ((1.348, .956, .332, 'F'), (-1.634, .946, .382, 'R')):
        for sgn in (-1, 1): c = base @ Vector((x, sgn*y, z))-shift; hubs[k+('L' if c.x < 0 else 'R')] = (c, z*2)
print('HUBS', {k: ([round(x, 3) for x in v[0]], round(v[1], 3)) for k, v in hubs.items()})
groups = {'body': []}
for o in parts:
    a, b = box([o]); c = (a+b)/2; d = b-a; g = 'body'
    for k, (h, dia) in hubs.items():
        if (c-h).length < .3 and max(d.y, d.z) < dia+.03 and d.x < .55 and not any(m and m.name == 'caliper' for m in o.data.materials) and 'arch' not in o.name.lower(): g = 'wheel'+k
    groups.setdefault(g, []).append(o)

# Shading normals are read back from the untouched surface: each corner looks slightly
# inside its own face, so hard edges keep the normal of the side they belong to.
def corner_normals(me): a = np.empty(len(me.loops)*3, np.float32); me.corner_normals.foreach_get('vector', a); return a.reshape(-1, 3)
class Source:
    def __init__(self, me):
        me.calc_loop_triangles(); self.co = [v.co.copy() for v in me.vertices]; self.t = [tuple(t.vertices) for t in me.loop_triangles]; self.l = [tuple(t.loops) for t in me.loop_triangles]; self.n = corner_normals(me); self.bvh = BVHTree.FromPolygons(self.co, self.t)
    def at(self, p, fn):
        q, n, i, d = self.bvh.find_nearest(p)
        if i is None: return fn
        if n.dot(fn) < .35:
            best = None
            for q2, n2, i2, d2 in self.bvh.find_nearest_range(p, d+.012):
                if n2.dot(fn) > .5 and (best is None or d2 < best[3]): best = (q2, n2, i2, d2)
            if best is None: return fn
            q, n, i, d = best
        a, b, c = (self.co[k] for k in self.t[i]); v0, v1, v2 = b-a, c-a, q-a; d00, d01, d11, d20, d21 = v0.dot(v0), v0.dot(v1), v1.dot(v1), v2.dot(v0), v2.dot(v1); den = d00*d11-d01*d01
        if abs(den) < 1e-18: return fn
        v = (d11*d20-d01*d21)/den; w = (d00*d21-d01*d20)/den; m = self.n[list(self.l[i])]; r = Vector(m[0]*(1-v-w)+m[1]*v+m[2]*w)
        return r.normalized() if r.length > 1e-4 and r.dot(fn) > .1 else fn
sources = {}
def stamp(c, o, reduced):
    me = c.data
    if not reduced: out = corner_normals(me)
    else:
        if o.name not in sources: sources[o.name] = Source(o.data)
        src = sources[o.name]; out = np.empty((len(me.loops), 3), np.float32)
        for p in me.polygons:
            fn = p.normal; mid = p.center
            for l in p.loop_indices: out[l] = src.at(me.vertices[me.loops[l].vertex_index].co.lerp(mid, .06), fn)
    a = me.attributes.new('keep_normal', 'FLOAT_VECTOR', 'CORNER'); a.data.foreach_set('vector', out.ravel())
# Exported whole; tools/thin.mjs makes the lighter versions without losing the shading.
def budgeted(target, tag):
    made = []
    for g, objs in groups.items():
        tris = [sum(len(p.vertices)-2 for p in o.data.polygons) for o in objs]
        quota = target*(.8 if g == 'body' else .05)
        # Exterior paint and glass earn a larger share than hidden mechanicals.
        weight = [(n**.62)*(3.2 if any(m and m.name in ('paint', 'glass', 'lens', 'tail') for m in o.data.materials) else 1) for n, o in zip(tris, objs)]
        total = sum(weight); copies = []
        for o, n, w in zip(objs, tris, weight):
            reduced = False; c = o.copy(); c.data = o.data.copy(); bpy.context.scene.collection.objects.link(c); want = quota*w/total
            if n > want and n > 60:
                bpy.context.view_layer.objects.active = c
                m = c.modifiers.new('d', 'DECIMATE'); m.ratio = max(.004, want/n); bpy.ops.object.modifier_apply(modifier='d')
                reduced = True
            stamp(c, o, reduced)
            copies.append(c)
        bpy.ops.object.select_all(action='DESELECT')
        for c in copies: c.select_set(True)
        bpy.context.view_layer.objects.active = copies[0]
        if len(copies) > 1: bpy.ops.object.join()
        j = bpy.context.view_layer.objects.active; j.name = g
        k = np.empty(len(j.data.loops)*3, np.float32); j.data.attributes['keep_normal'].data.foreach_get('vector', k); j.data.normals_split_custom_set(k.reshape(-1, 3)); j.data.attributes.remove(j.data.attributes['keep_normal'])
        while len(j.data.uv_layers) > 1: j.data.uv_layers.remove(j.data.uv_layers[-1])
        for a in list(j.data.color_attributes): j.data.color_attributes.remove(a)
        if g != 'body':
            bpy.context.scene.cursor.location = hubs[g[5:]][0]; bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
        made.append(j)
    bpy.ops.object.select_all(action='DESELECT')
    for j in made: j.select_set(True)
    f = f'{out}/{name}{tag}.glb'
    bpy.ops.export_scene.gltf(filepath=f, export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_materials='EXPORT', export_image_format='NONE')
    print('LOD', tag, [(j.name, sum(len(p.vertices)-2 for p in j.data.polygons)) for j in made], flush=True)
    for j in made: bpy.data.objects.remove(j, do_unlink=True)
budgeted(10**12, '')
