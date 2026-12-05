# 색이 sheen 에만 있는 glb(바탕색 흰색 + Sheen Tint 에 실제 색)를 바탕색으로 옮긴다.
# 웹 뷰어가 sheen 색을 거의 그리지 않아 하얗게 보이는 문제를 막는다.
# blender -b -P scripts/fix-sheen-color.py -- <in.glb> <out.glb>
import bpy, sys
src, dst = sys.argv[-2], sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
n = 0
for m in bpy.data.materials:
    p = m.node_tree.nodes.get("Principled BSDF") if m.use_nodes else None
    if not p or p.inputs["Base Color"].links:
        continue
    bc = p.inputs["Base Color"].default_value
    if p.inputs["Sheen Weight"].default_value > 0.5 and min(bc[:3]) > 0.95:
        tint = p.inputs["Sheen Tint"].default_value
        p.inputs["Base Color"].default_value = (tint[0], tint[1], tint[2], 1)
        p.inputs["Sheen Weight"].default_value = 0.3
        p.inputs["Sheen Tint"].default_value = (1, 1, 1, 1)
        n += 1
bpy.ops.export_scene.gltf(filepath=dst, export_format="GLB", export_animations=True)
print("FIXED", n)
