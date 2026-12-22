"""Turn film-density CC0 trees into game trees without losing the real foliage.
Blender -b --factory-startup --disable-autoexec sources/models/X/X.blend --python tools/trees.py -- OBJECT NAME CARDS SCALE
Leaves are grouped into clusters. Sixty-four real clusters are photographed with
Cycles into one atlas and placed as cards at every cluster, lit with rounded crown
normals and baked crown occlusion. Eight views of the full tree become the far level.
"""
import bpy, sys, pathlib, math, json
import numpy as np
from mathutils import Matrix, Vector
src, name, count, scale = sys.argv[sys.argv.index('--')+1:][:4]; count = int(count); scale = float(scale)
out = pathlib.Path(__file__).resolve().parents[1]/'sources/trees'; out.mkdir(parents=True, exist_ok=True)
S = bpy.context.scene; rng = np.random.default_rng(7)
tree = bpy.data.objects[src]; me = tree.data.copy()
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
me.transform(Matrix.Scale(scale, 4)); me.calc_loop_triangles()
nv = len(me.vertices); co = np.empty(nv*3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
nt = len(me.loop_triangles); tv = np.empty(nt*3, 'i4'); me.loop_triangles.foreach_get('vertices', tv); tv = tv.reshape(-1, 3)
tl = np.empty(nt*3, 'i4'); me.loop_triangles.foreach_get('loops', tl); tl = tl.reshape(-1, 3)
tm = np.empty(nt, 'i4'); me.loop_triangles.foreach_get('material_index', tm)
if me.uv_layers.active: uv = np.empty(len(me.loops)*2, 'f4'); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
else:  # applied geometry nodes keep the map as a plain attribute
    at = next(a for a in me.attributes if a.data_type in ('FLOAT2', 'FLOAT_VECTOR') and a.name != 'position' and a.domain in ('CORNER', 'POINT')); print('UV from', at.name, at.domain, at.data_type, [(a.name, a.domain, a.data_type) for a in me.attributes])
    k = 2 if at.data_type == 'FLOAT2' else 3; uv = np.empty(len(at.data)*k, 'f4'); at.data.foreach_get('vector', uv); uv = uv.reshape(-1, k)[:, :2]
    if at.domain == 'POINT': lv = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', lv); uv = uv[lv]
leaf = np.array([any(k in m.name for k in ('leaves', 'twig')) for m in me.materials])
isl = leaf[tm]; cen = co[tv].mean(1); area = np.linalg.norm(np.cross(co[tv[:, 1]]-co[tv[:, 0]], co[tv[:, 2]]-co[tv[:, 0]]), axis=1)/2
print('TREE', name, nt, 'leaf', isl.sum(), [m.name for m in me.materials], co.min(0), co.max(0))
# Thin branches travel with the foliage so cards carry their own twigs.
trunkish = np.array(['trunk' in m.name or m.name in ('island_tree_02', 'island_tree_03') for m in me.materials])
follow = ~trunkish[tm]; twig = follow & ~isl
if twig.any(): follow &= ~(twig & (area > 2.5*np.median(area[twig])))
L = np.flatnonzero(isl); pts = cen[L]; w = area[L]
def kmeans(P, k, it=14):
    sub = P[rng.choice(len(P), min(len(P), 60000), replace=False)]
    C = [sub[rng.integers(len(sub))]]; d = ((sub-C[0])**2).sum(1)
    for _ in range(k-1):
        C.append(sub[rng.choice(len(sub), p=d/d.sum())]); d = np.minimum(d, ((sub-C[-1])**2).sum(1))
    C = np.array(C)
    def near(Q):
        r = np.empty(len(Q), 'i4')
        for i in range(0, len(Q), 20000): r[i:i+20000] = ((Q[i:i+20000, None]-C[None])**2).sum(2).argmin(1)
        return r
    for _ in range(it):
        a = near(sub)
        for j in range(k):
            m = a == j
            if m.any(): C[j] = sub[m].mean(0)
    return C, near
C, near = kmeans(pts, count); lab = near(pts)
F = np.flatnonzero(follow); flab = near(cen[F])
def basis(P):
    c = P.mean(0); u, s, vt = np.linalg.svd(P-c, full_matrices=False); 
    if np.linalg.det(vt) < 0: vt[2] *= -1
    return vt
frames = []; sizes = []; mids = []
for j in range(count):
    P = pts[lab == j]
    if len(P) < 4: frames.append(np.eye(3)); sizes.append(np.zeros(2)); mids.append(C[j]); continue
    B = basis(P if len(P) < 4000 else P[rng.choice(len(P), 4000, replace=False)]); q = (P-C[j])@B.T
    lo = np.percentile(q, 1, 0); hi = np.percentile(q, 99, 0); mid = (lo+hi)/2
    frames.append(B); sizes.append((hi-lo)[:2]/2*1.12); mids.append(C[j]+mid@B)
frames = np.array(frames); sizes = np.array(sizes); mids = np.array(mids); half = sizes.max(1)
GRID = 8; order = np.argsort(-np.bincount(lab, minlength=count)); good = order[:int(count*.7)]
reps = rng.choice(good, GRID*GRID, replace=False)

# ---- atlas photograph -------------------------------------------------------
def leafmats(gain=1.0):
    made = []
    for m in me.materials:
        img = {}
        if m.use_nodes:
            for n in m.node_tree.nodes:
                if n.type == 'TEX_IMAGE' and n.image:
                    f = n.image.name.lower()
                    if 'diff' in f: img['d'] = n.image
                    elif 'alpha' in f or 'mask' in f and 'a' not in img: img['a'] = n.image
        k = bpy.data.materials.new('k'); k.use_nodes = True; N = k.node_tree; N.nodes.clear()
        o = N.nodes.new('ShaderNodeOutputMaterial'); d = N.nodes.new('ShaderNodeBsdfDiffuse'); t = N.nodes.new('ShaderNodeTexImage')
        if 'd' in img: t.image = img['d']; N.links.new(t.outputs[0], d.inputs[0])
        else: d.inputs[0].default_value = (.12, .09, .06, 1)
        if 'a' in img:
            a = N.nodes.new('ShaderNodeTexImage'); a.image = img['a']; a.image.colorspace_settings.name = 'Non-Color'
            tr = N.nodes.new('ShaderNodeBsdfTransparent'); mx = N.nodes.new('ShaderNodeMixShader')
            N.links.new(a.outputs[0], mx.inputs[0]); N.links.new(tr.outputs[0], mx.inputs[1]); N.links.new(d.outputs[0], mx.inputs[2]); N.links.new(mx.outputs[0], o.inputs[0])
        else: N.links.new(d.outputs[0], o.inputs[0])
        made.append(k)
    return made
mats = leafmats()
def build(tag, V, tris_idx):
    m = bpy.data.meshes.new(tag); n = len(tris_idx)
    m.vertices.add(n*3); m.vertices.foreach_set('co', V.reshape(-1).astype('f4')); m.loops.add(n*3); m.loops.foreach_set('vertex_index', np.arange(n*3, dtype='i4'))
    m.polygons.add(n); m.polygons.foreach_set('loop_start', np.arange(0, n*3, 3, dtype='i4')); m.polygons.foreach_set('material_index', tm[tris_idx])
    l = m.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', uv[tl[tris_idx]].reshape(-1).astype('f4'))
    for k in mats: m.materials.append(k)
    m.update(); o = bpy.data.objects.new(tag, m); S.collection.objects.link(o); return o
def shoot(path, w_px, h_px, width, center, direction=(0, 0, -1), up='Y', spp=48):
    S.render.engine = 'CYCLES'; S.cycles.device = 'GPU'; S.cycles.samples = spp; S.cycles.use_denoising = False
    S.cycles.transparent_max_bounces = 48; S.cycles.max_bounces = 3; S.cycles.diffuse_bounces = 2; S.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for d in p.devices: d.use = d.type == 'METAL'
    S.render.film_transparent = True; S.view_settings.view_transform = 'Standard'; S.render.dither_intensity = 0
    S.render.resolution_x = w_px; S.render.resolution_y = h_px; S.render.resolution_percentage = 100
    S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.render.filepath = str(path)
    wd = bpy.data.worlds.get('white') or bpy.data.worlds.new('white'); S.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = 1.25
    c = bpy.data.objects.get('cam') or bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    if c.name not in S.collection.objects: S.collection.objects.link(c)
    c.data.type = 'ORTHO'; c.data.ortho_scale = width; c.data.clip_end = 1000; d = Vector(direction).normalized()
    c.location = Vector(center)-d*200; c.rotation_euler = d.to_track_quat('-Z', up).to_euler(); S.camera = c
    bpy.ops.render.render(write_still=True)
VV = []; TT = []
for i, j in enumerate(reps):
    T = F[flab == j]; q = (co[tv[T]]-mids[j])@frames[j].T; q /= max(half[j], 1e-3)
    inside = (np.abs(q[..., :2]).max((1, 2)) < 1.0); T = T[inside]; q = q[inside]
    q[..., 0] += (i % GRID)*2.0; q[..., 1] += (i//GRID)*2.0; VV.append(q); TT.append(T)
o = build('atlas', np.concatenate(VV), np.concatenate(TT)); mid = GRID-1.0
shoot(out/f'{name}-atlas.png', 2048, 2048, GRID*2, (mid, mid, 0)); bpy.data.objects.remove(o)

# ---- far views --------------------------------------------------------------
lo, hi = co.min(0), co.max(0); tall = hi[2]-min(lo[2], 0); axis = np.array([0, 0]); rad = np.abs(co[:, :2]).max(); size = max(tall, rad*2)*1.02
idx = np.arange(nt); V = co[tv]; grid = []; stride = size
for k in range(8):
    a = k*math.pi/4; R = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]], 'f4')
    if k == 0: base = build('far', V, idx)
    n = base if k == 0 else bpy.data.objects.new(f'far{k}', base.data)
    if k: S.collection.objects.link(n)
    n.rotation_euler = (0, 0, -a); n.location = ((k % 4)*stride, (k//4)*400, -(k//4)*stride)
shoot(out/f'{name}-far.png', 2048, 1024, stride*4, (stride*1.5, 0, 0 if True else 0), (0, 1, 0), 'Z', 40)
S.render.filepath = ''
for o in list(bpy.data.objects):
    if o.name.startswith('far'): bpy.data.objects.remove(o)

# ---- cards ------------------------------------------------------------------
top = pts.max(0); bot = pts.min(0); core = np.average(pts, axis=0, weights=w); ext = (top-bot)/2+1e-3
# Crown occlusion: how much foliage sits above and outside each cluster.
mass = np.bincount(lab, weights=w, minlength=count)
def occl(P, N):
    d = C[None]-P[:, None]; r = np.linalg.norm(d, axis=2)+.05; up = (d[..., 2]/r*.75+(d*N[:, None]).sum(2)/r*.6)
    return np.exp(-(np.clip(up, 0, 1)*mass[None]/(r*r+.25)).sum(1)*.075)
pos = []; nor = []; tex = []; col = []; ind = []
for j in range(count):
    if half[j] <= 0: continue
    r = int(np.argmin(np.abs(half[reps]-half[j])+rng.random(len(reps))*half.mean()*.7)); cell = np.array([r % GRID, r//GRID])
    B = frames[j]; s = half[j]*1.1; P0 = mids[j]
    for turn in range(2 if count < 420 else 1):
        X, Y = (B[0], B[1]) if turn == 0 else (B[0], B[2]*.9+B[1]*.45)
        Y = Y/np.linalg.norm(Y); k = len(pos)
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            p = P0+(X*sx+Y*sy)*s; n = (p-core)/ext; n[2] = n[2]*.8+.35; n /= np.linalg.norm(n)
            pos.append(p); nor.append(n); u = (cell+(np.array([sx, sy])*.985+1)/2)/GRID; tex.append(u)
        ind += [k, k+1, k+2, k, k+2, k+3]
pos = np.array(pos); nor = np.array(nor); ao = occl(pos, nor); ao = ao/np.percentile(ao, 97); ao = np.clip(ao, .16, 1)
# sway weight grows with distance from the trunk and height
sway = np.clip(np.linalg.norm(pos[:, :2], axis=1)/max(ext[0], ext[1])*.6+pos[:, 2]/top[2]*.4, 0, 1)
# ---- wood -------------------------------------------------------------------
keep = np.flatnonzero(~isl); wm = bpy.data.meshes.new('wood'); used, inv = np.unique(tv[keep], return_inverse=True)
wm.from_pydata(co[used].tolist(), [], inv.reshape(-1, 3).tolist()); l = wm.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', uv[tl[keep]].reshape(-1).astype('f4'))
wm.polygons.foreach_set('material_index', tm[keep]); 
for m in me.materials: wm.materials.append(m)
wm.polygons.foreach_set('use_smooth', np.ones(len(keep), bool)); wo = bpy.data.objects.new('wood', wm); S.collection.objects.link(wo); bpy.context.view_layer.objects.active = wo
import bmesh
bm = bmesh.new(); bm.from_mesh(wm); bm.faces.ensure_lookup_table(); seen = set(); drop = []; islands = []
for f in bm.faces:
    if f.index in seen: continue
    st = [f]; seen.add(f.index); g = []
    while st:
        x = st.pop(); g.append(x)
        for e in x.edges:
            for y in e.link_faces:
                if y.index not in seen: seen.add(y.index); st.append(y)
    islands.append((sum(x.calc_area() for x in g), g))
islands.sort(key=lambda t: -t[0]); cut = 90 if count < 900 else 140
for _, g in islands[cut:]: drop += g
bmesh.ops.delete(bm, geom=drop, context='FACES'); bm.to_mesh(wm); bm.free()
n = len(wm.polygons); budget = 5200
if n > budget: m = wo.modifiers.new('d', 'DECIMATE'); m.ratio = budget/n; bpy.ops.object.modifier_apply(modifier='d')
wm = wo.data; wm.calc_loop_triangles(); T = wm.loop_triangles; k = len(T); a = np.empty(k*3, 'i4'); T.foreach_get('vertices', a); b = np.empty(k*3, 'i4'); T.foreach_get('loops', b); mi = np.empty(k, 'i4'); T.foreach_get('material_index', mi)
vc = np.empty(len(wm.vertices)*3, 'f4'); wm.vertices.foreach_get('co', vc); vn = np.empty(len(wm.vertices)*3, 'f4'); wm.vertices.foreach_get('normal', vn); wu = np.empty(len(wm.loops)*2, 'f4'); wm.uv_layers.active.data.foreach_get('uv', wu)
wp = vc.reshape(-1, 3)[a]; wn = vn.reshape(-1, 3)[a]; wt = wu.reshape(-1, 2)[b]
wao = np.clip(occl(wp, wn)*1.1, .2, 1); th = np.repeat(trunkish[mi], 3)
def yup(P): return np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1).astype('f4')
np.savez(out/f'{name}.npz', pos=yup(pos), nor=yup(nor), uv=np.array(tex, 'f4'), ao=ao.astype('f4'), sway=sway.astype('f4'), idx=np.array(ind, 'u4'),
    wpos=yup(wp), wnor=yup(wn), wuv=wt.astype('f4'), wao=wao.astype('f4'), wtrunk=th, size=np.float32(size), height=np.float32(tall))
def tex_of(key):
    for i, m in enumerate(me.materials):
        if bool(trunkish[i]) == key and not leaf[i]:
            for nn in m.node_tree.nodes:
                if nn.type == 'TEX_IMAGE' and nn.image and 'diff' in nn.image.name.lower(): return bpy.path.abspath(nn.image.filepath)
print('DONE', name, 'cards', len(ind)//6, 'wood', k, 'size', size, json.dumps({'trunk': tex_of(True), 'branch': tex_of(False)}), flush=True)
