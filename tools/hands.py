"""Sew a reconstructed palm and five articulated fingers to each wrist."""
from palm import border, palmcoords
from mesh import np,F,y,rid,base64
from collections import defaultdict
import math
# lateral, longitudinal, depth, base radius, fan, phalanx lengths, pitch
# Median cross sections in the two wrist frames of 123.glb. The local
# dorsal axis is rotated 24 degrees from the hanging hand in the scan.
# The offset in depth is important: MCPs form an arch, not a flat comb.
# The neutral axes and longitudinal samples follow the source hand after
# normalising both characters to the same height. Retain clearance for the
# side of each finger that was part of a fused surface in the scan.
bones=[
 [-8.36,20.47,4.88,2.78, .023,[12.21,8.77,6.76],-.034],
 [-2.05,21.28,5.01,2.87,-.002,[13.62,9.29,6.92],-.081],
 [ 3.98,20.57,2.98,2.63,-.042,[11.97,7.99,5.93],-.089],
 [ 8.90,18.67, .39,2.27,-.060,[ 9.37,6.14,4.30],-.053],
 [-12.18,15.55,-4.285,2.97,.009,[9.25,7.61],.047]]
# Samples normal to the phalanx axes of 123.glb, from the proximal
# segment to the tip. Scale across the nail separately from the pad
# depth. The roots retain room to rotate past one another. Do not
# project the original fused patches back into the new finger webs.
axis=[0,.15,.34,.55,.64,.75,.83,.905,.96,1]
shape=[
 ([1.02,1.04,1.049,1.065,1.064,1.024,.968,.902,.858,.85],
  [1.04,1.053,1.042,1.052,1.03,.98,.924,.852,.811,.80]),
 ([1.02,1.031,1.046,1.061,1.056,1.025,.988,.94,.889,.865],
  [1.04,1.061,1.072,1.063,1.056,.99,.928,.857,.82,.818]),
 ([1.02,1.032,1.046,1.049,1.05,1.029,1.008,.984,.957,.94],
  [1.03,1.049,1.068,1.069,1.045,.965,.881,.801,.76,.74]),
 ([1.01,1.019,1.017,1.023,1.01,.99,.968,.928,.857,.85],
  [1.027,1.055,1.071,1.061,1.056,.976,.902,.811,.749,.715]),
 ([1.03,1.031,1.01,.958,.914,.862,.825,.80,.826,.85],
  [1.04,1.058,1.077,1.081,1.072,1.061,1.05,1.036,1.03,1.03])]
# The thumb has an asymmetric pad and turns towards the outer corner
# of the nail. Measurements from transverse rays through the two original
# hands, in the transported thumb frame: arc, transverse/dorsal offsets,
# and the two radius adjustments. Keep the slight left/right difference.
thumb_profile=np.array([
 [4.69, .15, .145, -.035, .086],
 [6.10, .016,.045, .014, .074],
 [7.62,-.136,-.077,.067, .127],
 [9.13, .002,-.132,-.015,.113],
 [11.4, .246,-.068,-.021,.141],
 [12.5, .274, .02, .008, .103],
 [13.6, .195, .13, .03,  .031],
 [14.7,-.018, .178,.048,-.017],
 [15.4,-.226, .206,.061,-.018],
 [16.1,-.412, .194,.091, .02],
 [16.86,-.58, .104,0.,0.]])
def frame(spread,pitch):
 c=math.cos(spread);s=math.sin(spread);C=math.cos(pitch);S=math.sin(pitch)
 return np.asarray([[c,-s,0],[s*C,c*C,S],[-s*S,-c*S,C]])
def ramp(a,b,x):
 t=min(1,max(0,(x-a)/(b-a)))
 return t*t*(3-2*t)

def thenar(x,h,z,tone):
 # In the unrolled scan the radial ridge is at z=-4. A round palm
 # section would fill the saddle between the thumb and the first MCP.
 # Offset the radial border, tapering to zero at the index knuckle.
 radial=ramp(-5.6,-13.5,x)
 swell=(1-ramp(13.5,19.6,h))*ramp(6,11.5,h)
 edge=(1-ramp(15.6,20.7,h))*ramp(7.5,12.6,h)
 bulge=-.97*ramp(-2.2,-5.6,z)*swell
 return_arc=1.25*ramp(-3.1,1.8,z)*edge
 groove=math.exp(-((z+.04)/1.68)**2)*math.exp(-((h-15.9)/3.54)**2)
 web=ramp(-4,-8.7,x)*ramp(12.2,17.8,h)
 fold=web*math.exp(-((z+.43)/1.54)**2)
 tint=tone+fold*(.24+.22*radial)+.14*groove*radial
 x+=radial*(1.28*bulge+return_arc+1.67*groove)
 h+=web*(1.36*math.exp(-((z-1.41)/1.18)**2)-.35*math.exp(-((z+.75)/1.26)**2))
 z-=web*(.87*math.exp(-((z-1)/2.18)**2))
 return [x,h,z],tint
def rebuild(rows,regions,insert):
 base=len(rows)
 handdata=[];remove=[];tri=[];borderids=[]
 for side,id in [(-1,1),(1,2)]:
  # The hand transition uses the original vertices, including the UV seam.
  omit=np.flatnonzero((rid[F]==id).all(1)&(y[F].min(1)>300.45))
  boundary=next(l for l in border(F[omit]) if y[l].min()<313)
  remove.extend(omit)
  idx0=len(rows);fi=len(tri)
  # De-rotate the retained edge to work in an unrolled palm frame.
  wrist=palmcoords(boundary,side)
  c=math.cos(.42);sn=math.sin(.42)
  placed={j:np.array([u*c-z*sn,h,u*sn+z*c]) for j,(u,h,z) in zip(boundary,wrist)}
  def put(p,meta=(-1,0,0,0,0,0,0)):
   # Invert the game's wrist rest transform for storage in scan coordinates.
   xx,h,w=p
   Y=294+h*52/46
   tx=np.interp(Y,[269,294,309,328,346],[64.8,68,69,70,67]);tz=np.interp(Y,[267,295,340],[-2,0,1])
   theta=np.clip((Y-238)/69,0,1);theta=1.2*theta*theta*(3-2*theta)
   X=xx*math.cos(theta)+w*math.sin(theta)
   Z=w*math.cos(theta)-xx*math.sin(theta)
   j=insert([side*(X+tx),Y,Z+tz,0,0,0,0,1],id)
   handdata.append(meta);placed[j]=np.asarray(p)
   return j
  # Bridge closed loops without duplicate edges. Ring points can be
  # irregularly spaced because the old palm boundary follows the scan.
  def loft(a,b,align=True,rounding=False):
   if align:
    B=np.array([placed[i] for i in b])
    best=float('inf')
    for rev in [False,True]:
     for sh in range(len(a)):
      cand=np.roll(a[::-1] if rev else a,sh)
      pts=np.array([placed[i] for i in cand])
      dx=pts[(np.arange(len(b))*len(a)/len(b)).round().astype(int)%len(a)]-B
      err=(dx*dx).sum()
      if err<best:best=err;chosen=cand
    a=chosen
   if rounding:
    # Round the convex thumb root and the concave first web with
    # guide rings. At the outer side carry the pad onto the MCP.
    start=a
    for t in [.093,.194,.299,.408,.52,.625,.726,.826,.923]:
     mid=[]
     for u,v in zip(start,b):
      # Hermite taper ends parallel to the proximal phalanx, even
      # along the short side of the V between index and thumb.
      f=t*(1+t*(1-t))
      p=placed[u]*(1-f)+placed[v]*f
      w=math.sin(math.pi*t)*(1-t)
      p[1]=placed[u][1]*(1-t)+placed[v][1]*t
      p[0]-=w*(.61+.51*math.tanh((-p[0]-11.5)/1.4))
      inner=.5+.5*math.tanh((p[2]+3.8)/1.6)
      p[1]+=w*(.32-.17*inner)
      p[2]+=w*.36*math.tanh((p[2]+5.9)/2.5)
      # Carry a material coordinate along the first web. Its outer end
      # follows the proximal phalanx, its inner end the moving thenar pad.
      heat=.135+.27*inner*w+.058*t
      mid.append(put(p,[-4,t,0,0,0,0,heat]))
     loft(a,mid,False)
     a=mid
   u=v=0;n=len(a);m=len(b)
   while u<n or v<m:
    p,q=a[u%n],b[v%m]
    if v==m or (u<n and (u+.5)*m<=(v+.5)*n):
     u+=1;r=a[u%n];tri.append([p,q,r])
    else:
     v+=1;r=b[v%m];tri.append([p,q,r])
  # Transverse contours measured through the original palm at 11, 15
  # and 19 in the local chart. The thumb diverges on the *volar*
  # side; the first web is recessed and blends into the thenar pad.
  div=6
  columns=4*div
  size=10*div
  edges=[-11.20,-5.31,1.02,6.50,11.0]
  def borderpoint(k):
   if k<=columns:return np.interp(k,np.arange(5)*div,edges),1.
   if k<columns+div:
    a=(k-columns)*math.pi/div
    return edges[-1]+1.05*math.sin(a),math.cos(a)
   if k<=size-div:return np.interp(size-div-k,np.arange(5)*div,edges),-1.
   a=(k-size+div)*math.pi/div
   return edges[0]-1.12*math.sin(a),-math.cos(a)
  def palm(k,t):
   u,r=borderpoint(k)
   outer=max(0,u)/11
   # First and last samples are on the radiused sides of the hand.
   keys=[-12.5,-11.3,-9,-7,-5.6,-3,0,3.4,6.35,8.8,11.,12.3]
   def profile(vals):return np.interp(u,keys,vals)
   a=profile([2.5,4.5,6.1,6.78,6.91,7.18,7.04,6.18,5.02,3.96,2.56,1.11])
   b=profile([-2.7,-6.83,-8.27,-7.61,-6.26,-3.73,-3.42,-3.89,-4.18,-3.54,-2.43,-1.62])
   d=profile([5.35,6.77,7.92,7.79,7.39,7.91,6.8,5.95,4.12,3.16,1.87,.78])
   e=profile([3.17,2.18,1.35,1.17,.98,.87,.53,-.32,-1.49,-2.26,-1.49,-.84])
   end=profile([19.9,20.05,20.27,20.41,20.65,21.16,21.,20.29,18.97,18.50,18.31,18.28])
   h=(10.74+.48*outer)*(1-t)+end*t
   # Retain the arch at the base of the fingers and subtle knuckles
   # leading back to their extensor tendons toward the wrist.
   ridge=0
   for j in range(4):
    x,y0,z0=bones[j][:3]
    offset=(u-x*(.81+.19*t))
    ridge+=math.exp(-(offset/(.86+.43*t))**2)
   zup=a*(1-t)+d*t+(.313+.786*math.exp(-((t-.879)/.171)**2))*(ridge-.3)
   below=t*t*(3-2*t)
   zdown=b*(1-below)+e*below-.51*ridge*t
   # The distal palm crease curves around the finger pads. The radial
   # crease follows the fleshy base of the thumb, with a gentler return.
   fold=math.exp(-((t-.61-.085*math.sin(.27*u+.8))/.066)**2)
   fold+=.83*math.exp(-((u+5.0+7.0*t*t)/1.05)**2)*(1-t)
   zdown+=.205*fold
   w=(zup+zdown)*.5+r*(zup-zdown)*.5
   x=u*(1-.054*t*t)-1.05*max(0,-u/11)**1.5*(1-t)
   # The long axis of the thenar eminence runs diagonally into the thumb.
   if r<0:
    w-=.52*math.exp(-((u+7.9+3.3*t)/3.6)**2)*(1-t)
   tone=(.185*math.exp(-((t-.9)/.26)**2)*ridge+(.131+.29*fold)*max(-r,0)
         +.066*t+.36*t**3*(1-ridge))
   return thenar(x,h,w,tone)
  left,right,stop=48,58,5
  grid=[]
  for t in [0,.102,.207,.318,.43,.54,.59,.639,.69,.75,.845,.931,1.]:
   row=[]
   for k in range(size):
    if 0<len(grid)<stop and left<k<right:
     row.append(None);continue
    coords,tint=palm(k,t)
    row.append(put(coords,[-1,0,0,0,0,0,tint]))
   grid.append(row)
  loft(boundary,grid[0])
  # The opening wraps around the radial border of the palm.
  for j,(a,b) in enumerate(zip(grid,grid[1:])):
   for k in range(size):
    l=(k+1)%size
    if j<stop and left<=k<right:continue
    tri.extend([[a[k],b[k],b[l]],[a[k],b[l],a[l]]])
  thumb=(grid[0][left:right+1]+[row[right] for row in grid[1:stop]]
         +list(reversed(grid[stop][left:right+1]))+[row[left] for row in grid[stop-1:0:-1]])
  # Three shallow arcs between adjacent knuckles. Carry each side
  # of the arc onto a separate point at the dorsal and palmar borders.
  # This keeps the two finger roots from tugging on a shared triangle.
  top=grid[-1];radial={0:[top[(-j)%size] for j in range(div+1)]}
  ulnar={4:top[columns:columns+div+1]}
  for j in range(1,4):
   k=j*div;u=size-div-k
   A=placed[top[k]];B=placed[top[u]]
   mid=[top[k]]
   for t in np.arange(1,div+2)/(div+2):
    p=(1-t)*A+t*B
    p[1]-=.35*math.sin(t*math.pi)
    mid.append(put(p,[-2,0,0,0,0,0,.32]))
   mid.append(top[u])
   for sign,store in [(-1,ulnar),(1,radial)]:
    ring=[top[k+sign]]
    for i,p in enumerate(mid[1:-1],1):
     f=math.sin(i*math.pi/(div+2))
     q=placed[p]+np.array([(.83-.33*f)*sign,.26,-.157*sign])
     ring.append(put(q,[-3,0,0,0,0,0,.55]))
    ring.append(top[u-sign]);store[j]=ring
    a,b=(mid,ring) if sign>0 else (ring,mid)
    for i in range(div+2):
     tri.extend([[a[i],b[i],a[i+1]],[a[i+1],b[i],b[i+1]]])
  def finger(ordinal,curve):
   px,py,pz,r,spread,lens,pitch=bones[ordinal]
   basepoint=np.array([px,py,pz])
   L=sum(lens);joints=np.cumsum(lens)[:-1]
   mat=frame(spread,pitch)
   previous=curve
   n=len(curve)
   start=4.69 if ordinal==4 else [3.05,3.59,3.48,4.22][ordinal]
   # Cross sections are kept perpendicular to the finger, with a rounded
   # tip, flatter nail bed, wider joints and soft pads on the palm side.
   # Closely spaced sections at the creases and the nail fold keep
   # highlights continuous in profile without a floating nail shell.
   steps=list(np.arange(start,L-r*1.95,.92))
   for pos in joints:
    steps=[h for h in steps if abs(h-pos)>1.22]
    steps.extend(pos+dh for dh in [-1.12,-.61,-.25,0,.29,.68,1.08])
   steps=sorted(v for v in steps if v<L-r*1.97)
   steps.extend([L-r*f for f in [1.93,1.76,1.54,1.33,1.12,.92,.75,.57,.41,.24,.106,.035]])
   for j,h in enumerate(steps):
    t=h/L
    sx,sz=(np.interp(t,axis,arr) for arr in shape[ordinal])
    # Match the first ring to the moving web before the full profile.
    ease=min(1.,(h-start)/3.67)
    if ordinal==4:ease=.61+.39*ease
    sx=1+(sx-1)*ease;sz=1+(sz-1)*ease
    # The soft pad is offset toward the palm under the nail plate.
    # Keep this in the transported cross section as the finger flexes.
    q=min(1,max(0,(t-.641)/.267));q=q*q*(3-2*q)
    offset=-q*[.30,.35,.26,.16,.104][ordinal]
    if ordinal==4:
     tx,tz,wx,wz=(np.interp(h,thumb_profile[:,0],v) for v in thumb_profile.T[1:])
     tz+=.396*side
    # Slightly flattened lateral walls and a wider, softer fingertip pad.
    a=(.969-.213*t+.035*math.cos(t*math.pi*2.0))-.034*math.sin(3*math.pi*t)**2
    crease=0;knuckle=0
    for pos in joints:
     q=math.exp(-((h-pos)/1.64)**2)
     knuckle+=q;a+=.076*q
     crease+=math.exp(-((h-pos)/.24)**2)+.49*math.exp(-((h-pos-.65)/.25)**2)
    a-=.04*max(0,t-.48)/.52
    a+=.035*math.exp(-((h-L+r*1.46)/1.69)**2)
    a*=math.sqrt(1-min(1,max(0,(h-L+r*.90)/(r*.90)))**2)
    ring=[]
    for k in range(n):
     angle=(k/n)*math.pi*2
     nx,nz=math.sin(angle),math.cos(angle)
     back=max(0,nz);front=max(0,-nz)
     rs=r*a*sx*nx*(1+.049*nz*nz)
     rz=r*a*sz*nz*(.945 if nz>0 else 1.044)+offset
     rz+=.055*r*back**3*knuckle-.081*r*front*math.exp(-((h-L+2.63)/1.76)**2)
     rz+=crease*(.129*front**2-.044*back**2)
     # The thumbnail turns out, while the other nails follow a shallow
     # arch across the four distal phalanges.
     nailangle=angle+[-.147,-.043,.053,.119,1.036-.069*side][ordinal]
     angleCos=math.cos(nailangle)
     nailX=math.sin(nailangle)*(1.455 if ordinal!=4 else 1.272)
     nailY=(L-h-r*1.106)/(r*.891)
     if ordinal==4:
      rs+=tx+wx*nx
      rz+=tz+wz*nz
      nailY=(L-h-r*1.066)/(r*.862)
     # Follow the sign of the nail coordinate around the lateral wall.
     # A single UV on both sides creates a second white line across a
     # triangle as it interpolates back through the centre of the nail.
     if angleCos<.05:
      nailX=math.copysign(1.72,nailX);nailY=max(2.65,nailY)
     field=math.hypot(nailX,nailY)
     bump=.087*max(0,1.23-field**2)-.054*math.exp(-((field-1.08)/.16)**2)
     rz+=nz*bump;rs+=nx*bump
     tint=(.16+crease*(.43*front+.199*back)+knuckle*.196+.50*nx**2*math.exp(-t*5.2)
           +.32*math.exp(-((h-L+1.1)/1.87)**2)+.117*front)
     p=basepoint+np.array([rs,h,rz])@mat
     ring.append(put(p,[ordinal,h,rs,rz,nailX,nailY,tint]))
    if j==0:
     loft(previous,ring,rounding=ordinal==4)
    else:loft(previous,ring,False)
    previous=ring
   tipx,tipz=0,offset
   if ordinal==4:
    tipx=thumb_profile[-1,1]
    tipz+=thumb_profile[-1,2]+.396*side
   tip=put(basepoint+np.array([tipx,L,tipz])@mat,[ordinal,L,tipx,tipz,0,-2.5,.35])
   for k in range(n):tri.append([previous[k-1],tip,previous[k]])
  for i in range(4):
   a=i*div+(i>0);b=(i+1)*div-(i<3)
   curve=top[a:b]+ulnar[i+1][:-1]+[top[size-div-k] for k in range(b,a,-1)]+list(reversed(radial[i][1:]))
   assert len(set(curve))==4*div
   finger(i,curve)
  finger(4,thumb)
  # Orient all new faces as a single sheet, then smooth the palm while
  # pinning the wrist loop and every phalanx. No connectors across fingers.
  group=tri[fi:]
  adj=defaultdict(list);nb=defaultdict(set)
  for j,(a,b,c) in enumerate(group):
   for u,v in [(a,b),(b,c),(c,a)]:
    adj[min(u,v),max(u,v)].append((j,u<v))
    nb[u].add(v);nb[v].add(u)
  assert all(len(t)<=2 for t in adj.values())
  links=defaultdict(list)
  for l in adj.values():
   if len(l)==2:
    (a,i),(b,j)=l;links[a].append((b,i==j));links[b].append((a,i==j))
  rev={0:False};stack=[0]
  while stack:
   a=stack.pop()
   for b,sign in links[a]:
    if b in rev:assert rev[b]==(rev[a]^sign)
    else:rev[b]=rev[a]^sign;stack.append(b)
  assert len(rev)==len(group)
  for j,flip in rev.items():
   if flip:group[j].reverse()
  # Local handedness is inverted by the mirrored arm. At the tip the
  # outward direction is +Y; the data file stores clockwise triangles.
  a,b,c=[placed[j] for j in group[-1]]
  if side*np.cross(b-a,c-a)[1]>0:
   for tr in group:tr.reverse()
  for it in range(2):
   new={}
   for j in range(idx0,len(rows)):
    if handdata[j-base][0] not in (-1,-4) or j not in nb:continue
    new[j]=placed[j]*.49+.51*np.mean([placed[k] for k in nb[j]],axis=0)
   placed.update(new)
  # Store the smoothed palm in scan coordinates.
  for j in range(idx0,len(rows)):
   if handdata[j-base][0]<0:
    xx,h,w=placed[j];Y=294+h*52/46
    # Radial pad of the palm. Keep the wrist and the index base fixed.
    weight=ramp(6,15,h)*ramp(2,-5,w)*ramp(-2,-11,xx)
    handdata[j-base][2:6]=[xx,h,w,weight]
    theta=np.clip((Y-238)/69,0,1);theta=1.2*theta*theta*(3-2*theta)
    tx=np.interp(Y,[269,294,309,328,346],[64.8,68,69,70,67])
    tz=np.interp(Y,[267,295,340],[-2,0,1])
    rows[j][:3]=[side*(tx+xx*math.cos(theta)+w*math.sin(theta)),Y,w*math.cos(theta)-xx*math.sin(theta)+tz]
  print('hand',id,'ring',len(boundary),'new',len(rows)-idx0,len(group),'old triangles',len(omit))
  borderids.extend(map(int,boundary))
 packed=base64.b64encode(np.array(handdata,'<f4').tobytes()).decode()
 return remove,tri,dict(handStart=base,handCount=len(handdata),handData=packed,bones=bones,handBorder=borderids)
