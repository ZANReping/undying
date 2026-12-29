from pathlib import Path
import os,bpy,math,json,numpy as np
from mathutils.bvhtree import BVHTree
d=Path(os.environ['RIG_STAGE'])
bpy.ops.wm.read_factory_settings(use_empty=True)
meta=json.loads((d/'meta.json').read_text())
bpy.context.scene.render.fps=meta['gestures']['fps']
bpy.ops.import_scene.gltf(filepath=str((d/meta['name']).resolve()),merge_vertices=False)
scene=bpy.context.scene
a=next(o for o in scene.objects if o.type=='ARMATURE')
m=max((o for o in scene.objects if o.type=='MESH'),key=lambda o:len(o.data.vertices))
print('Rig',len(a.pose.bones),len(m.data.vertices),len(m.vertex_groups),len(m.data.polygons),len(m.data.materials),flush=True)
assert len(a.pose.bones)==97 and len(m.vertex_groups)==97
digits=[]
for side in ('.R','.L'):
 assert a.pose.bones['Toes'+side].parent.name=='Foot'+side
 for label in ('Index','Middle','Ring','Little'):
  base=label+'Metacarpal'+side
  assert a.pose.bones[base].parent.name=='Hand'+side
  assert a.pose.bones[label+side].parent.name==base
  digits.append((base,13 if side=='.L' else -13))
 for j in range(5):
  label='Hallux' if not j else 'Toe'+str(j+1)
  parent=label+'Metatarsal'+side
  assert a.pose.bones[parent].parent.name=='Toes'+side
  digits.append((parent,12 if side=='.L' else -12))
  for part in (['','Tip'] if not j else ['','Intermediate','Tip']):
   name=label+part+side
   assert a.pose.bones[name].parent.name==parent
   digits.append((name,23 if side=='.L' else -23))
   parent=name
 assert a.pose.bones['Thumb'+side].parent.name=='ThumbBase'+side
 assert a.pose.bones['ThumbBase'+side].parent.name=='Hand'+side
expected=meta['indices']//3
assert expected>140000 and len(m.data.polygons)==expected
assert len(m.data.uv_layers)==1
def get(mesh=m):
 bpy.context.view_layer.update()
 obj=mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
 data=obj.data
 v=np.zeros(len(data.vertices)*3,np.float32)
 data.vertices.foreach_get('co',v)
 return v.reshape(-1,3)
v=get()
print('bounds',v.min(0),v.max(0),flush=True)
def amount(v):
 return np.sqrt((v*v).sum(1))
k,first,inv=np.unique(v,axis=0,return_index=True,return_inverse=True)
inv=inv.reshape(-1)
print('UV splits',len(v)-len(k))
# Check the imported animation data against the game's measured joint
# positions, including both sides at once and a return to the bind pose.
source=np.fromfile(d/'position.bin','<f4').reshape(-1,3)
fitted='garmentStart' in meta
reference=source[np.fromfile(d/'tri.bin','<u4'),1] if fitted else source[:,1]
scale=1.64/np.ptp(reference)
if fitted:
 assert abs(np.ptp(v[:,2])-1.64)<2.e-6
 assert m.data.materials[0].name=='Yayoi_'+meta['outfit'].title()
def blender_point(p):
 return (np.array([p[0], -p[2], -p[1]])-np.array([314,3,-reference.max()]))*scale
if 'enamel' in meta:
 teeth=next(o for o in scene.objects if o.type=='MESH' and o!=m)
 assert teeth.data.materials[0].name=='Ivory'
 assert len(teeth.data.color_attributes)==1 and meta['enamel']['count']==16
 raw=np.fromfile(d/'teethPosition.bin','<f4').reshape(-1,3)
 expected_teeth=(raw[:,[0,2,1]]*[1,-1,1]+[-314,-3,reference.max()])*scale
 assert np.max(np.abs(get(teeth)-expected_teeth))<2.e-6
 # The independent crowns must travel with the skull.
 b=a.pose.bones['Head'];b.rotation_mode='XYZ';b.rotation_euler.y=math.radians(19)
 after=get(teeth)
 assert amount(after-expected_teeth).max()>.001
 assert np.abs(amount(after-after[0])-amount(expected_teeth-expected_teeth[0])).max()<2.e-6
 b.rotation_euler.y=0
 assert np.max(np.abs(get(teeth)-expected_teeth))<2.e-6
 print('Dental arches verified:',len(raw),'vertices attached to Head',flush=True)
if 'breath' in meta:
 info=meta['breath']
 keys=m.data.shape_keys
 assert keys and list(keys.key_blocks.keys())[1:]==info['targets']
 action=next(act for act in bpy.data.actions if act.name.startswith(info['clip']))
 keys.animation_data.action=action
 a.animation_data.action=None
 span=float(action.frame_range[1]-action.frame_range[0])
 assert abs(span-(info['count']-1)*scene.render.fps/info['fps'])<.01
 # The mesh imported by Blender uses the glTF accessor order, including
 # the UV copies. Compare against the actual posed game vertices.
 indices=np.load(d/'garment.npz')['vertices']
 for n,name in enumerate(info['targets']):
  t=float(action.frame_range[0])+span*(.25+.5*n)/info['cycles']
  scene.frame_set(int(t),subframe=t-int(t))
  after=get()
  extreme=np.fromfile(d/('position'+name+'.bin'),'<f4').reshape(-1,3)[indices]
  given=extreme-source[indices]
  expect=v+given[:,[0,2,1]]*[scale,-scale,-scale]
  error=amount(after-expect).max()
  seam=amount(after-after[first[inv]]).max()
  print(name,'sample error',error,'seam',seam,flush=True)
  assert error<1.e-5 and seam<2.e-6 and amount(after-v).max()>.002
 scene.frame_set(0)
 assert np.abs(get()-v).max()<2.e-6
 keys.animation_data.action=None
for index,label in enumerate(meta['gestures']['clips']):
 action=next(act for act in bpy.data.actions if act.name.startswith(label))
 a.animation_data.action=action
 scene.frame_set(24)
 after=get()
 maximum=0.
 for side,suffix in [('5','.R'),('6','.L')]:
  for j,ray in enumerate(meta['gestures']['posed'][side][index]):
   prefix='Hallux' if j==0 else 'Toe'+str(j+1)
   for part,point in zip((['','Tip'] if j==0 else ['','Intermediate','Tip']),ray):
    current=a.matrix_world @ a.pose.bones[prefix+part+suffix].head
    maximum=max(maximum,float(np.linalg.norm(blender_point(point)-current)))
 seam=amount(after-after[first[inv]]).max()
 print(label,'joint error',maximum,'seam',seam,flush=True)
 assert maximum<2.e-6 and seam<2.e-6 and amount(after-v).max()>.002
 scene.frame_set(meta['gestures']['count']-1)
 assert np.max(np.abs(get()-v))<2.e-6
# Check the actual 38 metacarpal and phalanx origins after glTF import.
grasp=meta['grasp']
a.animation_data.action=next(act for act in bpy.data.actions if act.name.startswith(grasp['clip']))
scene.frame_set(27)
after=get()
maximum=0.
for key,suffix in [('1','.R'),('2','.L')]:
 targets=iter(grasp['posed'][key])
 for label in ('Index','Middle','Ring','Little','Thumb'):
  for part in (['Base','','Tip'] if label=='Thumb' else ['Metacarpal','','Intermediate','Tip']):
   p=a.matrix_world @ a.pose.bones[label+part+suffix].head
   maximum=max(maximum,float(np.linalg.norm(blender_point(next(targets))-p)))
 assert next(targets,None) is None
seam=amount(after-after[first[inv]]).max()
print(grasp['clip'],'joint error',maximum,'seam',seam,flush=True)
assert maximum<2.e-6 and seam<2.e-6 and amount(after-v).max()>.008
scene.frame_set(grasp['count']-1)
assert np.max(np.abs(get()-v))<2.e-6
# Test the outside of the garment through the complete ankle animation.
# Use the imported vertex positions and the exported face indices. The
# imported geometry must still be in the original accessor order.
def surface(faces):
 idx,tri=np.unique(faces,return_inverse=True)
 tri=tri.reshape(-1,3).tolist()
 assert len(tri)>1000
 return lambda co:BVHTree.FromPolygons(co[idx].tolist(),tri,all_triangles=True)
with np.load(d/'garment.npz') as sections:
 mapped=source[sections['vertices']]
 rest=(mapped-[314,reference.max(),-3])[:,[0,2,1]]*[scale,-scale,-scale]
 assert amount(rest-v).max()<2.e-6
 shell=surface(sections['shell'])
 legs=surface(sections['legs'])
lift=meta['lift']
a.animation_data.action=next(act for act in bpy.data.actions if act.name.startswith(lift['clip']))
maximum=0.
for frame in range(len(lift['frames'])):
 scene.frame_set(frame)
 after=get()
 hits=shell(after).overlap(legs(after))
 assert not hits,('garment through leg',frame,len(hits))
 if frame>lift['fade']:continue
 sample=lift['frames'][frame]
 for j,name in enumerate(['Thigh.R','Shin.R','Foot.R']):
  current=a.matrix_world @ a.pose.bones[name].head
  maximum=max(maximum,float(np.linalg.norm(blender_point(sample['points'][j])-current)))
 seam=amount(after-after[first[inv]]).max()
 assert seam<2.e-6
 if frame==61:assert amount(after-v).max()>.14
print(lift['clip'],'Blender joint error',maximum,'garment clear across',len(lift['frames']),'frames',flush=True)
assert maximum<2.e-6
scene.frame_set(len(lift['frames'])-1)
assert np.max(np.abs(get()-v))<2.e-6
scene.frame_set(0)
a.animation_data.action=None
bpy.context.view_layer.update()
for part,angle in [('Forearm.L',31),('Hand.R',-26),('Index.R',-39),('RingIntermediate.R',44),
                   ('ThumbBase.R',26),('ThumbBase.L',-26),('Thumb.R',32),('Thumb.L',-32),
                   ('ThumbTip.L',21),('ThumbTip.R',-21),('Toes.L',24),('Shin.R',34)]+digits:
 b=a.pose.bones[part];b.rotation_mode='XYZ';b.rotation_euler.x=math.radians(angle)
 after=get();dist=amount(after-v);seam=amount(after-after[first[inv]])
 print(part,int((dist>.0001).sum()),round(float(dist.max()),6),float(seam.max()),flush=True)
 assert np.isfinite(dist).all() and dist.max()>.001 and np.sum(dist>.0001)>24
 assert seam.max()<2.e-6
 b.rotation_euler.x=0
assert np.abs(get()-v).max()<.00001
