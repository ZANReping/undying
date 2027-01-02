// Bilateral material patches in the carrier coordinate system. Each
// patch has a fixed fascial attachment and two mobile 3x3 layers. A
// broad pressure changes volume distribution, not the width of a bone.
function makeBodyTissue(){
 const patches=[],pt={},gravity={},change={}
 // Keep the largest impulse on each colliding span for a single physics
 // step. Repeated constraint projections are not new sources of pressure.
 const contacts=[],material={},local={},push={},contactPoint={}
 let used=0
 function capture(g,h){
  let c=g.wallLoad
  if(!c||c.step!==pulse){
   c=g.wallLoad??={}
   c.step=pulse;c.depth=0;contacts[used++]=c
  }
  if(c.depth>=h.depth)return
  c.depth=h.depth
  c.nx=h.x;c.ny=h.y;c.nz=h.z
  if(h.fromSkin){
   c.x=h.px;c.y=h.py
   c.z=lerp(nodeHeight(g.c.id,g.e.a),nodeHeight(g.c.id,g.e.b),h.k)
   c.height=true
  }else{
   const s=h.b,u=h.basis
   c.x=s.a.x+s.x*u+h.x*s.r
   c.y=s.a.y+s.y*u+h.y*s.r
   c.z=s.a.z+s.z*u+h.z*s.r
   c.height=false
  }
 }
 let pulse=0
 function startLoads(){
  used=0;pulse++
  for(const p of pelvic)p.drive=0
 }
 function resolveLoads(){
  if(!used)return
  const yaw=Math.atan2(spine.neck.x-314,230-spine.neck.y)
  const C=Math.cos(yaw),S=Math.sin(yaw)
  for(let i=0;i<used;i++){
   const c=contacts[i]
   const z=c.height?simulation.skin.at(c.x,c.y,c.z):c.z
   if(!Number.isFinite(z))continue
   // The same world point can lie over two pieces. Select by signed
   // material range and surface proximity in each moving frame.
   let best=Infinity,body=null
   for(const d of trunk.bands){
    if(d.gone)continue
    const p=undoBody(local,d,c.x,c.y,z)
    const x=p.x-314,y=p.y-230
    const u=y<0?x*C+y*S:x,v=y<0?230+y*C-x*S:p.y
    const off=Math.max(0,d.frame.lo-v,v-d.frame.hi)
    if(off>8||Math.abs(u)>57||Math.abs(p.z)>48||v<111||v>292)continue
    const r=clamp((v-194)/66,0,1)
    const score=off+Math.abs(Math.hypot(u/(30+20*r),p.z/(20+9*r))-1)*8
    if(score>=best)continue
    best=score;body=d
    material.x=u;material.y=v;material.z=p.z
   }
   if(!body)continue
   const {x,y,z:depth}=material
   bodyVector(push,body,c.nx,c.ny,c.nz,true,y)
   const nx=y<230?push.x*C+push.y*S:push.x
   const force=Math.min(6,c.depth*1.21)
   if(y>=125&&y<=225){
    const side=Math.abs(nx)>.28?nx:x
    press(trunkPadding,side,(y-109)/116,force*(y<169?1:.58*Math.abs(nx)))
   }
   pressure(body,x,y,depth,force)
  }
 }
 // The front wall has two mobile layers. Sampled meridians follow
 // the flanks, then widen at the iliac crests. Neighbour springs
 // convey strain along the wall but do not cross a separation.
 const width=[34,30,29.5,34,41.4,46.6]
 const depth=[22.2,17.3,17.1,20.3,23.6,26.1]
 const cells=[],wall=new Float32Array(9*8*3)
 const links=[-1,1,-7,7]
 for(let row=0;row<6;row++)for(let col=0;col<7;col++){
  const t=(col-3)*Math.PI/6,x=Math.sin(t)*width[row],z=Math.cos(t)*depth[row]
  const n=Math.hypot(x/(width[row]**2),z/(depth[row]**2))
  const nx=x/(width[row]**2*n),nz=z/(depth[row]**2*n)
  cells.push({row,col,nx,nz,x,y:166+row*16,z:z+2.26-.36*row,index:3*((row+1)*9+col+1),
   load:0,drive:0,body:null,prev:new THREE.Vector3(),velocity:new THREE.Vector3(),
   skin:new THREE.Vector3(),fascia:new THREE.Vector3(),v:new THREE.Vector3(),vf:new THREE.Vector3()})
 }
 function pressure(body,x,y,z,force){
  if(y>241&&Math.abs(x)<33&&z> -16&&bodyShift(278)===body){
   for(const p of pelvic){
    const u=((x-p.sign*5)/9)**2
    const r=Math.min(((y-266)/14)**2+((z-21)/10)**2,((y-279)/8)**2+((z-5)/14)**2)
    if(u+r<6)p.drive=Math.max(p.drive,force*Math.exp(-.78*(u+r)))
   }
  }
  if(y>118&&y<176&&z>6){
   // Local contact is in addition to the broad support of the band.
   // A press on one side must not load the opposite compartment.
   const front=patches[x<0?0:1],bare=dressFit(s.outfit).visibleTop==='none'
   for(const n of front.nodes){
    let dx=x+314-n.x-n.disp.x,dy=y-n.y-n.disp.y,dz=z-n.z-n.disp.z
    if(bare&&n.l){
     // Pressure acts at the evaluated surface, not the control
     // point that may be several units below it during compression.
     const [sx,sz,w]=anterior[3*(n.j+1)+n.i+1],m=front.surface
     const u=patchU(n.x-314,false),v=patchV(n.y,false)
     dx=x-front.sign*sx-w*evalPatch(m,0,u,v)
     dy=y-n.y-w*evalPatch(m,9,u,v)
     dz=z-sz-w*evalPatch(m,18,u,v)
    }
    const d=(dx/12)**2+(dy/14)**2+(dz/12)**2
    if(d<5&&bodyShift(n.y)===body)n.pressure=Math.max(n.pressure,force*Math.exp(-.78*d))
   }
  }
  if(y<151)return
  if(z>=-9&&y<265)for(const c of cells){
   const d=((x-c.x)/13.1)**2+((y-c.y)/14.4)**2+((z-c.z)/11.7)**2
   if(d<6&&bodyShift(c.y)===body)c.drive=Math.max(c.drive,force*Math.exp(-.81*d))
  }
  if(z<0&&y>214){
   for(let k=2;k<4;k++)for(const n of patches[k].nodes){
    const d=((x+314-n.x)/16)**2+((y-n.y)/19)**2+((z-n.z)/14)**2
    if(d<6&&bodyShift(n.y)===body)n.pressure=Math.max(n.pressure,force*Math.exp(-.76*d))
   }
  }
 }
 // Each side of the pelvic outlet is tethered to the pubic arch. The
 // two sides share a centre course, but only the thigh on the loaded
 // side may displace its adductor pad. Measure in the pelvis frame.
 let inlet=0,shaft=0,canalDepth=0
 const pelvic=[-1,1].map(sign=>({sign,body:null,drive:0,load:0,flex:0,spread:0,adduct:0,ventral:0,pinch:0,pinchV:0,contactRange:0,
  offset:new THREE.Vector3(),speed:new THREE.Vector3(),prev:new THREE.Vector3(),v:new THREE.Vector3()}))
 function clearPad(p){
  p.body=null;p.adduct=p.ventral=p.load=p.flex=p.spread=p.pinch=p.pinchV=p.drive=p.contactRange=0
  p.offset.setScalar(0);p.speed.setScalar(0)
 }
 const femur={}
 function advancePelvis(soft){
  const d=bodyShift(278)
  const intact=d&&!d.gone&&bodyShift(251)===d
  for(const p of pelvic){
   const {sign,offset,speed,prev,v}=p,id=sign<0?5:6,c=rig[id]?.main
   const joined=intact&&c&&!c.gone&&!c.free&&c.nodes[1]&&!(rig[id].mark?.y<316)
   if(!joined){clearPad(p);continue}
   const [a,b]=c.nodes
   const axis=bodyVector(femur,d,b.x-a.x,b.y-a.y,nodeHeight(id,b)-nodeHeight(id,a),true,278)
   const m=1/Math.max(1,Math.hypot(axis.x,axis.y,axis.z))
   const out=sign*axis.x*m,along=axis.y*m,front=axis.z*m
   // Compare a cross-section 18 units down the adductor with the
   // ipsilateral pad. Flexion alone can move the thigh clear of it.
   const gap=Math.hypot(22.8+18*out,18*along-15,18*front-4.7)
   const closing=footSoft(23.2,18.3,gap)
   p.spread=footSoft(.025,.7,out)
   // A folded femur carries the contact outwards. Adduction also
   // narrows the free lateral swing before the flared end is loaded.
   p.adduct=footSoft(-.04,-.34,out)
   p.ventral=footSoft(.33,-.47,along)*footSoft(.41,.82,front)*footSoft(.4,-.28,out)
   p.flex=footSoft(.14,.82,front)*footSoft(.96,.16,along)
   // A deeply folded or crossed thigh has already rolled off this
   // strip. Do not pull the returning surface through the seam.
   p.contactRange=footSoft(-.31,-.04,out)*footSoft(-.29,-.04,front)*(1-footSoft(.12,.9,p.flex))
   bodyVector(gravity,d,0,0,-1,true,278)
   bodyPoint(pt,d,314+sign*4.6,266,22.6)
   const bed=gravity.z>0?gravity.z*footSoft(0,3.8,level(pt)-pt.z+.62):0
   const vx=pt.x-prev.x,vy=pt.y-prev.y,vz=pt.z-prev.z
   const reset=p.body!==d||vx*vx+vy*vy+vz*vz>625
   prev.copy(pt);p.body=d
   bodyVector(change,d,vx-v.x,vy-v.y,vz-v.z,true,278)
   v.set(reset?0:vx,reset?0:vy,reset?0:vz)
   // Resolve one peak load per step. A passive fold compresses and
   // displaces material towards the rim, never through the pelvis.
   const pinch=clamp(.84*closing*soft,0,1)
   const target=clamp(Math.max(bed,p.drive*.2)*soft,0,1)
   p.drive=0
   const x=clamp(soft*(.16*gravity.x-.035*change.x),-.42,.42)
   const z=clamp(soft*(.19*gravity.z-.045*change.z),-.48,.48)
   if(reset||!s.motion){
    p.pinch=pinch;p.pinchV=0
    speed.setScalar(0);offset.set(.16*soft*gravity.x,target,.19*soft*gravity.z)
   }else{
    const stiffness=.29/(.65+.35*soft)
    p.pinchV=(p.pinchV+(pinch-p.pinch)*stiffness)*.63
    p.pinch=clamp(p.pinch+p.pinchV,0,1)
    speed.x=(speed.x+(x-offset.x)*stiffness)*.69
    speed.y=(speed.y+(target-offset.y)*stiffness)*.63
    speed.z=(speed.z+(z-offset.z)*stiffness)*.69
    offset.add(speed)
    offset.x=clamp(offset.x,-.48,.48)
    offset.y=clamp(offset.y,0,1)
    offset.z=clamp(offset.z,-.54,.54)
   }
   p.load=offset.y+p.pinch*(1-offset.y)
  }
 }
 function level(p){
  const base=belowBed(p.x,p.y,p.z)?wardFloorZ:footBed(p.x,p.y)
  return simulation.fixtures?.deckHeight?.(p.x,p.y,p.z+4,base)??base
 }
 // Regional spring sleep is independent of the pose cache. Only a
 // converged layer on a stationary carrier can skip an integration.
 // Loads are collected first, so a touch is never delayed by the cache.
 const wallState={}
 function atRest(m,nodes,wallLayer,soft,load){
  if(!simulation.webBudget||s.physicsSleep===false||m.quiet<4||!m.quiet||m.skips>=5||
     m.room!==simulation.fixtures?.revision||m.bed!==bedPresent()||m.soft!==soft||
     m.style!==s.outfit||m.motion!==s.motion||m.mounts!==trunk.bands||
     m.value!==load||grab?.pad)return false
  for(const n of nodes){
   const d=n.body
   if(!d||articulated(d)||d.x!==n.homeX||d.y!==n.homeY||d.z!==n.homeZ||
      (wallLayer?n.drive:n.pressure))return false
  }
  m.skips++
  if(simulation.profile)simulation.profile.cacheSoft++
  return true
 }
 function remember(m,nodes,soft,load,quiet){
  m.skips=0
  m.quiet=quiet?Math.min(5,(m.quiet||0)+1):0
  if(!quiet)return
  m.room=simulation.fixtures?.revision;m.bed=bedPresent();m.soft=soft
  m.style=s.outfit;m.motion=s.motion;m.mounts=trunk.bands;m.value=load
  for(const n of nodes){
   n.homeX=n.body.x;n.homeY=n.body.y;n.homeZ=n.body.z
  }
 }
 function advanceWall(soft){
  if(atRest(wallState,cells,true,soft,0))return
  let stable=true
  for(let j=0;j<cells.length;j++){
   const n=cells[j],d=bodyShift(n.y),f=n.fascia,r=n.skin
   const p=bodyPoint(contactPoint,d,314+n.x,n.y,n.z)
   const vx=p.x-n.prev.x,vy=p.y-n.prev.y,vz=p.z-n.prev.z
   const moved=n.body!==d||vx*vx+vy*vy+vz*vz>25*25
   n.body=d;n.prev.copy(p)
   bodyVector(gravity,d,0,0,-1,true,n.y)
   bodyVector(change,d,vx-n.velocity.x,vy-n.velocity.y,vz-n.velocity.z,true,n.y)
   n.velocity.set(moved?0:vx,moved?0:vy,moved?0:vz)
   const {nx,nz}=n,aim=gravity.x*nx+gravity.z*nz
   const deck=aim>0?Math.max(0,level(p)-p.z)*aim:0
   const force=Math.max(n.drive,deck)
   n.load=s.motion&&!moved?lerp(n.load,force,force>n.load?.58:.31):force
   n.drive=0
   const u=footSoft(0,1.68,n.row)*footSoft(6,3.7,n.row)
   const give=(.64+.36*u)*soft
   const weight=.57*give
   const motion=moved||!s.motion?0:.145*give
   const press=3.95*Math.tanh(.247*n.load)*give
   const ax=weight*gravity.x-nx*press,ay=weight*gravity.y,az=weight*gravity.z-nz*press
   if(moved||!s.motion){
    n.v.set(0,0,0);n.vf.set(0,0,0)
    r.set(ax,ay,az);f.copy(r).multiplyScalar(.38)
    continue
   }
   let x=0,y=0,z=0
   for(let i=0;i<4;i++){
    const near=cells[j+links[i]]
    if(!near||near.body!==d||Math.abs(near.col-n.col)>1)continue
    x+=near.skin.x-r.x;y+=near.skin.y-r.y;z+=near.skin.z-r.z
   }
   const v=n.v,t=n.vf
   // Independent shear in skin and fascia, damped along the septa.
   v.x=.714*(v.x+.168*(ax-r.x)+.044*x+.061*(f.x-r.x)-motion*clamp(change.x,-4,4))
   v.y=.714*(v.y+.168*(ay-r.y)+.044*y+.061*(f.y-r.y)-motion*clamp(change.y,-4,4))
   v.z=.714*(v.z+.168*(az-r.z)+.044*z+.061*(f.z-r.z)-motion*clamp(change.z,-4,4))
   t.x=.68*(t.x+.23*(.25*ax-f.x)+.062*(r.x-f.x))
   t.y=.68*(t.y+.23*(.25*ay-f.y)+.062*(r.y-f.y))
   t.z=.68*(t.z+.23*(.25*az-f.z)+.062*(r.z-f.z))
  }
  for(const n of cells){
   if(stable&&(n.load>.0001||n.velocity.lengthSq()+n.v.lengthSq()+n.vf.lengthSq()>1e-10))stable=false
   n.skin.add(n.v).clampLength(0,4.2);n.fascia.add(n.vf).clampLength(0,1.84)
  }
  for(let j=0;j<cells.length;j++){
   const n=cells[j],k=n.index
   let x=0,y=0,r=0
   // Redirect a small fraction of the displaced volume to the
   // shoulders of the indentation and into tangential motion.
   for(let i=0;i<4;i++){
    const near=cells[j+links[i]]
    if(!near||near.body!==n.body||Math.abs(near.col-n.col)>1)continue
    const strain=Math.max(0,(near.fascia.x-near.skin.x)*near.nx+(near.fascia.z-near.skin.z)*near.nz)
    x+=(n.col-near.col)*strain;y+=(n.row-near.row)*strain
    r+=strain
   }
   wall[k]=n.skin.x+.18*x*n.nz+.09*r*n.nx
   wall[k+1]=n.skin.y+.152*y
   wall[k+2]=n.skin.z-.18*x*n.nx+.09*r*n.nz
  }
  if(simulation.webBudget)remember(wallState,cells,soft,0,stable)
 }
 function pressureAt(x,y){
  let load=0
  const source=bodyShift(y)
  for(const n of cells){
   if(n.body!==source||n.load<.001||Math.abs(y-n.y)>28||Math.abs(x-n.x)>24)continue
   load=Math.max(load,n.load*footSoft(28,0,Math.hypot(x-n.x,y-n.y)))
  }
  return load
 }
 // Quadratic B-splines. Cache coordinates in the original material
 // chart, so seam copies and different clothes follow the same field.
 function mountWall(list,k,x,y,z){
  if(y<163||y>250||z< -7)return
  const v=clamp((y-166)/16,0,5),j=Math.min(4,Math.floor(v)),t=v-j
  const w=lerp(width[j],width[j+1],t),h=lerp(depth[j],depth[j+1],t)
  const angle=Math.atan2(x/w,(z-2.26+.36*v)/h)
  const fade=footSoft(163,182,y)*footSoft(250,232,y)*footSoft(1.88,1.29,Math.abs(angle))
  if(fade<.0001)return
  const u=clamp(3+angle*6/Math.PI,0,6)
  const col=Math.round(u),row=Math.round(v),a=u-col,b=v-row
  list.push(k,(row*9+col)*3,.5*(.5-a)**2,.75-a*a,.5*(.5+a)**2,
   .5*fade*(.5-b)**2,fade*(.75-b*b),.5*fade*(.5+b)**2)
 }
 // Cache the displacement field, never the final skin position. A
 // different carrier pose can use the same pressure without accumulating
 // offsets. Compare against the last evaluated coefficients exactly.
 function sameField(layer,source){
  const memo=layer.field
  let same=!!memo
  if(same)for(let j=0;j<source.length;j++)if(memo[j]!==source[j]){same=false;break}
  if(!same){
   if(memo)memo.set(source)
   else layer.field=source.slice()
  }else if(simulation.profile)simulation.profile.cacheOffsets++
  return same
 }
 function displaceWall(pos,layer,scan){
  const {rows,delta}=layer,w=scan?.71:1
  if(sameField(layer,wall)){
   for(let i=0,j=0;i<rows.length;i+=8,j+=3){
    const k=rows[i]
    pos[k]+=delta[j];pos[k+1]+=delta[j+1];pos[k+2]+=delta[j+2]
   }
   return
  }
  for(let i=0;i<rows.length;i+=8){
   const k=rows[i],j=rows[i+1],a=rows[i+2],b=rows[i+3],c=rows[i+4]
   for(let axis=0;axis<3;axis++){
    const h=j+axis
    const top=wall[h]*a+wall[h+3]*b+wall[h+6]*c
    const mid=wall[h+27]*a+wall[h+30]*b+wall[h+33]*c
    const low=wall[h+54]*a+wall[h+57]*b+wall[h+60]*c
    const offset=w*(rows[i+5]*top+rows[i+6]*mid+rows[i+7]*low)
    delta[(i>>3)*3+axis]=offset
    pos[k+axis]+=offset
   }
  }
 }
 // Posterior depths in the uncompressed skin chart, sampled at
 // x = 4.7, 20.2 and 35.7, for each transverse guide.
 const seatDepth=[25.6,26.9,16.6,30.1,35.5,25.8,25.7,29.8,24.8]
 // Surface samples of the unloaded fitted block at the nine guides.
 // The last coordinate is the falloff of the size and weight field.
 // Both layers feel the same support, even at an oblique bed contact.
 const anterior=[
  [7.6,23.7,.30],[19.3,25.3,.64],[30.8,17.2,.29],
  [7,31.9,.49],[18.5,35.9,1],[32,27,.51],
  [6.7,27,.37],[19.7,32.6,.75],[30.6,19.8,.38]]
 function frontContact({nodes,sign},give){
  for(let i=0;i<9;i++){
   const n=nodes[i],d=bodyShift(n.y)
   bodyVector(gravity,d,0,0,-1,true,n.y)
   const front=Math.max(0,gravity.z)
   const flank=n.i===1?Math.max(0,sign*gravity.x):0
   n.bed=0
   if(front+flank<=0)continue
   const [x,z,w]=anterior[i]
   const p=bodyPoint(pt,d,314+sign*(x+grade*w*.23),n.y,z+grade*2.55*w+(i===4?1.36:0))
   // Compare the bed to free sag. Never feed the already compressed
   // surface back into this gap: it would chatter under a constant load.
   const sag=give*w*(front*(.77+1.13*front)+2.56*flank)
   const depth=level(p)-p.z+sag
   n.bed=footSoft(0,5.4,depth)*Math.min(1,front+.76*flank)
  }
  // A broad support also loads the tissue around its first contact.
  // Stop the pressure transfer at a break in the material.
  const centre=nodes[4],host=bodyShift(centre.y)
  if(centre.bed)for(let i=0;i<9;i++){
   const n=nodes[i]
   if(bodyShift(n.y)===host)n.bed=Math.max(n.bed,centre.bed*(n.i&&n.j ? .17 : .46))
  }
 }
 for(const rear of [false,true])for(const sign of [-1,1]){
  const nodes=[]
  for(let l=0;l<2;l++)for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
   const x=314+sign*((rear?20.2:18.25)+i*(rear?15.5:11.2))
   const y=(rear?260.2:150.9)+(j<0?(rear?20:15):(rear?18:10))*j
   const z=rear?-seatDepth[(j+1)*3+i+1]+6*(1-l):22+8*l
   nodes.push({x,y,z,i,j,l,pressure:0,press:0,bed:0,body:null,prev:new THREE.Vector3(),v:new THREE.Vector3(),
    rest:new THREE.Vector3(),offset:new THREE.Vector3(),
    disp:new THREE.Vector3(),speed:new THREE.Vector3(),next:new THREE.Vector3(),links:[]})
  }
  for(let i=0;i<18;i++){
   const n=nodes[i]
   for(const j of [i-1,i+1,i-3,i+3]){
    const t=nodes[j]
    if(t&&n.l===t.l&&Math.abs(t.i-n.i)+Math.abs(t.j-n.j)===1)n.links.push(t)
   }
  }
  patches.push({rear,sign,nodes,load:0,squeeze:0,deep:new Float64Array(27),surface:new Float64Array(27),
   pad:{x:0,y:0,z:0,bearing:0},ribPad:rear?null:{x:0,y:0,z:0}})
 }
 function frontMask(w,y,z,bare=false){
  const u=(w-18.3-.056*(y-150))/17.6,v=(y-150)/(y<150?21:16)
  // End the mobile layer before the armhole turns back on itself.
  // Keep the full width down at the lateral pole and on garments.
  const rim=bare?33+3*footSoft(132,146,y):36
  const fade=footSoft(2,14,z)*footSoft(119,138,y)*footSoft(174,161,y)*footSoft(.8,11,w)*footSoft(rim,25,w)
  return fade*(.25+.75*Math.exp(-u*u)*Math.exp(-v*v))
 }
 // The lower pole can roll over the attachment. Drive this extra
 // travel from the spring solution, including inertia during a turn.
 // Subtract the size offset so changing size cannot apply a load.
 function lowerWeight(x,y,z){
  if(y<137||y>=174||z<=4||x>=35)return 0
  const a=(x-16.35)/11.45,t=(y-160.45+.043*(x-16.35)**2)/7.98
  return footSoft(4,15,z)*footSoft(.6,8,x)*footSoft(35,28,x)*footSoft(174,166,y)*Math.exp(-a*a-t*t)
 }
 function lowerSag(m){
  return 2.65*Math.tanh((evalPatch(m,9,.5,.5)-.17*grade)*.58)
 }
 // Integrate a sparse copy of the fitted skin, in the rib frame, with
 // a fixed perimeter. The two symmetric halves share reference samples
 // but have independent volume constraints. No live vertex readback.
 const cols=19,rows=29
 let chart,volumeGrade,referenceVolume
 function fitFront(pattern,shape){
  if(chart)return
  const nearest=new Float64Array(cols*rows).fill(Infinity)
  chart=Array.from(nearest,(_,i)=>({x:i%cols*2,y:118+2*Math.floor(i/cols),z:0,
   u:0,v:0,weight:0,lower:0,gain:0,X:0,Y:0,Z:0}))
  for(let i=0;i<pattern.length;i++){
   const {id,x,y,z}=pattern[i]
   if(id!==3||x<0||x>37||y<117||y>175||z<2)continue
   const a=Math.min(cols-1,Math.round(x/2)),b=Math.min(rows-1,Math.round((y-118)/2)),index=a+b*cols
   const dist=(x-2*a)**2+(y-118-2*b)**2
   if(dist>=nearest[index])continue
   nearest[index]=dist
   const r=chart[index],k=3*i
   r.lower=lowerWeight(x,y,z)
   r.x=shape[k];r.y=shape[k+1];r.z=shape[k+2]
   r.u=patchU(x,false);r.v=patchV(y,false)
   r.weight=a&&a<cols-1&&b&&b<rows-1?frontMask(x,y,z,true):0
   // Bernstein interpolation of i² + j² - .78. Keep more of the
   // correction on the shoulders than in the centre of a depression.
   r.gain=r.weight*(.22+2*(r.u-.5)**2+2*(r.v-.5)**2)
  }
  // The first switch to the bare block can occur after the physics
  // step. Correct that frame too, including a paused wardrobe preview.
  for(let k=0;k<2;k++){
   const p=patches[k]
   p.quiet=0
   if(grade!==undefined){restoreVolume(p);updateFront(p,true)}
  }
 }
 const neutral=new Float64Array(27),integral={sum:0,slope:0}
 function volume(field,sign){
  let sum=0,slope=0
  const sag=lowerSag(field)
  for(const p of chart){
   const {u,v,weight}=p
   p.X=p.x+sign*weight*evalPatch(field,0,u,v)
   p.Y=p.y+weight*evalPatch(field,9,u,v)+sag*p.lower
   p.Z=p.z+weight*evalPatch(field,18,u,v)
  }
  // Six times the signed volume and its exact derivative with respect
  // to a normal correction at fixed projected triangle coordinates.
  for(let j=0;j<rows-1;j++)for(let k=j*cols;k<j*cols+cols-1;k++){
   const a=chart[k],b=chart[k+1],c=chart[k+cols],d=chart[k+cols+1]
   const l=(b.X-a.X)*(c.Y-a.Y)-(c.X-a.X)*(b.Y-a.Y)
   const r=(c.X-d.X)*(b.Y-d.Y)-(b.X-d.X)*(c.Y-d.Y)
   sum+=l*(a.Z+b.Z+c.Z)+r*(b.Z+c.Z+d.Z)
   slope+=l*(a.gain+b.gain+c.gain)+r*(b.gain+c.gain+d.gain)
  }
  integral.sum=sum;integral.slope=slope
  return integral
 }
 function restoreVolume(p){
  if(!chart||trunk.cuts.some(m=>m.y>119&&m.y<174))return
  if(volumeGrade!==grade){
   volumeGrade=grade
   bake(patches[1].nodes,9,neutral,true)
   referenceVolume=volume(neutral,1).sum
  }
  const {sum,slope}=volume(p.surface,p.sign)
  // Leave room for the lower pole to roll at full compliance. This
  // bounds the guide correction, before the skin falloff is applied.
  const dz=clamp((referenceVolume-sum)/Math.max(1,slope),-8.5,8.5)
  for(let i=9;i<18;i++){
   const n=p.nodes[i]
   n.disp.z+=dz*(n.i*n.i+n.j*n.j-.78)
  }
  bake(p.nodes,9,p.surface)
 }
 // Transfer normal compression into expansion around the perimeter.
 // Keep this constraint on the output field: feeding it back as spring
 // velocity would inject energy on every frame with a steady load.
 // The tangent distance for a unit of displaced volume decreases with
 // the projection of the fitted panel. Each half bears its own load.
 function distribute(p,fit){
  const {nodes,sign}=p
  if(fit.visibleTop==='none'){
   // The soft, superficial sheet can slide over the deep attachment.
   // Send lost depth into the shoulders of the depression. Route more
   // material towards the free flank than towards the sternum.
   const centre=nodes[13]
   p.squeeze=clamp(centre.press,0,1)
   for(let k=9;k<18;k++){
    const n=nodes[k],{i,j,disp}=n
    let compression=0,dx=0,dy=0,count=0
    for(const other of n.links){
     if(other.body!==n.body)continue
     compression+=Math.max(0,-other.offset.z)
     dx+=(i-other.i)*other.press;dy+=(j-other.j)*other.press
     count++
    }
    const loss=.6*Math.max(0,-n.offset.z)+.4*compression/Math.max(1,count)
    const flow=4.5*Math.tanh(loss/(3.15*(1+.13*grade)))
    disp.x+=sign*(i*(1+.17*i)*flow+1.16*dx)
    disp.y+=.92*j*flow+.96*dy
    disp.z+=(i*i+j*j-1.21-.69*j)*.8*flow+.72*(dx*i+dy*j)-1.45*n.press
   }
   return
  }
  p.squeeze=0
  const sports=fit.outerTop==='gym'||fit.innerTop==='tank'
  const compliance=sports?.18:fit.blouse?1.04:fit.outerTop==='none'?.91:.68
  for(let k=9;k<18;k++){
   const n=nodes[k],{i,j,disp}=n
   const compression=Math.max(0,-n.offset.z)
   const flow=2.9*Math.tanh(compression*compliance/(2.9*(1+.14*grade)))
   disp.x+=sign*i*flow
   disp.y+=j*flow*.72
   // Expand into the long upper slope more than the short lower band.
   disp.z+=(i*i+j*j-1-.54*j)*.37*flow
  }
 }
 function updateFront(p,bare){
  // Colliders, skin and the internal layers sample the same field.
  // The central Bernstein weights are [1,2,1]/4 along each axis.
  const {surface:m,pad,ribPad}=p
  pad.x=evalPatch(m,0,.5,.5)
  pad.y=evalPatch(m,9,.5,.5)
  pad.z=evalPatch(m,18,.5,.5)
  // Let the carrier settle onto a compliant bearing instead of balancing
  // on the very tip. Bound the feedback from the moving surface so it
  // cannot drag the entire thorax down as it compresses.
  pad.bearing=pad.z
  if(bare){
   const yieldDepth=1.9*(1+.095*grade)*clamp((s.softness??100)*.01,.45,1.55)
   // Stop at the travel limit of the deep sheet. Beyond that point
   // the superficial layer can still spread, but the ribs stay up.
   pad.bearing=lerp(2.555*grade,pad.z,.32)-Math.min(yieldDepth,2.7)
  }
  // A broad capsule supports the arm with its side as well as its
  // face. Follow shear at the deep attachment, or a sliding outer
  // layer will wedge the arm against the shoulder during a roll.
  ribPad.x=evalPatch(p.deep,0,.5,.5)
  ribPad.y=evalPatch(p.deep,9,.5,.5)
  ribPad.z=pad.z
 }
 // Grade the mobile layers, keeping the sternum, clavicles, spine and
 // rib attachments in their original places. Spring strain is measured
 // relative to the fitted volume, never relative to the previous size.
 let grade
 function resize(){
  const size=cupGrade()
  if(grade===size)return
  grade=size
  const fit=dressFit(s.outfit),bare=fit.visibleTop==='none'
  for(let k=0;k<2;k++){
   const p=patches[k]
   p.quiet=0
   for(const n of p.nodes){
    const {i,j,l}=n
    const mass=(l?1:.29)*grade
    n.rest.set(p.sign*mass*(.23+.27*i),mass*(.17+.24*j),
     mass*(2.89-.31*i*i-.36*j*j-.12*j))
    n.disp.copy(n.offset).add(n.rest)
    n.body=null;n.press=0;n.speed.setScalar(0)
   }
   distribute(p,fit)
   bake(p.nodes,0,p.deep);bake(p.nodes,9,p.surface)
  }
  // Update both sets of rest coordinates before sampling the shared
  // reference volume for a new size.
  for(let k=0;k<2;k++){
   const p=patches[k]
   if(bare)restoreVolume(p)
   updateFront(p,bare)
  }
 }
 function freedom(fit){
  // Tight sportswear resists transverse motion. A looser outer shirt
  // retains the support of the inner garment underneath it.
  const inner=fit.innerTop
  const band=inner==='tank'?.63:inner==='underwear'?.74:inner==='blush'?.81:inner==='sun'?.91:1
  return Math.min(band,fit.outerTop==='gym'?.61:fit.outerTop==='none'?1:fit.blouse?.72:.82)
 }
 // Two longitudinal supports move in each trunk piece's own frame.
 // Keep the cage soft between the rib margin and the iliac crests.
 // Never sample a spring from the opposite side of a section plane.
 const lumbar=new WeakMap()
 let sagging=false
 function settleBack(soft){
  sagging=false
  for(const d of trunk.bands){
   const f=d.frame
   if(f.hi<=129||f.lo>=243)continue
   let support=lumbar.get(d)
   if(!support){
    support=[157,203].map(y=>({y,offset:new THREE.Vector3(),speed:new THREE.Vector3()}))
    lumbar.set(d,support)
   }
   for(const n of support){
    const y=clamp(n.y,f.lo,f.hi),u=n.offset,v=n.speed
    // Displacements are applied before skinning. A bent thoracic
    // section and the lumbar section see different local down axes.
    bodyVector(gravity,d,0,0,-1,true,y)
    bodyPoint(pt,d,314,y,0)
    const radius=Math.hypot(gravity.x*(n.y===157?37:32),gravity.z*(n.y===157?23:19))
    const gap=pt.z-level(pt)-radius
    const free=footSoft(9,26,gap),gain=free*(n.y===157?1.32:1.97)*(.6+.4*soft)
    const x=gain*gravity.x,b=gain*gravity.y,z=gain*gravity.z
    if(!s.motion){u.set(x,b,z);v.set(0,0,0)}
    else{
     // Releasing the load is spring driven. Re-contact damps velocity
     // earlier, so returning to the mattress cannot produce a hard pop.
     const damp=.52+.23*free
     v.x=(v.x+.17*(x-u.x))*damp
     v.y=(v.y+.17*(b-u.y))*damp
     v.z=(v.z+.17*(z-u.z))*damp
     u.add(v).clampLength(0,2.35)
     if(!gain&&u.lengthSq()+v.lengthSq()<1e-6){u.set(0,0,0);v.set(0,0,0)}
    }
    if(u.lengthSq()>0)sagging=true
   }
  }
 }
 function reset(){
  sagging=false
  inlet=shaft=canalDepth=0
  startLoads()
  wall.fill(0);wallState.quiet=0
  for(const p of pelvic)clearPad(p)
  for(const n of cells){n.body=null;n.load=n.drive=0}
  for(const d of trunk.bands||[])lumbar.delete(d)
  for(const p of patches){
   p.load=p.quiet=p.squeeze=0;p.deep.fill(0);p.surface.fill(0)
   for(const n of p.nodes){
    n.body=null;n.pressure=n.press=0;n.speed.set(0,0,0);n.disp.set(0,0,0);n.offset.set(0,0,0)
   }
  }
  grade=undefined;resize()
 }
 // Convert the tensor-product Bezier patch to power coefficients once
 // per simulation step. Skin vertices store their immutable patch UVs.
 function bake(nodes,start,c,rest=false){
  for(let row=0;row<3;row++){
   const j=start+row*3
   const a=rest?nodes[j].rest:nodes[j].disp
   const b=rest?nodes[j+1].rest:nodes[j+1].disp
   const d=rest?nodes[j+2].rest:nodes[j+2].disp
   const k=row*3
   c[k]=a.x;c[k+1]=2*(b.x-a.x);c[k+2]=a.x-2*b.x+d.x
   c[k+9]=a.y;c[k+10]=2*(b.y-a.y);c[k+11]=a.y-2*b.y+d.y
   c[k+18]=a.z;c[k+19]=2*(b.z-a.z);c[k+20]=a.z-2*b.z+d.z
  }
  for(let i=0;i<27;i+=9)for(let j=i;j<i+3;j++){
   c[j+6]+=c[j]-2*c[j+3]
   c[j+3]=2*(c[j+3]-c[j])
  }
 }
 function evalPatch(c,i,u,v){
  const a=c[i]+u*(c[i+1]+u*c[i+2])
  const b=c[i+3]+u*(c[i+4]+u*c[i+5])
  const d=c[i+6]+u*(c[i+7]+u*c[i+8])
  return a+v*(b+v*d)
 }
 function advance(){
  resize()
  const fit=dressFit(s.outfit),soft=clamp((s.softness??100)*.01,.45,1.55)
  const support=freedom(fit)
  const panel=fit.outerTop==='gym'||fit.innerTop==='tank'
  settleBack(soft)
  advanceWall(soft)
  advancePelvis(soft)
  for(const patch of patches){
   const {rear,sign,nodes}=patch
   const bare=!rear&&fit.visibleTop==='none'
   const give=soft*(rear?.76:support*(1+.095*grade))
   const localLoad=rear?0:samplePad(trunkPadding,sign,(151-109)/116)
   if(atRest(patch,nodes,false,soft,localLoad))continue
   if(bare)frontContact(patch,give)
   let stable=true
   let sum=0
   for(let index=0;index<18;index++){
    const n=nodes[index],{i,j,l,offset:disp,speed,next,rest}=n
    const d=bodyShift(n.y)
    bodyPoint(pt,d,n.x+rest.x,n.y+rest.y,n.z+rest.z)
    const vx=pt.x-n.prev.x,vy=pt.y-n.prev.y,vz=pt.z-n.prev.z
    const reset=n.body!==d||vx*vx+vy*vy+vz*vz>25*25
    n.prev.copy(pt)
    bodyVector(change,d,vx-n.v.x,vy-n.v.y,vz-n.v.z,true,n.y)
    n.v.set(reset?0:vx,reset?0:vy,reset?0:vz)
    n.body=d
    // Rotate gravity into the material frame. Relative acceleration
    // drives inertia, so a steady drag cannot permanently stretch a patch.
    bodyVector(gravity,d,0,0,-1,true,n.y)
    // The upper attachment takes tension first. The lower superficial
    // row has a slower response to acceleration and a longer return.
    const spring=rear?(l?.164:.26):(l?(bare?.117-.021*j:.145):.235)/(1+.063*grade)
    const mobility=(l?1:.42)*(1-.122*(i*i+j*j))*(rear&&j>0?.74:1)*give
    const scale=reset||!s.motion?0:mobility*(rear?.115:bare?.205+.024*j:.159)
    const ax=clamp(change.x,-4.2,4.2)*scale
    const ay=clamp(change.y,-4.2,4.2)*scale
    const az=clamp(change.z,-4.2,4.2)*scale
    // Bed contact is unilateral. In free space the posterior tissue
    // can settle under its own weight, even when turned face down.
    const facing=Math.max(0,rear?-gravity.z:gravity.z)
    const gap=!bare&&facing>0?pt.z-level(pt):20
    const seated=bare?nodes[index%9].bed:
     rear?footSoft(0,-6.2,gap)*facing:footSoft(9,-2,gap)*facing
    const compression=seated+(1-seated)*Math.tanh(n.pressure*.32)
    n.pressure=0
    // The same front patch may be pressed by an arm or supported by
    // the bed after a roll. Overlapping supports share the load.
    let load=rear?compression:compression+(1-compression)*clamp(-localLoad*.37,0,1)
    const pin=grab?.pad
    if(s.motion&&pin&&grab.n===d&&pin.rear===rear&&(!bare||(pin.x-314)*sign>0)){
     const dist=((pin.x-n.x)/14)**2+((pin.y-n.y)/14)**2
     if(dist<5)load+=Math.exp(-dist)*(.38+.29*reaction.pull)
    }
    if(bare){
     const target=Math.min(1,load)
     n.press=reset||!s.motion?target:lerp(n.press,target,target>n.press?.58:.28)
     if(Math.abs(n.press-target)<1e-5)n.press=target
     else stable=false
     load=n.press
    }else n.press=0
    sum+=load
    let gx,gy,gz
    if(rear){
     gx=mobility*(1.12*gravity.x+sign*(.32+.68*i)*load)
     gy=mobility*(1.12*gravity.y+j*load*.53)
     gz=mobility*(1.12*gravity.z+2.12*load)
    }else if(bare){
     // Supine: flatten and spread. During a roll the dependent side
     // meets the flank, while the upper one falls toward the midline.
     // The inferior pole hangs farther from the upper attachment.
     const back=Math.max(0,-gravity.z),depth=back*(.77+.23*back)
     const lean=sign*gravity.x,spread=depth+(.9-.46*depth)*load
     const hanging=Math.max(0,gravity.y)
     gx=mobility*((6.13-1.37*lean)*gravity.x+sign*((5.56+2.5*i+.56*j)*spread-.18*hanging))
     gy=mobility*((4.21+2.28*j-.31*i)*gravity.y+(-.34+1.61*j)*spread)
     gz=mobility*(1.03+1.64*facing-(7.18+3.1*j)*depth-1.42*lean-7.11*load+.36*hanging*j)
    }else{
     // Normal weight reduces projection against the rib cage. Displace
     // material toward the free flanks and both outer edges of the
     // patch. The tethered medial edge follows less. Side-lying weight
     // instead acts in the same transverse direction on both sides.
     const back=Math.max(0,-gravity.z),depth=back*(.76+.24*back)
     const spread=depth+(.88-.43*depth)*load
     gx=mobility*(3.12*gravity.x+sign*(2.42+2.09*i)*spread)
     gy=mobility*(2.63*gravity.y+(.14+1.22*j)*spread)
     gz=mobility*(1.33+1.18*facing-(panel?3.12:4.78)*depth-5.66*load)
    }
    const limit=rear?(l?4.28:2.12):bare?(l?7.35:2.7):(l?5.68:2.42)
    if(reset||!s.motion){
     next.set(gx,gy,gz);speed.set(0,0,0)
     // Project the equilibrium directly for the static wardrobe and
     // first frame. The inner sheet carries part of the outer load.
     if(!rear)next.multiplyScalar(l?.79:1.04).clampLength(0,limit)
     continue
    }
    let sx=0,sy=0,sz=0
    for(const other of n.links){
     if(other.body!==d)continue
     sx+=other.offset.x-disp.x;sy+=other.offset.y-disp.y;sz+=other.offset.z-disp.z
    }
    const inner=nodes[index+(l?-9:9)],mate=inner.body===d?inner.offset:disp
    const k=l?.055:.035,t=l?(bare?.076-.023*j:.087):.044
    const drag=l?(bare?.789+.02*j-.14*load:.736):.663
    speed.x=(speed.x+spring*(gx-disp.x)+sx*k+t*(mate.x-disp.x)-ax)*drag
    speed.y=(speed.y+spring*(gy-disp.y)+sy*k+t*(mate.y-disp.y)-ay)*drag
    speed.z=(speed.z+spring*(gz-disp.z)+sz*k+t*(mate.z-disp.z)-az)*drag
    // Superior connective tissue is tension-only. The deep sheet
    // does not stretch as far as the superficial compartment.
    if(j<0&&disp.y>.41)speed.y-=.09*(disp.y-.41)
    next.copy(disp).add(speed).clampLength(0,limit)
   }
   // Approximate lateral incompressibility through the divergence of
   // the neighbouring displacement field. Keep the midline attached.
   for(let k=0;k<18;k++){
    const n=nodes[k],p=n.next,inner=nodes[k<9?k+9:k-9]
    const strain=bare?0:(rear?-1:1)*(p.z-(k<9?0:inner.next.z))
    const x=p.x-sign*n.i*strain*.16,y=p.y-n.j*strain*.124
    // Test the displacement after the pressure projection. Its reaction
    // can balance a nonzero spring force even at rest. Four consecutive
    // increments below 1/2500 of a model unit permit local sleep.
    if(stable&&(n.v.lengthSq()>1e-9||(n.offset.x-x)**2+(n.offset.y-y)**2+(n.offset.z-p.z)**2>1.6e-7))stable=false
    n.offset.set(x,y,p.z)
    n.disp.copy(n.offset).add(n.rest)
   }
   if(simulation.webBudget)remember(patch,nodes,soft,localLoad,stable)
   patch.load=sum/18
   if(!rear)distribute(patch,fit)
   bake(nodes,0,patch.deep);bake(nodes,9,patch.surface)
   if(bare)restoreVolume(patch)
   if(!rear)updateFront(patch,bare)
  }
 }
 // A quadratic tensor product keeps the displacement and its tangent
 // continuous across cell boundaries. Sample the same field for the
 // outside, the mobile gland and the deep connective layer.
 function patchU(x,rear){return clamp(.5+(Math.abs(x)-(rear?20.2:18.25))/(rear?39:29),0,1)}
 function patchV(y,rear){return clamp(.5+(y-(rear?260.2:150.9))/(rear?44:31),0,1)}
 function sample(out,x,y,rear,layer=1){
  const p=patches[(rear?2:0)+(x>=0?1:0)]
  const u=patchU(x,rear),v=patchV(y,rear)
  const a=p.deep,b=p.surface
  out.x=lerp(evalPatch(a,0,u,v),evalPatch(b,0,u,v),layer)
  out.y=lerp(evalPatch(a,9,u,v),evalPatch(b,9,u,v),layer)
  out.z=lerp(evalPatch(a,18,u,v),evalPatch(b,18,u,v),layer)
  return out
 }
 // Small surface features share the welded skin and its material chart
 // (see bareSkin in knit.js). Keep them out of the base pattern: several
 // lined garments are also cut from that same, otherwise bare block.
 function landmarks(rest,region,base,end){
  const chest=[[],[]],lowerPole=[[],[]],saddle=[],medialPads=[]
  const bell=x=>Math.exp(-x*x)
  for(let i=base;i<end;i++){
   const id=region[i],k=3*i
   if(id!==3&&id!==5&&id!==6)continue
   const x=rest[k],y=rest[k+1],z=rest[k+2],w=Math.abs(x)
   if(id===3){
    const weight=lowerWeight(w,y,z)
    if(weight>1e-5)lowerPole[+(x>0)].push(k,weight)
   }
   if(id===3&&z>12&&Math.abs(y-152)<8&&Math.abs(w-16.78)<8){
    // A broad areola and a short, rounded papilla on the oblique
    // tangent plane. The centre coincides with a fitted course.
    const v=y-152,u=1.17*(w-16.78+.06*v),r=Math.hypot(u,v)
    if(r>=7)continue
    const baseRise=.34*bell(r/3.94)*footSoft(7,4.6,r)
    const tip=1.09*Math.exp(-((r/1.42)**2.9))
    chest[+(x>0)].push(k,baseRise,tip)
   }
   if(id>=5&&w<20&&y>276&&y<308){
    // Spread pressure over the adductor pad as the external shaft
    // passes between the thighs. Fade to zero at the welded origin.
    const h=footSoft(276,285,y)*footSoft(308,288,y)*footSoft(20,6,w)*footSoft(0,2.9,w)
    const f=h*bell((z-4.7-.16*(y-286))/7.75)
    if(f>.0001)medialPads.push(k,Math.sign(x)*f)
   }
   if(w>=35||y<=241||y>=296||z<=-23)continue
   // Unroll the saddle from its shared seam. Horizontal distance
   // alone runs backwards as the skin turns down the inner thigh.
   const v=z+2.4,c=clamp(v/24.7,-1,1)
   const crown=270.1-.35*c+9.92*Math.sqrt(1-c*c)*(1+.23*c*c)
   const u=Math.hypot(w,Math.max(0,y-crown))
   const edge=footSoft(264,274,y)*footSoft(296,282,y)*footSoft(21,14,-v)*footSoft(11,6,u)
   const front=footSoft(241,257,y)*footSoft(286,269,y)*footSoft(5,19,z)*footSoft(35,24,w)
   if(!edge&&!front)continue
   // Anterior pad, labia majora and minora, hood and posterior
   // commissure. Keep a continuous convex base under the vestibule.
   const mons=front*bell(w/11.8)*bell((y-266)/12.8)
   const v0=v-9,arch=bell(v0/9.4)
   const outer=arch*bell((u-2.94+.011*v0*v0)/1.67)
   // The medial folds diverge around the lower ostium, then meet at
   // the posterior commissure. Use a broad base under both ridges.
   const ostium=v-5.64,lobe=bell(ostium/3.34)
   const inner=bell((v-8)/7.3)*bell((u-1.15+.005*v0*v0-.19*lobe)/.83)
   const hood=bell(u/1.24)*bell((v-16.1)/3.18)
   const glans=bell(u/.68)*bell((v-14.31)/1.27)
   const introitus=bell((Math.hypot(u,ostium*.316)-.83)/.47)
   const fourchette=bell((v-2.32-.31*u*u)/1.33)*bell(u/1.97)
   const join=bell(u/1.82)*bell((v-.32)/2.15)
   const body=bell(u/3.86)*bell((v+4.86)/6.26)
   const raphe=bell(u/1.16)*bell((v+5.27)/5.4)
   const core=edge*(.42*arch*bell(u/5.24)+.59*outer+.32*inner+.46*hood+.13*glans+
    .158*introitus+.09*fourchette+.19*join+.73*body+.14*raphe)
   // The inguinal ligament runs obliquely towards the iliac crest.
   // Round both banks, keeping a broad floor under the crease even
   // when the femur rolls into the front wall.
   const crease=front*footSoft(3,15,w)*bell((y-275+.54*w+.008*w*w)/6.9)
   const pad=.99*mons+.39*crease
   const rim=edge*bell((u-4.57)/2.19)*bell((v-6)/12.7)
   const nz=Math.tanh(v/16),ny=Math.sqrt(1-nz*nz)
   saddle.push(k,footSoft(-2.7,2.7,x),ny,nz,core,pad,crease,rim,
    Math.sign(x)*edge*footSoft(0,2.8,u)*bell((v-7)/12),edge*bell(u/5.5)*bell((v-6)/13.4))
  }
  const lower=Float32Array.from(saddle),upper=chest.map(a=>Float32Array.from(a))
  const pole=lowerPole.map(a=>Float32Array.from(a)),pads=Float32Array.from(medialPads)
  return function shape(pos,fit,frontOnly,skipFront){
   if(!skipFront&&fit.visibleTop==='none')for(let side=0;side<2;side++){
    const rows=upper[side],patch=patches[side],d=patch.sign
    const list=pole[side],sag=lowerSag(patch.surface)
    for(let j=0;j<list.length;j+=2)pos[list[j]+1]+=sag*list[j+1]
    const press=patch.squeeze
    for(let i=0;i<rows.length;i+=3){
     const k=rows[i],h=rows[i+1]*(1-.36*press)+rows[i+2]*(1-.79*press)
     pos[k]+=d*.18*h;pos[k+1]+=.08*h;pos[k+2]+=.98*h
    }
   }
   if(!frontOnly&&fit.visibleBottom==='none'&&!s.tights){
    const [a,b]=pelvic
    const contactGain=Math.min(a.contactRange,b.contactRange)
    if(shaft&&contactGain)for(let i=0;i<pads.length;i+=2){
     const f=pads[i+1],pad=f<0?a:b
     pos[pads[i]]+=2.16*shaft*f*(1-pad.spread)*contactGain
    }
    for(let i=0;i<lower.length;i+=10){
     const k=lower[i],t=lower[i+1],core=lower[i+4],pad=lower[i+5]
     const load=lerp(a.load,b.load,t),open=lerp(a.spread,b.spread,t),flex=lerp(a.flex,b.flex,t)
     const side=lower[i+8],mobile=lower[i+9]
     // Flat contact spreads into the outer return. Keep the welded
     // centre continuous during unilateral loading and abduction.
     const h=core*(1-.45*load-.19*open)+lower[i+7]*(.26*load+.12*open)
     pos[k]+=side*(.15*open-.08*load)+mobile*lerp(a.offset.x,b.offset.x,t)
     pos[k+1]+=lower[i+2]*h
     pos[k+2]+=lower[i+3]*h+pad*(1-.39*load)+.66*flex*lower[i+6]+mobile*lerp(a.offset.z,b.offset.z,t)
     if(inlet&&mobile){
      // Displace the two banks symmetrically about the welded centre.
      // Return pressure into the rim, without pulling the seam apart.
      const contact=inlet*mobile*mobile*(1-.24*load)*contactGain
      pos[k]+=.84*side*contact
      pos[k+1]+=(.34*lower[i+7]-.24*core)*contact
      pos[k+2]+=.27*lower[i+3]*contact
     }
    }
   }
  }
 }
 function mount(rest,bind,region,base,n,pool){
  const shape=landmarks(rest,region,base,n)
  const backs=[[],[]],abdomen=[[],[]]
  const groups=Array.from({length:10},()=>[]),bell=x=>Math.exp(-x*x),ease=footSoft
  for(let i=0;i<n;i++){
   const id=region[i],k=i*3,scan=i<base
   if(id!==3&&id<5)continue
   const x=rest[k],w=Math.abs(x),y=scan?bind[k+1]:rest[k+1],z=rest[k+2]
   if(id===3)mountWall(abdomen[+scan],k,x,y,z)
   if(id===3&&y>129&&y<243){
    const lower=ease(157,203,y),back=ease(6,-16,z),side=ease(9,32,w)
    const give=.56+.44*back+.19*side*(1-back)
    const support=ease(129,165,y)*ease(243,212,y)*give
    backs[+scan].push(k,y,support*(1-lower),support*lower)
   }
   const rear=y>=214
   let weight=0
   if(!rear&&id===3&&y>119&&y<174&&z>3){
    weight=frontMask(w,y,z)
   }else if(rear&&y<306&&z<1){
    weight=ease(1,-17,z)*ease(214,247,y)*ease(306,274,y)*ease(0,12,w)*ease(49,33,w)
    weight*=bell((w-20.2)/21.9)*bell((y-261)/25.9)
   }
   if(weight<.00001)continue
   if(scan&&id!==3)continue
   const q=(rear?2:0)+(x>=0?1:0)
   const u=patchU(x,rear),v=patchV(y,rear)
   groups[q+(scan?4:0)].push(k,u,v,weight,id,y)
   if(!scan&&!rear){
    const free=frontMask(w,y,z,true)
    if(free>=.00001)groups[8+q].push(k,u,v,free,id,y)
   }
  }
  const layers=groups.map(list=>({rows:Float32Array.from(list),delta:new Float64Array(list.length/2)}))
  const rows=backs.map(list=>Float32Array.from(list))
  const belly=abdomen.map(list=>({rows:Float32Array.from(list),delta:new Float64Array(list.length/8*3)}))
  // The packed courses are immutable. Stage one field at a time in
  // the existing transfer buffer. Keep the same double displacement
  // cache as the scalar path, including vertices beyond a section.
  const stage=pool?.ops?.wallOffsets&&pool.transfer
  const data=stage&&new Float32Array(stage.buffer,stage.byteOffset,stage.length)
  const field=stage&&new Float64Array(stage.buffer,stage.byteOffset,stage.length/2)
  function applyPatch(pos,layer,source,scale,isWall){
   const {rows:list,delta}=layer,reuse=sameField(layer,source)
   const base=isWall?wall.length:68,stride=isWall?8:6
   const size=Math.floor((data.length-base)/(stride+6))
   const kernel=isWall?pool.ops.wallOffsets:pool.ops.patchOffsets
   const offset=data.byteOffset
   if(isWall)data.set(wall)
   else{
    field.set(source)
    field[27+5]=rig[5].mark?.y??Infinity;field[27+6]=rig[6].mark?.y??Infinity
   }
   const count=delta.length/3
   for(let i=0;i<count;i+=size){
    const end=Math.min(i+size,count),n=end-i,d=(base+n*stride)/2
    data.set(n===count?list:list.subarray(i*stride,end*stride),base)
    if(reuse)field.set(n===count?delta:delta.subarray(i*3,end*3),d)
    kernel(pos.byteOffset,offset,offset+4*base,n,offset+8*d,scale,+reuse)
    if(!reuse)delta.set(field.subarray(d,d+3*n),3*i)
   }
  }
  function applyBack(pos,list){
   const bands=trunk.bands
   if(!bands?.length||16*bands.length+list.length>data.length)return false
   for(let i=0,k=0;i<bands.length;i++,k+=8){
    const pair=lumbar.get(bands[i])
    field[k]=i?trunk.cuts[i-1].y:-Infinity;field[k+1]=+!!pair
    if(!pair)continue
    const a=pair[0].offset,b=pair[1].offset
    field[k+2]=a.x;field[k+3]=a.y;field[k+4]=a.z
    field[k+5]=b.x;field[k+6]=b.y;field[k+7]=b.z
   }
   data.set(list,16*bands.length)
   pool.ops.backOffsets(pos.byteOffset,data.byteOffset+64*bands.length,list.length/4,field.byteOffset,bands.length)
   return true
  }
  return function apply(pos,scan,fit,frontOnly=false,skipFront=false){
   resize()
   if(!scan)shape(pos,fit,frontOnly,skipFront)
   const batch=simulation.webBudget&&stage&&pool.ops&&pos.buffer===stage.buffer
   if(!frontOnly&&sagging&&!(batch&&applyBack(pos,rows[+scan]))){
    const data=rows[+scan],single=trunk.parts.length?null:lumbar.get(trunk.upper)
    for(let i=0;i<data.length;i+=4){
     const k=data[i],l=data[i+2],r=data[i+3]
     const pair=single||lumbar.get(bodyShift(data[i+1]))
     if(!pair)continue
     const u=pair[0].offset,v=pair[1].offset
     pos[k]+=l*u.x+r*v.x;pos[k+1]+=l*u.y+r*v.y;pos[k+2]+=l*u.z+r*v.z
    }
   }
   if(!frontOnly){
    if(batch)applyPatch(pos,belly[+scan],wall,scan?.71:1,true)
    else displaceWall(pos,belly[+scan],scan)
   }
   for(let q=skipFront?2:0;q<(frontOnly?2:4);q++){
    const rear=q>=2
    if(!!scan!==!!(rear?fit.skirt:fit.blouse))continue
    const slot=scan?4:!rear&&fit.visibleTop==='none'?8:0
    const layer=layers[q+slot],{rows:list,delta}=layer
    if(!list.length)continue
    const m=patches[q].surface,scale=scan?(rear?.54:.77):1
    if(batch){applyPatch(pos,layer,m,scale,false);continue}
    if(!sameField(layer,m)){
     for(let i=0,j=0;i<list.length;i+=6,j+=3){
      const u=list[i+1],v=list[i+2],f=list[i+3]*scale
      delta[j]=f*evalPatch(m,0,u,v)
      delta[j+1]=f*evalPatch(m,9,u,v)
      delta[j+2]=f*evalPatch(m,18,u,v)
     }
    }
    for(let i=0,j=0;i<list.length;i+=6,j+=3){
     const k=list[i],id=list[i+4]
     if(id!==3&&rig[id].mark&&list[i+5]>=rig[id].mark.y)continue
     pos[k]+=delta[j];pos[k+1]+=delta[j+1];pos[k+2]+=delta[j+2]
    }
   }
  }
 }
 return {patches,advance,mount,sample,reset,resize,fitFront,evalPatch,patchU,patchV,startLoads,capture,resolveLoads,pressureAt,cells,pelvic,
  seatThighs:null,
  get inlet(){return inlet},get shaft(){return shaft},get canalDepth(){return canalDepth},
  setInlet(v,r,depth=0){inlet=clamp(v,0,1);shaft=clamp(r,0,1);canalDepth=clamp(depth,0,1)}}
}
const bodyTissue=makeBodyTissue()

