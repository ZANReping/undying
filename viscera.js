// Artist-scale material parameters for this character. None of these
// values are clinical constants. Entries stay attached to anatomical keys.
//                yield squash drag  elastic recovery surface  gloss grain
const organResponse={
 heart:          [.31,.090,.75,.247,'muscle',  .115, 1.14],
 rightLung:      [.82,.227,.66,.098,'lung',    .091, 1.32],
 leftLung:       [.82,.227,.66,.098,'lung',    .091, 1.32],
 airway:         [.19,.053,.69,.314,'ring',    .057,  .78],
 arteries:       [.43,.096,.66,.227,'vessel',  .134,  .86],
 veins:          [.62,.156,.62,.161,'vessel',  .145,  .72],
 esophagus:      [.68,.123,.65,.161,'hollow',  .148,  .81],
 diaphragm:      [.57,.095,.71,.249,'muscle',  .072,  .91],
 liver:          [.46,.128,.73,.126,'capsule', .141, 1.18],
 gall:           [.64,.173,.66,.191,'sac',     .165,  .84],
 stomach:        [.88,.201,.62,.129,'sac',     .154,  .91],
 spleen:         [.52,.136,.72,.160,'capsule', .131,  .86],
 pancreas:       [.48,.107,.68,.170,'gland',   .088, 1.47],
 rightKidney:    [.29,.081,.74,.225,'capsule', .144,  .94],
 leftKidney:     [.29,.081,.74,.225,'capsule', .144,  .94],
 bowel:          [.97,.193,.60,.078,'hollow',  .164,  .94],
 colon:          [.81,.161,.65,.113,'hollow',  .145, 1.09],
 bladder:        [.79,.203,.66,.169,'sac',     .152,  .77],
 ribs:           [  0,   0,  1,   0,'bone',    .043,  .93],
 spine:          [  0,   0,  1,   0,'bone',    .039, 1.15],
 pelvis:         [  0,   0,  1,   0,'bone',    .041, 1.16],
 sacrum:         [  0,   0,  1,   0,'bone',    .038, 1.12],
 uterus:         [.62,.135,.68,.201,'muscle',  .127,  .89],
 rightOvary:     [.47,.126,.73,.185,'gland',   .148,  .64],
 leftOvary:      [.47,.126,.73,.185,'gland',   .148,  .64],
 rectum:         [.85,.186,.64,.113,'hollow',  .154, 1.03]
}
function visceralSoftness(){return clamp((s.softness??100)*.01,.45,1.55)}
function prepareViscera(T,part){
 const geo=part.geometry,attr=geo.attributes
 const [give,squash,drag,recoil,finish,gloss,grain]=organResponse[part.key]
 const family=['bone','ring','vessel','capsule','gland','lung','muscle','sac','hollow'].indexOf(finish)
 const surface=part.response={give,squash,drag,recoil,finish,gloss,grain,family}
 // Local material coordinates never change during a pull, pulse or
 // compression. This also keeps old marks fixed to the same tissue.
 const home=attr.position.array
 geo.setAttribute('tissueHome',attr.position)
 const p=new Float32Array(home.length)
 const w=part.wall
 if(w){
  const {first,rings,sides,length}=w
  w.axis=new Float32Array(rings*3);w.radius=new Float32Array(rings)
  for(let i=0;i<rings;i++){
   const k=i*3,begin=(first+i*sides)*3
   let x=0,y=0,z=0,rad=0
   for(let u=0,j=begin;u<sides;u++,j+=3){
    x+=home[j];y+=home[j+1];z+=home[j+2]
   }
   w.axis[k]=x/=sides;w.axis[k+1]=y/=sides;w.axis[k+2]=z/=sides
   for(let u=0,j=begin;u<sides;u++,j+=3){
    const angle=u*2*Math.PI/sides
    rad+=Math.hypot(x-home[j],y-home[j+1],z-home[j+2])
    p[j]=Math.cos(angle);p[j+1]=Math.sin(angle);p[j+2]=i*length/(rings-1)
   }
   w.radius[i]=rad/sides
  }
  const end=first+rings*sides
  for(let i=0;i<w.lip;i++)for(let j=0;j<sides;j++){
   const u=3*(first-(i+1)*sides+j),v=3*(end+i*sides+j)
   p[u]=p[v]=p[3*(first+j)];p[u+1]=p[v+1]=p[3*(first+j)+1]
   p[v+2]=length
  }
  p[3*(end+w.lip*sides)+2]=length
 }
 geo.setAttribute('wallSpace',new T.BufferAttribute(p,3))
 // Large-scale colours are baked per vertex so external glTF viewers
 // still show individual lobules, muscle bands and taeniae.
 const base=attr.color.array,{sin,cos}=Math
 for(let k=0;k<home.length;k+=3){
  const x=home[k],y=home[k+1],z=home[k+2]
  const warm=sin(x*.57+y*.72+sin(z*.47))+cos(z*.81-x*.44+cos(.63*y))
  const stripe=w?cos(.93*p[k+2]+p[k+1]*1.82):sin(.57*y+.34*x-.2*z)
  const amount=(family===0?.4:1)*(.036*warm+.028*stripe)
  const crease=family===5?.048*sin(3.86*x+2.46*z+y)*cos(y*2.02-x*.95):0
  const band=part.key==='colon'?Math.pow(.5+.5*cos(3*Math.atan2(p[k+1],p[k])+.34*sin(p[k+2]/w.length*32)),7):0
  base[k]   *=1+amount+crease+.065*band
  base[k+1] *=1+1.35*amount+crease+.164*band
  base[k+2] *=1+amount*.7+crease+.11*band
 }
 return surface
}
// Only mutable position and normal data are copied. The index, rest
// chart and colours are shared. Ray queries refit on position.version.
function makeVisceralSkin(T,part){
 const g=part.geometry,a=new T.BufferGeometry()
 a.setIndex(g.index)
 for(const [key,incoming] of Object.entries(g.attributes)){
  const dynamic=key==='position'||key==='normal'
  a.setAttribute(key,dynamic?incoming.clone().setUsage(T.DynamicDrawUsage):incoming)
 }
 a.boundingBox=g.boundingBox.clone();a.boundingSphere=g.boundingSphere.clone()
 return a
}
// All rings share seam vertices. Refit the visible surface and its pick
// bounds once per changed frame, independently of physics substeps.
function finishVisceralSkin(geo,bounds=true){
 // Indexed, ungrouped, closed surfaces. Accumulate area-weighted normals
 // directly into the reusable buffer, folding the bounds into the final
 // pass. A tiny grip must not allocate objects for every triangle.
 const {position,normal}=geo.attributes,p=position.array,n=normal.array,f=geo.index.array
 const count=Math.min(f.length,geo.drawRange.count)
 n.fill(0)
 for(let i=0;i<count;i+=3){
  const a=f[i]*3,b=f[i+1]*3,c=f[i+2]*3
  const u=p[b]-p[a],v=p[b+1]-p[a+1],w=p[b+2]-p[a+2]
  const r=p[c]-p[a],s=p[c+1]-p[a+1],t=p[c+2]-p[a+2]
  const x=v*t-w*s,y=w*r-u*t,z=u*s-v*r
  n[a]+=x;n[b]+=x;n[c]+=x
  n[a+1]+=y;n[b+1]+=y;n[c+1]+=y
  n[a+2]+=z;n[b+2]+=z;n[c+2]+=z
 }
 let x=Infinity,y=x,z=x,X=-x,Y=X,Z=X
 for(let i=0;i<p.length;i+=3){
  const inv=1/Math.sqrt(n[i]*n[i]+n[i+1]*n[i+1]+n[i+2]*n[i+2]||1)
  n[i]*=inv;n[i+1]*=inv;n[i+2]*=inv
  if(!bounds)continue
  if(p[i]<x)x=p[i];if(p[i]>X)X=p[i]
  if(p[i+1]<y)y=p[i+1];if(p[i+1]>Y)Y=p[i+1]
  if(p[i+2]<z)z=p[i+2];if(p[i+2]>Z)Z=p[i+2]
 }
 if(bounds){
  geo.boundingBox.min.set(x,y,z);geo.boundingBox.max.set(X,Y,Z)
  geo.boundingBox.getBoundingSphere(geo.boundingSphere)
 }
 position.needsUpdate=normal.needsUpdate=true
}
// The rigid hull supports the centre of mass. A soft belly, vessel tip
// or thick fold can still sag below that hull. Compress only the bottom
// band against the actual plane. The mapping is monotone with a unit
// derivative at its upper boundary, so it cannot invert or flatten an
// entire row of triangles. H is world height, D is local world-up.
function fitVisceralContact(p,plane,hx,hy,hz,dx,dy,dz){
 let low=Infinity
 for(let j=0;j<p.length;j+=3){
  const h=p[j]*hx+p[j+1]*hy+p[j+2]*hz
  if(h<low)low=h
 }
 const depth=plane-low
 if(depth<1e-6)return false
 const band=depth*2.73+.3,ceiling=low+band,k=depth/(band*band)
 for(let j=0;j<p.length;j+=3){
  const gap=ceiling-(p[j]*hx+p[j+1]*hy+p[j+2]*hz)
  if(gap<=0)continue
  const raise=k*gap*gap
  p[j]+=dx*raise;p[j+1]+=dy*raise;p[j+2]+=dz*raise
 }
 return true
}
function visceralContact(T,position,face,point){
 if(!face)return null
 const v=()=>new T.Vector3(),{a,b,c}=face
 if(![a,b,c].every(i=>Number.isInteger(i)&&i>=0&&i<position.count))return null
 const p=T.Triangle.getBarycoord(point,v().fromBufferAttribute(position,a),v().fromBufferAttribute(position,b),
  v().fromBufferAttribute(position,c),v())
 if(!p||p.x<-.01||p.y<-.01||p.z<-.01)return null
 return {a,b,c,w:p}
}
function sampleVisceralContact(pos,hit,out){
 const {a,b,c,w}=hit,A=3*a,B=3*b,C=3*c
 return out.set(pos[A]*w.x+pos[B]*w.y+pos[C]*w.z,
  pos[A+1]*w.x+pos[B+1]*w.y+pos[C+1]*w.z,pos[A+2]*w.x+pos[B+2]*w.y+pos[C+2]*w.z)
}


// A suspended solid has an inertial core, a local dent at the jaws, and
// an elastic field measured from the grabbed point. A rigid transformation
// transports the overall momentum; this field carries only relative motion.
function makeVisceralSpring(T,a){
 const {mesh,extent,part}=a,{give,recoil,finish}=part.response
 const V=T.Vector3,geo=mesh.geometry,pos=geo.attributes.position.array
 const rest=geo.attributes.tissueHome.array,weight=new Float32Array(rest.length/3)
 const force=new V(),lag=new V(),speed=new V(),tip=new V(),vertical=new V()
 const local=new V(),normal=new V(),inv=new T.Quaternion()
 const span=clamp(extent.length()*.612,3.9,19.2)
 const maximum=Math.min(8.2,span*.39)*give
 let awake=false,previous=-1,forced=true,backup,held=false,precise=false
 let pressing=false,canalVersion,expanded
 const shell=extent.length()*1.47
 function begin(h,face,fine){
  // Only one snapshot per pickup. Aborting a re-grip restores the exact
  // pre-existing spring as well as the rigid velocity and sleeping flag.
  held=true
  if(h.free)backup={lag:lag.clone(),speed:speed.clone(),tip:tip.clone(),weight:weight.slice(),
   awake,precise}
  else{lag.setScalar(0);speed.setScalar(0);awake=false}
  precise=!!fine
  if(!h.sling)return
  tip.copy(h.sling.grip)
  const hit=visceralContact(T,geo.attributes.position,face,tip)
  if(hit){
   sampleVisceralContact(rest,hit,tip)
   // Previously compressed tissue relaxes as we lift. Keep the same
   // triangle at the cursor even when re-picking during recoil.
   const {grip,arm}=h.sling
   grip.copy(tip);arm.copy(a.center).sub(grip).multiply(a.baseScale)
   h.sling.startLen=arm.length()
  }
  const radius=span*(fine?.49:.83)
  for(let j=0,k=0;j<weight.length;j++,k+=3){
   const x=rest[k]-tip.x,y=rest[k+1]-tip.y,z=rest[k+2]-tip.z
   const u=(x*x+y*y+z*z)/(radius*radius)
   weight[j]=1-1/(1+u*1.65)
  }
  // Barycentric pin. A real triangle, including all its corners, stays
  // on the jaws while neighbouring vertices can stretch independently.
  if(hit)weight[hit.a]=weight[hit.b]=weight[hit.c]=0
  h.skinPin=hit
  forced=true
 }
 function step(h){
  const k=visceralSoftness()
  force.setScalar(0)
  if(h?.sling&&h.a.active){
   const s=h.sling,d=footSoft(h.free?.004:.012,h.free?.36:.93,h.level)
   force.set(-s.filtered.x*.365,-s.filtered.y*.365,-.94-.19*s.filtered.z)
   force.clampLength(0,1.56)
   force.multiplyScalar(maximum*(precise?1.11:.96)*(d*.82+.53*Math.sin(Math.PI*d))*(.21+.79*k))
  }else if(!awake)return
  const stiffness=recoil/Math.sqrt(k)
  speed.addScaledVector(force,stiffness).addScaledVector(lag,-stiffness)
  speed.multiplyScalar(Math.exp(-1.39*Math.sqrt(stiffness))).clampLength(0,maximum*.46)
  lag.add(speed).clampLength(0,maximum*1.81)
  awake=lag.lengthSq()+speed.lengthSq()>.000009
  if(!awake){lag.setScalar(0);speed.setScalar(0)}
  forced=true
 }
 function update(h){
  // Near a bed edge, retain the individual support samples so one
  // side can hang over the edge instead of finding an infinite bed.
  const p=a.p,floor=a.bench?0:p.z>-91&&overEdge(p.x,p.y)<-shell?mattressZ:wardFloorZ
  const z0=floor-p.z,near=z0>-shell
  const pulse=a.pulse||0
  const load=part.canal?.load
  const live=load?.loose&&(load.profile||load.moving)?load:null
  if(!forced&&previous===a.compression&&!awake&&!pressing&&!near&&!a.flexing&&canalVersion===live?.version)return
  if(live&&canalVersion!==live.version){
   expanded??=rest.slice()
   expanded.set(rest)
   distendCanal(part,expanded,live.depth,live.radius,0,live)
  }
  canalVersion=live?.version
  const reference=live?expanded:rest
  pressing=false;previous=a.compression;forced=false
  inv.copy(mesh.quaternion).invert()
  local.copy(lag).applyQuaternion(inv).divide(mesh.scale)
  const level=local.length(),axis=normal.copy(local).normalize()
  // Narrow along a suspended column to redistribute volume. A squeezed
  // sac spreads more than a dense gland and recovers at its own rate.
  const neck=Math.min(.205,.43*level/span)
  const pressure=a.compression*(finish==='lung'?1.14:finish==='capsule'?.73:.94)
  vertical.set(0,0,1).applyQuaternion(inv)
  const height=Math.max(1,Math.abs(vertical.x)*extent.x+Math.abs(vertical.y)*extent.y+Math.abs(vertical.z)*extent.z)
  const flatten=pressure*.84
  const {x:u,y:v,z:w}=vertical
  const {x:l,y:m,z:n}=axis
  const ax=a.center.x,ay=a.center.y,az=a.center.z
  for(let i=0,j=0;i<pos.length;i+=3,j++){
   const rx=reference[i]-tip.x,ry=reference[i+1]-tip.y,rz=reference[i+2]-tip.z
   const dist=rx*l+ry*m+rz*n
   const f=weight[j],b=neck*f*(1-.68*f)
   let x=reference[i]+local.x*f-(rx-l*dist)*b
   let y=reference[i+1]+local.y*f-(ry-m*dist)*b
   let z=reference[i+2]+local.z*f-(rz-n*dist)*b
   if(flatten>.00001){
    const H=(x-ax)*u+(y-ay)*v+(z-az)*w
    const r=clamp(.39-H/height,0,1)
    const belly=flatten*r*r*(1.39-.76*r)*(held?f:1)
    // Keep the lowest contour on the support and let the sides spread.
    x+=belly*(x-ax-u*H);y+=belly*(y-ay-v*H);z+=belly*(z-az-w*H)
   }
   if(pulse){
    // Short relaxation of free tissue. Shift volume parallel to the
    // contact plane before fitting the support and recomputing normals.
    const du=x-ax,dv=y-ay,dw=z-az,H=du*u+dv*v+dw*w
    const lift=1/((1+pulse)*(1+pulse))-1
    const d=H*(lift-pulse)+lift*height*.65
    x+=du*pulse+u*d;y+=dv*pulse+v*d;z+=dw*pulse+w*d
   }
   pos[i]=x;pos[i+1]=y;pos[i+2]=z
  }
  if(near){
   const {x,y,z}=mesh.scale,hz=1-a.compression
   pressing=fitVisceralContact(pos,z0,u*x*hz,v*y*hz,w*z*hz,u/(x*hz),v/(y*hz),w/(z*hz))
   // Resolve a pull against the table using the final material point.
   if(pressing&&h?.skinPin&&h.sling?.offset){
    const {offset,anchor}=h.sling,r=1+a.compression*.36
    const d=sampleVisceralContact(pos,h.skinPin,local).multiply(mesh.scale).applyQuaternion(mesh.quaternion)
    offset.set(d.x*r,d.y*r,d.z*hz).add(p).sub(anchor)
    offset.y=-offset.y
   }
  }
  finishVisceralSkin(geo)
 }
 function release(ok){
  held=false;forced=true
  if(!ok){
   if(backup){
    lag.copy(backup.lag);speed.copy(backup.speed);tip.copy(backup.tip)
    weight.set(backup.weight);awake=backup.awake;precise=backup.precise
   }else{lag.setScalar(0);speed.setScalar(0);awake=false}
  }
  backup=null
 }
 function reset(){
  held=awake=pressing=false;forced=true;previous=-1
  lag.setScalar(0);speed.setScalar(0);backup=null
  pos.set(rest);weight.fill(0);tip.setScalar(0);force.setScalar(0)
 }
 return {begin,step,update,release,reset,get displacement(){return lag.length()},get awake(){return awake}}
}


// Four overlapping contraction phases, evaluated in arc length. A quiet
// wave progresses down the attached wall; the bounds and material chart
// stay fixed. The detached cord then takes over the same indexed surface.
// The desktop export uses exactly these four fields as glTF morphs.
function makeVisceralWave(T,part){
 const {first,sides,rings,axis,length}=part.wall,small=part.key==='bowel'
 const geometry=makeVisceralSkin(T,part),{position:p,normal:n}=geometry.attributes
 const position=part.geometry.attributes.position.array,normal=part.geometry.attributes.normal.array
 const targets=[],weights=[0,0,0,0]
 const rate=small?4:2
 for(let k=0;k<4;k++){
  p.array.set(position)
  const phase=k*.5*Math.PI
  for(let i=0;i<rings;i++){
   const u=i/(rings-1),t=u*length,j=i*3
   const fade=footSoft(0,6,Math.min(t,length-t))
   const angle=t*(small?.183:.223)+.48*Math.sin(.023*t)+.4-phase
   const a=.5+.5*Math.cos(angle)
   const gain=fade*((small?.033:.024)-(small?.172:.127)*a*a)
   const shift=fade*(small?.24:.15)*Math.sin(angle)
   const before=Math.max(0,j-3),after=Math.min(3*rings-3,j+3)
   for(let h=(first+i*sides)*3;h<(first+(i+1)*sides)*3;h+=3){
    for(let c=0;c<3;c++)p.array[h+c]+=gain*(position[h+c]-axis[j+c])+shift*(axis[after+c]-axis[before+c])
   }
  }
  geometry.computeVertexNormals()
  const dp=p.array.slice(),dn=n.array.slice()
  for(let i=0;i<dp.length;i++){dp[i]-=position[i];dn[i]-=normal[i]}
  targets.push({dp,dn})
 }
 p.array.set(position);n.array.set(normal)
 geometry.boundingBox.expandByScalar(.55);geometry.boundingSphere.radius+=.55
 let last=-1,amplitude=0
 function pose(t,level){
  if(!level&&!amplitude||t===last&&amplitude===level)return
  last=t;amplitude=level
  const phase=(t/15000*rate+.21)*4,index=Math.floor(phase),q=phase-index,s=1-q
  // Periodic cubic B-spline. All weights are positive and add to one,
  // even in players that clamp negative morph influences.
  weights[(index+3)&3]=level*s*s*s/6
  weights[index&3]=level*(4+q*q*(3*q-6))/6
  weights[(index+1)&3]=level*(4+s*s*(3*s-6))/6
  weights[(index+2)&3]=level*q*q*q/6
  const [A,B,C,D]=targets,[u,v,w,z]=weights
  const x=p.array,y=n.array
  for(let i=0;i<x.length;i++){
   x[i]=position[i]+u*A.dp[i]+v*B.dp[i]+w*C.dp[i]+z*D.dp[i]
   y[i]=normal[i]+u*A.dn[i]+v*B.dn[i]+w*C.dn[i]+z*D.dn[i]
  }
  p.needsUpdate=n.needsUpdate=true
 }
 return {pose,geometry,targets,weights,rate}
}
