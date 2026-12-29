from pathlib import Path
import numpy as np,json
import os
d=Path(os.environ["RIG_STAGE"])
meta=json.loads((d/'meta.json').read_text())
def read(k,size=1,dt='<f4'):
 r=np.fromfile(d/(k+'.bin'),dt)
 return r.reshape(-1,size) if size>1 else r
V,N,R,B=[read(name,3) for name in ['position','normal','rest','bindPoint']]
F=read('tri',3,'<u4').astype(int)
UV=read('uv',2)
region=read('region',1,'u1')
zone=read('feature')
n=len(V)
def cross(T):
 a,b,c=T.transpose(1,0,2)
 return np.cross(b-a,c-a)
def norm(x):
 return np.sqrt((x*x).sum(-1))
