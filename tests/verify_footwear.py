"""Check fitted pairs and their independently settled counterparts."""
import bpy
from pathlib import Path
import sys
from math import isfinite
from mathutils import Vector

name = Path(sys.argv[sys.argv.index('--') + 1])
bpy.ops.wm.read_factory_settings(use_empty=True)
assert bpy.ops.import_scene.gltf(filepath=str(name)) == {'FINISHED'}
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
parents = {o.parent for o in meshes}
assert len(meshes) == 256 and len(parents) == 64
pairs = [('loafers','long'), ('sneakers','short'), ('boots','black'), ('sandals','white'),
         ('loafers','long'), ('sneakers','short'), ('boots','nude'), ('sandals','slouch'),
         ('loafers','long'), ('sneakers','short'), ('boots','slouch'), ('sandals','fishnet'),
         ('loafers','long'), ('sneakers','slouch'), ('boots','short'), ('sandals','slouch')]
pairs += [('slippers','liner')]*4
for key,sock in [('maryjanes','white'),('heels','black'),('sandals','nude')]:
    pairs += [(key,sock)]*4
for kind in ['shoe','sock']:
    styles={(o['key'], o['tone'], o['lace']) for o in meshes if o['kind']==kind}
    assert len(styles)==(28 if kind=='shoe' else 32), styles
    for style in styles:
        copies=[o for o in meshes if o['kind']==kind and (o['key'],o['tone'],o['lace'])==style]
        assert len(copies)==(8 if style[0]=='sandals' else 4) and {(o['side'],o['pose']) for o in copies}=={
            (side,pose) for side in ['L','R'] for pose in ['released','fitted']}
images=set()
# Floor footprints in Blender's XY plane. A fitted shoe and sock share
# space deliberately, but a released article must have its own space.
footprints=[]
assert {(o['pose'], o['pair']) for o in parents} == {
    (pose, i) for i in range(32) for pose in ('fitted', 'released')}
for root in parents:
    assert len(root.children) == 4
    assert sorted((o.get('kind'), o.get('side')) for o in root.children) == [
        ('shoe', 'L'), ('shoe', 'R'), ('sock', 'L'), ('sock', 'R')]
    bottom = min((o.matrix_world @ v.co).z for o in root.children for v in o.data.vertices)
    assert abs(bottom) < .0001
    for obj in root.children:
        assert obj['pose'] == root['pose']
        assert obj['key'] == pairs[root['pair']][int(obj['kind'] == 'sock')]
        corners=[obj.matrix_world @ Vector(c) for c in obj.bound_box]
        rect=[(min(c[i] for c in corners), max(c[i] for c in corners)) for i in (0,1)]
        for other,box in footprints:
            if obj['pose']=='released' or other['pose']=='released':
                assert any(b+.004<c or d+.004<a for (a,b),(c,d) in zip(rect,box)), (obj.name,other.name)
        footprints.append((obj,rect))
        if root['pose'] == 'released':
            bottom = min((obj.matrix_world @ v.co).z for v in obj.data.vertices)
            assert abs(bottom) < .0001
            if obj['kind'] == 'sock':
                # The released knit now spreads flat, with length dependent
                # on the pattern. Check both bunching and overstretch.
                low,high={'liner':(.14,.16),'short':(.15,.22),'slouch':(.25,.32),
                          'long':(.32,.39)}.get(obj['key'],(.41,.49))
                w,h=sorted(obj.dimensions[:2])
                assert (.095 if obj['key']=='liner' else .10) < w < .15 and low < h < high, (obj.name,w,h)
                # Low liners have no leg tube folded over the instep.
                low_z,high_z=(.014,.030) if obj['key']=='liner' else (.018,.045)
                assert low_z < obj.dimensions.z < high_z, (obj.name,obj.dimensions.z)
        if obj['pose']!='released' or obj['kind']!='sock':
            assert min(obj.dimensions) > .03
        assert all(isfinite(d) and 0 < d < 1 for d in obj.dimensions)
        if obj['kind']=='shoe':
            assert obj.data.color_attributes
            assert obj['tone']==(root['pair']//4 if root['pair']<16 else root['pair']%4)
        else:
            assert obj.data.uv_layers
            texture=[n.image for n in obj.data.materials[0].node_tree.nodes if n.type=='TEX_IMAGE']
            assert texture and texture[0].size[0]==512
            images.add(texture[0].name)
        assert obj.data.polygons and len(obj.data.materials) > 0
        assert all(v.normal.length > .75 for v in obj.data.vertices)
assert len(images)==32
print('OK 32 combinations x 2 poses, 256 objects, 32 yarn maps, colours, normals and scale')
