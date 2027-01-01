// node tests/continuity.cjs --saddle
// Measure the welded panel and proximal leg triangles in the actual rig.
// Normal comparisons use adjacent faces, independent of camera and roll.
{
 const P=position.array,R=rest.array,V=THREE.Vector3
 const base=a.patient.scanned,U=a.patient.sections.regionAt
 const F=[],pairs=[],border=new Map(),opposing=[]
 let time=2010
 const point=(array,k)=>new V().fromArray(array,3*k)
 function setup(){
  const G=g.index.array
  for(let k=0;k<g.drawRange.count;k+=3){
   const tri=[G[k],G[k+1],G[k+2]]
   if(!tri.every(i=>i>=base&&U[i]>=3&&Math.abs(R[i*3])<=19&&R[i*3+1]>=253&&R[i*3+1]<=310))continue
   const j=F.length
   F.push(tri)
   for(let q=0;q<3;q++){
    const x=tri[q],y=tri[(q+1)%3]
    const key=Math.min(x,y)*1e6+Math.max(x,y)
    if(border.has(key))pairs.push([j,border.get(key),x,y])
    else border.set(key,j)
   }
  }
  assert(F.length>1800)
  const mirror=new Map()
  for(let i=base;i<a.patient.vertexCount;i++){
   const v=point(R,i)
   if(U[i]!==5&&U[i]!==6||Math.abs(v.x)>7||v.y<268||v.y>292)continue
   const key=[Math.abs(v.x),v.y,v.z].map(x=>x.toFixed(3)).join('/')
   if(U[i]===5)mirror.set(key,i)
   else if(mirror.has(key))opposing.push([mirror.get(key),i])
  }
  assert(opposing.length>90)
 }
 function measure(test){
  a.render(time+=117)
  if(!F.length)setup()
  const normals=[]
  let tiny=0,fold=0,sharp=0,low=1,hi=0,longest=0,small=Infinity,cross=0
  const D=trunk.upper
  const events=[]
  for(const tri of F){
   const [a,b,c]=tri
   const p=point(P,a),x=point(P,b).sub(p),y=point(P,c).sub(p)
   const u=point(R,a),m=point(R,b).sub(u),n=point(R,c).sub(u)
   longest=Math.max(longest,x.length(),y.length(),x.distanceTo(y))
   const normal=x.cross(y),area=normal.length(),ratio=area/m.cross(n).length()
   hi=Math.max(hi,ratio);small=Math.min(small,ratio)
   if(ratio<.1||area<.006)tiny++
   normals.push(normal.normalize())
  }
  for(const [left,right] of opposing){
   const delta=point(P,right).sub(point(P,left))
   const d=bodyVector(new V(),D,delta.x,delta.y,delta.z,true)
   if(d.x<0)cross++
  }
  for(const [i,j,x,y] of pairs){
   const dot=normals[i].dot(normals[j])
   if(dot<0)fold++
   if(dot<.71&&process.env.EDGES)events.push([dot.toFixed(3),x,y,...point(R,x).toArray().map(q=>q.toFixed(1))])
   if(dot<.5)sharp++
   low=Math.min(low,dot)
  }
  console.log(s.outfit,test,F.length,'edge',+longest.toFixed(2),'small',+small.toFixed(3),'big',+hi.toFixed(3),'dot',+low.toFixed(2),{tiny,fold,sharp,cross})
  if(events.length)console.log(events.sort((a,b)=>a[0]-b[0]).slice(0,7))
  assert(longest<4.3&&small>.18&&hi<3.6,'bad local stretch')
  assert(low>.45&&!tiny&&!fold&&!sharp&&!cross,'folded seam or crossing legs')
 }
 function switchOrder(){
  const original=s.outfit
  const shape=key=>{
   s.outfit=key;markRevision++;a.render(time+=17)
   return Float32Array.from(F.flatMap(([i])=>[P[3*i],P[3*i+1],P[3*i+2]]))
  }
  const a0=shape(original),b0=shape('tee.gym.none.none')
  shape('tee.denim.none.none')
  const b1=shape('tee.gym.none.none'),a1=shape(original)
  const peak=(old,next)=>old.reduce((m,v,i)=>Math.max(m,Math.abs(v-next[i])),0)
  const drift=Math.max(peak(a0,a1),peak(b0,b1))
  console.log('swap drift',drift)
  assert(drift<.01)
 }
 const step=n=>{while(n-->0)simulate()}
 const reset=()=>{
  grab=null;resetCarrier()
  for(const id of ids){delete rig[id];delete growing[id]}
  spine.head=vec(314,56);spine.neck=vec(314,111)
  markRevision++;rebuildRig();step(34)
 }
 for(const cut of (process.env.LOOK||'none underwear tank petal lemon biker classic gym denim').split(' ')){
  const layered=['classic','gym','denim'].includes(cut)
  const outfit=cut==='none'?'none':layered?layerKey('tee',cut,'none','biker'):
   layerKey('tee','none',cut==='tank'?'tank':'none',cut==='tank'?'none':cut)
  Object.assign(s,{outfit,motion:false,pain:0,health:100,mind:100,marks:[],loose:{},detail:true,footwear:barePair()})
  reset()
  measure('rest')
  if(!layered&&cut!=='tank'&&cut!=='none'){
   // Compare the centre of the lining to matching courses on both
   // sides. A uniform translation cannot fix the original notch.
   const row=[]
   for(let k=base*3;k<3*a.patient.vertexCount;k+=3){
    if(Math.abs(R[k+2]+2.4)<.2&&Math.abs(R[k+1]-280)<.55&&Math.abs(R[k])<1.5)
     row.push({x:R[k],y:P[k+1]})
   }
   const middle=row.find(p=>Math.abs(p.x)<.01)
   if(cut==='petal'||cut==='lemon')assert(middle.y>284.5,'central fabric falls short of the hem')
   const sides=row.filter(p=>Math.abs(p.x)>1.2)
   assert(middle&&sides.some(p=>p.x<0)&&sides.some(p=>p.x>0))
   for(const p of sides)assert(Math.abs(p.y-middle.y)<.16,'centre seam dips or protrudes')
  }
  const c=rig[5].main,edge=c.edges[0],n=edge.b
  grab={c,edge,n,k:1,roll:0,startX:n.x,startY:n.y,x:301,y:390,raise:0}
  step(49);measure('close')
  Object.assign(grab,{x:260,y:279,raise:112})
  step(62);measure('raised')
  if(cut==='none'||cut==='biker')switchOrder()
  Object.assign(grab,{x:184,y:315,raise:54})
  step(60);measure('abducted')
  reset()
  const d=trunk.upper,axis=new V(0,1,0)
  for(const angle of [Math.PI/2,Math.PI]){
   const q=new THREE.Quaternion().setFromAxisAngle(axis,Math.PI/2)
   const z0=d.z
   d.frame.q.setFromAxisAngle(axis,angle)
   d.z=65;refreshFrame(d)
   for(const id of ids)for(const n of rig[id].main.nodes){
    const v=new V(n.x-314-d.x,0,nodeHeight(id,n)-z0).applyQuaternion(q)
    n.x=n.px=314+d.x+v.x;n.lift+=v.z+d.z-nodeHeight(id,n)
   }
   measure(angle===Math.PI?'prone':'side')
  }
 }
}
