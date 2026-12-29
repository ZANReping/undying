"""Fit a smooth union of overlapping spheres inside the scanned head and hair."""
from mesh import F, arr, y, z, rid, np
from scipy import ndimage as ndi
from scipy.optimize import minimize
from scipy.spatial.distance import cdist

def volume():
 scale=1.5
 shape=(160,170,160)
 center=np.array([79.,82.,79.])
 mask=(rid==0)&((y<95.13)|(z<-26))
 points=(arr[:,:3].astype(float)-[0,52,0])*[.956,.955,.935]
 triangles=points[F[mask[F].all(1)]]
 # Dense triangle samples include the upper hair part, bangs and jaw.
 L=np.linalg.norm(triangles-np.roll(triangles,1,axis=1),axis=2).max(1)
 T=[]
 for lo,hi in zip([0,1.25,2.5,5,10],[1.25,2.5,5,10,20]):
  k=(L>lo)&(L<=hi)
  d=int(np.ceil(hi*scale*1.82))
  u,v=np.triu_indices(d+1)
  t=np.column_stack([u,v-u,d-v])/d
  T.append((t@triangles[k]).reshape(-1,3))
 samples=np.vstack(T)
 surface=np.zeros(shape,bool)
 surface[tuple(np.rint(samples*scale+center).astype(int).T)]=1
 # Inner strands need not catch a limb. Extract the visible envelope
 # along each principal axis and close narrow gaps between locks.
 body=np.ones_like(surface)
 for i in range(3):
  hit=np.logical_or.accumulate(surface,axis=i)
  if i!=1:hit&=np.flip(np.logical_or.accumulate(np.flip(surface,axis=i),axis=i),axis=i)
  body&=hit
 body=ndi.binary_fill_holes(ndi.binary_closing(body,iterations=5))
 body=ndi.gaussian_filter(body.astype('f4'),1.54)>.42
 D=ndi.distance_transform_edt(body)/scale
 sdf=ndi.gaussian_filter((D-ndi.distance_transform_edt(~body)/scale).astype('f4'),1.5)
 def clearance(B):
  coords=(B[:,:3]*scale+center).T
  sample=lambda z:ndi.map_coordinates(sdf,z,order=1,mode='nearest')
  dist=sample(coords)
  delta=1.12
  g=np.stack([(sample(coords+u[:,None])-sample(coords-u[:,None]))*(scale/(2*delta)) for u in np.eye(3)*delta],axis=1)
  return dist,g
 # A uniform sample of visible skin prevents dense eyelid or hair-tip
 # loops from biasing the fit. Close a thin layer around narrow locks.
 target=body&~ndi.binary_erosion(body)
 a=np.argwhere(target)
 # Project the voxel boundary to a smooth subvoxel surface.
 S=ndi.gaussian_filter(body.astype('f4'),1.9)
 G=np.stack([g[target] for g in np.gradient(S)],axis=1)
 p=a+(.454-S[target])[:,None]*G/np.maximum(.00001,np.sum(G*G,axis=1)[:,None])
 target=(p-center)/scale
 grid=D>ndi.maximum_filter(D,3)-.38
 grid[::4,::4,::4]=True
 candidate=np.argwhere((D>2.24)&grid)
 rad=D[tuple(candidate.T)]
 return target,(candidate-center)/scale,rad,clearance


def optimize(C,target,clearance,steps=40):
 def value(v):
  B=v.reshape(-1,4)
  delta=cdist(target,B[:,:3])-B[:,3]
  j=delta.argmin(axis=1)
  h=delta[np.arange(len(target)),j]
  cost=(1+.067*h*h)*h*h
  w=2*h*(1+.134*h*h)
  z=B[j,:3]-target
  d=np.sqrt((z*z).sum(1))
  g=np.empty_like(B)
  for k in range(3):g[:,k]=np.bincount(j,weights=w*z[:,k]/np.maximum(d,.000001),minlength=len(B))
  g[:,3]=-np.bincount(j,weights=w,minlength=len(B))
  L,G=clearance(B)
  excess=np.maximum(0.,B[:,3]-L-.91)
  weight=len(target)*.025
  g[:,:3]-=2*weight*excess[:,None]*G
  g[:,3]+=2*weight*excess
  return cost.sum()+weight*(excess@excess),g.ravel()
 return minimize(value,C.ravel(),jac=True,method='L-BFGS-B',bounds=[(-43,43),(-46,38),(-43,40),(2.2,47)]*len(C),options={'maxiter':steps}).x.reshape(-1,4)


def fit(target,Q,R,clearance,count=42):
 # Add an interior sphere under the most under-covered part of the
 # shell. Refit all centres and radii, penalising excursions outside
 # the voxelised surface so a sphere cannot approach it from outside.
 fitPts=target[::7]
 C=[]
 gap=np.full(len(fitPts),100.)
 for j in range(count):
  if not len(C):k=R.argmax();radius=R[k]
  else:
   p=fitPts[gap.argmax()]
   d=np.linalg.norm(Q-p,axis=1)-R
   score=np.sqrt(R)*.55-abs(d)*2.
   for c in C:
    score[((Q-c[:3])**2).sum(1)<min(6,c[-1]*.4)**2]=-1e5
   k=score.argmax()
   radius=R[k]+min(.84,max(0.,d[k]-.12))
  C=np.vstack([np.asarray(C).reshape(-1,4),np.r_[Q[k],radius]])
  if j in [1,4,8,12,17,22,27,33,38,44,51,count-1]:C=optimize(C,fitPts,clearance,50)
  gap=(cdist(fitPts,C[:,:3])-C[:,3]).min(1)
 return optimize(C,target[::2],clearance,80)


def head_shape():
 targets,centres,radii,clearance=volume()
 spheres=fit(targets,centres,radii,clearance).round(2)
 residual=(cdist(targets,spheres[:,:3])-spheres[:,3]).min(1)
 mean=np.abs(residual).mean()
 print('Head',len(spheres),'spheres,',len(targets),'samples, mean error',round(mean,3))
 assert mean<.9 and np.max(np.abs(residual))<4.5
 return spheres.tolist()
