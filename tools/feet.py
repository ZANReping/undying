"""Fit five articulated rays to each scanned forefoot.

The source has connected triangles between adjacent toe tips. Retain the
vertices behind the ball, share the exact border and retire only the fused
ends. Units are the game's unposed bed units. U grows toward the little
toe on both sides. S is forward, H is dorsal, with a transverse slope for
the metatarsal arch. These are material coordinates, not world axes.
"""
import base64
from collections import defaultdict
from math import sin,cos,exp,pi,sqrt
from scipy.interpolate import PchipInterpolator
from mesh import F, rid, x, y, z, np, arr, J
from palm import border

# Matched sections through 123.glb. The two halves have slightly different
# arch height and a different offset from the centre of the ankle.
C=.46
D=sqrt(1-C*C)
original=[19.25,19.25,18.94,18.33,16.44]
extension=[2.12,2.56,2.36,2.04,1.64]
# The area over the joints and the toe pads are independent profiles.
along=[6,7.6,9,10,11,12,13,14,15,16,17,18,19,20]
dorsal=[
 [-.45,-1.21,-1.76,-1.83,-1.72,-1.57,-1.44,-1.17,-.91,-.68,-.42,-.31,-.29,-.29],
 [1.52,.34,-.54,-1.09,-1.68,-1.95,-2.27,-2.59,-2.76,-2.88,-2.94,-2.89,-2.86,-2.86],
 [2.00,.91,-.14,-.73,-1.29,-1.76,-2.21,-2.54,-2.88,-3.13,-3.31,-3.27,-3.24,-3.24],
 [1.09,.17,-.55,-1.22,-1.78,-2.25,-2.69,-3.11,-3.47,-3.67,-3.77,-3.76,-3.75,-3.75],
 [-.35,-1.00,-1.63,-2.16,-2.57,-3.07,-3.41,-3.76,-3.92,-3.95,-3.96,-3.96,-3.96,-3.96]]
plantar=[
 [-11.6,-10.98,-10.11,-9.54,-9.43,-9.63,-9.63,-9.47,-9.18,-8.97,-8.82,-8.75,-8.74,-8.74],
 [-11.2,-10.68,-9.87,-8.97,-8.19,-8.10,-8.25,-8.49,-8.72,-8.81,-8.83,-8.81,-8.76,-8.76],
 [-10.1,-9.87,-9.42,-8.68,-7.99,-7.88,-8.14,-8.50,-8.79,-8.99,-9.03,-9.02,-9.01,-9.01],
 [-9.5,-9.42,-9.03,-8.42,-7.98,-8.09,-8.46,-8.79,-9.05,-9.16,-9.18,-9.17,-9.17,-9.17],
 [-8.5,-8.70,-8.17,-7.89,-7.74,-7.94,-8.31,-8.60,-8.81,-8.89,-8.86,-8.86,-8.86,-8.86]]
top=[PchipInterpolator(along,k) for k in dorsal]
bottom=[PchipInterpolator(along,k) for k in plantar]
# Edge positions of adjacent rays are shared at the web. The bases
# follow the oblique necks of the metatarsals.
inner=[-13.53,-6.10,-1.17,3.31,7.76,12.57]
outer=[-12.99,-5.44,-.79,3.59,7.57,11.88]
segments=[48,32,32,32,32]
def smooth(a,b,x):
 t=max(0,min(1,(x-a)/(b-a)))
 return t*t*(3-2*t)
def interp(a,b,t):
 return a+(b-a)*t
def edge(id,j,t):
 return interp(inner[j],outer[j],smooth(6,17,t))+(id-5)*[1.17,1.10,1.03,1.08,1.17,1.29][j]
def shift(j,t):
 # Extend the shafts. Do not stretch the nails or the fold over the tip.
 return t+extension[j]*smooth(7,15,t)
def profile(id,j,t):
 dh=(id-5)*[.50,.57,.69,.84,1.00][j]
 return float(top[j](t))+dh*(.7+.3*smooth(8,15,t)),float(bottom[j](t))+dh

def foot_frame(id):
 sign=-1 if id==5 else 1
 u=(sign*x-np.interp(y,[490,540,570,596],[16,14,14,15]))*.97
 v=np.interp(y,[410,540,597],[392,518,577])-518
 w=(z-np.interp(y,[455,540,558,597],[-5,-4,-9,-9]))*.94
 return np.stack([u,(v-43)*C+(w-19)*D+.34*u+1.38*(id-5),
                  -(v-43)*D+(w-19)*C+.215*u+1.10*(id-5)],axis=1)

def local(id,u,s,h):
 l=s-.34*u-1.38*(id-5)
 t=h-.215*u-1.10*(id-5)
 return u,43+C*l-D*t,19+D*l+C*t

def scan_position(id,p):
 u,v,w=local(id,*p)
 Y=540+v*57/59
 X=u/.97+np.interp(Y,[540,570,596],[14,14,15])
 return [X if id==6 else -X,Y,w/.94+np.interp(Y,[540,558],[-4,-9])]

def pivots(id,j):
 # Flexion stops behind the nail-bearing part. The first ray has a
 # single interphalangeal hinge. Others have a proximal and distal pair.
 times=[[2.1,10.65],[2.36,9.76,13.46],[2.57,9.72,13.29],
        [2.74,9.47,12.94],[3.16,9.34,11.89]][j]
 ret=[]
 for k,t in enumerate(times+[original[j]]):
  u=(edge(id,j,t)+edge(id,j+1,t))*.5
  a,b=profile(id,j,max(t,6))
  h=(a+b)*.5
  if k==0:h+=[.19,.21,-.01,-.24,-.41][j]
  if k==len(times):h+=[.84,.28,.24,.18,.17][j]
  r=[3.61,2.10,1.96,1.83,1.68][j]
  ret.append([*local(id,u,shift(j,t),h),r*(.95 if k==len(times) else 1)])
 return ret

def section(P,T,level):
 # Intersect edges even on a UV split. A band of nearby vertices
 # overweights the dense outer edge of the ball.
 A=P[:,1]
 G=T[(A[T].min(1)<=level)&(A[T].max(1)>level)]
 a,b=G.ravel(),G[:,[1,2,0]].ravel()
 mask=(A[a]<=level)!=(A[b]<=level)
 a,b=a[mask],b[mask]
 t=(level-A[a])/(A[b]-A[a])
 X=P[a]+(P[b]-P[a])*t[:,None]
 X=X[:,[0,2]]-[0,-4.8]
 theta=np.arctan2(X[:,0],X[:,1])
 radius=np.linalg.norm(X,axis=1)
 def at(k):
  r=np.interp(k,theta,radius,period=2*pi)
  return np.array([r*sin(k),level,r*cos(k)-4.8])
 return at

def ring(id,j,t,k):
 # Smoothly changing cross sections carry dorsal knuckles, a shallow
 # saddle and a fuller plantar pulp. The nail and its rim are displaced
 # on the same mesh, so a folded toe cannot expose a floating plate.
 a=k*2*pi/segments[j]
 ux,up=sin(a),cos(a)
 n=original[j]
 cap=n-t
 def roundoff(length):
  return sqrt(max(0,1-max(0,1-cap/length)**2))
 l,r=edge(id,j,t),edge(id,j+1,t)
 clear=.118+.059*smooth(8,14,t)
 l+=clear if j>0 else 0
 r-=clear if j<4 else 0
 mid=(l+r)*.5
 width=(r-l)*.5
 hinge=[10.62,13.51,13.35,12.95,11.81][j]
 joint=exp(-((t-hinge)/1.1)**2)
 pinch=exp(-((t-hinge-.74)/.66)**2)
 # The lateral wall arches over each joint and narrows before
 # the round pad under the nail. The fifth toe turns slightly in.
 waist=exp(-((t-[12.99,11.64,11.61,11.31,10.98][j])/1.14)**2)
 knuckle=exp(-((t-[10.88,10.36,10.32,10.16,9.91][j])/1.02)**2)
 width*=1+.034*joint-.048*pinch-.071*waist+.014*knuckle
 route=[-.21,-.09,.025,.048,.061][j]*sin(pi*smooth(8,n,t))
 route+=([.06,.07,.094,.031,-.054][j] if id==6 else 0)*smooth(10,n,t)
 mid+=route
 sx=roundoff([3.68,2.39,2.23,2.16,2.13][j])
 dx=ux*width*sx*(1+.154*up**2)
 u=mid+dx+[.24,.09,.06,-.03,-.17][j]*smooth(13,n,t)
 T,B=profile(id,j,t)
 center=(B+T)*.5+[.91,.34,.25,.20,.22][j]*smooth(n-3.4,n,t)
 s=shift(j,t)+.312*dx
 if up>0:
  depth=(T-center)*roundoff([1.6,1.23,1.10,1.03,.91][j])
  h=center+up*depth*(1+.27*ux*ux)
 else:
  depth=(center-B)*roundoff([4.5,2.45,2.32,2.21,1.98][j])
  h=center+up*depth*(1+.095*ux*ux)
 h+=.16*dx
 # Keep the tendon and distal folds low enough to read under grazing light.
 h+=up*(.132*joint-.091*pinch-.137*waist+.10*knuckle)*sx
 h+=.07*max(0.,up)**3*knuckle
 h+=.061*max(0.,-up)*waist
 nv=[2.96,2.20,2.01,1.96,1.75][j]
 turn=a+[.093,.046,-.024,-.125,-.303][j]+(id-5)*.017
 nx=sin(turn)*[1.30,1.45,1.47,1.49,1.63][j]
 ny=(nv-cap)/[2.43,1.69,1.52,1.38,1.10][j]
 if cos(turn)<.08:
  nx=1.78 if nx>=0 else -1.78
  ny=2.68
 if cap<=.00001:nx=0;ny=2.72
 ny+=.052*nx*nx+.068*nx*sin(j+1)
 q=(abs(nx*(1+.045*ny))**2.62+abs(ny)**2.62)**(1/2.62)
 bump=(.068*max(0,1.52-q*q)-.024*exp(-((q-1.065)/.19)**2))*sx
 h+=up*bump;u+=ux*bump
 crease=exp(-((t-hinge-.24*ux*ux)/.29)**2)
 shade=.08+.112*max(0,-up)+.106*joint+.072*crease+.164*smooth(n-3.9,n-.55,t)
 shade+=.092*knuckle+.06*abs(ux)**3
 return np.array([u,s,h]),nx,ny,shade
def ankle_edges(blocked):
 # A near-collinear triangle on the ankle can invert as the foot turns.
 # Flip its long diagonal only in convex, single-UV quads. No point,
 # normal, material coordinate or skin weight moves in this operation.
 candidate=np.flatnonzero((rid[F]>=5).all(1)&(y[F]>516).all(1)&(y[F]<542).all(1))
 edges={}
 for i in candidate:
  a,b,c=map(int,F[i])
  for u,v,w in ((a,b,c),(b,c,a),(c,a,b)):edges[u,v]=i,w
 def quality(T):
  p=arr[T,:3].astype(float)
  ab,bc,ca=(p-p[:,[1,2,0]]).transpose(1,0,2)
  n=np.cross(ab,bc)
  length=np.maximum(1.e-15,np.linalg.norm(n,axis=1))
  # Minimum altitude divided by the longest side length.
  score=length/np.max(((p-p[:,[1,2,0]])**2).sum(2),axis=1)
  return score,n/length[:,None]
 def uv(T):
  t=arr[T,3:5].astype(float)
  return np.linalg.det(t[:,1:]-t[:,:1])
 score,_=quality(F[candidate])
 used=set(blocked);remove=[];pairs=[]
 for k in np.argsort(score):
  if score[k]>=.04:break
  i=candidate[k]
  if i in used:continue
  t=F[i];p=arr[t,:3]
  ix=np.argmax(((p-p[[1,2,0]])**2).sum(1))
  a,b,c=map(int,np.roll(t,-ix))
  if (b,a) not in edges:continue
  j,d=edges[b,a]
  if j in used or (c,d) in edges or (d,c) in edges:continue
  first=np.array([[a,b,c],[b,a,d]])
  second=np.array([[a,d,c],[b,c,d]])
  before=uv(first);after=uv(second)
  if min(np.r_[before,after]*np.sign(before[0]))<1.e-10:continue
  q,n=quality(second)
  if q.min()<.12 or n[0]@n[1]<.94:continue
  used.update([i,j]);remove.extend([i,j]);pairs.extend(second.tolist())
 print('Retriangulated',len(remove)//2,'ankle diagonals')
 return remove,pairs

def refine_arch(rows,insert):
 # Sample the curved midpoint of a cubic Hermite edge, using tangents
 # from both incidence normals. Keep all original vertices. A shared
 # spatial edge, including any UV copies, receives the same offset.
 first=len(rows)
 omit=[];faces=[]
 for side in (5,6):
  material=foot_frame(side)
  fit=np.flatnonzero((rid[F]==side).all(1)&(y[F]>520).all(1))
  P=np.asarray([local(side,*p) for p in material[np.unique(F[fit])]])
  V=np.zeros((len(arr),3))
  V[np.unique(F[fit])]=P
  a,b,c=V[F[fit]].transpose(1,0,2)
  normal=np.cross(b-a,c-a)
  normal/=np.maximum(np.linalg.norm(normal,axis=1)[:,None],1.e-9)
  area=np.zeros_like(V)
  for k in range(3):
   A,B,C=V[np.roll(F[fit],k,axis=1)].transpose(1,0,2)
   angle=np.arctan2(np.linalg.norm(np.cross(B-A,C-A),axis=1),((B-A)*(C-A)).sum(1))
   np.add.at(area,J[F[fit,(-k)%3]],normal*angle[:,None])
  area/=np.maximum(np.linalg.norm(area,axis=1)[:,None],1.e-9)
  N=area[J]
  cache={}
  def midpoint(a,b):
   if min(y[a],y[b])<540.4 or max(material[a,1],material[b,1])>=-.1:return None
   if b<a:a,b=b,a
   key=(a,b)
   if key in cache:return cache[key]
   d=V[b]-V[a]
   if d@d<1.52**2:return None
   delta=.125*((N[b]@d)*N[b]-(N[a]@d)*N[a])
   limit=.138*smooth(540,547,min(y[a],y[b]))
   delta*=min(1,limit/max(1.e-9,np.linalg.norm(delta)))
   u,v,w=(V[a]+V[b])*.5+delta
   Y=540+v*57/59
   X=u/.97+np.interp(Y,[540,570,596],[14,14,15])
   row=((arr[a]+arr[b])*.5).tolist()
   row[:3]=[X if side==6 else -X,Y,w/.94+np.interp(Y,[540,558],[-4,-9])]
   cache[key]=insert(row,side)
   return cache[key]
  for i in fit:
   a,b,c=F[i]
   ab,bc,ca=midpoint(a,b),midpoint(b,c),midpoint(c,a)
   count=sum(k is not None for k in [ab,bc,ca])
   if not count:continue
   omit.append(i)
   if count==3:
    faces.extend([[a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca]])
    continue
   while (count==1 and ab is None) or (count==2 and ca is not None):
    a,b,c=b,c,a;ab,bc,ca=bc,ca,ab
   if count==1:faces.extend([[a,ab,c],[ab,b,c]])
   else:faces.extend([[a,ab,c],[ab,bc,c],[ab,b,bc]])
  print('arch',side,'new edge points',len(cache))
 repair,quads=ankle_edges(omit)
 omit.extend(repair);faces.extend(quads)
 return omit,faces,dict(archStart=first,archCount=len(rows)-first)

def rebuild_feet(rows,regions,insert):
 start=len(rows)
 meta=[];remove=[];faces=[];joints={}
 for id in [5,6]:
  P=foot_frame(id)
  # Restrict the cut to the distal half of this foot. The retained
  # boundary includes the original UV island vertices.
  candidates=np.flatnonzero((rid[F]==id).all(1)&(y[F]>535).all(1))
  fit=F[candidates]
  omitted=candidates[P[fit,1].min(1)>0]
  boundary,=border(F[omitted])
  remove.extend(omitted)
  placed={i:P[i] for i in boundary}
  old=len(rows);first=len(faces)
  joints[id]=[pivots(id,j) for j in range(5)]
  soft={}
  def put(p,ray=-1,link=0,nx=0,ny=-3,shade=0,t=-1,relax=0):
   i=insert([0,0,0,0,0,0,0,1],id)
   rows[i][3:5]=[.5,.07]
   meta.append([ray,link,nx,ny,shade,t])
   placed[i]=p
   if relax:soft[i]=relax
   return i
  def surface(i,j,k,t):
   # Two material coordinates for minor folds. Opaque toe skin uses
   # no colour atlas in this area, so reuse its otherwise invalid UVs.
   theta=2*pi*k/segments[j]
   along=t-[10.62,13.51,13.35,12.95,11.81][j]
   rows[i][3]=.5+.47*cos(theta)
   rows[i][4]=.50+.049*(along-.29*sin(theta)**2+.11*sin(theta))
   return i

  def bridge(A,B):
   assert len(A)==len(B)
   for k in range(len(A)):
    a,b,c,d=A[k-1],A[k],B[k],B[k-1]
    # The shorter diagonal limits shear in the web.
    if np.linalg.norm(placed[a]-placed[c])<np.linalg.norm(placed[b]-placed[d]):
     faces.extend([[a,b,c],[c,d,a]])
    else:faces.extend([[a,b,d],[d,b,c]])

  # The four shared strips seal at both ends of the grooves. A strip
  # belongs to BOTH toe roots with opposite winding, never to a cap.
  webs=[]
  half=3
  for j in range(4):
   web=[]
   for k in range(half*2+1):
    f=k/(2*half)
    t=interp(7.63,9.53,f)+.97*sin(pi*f)-[.32,.13,.24,.56][j]
    u=edge(id,j+1,t)
    ht=(profile(id,j,7.65)[0]+profile(id,j+1,7.65)[0])*.5-1.29
    hb=(profile(id,j,9.33)[1]+profile(id,j+1,9.33)[1])*.5+.72
    h=interp(ht,hb,f)
    p=np.array([u,shift(j,t),h])
    web.append(put(p,j+.5,0,shade=.27+.42*sin(pi*f),relax=.27))
   webs.append(web)
  rings=[];params=[];perimeter=[]
  for j,m in enumerate(segments):
   loop=[];values=[]
   for k in range(m):
    a=k*2*pi/m
    t=8.56-.95*cos(a)-[.27,.12,.16,.23,.52][j]
    if j<4 and abs(k-m//4)<=half:
     i=webs[j][k-m//4+half]
    elif j>0 and abs(k-3*m//4)<=half:
     i=webs[j-1][3*m//4-k+half]
    else:
     p,_,_,tone=ring(id,j,t,k)
     i=put(p,j,0,shade=tone+.14*abs(sin(a)),relax=.39)
    values.append(t)
    loop.append(i)
   rings.append(loop);params.append(values)
  def part(j,k,r):
   p=rings[j]
   return [p[i%len(p)] for i in range(k,r)]
  for j,m in enumerate(segments):
   perimeter+=part(j,-m//4+(half if j else 0),m//4-(half if j<4 else 0))
  for j in reversed(range(5)):
   m=segments[j]
   perimeter+=part(j,m//4+(half if j<4 else 0),3*m//4-(half if j else 0))
  assert len(perimeter)==len(set(perimeter))
  # Preserve both the measured cross section and its radial slope as
  # the original skin joins the web. Equalize crowded polar samples.
  def angles(loop):
   X=np.array([placed[i] for i in loop])
   return np.unwrap(np.arctan2(X[:,0],X[:,2]+4.8))
  theta=angles(perimeter)
  t0=theta[0]
  for k in range(9):
   theta=.57*theta+.215*(np.r_[theta[-1]-2*pi,theta[:-1]]+np.r_[theta[1:],theta[0]+2*pi])
  theta=.79*theta+.21*(t0+np.arange(len(theta))*2*pi/len(theta))
  # Join the old irregular ring in anatomical order. Both sides
  # are cyclic, including the seam under the ball of the foot.
  if angles(boundary)[-1]<angles(boundary)[0]:boundary=boundary[::-1]
  b=angles(boundary)
  first_idx=np.argmin(abs(np.angle(np.exp(1j*(b-theta[0])))))
  boundary=np.roll(boundary,-first_idx)
  b=angles(boundary);b+=2*pi*round((theta[0]-b[0])/(2*pi))
  def weld(A,B):
   # Each state is an edge between the original and generated ring.
   # Find a monotone path round the two loops. A notch at a UV vertex
   # occasionally points backwards in polar order. Reject triangles
   # whose normal would point into the surface before fairing.
   m,n=len(A),len(B)
   p=np.array([placed[i] for i in A]+[placed[A[0]]])[:,None]
   q=np.array([placed[i] for i in B]+[placed[B[0]]])[None,:]
   def cost(a,b,c):
    x=b-a;y=c-a
    normal=np.cross(x,y)
    area=np.linalg.norm(normal,axis=2)
    center=(a+b+c)/3-[0,0,-4.8];center[:,:,1]=0
    center[:,:,2]*=2
    dot=np.einsum('ijk,ijk->ij',normal,center)/(area*np.linalg.norm(center,axis=2))
    length=(x*x+y*y+(x-y)**2).sum(2)
    return length+2*length/area+2500*np.minimum(0,dot-.44)**2
   ac=cost(p[:-1],p[1:],q)
   bc=cost(p,q[:,1:],q[:,:-1])
   score=np.zeros((m+1,n+1));route=np.zeros_like(score,bool)
   for i in range(m+1):
    for k in range(n+1):
     if i+k==0:continue
     x=score[i-1,k]+ac[i-1,k] if i else np.inf
     y=score[i,k-1]+bc[i,k-1] if k else np.inf
     route[i,k]=x<y;score[i,k]=min(x,y)
   i,k=m,n
   while i+k:
    if route[i,k]:
     faces.append([A[i-1],A[i%m],B[k%n]])
     i-=1
    else:
     faces.append([A[i%m],B[k%n],B[k-1]])
     k-=1
  A=boundary
  for a in [0,.21,.42,.61,.77,.9]:
   B=[]
   sample=section(P,fit,4.+2.6*a)
   for k,i in enumerate(perimeter):
    target=placed[i]
    point=sample(theta[k])
    pole=point*(1-smooth(.05,1,a))+target*smooth(.05,1,a)
    pole[1]=interp(4.,target[1],a)
    B.append(put(pole,meta[i-start][0],0,shade=interp(.053,meta[i-start][4],a*a),relax=.12 if a==0 else .30))
   if a==0:weld(A,B)
   else:bridge(A,B)
   A=B
  bridge(A,perimeter)
  for j,m in enumerate(segments):
   A=root=rings[j]
   head=11.54 if j<4 else 10.71
   end=original[j]
   n=8
   for i in range(1,n+1):
    B=[]
    f=i/n
    for k in range(m):
     t0=params[j][k];t=interp(t0,head,f)
     p,nx,ny,shade=ring(id,j,t,k)
     offset=placed[root[k]]-ring(id,j,t0,k)[0]
     p+=offset*(1-f)**2
     p[1]=interp(placed[root[k]][1],ring(id,j,head,k)[0][1],f)
     # A rounded U at each groove turns into an arc instead of a
     # razor-thin V. Keep the adjustment out of the ungual folds.
     q=sin(k*2*pi/m)
     shared=(q>0 and j<4) or (q<0 and j>0)
     if shared and f<.70:
      web=smooth(.69,1,abs(q))
      p[0]-=q*web*.296*sin(pi*f/.70)**.56
      p[1]-=web*.281*sin(pi*f/.70)
     weight=smooth(0,.98,f)
     shade=interp(meta[root[k]-start][4],shade,weight)
     B.append(surface(put(p,j,weight,nx,ny,shade,t,.32*(1-smooth(.1,.9,f))),j,k,t))
    bridge(A,B);A=B
   # More radial samples near the cuticle, the last joint and the tip.
   endcap=[1.93,1.65,1.4,1.14,.94,.76,.57,.41,.29,.18,.104,.047,.013]
   for t in list(np.arange(head+.33,end-2.12,.33))+[end-v for v in endcap]:
    B=[]
    for k in range(m):
     p,nx,ny,shade=ring(id,j,t,k)
     B.append(surface(put(p,j,1,nx,ny,shade,t),j,k,t))
    bridge(A,B);A=B
   p,_,_,tone=ring(id,j,end,0)
   tip=put(p,j,1,0,2.74,tone,end)
   rows[tip][3:5]=[.5,.92]
   for k in range(m):faces.append([A[k-1],A[k],tip])

  # Consistent winding in game coordinates with Y pointing down.
  # Average a few neighbours behind the hinges only. Leave the rim
  # shared with the source and the nail-bearing surfaces fixed.
  group=np.array(faces[first:],dtype=int)
  neighbours=defaultdict(set)
  for a,b in zip(group.ravel(),group[:,[1,2,0]].ravel()):
   neighbours[a].add(b);neighbours[b].add(a)
  for _ in range(5):
   new={}
   for i,w in soft.items():
    adjacent=[placed[k] for k in neighbours[i]]
    new[i]=placed[i]*(1-w)+w*np.mean(adjacent,axis=0)
   placed.update(new)
  for i in range(old,len(rows)):rows[i][:3]=scan_position(id,placed[i])
  # The ring direction on the left is mirrored. Increasing U followed
  # by the shaft tangent has a dorsal cross product in right-handed space.
  if id==6:
   for f in faces[first:]:f.reverse()
  print('forefoot',id,'joined',len(boundary),'vertices at original edge, new',len(rows)-old,len(group),'retired',len(omitted))
 packed=base64.b64encode(np.asarray(meta,'<f4').tobytes()).decode()
 return remove,faces,dict(footStart=start,footCount=len(meta),footData=packed,feet=joints)
