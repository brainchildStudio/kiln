# 3D 작업대 기본 3D 아이콘 10개. 곰 샘플(sample-chars.py)과 같은 무광 클레이 결.
# blender -b -P scripts/sample-icons.py  ->  public/samples/3d/icon-*.glb, icon-*.png
import bpy, bmesh, math, os
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "samples", "3d")
TARGET = 1.6  # 가장 긴 변

def hex_rgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return [(x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1]

_mats = {}
def mat(hexc, rough=0.85):
    if hexc not in _mats:
        m = bpy.data.materials.new(hexc)
        m.use_nodes = True
        p = m.node_tree.nodes["Principled BSDF"]
        p.inputs["Base Color"].default_value = hex_rgb(hexc)
        p.inputs["Roughness"].default_value = rough
        _mats[hexc] = m
    return _mats[hexc]

def shade(o, bevel=0.0, seg=3, sub=0):
    for f in o.data.polygons: f.use_smooth = True
    if bevel:
        b = o.modifiers.new("bevel", "BEVEL"); b.width = bevel; b.segments = seg; b.limit_method = "ANGLE"
    if sub:
        s = o.modifiers.new("sub", "SUBSURF"); s.levels = sub; s.render_levels = sub
    return o

def box(parts, size, loc, hexc, bevel=0.04, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object; o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(mat(hexc)); parts.append(shade(o, bevel))
    return o

def ball(parts, r, loc, hexc, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=r, location=loc)
    o = bpy.context.object; o.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(mat(hexc)); parts.append(shade(o))
    return o

def cyl(parts, r, h, loc, hexc, rot=(0, 0, 0), bevel=0.03):
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=r, depth=h, location=loc, rotation=rot)
    o = bpy.context.object
    o.data.materials.append(mat(hexc)); parts.append(shade(o, bevel))
    return o

def torus(parts, major, minor, loc, hexc, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=40, minor_segments=14, location=loc, rotation=rot)
    o = bpy.context.object
    o.data.materials.append(mat(hexc)); parts.append(shade(o))
    return o

def lathe(parts, prof, hexc, seg=36):
    """(반지름, 높이) 단면을 z 축으로 돌려 만든 그릇. 세분화로 둥글린다."""
    me = bpy.data.meshes.new("lathe"); bm = bmesh.new()
    vs = [bm.verts.new((r, 0, z)) for r, z in prof]
    for a, b in zip(vs, vs[1:]): bm.edges.new((a, b))
    bmesh.ops.spin(bm, geom=bm.verts[:] + bm.edges[:], cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=seg)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new("lathe", me); bpy.context.collection.objects.link(o)
    o.data.materials.append(mat(hexc)); parts.append(shade(o, sub=1))
    return o

def extruded(parts, pts, depth, hexc, bevel=0.05):
    """x-z 평면의 다각형을 y 방향으로 두껍게."""
    me = bpy.data.meshes.new("ex"); bm = bmesh.new()
    vs = [bm.verts.new((x, 0, z)) for x, z in pts]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    ex = [v for v in r["geom"] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=ex, vec=(0, depth, 0))
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, -depth / 2, 0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new("ex", me); bpy.context.collection.objects.link(o)
    o.data.materials.append(mat(hexc)); parts.append(shade(o, bevel, 3, 1))
    return o

# ---- 아이콘들. 앞이 -y, 위가 +z ----
def bell(p):
    c = "#e2677f"
    lathe(p, [(0.0, 0.95), (0.16, 0.93), (0.32, 0.84), (0.44, 0.6), (0.5, 0.3), (0.58, 0.0), (0.74, -0.14), (0.74, -0.24), (0.0, -0.24)], c)
    ball(p, 0.14, (0, 0, 1.0), "#c94e68")
    ball(p, 0.18, (0, 0, -0.3), "#c94e68")

def card(p):
    box(p, (1.7, 0.1, 1.08), (0, 0, 0), "#2b6cff", 0.06)
    box(p, (1.7, 0.012, 0.2), (0, -0.056, 0.3), "#1b3f99", 0.0)
    box(p, (0.3, 0.02, 0.22), (-0.5, -0.06, -0.05), "#e9c46a", 0.04)
    for i, w in enumerate((0.8, 0.5)):
        box(p, (w, 0.02, 0.07), (0.05 + w / 2 - 0.4 + 0.15, -0.06, -0.32 - i * 0.16), "#a9c2ff", 0.03)

def chart(p):
    box(p, (1.7, 0.5, 0.12), (0, 0, -0.64), "#d9e6df", 0.05)
    for i, (h, c) in enumerate(((0.6, "#8fd1b0"), (1.0, "#62b58b"), (1.45, "#3f9068"))):
        box(p, (0.42, 0.34, h), (-0.5 + i * 0.5, 0, -0.58 + h / 2), c, 0.07)

def gift(p):
    c, rb = "#d6b84f", "#e2677f"
    box(p, (1.2, 1.2, 0.8), (0, 0, -0.3), c, 0.06)
    box(p, (1.32, 1.32, 0.28), (0, 0, 0.24), "#e2c765", 0.06)
    box(p, (0.24, 1.34, 0.82), (0, 0, -0.3), rb, 0.04)
    box(p, (0.26, 1.36, 0.3), (0, 0, 0.24), rb, 0.04)
    box(p, (1.34, 0.26, 0.3), (0, 0, 0.24), rb, 0.04)
    for s in (-1, 1):
        ball(p, 0.26, (0.26 * s, 0, 0.55), rb, (1, 0.6, 0.7))
    ball(p, 0.14, (0, 0, 0.45), "#c94e68")

def coin(p):
    cyl(p, 0.8, 0.2, (0, 0, 0), "#e8a33d", (math.pi / 2, 0, 0), 0.05)
    torus(p, 0.58, 0.05, (0, -0.11, 0), "#f1c15f", (math.pi / 2, 0, 0))
    cyl(p, 0.4, 0.04, (0, -0.11, 0), "#f1c15f", (math.pi / 2, 0, 0), 0.01)
    box(p, (0.14, 0.05, 0.4), (0, -0.14, 0), "#e8a33d", 0.02)

def home(p):
    wall, roof = "#efe6d6", "#8f7ae0"
    box(p, (1.2, 0.95, 0.8), (0, 0, -0.3), wall, 0.05)
    extruded(p, [(-0.6, 0.1), (0.6, 0.1), (0, 0.64)], 0.9, wall, 0.02)
    for s in (-1, 1):
        box(p, (1.0, 1.1, 0.16), (0.38 * s, 0, 0.4), roof, 0.04, (0, math.radians(38 * s), 0))
    box(p, (0.3, 0.06, 0.5), (0, -0.5, -0.5), roof, 0.04)
    box(p, (0.28, 0.06, 0.28), (-0.38, -0.5, -0.2), "#bcd8f4", 0.03)
    box(p, (0.2, 0.2, 0.4), (0.42, 0.15, 0.55), "#c9553d", 0.03)

def lock(p):
    box(p, (1.2, 0.55, 0.9), (0, 0, -0.3), "#f0a43a", 0.12)
    torus(p, 0.34, 0.1, (0, 0, 0.17), "#b8bec7", (math.pi / 2, 0, 0))
    cyl(p, 0.09, 0.08, (0, -0.3, -0.2), "#3b2b22", (math.pi / 2, 0, 0), 0.01)
    box(p, (0.09, 0.08, 0.3), (0, -0.3, -0.38), "#3b2b22", 0.01)

def heart(p):
    pts = []
    for i in range(36):
        t = math.tau * i / 36
        pts.append((16 * math.sin(t) ** 3 / 19, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 19))
    extruded(p, pts, 0.5, "#ee6f8a", 0.1)

def chat(p):
    box(p, (1.7, 0.5, 1.1), (0, 0, 0.1), "#5bb5e0", 0.3)
    box(p, (0.34, 0.4, 0.34), (-0.5, 0, -0.5), "#5bb5e0", 0.06, (0, math.radians(45), 0))
    for k in (-1, 0, 1):
        ball(p, 0.1, (0.4 * k, -0.27, 0.1), "#ffffff", (1, 0.5, 1))

def star(p):
    pts = []
    for i in range(10):
        a = math.pi / 2 + i * math.pi / 5; r = 0.85 if i % 2 == 0 else 0.4
        pts.append((r * math.cos(a), r * math.sin(a)))
    extruded(p, pts, 0.32, "#f2c14e", 0.07)

ICONS = [
    ("bell", "알림 종", bell), ("card", "카드", card), ("chart", "차트 막대", chart), ("gift", "선물", gift),
    ("coin", "동전", coin), ("home", "집", home), ("lock", "자물쇠", lock), ("heart", "하트", heart),
    ("chat", "말풍선", chat), ("star", "별", star),
]

def bbox(parts):
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    pts = []
    for o in parts:
        pts += [o.matrix_world @ Vector(c) for c in o.evaluated_get(dg).bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi

def build(key, fn):
    bpy.ops.wm.read_factory_settings(use_empty=True); _mats.clear()
    parts = []; fn(parts)
    lo, hi = bbox(parts)
    k = TARGET / max(hi - lo)
    root = bpy.data.objects.new(key, None); bpy.context.collection.objects.link(root)
    for o in parts: o.parent = root
    root.scale = (k, k, k); root.location = -(lo + hi) / 2 * k
    return root

def render_preview(path, size=384):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"; sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = size
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam)
    cam.data.lens = 60; cam.location = (1.3, -5.0, 1.6)
    cam.rotation_euler = (Vector((0, 0, 0)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.view_settings.view_transform = "Standard"; sc.camera = cam
    for loc, e in (((-3, -4, 5), 520), ((4, -2, 3), 200), ((0, 4, 4), 220)):
        L = bpy.data.objects.new("l", bpy.data.lights.new("l", "AREA")); sc.collection.objects.link(L)
        L.data.energy = e; L.data.size = 4; L.location = loc
        L.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    w = bpy.data.worlds.new("w"); w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.9; sc.world = w
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)

for key, name, fn in ICONS:
    build(key, fn)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f"icon-{key}.glb"), export_apply=True, export_format="GLB")
    render_preview(os.path.join(OUT, f"icon-{key}.png"))
print("done")
