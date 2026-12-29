from skin import *
from gestures import add_gestures
from ankle import add_ankle
from hands import add_hands
import struct
from collections import defaultdict
data=bytearray()
doc=dict(asset=dict(version='2.0',generator='UNDYING / 123 - rig revision 30'),scene=0,
 scenes=[dict(name='Yayoi',nodes=[0,1])],nodes=[dict(name='Yayoi',mesh=0,skin=0)],
 skins=[],materials=[],meshes=[],accessors=[],bufferViews=[],images=[],textures=[],
 samplers=[dict(magFilter=9729,minFilter=9987,wrapS=33071,wrapT=33071)])
if fitted:
 doc['scenes'][0]['name']='Yayoi / '+meta['outfit']
 doc['nodes'][0]['extras']={'outfit':meta['outfit'],'source':'Undying R20'}
def view(blob,target=None):
 data.extend(b'\0'*(-len(data)%4))
 item=dict(buffer=0,byteOffset=len(data),byteLength=len(blob))
 if target:item.update(target=target)
 doc['bufferViews'].append(item);data.extend(blob)
 return len(doc['bufferViews'])-1
def acc(a,dtype='<f4',target=34962,bounds=False):
 v=np.ascontiguousarray(a,dtype=dtype).reshape(len(a),-1)
 assert np.isfinite(v).all()
 attr=dict(bufferView=view(v.tobytes(),target),componentType={'<f4':5126,'<u4':5125,'u1':5121}[dtype],
           count=len(v),type={1:'SCALAR',2:'VEC2',3:'VEC3',4:'VEC4',16:'MAT4'}[v.shape[1]])
 if bounds:attr.update(min=v.min(0).tolist(),max=v.max(0).tolist())
 doc['accessors'].append(attr)
 return len(doc['accessors'])-1
def texture(name,file):
 typ='image/png' if file.endswith('.png') else 'image/jpeg'
 doc['images'].append(dict(name=name,mimeType=typ,bufferView=view((d/file).read_bytes())))
 idx=len(doc['textures']);doc['textures'].append(dict(source=idx,sampler=0))
 return idx
for j,(label,parent) in enumerate(zip(bones,parents)):
 p=points[j] if parent is None else points[j]-points[parent]
 obj=dict(name=label,translation=p.tolist())
 if parent!=None:doc['nodes'][parent+1].setdefault('children',[]).append(j+1)
 doc['nodes'].append(obj)
ibm=np.tile(np.eye(4),(len(bones),1,1))
ibm[:,3,:3]=-points
doc['skins']=[dict(name='YayoiRig',skeleton=1,joints=list(range(1,len(bones)+1)),inverseBindMatrices=acc(ibm,target=None))]
# Orient paired half-edges consistently across UV charts. The table has
# downward Y, which becomes up in glTF, reversing the final vertex order.
def wind():
 I=inverse[F]
 half=defaultdict(list)
 for j,(a,b,c) in enumerate(I.tolist()):
  for i,h in ((a,b),(b,c),(c,a)):
   half[min(i,h),max(i,h)].append((j,i<h))
 adjacent=[[] for _ in I]
 print('boundary',sum(len(e)==1 for e in half.values()),'nonmanifold',sum(len(e)>2 for e in half.values()))
 # The original hair has a free inner rim above the closed scalp.
 # Compare its boundary edge for edge with the unposed hair chart.
 # Every non-hair edge still needs a partner, including the new ears.
 roots=np.flatnonzero(hair)
 _,ridx,keys=np.unique(R[roots],axis=0,return_index=True,return_inverse=True)
 root_ids=inverse[roots[ridx]]
 assert len(np.unique(root_ids))==len(root_ids)
 assert np.array_equal(root_ids[keys.ravel()],inverse[roots]), 'Split UV seam in hair'
 refs=F[hair[F[:,0]]>0]
 rim=defaultdict(int)
 for a,b,c in inverse[refs].tolist():
  for p,q in ((a,b),(b,c),(c,a)):
   rim[min(p,q),max(p,q)]+=1
 assert {k for k,v in half.items() if len(v)==1}=={k for k,v in rim.items() if v==1}
 assert not any(len(e)==1 and not welded[k[0],3] for k,e in half.items())
 for edge in half.values():
  if len(edge)!=2:continue
  (j,w),(k,v)=edge
  sign=1 if w!=v else -1
  adjacent[j].append((k,sign));adjacent[k].append((j,sign))
 dots=(N[F].mean(1)*cross(V[F])).sum(1)
 signs=np.zeros(len(I),np.int8);parts=[]
 for i in range(len(I)):
  if signs[i]:continue
  chunk=[i];signs[i]=1
  for j in chunk:
   for k,side in adjacent[j]:
    if signs[k]:continue
    signs[k]=signs[j]*side;chunk.append(k)
  idx=np.asarray(chunk)
  if (signs[idx]*dots[idx]).sum()<0:signs[idx]*=-1
  parts.append(len(chunk))
 print('flips',np.sum(signs<0),'charts',len(parts),'facing away from normals',np.sum(signs*dots<0))
 return signs
signs=wind()
atlas=read('atlas',2)
# Check the compressed albedo as well as the live shader. An overflowing
# function far below the neckline once baked both front panels black,
# leaving an otherwise valid model that passed the geometry checks.
def verify_panels():
 from PIL import Image
 x,y,z=R[F].mean(axis=1).T
 inside=(region[F]==3).all(axis=1)&(y>=139)&(y<157)&(z>10)&(np.abs(x)>11)&(np.abs(x)<24)
 uv=atlas.reshape(-1,3,2).mean(axis=1)
 with Image.open(d/'color-map.jpg') as image:
  pixels=np.asarray(image.convert('RGB'))
  for side in (-1,1):
   samples=uv[inside&(x*side>0)]
   if not len(samples):raise ValueError('Missing upper garment panel')
   u,v=np.rint(samples*image.size-.5).astype(int).T
   lit=pixels[v,u].max(axis=1)>12
   if lit.mean()<.95:raise ValueError('Upper garment panel baked black')
   print('Panel',side,'valid colours',int(lit.sum()),'of',len(lit))
if meta.get('outfit')=='underwear':verify_panels()
_,orig,idx=np.unique(np.column_stack((F.ravel(),atlas)),axis=0,return_index=True,return_inverse=True)
j=F.ravel()[orig]
face=idx.reshape(-1,3)
face[signs>0]=face[signs>0][:,::-1]
# Staging data for a BVH check on the round-tripped mesh. Exclude
# the internal fans that close the scan where the legs were joined.
shell=(region==3)&(B[:,1]>229)&(np.arange(n)<meta['shellEnd'])
if fitted:
 # One continuous surface. Test non-adjacent sections of it: the
 # waistband and flanks versus the two upper legs below the hip fold.
 shell=(region==3)&(B[:,1]>217)&(B[:,1]<261)&(np.arange(n)>=meta['garmentStart'])
legs=((region==5)|(region==6))&(B[:,1]<400)
np.savez(d/'garment.npz', shell=face[shell[F].all(1)],
         legs=face[legs[F].all(1)], vertices=j)
P=space(V[j])
normals=N[j]*[1,-1,1]
normals=normals/norm(normals)[:,None]
attributes=dict(POSITION=acc(P,bounds=True),NORMAL=acc(normals),TEXCOORD_0=acc(atlas[orig]),
                JOINTS_0=acc(JS[j],'u1'),WEIGHTS_0=acc(WS[j]))
tri=acc(face.ravel(),'<u4',target=34963,bounds=True)
doc['meshes']=[dict(name='Yayoi_123',primitives=[dict(attributes=attributes,indices=tri,material=0)])]
add_gestures(doc,acc,meta,d,names,space)
add_ankle(doc,acc,meta,d,names,space)
add_hands(doc,acc,meta,d,names,space)
if 'breath' in meta:
 # The solver also adjusts welded skin normals. Export deltas of unit
 # vectors in the *same* chart and order as the rest pose.
 info=meta['breath']
 mesh=doc['meshes'][0]
 mesh.update(weights=[0.,0.],extras={'targetNames':info['targets']})
 targets=mesh['primitives'][0]['targets']=[]
 for label in info['targets']:
  delta=space(read('position'+label,3)[j])-P
  tip=read('normal'+label,3)[j]*[1,-1,1]
  change=tip/norm(tip)[:,None]-normals
  targets.append(dict(POSITION=acc(delta,bounds=True),NORMAL=acc(change)))
 # One scalar per shape per sample, interleaved inhale then exhale.
 count=info['count']
 wave=np.sin(np.linspace(0,2*np.pi*info['cycles'],count))
 wave[np.abs(wave)<1.e-10]=0
 weights=np.column_stack((wave.clip(min=0),(-wave).clip(min=0))).ravel()
 time=acc(np.arange(count)/info['fps'],target=None,bounds=True)
 sampler=dict(input=time,output=acc(weights,target=None),interpolation='LINEAR')
 channel=dict(sampler=0,target=dict(node=0,path='weights'))
 doc['animations'].append(dict(name=info['clip'],samplers=[sampler],channels=[channel]))
ct=texture('Albedo','color-map.jpg')
rt=texture('Roughness','orm-map.png')
nt=texture('SurfaceDetail','detail-map.jpg')
doc['materials']=[dict(name='Yayoi_'+meta.get('outfit','sailor').title(),doubleSided=True,
 pbrMetallicRoughness=dict(baseColorTexture=dict(index=ct),metallicFactor=0.,roughnessFactor=1.,metallicRoughnessTexture=dict(index=rt)),
 normalTexture=dict(index=nt,scale=.85))]
if 'enamel' in meta:
 # Keep the recessed strips behind the incisal edges, including their
 # vertex colours. A second skinned mesh lets an artist inspect the
 # actual teeth without disturbing the lip texture or the first UV set.
 info=meta['enamel']
 teeth=space(read('teethPosition',3)*[1,-1,1])
 enamel_normal=read('teethNormal',3)
 assert norm(enamel_normal).min()>.9
 tint=read('teethColor',3)
 enamel_tri=read('teethIndex',3,'<u4')[:,::-1]
 joints=np.zeros((len(teeth),4),np.uint8)
 weights=np.zeros((len(teeth),4),np.float32)
 joints[:,0]=names['Head']
 weights[:,0]=1
 a=dict(POSITION=acc(teeth,bounds=True),NORMAL=acc(enamel_normal),
        COLOR_0=acc(np.clip(tint,0,1)),JOINTS_0=acc(joints,'u1'),WEIGHTS_0=acc(weights))
 tooth_mat=dict(baseColorFactor=info['color']+[1.],metallicFactor=0.,roughnessFactor=.36)
 doc['materials'].append(dict(name='Ivory',doubleSided=True,pbrMetallicRoughness=tooth_mat,
                              emissiveFactor=[.039,.031,.038]))
 f=acc(enamel_tri.ravel(),'<u4',target=34963,bounds=True)
 prim=dict(attributes=a,indices=f,material=len(doc['materials'])-1)
 doc['meshes'].append(dict(name='Dental arches',primitives=[prim]))
 doc['scenes'][0]['nodes'].append(len(doc['nodes']))
 doc['nodes'].append(dict(name='Enamel',mesh=len(doc['meshes'])-1,skin=0,extras={'crowns':info['count']}))
data.extend(b'\0'*(-len(data)%4))
doc['buffers']=[dict(byteLength=len(data))]
js=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode()
js+=b' '*((-len(js))%4)
out=struct.pack('<4s4I',b'glTF',2,28+len(js)+len(data),len(js),0x4e4f534a)+js+struct.pack('<I4s',len(data),b'BIN\0')+data
(d/meta['name']).write_bytes(out)
print('GLB',len(out),'bytes;',len(j),'vertices',len(face),'triangles',len(bones),'joints')
