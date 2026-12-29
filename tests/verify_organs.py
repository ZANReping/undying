"""Import the standalone game assembly in Blender and sample its full loop."""
import bpy
import math
import sys
import struct
import json
from pathlib import Path

source = Path(sys.argv[sys.argv.index('--')+1]).resolve()
binary = source.read_bytes()
magic, version, size, length = struct.unpack_from('<4sIII',binary)
assert magic == b'glTF' and version == 2 and size == len(binary)
data=json.loads(binary[20:20+length])
count=len(data['nodes'])
assert count in (20,24,26,30) and len(data['meshes'])==count
assert len(data['animations'])==1 and len(data['animations'][0]['channels'])>=23
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.fps=24
bpy.ops.import_scene.gltf(filepath=str(source),merge_vertices=False)
parts={obj['key']:obj for obj in scene.objects if obj.type=='MESH'}
assert len(parts)==count and len(data['materials'])==count
if count>=26:
    assert set(('pelvis','sacrum','rectum','uterus','rightOvary','leftOvary'))<=parts.keys()
if count in (24,30):
    import bmesh
    for k in ('pectoral','fascia','lobules','subcutaneous'):
        mesh=bmesh.new()
        mesh.from_mesh(parts[k].data)
        assert all(e.is_manifold and e.is_contiguous for e in mesh.edges),k
        assert mesh.calc_volume(signed=True)>0,k
        mesh.free()
    assert [m['extras']['key'] for m in data['materials'] if m.get('alphaMode')=='BLEND']==['fascia']
for name in ('bowel','colon'):
    assert len(parts[name].data.shape_keys.key_blocks)==5
assert {o['tissue']['finish'] for o in parts.values() if o['family']!='chestWall'}=={'bone','ring','vessel','capsule','gland','lung','muscle','sac','hollow'}
for obj in parts.values():
    assert len(obj.data.polygons) and obj.data.color_attributes
    assert all(all(math.isfinite(k) for k in point.co) for point in obj.data.vertices)
    assert 0.75<obj.location.z<1.40
total=sum(len(o.data.polygons) for o in parts.values())
assert total==sum(data['accessors'][m['primitives'][0]['indices']]['count']//3 for m in data['meshes'])
samples=[]
for i in range(361):
    scene.frame_set(i)
    values=[*parts['heart'].scale,*parts['leftLung'].scale,parts['diaphragm'].location.z]
    for name in ('bowel','colon'):
        weights=[b.value for b in list(parts[name].data.shape_keys.key_blocks)[1:]]
        assert min(weights)>-1e-6 and abs(sum(weights)-1.)<.0001
        values.extend(weights)
    assert all(math.isfinite(x) for x in values)
    samples.append(values)
assert max(abs(v-w) for v,w in zip(samples[0],samples[-1]))<1e-5
peaks=lambda j:sum(a[j]<b[j] and b[j]>=c[j] for a,b,c in zip(samples,samples[1:],samples[2:]))
ranges=[round(max(a)-min(a),5) for a in zip(*samples)]
assert ranges[0]>.07 and ranges[3]>.04 and ranges[-1]>.005
assert peaks(3)==4 and peaks(0)==18,(peaks(3),peaks(0))
assert all(x>.65 for x in ranges[7:])
assert peaks(7)==4 and peaks(11)==2,(peaks(7),peaks(11))
if count in (24,30):
    curves=[]
    for frame in range(361):
        scene.frame_set(frame)
        curves.append([parts[k].location.y for k in ('pectoral','fascia','lobules','subcutaneous')])
    assert max(abs(v-w) for v,w in zip(curves[0],curves[-1]))<1e-5
    excursions=[max(a)-min(a) for a in zip(*curves)]
    assert all(v>.001 for v in excursions) and excursions[-1]>excursions[0],excursions
print('OK',len(parts),'named meshes,',total,'triangles, 18 beats, 4 breaths, closed loop',ranges)

