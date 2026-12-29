from pathlib import Path
import sys,bpy,time,math
sys.path.insert(0,str(Path(__file__).resolve().parent))
from snapshot import *
from charts import disjoint_atlas
t=time.perf_counter()
# Pack the posed mesh in one atlas. Give eyelids, fingers and toes
# additional texel density. The scaled copy is used only by UV unwrapping.
flags=np.where((region[F]==0).any(1),1,np.where((F>=meta['handStart']).any(1),2,0))
if 'garmentStart' in meta:
 # New clothing follows the digit blocks in the working buffer.
 # Preserve head, hand and toe texel density on the shared scan.
 suit=(F>=meta['garmentStart']).any(1)
 flags[suit]=0
flags[(region[F]>=5).all(1)&(B[F,1].min(1)>518)]=3
K=V[F].copy()
if 'garmentStart' in meta:
 K[suit]=(K[suit]-np.array([314,95,0]))*1.32+[1120,680,0]
K[flags==1]=(K[flags==1]-np.array([270,0,0]))*1.89
K[flags==2]=(K[flags==2]-np.array([200,230,0]))*1.69+[650,0,0]
K[flags==3]=(K[flags==3]-np.array([314,515,0]))*2.02+[150,940,0]
# A connected armhole can project the garment onto the upper arm. Split
# only the unwrapping proxy by surface region, keeping the rig welded.
K[:,:,0]+=350.*region[F[:,0],None]
X,J=np.unique(K.reshape(-1,3),axis=0,return_inverse=True)
print('weld',X.shape,flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
m=bpy.data.meshes.new('AtlasSurface')
m.from_pydata(X.tolist(),[],J.reshape(-1,3).tolist())
m.update()
obj=bpy.data.objects.new('UV',m)
bpy.context.collection.objects.link(obj)
obj.select_set(True)
bpy.context.view_layer.objects.active=obj
m.uv_layers.new()
assert len(m.polygons)==len(F)
print('project',round(time.perf_counter()-t,2),flush=True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
# ADD is in the coordinates before packing. Allow several pixels of
# separation for sampling the islands even at grazing angles.
bpy.ops.uv.smart_project(angle_limit=math.radians(53),island_margin=1.,margin_method='ADD',area_weight=.35,scale_to_bounds=True)
bpy.ops.object.mode_set(mode='OBJECT')
print('packed',time.perf_counter()-t,flush=True)
idx=np.zeros(F.size,np.int32);m.loops.foreach_get('vertex_index',idx)
assert (idx==J.ravel()).all()
U=np.zeros(F.size*2,np.float32)
m.uv_layers.active.data.foreach_get('uv',U)
U=U.reshape(-1,3,2)
assert np.isfinite(U).all()
# Keep the outer charts clear of the bitmap border, too. In particular a
# wrist island reaches v=0 and would otherwise sample across a tiled seam.
U=U*(4080/4096)+8/4096
U=disjoint_atlas(U,V[F],flags)
assert U.dtype==np.float32
U.tofile(d/'atlas.bin')
T=np.concatenate((U,np.zeros((len(U),3,1))),-1)
u=norm(cross(T))/2
print('range, coverage, zeros',U.min(),U.max(),u.sum(),(u<1e-11).sum())
for q in range(4):
 a=np.flatnonzero(flags==q)
 print('class',q,len(a),u[a].sum(),4096*np.sqrt(2*u[a].sum()/norm(cross(V[F[a]])).sum()))
