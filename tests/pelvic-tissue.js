// node tests/continuity.cjs --pelvic-tissue [--sweep] [--mobile-view] [--silicone-load]
// Material and collision tests confined to the pelvic ring and thigh roots.
{
 const V=THREE.Vector3,d=trunk.upper,T=bodyTissue,[left,right]=T.pelvic
 const B=g.attributes.bindPoint.array,R=rest.array,P=position.array
 const {scanned,vertexCount,sections,organs}=a.patient,reg=sections.regionAt
 const sweep=process.argv.includes('--sweep'),D=Math.PI/180
 Object.assign(s,{motion:true,marks:[],pain:0,loose:{},footwear:barePair(),softness:100,
  outfit:'none',detail:true,sectionOrgans:true,tights:0,physicsSleep:false,roomHidden:{bed:true}})
 if(process.argv.includes('--mobile-view'))simulation.webBudget=18
 a.ward.syncEquipment();grab=null;resetCarrier();markRevision++;rebuildRig(true)
 for(let i=0;i<24;i++)simulate()
 let tm=2200
 const render=()=>a.render(tm+=78)
 const set=(id,n,v)=>{
  n.px=n.x=v.x;n.py=n.y=v.y;n.lift=n.prevLift=v.z-bindHeight(id,n)
  n.z=n.liftV=n.vz=0
 }
 function leg(id,flex,spread,bend=.3*flex){
  const c=rig[id].main,n=c.nodes[0],v=bodyPoint(new V(),d,n.bx,n.by,bindHeight(id,n))
  set(id,n,v)
  for(const [i,e] of c.edges.entries()){
   const pitch=D*(i?bend:flex),yaw=D*spread*(i?.2:1)
   const axis=bodyVector(new V(),d,side(id)*Math.sin(yaw),Math.cos(yaw)*Math.cos(pitch),
    Math.cos(yaw)*Math.sin(pitch),false,278)
   set(id,e.b,v.addScaledVector(axis,e.len))
  }
 }
 function roll(angle,z=245){
  d.frame.q.setFromAxisAngle(new V(0,1,0),angle*D)
  d.z=z;refreshFrame(d)
  leg(5,0,0);leg(6,0,0)
 }
 const probe={},spot=new V(),direction=new V()
 function load(n,force=0,sign=1){
  while(n--){
   T.startLoads()
   if(force){
    bodyPoint(spot,d,314+5*sign,279,5)
    bodyVector(direction,d,0,1,0,false,279)
    const h={b:{a:spot,x:0,y:0,z:0,r:0},basis:0,x:direction.x,y:direction.y,z:direction.z,depth:force}
    T.capture(probe,h);h.depth=.09;T.capture(probe,h)
   }
   T.resolveLoads();T.advance()
   for(const p of T.pelvic){
    assert(p.load>=0&&p.load<=1&&p.offset.lengthSq()<1.6)
    assert(Number.isFinite(p.speed.lengthSq()+p.load+p.flex+p.spread))
   }
  }
 }
 roll(0);T.reset();load(60);render()
 const apply=T.mount(R,B,reg,scanned,vertexCount,null),buf=B.slice()
 const local=[]
 for(let i=scanned;i<vertexCount;i++){
  const k=3*i
  if((reg[i]===3||reg[i]===5||reg[i]===6)&&R[k+1]>241&&R[k+1]<296&&
     Math.abs(R[k])<35&&R[k+2]>-23)local.push(k)
 }
 function relief(){
  // Same shape block. Compare against a lined panel with identical
  // motion, so changes to the abdomen cannot mask a failed return.
  const field=fit=>{
   buf.set(B);apply(buf,false,fit)
   return Float32Array.from(local,k=>buf[k+1])
  }
  const bare=field(dressFit('none')),covered=field(dressFit('underwear'))
  return bare.map((v,j)=>v-covered[j])
 }
 const restShape=relief()
 s.tights=1
 assert(relief().every(x=>x===0),'surface details leaked through hosiery')
 s.tights=0
 assert(Math.max(...restShape)>.8&&Math.min(...restShape)>=0)
 // Compare the same pose at constant load. The centre stays welded,
 // the two sides take up the pressure, and release leaves no offset.
 const surface=fit=>{
  buf.set(B);apply(buf,false,dressFit(fit))
  return Float32Array.from(local,k=>buf[k])
 }
 const neutral=surface('none'),lined=surface('underwear')
 T.setInlet(.96,.96)
 const held=surface('none'),delta=held.map((v,j)=>v-neutral[j])
 assert(Math.max(...delta)>.6&&Math.min(...delta)<-.6,'missing bilateral contact')
 assert(surface('underwear').every((v,j)=>v===lined[j]),'contact displaced clothing')
 T.setInlet(0,0)
 assert(surface('none').every((v,j)=>v===neutral[j]),'unreleased pad')
 assert(relief().every((v,j)=>v===restShape[j]),'unreleased rim')
 load(1,6);const first=right.load
 load(25,6)
 assert(first>0&&first<right.load*.55&&right.load>.9&&left.load<.7)
 const compressed=relief()
 let flatten=0,rim=0
 for(let i=0;i<local.length;i++)if(R[local[i]]>0){
  flatten=Math.max(flatten,restShape[i]-compressed[i])
  rim=Math.max(rim,compressed[i]-restShape[i])
 }
 assert(flatten>.25&&rim>.055&&Math.min(...compressed)>=0,'lost relief or transverse return')
 // The viewer must still have an immutable neutral surface. In the
 // On the live rig only vertices below each attachment are free to move.
 roll(0,0);load(30,6)
 organs.ensure();organs.attach(a.patient.mesh,false);organs.update(tm+=55,0,false,true)
 const tracts=organs.parts.filter(p=>p.key==='uterus'||p.key==='bladder')
 assert.equal(tracts.length,2)
 for(const part of tracts){
  const src=part.geometry.attributes.position.array,dst=part.outlet.attributes.position.array
  let high=0,low=0,count=0,anchors=0,leftShift=0,rightShift=0
  for(let k=0;k<src.length;k+=3){
   const x=src[k]+part.center.x,y=src[k+1]+part.center.y
   const delta=Math.hypot(dst[k]-src[k],dst[k+1]-src[k+1],dst[k+2]-src[k+2])
   assert(Number.isFinite(delta))
   if(y<=249)high=Math.max(high,delta)
   if(y>=260){low=Math.max(low,delta);count++}
   if(y>=259&&Math.abs(x)>=13){assert.equal(delta,0);anchors++}
   if(y>=260&&x>4.2)rightShift=Math.max(rightShift,src[k+1]-dst[k+1])
   if(y>=260&&x< -4.2)leftShift=Math.max(leftShift,src[k+1]-dst[k+1])
  }
  assert(high===0&&count>100&&low>.15&&low<1.8,'unexpected pelvic attachment strain '+[part.key,high,low,count])
  if(part.key==='uterus')assert(anchors>12&&rightShift>1.3*leftShift&&leftShift>.01,
   'lost muscular attachments or one-sided response '+[anchors,leftShift,rightShift])
 }
 organs.update(tm+=55,0,{cage:2,pick:'',single:false},false)
 for(const p of tracts)assert.equal(p.mesh.geometry,p.geometry)
 load(62)
 assert(right.load<.0001&&left.load<.0001)
 let residual=0
 const released=relief()
 for(let i=0;i<local.length;i++)residual=Math.max(residual,Math.abs(restShape[i]-released[i]))
 assert(residual<.001,'permanent crease '+residual)
 for(const sign of [-1,1]){
  roll(sign*90);load(60)
  assert(right.offset.x*sign>.12&&left.offset.x*sign>.12,'side gravity in wrong frame')
  load(24,5,sign);assert((right.load-left.load)*sign>.38,'opposite thigh took the load')
 }
 s.motion=false
 for(const sign of [-1,1]){
  roll(sign*90);load(1)
  assert(left.speed.lengthSq()===0&&sign*left.offset.x>.14,'static gravity is missing')
  load(1,6,sign)
  assert(T.pelvic[+(sign>0)].load>.98,'static pressure is missing')
 }
 s.motion=true
 roll(180);load(56)
 assert(right.offset.z>.14&&right.load<.001)
 roll(180,wardFloorZ+22);load(40)
 assert(right.load>.09,'missing prone support')
 roll(180);load(58)
 assert(right.load<.0001,'support did not release')
 leg(5,0,-16);load(22)
 assert(left.pinch>.7&&right.pinch<.01)
 leg(5,18,36);load(42)
 assert(left.spread>.8&&left.pinch<.001&&right.spread===0)
 console.log('OK independent pads, outlet, gravity, support and release',{flatten,rim,residual})
 // Use adjacency to follow rotations. The test spans
 // both groins and their single welded midline across changing rolls.
 roll(180);T.reset();load(30);render()
 const I=g.index.array,edges=new Map(),triangles=[],pairs=[]
 const valid=i=>i>=scanned&&(reg[i]===3||reg[i]===5||reg[i]===6)&&Math.abs(R[i*3])<34&&
  R[i*3+1]>=241&&R[i*3+1]<302&&R[i*3+2]>-18
 const q=new V(),u=new V(),w=new V()
 function area(array,i,j,k,normal){
  q.fromArray(array,3*i)
  return normal.crossVectors(u.fromArray(array,3*j).sub(q),w.fromArray(array,3*k).sub(q)).length()
 }
 for(let j=0;j<g.drawRange.count;j+=3){
  const a=I[j],b=I[j+1],c=I[j+2]
  if(!valid(a)||!valid(b)||!valid(c))continue
  const n=new V()
  triangles.push([a,b,c,n,area(R,a,b,c,n)])
  for(let h=0;h<3;h++){
   const x=I[j+h],y=I[j+(h+1)%3],mate=edges.get(y*vertexCount+x)
   if(mate)pairs.push([mate,n])
   edges.set(x*vertexCount+y,n)
  }
 }
 assert(triangles.length>6500&&pairs.length>9600)
 let min=1,max=1,dot=1,longest=0,poses=0
 function check(id,spread,flex,force){
  if(process.argv.includes('--silicone-load'))T.setInlet(.96,.96)
  render()
  for(const [i,j,k,n,base] of triangles){
   const a=area(P,i,j,k,n)
   n.normalize()
   min=Math.min(min,a/base);max=Math.max(max,a/base)
   longest=Math.max(longest,u.length(),w.length(),u.distanceTo(w))
  }
  for(const [a,b] of pairs)dot=Math.min(dot,a.dot(b))
  assert(min>.12&&max<4.55&&dot>.5&&longest<5,
   'groin stretch or fold '+JSON.stringify({id,spread,flex,force,min,max,dot,longest}))
  poses++
 }
 for(const id of [5,6]){
  leg(11-id,0,0)
  for(const spread of sweep?[-20,-10,0,20,28,40]:[-20,0,28]){
   for(const flex of sweep?[-18,0,35,72,90,102,110,116,120,124,128]:[0,90,110,128]){
    leg(id,flex,spread);load(13)
    check(id,spread,flex,0)
    load(9,6,side(id));check(id,spread,flex,6)
   }
  }
 }
 // Equal and unequal hip flexion, then a sideways swing with both
 // shafts still parallel. Leave one lower leg extended throughout.
 for(const flex of sweep?[38,62,85,100,112,124,128]:[85,124]){
  for(const offset of sweep?[0,24,66,110]:[0,110]){
   for(const spread of sweep?[0,8,19,32,43]:[0,19,43]){
    for(const asym of [0,16]){
     leg(5,flex,spread-asym,.41*flex)
     leg(6,Math.max(-20,flex-offset),Math.min(47,spread+asym),0)
     const force=offset===0?5:0
     load(10,force);check([offset,asym],spread,flex,force)
    }
   }
  }
 }
 // Rasterize the two medial walls independently onto the sagittal
 // plane at half-unit intervals. A correctly wound triangle may
 // still pass through its mate. Include the thigh past the join.
 const medial=[],seen=new Int32Array(vertexCount),coords=new Float32Array(3*vertexCount)
 const width=160,map=new Float32Array(2*width*width),stride=width*width
 for(let j=0;j<g.drawRange.count;j+=3){
  const i=I[j],k=I[j+1],l=I[j+2],id=reg[i]
  if(id<5||id>6||id!==reg[k]||id!==reg[l]||B[3*i+1]<260||B[3*i+1]>366)continue
  medial.push([i,k,l])
 }
 let deepest=0,samples=0,sectionsChecked=0
 function separation(){
  map.fill(Infinity)
  const base=bodyPoint(new V(),d,314,278,0)
  const convert=i=>{
   if(seen[i]===poses)return
   seen[i]=poses
   q.fromArray(P,3*i).sub(base)
   bodyVector(q,d,q.x,q.y,q.z,true,278)
   coords[3*i]=q.x*side(reg[i])
   coords[3*i+1]=80+2*q.y
   coords[3*i+2]=64+2*q.z
  }
  for(const [i,j,k] of medial){
   convert(i);convert(j);convert(k)
   const a=3*i,b=3*j,c=3*k,x=coords[a],y=coords[a+1],z=coords[a+2]
   const left=Math.max(0,Math.ceil(Math.min(z,coords[b+2],coords[c+2])))
   const right=Math.min(width-1,Math.max(z,coords[b+2],coords[c+2]))
   const lo=Math.max(0,Math.ceil(Math.min(y,coords[b+1],coords[c+1])))
   const hi=Math.min(width-1,Math.max(y,coords[b+1],coords[c+1]))
   const off=(reg[i]-5)*stride
   const u=coords[b+1]-y,v=coords[b+2]-z,l=coords[c+1]-y,n=coords[c+2]-z,det=u*n-l*v
   if(Math.abs(det)<1e-8)continue
   for(let row=lo;row<=hi;row++)for(let col=left;col<=right;col++){
    const f=((row-y)*n-(col-z)*l)/det,t=((col-z)*u-(row-y)*v)/det
    if(f<0||t<0||f+t>1)continue
    const h=off+row*width+col
    map[h]=Math.min(map[h],x+f*(coords[b]-x)+t*(coords[c]-x))
   }
  }
  const before=samples
  for(let i=0;i<stride;i++){
   const gap=map[i]+map[i+stride]
   if(Number.isFinite(gap)){samples++;deepest=Math.max(deepest,-gap)}
  }
  assert(samples>before&&deepest<.02,'adductor overlap '+JSON.stringify({poses,deepest,samples}))
  sectionsChecked++
 }
 for(const flex of sweep?[45,65,85,100,112,122,128]:[65,112,128]){
  for(const offset of sweep?[0,12,24]:[0,24]){
   for(const asym of sweep?[0,8,16]:[0,16]){
    leg(5,flex,-asym,.41*flex);leg(6,flex-offset,asym,0)
    load(8);check([offset,asym],0,flex,0);separation()
   }
  }
 }
 // Exchange the leading leg. Continuously lower the other one
 // through the point where its direction diverges from the first.
 roll(0);T.reset()
 for(const id of [5,6])for(const flex of sweep?[112,120,128]:[128]){
  for(const swing of sweep?[0,10,16]:[16]){
   for(let b=105;b>=13;b-=sweep?4:8){
    leg(id,flex,-swing,flex*.41);leg(11-id,b,swing,0)
    load(3);check([id,b],swing,flex,0);separation()
   }
  }
 }
 if(sweep){
  for(const id of [5,6])for(const flex of [128,116,100,85]){
   for(const spread of [0,7,12,24,43])for(const b of [flex,flex-25,flex-66,41]){
    leg(id,flex,spread-13,flex*.41);leg(11-id,b,Math.min(spread+13,47),0)
    load(8);check([id,b],spread,flex,0)
   }
  }
  // Repeatable poses between grid points, including intermediate
  // rotations and asymmetric pressure at different tissue firmness.
  let seed=26891
  const rnd=()=>(seed=seed*16807%2147483647)/2147483647
  for(let i=0;i<620;i++){
   const flex=48+80*rnd(),other=-18+(flex+18)*rnd(),swing=16*(2*rnd()-1),spread=43*rnd()
   const angle=rnd()*360,id=i%2+5
   s.softness=45+110*rnd()
   roll(angle)
   leg(id,flex,Math.min(spread-swing,46),flex*.41)
   leg(11-id,other,Math.min(46,spread+swing),0)
   const force=rnd()*6
   load(9,force,side(id));check([id,i,angle,other,swing],spread,flex,force)
  }
 }
 assert(samples>10000)
 console.log('OK adductor and pelvis seam',{poses,triangles:triangles.length,min,max,dot,longest,sectionsChecked,samples,deepest})
}
