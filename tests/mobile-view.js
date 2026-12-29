// node tests/continuity.cjs --mobile-view
// Exercise allocation, pacing and scissor dimensions at DPR 3 with the
// actual avatar and a mock rendering target. This is not a GPU benchmark.
var roomFrame={width:390,height:844,span:572,stretch:1.5,view:c=>c}
{
 avatar=a
 assert(simulation.touchDisplay)
 Object.assign(s,{motion:true,far:true,quality:'auto',economy:false,pain:0})
 const r=a.renderer,allocated=[],viewports=[],clock={}
 const light=a.scene.children.find(o=>o.isDirectionalLight&&o.castShadow)
 let t=1690,size,actual,scissor,copies=0
 r.setSize=(w,h,style)=>{
  assert.equal(style,false)
  allocated.push(size=[w,h])
  r.domElement.width=w;r.domElement.height=h
 }
 r.setViewport=(x,y,w,h)=>{actual=[w,h]}
 r.setScissor=(x,y,w,h)=>{scissor=[w,h]}
 r.render=(scene,cam)=>{
  scene.updateMatrixWorld()
  if(cam===a.controls.camera){
   assert.deepEqual(actual,scissor)
   assert(actual[0]<=size[0]&&actual[1]<=size[1])
   viewports.push(actual)
  }else copies++
  r.shadowMap.needsUpdate=false
 }
 for(let i=0;i<18;i++)simulate()
 const c=rig[2].main,edge=c.edges.at(-1),n=edge.a
 grab={c,edge,k:0,n,x:315,y:180,raise:36,startX:n.x,startY:n.y,roll:0}
 function frame(delta,renderBound=true,cool=false){
  const before=viewports.length
  a.cadence(delta,{renderBound,cool,quiet:false})
  a.render(t+=delta,false,clock)
  assert.equal(viewports.length,before+1)
  const [w,h]=viewports.at(-1)
  assert.deepEqual([w,h],[clock.width,clock.height])
  const {width,height}=roomFrame
  assert(Math.abs(w/h-width/height)<.004)
  return w*h
 }
 const native=frame(16)
 assert.equal(allocated.length,1)
 assert.equal(light.shadow.mapSize.x,1536)
 assert(clock.width>745&&clock.height>1620)
 for(let j=0;j<9;j++)assert.equal(frame(16,true,true),native)
 for(let j=0;j<24;j++)frame(56,true)
 const adaptive=frame(56,true)
 assert(adaptive<native&&adaptive>native*.57)
 for(let j=0;j<6;j++)frame(55,false)
 const cpu=frame(56,false)
 assert(cpu>native*.86&&cpu>adaptive,'busy collision solver blurred the view')
 assert.equal(allocated.length,1,'adaptive load recreated targets')
 s.quality='sharp'
 const high=frame(62)
 assert(high>native*1.55)
 const portrait=[clock.width,clock.height]
 for(const dt of [76,96,11,38,58,76,68,58,36])assert.equal(frame(dt),high)
 assert.equal(allocated.length,2)
 assert.equal(frame(21,false),high)
 Object.assign(roomFrame,{width:844,height:390})
 assert.equal(frame(21),high)
 assert.deepEqual([clock.height,clock.width],portrait)
 assert.equal(allocated.length,3)
 roomFrame.width=843;frame(31)
 assert.equal(allocated.length,3,'one-pixel resize remade targets')
 roomFrame.width=844
 s.quality='light'
 const low=frame(20)
 assert(low<native)
 assert.equal(light.shadow.mapSize.x,1152)
 s.economy=true;frame(32)
 assert.equal(light.shadow.mapSize.x,1024)
 assert.equal(allocated.length,5)
 s.economy=false;s.quality='auto';s.far=false
 assert.equal(frame(33),native)
 assert.equal(allocated.length,6)
 assert(copies&&a.portraitFrames)
 grab=null
 console.log('OK DPR 3, portrait and landscape, native/CPU/GPU/sharp/light pixels',
  [native,cpu,adaptive,high,low].join('/'),'sharp viewport',portrait.join('x'),'targets',JSON.stringify(allocated))
}
