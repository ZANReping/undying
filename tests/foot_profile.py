"""Measure unposed toe lengths directly against the original scan.

Intersect triangles with a sagittal plane through each ray. Use the same
oblique line at the sulcus in both meshes. Length here is the projection
onto the forefoot axis from that line to the tip, not medical bone length
or length measured from a camera view.
"""
import json
import sys
from pathlib import Path
import numpy as np

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
from mesh import arr, F, rid
from compact import unpack
from feet import C, D

def axis_positions(p,side):
 x,y,z=p[:,:3].astype(float).T
 u=(abs(x)-np.interp(y,[490,540,570,596],[16,14,14,15]))*.97
 v=(y-540)*59/57
 w=(z-np.interp(y,[540,558],[-4,-9]))*.94
 forward=(v-43)*C+(w-19)*D+.34*u+1.38*(side-5)
 return u,forward

def section_end(indices,u,f,x):
 p=indices[(u[indices].min(1)<=x)&(u[indices].max(1)>x)]
 a,b=p.ravel(),p[:,[1,2,0]].ravel()
 cut=(u[a]<=x)!=(u[b]<=x)
 a,b=a[cut],b[cut]
 projected=f[a]+(f[b]-f[a])*(x-u[a])/(u[b]-u[a])
 return projected.max()

def profile():
 scan=json.loads((ROOT/'refinements.js').read_text().split('const scanRefinement=')[-1].rstrip(' ;\n'))
 buf=lambda k,d:np.frombuffer(unpack(scan[k]),d)
 cur=np.r_[arr,buf('add','<f4').reshape(-1,8)]
 kinds=np.r_[rid,buf('regions','u1')]
 candidate=np.r_[np.delete(F,buf('omit','<u4'),axis=0),buf('tri','<u4').reshape(-1,3)]
 group=np.flatnonzero((candidate>=scan['footStart']).any(1)&(candidate<scan['handStart']).all(1))
 assert cur[candidate[group],1].min()>565
 print('Side   Toe       Original    Current     Increase')
 for side in [5,6]:
  t=(rid[F]==side).all(1)&(arr[F,1]>536).all(1)
  r=(kinds[candidate]==side).all(1)&(cur[candidate,1]>536).all(1)
  old=F[t];new=candidate[r]
  # At the ankle boundary we omit the proximal triangles. Every
  # downstream edge, including duplicate UV islands, must still have
  # exactly two incident triangles when welded by material position.
  positions,inv=np.unique(cur[:,:3],axis=0,return_inverse=True)
  ids=inv.ravel()[new]
  pairs=ids[:,[[0,1],[1,2],[2,0]]].reshape(-1,2)
  edges,tally=np.unique(np.sort(pairs,axis=1),axis=0,return_counts=True)
  mask=positions[edges,1].min(1)>546
  assert np.all(tally[mask]==2), (side, 'open or nonmanifold foot')
  assert np.all(edges[:,0]!=edges[:,1])
  a=axis_positions(arr,side);b=axis_positions(cur,side)
  # A geometrically fixed measurement over the exposed part of the toe.
  gains=[]
  for j,x in enumerate([-9.25,-3.3,1.28,5.75,9.73]):
   u=x+(side-5)*1.12
   before=section_end(old,*a,u)-9
   after=section_end(new,*b,u)-9
   gain=after/before-1
   print(f'{"R" if side==5 else "L"}        {j+1}      {before:8.3f}   {after:8.3f}        {100*gain:4.1f}%')
   assert .125<gain<.35,(side,j,gain)
   gains.append(gain)
  width=np.ptp(b[0][new])-np.ptp(a[0][old])
  pct=100*width/np.ptp(a[0][old])
  print(f'Average gain {np.mean(gains)*100:.2f}%, width change {pct:+.2f}%, {mask.sum()} paired edges')
  assert abs(pct)<1

if __name__=='__main__':
 profile()
