from snapshot import *
from PIL import Image
from scipy.ndimage import distance_transform_edt
padded=np.array(Image.open(d/'color.png'))
mask=padded[:,:,3]<50
print('coverage',1-np.mean(mask),flush=True)
# Fill border texels before building mip chains, including tiny UV islands.
q=distance_transform_edt(mask,return_distances=False,return_indices=True)
for name in ('color','orm','detail'):
 img=np.asarray(Image.open(d/(name+'.png')))
 c=img[q[0],q[1],:3]
 if name=='orm':
  print('roughness',c[:,:,1].min(),c[:,:,1].max(),flush=True)
  Image.fromarray(c).save(d/'orm-map.png','PNG')
 else:
  Image.fromarray(c).save(d/(name+'-map.jpg'),quality=98,subsampling=0)
