"""Check both R29 standalone viewer models in Blender."""
import sys
import math
import json
import struct
from pathlib import Path
import bpy

folder = Path(sys.argv[sys.argv.index('--')+1]).resolve()
groups = {
    'head': {'cap','base','rim','tract','eyes','leftBrain','rightBrain','core','hind','falx','callosum','diencephalon','circle','maxilla','jaw','upper','lower','oral','arches','glands','pharynx','epiglottis','larynx','trachea','cervicalEsophagus'},
    'eye-section': {'shell','retina','optic','cornea','iris','lens','ciliary','gel'},
}
for label, keys in groups.items():
    path = folder/('Undying-'+label+'-r29.glb')
    raw = path.read_bytes()
    magic, version, size, length = struct.unpack_from('<4sIII',raw)
    assert magic == b'glTF' and version == 2 and size == len(raw)
    scene = json.loads(raw[20:20+length])
    assert len(scene['nodes']) == len(scene['meshes']) == len(scene['materials']) == len(keys)
    assert sum(m.get('alphaMode')=='BLEND' for m in scene['materials']) == (2 if label=='eye-section' else 0)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    assert 'R29' in scene['asset']['generator']
    assert bpy.ops.import_scene.gltf(filepath=str(path), merge_vertices=False) == {'FINISHED'}
    objects = {o['key']:o for o in bpy.context.scene.objects if o.type=='MESH'}
    assert set(objects) == keys
    count = 0
    for obj in objects.values():
        mesh = obj.data
        assert mesh.color_attributes and len(mesh.polygons)>25
        assert all(math.isfinite(x) for c in obj.bound_box for x in c)
        assert all(math.isfinite(d) and 0<=d<.4 for d in obj.dimensions)
        assert not mesh.validate(verbose=True)
        count += len(mesh.polygons)
    if label == 'head':
        assert objects['cap'].dimensions.x > .12
        brain = {'leftBrain','rightBrain','core','hind','falx','callosum','diencephalon','circle'}
        assert len({objects[k].data for k in brain}) == 8
        assert all(objects[k].dimensions.z > .08 for k in ('leftBrain','rightBrain'))
    else:
        assert objects['shell'].dimensions.x > .024
    print('OK',label,len(objects),'layers,',count,'indexed faces')
