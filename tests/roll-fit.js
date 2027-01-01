// node tests/continuity.cjs --roll-fit
// Replay full turns including a wrist separation, refined edges and a
// change of both the lower and the upper material at the waistband.
{
 const V=THREE.Vector3,A=g.attributes,B=A.bindPoint,R=a.patient.sections.regionAt
 const pat=a.patient,d=trunk.upper
 Object.assign(s,{outfit:'underwear',motion:true,detail:true,pain:0,marks:[],footwear:barePair(),loose:{}})
 const tick=n=>{while(n--)simulate()}
 let time=2323
 const draw=()=>a.render(time+=121)
 const rebuild=()=>{markRevision++;rebuildRig();tick(4);draw()}
 function injury(id,y,i,side=1){
  let z=-Infinity,v
  for(let j=0;j<pat.vertexCount;j++)if(R[j]===id&&Math.abs(B.getY(j)-y)<3&&side*B.getZ(j)>z){v=j;z=side*B.getZ(j)}
  assert(v!==undefined)
  const x=B.getX(v)
  return {p:id,region:id,x,y,i,spatial:true,cloth:false,trace:[[x-2,y-5,z*side,.98],[x+2,y+6,z*side,.98]]}
 }

 const C=a.controls,P=A.position.array,F=pat.surfaceIndex,orig=A.rest.array
 const len=(arr,i,j)=>Math.sqrt((arr[i]-arr[j])**2+(arr[i+1]-arr[j+1])**2+(arr[i+2]-arr[j+2])**2)
 const num=n=>Number(n.toFixed(2))
 let sharp=0,checks=0,peak=0,ratio=0
 function measure(){
  const I=F.triangles
  for(let j=0;j<I.length;j+=3)for(let h=0;h<3;h++){
   const u=I[j+h],v=I[j+(h+1)%3],r=R[u]
   if(!r||r>3)continue
   const k=3*u,l=3*v,d=len(P,k,l),d0=len(orig,k,l)
   const stretch=d/Math.max(1.8,d0)
   assert(Number.isFinite(d+stretch))
   peak=Math.max(peak,d)
   if(d>16){
    ratio=Math.max(ratio,stretch)
    if(stretch>2){
     if(!sharp)console.log('long edge',u,v,r,R[v],num(d),num(d0))
     sharp++
    }
   }
   checks++
  }
 }
 tick(25);draw()
 const wounds=[injury(1,230,5),injury(2,213,2),injury(5,333,5,-1),injury(6,331,2,-1),injury(3,197,2,-1)]
 s.marks=wounds.slice()
 s.footwear[1].shoe='sneakers'
 s.footwear[0].sock='long'
 s.footwear[1].sock='short'
 s.marks.push({p:1,id:1,i:7,cut:true,...cutSite(1,263)})
 rebuild()
 C.reset(true);C.beginGrip({n:d,c:spine,world:new V(314+d.x,-d.frame.cy-d.y,d.z)},313,313,2)
 // Follow the loaded denim turn with two more turns on bare skin.
 // Keep the same grip so the opposite thigh can cross the midline.
 const looks=['underwear','gym','classic','sailor','gym-sailor','sailor-gym',
  'tunic.indigo.blush.petal','sailor.denim.tank.biker','none','none']
 for(const [j,key] of looks.entries()){
  s.outfit=key;rebuild()
  if(j>=3)measure()
  assert(C.flip(j%2))
  let i=0
  while(simulation.turnover.running){
   simulate()
   if(++i%3===0){draw();if(j>=3)measure()}
   assert(i<220)
  }
  tick(12);draw()
  if(j<3)continue
  measure()
  console.log(key,checks,'edges, max',num(peak),'long stretch',num(ratio),'outliers',sharp)
  assert(checks>1e5)
  assert.equal(sharp,0,key+' contains a stretched triangle')
  checks=peak=ratio=0
 }
}
