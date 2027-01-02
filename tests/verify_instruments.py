"""Import all tools and verify the editable joint and shape demonstrations."""
import json
from math import isfinite
from pathlib import Path
import struct
import sys

import bpy

path = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
raw = path.read_bytes()
magic, version, size, length = struct.unpack_from('<4sIII', raw)
assert magic == b'glTF' and version == 2 and size == len(raw)
doc = json.loads(raw[20:20+length])
assert 'R29' in doc['asset']['generator'] and doc['extras']['units'] == 'metres'
assert len(doc['animations']) == 1 and len(doc['scenes'][0]['nodes']) == 26
clip = doc['animations'][0]
labels = ('手术刀 尖嘴钳 铁锤 电击器 电钻 喷火器 手枪 电锯 绷带 冷却剂 镇静剂 再生针 '
          '镊子 橡皮筋 双面胶 笔刷 刺青笔 溶液瓶 橡胶棒 砍刀 皮鞭 绳索 针线 夹子 橡皮擦 假阳具').split()
# Verify the actual glTF normals before Blender splits them by corner.
for geometry in doc['meshes']:
    for primitive in geometry['primitives']:
        n = doc['accessors'][primitive['attributes']['NORMAL']]
        assert n['type'] == 'VEC3' and n['componentType'] == 5126
        view = doc['bufferViews'][n['bufferView']]
        start = 28 + length + view.get('byteOffset', 0) + n.get('byteOffset', 0)
        values = struct.iter_unpack('<3f', raw[start:start + 12*n['count']])
        assert all(abs(x*x+y*y+z*z-1) < 1e-5 for x, y, z in values)
for channel in clip['channels']:
    out = clip['samplers'][channel['sampler']]
    a = doc['accessors'][out['input']]
    b = doc['accessors'][out['output']]
    if channel['target']['path'] == 'weights':
        assert b['type'] == 'SCALAR' and b['count'] == 4*a['count']
        continue
    assert a['count'] == b['count'] and a['min'] == [0] and a['max'] == [2]
    assert b['type'] == ('VEC4' if channel['target']['path'] == 'rotation' else 'VEC3')
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
assert bpy.ops.import_scene.gltf(filepath=str(path), merge_vertices=False) == {'FINISHED'}
roots = {o['toolId']: o for o in scene.objects if o.parent is None and 'toolId' in o}
assert sorted(roots) == list(range(len(labels)))
assert all(roots[i]['label'] == name for i, name in enumerate(labels))
links = [o for o in roots[7].children_recursive if 'link' in o]
assert len(links) == 81 and len({o.data for o in links}) == 2
meshes = {o.data for o in scene.objects if o.type == 'MESH'}
assert len(meshes) == len(doc['meshes'])
for mesh in meshes:
    assert mesh.polygons and mesh.materials
    assert all(isfinite(x) for v in mesh.vertices for x in v.co)
    # Sharp bevels use custom loop normals. Blender's angle-weighted
    # vertex averages can vanish on a narrow bevel despite valid shading.
    assert mesh.has_custom_normals and len(mesh.corner_normals) == len(mesh.loops)
    assert all(abs(c.vector.length-1) < 1e-4 for c in mesh.corner_normals), mesh.name
    assert all(p.area > 0 for p in mesh.polygons), mesh.name
    assert not mesh.validate(verbose=True), mesh.name


def states(frame):
    scene.frame_set(frame)
    return {o: [x for row in o.matrix_world for x in row] for o in scene.objects}


def distance(a, b):
    return max(abs(x-y) for x, y in zip(a, b))


initial = states(0)
silicone = next(o for o in roots[25].children_recursive if o.type == 'MESH')
shapes = silicone.data.shape_keys.key_blocks
assert len(shapes) == 5
motion = set()
for frame in (6, 12, 18, 24, 30, 36, 42, 48):
    current = states(frame)
    if frame in (24, 48):
        assert abs(shapes[-1].value - (1 if frame == 24 else 0)) < 1e-5
    assert all(isfinite(x) for row in current.values() for x in row)
    for i, root in roots.items():
        pieces = [o for o in root.children_recursive if o.type == 'MESH']
        assert pieces and any(o.data.color_attributes for o in pieces)
        assert all(0 < max(o.dimensions) < .5 for o in pieces)
        delta = max(distance(initial[o], current[o]) for o in pieces)
        if frame == 48:
            assert delta < 1e-5, (i, delta)
        if delta > 1e-5:
            motion.add(i)
assert {1, 4, 7, 10, 11, 12, 17, 20, 22, 23, 24, 25} <= motion, sorted(motion)
print('OK', len(roots), 'tools,', len(meshes), 'meshes,', len(links), 'shared chain links,',
      len(motion), 'articulated tools,', len(clip['channels']), 'channels, closed loop')
