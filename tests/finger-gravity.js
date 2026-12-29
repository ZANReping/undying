// node tests/continuity.cjs --finger-gravity
// Prescribe the parent bones, leaving all finger and thumb springs live.
// Read the collision points from the same curved tracks as the skin.
{
 Object.assign(s,{outfit:'gym',pain:0,motion:true,detail:true})
 for(let i=0;i<50;i++)simulate()
 const measurements=[]
 for(const id of [1,2]){
  const c=rig[id].main,e=c.edges.at(-1)
  const rest=()=>{
   e.live=false
   stepDigits(c,e)
  }
  const settle=(frames=65)=>{for(let t=0;t<frames;t++)rest()}
  function pose(z,angle){
   for(const n of [e.a,e.b]){
    n.x=314+side(id)*74;n.y=n.by
    n.z=0;n.lift=z-bindHeight(id,n)
   }
   e.roll=0;e.mount=angle
  }
  function height(p){
   return nodeHeight(id,e.a)+p.u*Math.sin(e.mount)+p.v*Math.cos(e.mount)
  }
  const drop=()=>e.contacts.map(row=>height(row.root)-height(row.at(-1)))
  const bend=()=>e.digits.map(row=>row.reduce((sum,p)=>sum+p.bend,0))
  pose(105,0);settle()
  const natural=drop(),angles=bend()
  assert(angles[3]>angles[0]+.12&&natural[1]>15&&natural[4]>2)
  for(const angle of [Math.PI/2,Math.PI,-Math.PI/2]){
   pose(105,angle);settle()
   const gap=drop()
   assert(gap.every(x=>x>.4),'upward joint '+[id,angle,gap])
   measurements.push(gap[1])
  }
  pose(105,0);settle()
  let high=0,low=0
  for(let i=0;i<23;i++){
   if(i<5)for(const n of [e.a,e.b])n.lift+=.9*i
   rest()
   const change=drop()[1]-natural[1]
   high=Math.max(high,change);low=Math.min(low,change)
  }
  assert(high>1&&low<-.35,'missing rebound '+[high,low])
  e.fingers.fill(.88);settle()
  assert(bend().every((b,i)=>b>angles[i]+.3))
  e.fingers.fill(.09);settle()
  assert(drop().every((z,i)=>Math.abs(z-natural[i])<.12),'did not relax after release')
  for(const angle of [0,Math.PI]){
   pose(-16,angle);settle()
   let gap=Infinity
   for(const span of e.palm.spans)if(span.kind==='digit'){
    gap=Math.min(gap,height(span.a)-mattressZ-span.r,height(span.b)-mattressZ-span.r)
   }
   assert(gap>-.75,'mattress contact '+[id,angle,gap])
  }
 }
 console.log('OK both palms, side / inverted / side drops',measurements.map(v=>+v.toFixed(2)), 'inertia, release and support')
}
