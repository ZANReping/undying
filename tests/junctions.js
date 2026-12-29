// Real ray hits and material-coordinate samples at stroke junctions.
{
 const {tissue}=a.patient
 const refresh=(t=1520)=>{markRevision++;a.render(t);a.scene.updateMatrixWorld(true)}
 function init(outfit){
  s.outfit=outfit;grab=null;s.marks=[];s.loose={};s.motion=s.detail=true;s.coma=false
  s.health=s.mind=100;s.pain=0
  for(const id of ids){delete rig[id];delete growing[id]}
  spine.head=vec(314,56);spine.neck=vec(314,111)
  for(const pad of [trunkPadding.left,trunkPadding.right]){pad.v.fill(0);pad.d.fill(0);pad.load.fill(0)}
  Object.assign(faceState,{blink:0,jaw:0,flinch:0,clench:0,breath:0,stress:0,hair:0,orientation:0})
  reaction.pull=gaze.x=gaze.y=0
  rebuildRig()
  for(let n=0;n<24;n++)simulate()
  a.controls.reset(true);refresh()
 }
 function cast(x,y){
  const q=new THREE.Vector3(x,-y,0).project(a.controls.camera)
  return a.controls.hit(313.5*(1+q.x),313.5*(1-q.y))
 }
 function trace(i,x,y,dx,dy,power){
  const q=cast(x,y),list=[]
  for(let j=-8;j<=8;j++){
   const p=cast(x+dx*j/8,y+dy*j/8)
   assert(p&&q.region===p.region)
   list.push([p.x,p.y,p.depthZ,power])
  }
  return {i,p:q.p,x:q.x,y:q.y,region:q.region,spatial:true,trace:list,...surfaceLayer(q)}
 }
 function save(){
  const attrs=tissue.patch.geometry.attributes,n=tissue.stats.vertices,out={}
  for(const key of ['lesion','trim','position','bindPoint']){
   const q=attrs[key]
   const val=out[key]=q.array.slice(0,n*q.itemSize)
   assert(val.every(Number.isFinite),key+' nonfinite')
  }
  return out
 }
 function same(a,b){
  for(const k of Object.keys(a)){
   const A=a[k],B=b[k]
   assert.equal(A.length,B.length)
   let worst=0
   for(let i=0;i<A.length;i++)worst=Math.max(worst,Math.abs(A[i]-B[i]))
   assert(worst<.0001,k+' changed by '+worst)
  }
 }
 function local(p,c,r=1){
  const {bindPoint:b,lesion:l,trim:t}=p
  let lo=Infinity,hi=0,n=0,v=0,portal=0
  for(let i=0;i<b.length;i+=3){
   if(Math.hypot(b[i]-c[0],b[i+1]-c[1],b[i+2]-c[2])>r)continue
   const j=i/3*4;lo=Math.min(lo,l[j+1]);hi=Math.max(hi,l[j+1]);n++;v+=l[j+1]
   if(t[j+2]>11)portal++
  }
  assert(n>8,'Undersampled test position')
  return {n,lo,hi,mean:v/n,portal}
 }
 init('gym')
 const x=287,y=438
 const A=trace(0,x,y,.63,12,.62),B=trace(7,x,y,9,-.36,.99),C=trace(5,x,y,3,-1,.76)
 const centre=A.trace[8]
 s.marks=[A];refresh();const simple=save()
 const old=local(simple,centre,.51)
 s.marks=[A,B];openStroke(B,2010);refresh(2010)
 let prior=old.mean
 for(const t of [2010,2060,2110,2180,2280,2450]){
  a.render(t)
  const current=local(save(),centre,.51)
  if(t===2010)assert(Math.abs(current.mean-old.mean)<.002,'Fresh stroke erased the previous one')
  assert(current.mean+.05>=prior)
  prior=current.mean
 }
 assert(prior>old.mean*1.5)
 const final=save()
 s.marks=[B,A];refresh(2600);same(final,save())
 s.marks=[A,B,C];refresh(2650);const hot=save()
 s.marks=[C,B,A];refresh(2690);same(hot,save())
 // A duplicate in the save must not double the indentation.
 s.marks=[A,JSON.parse(JSON.stringify(A))];refresh(2710);same(simple,save())
 console.log('OK  crossing animation preserves',old.n,'samples, mixed heat and tools, order and duplication')
 const loop={...A,trace:A.trace.concat(B.trace)}
 const ages=openStroke(loop,2940)
 ages.fill(2020,0,A.trace.length)
 s.marks=[loop];refresh(2940)
 const first=local(save(),centre,.45)
 assert(first.lo>1.45&&first.mean>2.21,'A returning stroke erased its first branch')
 a.render(3400)
 assert(local(save(),centre,.45).mean>first.mean*1.55)
 console.log('OK  both branches of a returning stroke remain continuous')
 init('underwear')
 const H=trace(0,314,194,19,.36,1),V=trace(0,314,194,.09,17,.97)
 H.spread=.27;V.spread=.38
 s.marks=[H,V];refresh(2770)
 const open=save()
 const opening=local(open,H.trace[8],8)
 assert(opening.lo>5&&opening.portal>.9*opening.n)
 s.marks=[V,H];refresh(2810);same(open,save())
 const anchor=V.trace[8].slice();anchor[0]+=4
 let last=Infinity
 for(const t of [.9,.54,.19,.03]){
  tissue.openings.deform(H,t,[-1,0,0,.5]);a.render(2860)
  const v=local(save(),anchor,1.78)
  assert(v.lo>10&&v.portal===v.n,'A narrower bank overwrote its neighbour')
  assert(tissue.stats.portals<last)
  last=tissue.stats.portals
 }
 tissue.openings.end(false);a.render(2990);same(open,save())
 s.marks=JSON.parse(JSON.stringify(s.marks));refresh(3010);same(open,save())
 console.log('OK  independent moving banks, aperture coverage, rollback and reload')
}
