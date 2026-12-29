"""Recover the palm boundary and the local wrist frame."""
from mesh import J,arr,np
from collections import defaultdict
def border(fs):
 a=J[fs];g=defaultdict(set);back=dict(zip(a.ravel(),fs.ravel()))
 for i,j in zip(a.ravel(),np.roll(a,1,axis=1).ravel()):
  if j in g[i]:g[i].remove(j);g[j].remove(i)
  else:g[i].add(j);g[j].add(i)
 for u in list(g):
  while g[u]:
   l=[u];i=u
   while g[i]:
    j=g[i].pop();g[j].remove(i);i=j
    if i==u:break
    l.append(i)
   if len(l)>2:yield np.array([back[v] for v in l])
def palmcoords(idx,side):
 q=arr[idx,0]*side;h=arr[idx,1];z=arr[idx,2]
 dx=q-np.interp(h,[238,269,294,309,328,346],[58.6,64.8,68,69,70,67])
 dz=z-np.interp(h,[200,267,295,340],[-5.5,-2,0,1])
 a=np.clip((h-238)/69,0,1);a=a*a*(3-2*a)*1.2
 return np.stack([np.cos(a)*dx-np.sin(a)*dz,(h-294)*46/52,np.sin(a)*dx+np.cos(a)*dz],axis=-1)
