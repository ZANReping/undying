"""Read the R30 modelling sheet in Blender and verify its editable parts."""
import sys
from pathlib import Path
from math import isfinite

import bpy
import bmesh

scene = Path(sys.argv[sys.argv.index('--') + 1])
bpy.ops.wm.read_factory_settings(use_empty=True)
assert bpy.ops.import_scene.gltf(filepath=str(scene.resolve())) == {'FINISHED'}
pieces = [o for o in bpy.context.scene.objects if o.type == 'MESH']
assert len(pieces) == len({o.data for o in pieces}) == 40
assert len({o.parent for o in pieces}) == 8
plates = [o for o in pieces if 'finger' in o]
wear = [o for o in pieces if 'slot' in o]
coats = [o for o in wear if o['slot'] == 'coat']
assert {o['key'] for o in coats} == {'knit', 'bear', 'shell'}
assert {p['key'] for p in plates} == set(range(20))
assert {p['limb'] for p in plates} == {1, 2, 5, 6}
assert [sum(o['slot'] == cat for o in wear) for cat in ('hat', 'extra', 'eyes')] == [4, 8, 5]
assert sum(o['key'] == 'headphones' for o in wear) == 1
cap = next(o.data for o in wear if o['key'] == 'cloud')
styles = [entry.name for entry in bpy.data.scenes[0].gltf2_KHR_materials_variants_variants]
assert styles == ['奶油白', '驼棕', '咖啡', '曜黑']
assert len(cap.uv_layers) and len(cap.materials) == 4
seen = set()
for entry in cap.gltf2_variant_mesh_data:
    assert len(entry.variants) == 1 and entry.material
    tone = entry.variants[0].variant.variant_idx
    assert entry.material.name.endswith(styles[tone]), entry.material.name
    textures = [node.image for node in entry.material.node_tree.nodes if node.type == 'TEX_IMAGE']
    assert len(textures) == 1 and tuple(textures[0].size) == (16, 1)
    assert textures[0].packed_file and textures[0].name.startswith(styles[tone])
    seen.add((entry.material_slot_index, tone))
assert len(seen) == 16
print('OK 4 newsboy variants with 16 linked materials and embedded palettes')
for item in pieces:
    mesh = item.data
    assert mesh.polygons and mesh.materials and mesh.color_attributes, item.name
    if item in coats:
        assert all(isfinite(x) and 0 < x < 1.05 for x in item.dimensions), item.name
        assert mesh.uv_layers and len(mesh.polygons) > 12000
        keys = mesh.shape_keys.key_blocks
        labels = [side+'袖 · '+action for action in ['盖过指尖', '手肘', '上臂'] for side in '右左']
        if item['key'] != 'knit':
            labels.extend(['拉链 · 半开', '拉链 · 敞开'])
        assert [k.name for k in keys][1:] == labels
        for index in range(1, len(keys)):
            delta = [b.co - a.co for a, b in zip(keys[0].data, keys[index].data)]
            assert all(isfinite(d.length) for d in delta)
            farthest = max(d.length for d in delta)
            limits = [(.11, .24), (.145, .35), (.21, .43), (.13, .65)][(index-1)//2]
            assert limits[0] < farthest < limits[1], (item.name, index, farthest)
            if index <= 6:
                assert all(d.length < .008 for v, d in zip(keys[0].data, delta)
                           if v.co.x * (1 if index % 2 else -1) > 0), (item.name, index)
        maps = [n.image for n in mesh.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE']
        assert len(maps) == 1 and maps[0].packed_file and tuple(maps[0].size) == (256, 256)
        continue
    assert all(isfinite(x) and 0 < x < .65 for x in item.dimensions), item.name
    if item in plates:
        plate = bmesh.new()
        plate.from_mesh(mesh)
        assert len(plate.verts) == 416
        assert all(e.is_manifold and e.is_contiguous for e in plate.edges), item.name
        assert abs(plate.calc_volume(signed=True)) > 1e-10, item.name
        plate.free()
    else:
        assert item['price'] > 0
        if item['key'] in ('blindfold', 'gauze'):
            cloth = 'cotton' if item['key'] == 'gauze' else 'cloth'
            assert any(m.name == cloth for m in mesh.materials), item.name
        elif item['slot'] == 'eyes':
            assert any(m.name in ('glass', 'shade') for m in mesh.materials), item.name
print('OK 3 coats, 17 fittings, 20 closed nail meshes, 8 groups, 18 sleeve and 4 zipper shape keys and vertex colours')
