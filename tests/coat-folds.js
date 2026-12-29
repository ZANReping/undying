// node tests/continuity.cjs --coat-folds
// Trace actual material ribs. A shortened tube cannot pass this test.
var el=()=>({setAttribute(){}}),save=()=>{}
{
 avatar=a
 const {coats}=a,V=THREE.Vector3
 let t=1270
 const pose=(n=1)=>{for(let j=0;j<n;j++)coats.update(t+=16.67,false,null)}
 Object.assign(s,{motion:true,marks:[],palette:0,outfit:'sailor',footwear:barePair(),loose:{}})
 markRevision++;rebuildRig()
 for(let i=0;i<23;i++)simulate()
 a.render(t+=34)
 const initial=fitToken()
 function data(arm){
  const grid=coats.item.cage.grid
  let cloth=0,span=0,turns=0
  const center=new V(),prior=new V()
  let before=0,peak=0
  for(let j=3;j<=arm.h;j++){
   center.set(0,0,0)
   for(let i=0;i<arm.w;i++){
    const p=grid[arm.at(i,j)]
    if(j>3)cloth+=p.distanceTo(grid[arm.at(i,j-1)])/arm.w
    center.addScaledVector(p,1/arm.w)
   }
   if(j>3)span+=center.distanceTo(prior)
   prior.copy(center)
   let radius=0
   for(let i=0;i<arm.w;i++)radius+=center.distanceTo(grid[arm.at(i,j)])/arm.w
   if(j>4&&radius+1<peak&&before+1<peak)turns++
   before=peak;peak=radius
  }
  return {center,span,cloth,turns}
 }
 for(const style of coatStyles){
  s.coat=readCoat({style});pose(54)
  const item=coats.item,{arms,grid,springs}=item.cage
  const initialRest=springs.map(e=>e.rest)
  const relaxed=arms.map(data)
  function slide(i,next,cancel=false){
   const arm=arms[i],path=arm.path,start=s.coat.cuffs[i],code=coatCode()
   const elbow=new V().subVectors(path.elbow,path.wrist).setLength(path.length-path.upper)
   const up=new V().subVectors(path.shoulder,path.elbow).setLength(path.upper-path.high)
   const point=n=>elbow.clone().multiplyScalar(Math.min(1,-n/70)).addScaledVector(up,Math.max(0,-n-70)/30)
   const origin=point(start)
   coats.begin(item,grid[arm.at(0,arm.h)].clone())
   assert.equal(coats.held.slide?.side,i)
   for(let j=1;j<=18;j++){
    const d=point(lerp(start,next,j/18)).sub(origin)
    d.y*=-1
    coats.move(d);pose()
    assert.equal(coatCode(),code,'drag wrote a save before release')
   }
   assert.equal(coats.held.slide.length,next)
   coats.finish(cancel);pose(43)
   assert.equal(s.coat.cuffs[i],cancel?start:next)
   assert.equal(coats.item,item)
   assert(!coats.held&&!coats.loose.size)
   return data(arm)
  }
  const elbow=slide(0,-70)
  assert(data(arms[1]).center.distanceTo(relaxed[1].center)<2,'other sleeve moved')
  assert(elbow.center.distanceTo(arms[0].path.elbow)<14,'missed elbow')
  assert(elbow.span<relaxed[0].span*.67&&elbow.cloth>relaxed[0].cloth*.72)
  const saved=fitToken()
  assert(pinValid(saved))
  const high=slide(0,-100)
  assert(high.span<elbow.span*.85&&high.cloth>relaxed[0].cloth*.72)
  assert(high.turns>=3&&elbow.turns>=2,'no stacked folds '+JSON.stringify({elbow,high}))
  assert(high.center.distanceTo(arms[0].path.elbow)>18)
  assert.deepEqual(springs.map(e=>e.rest),initialRest,'roll changed textile length')
  slide(1,-70,true)
  assert.deepEqual(s.coat.cuffs,[-100,0])
  slide(1,-70)
  assert.deepEqual(s.coat.cuffs,[-100,-70])
  applyPinnedLook(saved);pose(56)
  assert.deepEqual(s.coat.cuffs,[-70,0])
  const back=slide(0,0)
  assert(back.center.distanceTo(relaxed[0].center)<2)
  assert(Math.abs(back.cloth-relaxed[0].cloth)<2)
  console.log('OK',style,'elbow/upper, percent of material retained',
   Math.round(100*elbow.cloth/relaxed[0].cloth),Math.round(100*high.cloth/relaxed[0].cloth),
   'crests',elbow.turns,high.turns)
 }
 s.coat=null;pose()
 assert.equal(fitToken(),initial)
}
