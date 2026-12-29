"""Read the original GLB-derived scan buffers without editing the source."""
import json,base64
from pathlib import Path
import numpy as np
from scipy import sparse
from io import BytesIO
from PIL import Image
root=Path(__file__).resolve().parents[1]
data=(root/'rigdata.js').read_text(encoding='utf-8').strip()
asset=json.loads(data.split('=',1)[1].rstrip(';'))
n=asset['n']
from compact import unpack
buf=unpack(asset['geometry'])
arr=np.frombuffer(buf,'<f4',count=n*8).reshape(n,8).copy()
rid=np.frombuffer(buf,'u1',n,n*32).copy()
F=np.frombuffer(buf,'<u2',offset=n*33).reshape(-1,3).astype(np.int32)
P=np.array(asset['patches']).reshape(-1,3)
x,y,z=coords=arr[:,:3].T;uv=arr[:,3:5];N=arr[:,5:].copy();N[:,1]*=-1
V,J=np.unique(arr[:,:3],return_inverse=True,axis=0)
J=J.ravel()
