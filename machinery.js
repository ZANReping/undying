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
 let refreshDarts,collar,pickDart,fitAxle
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
   const arm=m.key==='guillotine'?Math.max(m.gate*.35,m.blade/stock.stop):m.gate
   handle.rotation.y=.45+1.98*arm+.46*m.lever
  })
 }
 // The rotating dial carries rigid buckles on swivels. Only the leather
 // conforms to the changing wrist/ankle cross sections. Refit once per
 // displayed mesh, outside the much faster constraint iterations.
 const fittedBands=[]
 function fittedCuff(c,id,h,axis,across,u,r,saddle){
  const half=id<3?6.4:7.5,rows=[-1,-.94,-.81,-.67,0,.67,.81,.94,1]
  const pivot=link('band'+id,0,0,0,c),clasp=link('band'+id,0,0,r,pivot)
  const band=patch(pivot,leather,'leather',25,rows.length-1,(x,y,i,j)=>{
   const a=tau*x,t=rows[j]
   return [r*cos(a),half*t,r*sin(a),Math.abs(t)>.93?0x412425:Math.abs(t)>.8?brass:leather]
  },true,true)
  delete band.userData.tint
  const geo=band.geometry,P=geo.attributes.position
  P.setUsage(T.DynamicDrawUsage)
  geo.attributes.normal.setUsage(T.DynamicDrawUsage)
  geo.boundingSphere=new T.Sphere(new V(),28)
  // The tongue and keepers move with the outside of the fitted band.
  for(const d of [-1,1]){
   box(clasp,brass,0,d*(half-.44),0,12,1.9,2.5,'metal',.46)
   box(clasp,brass,5.4*d,0,-.65,2,half*2,2.7,'metal',.5)
  }
  box(clasp,steel,.8,0,.71,10,1.6,1.35,'metal',.39)
  const basis=new T.Quaternion(),back=new T.Quaternion(),frame=new T.Matrix4()
  const mid=new V(),along=new V(),radial=new V(),out=new V(),tip=new V()
  const cs=new Float32Array(25),sn=new Float32Array(25)
  const scan=new Float32Array(75),surface=new Float32Array(75)
  for(let i=0;i<25;i++){cs[i]=cos(tau*i/25);sn[i]=sin(tau*i/25)}
  let contact,previous=-1
  function shape(){
   for(let k=0;k<75;k++){
    // Only round inward-facing corners. Keep enough clearance over
    // the two bones on each side of an ankle even when the foot bends.
    const one=scan[k],left=scan[k%25?k-1:k+24],right=scan[k%25<24?k+1:k-24]
    surface[k]=clamp(Math.max(one-.12,.66*one+.17*(left+right))+.78,r*.62,r*1.66)
   }
   for(let j=0;j<rows.length;j++){
    const t=rows[j],pad=Math.abs(t)>.97?-.23:Math.abs(t)>.79?.18:0
    for(let i=0;i<25;i++){
     const k=i+j*25,mid=surface[i+25]
     const radius=lerp(mid,surface[i+(t>0?50:0)],Math.abs(t))+pad
     P.setXYZ(k,radius*cs[i],t*half,radius*sn[i])
    }
   }
   clasp.position.z=lerp(surface[31],surface[32],.25)+.27
   P.needsUpdate=true;geo.computeVertexNormals()
  }
  function reset(){
   pivot.position.setScalar(0)
   pivot.quaternion.setFromRotationMatrix(frame.makeBasis(across,axis,u))
   saddle.position.setScalar(0);saddle.quaternion.copy(pivot.quaternion)
   scan.fill(r-.78);shape();contact=null;previous=-1
  }
  reset()
  drivers.push(()=>{
   pivot.visible=!m.engaged||!!m.cuffs[id]
   if(!m.engaged&&contact)reset()
  })
  fittedBands.push(patient=>{
   const chain=h.chain,e=h.edge
   if(!m.engaged||!m.cuffs[id]||!chain||!e||chain.gone)return
   const version=patient.mesh.geometry.attributes.position.version
   if(!contact||contact.version!==patient.surfaceIndex.version||contact.chain!==chain){
    const data={region:id,bind:[314,joints[id][2],0]}
    contact=makeRopeContact(patient,null,{data,chain})
   }else if(previous===version)return
   previous=version
   const {a,b}=e
   mid.set(a.x,a.y,nodeHeight(id,a))
   tip.set(b.x,b.y,nodeHeight(id,b))
   along.subVectors(tip,mid).normalize()
   mid.lerp(tip,h.k)
   // Sit just proximal to the hinge when that length still exists.
   const inset=Math.min(id<3?half+2.7:4.2,e.len*h.k)
   mid.addScaledVector(along,-inset)
   basis.multiplyQuaternions(m.root.quaternion,m.rotation)
   back.copy(basis).invert()
   pivot.position.subVectors(mid,h.at).applyQuaternion(back)
   along.applyQuaternion(back)
   radial.crossVectors(along,north)
   if(radial.lengthSq()<.0001)radial.crossVectors(along,east)
   radial.normalize()
   out.crossVectors(radial,along)
   pivot.quaternion.setFromRotationMatrix(frame.makeBasis(radial,along,out))
   // Move the riveted saddle and its keeper with the leather.
   saddle.position.copy(pivot.position)
   saddle.quaternion.copy(pivot.quaternion)
   saddle.updateWorldMatrix(true,true)
   contact.fit(mid,along.applyQuaternion(basis),radial.applyQuaternion(basis),out.applyQuaternion(basis),
    r,half/1.94,null,null,scan)
   shape()
   pivot.updateWorldMatrix(true,true)
  })
 }
 function cuffs(p){
  // Stations use the same local targets as the two-link constraints.
  for(const [id,h] of Object.entries(m.targets)){
   const arm=id<3,sign=side(+id)
   const a=new V(h.x*sign,h.y-m.row,h.z-m.depth)
   const c=link('band'+id,a.x,a.y,a.z,p)
   const r=m.key==='wheel'?(arm?9.45:10.75):(arm?12.6:15.3)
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
   if(m.key==='wheel'){
    pin(base,r+2,8,-r*.38,2.6)
    fittedCuff(c,+id,h,axis,across,u,r,base)
    continue
   }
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
   drivers.push(()=>{
    strap.visible=!m.engaged||!!m.cuffs[id]
    if(m.key==='maiden'&&!arm){
     const h=m.targets[id]
     c.position.set(h.x*sign,h.y-m.row,h.z-m.depth)
    }
   })
  }
 }
 // Visible straps use the same cross sections as the collision cage.
 // The open buckle stays reachable after releasing a belt.
 function webbing(){
  if(!m.belts.length)return
  const cradle=group(root)
  const sign=m.key==='guillotine'?-1:1
  for(const h of m.belts){
   const y=h.row-m.row
   const sleeve=link('belt',0,y,-m.depth,cradle)
   const fixed=link('belt',0,y,-m.depth,cradle)
   const {width:w,height:r}=h
   // Separate front and rear arcs, dark edge piping and a double tongue.
   for(const d of [-1,1]){
    const o=d===sign?sleeve:fixed
    const p=(u,t,offset)=>[(w+offset)*cos(pi*u),t,d*(r+offset)*sin(pi*u)]
    patch(o,leather,'leather',36,3,(u,v)=>p(u,v*13-6.5,0),false,d>0)
    for(const a of [-1,1]){
     tube(o,0x291c20,Array.from({length:21},(_,i)=>p(i/20,6.6*a,0)),1.15,'leather',false,38,5)
     tube(o,bronze,Array.from({length:21},(_,i)=>p(i/20,5*a,.5)),.51,'metal',false,35,4)
    }
   }
   for(const u of [-1,1]){
    box(fixed,gun,u*w,0,0,6,18,13,'metal',1.6)
    box(fixed,brass,u*w,0,6*sign,4.4,13,3,'metal',.65)
    box(sleeve,brass,u*10,0,r*sign,2.7,17,4,'metal',.8)
    box(sleeve,brass,0,u*7.6,(r+.6)*sign,22,2.5,3,'metal',.6)
   }
   box(sleeve,steel,2,0,(r+1.8)*sign,16,2.4,2.6,'metal',.5)
   drivers.push(()=>{sleeve.visible=m.engaged&&m.buckled})
  }
  if(m.key==='maiden')cuffs(cradle)
  drivers.push(()=>{
   cradle.visible=!m.axial
   cradle.position.copy(m.center);cradle.quaternion.copy(m.rotation)
  })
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
  // Keep the room collision solver live for both buckled and loose parts.
  // The blade is a swept surface, not a ram pushing a supported joint.
  host.ignore=g=>{
   if(m.key!=='guillotine'||!m.engaged)return false
   // The head's coarse collision envelope includes loose hair. At the
   // aperture the contoured lip in the harness replaces that envelope.
   if(o.userData.stock&&m.inStock&&!neckJoint.mark&&
    (g.tag==='head'||g.tag==='trunk'&&g.start?.v<146))return true
   return action==='primary'&&(m.inStock&&(g.tag==='head'&&!neckJoint.mark||g.tag==='trunk')||
    g.c&&m.cuffs[g.c.id]&&m.targets[g.c.id].inStock)
  }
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
 webbing()
 // Finish children first; they retain their own animated pivots.
 for(let i=links.length-1;i>=0;i--)capture(...links[i])
 capture(frame,'body')
 update()
 function fitCuffs(patient){for(const fit of fittedBands)fit(patient)}
 return {update,dispose,hosts,refreshDarts,collar,pickDart,fitCuffs,fitAxle}


 function guillotine(){
  // Two complementary scalloped boards. Neither the visible contour
  // nor the colliders span the three openings.
  for(const d of [-1,1]){
   baseLeg(d*149,0,263,37)
   post(frame,d*149,0,25,539,32)
   box(frame,gun,d*132,-16,365,8,38,338,'metal')
   box(frame,brass,d*131,4,365,1.6,2,321,'metal')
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
  // A low kneeler leaves clearance for the shins, feet and rear heels.
  // The sloping chest pad and its collision volume share the same frame.
  plank(frame,walnut,0,-161,8,138,145,16)
  for(const d of [-1,1]){
   const x=d*34
   plank(frame,leather,x,-164,18,62,127,9,'leather',3)
   box(frame,leather,x,-124,23,61,46,8,'leather',3)
   box(frame,bronze,d*69,-161,13,3,146,5,'metal')
   post(frame,d*51,-47,2,135,19)
   box(frame,iron,d*51,-47,6,32,35,12,'metal',1.8)
   stripe(frame,walnut,[d*51,-86,11],[d*51,-48,79],7,'wood')
   box(frame,iron,d*52,-10,151,93,15,11,'metal',2)
  }
  const pad=group(frame,0,-55,140)
  pad.rotation.x=m.incline*.84
  box(pad,walnut,0,0,-5,115,79,14,'wood',2)
  for(let j=-2;j<=2;j++)box(pad,leather,22*j,0,8,21.8,77,14,'leather',3)
  for(const d of [-1,1])box(pad,bronze,d*57,0,0,3,76,5,'metal')
  solid(frame,0,-55,140,115,78,28,3,pad.quaternion)
  plank(frame,bronze,0,88,36,232,141,10,'metal')
  for(const d of [-1,1]){
   plank(frame,walnut,d*114,88,70,8,141,74)
   plank(frame,walnut,0,88+66*d,71,228,8,72)
   for(const y of [22,154])box(frame,iron,114*d,y,69,11,13,80,'metal',2)
  }
  for(const h of [46,99])box(frame,brass,0,159,h,236,3,6,'metal')
  const gate=link('gate',0,0,stock.height)
  const seat=link('body',0,0,stock.height)
  seat.userData.stock=gate.userData.stock=true
  for(const sign of [1,-1]){
   const p=sign>0?gate:seat
   // Sample the three circles exactly. Column strips also let the
   // rear relief change depth without cutting through the end grain.
   const edge=[[-130,0]]
   function line(x){
    const start=edge.at(-1)[0],n=Math.ceil((x-start)/4)
    for(let i=1;i<=n;i++)edge.push([lerp(start,x,i/n),0])
   }
   for(const [x,r] of [[-stock.wrist,stock.wristRadius],[0,stock.neckRadius],[stock.wrist,stock.wristRadius]]){
    line(x-r)
    const lip=[]
    for(let i=0;i<=24;i++){
     const a=pi*i/24,u=x-(r+1.56)*cos(a),h=sign*(r+1.56)*sin(a)
     if(i)edge.push([x-r*cos(a),sign*r*sin(a)])
     lip.push([u,stockFace(u,h)+.46,h])
    }
    tube(p,brass,lip,1.28,'metal',false,32,7)
   }
   line(130)
   const col=sign>0?oak:walnut
   for(const front of [true,false]){
    const depth=front?stockFace:stockBack
    patch(p,col,'wood',edge.length-1,10,(u,v,i)=>{
     const [x,r]=edge[i],z=lerp(r,48*sign,v)
     return [x,depth(x,z),z]
    },false,front===(sign>0))
   }
   for(const seam of [false,true]){
    patch(p,walnut,'wood',edge.length-1,1,(u,v,i)=>{
     const [x,r]=edge[i],z=seam?r:48*sign
     return [x,lerp(stockBack(x,z),stockFace(x,z),v),z]
    },false,seam===(sign>0))
   }
   // Contact blocks follow the same stepped depth on the two outer
   // jaws, centre, and the narrow bridges above each wrist.
   function block(x0,x1,z0,z1){
    const x=(x0+x1)*.5,z=(z0+z1)*.5*sign
    const a=stockFace(x,z),b=stockBack(x,z)
    solid(p,x,(a+b)*.5,z,Math.abs(x1-x0),a-b,z1-z0,.8)
   }
   block(-21,21,21,48)
   for(const d of [-1,1]){
    const cap=stock.wristRadius+1,near=stock.wrist-cap,far=stock.wrist+cap
    for(const [x0,x1] of [[21,37],[37,52],[52,66],[66,near],[far,130]]){
     for(const [z0,z1] of [[0,9],[9,19],[19,48]])block(x0*d,x1*d,z0,z1)
    }
    block(near*d,far*d,cap,48)
    box(p,iron,d*124,0,24*sign,13,19,47.9,'metal',1.1)
    for(const z of [10,35])pin(p,d*124,10,z*sign,3)
    pin(p,d*67,8,19*sign,4)
    box(p,bronze,d*92,8,43*sign,49,1.6,3,'metal')
   }
   const rim=Array.from({length:42},(_,i)=>{
    const x=-68+136*i/41,z=43*sign
    return [x,stockFace(x,z)+.6,z]
   })
   tube(p,bronze,rim,1.43,'metal',false,42,6)
  }
  const blade=link('primary',0,-30,stock.top),w=stock.half
  const edge=[[-w,stockEdge(-w)],[w,stockEdge(w)]]
  sheet(blade,[...edge,[w,66],[-w,66]],steel,5,0)
  sheet(blade,[...edge,[w,stockEdge(w)+9],[-w,stockEdge(-w)+9]],0xe7eee9,1,3.1,'metal',.12)
  plank(blade,gun,0,0,69,254,18,28,'metal')
  for(const d of [-1,1]){
   box(blade,black,d*111,0,56,17,20,66,'metal',2)
   for(const x of [46,77,111])pin(blade,d*x,10,69,4.6)
  }
  solid(blade,0,0,39,w*2,5,48,1)
  solid(blade,0,0,9,w*2,5,17,1,new T.Quaternion().setFromAxisAngle(new V(0,1,0),Math.atan2(stock.cant,w)))
  loop(frame,bronze,0,-17,543,18,18,4)
  const cord=link('body',0,-30,531)
  rod(cord,grain,[0,0,0],[0,0,-1],2.5,'cloth')
  lever(151,32,280)
  drivers.push(()=>{
   blade.position.z=stock.top-m.blade
   const lift=93*(1-m.gate)
   gate.position.z=stock.height+lift
   gate.position.y=-stockRetreat(lift)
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
  const anchor=[suspension.x,suspension.y,suspension.z]
  loop(frame,brass,-20,11,738,12,12,4)
  // The loop moves with the neck socket. The upper tether changes
  // length and direction independently when the suspended mass swings.
  const noose=link('body'),knot=link('body',0,0,0,noose)
  for(let i=0;i<6;i++){
   const a=i*.83
   ring(knot,i%2?grain:brass,.6*cos(a),0,1+3.65*i,4.6,4.6,2.27,'cloth',12)
  }
  // The live loop follows the actual cross section rather than the
  // enclosing circle. Keep its dynamic buffers outside the static batch.
  const weave=patch(noose,grain,'cloth',50,10,(u,v,i,j)=>{
   const a=tau*u,t=tau*v
   const tint=new T.Color(grain).multiplyScalar(.95+.19*cos(t*3-15*a))
   return [(21+3*cos(t))*cos(a),(21+3*cos(t))*sin(a),3*sin(t),tint]
  },true)
  delete weave.userData.tint
  const geo=weave.geometry,pos=geo.attributes.position,norm=geo.attributes.normal
  pos.setUsage(T.DynamicDrawUsage);norm.setUsage(T.DynamicDrawUsage)
  geo.boundingSphere=new T.Sphere(new V(),32)
  const station=new Float32Array(50),frameQ=new T.Matrix4()
  function refreshLoop(p){
   const r=p?.radii
   for(let i=0;i<50;i++){
    const k=i>>1
    station[i]=r?(i%2?(r[k]+r[(k+1)%25])*.5:r[k]*.78+.11*(r[(k+24)%25]+r[(k+1)%25])):21
   }
   for(let i=0;i<50;i++){
    const a=tau*i/50,x=cos(a),y=sin(a)
    const shift=Math.atan2(station[(i+1)%50]-station[(i+49)%50],station[i]*tau/25)
    const ax=cos(a-shift),ay=sin(a-shift)
    for(let j=0;j<=10;j++){
     const k=i+50*j,t=tau*j/10
     const R=3.16+.13*cos(t*3-15*a)
     norm.setXYZ(k,ax*cos(t),ay*cos(t),sin(t))
     pos.setXYZ(k,station[i]*x+R*ax*cos(t),station[i]*y+R*ay*cos(t),R*sin(t))
    }
   }
   pos.needsUpdate=norm.needsUpdate=true
   knot.position.set(station[22]*cos(tau*22/50),station[22]*sin(tau*22/50),0)
  }
  // Preserve the paid-out length when a hand lifts the load. Fit the
  // hanging arc to the measured excess, then parallel-transport a
  // braided cross section along it in a single reusable vertex buffer.
  const rope=link('body',...anchor),segments=42,sides=12
  const cord=patch(rope,grain,'cloth',sides,segments,(u,v,i,j)=>{
   const tint=new T.Color(grain).multiplyScalar(.92+.29*cos(tau*(u*3-v*13)))
   return [4*cos(tau*u),4*sin(tau*u),v*150,tint]
  },true)
  delete cord.userData.tint
  const ropePos=cord.geometry.attributes.position,ropeN=cord.geometry.attributes.normal
  ropePos.setUsage(T.DynamicDrawUsage);ropeN.setUsage(T.DynamicDrawUsage)
  cord.geometry.boundingSphere=new T.Sphere(new V(),355)
  const aim=new V(),sag=new V(),tangent=new V(),right=new V(),across=new V(),stationAt=new V(),radial=new V()
  const strand=Array.from({length:segments+1},(_,j)=>Array.from({length:sides},(_,i)=>{
   const a=tau*i/sides
   return [cos(a),sin(a),3.93+.36*cos(3*a-tau*j*13/segments)]
  }))
  function line(){
   aim.copy(knot.position);aim.z+=suspension.offset
   aim.applyQuaternion(noose.quaternion).add(noose.position).sub(rope.position)
   const length=aim.length(),extra=m.engaged&&!neckJoint.mark?m.slack:0
   sag.set(0,0,0)
   if(extra>.08){
    // Gravity and a small outward bias break the vertical singularity
    // on the same side as the eyelet, keeping the loop clear of the head.
    sag.set(-.69,.21,-1).normalize()
    let low=0,high=length+extra
    for(let iter=0;iter<11;iter++){
     const t=(low+high)*.5
     let arc=0
     for(let i=0;i<14;i++)arc+=tangent.copy(aim).addScaledVector(sag,4*t*(1-(2*i+1)/14)).length()
     if(arc<14*(length+extra))low=t
     else high=t
    }
    sag.multiplyScalar((low+high)*.5)
   }
   right.set(0,1,0)
   for(let j=0;j<=segments;j++){
    const u=j/segments
    stationAt.copy(aim).multiplyScalar(u).addScaledVector(sag,4*u*(1-u))
    tangent.copy(aim).addScaledVector(sag,4-8*u).normalize()
    if(tangent.lengthSq()<.001)tangent.set(0,0,-1)
    if(Math.abs(right.dot(tangent))>.999)right.copy(Math.abs(tangent.x)<.8?east:north)
    right.projectOnPlane(tangent).normalize();across.crossVectors(tangent,right)
    for(let i=0;i<sides;i++){
     const k=j*sides+i,[x,y,r]=strand[j][i]
     radial.copy(right).multiplyScalar(x).addScaledVector(across,y)
     ropeN.setXYZ(k,radial.x,radial.y,radial.z)
     ropePos.setXYZ(k,stationAt.x+r*radial.x,stationAt.y+r*radial.y,stationAt.z+r*radial.z)
    }
   }
   ropePos.needsUpdate=ropeN.needsUpdate=true
  }
  let fitted=false
  refreshLoop(null)
  collar=p=>{
   noose.position.copy(p.c)
   noose.quaternion.setFromRotationMatrix(frameQ.makeBasis(p.u,p.v,p.axis))
   refreshLoop(p)
   line();fitted=true
   noose.updateWorldMatrix(true,true);rope.updateWorldMatrix(true,true)
  }
  drivers.push(()=>{
   if(m.engaged&&fitted&&!neckJoint.mark&&!trunk.upper.gone)return
   if(fitted){refreshLoop(null);fitted=false}
   noose.position.copy(m.center)
   noose.quaternion.identity()
   line()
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
  // in flight and embedded. Only the exposed handles are pickable.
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
    if(shot.basis)pose.quaternion.copy(shot.basis)
    else pose.rotation.set(-.98,m.angle+shot.turn,0,'YXZ')
    if(shot.anchor)pose.translateZ(-8)
    if(shot.offset)pose.position.add(shot.offset)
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
  // Use a capped cylinder around each handle. Test only the six live
  // instances and reject occluded targets behind the board or another prop.
  const lo=new V(),hi=new V(),point=new V(),line=new V(),instance=new T.Matrix4()
  pickDart=(ray,limit,camera)=>{
   let best=Infinity,result=null
   const scale=2*Math.tan(camera.fov*pi/360)/(typeof roomFrame==='undefined'?627:roomFrame.span||627)
   for(let i=0;i<m.darts.length;i++){
    set.getMatrixAt(i,instance)
    instance.premultiply(set.matrixWorld)
    lo.set(0,0,29).applyMatrix4(instance)
    hi.set(0,0,57).applyMatrix4(instance)
    // With a distant mobile camera an exact hit can round the squared
    // distance just below zero. Re-evaluate from the two closest points.
    ray.distanceSqToSegment(lo,hi,point,line)
    const d2=point.distanceToSquared(line)
    const distance=point.distanceTo(ray.origin)
    const pad=clamp(11*distance*scale,8,23)
    if(distance>limit+5||d2>pad*pad)continue
    const score=Math.sqrt(d2)+distance*.017
    if(score<best){
     best=score
     result={machine:'dart'+i,world:line.clone(),distance}
    }
   }
   return result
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
  // Telescoping centre shaft with an articulated end coupling. The
  // rotor and both mount types share the same external bearings.
  const carrier=link('crank',0,0,0,rotor),shaft=link('crank',0,0,0,carrier)
  carrier.name='axle'
  for(const d of [-1,1]){
   stripe(carrier,gun,[d*309,0,0],[d*275,0,0],7)
   for(const end of [276,296])stripe(carrier,brass,[d*end,0,0],[d*(end+4),0,0],8.4)
   oval(carrier,steel,d*275,0,0,6.8,6.8,6.8,'metal',12)
  }
  const stem=new V(-154,0,0),end=new V(-275,0,0)
  stripe(shaft,steel,stem.toArray(),[275,0,0],2.8)
  for(const x of [49,53,255])stripe(shaft,brass,[x,0,0],[x+2.4,0,0],3.55)
  const direction=new V()
  function segment(name,r){
   const o=link('crank',0,0,0,shaft)
   o.name=name
   stripe(o,steel,[0,0,0],[1,0,0],r)
   return (a,b)=>{
    o.position.copy(a)
    direction.subVectors(b,a)
    o.scale.x=Math.max(.01,direction.length())
    o.quaternion.setFromUnitVectors(east,direction.normalize())
   }
  }
  const central=segment('shaftGuide',1.92),exit=segment('shaftTip',1.92),drive=segment('shaftDrive',2.82)
  const joint=link('crank',0,0,0,shaft)
  oval(joint,brass,0,0,0,4.65,4.65,4.65,'metal',12)
  const band={},lip=new V(),front=new V(),knuckle=new V(),back=new T.Quaternion()
  fitAxle=patient=>{
   if(axleInPlace()){
    const f=patient.face
    lipSection(band,.57,f.open,f.tension,f.lip,f.bite,f.bias,f.blank,f.lipPin)
    const y=.5*(band.lower+band.upper)
    if(!f.margin(lip,.57,y))lip.set(.545,.955*(y-52),29.1)
    back.copy(m.root.quaternion).invert()
    lip.applyMatrix4(patient.skull.matrix).sub(m.root.position).applyQuaternion(back)
     .sub(m.center).applyAxisAngle(east,-m.angle)
    front.set(0,0,1).transformDirection(patient.skull.matrix).applyQuaternion(back).applyAxisAngle(east,-m.angle)
    knuckle.copy(lip).addScaledVector(front,31)
   }else{
    // No joint follows a detached head.
    lip.set(-202,0,0);knuckle.set(-241,0,0)
   }
   central(stem,lip);exit(lip,knuckle);drive(knuckle,end)
   joint.position.copy(knuckle)
   shaft.updateWorldMatrix(true,true)
  }
  // Side rails stay available for independent wrist and ankle straps.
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
   carrier.visible=m.axial;shaft.visible=m.axial&&m.engaged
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
  // Sections follow a flared hem, recessed waist and domed cowl. The
  // inner door, outer casting, lining, ribs and contacts share the same
  // profile. Thickness is measured outwards, never into the occupant.
  const halves=[],hinge=93,cy=41
  const pewter=0x75685d,rust=0x885638,edge=0xa18561,oxide=0x343238
  const dark=0x15131a,inset=0x25181d,claret=0x48232b
  const rows=[[39,83,68],[73,78,66],[114,67,41],[176,63,39],[221,65,43],
   [248,74,57],[282,86,57],[313,89,53],[357,86,47],[392,89,56],[429,88,55],
   [459,81,48],[481,66,51],[498,59,66],[532,60,78],[562,56,77],
   [582,48,70],[599,32,61],[610,14,43],[613,1,39]]
  const top=rows.at(-1)[0],bottom=rows[0][0]
  const profile=(z,k)=>{
   let i=1
   while(i<rows.length-1&&z>rows[i][0])i++
   const a=rows[i-1],b=rows[i]
   return lerp(a[k],b[k],clamp((z-a[0])/(b[0]-a[0]),0,1))
  }
  const w=z=>profile(z,1)
  const lining=(x,z)=>profile(z,2)-(9+.16*profile(z,2))*(x/w(z))**2
  const tone=(col,x,z)=>new T.Color(col).lerp(new T.Color(rust),
   .024+.11*rng()**3+.14*Math.max(0,sin(.23*x+.064*z)+.55*sin(x*.56-z*.17)-.83))
    .multiplyScalar(.79+.16*rng()+.13*cos(x*.25+z*.026))
  const shape=rows.map(([z,x])=>[-x,z]).concat(rows.slice().reverse().map(([z,x])=>[x,z]))
  sheet(frame,shape,oxide,17,-54,'metal',1.6)
  sheet(frame,shape.map(([x,z])=>[x*.96,5+z*.988]),inset,7,-44,'leather',1.2)
  // Three narrower back plates avoid an invisible box above the shoulders.
  for(const [z0,z1,width] of [[42,247,122],[247,473,164],[473,598,101]])
   solid(frame,0,-54,(z0+z1)/2,width,18,z1-z0,4)
  for(let j=-3;j<=3;j++){
   const x=15*j
   tube(frame,claret,rows.slice(1,16).map(([z])=>[x,-41,z]),5,'leather',false,27,7)
  }
  plank(frame,black,0,7,16,234,164,29,'metal',5)
  box(frame,pewter,0,7,31,222,156,8,'metal',1.9)
  plank(frame,iron,0,8,38,206,143,10,'metal',2)
  for(let i=-4;i<=4;i++)stripe(frame,bronze,[i*20,-51,44],[i*20,75,44],1.15)
  for(const d of [-1,1]){
   box(frame,black,85*d,0,8,27,173,15,'metal',2)
   for(const z of [14,31])pin(frame,d*84,89,z,3.6,pewter)
  }
  // A pierced, corroded iron crest and cast finials above the mask.
  for(const r of [65,73])loop(frame,r===65?pewter:iron,0,-40,555,r,r,3.3)
  for(let j=-5;j<=5;j++){
   const a=j*.258,d=j%2?15:26
   const p=r=>[r*sin(a),-40,555+r*cos(a)]
   rod(frame,oxide,p(62),p(72),5.6,'metal',5,8)
   rod(frame,j%2?rust:pewter,p(72),p(72+d),4.7,'metal',.35,7)
   oval(frame,bronze,...p(71),5,5,5,'metal',8)
  }
  m.contacts=[]
  for(const d of [-1,1]){
   const X=hinge*d
   // Return the casting to the backplate. Retain an opaque reveal
   // behind each hinge even when the doors are fully spread.
   patch(frame,oxide,'metal',7,rows.length-1,(u,v,i,j)=>{
    const z=rows[j][0],x=w(z)
    return [d*(x+5*sin(pi*u)),lerp(-54,lining(x,z)+4,u),z,tone(oxide,x,z)]
   },false,d<0)
   tube(frame,pewter,rows.map(([z,x])=>[d*x,lining(x,z),z]),2.9,'metal')
   for(let j=1;j<rows.length-2;j++){
    const [z0,x0]=rows[j-1],[z1,x1]=rows[j],x=(x0+x1)/2
    solid(frame,d*(x+2),-7,(z0+z1)/2,9,81,z1-z0,2,
     new T.Quaternion().setFromAxisAngle(new V(0,1,0),Math.atan2(d*(x1-x0),z1-z0)))
   }
   for(const z of [89,268,445]){
    const x=d*w(z)
    box(frame,oxide,(x+X)*.5,cy-8,z,Math.abs(X-x)+14,21,28,'metal',2)
    rod(frame,pewter,[X,cy,z-24],[X,cy,z+24],8.3,'metal',8.3,12)
    for(const u of [-1,1])rod(frame,bronze,[X,cy,z+u*17],[X,cy,z+u*22],10,'metal',10,12)
   }
   const p=link(d<0?'doorL':'doorR',X,cy,0)
   halves.push([p,d])
   const map=(x,z,b=0)=>[d*x-X,lining(x,z)-cy+b,z]
   // Use sparse analytic boxes for the moving contact surface. The
   // steeper cap is a solid too, so there is no floating forehead.
   for(let j=1;j<rows.length-1;j++){
    const z0=rows[j-1][0],z1=rows[j][0],z=(z0+z1)*.5
    const width=w(z)
    for(const u of [.25,.75]){
     const x=width*u,y=lining(x,z)+6
     const slope=(lining(x+.25,z)-lining(x-.25,z))*2
     solid(p,d*x-X,y-cy,z,width*.5*Math.hypot(1,slope),10,z1-z0+.8,2,
      new T.Quaternion().setFromAxisAngle(north,d*Math.atan(slope)))
    }
   }
   // Inner lining, outer shell, reveal at the split and rolled edge.
   for(const front of [false,true]){
    const shade=front?oxide:inset
    patch(p,shade,front?'metal':'leather',16,82,(u,v)=>{
     const z=lerp(bottom,top,v),x=lerp(.56,w(z),u)
     return [...map(x,z,front?11.6+1.1*cos(8*pi*u):0),tone(shade,x,z)]
    },false,(d>0)===front)
   }
   for(const outer of [false,true])patch(p,pewter,'metal',2,82,(u,v)=>{
    const z=lerp(bottom,top,v)
    return map(outer?w(z):.56,z,12.6*u)
   },false,(d<0)===outer)
   for(const z of [bottom,top])patch(p,iron,'metal',14,1,(u,v)=>map(w(z)*u,z,12*v))
   const rib=(col,coords,r)=>tube(p,col,coords,r,'metal',false,Math.max(10,coords.length*2),7)
   const path=(f,z0,z1,lift,n=25)=>Array.from({length:n},(_,j)=>{
    const z=lerp(z0,z1,j/(n-1))
    return map(f(z),z,lift)
   })
   rib(pewter,path(z=>w(z)-1.7,43,606,12,45),2.3)
   rib(rust,path(z=>w(z)-7,48,602,12,42),1.05)
   rib(black,path(()=>2,45,482,13,41),2.6)
   for(let j=0;j<17;j++){
    const z=58+26*j,x=w(z)-9
    const [a,b]=map(x,z,12)
    pin(p,a,b,z,2.85,j%3?pewter:rust)
   }
   // Repeated lancet ribs converge in a pointed arch. Cold steel
   // beading and an off-centre clasp leave the split legible.
   for(let j=0;j<3;j++){
    const x=z=>7+(.18+.224*j)*(w(z)-12)*Math.pow(Math.max(.001,sin(pi*(z-48)/432)),.33)
    rib(j===1?edge:pewter,path(x,51,478,13.4,36),j===1?2.4:1.45)
   }
   for(const z of [83,211,277,381,446]){
    const length=w(z)
    patch(p,iron,'metal',12,1,(u,v)=>map(lerp(1,length,u),z+14*(v-.5),15))
    for(const side of [-1,1]){
     const h=z+6.7*side
     rib(pewter,Array.from({length:10},(_,j)=>map(lerp(1,length,j/9),h,15.3)),1.2)
    }
    for(const x of [11,length-14]){
     const [a,b]=map(x,z,15.5)
     pin(p,a,b,z,3.5,edge)
    }
   }
   const [cx,cy0]=map(17,326,20)
   oval(p,iron,cx,cy0,326,10,7,14,'metal')
   pin(p,cx,cy0+7,326,5,pewter)
   loop(p,bronze,cx,cy0+7,309,10.8,16,3.05)
   // Each half of the cast mask moves with its own door. Sculpt the
   // brow, eye recess, nose, cheeks and chin into one continuous relief.
   const width=z=>Math.sqrt(Math.max(.001,1-((z-538)/55)**2))*(z<530?34+(z-489)*.23:43)
   function face(x,z){
    const bump=(x0,z0,rx,rz)=>Math.exp(-(((x-x0)/rx)**2+((z-z0)/rz)**2))
    const dome=Math.sqrt(Math.max(0,1-(x/width(z))**2))
    return 15+dome*(8+6*bump(15,549+.14*x,16,5)+9*bump(23,528,13,9)
      +9*bump(0,527,6,21)+10*bump(3,522,5,4)-6*bump(17,539,11,5)
      +4*bump(3,512,11,6)+6*bump(3,499,14,8))
   }
   const mask=(x,z,h=0)=>map(x,z,face(x,z)+h)
   patch(p,pewter,'metal',22,38,(u,v)=>{
    const z=484+108*v,x=lerp(.48,width(z),u)
    const shade=new T.Color(0x92836d).multiplyScalar(.81+.13*rng()+.16*sin(v*pi))
    return [...mask(x,z),shade]
   },false,d>0)
   rib(edge,path(z=>width(z),484,592,16,32),2.5)
   for(const k of [0,1,2]){
    const hood=path(z=>lerp(width(z)+3,w(z)-3,k*.48),472,587-4*k,14.2,31)
    rib(k===1?rust:pewter,hood,2)
   }
   const eye=(u,s)=>mask(6+24*u,537+5*u+s*Math.pow(sin(pi*u),.76),1.1)
   patch(p,black,'matte',16,5,(u,v)=>eye(u,(v-.5)*9),false,d>0)
   for(const a of [-1,1])rib(a>0?edge:dark,Array.from({length:15},(_,i)=>eye(i/14,a*4.5)),a>0?1.6:1)
   const cheek=Array.from({length:10},(_,j)=>mask(19+j*.35,534-j*1.6,.64))
   rib(dark,cheek,.8)
   const lip=Array.from({length:10},(_,j)=>mask(.75+j*1.32,509+1.2*sin(j*.48),1.18))
   rib(dark,lip,1.21)
   for(const x of [3.5,8,11.5]){
    const [a,b]=mask(x,509,1.5)
    stripe(p,pewter,[a,b,506.5],[a,b,513],.7)
   }
   // Stagger the sockets across the actual width of each door.
   // A single lathed profile per point keeps sockets, ferrules and
   // tapered steel in the door's one indexed metal draw.
   for(let j=0;j<19;j++){
    const hood=j>=15,row=hood?497+(j-15)*20:96+27*j
    const n=hood||row<240&&j%2?2:3
    for(let i=0;i<n;i++){
     const z=row+(i%2?3:-3)
     const x=hood?(i+.5)*Math.min(37,.69*w(z))/n+(j%2?1:-1)*2:(i+(j%2?.66:.4))*w(z)/n
     const [a,b]=map(x,z),len=clamp(lining(x,z)*.77+3+2*Math.sin(i*7+j),25,hood?52:46)
     m.contacts.push({leaf:p,x:a,y:b,z,length:len,hood})
     const profile=[[-2,4.5,iron],[2,4.5,pewter],[3,3.4,edge],[3.2,2.7,black],
      [6,2.65,gun],[6.3,2.15,steel],[len,.13,ivory]]
     patch(p,steel,'metal',7,profile.length-1,(u,v,i,k)=>{
      const [depth,r,c]=profile[k]
      return [a+r*cos(tau*u),b-depth,z+r*sin(tau*u),c]
     },true)
    }
   }
  }
  drivers.push(()=>{
   for(const [p,d] of halves)p.rotation.z=-d*(1-m.gate)*1.98
  })
 }
}
