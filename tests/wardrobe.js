// Run with node tests/continuity.cjs --wardrobe. Verify the actual index
// sets, not only the names in the selector.
{
 const P=position.array,N=normal.array,B=g.attributes.bindPoint.array,R=rest.array
 const n=a.patient.vertexCount,base=a.patient.scanned,region=a.patient.sections.regionAt
 const offsets=new Map(),welded=new Uint32Array(n)
 for(let i=0;i<n;i++){
  const k=3*i,key=(a.patient.locks.field[i]>0?'hair/':'skin/')+R[k]+'/'+R[k+1]+'/'+R[k+2]
  if(!offsets.has(key))offsets.set(key,i)
  welded[i]=offsets.get(key)
 }
 const topologies=new Map()
 function topology(fit){
  const G=g.index.array,K=g.drawRange.count,edges=new Map()
  assert(K>500000&&K<=G.length&&K%3===0)
  const has={originalAbove:false,originalBelow:false,madeAbove:false,madeBelow:false}
  for(let j=0;j<K;j++){
   const i=G[j],h=G[j%3===2?j-2:j+1]
   assert(i<n&&h<n)
   const v=welded[i],b=welded[h],key=Math.min(v,b)*n+Math.max(v,b)
   edges.set(key,(edges.get(key)||0)+1)
   if(i!==v)for(let q=0;q<3;q++)assert(Math.abs(P[3*i+q]-P[3*v+q])<.0003,'split UV at '+i)
   if(region[i]!==3)continue
   if(B[3*i+1]<160)has[i<base?'originalAbove':'madeAbove']=true
   if(B[3*i+1]>239)has[i<base?'originalBelow':'madeBelow']=true
  }
  assert.equal(has.originalAbove,fit.blouse);assert.equal(has.madeAbove,!fit.blouse)
  assert.equal(has.originalBelow,fit.skirt);assert.equal(has.madeBelow,!fit.skirt)
  for(const [edge,count] of edges)if(count===1){
   const locks=a.patient.locks.field
   assert(locks[Math.floor(edge/n)]>0&&locks[edge%n]>0,'open skin edge '+edge+' in '+s.outfit)
  }
  const type=+fit.blouse*2+ +fit.skirt
  if(!topologies.has(type))topologies.set(type,G.slice(0,K))
  assert(G.slice(0,K).every((v,i)=>v===topologies.get(type)[i]))
 }
 const V=new THREE.Vector3(),U=V.clone(),W=V.clone(),D=V.clone()
 let count=0,mindot=1
 function waist(){
  const F=g.index.array,M=a.patient.pattern.join
  if(!M)return
  for(let j=M.bridge;j<M.index.length;j+=3){
   const i=F[j],l=F[j+1],m=F[j+2]
   V.fromArray(P,3*i);U.fromArray(P,3*l).sub(V)
   W.fromArray(P,3*m).sub(V)
   const area=U.cross(W)
   assert(area.lengthSq()>.003,'collapsed waist triangle')
   const radial=area.normalize().dot(D.set(.65*(V.x-314.8),0,V.z-7).normalize())
   if(radial<=.055)assert.fail('waist reversal '+[i,l,m,radial])
   mindot=Math.min(mindot,radial)
   count++
  }
 }
 function coverage(fit){
  const expected=(x,y,z,id=3)=>panelEdges(x,y,z,id,s.outfit)>=0
  assert.equal(expected(17,153,26),fit.up!==4)
  assert.equal(expected(31,246,16),fit.down!==4)
  assert.equal(expected(21,205,22),fit.skirt||fit.up===1||fit.up===2)
  assert.equal(expected(44,144,8,1),fit.up===1||fit.up===2)
  assert.equal(expected(20,300,11,5),fit.down!==4&&fit.down!==3)
  assert(!expected(46,341,7,5))
  assert(!expected(0,42,21,0))
  const key=dressKey(fit.top,fit.bottom)
  assert.equal(key,s.outfit)
  for(const old of Object.values(outfitFits)){
   assert.equal(retainedPiece(old.key,3,150,26),old.top===fit.top)
   assert.equal(retainedPiece(old.key,3,260,22),old.bottom===fit.bottom)
  }
 }
 for(let i=0;i<38;i++)simulate()
 for(const [key,fit] of Object.entries(outfitFits)){
  s.outfit=key;markRevision++;simulate();a.render(800)
  assert(P.every(Number.isFinite)&&N.every(Number.isFinite))
  topology(fit);coverage(fit)
  for(const k of [1,-1,0]){
   faceState.breath=k;spine.neck.x=314+k*11
   a.render(1850)
   waist()
  }
  a.distanceView.select(1200,650);a.distanceView.select(400,950)
  console.log('OK',key,g.drawRange.count/3,'faces')
 }
 assert.equal(Object.keys(outfitFits).length,25)
 assert.equal(topologies.size,4)
 console.log('OK 25 combinations, 4 topology families, material picking, 625 transitions,',count,'waist checks, min dot',mindot)
}

// Material retention uses actual rendered surface hits.
{
 const {tissue}=a.patient
 const cast=(x,y)=>{
  const p=new THREE.Vector3(x,-y,0).project(a.controls.camera)
  return a.controls.hit(313.5*(1+p.x),313.5*(1-p.y))
 }
 function change(key){
  s.outfit=key;markRevision++
  a.render(500);a.scene.updateMatrixWorld(true)
 }
 s.motion=false;s.detail=true
 for(let i=0;i<60;i++)simulate()
 a.controls.reset(true)
 for(const [key,retained,replaced,x,y] of [
  ['gym','gym-classic','classic-gym',326,155],['classic','gym-classic','classic-gym',334,259],
  ['sailor','sailor-classic','gym-sailor',330,146],['sailor','gym-sailor','sailor-classic',329,261],
  ['classic-sailor','classic-underwear','gym-sailor',331,155],
  ['underwear-gym','sailor-gym','underwear-classic',335,248],
  ['gym-sailor','gym-none','none-sailor',303,155],
  ['sailor-gym','none-gym','sailor-none',325,251],
  ['underwear-classic','underwear','classic',331,155],
  ['classic-underwear','underwear','classic',335,251]
 ]){
  s.marks=[];change(key)
  const q=cast(x,y)
  assert(q&&q.fabric,'no cloth '+key+' '+x+','+y)
  const trace=[]
  for(let d=-3;d<=3;d++){
   const point=cast(x+d,y)
   assert(point&&point.region===q.region&&point.fabric)
   trace.push([point.x,point.y,point.depthZ,.32])
  }
  const m={...surfaceLayer(q),x:q.x,y:q.y,p:q.p,region:q.region,i:0,spatial:true,trace}
  s.marks.push(m)
  change(key)
  const visible=()=>tissue.patch.visible&&tissue.stats.cloth>0
  assert(visible(),key+' lost active mark')
  change(retained)
  assert(visible(),retained+' lost mark on retained piece')
  assert(markOnLayer(m,q))
  change(replaced)
  assert(!visible(),replaced+' inherited mark')
  change('none');assert(!visible())
  change(key)
  assert(visible(),key+' lost restored mark')
  console.log('OK',key,retained,replaced)
 }
}
