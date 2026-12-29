from snapshot import *
def smooth(a,b,u):
 t=np.clip((u-a)/(b-a),0,1)
 return t*t*(3-2*t)

bones=[];names={};points=[];parents=[]
# The fitted clothes replace a portion of the scan. Unused storage for
# the original skirt may contain zeroes. Never include it in the ruler.
fitted='garmentStart' in meta
reference=V[F.ravel(),1] if fitted else V[:,1]
scale=1.64/np.ptp(reference)
def space(P):
 return ((np.asarray(P)-[314,reference.max(),-3])*np.array([scale,-scale,scale])).astype('f')
def joint(name,p,parent=None):
 names[name]=len(bones)
 bones.append(name);points.append(space(p));parents.append(None if parent is None else names[parent])

labels=['Index','Middle','Ring','Little','Thumb']
start=meta['handStart'];end=start+meta['handCount']
fmap=read('meta',7);fids=np.arange(start,end)
digits={}
toes={}
toe_ids=np.arange(meta['footStart'],meta['footStart']+meta['footCount'])
toe_weights=read('toeWeights',4)
rays_weight=read('rayWeights',3)
assert len(rays_weight)==n
assert (rays_weight>=0).all() and (rays_weight[:,1:]<=1).all()
toe_indices=read('toeIndices',4,'u1')
assert len(toe_weights)==len(toe_indices)==len(toe_ids)
assert (toe_weights>=0).all() and toe_weights.sum(1).max()<1.000001
joint('Hips',[314,278,-3])
joint('Spine',[314,215,-1],'Hips')
joint('Chest',[314,154,0],'Spine')
joint('Neck',[314,112,3],'Chest')
joint('Head',[314,92,12],'Neck')
for id,suffix,direction in [(1,'.R',-1),(2,'.L',1)]:
 arm=meta['limbs'][str(id)]
 leg=meta['limbs'][str(id+4)]
 joint('Shoulder'+suffix,[314+14*direction,119,1],'Chest')
 joint('UpperArm'+suffix,arm[0],'Shoulder'+suffix)
 joint('Forearm'+suffix,arm[1],'UpperArm'+suffix)
 joint('Hand'+suffix,arm[2],'Forearm'+suffix)
 local=iter(meta['grasp']['neutral'][str(id)])
 for j,label in enumerate(labels):
  mask=(region[fids]==id)&(fmap[:,0]==j)
  samples=fmap[mask,1]
  lengths=meta['bones'][j][5]
  js=[label+suffix,label+'Tip'+suffix]
  if len(lengths)==3:js.insert(1,label+'Intermediate'+suffix)
  digits[id,j]=(fids[mask],samples.copy(),lengths,js)
  parent='Hand'+suffix
  base='ThumbBase' if j==4 else label+'Metacarpal'
  for bone in [base+suffix,*js]:
   joint(bone,next(local),parent)
   parent=bone
 assert next(local,None) is None
 joint('Thigh'+suffix,leg[0],'Hips')
 joint('Shin'+suffix,leg[1],'Thigh'+suffix)
 joint('Foot'+suffix,leg[2],'Shin'+suffix)
 # Keep the original Toes controls as common parents. The individual
 # roots, two hinges on the first ray and three on each other ray,
 # come from the same posed frames that emitted the neutral mesh.
 rays=meta['toeJoints'][str(id+4)]
 tmt=meta['metatarsals'][str(id+4)]
 joint('Toes'+suffix,np.mean(tmt,axis=0),'Foot'+suffix)
 for digit,ray in enumerate(rays):
  label='Hallux' if digit==0 else 'Toe'+str(digit+1)
  chain=['','Tip'] if digit==0 else ['','Intermediate','Tip']
  assert len(ray)==len(chain)+1
  parent=label+'Metatarsal'+suffix
  joint(parent,tmt[digit],'Toes'+suffix)
  for k,part in enumerate(chain):
   name=label+part+suffix
   joint(name,ray[k],parent)
   toes[id,3*digit+k]=names[name]
   parent=name
points=np.array(points)
X,Y,Z=B.T
weights=np.zeros((n,len(bones)),'f')
def add(name,mask):
 weights[:,names[name]]+=mask
arm=((region==1)|(region==2))*smooth(109,133,Y)
leg=((region==5)|(region==6))*smooth(276,313,Y)
owner=region.copy()
if fitted:
 # Follow the real shoulder and thigh drivers from the pattern.
 # A fitted hip row can start turning well before the UV boundary.
 startSuit=meta['garmentStart']
 driver=read('garmentDriver',1,'u1')
 influence=read('garmentWeight')
 assert len(driver)==len(influence)==n-startSuit
 assert np.all((influence>=0)&(influence<=1))
 owner[startSuit:]=driver
 arm[startSuit:]=influence*np.isin(driver,[1,2])
 leg[startSuit:]=influence*np.isin(driver,[5,6])
core=1-arm-leg
hip=smooth(194,254,Y)
spine=smooth(144,201,Y)
neck=1-smooth(102,135,Y)
head=1-smooth(93,109,Y)
# Smooth partition of unity. The roots in the cloth and on the neck
# keep their weights when an atlas chart splits a vertex.
add('Hips',core*hip*spine)
add('Spine',core*spine*(1-hip))
add('Chest',core*(1-spine)*(1-neck))
add('Neck',core*neck*(1-head))
add('Head',core*neck*head)
# Each panel starts at the same hip weight. The front must follow the
# lifted thigh, while the lining behind it still hangs from the waist.
# A broad, symmetric crossover spreads the twist along the centre folds.
panel=(region==3)*smooth(220,315,Y)*(.29+.565*smooth(-16,25,Z))
if fitted:panel.fill(0)
skirt=weights[:,names['Hips']]*panel
weights[:,names['Hips']]-=skirt
for id,suffix,sign in [(1,'.R',-1),(2,'.L',1)]:
 A=arm*(owner==id)
 cap=smooth(117,148,Y)
 elbow=smooth(180,207,Y)
 wrist=smooth(251,275,Y)
 add('Shoulder'+suffix,A*(1-cap))
 add('UpperArm'+suffix,A*(cap-elbow))
 add('Forearm'+suffix,A*(elbow-wrist))
 add('Hand'+suffix,A*wrist)
 # Blend the collar and the torso with the corresponding shoulder.
 shoulder=smooth(21,47,(X-314)*sign)*(1-smooth(126,148,Y))*smooth(107,121,Y)*.54
 portion=weights[:,names['Chest']]*shoulder
 weights[:,names['Chest']]-=portion
 add('Shoulder'+suffix,portion)
 for j in range(5):
  ix,along,lengths,js=digits[id,j]
  edge=[smooth(-1.5,3.6 if j!=4 else 6.3,along)]
  boundary=0
  for length in lengths[:-1]:
   boundary+=length
   edge.append(smooth(boundary-2.22,boundary+2.22,along))
  edge.append(np.zeros_like(along))
  weights[ix]=0
  parent='ThumbBase' if j==4 else labels[j]+'Metacarpal'
  weights[ix,names[parent+suffix]]=1-edge[0]
  for k,bone in enumerate(js):
   weights[ix,names[bone]]=edge[k]-edge[k+1]
 # Skin the first web to the same three frames as the real-time cage.
 # Let the wrist and the index stay independent of thumb opposition.
 palm=(region[fids]==id)&(fmap[:,0]<0)
 ix=fids[palm]
 amount=weights[ix,names['Hand'+suffix]].copy()
 link=smooth(0,1,fmap[palm,1])
 saddle=fmap[palm,5]*(1-link)+link*(1-smooth(-1.5,6.3,4.69))
 phalanx=link*smooth(-1.5,6.3,4.69)
 weights[ix,names['ThumbBase'+suffix]]=amount*saddle
 weights[ix,names['Thumb'+suffix]]=amount*phalanx
 weights[ix,names['Hand'+suffix]]=amount*(1-saddle-phalanx)
 # Preserve any thenar influence. Split the remaining palm weight
 # across its two neighbours using the game's material coordinates.
 ray,t,w=rays_weight.T
 palm=weights[:,names['Hand'+suffix]]*w
 weights[:,names['Hand'+suffix]]-=palm
 for j in range(4):
  add(labels[j]+'Metacarpal'+suffix,palm*np.where(ray==j,1.-t,np.where(ray==j-1,t,0.)))
 L=leg*(owner==id+4)
 knee=smooth(375,410,Y)
 foot=smooth(506,537,Y)
 group=smooth(556,574,Y)
 add('Thigh'+suffix,L*(1-knee))
 add('Shin'+suffix,L*(knee-foot))
 add('Foot'+suffix,L*(foot-group))
 add('Toes'+suffix,L*group)
 # The runtime stores only deltas from the parent frame. Turn the
 # missing coefficient back into an explicit glTF parent weight.
 select=region[toe_ids]==id+4
 ix=toe_ids[select]
 weights[ix]=0
 strength=toe_weights[select]
 source=toe_indices[select]
 fixed=np.maximum(0.,1.-strength.sum(1))
 weights[ix,names['Foot'+suffix]]=fixed*(1.-group[ix])
 weights[ix,names['Toes'+suffix]]=fixed*group[ix]
 for key in range(15):
  if key==2:continue  # the hallux has no intermediate bone
  amount=(strength*(source==key)).sum(1)
  assert amount.max()>.45
  weights[ix,toes[id,key]]=amount
 # Use the unassigned chart coefficient exactly once. The heel loft
 # and original instep, outside that chart, share the same ray field.
 roots=weights[:,[names['Foot'+suffix],names['Toes'+suffix]]].sum(1)
 beams=roots*w
 beams[ix]=np.minimum(fixed,w[ix])
 extra=roots-beams
 weights[:,names['Foot'+suffix]]=extra*(1.-group)
 weights[:,names['Toes'+suffix]]=extra*group
 for j in range(5):
  label='Hallux' if j==0 else 'Toe'+str(j+1)
  add(label+'Metatarsal'+suffix,beams*np.where(ray==j,1.-t,np.where(ray==j-1,t,0.)))
 add('Thigh'+suffix,skirt*smooth(-24,24,(X-314)*sign))
assert np.all(weights>=-.000001)
assert (abs(weights.sum(1)-1)<.00001).all()
# Use identical weights for every UV duplicate. Preserve normal splits.
hair=read('hair',dt='u1')
assert len(hair)==len(V) and np.all(np.ptp(hair[F],axis=1)==0)
welded,inverse=np.unique(np.column_stack((V,hair)),axis=0,return_inverse=True)
inverse=inverse.ravel()
W=np.zeros((len(welded),len(bones)),'f')
np.add.at(W,inverse,weights)
js=np.argsort(-W,axis=1,kind='stable')[:,:4]
ws=np.take_along_axis(W,js,axis=1)
ws/=ws.sum(1,keepdims=True)
js[ws<.0000001]=0;ws[ws<.0000001]=0
JS=js[inverse].astype('u1');WS=ws[inverse].astype('<f4')
if __name__=='__main__':
 print(len(bones),'bones',len(welded),'welded positions')
 print([(name,int((ws*(js==k)).sum())) for k,name in enumerate(bones)][:26])
 print('sum error',abs(WS.sum(1)-1).max(),'max joints',np.count_nonzero(WS,axis=1).max())
