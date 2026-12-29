"""Compare the live contact envelope with the rendered foot.

Aim 1440 support planes at each foot in its neutral ankle frame. Skip
directions pointing back into the shin, where the ankle continues into
another contact group. Both rigs are measured against the current skin.
Interior clearances, the toe webs and the bedding have separate tests.
"""
import json
import os
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
# R11 capsule endpoints in ankle coordinates and their radii.
PREVIOUS = np.array([[0,0,0,0,26,1,9.1],
                     [0,9,6,0,37,11,10.4],
                     [0,34,10,0,48,21,11.6],
                     [-5,47,18,-6,53,32,7.3],
                     [6,46,17,5,53,30,6.8]])

def local_frame(limb,roll,sign):
 a,b = np.asarray(limb[-2:])
 y = (b-a)/np.linalg.norm(b-a)
 x = np.array([y[1], -y[0], 0.])
 x /= np.linalg.norm(x)
 z = np.cross(x,y)
 cr,sr = np.cos(roll),np.sin(roll)
 return a, np.column_stack((sign*(cr*x+sr*z), y, cr*z-sr*x))

def sample(data):
 meta = json.loads((data/'meta.json').read_text())
 p = np.fromfile(data/'position.bin','<f4').reshape(-1,3)
 h = np.fromfile(data/'bindPoint.bin','<f4').reshape(-1,3)[:,1]
 reg = np.fromfile(data/'region.bin','u1')[:len(p)]
 active = np.unique(np.fromfile(data/'tri.bin','<u4'))
 for side in (5,6):
  current = meta['footContacts'][str(side)]
  a,M = local_frame(meta['limbs'][str(side)],current['roll'], -1 if side==5 else 1)
  shape = np.asarray(current['spans'])
  for s in [0,3]:
   shape[:,s:s+3] = (shape[:,s:s+3]-a)@M
  pick = active[(reg[active]==side)&(h[active]>=518)]
  yield side, (p[pick]-a)@M, shape

def directions():
 t = np.arange(1440)
 w = (t+.5)/len(t)
 r = np.sqrt(1.-w*w)
 angle = t*np.pi*(3.-np.sqrt(5.))
 return np.array([r*np.cos(angle),w,r*np.sin(angle)])

def envelope(P,A):
 return np.max(np.maximum(P[:,:3]@A,P[:,3:6]@A)+P[:,6,None],axis=0)

def check(data):
 axes = directions()
 for side,points,new in sample(data):
  actual = np.maximum.reduce([np.max(p@axes,0) for p in np.array_split(points,32)])
  errors = np.abs(np.stack([envelope(q,axes) for q in (PREVIOUS,new)])-actual)
  old,after = errors.mean(1)
  print(f'Foot {side}, {len(new)} capsules, MAE {old:.3f} -> {after:.3f}, max {errors[1].max():.3f}')
  assert len(new)>=21 and (new[:,6]>0).all()
  assert after<.25*old and after<.4 and errors[1].max()<1.6

if __name__=='__main__':
 with TemporaryDirectory(prefix='undying-foot-') as tmp:
  subprocess.run(['node',ROOT/'tools/glb/dump.cjs'],cwd=ROOT,env=dict(os.environ,RIG_STAGE=tmp),check=True)
  check(Path(tmp))
