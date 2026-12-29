// Run with node tests/continuity.cjs --bottoms. Exercise the production
// geometry and material-space picking masks independently of the browser.
{
 const P=position.array,N=normal.array,B=g.attributes.bindPoint.array
 const region=a.patient.sections.regionAt
 function bounds(){
  let hem=0,longest=0
  const I=g.index.array
  for(let j=0;j<g.drawRange.count;j++){
   const i=I[j],k=3*i,y=B[k+1]
   if(region[i]<3||y<185||y>350)continue
   assert(Number.isFinite(P[k]+P[k+1]+P[k+2]+N[k]+N[k+1]+N[k+2]),'bad vertex '+i)
   const q=3*I[j%3===2?j-2:j+1]
   longest=Math.max(longest,(P[k]-P[q])**2+(P[k+1]-P[q+1])**2+(P[k+2]-P[q+2])**2)
   if(region[i]===3)hem=Math.max(hem,P[k+1])
  }
  return [hem,Math.sqrt(longest)]
 }
 // Sample a course from the scanned skirt. A flexed knee must relax
 // the pressed folds, and releasing it must restore the same hem
 // without recomputing the pattern or accumulating displacement.
 {
  const R=rest.array,body=[]
  for(let i=0;i<a.patient.scanned;i++)if(region[i]===3&&B[3*i+1]>=332)body.push(3*i)
  assert(body.length>400)
  const press=lift=>{
   const pos=R.slice()
   for(const k of body)pos[k+1]=B[k+1]-lift
   shortPleats(pos,body,B,R,false)
   return pos
  }
  const free=press(0),taut=press(23),again=press(0)
  let amplitude=0,samples=0
  for(const k of body){
   const d=Math.hypot(R[k]-free[k],R[k+2]-free[k+2])
   amplitude=Math.max(amplitude,d)
   if(d>.66)samples++
   assert.equal(taut[k],R[k])
   assert.equal(taut[k+2],R[k+2])
   for(let i=0;i<3;i++)assert.equal(free[k+i],again[k+i])
  }
  assert(amplitude>1.5&&amplitude<4.2&&samples>body.length*.28)
 }
 // The skirt can keep the original welded seam but its waistband
 // must start lower. Test the material chart across all upper layers.
 for(const top of layerSlots.outerTop)for(const inner of layerSlots.innerTop){
  const key=layerKey(top,'indigo',inner,'biker'),look=dressFit(key)
  assert(look.band>look.waist+17)
  for(const z of [-17,21]){
   const covered=top!=='none'||inner==='tank'
   for(const by of [188,194,201,210]){
    assert(!lowerPiece(look,3,by,z))
    assert.equal(panelEdges(12,by+20,z,3,key,0,by)>0,covered,key+' top extension')
    assert.equal(wornArticle(look,3,326,by,z),look.visibleTop)
   }
   assert(lowerPiece(look,3,213,z))
   assert.equal(wornArticle(look,3,326,213,z),top==='tunic'?'tunic':garmentCodes.indigo)
   assert(panelEdges(12,234,z,3,key,0,213)>0)
  }
 }
 // Verify the whole lining, including the hem below a skirt. Selection
 // survives the one-piece, but hidden shorts must not affect hit tests.
 for(const top of ['sailor','tee','none'])for(const outer of layerSlots.outerBottom){
  const bareSuit=layerKey(top,outer,'tank')
  for(const bottom of layerSlots.innerBottom){
   const key=layerKey(top,outer,'tank',bottom)
   for(const y of [206,224,250,279,304,309,312]){
    const id=y>278?6:3
    for(const z of [-18,0,23]){
     assert.equal(panelEdges(24,y,z,id,key),panelEdges(24,y,z,id,bareSuit),key)
    }
   }
  }
 }
 // Independent curved swim cut with tapered sides and a longer rear return.
 // Both shapes keep a continuous centre panel across the shared seam.
 for(const x of [-46,-30,-11,0,11,30,46])for(let y=236;y<296;y++){
  for(const z of [-18,0,23]){
   const id=y<278?3:x<0?5:6
   const edge=cut=>panelEdges(x,y,z,id,layerKey('none','none','sun',cut))
   const gap=edge('lemon')-edge('petal')
   assert(gap<=0&&gap>=-5.201)
   if(Math.abs(x)<=11)assert.equal(gap,0)
   if(Math.abs(x)===30&&z===23&&y===269)assert(gap< -4.42)
   if(Math.abs(x)>=45&&y===247)assert(gap< -1.2)
   if(Math.abs(x)>=45&&y===267)assert(gap<(z>0?-1.7:-.7))
  }
 }
 for(const outerTop of ['sailor','tee']){
  for(const [outer,inner,visible] of [
    ['sailor','biker','sailor'],['indigo','biker','indigo'],
    ['denim','petal','denim'],['none','biker','biker'],
    ['none','petal','petal'],['none','lemon','lemon'],['none','none','tank'],
    ['none','biker','tank'],['none','underwear','tank'],['none','petal','tank'],['none','lemon','tank']]){
   const key=layerKey(outerTop,outer,visible==='tank'?'tank':'sun',inner),fit=dressFit(key)
   assert.equal(fit.visibleBottom,visible)
   const hit=(x,y,z,id)=>panelEdges(x,y,z,id,key)>0
   assert(hit(18,250,23,3)&&!hit(22,349,22,5),key+' body coverage')
   if(visible==='petal'||visible==='lemon'){
    // The band sits below the old waist, with a narrow return at each
    // side. Check the bow, side joins, lining and both leg openings.
    assert(!hit(14,225,21,3)&&!hit(-43,277,12,5))
    if(visible==='lemon')for(const k of [-1,1]){
     assert(hit(k*25.44,249.56,23,3))
     assert(!hit(k*45,246,23,3)&&hit(k*45,248,23,3)&&hit(k*45,251,23,3))
    }
    assert(!hit(0,244,23,3)&&hit(0,252.7,23,3))
    for(const d of [-1,1]){
     const leg=d===1?6:5
     for(const z of [-18,0,23]){
      for(let x=0;x<=47;x++)assert(hit(d*x,250,z,3))
      assert(hit(d*6,279,z,leg)&&!hit(d*46,261,z,leg))
     }
    }
   }
   if(visible==='tank'){
    assert(hit(-14,225,22,3))
    assert(!hit(23,304,15,5),key+' covered shorts extend past the suit')
    assert.equal(wornArticle(fit,3,314,254,25),'tank')
   }
   if(visible==='denim'||visible==='biker')for(const d of [-1,1]){
    const id=d===1?6:5
    assert(hit(d*24,294,21,id)&&!hit(d*24,307,21,id))
    assert(!hit(d*24,297.5,21,id))
    assert.equal(hit(d*24,296.5,21,id),visible==='biker')
    assert.equal(hit(d*45,290,21,id),visible==='biker')
    assert(!hit(d*45,297,21,id),'the outseam should rise')
    assert.equal(hit(d*24,299.5,-20,id),visible==='denim')
   }
   s.outfit=key;markRevision++
   for(let j=0;j<15;j++)simulate()
   a.render(700)
   const [hem,edge]=bounds()
   console.log(key,'hem',hem.toFixed(2),'max edge',edge.toFixed(2))
   assert(edge<24,'stretched edge on '+key)
   if(fit.skirt){
    const collider=simulation.groups.find(g=>g.tag==='skirt')
    assert(!collider.off&&collider.y1>=hem-2,key+' collision at hem')
    if(visible==='indigo'){
     assert(hem>299&&hem<308,key+' length')
     assert(collider.y1<hem+4,key+' stale full-length collider '+collider.y1)
    }
    else assert(hem>335,key+' original length')
    for(let j=1;j<=4;j++)a.render(700+j*25)
    assert(Math.abs(bounds()[0]-hem)<.24,key+' accumulated hem motion')
   }
  }
 }
}
