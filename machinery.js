// The frame, moving links and pick surfaces share a local coordinate
// system. Finish each rigid link separately so the small brass fittings
// cost one draw per material, not one draw per rivet.
function makeApparatusModel(T,m,fixtures){
 const kit=createCraft(T,301925),{V,group,put,box,rod,oval,tube,ring,patch,tau,rng}=kit
 const {PI:pi,sin,cos}=Math,root=m.root
 const iron=0x303642,gun=0x505a68,steel=0xa2b0b7,black=0x151a25
 const brass=0xcca064,gold=0xf6cf82,bronze=0x94603d,red=0xb94231,ivory=0xffe6b1
 const walnut=0x703a2b,oak=0x935039,grain=0xb1764b,leather=0x4a2c26
 const frame=group(root),links=[],hosts=[],animated=[],drivers=[]
 let refreshDarts
 const east=new V(1,0,0),north=new V(0,0,1),ref=new T.Quaternion()
 const mat=new T.Matrix4(),query=makeTriangleQuery(T)
 function link(action='body',x=0,y=0,z=0,parent=root){
  const o=group(parent,x,y,z)
  links.push([o,action])
  return o
 }
 function solid(o,x,y,z,w,h,d,round=0,q){
  const a={center:[x,y,z],size:[w,h,d],round}
  if(q)a.q=q
  ;(o.userData.colliders??=[]).push(a)
 }
 function plank(o,col,x,y,z,w,h,d,finish='wood',r=1.5){
  solid(o,x,y,z,w,h,d,r)
  return box(o,col,x,y,z,w,h,d,finish,r)
 }
 function pin(o,x,y,z,r=3,c=brass){
  rod(o,c,[x,y-1,z],[x,y+1.5,z],r,'metal',r*.88,8)
  if(r>3)box(o,black,x,y+1.6,z,r*1.04,.45,.87,'metal').rotation.y=-.48
 }
 function stripe(o,c,a,b,r=1.35,key='metal'){rod(o,c,a,b,r,key,r,8)}
 function loop(o,c,x,y,z,rx,rz,r=1.5,material='metal',count=32){
  const node=ring(o,c,x,y,z,rx,rz,r,material,count)
  node.rotation.x=pi/2
  return node
 }
 function sheet(o,path,c,depth,y,k='metal',bevel=.75){
  const shape=!Array.isArray(path)?path:new T.Shape(path.map(p=>new T.Vector2(...p)))
  const g=new T.ExtrudeGeometry(shape,{depth,steps:1,bevelEnabled:!!bevel,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1,curveSegments:10})
  const part=put(o,g,c,k,0,y+depth*.5,0)
  part.rotation.x=pi/2
  return part
 }
 function star(o,x,y,z,r,c=gold,n=5){
  const path=[]
  for(let i=0;i<2*n;i++){
   const a=i*pi/n,l=i%2?r*.47:r
   path.push([x+l*sin(a),z+l*cos(a)])
  }
  sheet(o,path,c,1.8,y,'metal',.55)
 }
 function post(o,x,y,z,h,w=26){
  plank(o,walnut,x,y,z+h*.5,w,w,h)
  box(o,oak,x,y+w/2+.1,z+h*.5,w*.62,.75,h-9,'wood')
  for(const d of [-1,1])box(o,grain,x+d*w*.32,y+w/2+.6,z+h*.5,1,.6,h-20,'wood')
  for(const a of [z+18,z+h-25]){
   box(o,iron,x,y,a,w+5,w+5,24,'metal',2)
   for(const d of [-1,1])box(o,brass,x,y,a+10*d,w+6,w+6,2,'metal')
   pin(o,x,y+w/2+3,a,4.3)
  }
 }
 function baseLeg(x,y,l,w=40){
  plank(frame,iron,x,y,14,w,l,24,'metal',3)
  box(frame,bronze,x,y,23,w+.8,l+1,2,'metal')
  for(const d of [-1,1]){
   box(frame,black,x,y+d*(l/2-20),5,w+1,37,10,'matte',2)
   pin(frame,x,y+1+l/2,13,4)
  }
 }
 function lever(x,y,z){
  const handle=link('lever',x,y,z)
  rod(handle,black,[0,-17,0],[0,0,0],18,'metal')
  rod(handle,brass,[0,-3,0],[0,5,0],14,'metal',12)
  stripe(handle,steel,[0,3,0],[0,3,58],4)
  pin(handle,0,7,0,6)
  rod(handle,red,[0,2,45],[0,2,74],8,'enamel',10)
  oval(handle,red,0,2,74,10,10,7,'enamel')
  for(const h of [46,66])rod(handle,gold,[0,2,h],[0,2,h+2],9.6,'metal')
  drivers.push(()=>{
   const arm=m.key==='guillotine'?Math.max(m.gate*.35,m.blade/238):m.gate
   handle.rotation.y=.45+1.98*arm+.46*m.lever
  })
 }
 function cuffs(p){
  // Stations use the same local targets as the two-link constraints.
  for(const [id,h] of Object.entries(m.targets)){
   const arm=id<3,sign=side(+id)
   const a=new V(h.x*sign,h.y-m.row,h.z-m.depth)
   const c=link('band'+id,a.x,a.y,a.z,p)
   const r=arm?12.6:15.3
   // Open-backed strap. A released buckle retracts beside the slot
   // without taking the mounting plate or its pick target away.
   const axis=new V(sign*h.tip.x,h.tip.y,h.tip.z).normalize()
   const across=new V().crossVectors(axis,north).normalize()
   const u=new V().crossVectors(across,axis).normalize()
   if(u.z<0)u.negate()
   const base=group(c)
   base.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(across,axis,u))
   box(base,iron,0,0,-r-3,2*r+9,20,7,'metal',1.3)
   for(const d of [-1,1])box(base,brass,d*(r+2),0,-r*.68,5,14,r,'metal',1)
   const strap=link('band'+id,0,0,0,base)
   for(const side of [0,-1,1]){
    const edge=side*7
    patch(strap,side?brass:leather,side?'metal':'leather',24,1,(s,t)=>{
     const a=pi*(-.5+2*s),radius=r+(side?.36:0)
     return [radius*cos(a),edge+(t-.5)*(side?1.8:16),radius*sin(a)]
    },true)
   }
   box(strap,brass,0,0,r,13,12,3,'metal',1)
   box(strap,black,0,0,r+1.8,7,6,1,'metal')
   pin(base,r+2,8,-r*.38,2.6)
   drivers.push(()=>{strap.visible=!m.engaged||!!m.cuffs[id]})
  }
 }
 // Separate hosts let a moving door update its original collision
 // boxes without re-capturing the frame or allocating new shapes.
 function capture(o,action){
  kit.finish(o)
  for(const child of o.children)if(child.isMesh){
   child.userData.apparatus=action
   if(child.geometry.index?.count>144)child.raycast=query.raycast
  }
  const shapes=o.userData.colliders
  if(!shapes)return
  const host=fixtures.installFurniture(o,shapes)
  host.machine=m
  // Supported surfaces are already constrained at the actual contact
  // points. Still collide with released limbs, loose pieces and props.
  host.ignore=g=>m.engaged&&((g.tag==='trunk'||g.tag==='skirt'||g.tag==='head'&&!neckJoint.mark)||
   g.c&&!g.c.free&&!!m.cuffs[g.c.id])
  hosts.push(host)
  if(o===frame)return
  const local=shapes.map(a=>new T.Matrix4().compose(new V(...a.center),a.q||new T.Quaternion(),new V(1,1,1)))
  const world=new T.Matrix4(),prior=new T.Matrix4()
  animated.push(()=>{
   if(prior.equals(o.matrixWorld))return
   prior.copy(o.matrixWorld)
   // The only transform above the bay is the ward's Y reflection.
   world.copy(o.matrixWorld)
   for(const i of [1,5,9,13])world.elements[i]*=-1
   for(let i=0;i<local.length;i++){
    mat.multiplyMatrices(world,local[i])
    const v=host.volumes[i],a=v.axis,e=mat.elements,[w,h,d]=shapes[i].size
    v.cx=e[12];v.cy=e[13];v.cz=e[14]
    for(let j=0;j<3;j++){
     a[j]=e[j];a[j+3]=e[j+4];a[j+6]=e[j+8]
     const r=.5*(Math.abs(a[j])*w+Math.abs(a[j+3])*h+Math.abs(a[j+6])*d)
     v['xyz'[j]+'0']=e[12+j]-r;v['xyz'[j]+'1']=e[12+j]+r
    }
   }
   fixtures.bounds(host)
   host.x=(host.x1+host.x0)*.5;host.y=(host.y1+host.y0)*.5
   host.hx=(host.x1-host.x0)*.5;host.hy=(host.y1-host.y0)*.5
  })
 }
 function update(){
  for(const fn of drivers)fn()
  root.updateWorldMatrix(true,true)
  for(const fn of animated)fn()
 }
 function dispose(){
  for(const host of hosts)fixtures.removeFurniture(host)
  root.traverse(o=>{if(o.isInstancedMesh)o.dispose()})
  kit.dispose(root)
 }
 switch(m.key){
  case 'guillotine':guillotine();break
  case 'gallows':gallows();break
  case 'wheel':wheel();break
  case 'spit':spit();break
  case 'maiden':maiden();break
 }
 // Finish children first; they retain their own animated pivots.
 for(let i=links.length-1;i>=0;i--)capture(...links[i])
 capture(frame,'body')
 update()
 return {update,dispose,hosts,refreshDarts}


 function guillotine(){
  // Two complementary scalloped boards. Neither the visible contour
  // nor the colliders span the three openings.
  for(const d of [-1,1]){
   baseLeg(d*149,0,263,37)
   post(frame,d*149,0,25,539,32)
   box(frame,gun,d*131,-12,365,7,8,338,'metal')
   box(frame,brass,d*131,-7,365,1.6,2,321,'metal')
   stripe(frame,oak,[d*149,-107,19],[d*149,0,161],9,'wood')
   stripe(frame,oak,[d*149,107,19],[d*149,0,161],9,'wood')
   box(frame,brass,d*149,0,565,35,34,12,'metal',2)
  }
  plank(frame,walnut,0,0,547,342,32,36)
  box(frame,black,0,16,547,245,3,22,'metal',1)
  for(const d of [-1,1]){
   for(let j=0;j<3;j++)pin(frame,d*(94+13*j),18,547)
   stripe(frame,gold,[d*72,18,547],[d*19,18,547],1)
  }
  star(frame,0,19,547,10,brass,8)
  // Narrow rear carriage supports the torso without intersecting the
  // outer elbows. The receiving tray is a separate concave assembly.
  for(const x of [-56,56])for(const y of [-64,-433]){
   post(frame,x,y,2,193,19)
   box(frame,iron,x,y,6,32,35,12,'metal',1.8)
  }
  plank(frame,walnut,0,-252,184,146,457,19)
  for(let i=-2;i<=2;i++)box(frame,leather,i*28,-252,198,27.7,451,10,'leather',2.3)
  for(const d of [-1,1]){
   box(frame,bronze,d*73,-252,188,3,454,6,'metal')
   box(frame,iron,d*52,-10,151,93,15,11,'metal',2)
  }
  plank(frame,bronze,0,88,36,170,141,10,'metal')
  for(const d of [-1,1]){
   plank(frame,walnut,d*83,88,70,8,141,74)
   plank(frame,walnut,0,88+66*d,71,165,8,72)
   for(const y of [22,154])box(frame,iron,83*d,y,69,11,13,80,'metal',2)
  }
  for(const h of [46,99])box(frame,brass,0,159,h,174,3,6,'metal')
  const gate=link('gate',0,0,242)
  const seat=group(frame,0,0,242)
  for(const sign of [1,-1]){
   const p=sign>0?gate:seat
   const path=new T.Shape()
   path.moveTo(-130,0)
   for(const [x,r] of [[-96,14],[0,19],[96,14]]){
    path.lineTo(x-r,0)
    for(let i=1;i<=24;i++){
     const a=pi*i/24
     path.lineTo(x-r*cos(a),sign*r*sin(a))
    }
    const lip=[]
    for(let i=0;i<=20;i++)lip.push([x-(r+1.9)*cos(i*pi/20),11,sign*(r+1.9)*sin(i*pi/20)])
    tube(p,brass,lip,1.6,'metal')
   }
   path.lineTo(130,0);path.lineTo(130,sign*48);path.lineTo(-130,sign*48);path.closePath()
   sheet(p,path,sign>0?oak:walnut,20,0,'wood',.9)
   const k=sign>0?gate:frame,off=sign>0?0:242
   solid(k,0,0,off+34*sign,260,20,28,1)
   for(const d of [-1,1]){
    solid(k,d*51,0,off+10*sign,60,20,20,1)
    solid(k,d*121,0,off+10*sign,18,20,20,1)
    box(p,iron,d*120,0,24*sign,13,24,46,'metal',1.2)
    for(const z of [10,35])pin(p,d*120,13,z*sign,3)
    pin(p,d*48,11,19*sign,4)
   }
   box(p,bronze,0,11,43*sign,247,2,3,'metal')
  }
  const blade=link('primary',0,-16,438)
  // The moving cutting edge and the threshold in the simulation share
  // their centre height. The slide runs behind both stock halves.
  sheet(blade,[[-87,24],[87,-24],[87,66],[-87,66]],steel,5,0)
  sheet(blade,[[-87,24],[87,-24],[87,-15],[-87,33]],0xe7eee9,1,3.1,'metal',.12)
  plank(blade,gun,0,0,69,254,18,28,'metal')
  for(const d of [-1,1]){
   box(blade,black,d*111,0,56,17,20,66,'metal',2)
   for(const x of [46,77,111])pin(blade,d*x,10,69,4.6)
  }
  solid(blade,0,0,34,173,5,58,1)
  loop(frame,bronze,0,-17,543,18,18,4)
  const cord=link('body',0,-19,531)
  rod(cord,grain,[0,0,0],[0,0,-1],2.5,'cloth')
  lever(151,32,280)
  drivers.push(()=>{
   blade.position.z=438-m.blade
   gate.position.z=242+93*(1-m.gate)
   cord.scale.z=22+m.blade
  })
 }
 function gallows(){
  for(const d of [-1,1]){
   baseLeg(d*151,0,265,44)
   post(frame,d*151,0,24,727,34)
   plank(frame,oak,d*117,0,159,121,242,23)
   for(let i=-3;i<=3;i++)box(frame,walnut,d*117,i*34,172,121,32,5,'wood',.7)
   for(const y of [-103,103]){
    box(frame,black,d*151,y,79,16,16,145,'metal')
    stripe(frame,bronze,[d*152,y,28],[d*152,0,115],5)
   }
   stripe(frame,oak,[d*151,0,612],[d*44,0,735],10,'wood')
   for(const h of [17,173,608,715])pin(frame,d*151,20,h,5)
   const half=link('primary',d*58,0,168)
   plank(half,walnut,-d*28,0,0,56,209,12)
   for(let i=-2;i<=2;i++)box(half,oak,-d*28,i*41,6,55,39,2,'wood')
   for(const y of [-75,75]){
    box(half,gun,-d*28,y,7,55,9,2,'metal')
    stripe(half,brass,[0,y-10,7],[0,y+10,7],4)
   }
   drivers.push(()=>{half.rotation.y=-d*m.gate*1.57})
  }
  plank(frame,walnut,0,0,752,376,40,38)
  for(const d of [-1,1]){
   box(frame,iron,d*150,0,752,37,45,44,'metal',3)
   pin(frame,d*150,23,752,6)
   box(frame,grain,d*82,20,752,81,1.5,4,'wood')
  }
  lever(154,36,337)
  const anchor=[-20,10,735]
  loop(frame,brass,-20,11,738,12,12,4)
  // The loop moves with the neck socket. The upper tether changes
  // length and direction independently when the suspended mass swings.
  const noose=link('body')
  ring(noose,grain,0,0,0,19.8,18,4.5,'cloth',42)
  for(let i=0;i<7;i++){
   const a=i*.83
   ring(noose,i%2?grain:brass,-19+cos(a),8,2+4*i,5,5,2.5,'cloth',12)
  }
  const rope=link('body',...anchor)
  rod(rope,grain,[0,0,0],[0,0,150],3.7,'cloth')
  for(let j=0;j<2;j++){
   const path=[]
   for(let k=0;k<=60;k++){
    const a=pi*(j+k/3)
    path.push([3.22*sin(a),3.22*cos(a),k*2.5])
   }
   tube(rope,j?brass:bronze,path,1.34,'cloth',false,108,5)
  }
  const aim=new V()
  drivers.push(()=>{
   noose.position.copy(m.center)
   noose.quaternion.copy(m.rotation).multiply(ref.setFromAxisAngle(east,pi/2))
   aim.set(-19,8,23).applyQuaternion(noose.quaternion).add(m.center).sub(rope.position)
   rope.scale.z=aim.length()/150
   rope.quaternion.setFromUnitVectors(north,aim.normalize())
  })
 }


 function wheel(){
  const r=332,h=m.center.z
  // A free-standing A-frame and a separate hub on the far side.
  for(const d of [-1,1]){
   baseLeg(d*215,-8,239)
   stripe(frame,iron,[d*215,-72,25],[0,-72,h],21)
   stripe(frame,bronze,[d*215,-53,25],[0,-53,h],4)
   stripe(frame,gun,[d*215,78,13],[d*132,-71,141],10)
  }
  plank(frame,iron,0,-41,15,463,93,27,'metal')
  box(frame,brass,0,7,18,422,3,6,'metal')
  plank(frame,walnut,0,-93,h+15,43,42,677)
  rod(frame,gun,[0,-127,h],[0,-17,h],47,'metal',47,34)
  const rotor=link('rotor',0,0,h)
  // A single small instanced mesh handles the entire volley, both
  // in flight and embedded. Never let a handle block future input.
  const knife=group()
  sheet(knife,[[0,-4],[-6,15],[-5,30],[5,30],[6,15]],steel,2,0,'metal',.5)
  sheet(knife,[[0,-3],[0,28],[5,28],[6,15]],ivory,.6,1.2,'metal',.2)
  box(knife,brass,0,0,31,20,6,4,'metal',1)
  rod(knife,red,[0,0,33],[0,0,55],5,'metal',5,10)
  for(let i=0;i<4;i++)ring(knife,black,0,0,36+5*i,5,5,.86,'metal',10)
  rod(knife,gold,[0,0,54],[0,0,57],5.4,'metal',5.4,10)
  kit.finish(knife)
  const part=knife.children[0],set=new T.InstancedMesh(part.geometry,part.material,wheelCapacity)
  set.frustumCulled=false;set.userData.nonPicking=true
  set.raycast=()=>{};set.name='轮盘飞刀'
  root.add(set)
  const pose=new T.Object3D(),axle=new V(0,1,0)
  refreshDarts=()=>{
   let n=0
   for(const shot of m.darts){
    pose.position.copy(shot.at).applyAxisAngle(axle,m.angle).add(m.center)
    pose.rotation.set(-.98,m.angle+shot.turn,0,'YXZ')
    pose.updateMatrix()
    set.setMatrixAt(n++,pose.matrix)
   }
   if(m.flight){
    pose.position.copy(m.flight.pos)
    pose.rotation.set(-.98+tau*Math.min(1,m.flight.tick/12),0,0)
    pose.updateMatrix()
    set.setMatrixAt(n++,pose.matrix)
   }
   set.count=n;set.visible=!!n
   if(n)set.instanceMatrix.needsUpdate=true
  }
  drivers.push(refreshDarts)
  const shade=[0xd3353e,0xeba935,0x287d87,0x6d4294,0xd95333,0xe6b541,0x416d96,0x30968c,0xc54150,0x724590,0xe89b36,0x1d727e]
  rod(rotor,walnut,[0,-62,0],[0,-35,0],r,'wood',r,108)
  // An axisymmetric collider stays stationary as the face spins.
  const disk=group(frame)
  disk.userData.colliders=[{center:[0,-48.5,h],size:[r*2,r*2,27],cylinder:true,
   q:new T.Quaternion().setFromAxisAngle(new V(1,0,0),-pi/2)}]
  frame.userData.colliders.push(...disk.userData.colliders)
  for(let j=0;j<shade.length;j++){
   const step=tau/shade.length,mid=step*j
   // Face-on sectors have a radial brushed highlight, keyline and
   // individual enamel stars, with no high resolution decal texture.
   const paint=new T.Color(shade[j])
   patch(rotor,0,'enamel',13,5,(u,v)=>{
    const a=mid+step*(u-.5),l=39+v*270
    return [sin(a)*l,-33.9,cos(a)*l,paint.clone().multiplyScalar(.73+.31*v+.12*sin(pi*u))]
   })
   const dx=sin(mid),dz=cos(mid),a=mid-step*.5
   stripe(rotor,iron,[sin(a)*37,-33.1,cos(a)*37],[sin(a)*310,-33.1,cos(a)*310],2.25)
   stripe(rotor,brass,[sin(a)*41,-31,cos(a)*41],[sin(a)*309,-31,cos(a)*309],.85)
   const p=group(rotor,dx*281,0,dz*281)
   p.rotation.y=mid
   star(p,0,-32,0,19,bronze)
   star(p,0,-29.8,0,15.4,0xffde78)
   // The stamped diamond and graduated tick marks rotate with the dial.
   star(p,0,-32,-77,10,ivory,4)
   for(const d of [-1,1])box(p,brass,d*41,-33,2,2,1,21,'metal').rotation.y=d*.143
  }
  for(const [rad,d,col] of [[330,6,iron],[322,4,brass],[312,3,black],[304,1.25,ivory],[251,1,brass],[39,4,brass]]){
   loop(rotor,col,0,-33,0,rad,rad,d,'metal',100)
  }
  for(let j=0;j<60;j++){
   const a=j*tau/60
   pin(rotor,sin(a)*322,-28,cos(a)*322,j%5?3.1:5,j%5?gold:ivory)
   if(!(j%5))stripe(rotor,brass,[sin(a)*330,-45,cos(a)*330],[sin(a)*346,-45,cos(a)*346],4)
  }
  rod(rotor,iron,[0,-35,0],[0,-30,0],37,'metal',37,36)
  star(rotor,0,-28,0,26,brass,8)
  const straps=link('rotor',0,0,0,rotor)
  straps.rotation.x=-pi/2
  cuffs(straps)
  for(const id of ids){
   const a=m.targets[id]
   rod(straps,bronze,[a.x*side(id),a.y-m.row,-34],[a.x*side(id),a.y-m.row,-16],8,'metal')
  }
  // The stationary pointer clears the full sweep of the pegs.
  box(frame,iron,0,-48,h+359,22,94,17,'metal',3)
  sheet(frame,[[-19,h+361],[19,h+361],[0,h+307]],brass,8,3)
  sheet(frame,[[-12,h+357],[12,h+357],[0,h+317]],red,4,10,'enamel')
  pin(frame,0,14,h+352,6)
  drivers.push(()=>{rotor.rotation.y=m.angle})
 }
 function spit(){
  const h=m.center.z
  for(const d of [-1,1]){
   const x=d*325
   baseLeg(x,0,274,44)
   post(frame,x,0,24,213,28)
   for(const u of [-1,1]){
    stripe(frame,gun,[x,u*111,17],[x,0,h-39],10)
    stripe(frame,brass,[x+7,u*111,17],[x+7,0,h-39],2)
   }
   rod(frame,gun,[x-14,0,h],[x+14,0,h],29,'metal',29,24)
   ring(frame,brass,x+16*d,0,h,24,24,3.5,'metal').rotation.y=pi/2
   for(let j=0;j<2;j++){
    box(frame,iron,x-36*d,j?83:-83,50,57,14,23,'metal',2)
   }
  }
  // Raised iron firebox, ash drawer and its air vents.
  plank(frame,iron,0,0,45,589,221,37,'metal',5)
  for(const d of [-1,1]){
   plank(frame,gun,0,d*109,82,599,9,46,'metal',2)
   plank(frame,iron,d*293,0,81,12,210,48,'metal',2)
   box(frame,brass,0,d*109,105,601,12,5,'metal',1.4)
   for(const j of [-1,1])baseLeg(233*d,j*88,43,36)
   for(let i=-13;i<=13;i++){
    box(frame,black,i*21,d*114,82,8,2,24,'metal',.8)
   }
  }
  for(let i=-13;i<=13;i++)stripe(frame,black,[i*21,-106,92],[i*21,106,92],3)
  const coals=link('heat'),flame=link('heat',0,0,87)
  for(let j=0;j<7;j++)for(let i=0;i<23;i++){
   const x=-269+i*24.5+rng()*6,y=-90+j*29+rng()*7
   const a=box(frame,rng()>.36?0x2a2327:0x514044,x,y,77,24,23,22,'matte')
   a.rotation.set(rng()*.7,rng()*.76,rng())
   box(coals,rng()>.46?0xff7435:0xd73e1b,x,y,82,20,24,15,'lit').rotation.copy(a.rotation)
  }
  for(let i=0;i<61;i++){
   const x=(rng()-.5)*547,y=(rng()-.5)*162,h=31+rng()*64,w=5+rng()*11
   const drift=rng()*22-11
   patch(flame,0,'lit',7,8,(u,v)=>{
    const a=u*tau,k=w*Math.pow(1-v,.72)*(.84+.35*sin(v*tau))
    return [x+k*cos(a)+drift*v+7*sin(v*6)*v,y+k*sin(a),v*h,
     new T.Color(0xff471a).lerp(new T.Color(0xffe58b),Math.pow(1-v,1.5))]
   },true)
  }
  const fireSwitch=link('heat',0,122,58)
  box(fireSwitch,black,0,0,0,85,9,53,'metal',5)
  loop(fireSwitch,brass,0,6,0,19,19,3)
  const knob=link('heat',0,0,0,fireSwitch)
  rod(knob,red,[0,5,0],[0,22,0],15,'enamel',14,20)
  box(knob,ivory,0,22,7,4,1,10,'lit')
  const rotor=link('crank',0,0,h)
  for(const d of [-1,1]){
   const end=308*d
   stripe(rotor,steel,[d*363,0,0],[end,0,0],10)
   stripe(rotor,brass,[end,0,0],[end,0,-39],8)
   for(const dy of [-22,22]){
    stripe(rotor,gun,[end,0,-39],[end,dy,-39],5)
    stripe(rotor,steel,[end,dy,-39],[d*217,dy,-39],4)
   }
  }
  // Support from behind with two rails, not a pole through the avatar.
  for(const d of [-1,1]){
   stripe(rotor,gun,[-288,22*d,-40],[277,22*d,-40],5.5)
   solid(rotor,-5.5,22*d,-40,565,11,11,4)
  }
  for(const xx of [-140,-23,8,233]){
   const width=xx===-23?172:108
   plank(rotor,bronze,xx,0,-40,11,width,9,'metal',1.5)
   if(xx!==-23&&xx!==233)box(rotor,leather,xx,0,-32,23,width-15,11,'leather',3)
  }
  const bands=link('crank',0,0,0,rotor)
  bands.rotation.z=-pi/2
  cuffs(bands)
  for(const id of ids){
   const h=m.targets[id],x=h.y-m.row,y=-h.x*side(id)
   stripe(rotor,brass,[x,y,-40],[x,y,h.z-14],6)
  }
  const crank=link('crank',351,0,0,rotor)
  ring(crank,brass,0,0,0,66,66,5,'metal',38).rotation.y=pi/2
  for(let i=0;i<6;i++){
   const a=i*tau/6
   stripe(crank,iron,[0,0,0],[0,65*sin(a),65*cos(a)],4)
  }
  stripe(crank,brass,[0,0,66],[35,0,66],5)
  rod(crank,red,[8,0,66],[40,0,66],9,'enamel')
  const light=new T.PointLight(0xff8d3c,0,475,2)
  light.position.set(0,0,140);root.add(light)
  // Avoid compiling an extra lighting variant on every ignition.
  drivers.push(()=>{
   rotor.rotation.x=m.angle;knob.rotation.y=m.fire?1.15:-1.15
   flame.visible=coals.visible=m.heat>.001
   const t=m.elapsed*.16
   light.intensity=m.heat*(1.29+.085*sin(t)+.1*sin(1.7*t))
   if(flame.visible){
    flame.scale.z=m.heat*(.91+.11*sin(t)+.075*cos(t*2.56))
    flame.position.x=4*sin(t*.67)
    coals.position.z=-11*(1-m.heat)
   }
  })
 }


 function maiden(){
  // Both shells pivot at the actual jamb, including their reliefs and
  // swept contact boxes. An aperture in the crown keeps the face visible.
  const halves=[]
  m.contacts=[]
  const side=[[-96,30],[-80,82],[-89,246],[-108,430],[-95,512],[-63,580],[-42,605],[0,618]]
  const shape=side.concat(side.slice(0,-1).reverse().map(([x,z])=>[-x,z]))
  sheet(frame,shape,gun,27,-49)
  solid(frame,0, -49,309,173,27,558,5)
  sheet(frame,shape.map(([x,z])=>[x*.89,25+z*.937]),0x542335,11,-34,'leather')
  plank(frame,black,0,7,18,271,171,33,'metal',6)
  box(frame,brass,0,8,29,263,172,5,'metal',1.5)
  box(frame,iron,0,15,37,216,131,10,'metal',2)
  for(let i=-4;i<=4;i++)stripe(frame,bronze,[i*20,-55,44],[i*20,76,44],2)
  const crown=group(frame,0,0,586)
  loop(crown,brass,0,-28,0,63,63,6)
  loop(crown,bronze,0,-28,0,72,72,2)
  for(let j=-4;j<=4;j++){
   const a=j*.3
   stripe(crown,brass,[54*sin(a),-28,54*cos(a)],[87*sin(a),-28,87*cos(a)],2.9)
   oval(crown,gold,88*sin(a),-28,88*cos(a),4,4,4,'metal',8)
  }
  for(const d of [-1,1]){
   const hinge=d*103,cy=68
   plank(frame,iron,d*99,13,274,13,105,471,'metal')
   box(frame,bronze,hinge,cy,269,12,13,469,'metal',2)
   for(const z of [104,285,468]){
    rod(frame,brass,[hinge,cy,z-18],[hinge,cy,z+18],10,'metal')
    for(const r of [-1,1])rod(frame,black,[hinge,cy,z+r*15],[hinge,cy,z+r*19],11,'metal')
   }
   const p=link(d<0?'doorL':'doorR',hinge,cy,0)
   halves.push([p,d])
   const panel=[[1,41],[92,41],[80,105],[96,238],[102,438],[90,498],[67,541],
    [54,572],[34,593],[0,600],[0,574],[25,566],[37,549],[40,521],[32,493],[0,483]]
   const map=(x,z)=>[d*(x-103),z]
   sheet(p,panel.map(a=>map(...a)),0x394952,13,0,'metal',1)
   const center=-d*55
   solid(p,center,0,263,86,14,437,3)
   solid(p,-d*45,0,526,36,14,92,3)
   sheet(p,[[6,50],[82,50],[72,102],[90,248],[94,433],[79,475],[6,471]].map(a=>map(...a)),0x265057,3,8,'enamel')
   for(const r of [0,1]){
    const inset=r?9:3
    const edge=panel.slice(0,8).map(([x,z])=>[d*(x-103-inset),11,z])
    tube(p,r?bronze:brass,edge,r?1.05:2.4,'metal')
   }
   stripe(p,brass,[-98*d,10,49],[-98*d,10,478],2.3)
   for(let j=0;j<11;j++)pin(p,d*(j<3?-35:j<9?-22:-28),12,72+38*j,2.6)
   // Raised fluting and the central clasp follow their own leaves.
   for(let i=0;i<3;i++){
    const path=[64,132,220,320,404,458].map((z,j)=>[-d*(45+i*18+7*cos(j*1.15)),12,z])
    tube(p,i===1?gold:bronze,path,1.7,'metal')
   }
   for(const z of [105,260,410]){
    box(p,iron,center,15,z,84,7,12,'metal',1)
    for(const x of [24,86])pin(p,-x*d,19,z,3)
   }
   loop(p,brass,-82*d,24,259,12,21,3)
   star(p,-55*d,21,348,24,brass,8)
   star(p,-55*d,24,348,12,red,8)
   // Gilded brow, cheek guards and feathered decoration above the port.
   const rim=panel.slice(9).map(([x,z])=>[d*(x-103),10,z])
   tube(p,brass,rim,3,'metal')
   for(let j=0;j<3;j++){
    const x=(43+6*j)*d-hinge
    sheet(p,[[x,491+j*3],[x+13*d,545],[x+8*d,558],[x-2*d,524]],j===1?brass:bronze,3,12)
   }
   for(let j=0;j<2;j++){
    const x=-d*(j?43:82)
    for(let row=0;row<8;row++){
     const z=91+row*51+(j?9:0),length=j?35:51
     m.contacts.push({leaf:p,x,z,length})
     rod(p,bronze,[x,-5,z],[x,-12,z],8,'metal',7,10)
     rod(p,steel,[x,-12,z],[x,-length,z],5.6,'metal',.43,9)
    }
   }
  }
  drivers.push(()=>{
   for(const [p,d] of halves)p.rotation.z=-d*(1-m.gate)*1.98
  })
 }
}
