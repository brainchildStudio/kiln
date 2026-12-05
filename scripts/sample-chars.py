# 껍데기 시안의 샘플 캐릭터(blob)를 3D 로. blender -b -P scripts/sample-chars.py
import bpy, bmesh, math, os
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "samples", "3d")
COLORS = {  # shell.css .c1~.c5
    "mongi": "#d8d2c8", "bori": "#c9d3e3", "soli": "#e0c9c9",
    "dami": "#cbdccb", "haru": "#d9d0e4",
}
INK = "#2a1d18"

def hex_rgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return [(x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1]

def mat(name, hexc, rough=0.85, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = hex_rgb(hexc)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Coat Weight"].default_value = coat
    return m

def smooth(o, sub=2):
    for f in o.data.polygons:
        f.use_smooth = True
    if sub:
        md = o.modifiers.new("sub", "SUBSURF"); md.levels = sub; md.render_levels = sub

def superellipsoid(name, a, b, c, n_top, n_bot, seg=64, ring=48):
    """x 반폭 a, y 반깊이 b, z 반높이 c. 위는 둥글게(n_top), 아래는 각지게(n_bot)."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    def sgnpow(v, e): return math.copysign(abs(v) ** e, v)
    rows = []
    for i in range(ring + 1):
        th = -math.pi / 2 + math.pi * i / ring
        n = n_bot if th < 0 else n_top
        row = []
        for j in range(seg):
            ph = 2 * math.pi * j / seg
            if i in (0, ring):
                row.append(bm.verts.new((0, 0, c * sgnpow(math.sin(th), 2 / n))))
                break
            x = a * sgnpow(math.cos(th), 2 / n) * sgnpow(math.cos(ph), 2 / 2.4)
            y = b * sgnpow(math.cos(th), 2 / n) * sgnpow(math.sin(ph), 2 / 2.4)
            z = c * sgnpow(math.sin(th), 2 / n)
            row.append(bm.verts.new((x, y, z)))
        rows.append(row)
    for i in range(ring):
        r0, r1 = rows[i], rows[i + 1]
        for j in range(seg):
            if len(r0) == 1:
                bm.faces.new((r0[0], r1[(j + 1) % seg], r1[j]))
            elif len(r1) == 1:
                bm.faces.new((r0[j], r0[(j + 1) % seg], r1[0]))
            else:
                bm.faces.new((r0[j], r0[(j + 1) % seg], r1[(j + 1) % seg], r1[j]))
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    return o

def ellipsoid(name, loc, size, m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, location=loc)
    o = bpy.context.object; o.name = name; o.scale = size
    o.data.materials.append(m); smooth(o, 1)
    return o

def front_y(body, x, z):
    """몸통 앞면(-y) 의 y 값."""
    dg = bpy.context.evaluated_depsgraph_get()
    ev = body.evaluated_get(dg)
    inv = body.matrix_world.inverted()
    o = inv @ Vector((x, -5, z)); d = (inv.to_3x3() @ Vector((0, 1, 0))).normalized()
    hit, loc, *_ = ev.ray_cast(o, d)
    return (body.matrix_world @ loc).y if hit else -0.5

def build(key, hexc):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    skin = mat("skin", hexc)
    ink = mat("ink", INK, rough=0.35, coat=0.6)
    h = hexc.lstrip("#"); lt = "#" + "".join(f"{round(int(h[i:i+2],16)*0.8+255*0.2):02x}" for i in (0,2,4))
    blush = mat("blush", lt, rough=0.9)
    root = bpy.data.objects.new(key, None); bpy.context.collection.objects.link(root)

    # 몸통: svg x 38~162, y 46~180 -> 반폭 .62, 높이 1.34
    body = superellipsoid("body", 0.64, 0.5, 0.67, n_top=1.85, n_bot=4.2, seg=40, ring=28)
    body.location = (0, 0, 0.87); body.data.materials.append(skin); smooth(body, 1)
    parts = [body]
    for s in (-1, 1):
        ear = ellipsoid(f"ear{s}", (0.5 * s, 0.06, 1.42), (0.23, 0.11, 0.23), skin)
        ear.rotation_euler = (0, 0, math.radians(-12 * s)); parts.append(ear)
        parts.append(ellipsoid(f"foot{s}", (0.32 * s, -0.12, 0.2), (0.22, 0.24, 0.11), skin))
    bpy.context.view_layer.update()
    for s in (-1, 1):
        y = front_y(body, 0.22 * s, 0.94)
        parts.append(ellipsoid(f"eye{s}", (0.22 * s, y + 0.02, 0.94), (0.072, 0.04, 0.078), ink))
        y = front_y(body, 0.31 * s, 0.77)
        b = ellipsoid(f"cheek{s}", (0.31 * s, y + 0.006, 0.77), (0.12, 0.012, 0.085), blush)
        parts.append(b)
    # 입: 웃는 곡선을 몸통 앞면에 붙인 관
    cu = bpy.data.curves.new("mouth", "CURVE"); cu.dimensions = "3D"
    cu.bevel_depth = 0.026; cu.bevel_resolution = 4; cu.use_fill_caps = True
    sp = cu.splines.new("POLY"); pts = []
    for i in range(17):
        t = i / 16; x = -0.11 + 0.22 * t; z = 0.75 - 0.06 * (1 - (2 * t - 1) ** 2)
        pts.append((x, front_y(body, x, z) + 0.008, z))
    sp.points.add(len(pts) - 1)
    for p, (x, y, z) in zip(sp.points, pts): p.co = (x, y, z, 1)
    mo = bpy.data.objects.new("mouth", cu); bpy.context.collection.objects.link(mo)
    mo.data.materials.append(ink); parts.append(mo)
    for p in parts: p.parent = root
    return root

def render_preview(path):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"; sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = 768
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam)
    cam.data.lens = 60; cam.location = (0, -5.2, 0.95)
    cam.rotation_euler = (Vector((0, 0, 0.82)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.view_settings.view_transform = "Standard"
    sc.camera = cam
    for loc, e in (((-3, -4, 5), 520), ((4, -2, 3), 200), ((0, 4, 4), 220)):
        L = bpy.data.objects.new("l", bpy.data.lights.new("l", "AREA")); sc.collection.objects.link(L)
        L.data.energy = e; L.data.size = 4; L.location = loc
        L.rotation_euler = (Vector((0, 0, 0.9)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    w = bpy.data.worlds.new("w"); w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.9; sc.world = w
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)

for key, hexc in COLORS.items():
    build(key, hexc)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f"{key}.glb"),
                              export_apply=True, export_format="GLB")
    render_preview(os.path.join(OUT, f"{key}.png"))
print("done")
