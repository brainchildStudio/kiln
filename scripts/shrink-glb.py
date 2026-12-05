# 무거운 무텍스처 GLB 를 줄인다. blender -b -P scripts/shrink-glb.py -- 원본.glb 결과.glb 비율 [미리보기.png]
# 1) 로컬 좌표가 같은 메시는 하나로 합쳐 노드만 나눠 쓴다(같은 재질일 때)
# 2) 남은 메시를 Decimate(Collapse)로 비율만큼 줄이고 UV 는 뺀다(텍스처가 없는 모델 전용)
# Draco, meshopt 는 킬른 로더가 꺼 두었으므로 쓰지 않는다.
import bpy, sys, math
from mathutils import Vector

src, dst, ratio = sys.argv[sys.argv.index("--") + 1:][:3]
ratio = float(ratio)
png = sys.argv[sys.argv.index("--") + 1:][3] if len(sys.argv[sys.argv.index("--") + 1:]) > 3 else None

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
assert not bpy.data.images, "텍스처가 있는 모델은 이 스크립트 대상이 아니다"

def same(a, b):
    if len(a.vertices) != len(b.vertices) or len(a.polygons) != len(b.polygons): return False
    if [m.name for m in a.materials] != [m.name for m in b.materials]: return False
    return all((x.co - y.co).length < 1e-5 for x, y in zip(a.vertices, b.vertices))

meshes = [o for o in bpy.data.objects if o.type == "MESH"]
keep = []
for o in meshes:
    for k in keep:
        if same(k.data, o.data):
            old = o.data; o.data = k.data
            if old.users == 0: bpy.data.meshes.remove(old)
            break
    else:
        keep.append(o)
for o in keep:
    if len(o.data.polygons) < 300: continue  # 눈, 볼 같은 작은 조각은 그대로
    old = o.data
    md = o.modifiers.new("dec", "DECIMATE"); md.ratio = ratio
    new = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    o.modifiers.remove(md)
    for p in new.polygons: p.use_smooth = True
    for u in [x for x in meshes if x.data is old]: u.data = new
    bpy.data.meshes.remove(old)
for me in bpy.data.meshes:
    while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
bpy.ops.export_scene.gltf(filepath=dst, export_format="GLB", export_texcoords=False, export_yup=True)
print("tris", sum(len(m.polygons) for m in {o.data for o in meshes}))

if png:
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"; sc.render.film_transparent = False
    sc.render.resolution_x = sc.render.resolution_y = 640
    sc.view_settings.view_transform = "Standard"
    pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    ctr = (lo + hi) / 2; r = (hi - lo).length
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam)
    cam.data.lens = 60; cam.location = ctr + Vector((r * 0.9, -r * 1.5, r * 0.5))  # 앞(-y)에서 약간 비스듬히
    cam.rotation_euler = (ctr - cam.location).to_track_quat("-Z", "Y").to_euler(); sc.camera = cam
    for loc, e in (((-3, -4, 5), 800), ((4, -2, 3), 300), ((0, 4, 4), 300)):
        L = bpy.data.objects.new("l", bpy.data.lights.new("l", "AREA")); sc.collection.objects.link(L)
        L.data.size = 4 * r / 3; L.location = ctr + Vector(loc) * r * 0.5
        L.data.energy = e * ((L.location - ctr).length / 7) ** 2
        L.rotation_euler = (ctr - L.location).to_track_quat("-Z", "Y").to_euler()
    w = bpy.data.worlds.new("w"); w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.9; sc.world = w
    sc.render.filepath = png; bpy.ops.render.render(write_still=True)
