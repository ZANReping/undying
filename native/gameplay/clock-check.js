// Use the bundled advance() with a deterministic per-step CPU cost.
{
 function probe(nativeTouch,far,dt,cost){
  const simulation={last:100,lag:.125},s={far}
  let now=0,adaptive
  const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),performance={now:()=>now}
  const simulate=idle=>{adaptive=idle;now+=cost},updateExpression=()=>{}
  // INSERT_ADVANCE
  advance(100+dt)
  assert(Math.abs(simulation.lag-.125)<1e-6,'fractional time lost')
  return [simulation.steps,simulation.dropped||0,adaptive]
 }
 for(const far of [true,false]){
  assert.deepEqual(probe(true,far,150,15),[2,4,true])
  assert.deepEqual(probe(true,far,150,7),[2,4,true])
  assert.deepEqual(probe(true,far,150,1),[6,0,true])
  assert.deepEqual(probe(true,far,1000/30,8),[2,0,true])
  assert.deepEqual(probe(true,far,1000/60,8),[1,0,true])
 }
 assert.deepEqual(probe(false,false,150,15),[6,0,false])
 assert.deepEqual(probe(false,true,150,7),[3,3,true])
}
