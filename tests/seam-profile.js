// node tests/continuity.cjs --seam-profile
// Adjacent normals and the gap between femurs can both look fine even
// with a deep groove in the front panel. Sample the *visible* envelope
// of the final triangles from several directions in the pelvis frame.
{
 const V=THREE.Vector3,P=position.array,R=rest.array,base=a.patient.scanned
 const width=37,depth=new Float64Array(width*29),D=Math.PI/180
 let time=2200,checks=0
 function section(yaw,pitch,last){
  const d=trunk.upper,origin=bodyPoint(new V(),d,314,278,0)
  const c=Math.cos(D*yaw),u=Math.sin(D*yaw),b=Math.cos(D*pitch),v=Math.sin(D*pitch)
  const vertices=new Map(),I=g.index.array,top=(last-270)*2
  function project(i){
   if(vertices.has(i))return vertices.get(i)
   const k=3*i
   const r=bodyVector(new V(),d,P[k]-origin.x,P[k+1]-origin.y,P[k+2]-origin.z,true,278)
   const t=c*(r.z-18)-u*r.x
   const p=new V(18+2*(c*r.x+u*(r.z-18)),16+2*(b*r.y-v*t),v*r.y+b*t)
   vertices.set(i,p)
   return p
  }
  const inside=i=>i>=base&&Math.abs(R[3*i])<32&&R[3*i+1]>240&&R[3*i+1]<316
  depth.fill(-Infinity)
  for(let j=0;j<g.drawRange.count;j+=3){
   if(!inside(I[j])||!inside(I[j+1])||!inside(I[j+2]))continue
   const a=project(I[j]),m=project(I[j+1]),n=project(I[j+2])
   const x=m.x-a.x,y=m.y-a.y,s=n.x-a.x,t=n.y-a.y,det=x*t-y*s
   if(Math.abs(det)<1e-9)continue
   const left=Math.max(0,Math.ceil(Math.min(a.x,m.x,n.x))),right=Math.min(width-1,Math.floor(Math.max(a.x,m.x,n.x)))
   const low=Math.max(0,Math.ceil(Math.min(a.y,m.y,n.y))),high=Math.min(top,Math.floor(Math.max(a.y,m.y,n.y)))
   for(let h=low;h<=high;h++)for(let w=left;w<=right;w++){
    const f=((w-a.x)*t-(h-a.y)*s)/det,q=((h-a.y)*x-(w-a.x)*y)/det
    if(f< -1e-6||q< -1e-6||f+q>1.000001)continue
    const k=h*width+w
    depth[k]=Math.max(depth[k],a.z+f*(m.z-a.z)+q*(n.z-a.z))
   }
  }
  let peak=0
  for(let y=0;y<=top;y++)for(let x=8;x<width-8;x++){
   const k=y*width+x
   const sag=(depth[k-8]+depth[k+8])*.5-depth[k]
   assert(Number.isFinite(sag),'hole in the shared cloth panel')
   peak=Math.max(peak,sag);checks++
  }
  return peak
 }
 function sample(name,crossed=false){
  a.render(time+=89)
  const front=section(0,0,284)
  const side=Math.max(section(-18,0,284),section(18,0,284))
  const tilt=Math.max(section(-24,-12,281.5),section(24,-12,281.5))
  console.log(s.outfit,name,'sag',...[front,side,tilt].map(v=>v.toFixed(2)))
  assert(front<(crossed?3:2)&&side<(crossed?4:2.3)&&tilt<(crossed?2.6:1.8),'seam recedes between the legs')
 }
 const step=n=>{while(n-->0)simulate()}
 for(const [outfit,id,bed] of [['none.none.blush.petal',5,false],['none.none.sun.lemon',6,true]]){
  Object.assign(s,{outfit,marks:[],roomHidden:{bed:!bed},footwear:barePair(),motion:true,softness:100,physicsSleep:false,pain:0,health:100,mind:100,loose:{},detail:true})
  a.ward.syncEquipment();grab=null;resetCarrier()
  for(const k of ids){delete rig[k];delete growing[k]}
  spine.head=vec(314,56);spine.neck=vec(314,111)
  markRevision++;rebuildRig(true);step(42);sample('rest')
  const c=rig[id].main,edge=c.edges[0],n=edge.b
  grab={c,n,edge,k:1,x:n.x,y:n.y,startX:n.x,startY:n.y,spatial:true,height:n.lift||0,zero:n.lift||0,roll:0,raise:0}
  trackGrip(grab)
  function move(x,y,h,count){
   const {x:ax,y:ay,height:ah}=grab
   for(let j=1;j<=count;j++){
    grab.x=lerp(ax,314+side(id)*x,j/count);grab.y=lerp(ay,y,j/count)
    grab.height=lerp(ah,grab.zero+h,j/count);simulate()
   }
  }
  move(12,390,0,35);sample('close')
  move(-1,390,0,25);sample('press')
  move(-5,385,11,15);sample('offset')
  move(-12,377,31,25);sample('cross',true)
  letGo(grab,false);grab=null;step(45);sample('release',true)
 }
 console.log('OK',checks,'front-panel depth comparisons')
}
