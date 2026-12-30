// Test sustained side contact, including the release from a moving grip.
// The gap is sampled on the final mesh in the two femurs' common frame.
{
 const V=THREE.Vector3,P=position.array,B=g.attributes.bindPoint.array
 const {sections,vertexCount}=a.patient
 const world=(id,i)=>{
  const n=rig[id].main.nodes[i]
  return new V(n.x,n.y,nodeHeight(id,n))
 }
 let time=2010,peak=0,checks=0
 const render=()=>a.render(time+=99)
 function sample(){
  const a=world(5,0),b=world(6,0),t=world(5,1).sub(a).add(world(6,1)).sub(b).normalize()
  const normal=b.clone().sub(a).projectOnPlane(t).normalize(),mid=a.lerp(b,.5),v=new V()
  const left=Array(26).fill(-Infinity),right=Array(26).fill(Infinity)
  for(let i=0;i<vertexCount;i++){
   const id=sections.regionAt[i]
   if((id!==5&&id!==6)||B[i*3+1]>358)continue
   v.fromArray(P,i*3).sub(mid)
   const x=v.dot(normal),row=Math.round(v.dot(t)*.5)
   if(row<10||row>25)continue
   if(id===5)left[row]=Math.max(left[row],x)
   else right[row]=Math.min(right[row],x)
  }
  return right.slice(10).map((x,j)=>x-left[j+10])
 }
 avatar=a
 Object.assign(s,{motion:true,pain:0,loose:{},detail:true,marks:[],footwear:barePair(),physicsSleep:false,softness:100})
 simulation.webBudget=18
 for(const [outfit,id,bed] of [['none.none.blush.petal',5,false],['underwear',6,false],['gym',5,true],['none.none.sun.lemon',6,true]]){
  grab=null;s.roomHidden={bed:!bed};s.outfit=outfit;a.ward.syncEquipment()
  resetCarrier()
  for(const i of ids){delete rig[i];delete growing[i]}
  spine.head=vec(314,56);spine.neck=vec(314,111)
  markRevision++;rebuildRig()
  for(let i=0;i<38;i++)simulate()
  render()
  const start=sample()
  const c=rig[id].main,edge=c.edges[0],n=edge.b
  grab={c,n,edge,k:1,x:n.x,y:n.y,startX:n.x,startY:n.y,spatial:true,height:n.lift||0,zero:n.lift||0,roll:0,raise:0}
  trackGrip(grab)
  for(let i=0;i<=34;i++){
   grab.x=grab.startX-side(id)*.43*i
   simulate()
  }
  render()
  const span=()=>world(5,1).distanceTo(world(6,1))
  const gap=sample(),before=span(),height=Math.abs(world(5,1).z-world(6,1).z)
  letGo(grab,false);grab=null;simulate()
  const jump=Math.abs(span()-before)
  for(let i=0;i<22;i++)simulate()
  render()
  const after=sample()
  console.log(outfit,'release',jump.toFixed(2),'rise',height.toFixed(2),'gaps',...[start,gap,after].map(row=>Math.min(...row).toFixed(3)))
  assert(height<2.6&&jump<2,'side contact kicked either knee')
  assert(Math.max(...start)>2,'resting legs stuck together')
  for(const row of [gap,after]){
   assert(Math.min(...row)>-.24,'medial overlap')
   assert(row.filter(x=>x<.5).length>=9,'persistent inner gap')
   peak=Math.max(peak,...row);checks+=row.length
  }
 }
 console.log(checks,'near-contact sections, max clearance',peak.toFixed(2))
}
