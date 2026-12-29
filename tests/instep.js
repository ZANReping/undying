// node tests/continuity.cjs --instep
// The virtual toe guide is oblique to the dorsum. Fit the lower silhouette
// of the actual triangles in the horizontal direction of the loaded tibia.
{
 const V=THREE.Vector3,B=g.attributes.bindPoint.array,P=position.array,N=normal.array
 const U=a.controls.postures,R=a.patient.sections.regionAt
 const p=new V(),q=new V(),r=new V(),n=new V()
 const fmt=x=>+x.toFixed(3)
 let t=1500
 const step=(draw=false)=>{simulate();if(draw)a.render(t+=50)}
 function reset(floor,shoe){
  U.release()
  Object.assign(s,{outfit:'gym',footwear:barePair(),marks:[],pain:0,motion:true,health:100,
   loose:{},roomHidden:{bed:floor}})
  for(const x of s.footwear)x.shoe=shoe
  markRevision++;a.ward.syncEquipment()
  for(const id of ids)delete rig[id]
  resetCarrier();rebuildRig(true);a.render(t+=60)
 }
 function line(a,b){
  let sx=0,sy=0,x2=0,xy=0,w=0
  for(let i=0;i<a.length;i++)if(a[i]<99&&i>=b[0]&&i<b[1]){
   const x=5*i
   sx+=x;sy+=a[i];xy+=x*a[i];x2+=x*x;w++
  }
  assert(w>=6)
  return Math.atan((w*xy-sx*sy)/(w*x2-sx*sx))*180/Math.PI
 }
 function inspect(id,shoe){
  const c=rig[id].main,e=c.edges[2],[,knee,ankle]=c.nodes
  const dir=new V(ankle.x-knee.x,ankle.y-knee.y,0).normalize()
  const I=g.index.array,low=Array(31).fill(999)
  let faces=0,flips=0,least=1
  const below=k=>{
   const x=P[k],y=P[k+1],z=P[k+2]
   const gap=z-(belowBed(x,y,z)?wardFloorZ:footBed(x,y))
   const h=16+Math.round(((x-ankle.x)*dir.x+(y-ankle.y)*dir.y)/5)
   if(h>=0&&h<low.length)low[h]=Math.min(low[h],gap)
  }
  for(let j=0;j<g.drawRange.count;j+=3){
   if(R[I[j]]!==id)continue
   const u=3*I[j],v=3*I[j+1],w=3*I[j+2],y=B[u+1]
   if(y<414)continue
   below(u);below(v);below(w)
   if(y<497||y>549)continue
   p.fromArray(P,u);q.fromArray(P,v);r.fromArray(P,w)
   n.set(N[u]+N[v]+N[w],N[u+1]+N[v+1]+N[w+1],N[u+2]+N[v+2]+N[w+2])
   const dot=n.normalize().dot(q.sub(p).cross(r.sub(p)).normalize())
   if(!(dot>0))flips++
   least=Math.min(least,dot);faces++
  }
  const da=line(low,[2,16]),db=line(low,[16,26])
  const dorsal=Math.min(...low.slice(17,23)),ball=Math.min(...low.slice(23,27)),toe=Math.min(...low.slice(27))
  let mismatch=0,pads=0
  const plane=a.patient.cuttingFrame(id,518)
  for(const g of simulation.groups)if(g.c===c)for(const v of g.points){
   if(v.arc?.m.by!==518||v.section?.delta!==0)continue
   pads++
   const expected=plane.o.clone().addScaledVector(plane.u,v.u).addScaledVector(plane.n,v.v)
   mismatch=Math.max(mismatch,expected.distanceTo(new V(v.x,-v.y,v.z)))
  }
  const label=[U.kind,id,shoe].join(' ')
  assert(faces>3000&&!flips&&least>.04,label+' ankle inversion')
  assert(pads>0&&mismatch<.13,label+' ankle probe drift '+mismatch)
  console.log(label,'shin/instep slope, low points, normals',...[da,db,dorsal,ball,toe,least].map(fmt))
  if(shoe==='none'){
   assert(Math.abs(da-db)<5&&Math.abs(db)<4,label+' instep not aligned')
   assert(Math.min(...low)> -1.6&&Math.max(dorsal,ball,toe)<2.5,label+' lost distributed support')
   assert(e.digits.some(row=>row.load>.5&&row[0].bend>.09),label+' toes resisted dorsal load')
  }else{
   shoeGap(id,label)
  }
 }
 function shoeGap(id,label){
  const {mesh}=a.patient.footwear.sides[id-5].shoe
  const {position,leather}=mesh.geometry.attributes
  let heel=Infinity,front=Infinity
  for(let i=0;i<position.count;i++){
   p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrix)
   const z=p.z-(belowBed(p.x,p.y,p.z)?wardFloorZ:footBed(p.x,p.y))
   if(leather.getY(i)*soleC+leather.getZ(i)*soleD<24)heel=Math.min(heel,z)
   else front=Math.min(front,z)
  }
  const min=Math.min(heel,front)
  assert(min> -1.75&&min<1.9,label+' shoe penetration / hover '+min)
  if(U.kind==='stand'){
   console.log(label,'heel and forefoot',fmt(heel),fmt(front))
   assert(Math.max(heel,front)<3,label+' rocked on one end of the shoe')
  }
 }
 for(const scene of ['bed','floor','sneakers','boots','heels']){
  const shoe=['bed','floor'].includes(scene)?'none':scene
  reset(scene==='floor',shoe)
  console.log('support',scene)
  for(const kind of shoe==='none'?['kneel','seiza']:['kneel','seiza','stand']){
   assert(U.start(kind))
   const h=U.active
   for(let j=0;j<h.steps+25;j++)step(j%11===0)
   const span=[Infinity,-Infinity,Infinity,-Infinity],old=[],frame=new V()
   let peak=0,rate=0,bad=0
   for(let j=0;j<60;j++){
    step(j%4===3)
    for(const id of [5,6]){
     const c=rig[id].main,e=c.edges[2]
     const z=nodeHeight(id,e.a),b=nodeHeight(id,e.b)
     span[0]=Math.min(span[0],z);span[1]=Math.max(span[1],z)
     span[2]=Math.min(span[2],b);span[3]=Math.max(span[3],b)
     frame.set(e.b.x,e.b.y,b)
     if(old[id])peak=Math.max(peak,frame.distanceTo(old[id]))
     old[id]=frame.clone()
     for(const r of e.digits)for(const v of r)rate=Math.max(rate,Math.abs(v.v))
     for(const n of c.nodes)if(!Number.isFinite(n.lift))bad++
    }
   }
   assert(peak<.69&&rate<.029&&!bad,'unstable ankle '+[peak,rate,...span])
   for(const id of [5,6]){
    if(kind==='stand')shoeGap(id,[kind,id,shoe].join(' '))
    else inspect(id,shoe)
   }
  }
 }

 // In one continuous stance switch from a single high heel to a
 // pair, then remove both shoes and put on two different lasts.
 reset(false,'none')
 for(const [left,right] of [['heels','none'],['heels','heels'],['none','none'],['boots','sneakers']]){
  s.footwear[0].shoe=left;s.footwear[1].shoe=right
  a.render(t+=50)
  if(right==='none'&&left==='heels')assert(U.start('stand'))
  const h=U.active,steps=h.tick?75:h.steps+44
  for(let i=0;i<steps;i++)step(i%9===3)
  a.render(t+=80)
  assert(h===U.active&&h.refitStep==null)
  for(const id of [5,6]){
   const slot=a.patient.footwear.sides[id-5]
   if(slot.shoe)shoeGap(id,'refit '+id+' '+slot.shoe.key)
   else{
    let low=Infinity
    for(let j=0;j<g.drawRange.count;j++){
     const i=g.index.array[j],k=3*i
     if(R[i]!==id||B[k+1]<520)continue
     low=Math.min(low,P[k+2]-footBed(P[k],P[k+1]))
    }
    assert(low> -1.5&&low<1.65,'bare foot lost support on refit '+low)
   }
  }
 }
 // A reduced knee limit must reduce the fold itself. A second
 // opposing motor can mask the error in one frame but makes an
 // unloaded foot oscillate. Change the range during the actual hold.
 reset(true,'none')
 for(const kind of ['seiza','duck']){
  s.mobility=75;s.softness=45
  assert(U.start(kind))
  const h=U.active
  for(let i=0;i<h.steps+42;i++)step(i%8===0)
  for(const span of [75,100]){
   s.mobility=span
   const previous=[],at=new V(),u=new V(),w=new V()
   let lo=180,hi=0,max=0
   for(let j=0;j<94;j++){
    step(j%6===3)
    if(j<54)continue
    for(const id of [5,6]){
     const c=rig[id].main,[root,knee,ankle,foot]=c.nodes
     const z=nodeHeight(id,knee)
     u.set(knee.x-root.x,knee.y-root.y,z-nodeHeight(id,root))
     w.set(ankle.x-knee.x,ankle.y-knee.y,nodeHeight(id,ankle)-z)
     const bend=u.angleTo(w)*180/Math.PI
     lo=Math.min(lo,bend);hi=Math.max(hi,bend)
     at.set(foot.x,foot.y,nodeHeight(id,foot))
     if(previous[id])max=Math.max(max,at.distanceTo(previous[id]))
     if(!previous[id])previous[id]=new V()
     previous[id].copy(at)
    }
   }
   console.log('range',span,kind,'knee',fmt(lo),fmt(hi),'foot step',fmt(max))
   assert(U.active===h&&h.progress===1,'pose cancelled on range change')
   assert(lo>(span===75?105:149)&&hi<(span===75?120:158),'knee outside selected travel')
   assert(max<.72,kind+' foot oscillation')
   if(kind==='seiza')for(const id of [5,6])inspect(id,'none')
  }
  // A mobility change during the grip preserves the active stance.
  grab={c:rig[5].main};U.advance()
  s.mobility=85;U.advance()
  assert(U.active===h&&!rig[5].main.guide&&rig[6].main.guide)
  grab=null
  for(let j=0;j<36;j++)step(j%9===0)
  assert(U.active===h&&rig[5].main.guide&&rig[6].main.guide)
  U.release()
 }
 s.mobility=s.softness=100

 // Check the free ankle in several orientations of its parent. The
 // local moment reverses on a roll, but its net work follows gravity.
 reset(false,'none')
 const carrier=trunk.upper
 for(const turn of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
  carrier.z=175;carrier.frame.q.setFromAxisAngle(new V(0,1,0),turn);refreshFrame(carrier)
  for(const id of [5,6]){
   const c=rig[id].main,[thigh,shin,e]=c.edges
   const down=new V(-Math.sin(thigh.rest),Math.cos(thigh.rest),0).applyQuaternion(carrier.frame.q)
   function drop(load){
    p.set(314,282,165)
    for(const [i,node] of c.nodes.entries()){
     if(i)p.addScaledVector(down,c.edges[i-1].len)
     node.x=p.x;node.y=p.y;node.z=0;node.lower=-200;node.lift=p.z-bindHeight(id,node)
    }
    e.anklePitch=e.ankleYaw=undefined;e.roll=0;c.axial=0
    e.foot.loads.fill(load)
    const start=nodeHeight(id,e.b)-nodeHeight(id,e.a)
    mountedAnkle(c,e,shin,false,true)
    return start+nodeHeight(id,e.a)-nodeHeight(id,e.b)
   }
   const free=drop(0),planted=drop(1)
   console.log(fmt(turn),id,fmt(free),fmt(planted))
   assert(free>.35&&planted>=0&&planted<free*.2,'incorrect ankle moment '+[turn,id,free,planted])
  }
 }
}
