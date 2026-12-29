// node tests/continuity.cjs --coats
// Use real camera rays, props, panels, persistent folds and disposal.
var roomFrame={span:627,x0:0,x1:627,y0:0,y1:627,width:627,height:627,stretch:1,view:c=>c,
 contains:(x,y)=>x>=0&&x<=627&&y>=0&&y<=627,fx:x=>x/627,fy:y=>y/627}
var window={addEventListener(){}},target={style:{},setPointerCapture(){}},point=e=>[e.x,e.y]
var el=()=>({firstElementChild:{style:{}},classList:{remove(){},toggle(){},contains:()=>false}})
var reticle={style:{},classList:{toggle(){}},firstElementChild:{}}
var actions={handles:{current:null,find:()=>null},hover(){},cancel(){},gripAt:()=>false,leave(){},begin(){},move(){},end(){}}
var renderArea={clientWidth:627},say=()=>{},save=()=>{},sfx=()=>{}
viewerAction=()=>{}
document.addEventListener=()=>{}
{
 avatar=a
 Object.assign(s,{selected:12,motion:false,marks:[],outfit:'sailor',footwear:barePair(),
  clinic:{recycler:true},training:{retain:{active:1}},loose:{}})
 const {coats,ward,controls,waste}=a,{props,station}=ward,V=THREE.Vector3
 station.sync()
 controls.install()
 const pointer=(type,x,y)=>target['onpointer'+type]({type:'pointer'+type,pointerType:'touch',pointerId:7,x,y,button:0,buttons:1})
 let time=1140
 const update=(n=1,free=false)=>{
  for(let i=0;i<n;i++){
   if(free)props.tick()
   coats.update(time+=16.67,false,null)
  }
 }
 const inRoom=(point,drag=true,turn=0,roll=0,distance=222)=>{
  Object.assign(controls.state,{turn,tilt:0,roll,distance})
  controls.state.center.set(point.x,-point.y,point.z)
  controls.place();a.scene.updateMatrixWorld(true)
  dragMode=drag
  return controls.hit(313.5,313.5,true)
 }
 const valid=m=>{
  const g=m.geometry
  assert(m.material.side===THREE.DoubleSide&&m.castShadow)
  assert(g.index.count>=35000&&g.index.count<85000,'mobile triangle budget')
  for(const attr of Object.values(g.attributes))assert(attr.array.every(Number.isFinite))
  const p=g.attributes.position.array,n=g.attributes.normal.array
  for(let i=0;i<n.length;i+=3){
   const length=n[i]**2+n[i+1]**2+n[i+2]**2
   assert(length>.99&&length<1.01,'broken normal')
   assert(g.boundingSphere.containsPoint(new V().fromArray(p,i)),'out of picking bounds')
  }
 }
 for(let i=0;i<15;i++)simulate()
 a.render(time+=40)
 const original=props.list.length,under=fitToken()
 assert(!coats.item&&!coats.moving)
 let count=0
 for(const style of coatStyles){
  const desired=s.coat=readCoat({style})
  a.render(time+=38);update(44)
  const item=coats.item,{fabric,cage}=item,m=fabric.mesh
  const {front,arms,grid,cap}=cage
  assert(m.parent===a.model&&m.visible&&m.userData.coat)
  valid(m)
  assert(!coats.moving,'worn coat should sleep')
  const epoch=m.geometry.attributes.position.version
  const attr=m.geometry.attributes.color,dye=attr.array.slice()
  for(const tone of [1,2,0]){
   s.coat=readCoat({style,tone})
   coats.update(time+=16.67,false,null,true)
   assert.equal(coats.item,item,'dye recreated the solver')
   assert.equal(item.fabric.mesh,m,'dye recreated the mesh')
   assert.equal(m.name,coatLabel(s.coat))
   assert.equal(dye.every((val,i)=>val===attr.array[i]),tone===0)
  }
  update(12)
  assert.equal(m.geometry.attributes.position.version,epoch)
  const point=grid[front.at(1,9)],left=grid[front.at(0,10)],right=grid[front.at(front.w,10)]
  const crown=cap?grid[cap.at(cap.w/2,4)].clone():null
  assert(left.distanceTo(right)<6)
  assert.equal(inRoom(point)?.item,item,'front')
  assert.notEqual(inRoom(point,false)?.item,item,'manual mode only')
  s.grabThroughCoat=true
  const body=inRoom(point)
  assert(body&&!body.item,'body still draggable under the fabric')
  s.grabThroughCoat=false
  const {tone}=s.coat
  s.coat=readCoat({style,tone,open:true,hood:false})
  update(36)
  assert.equal(coats.item,item)
  assert(left.distanceTo(right)>17)
  if(cap)assert(crown.distanceTo(grid[cap.at(cap.w/2,4)])>56)
  s.coat=desired;update(61)
  assert(left.distanceTo(right)<6)
  if(cap){
   const tab=item.fabric.zip
   // A touch drag at the tab is cloth in ordinary drag mode. Only
   // tweezers own the rail, including when tool follow is enabled.
   const hit=inRoom(tab.point)
   assert(hit?.slider&&!hit.zip)
   pointer('down',313,313)
   assert(coats.held&&!coats.zipper)
   pointer('move',313,373);update(4)
   pointer('up',313,373);update(36)
   assert.equal(item.open,0)
   for(const target of [.45,.61,1,0]){
    s.tweezerDrag=target===1
    s.grabThroughCoat=target===0
    const turn=target===.45?.28:0,roll=target===.61?1.4:0
    assert(inRoom(tab.point,false,turn,roll)?.zip||inRoom(tab.tip,false,turn,roll)?.zip,'tab obscured')
    const x=316,y=312,start=coatCode()
    pointer('down',x,y)
    assert(coats.zipper&&controls.carrying===item)
    const grab=coats.zipper,aim=grab.track[Math.round(target*32)]
    const x1=aim.x+grab.x,y1=aim.y+grab.y
    for(let j=1;j<=9;j++){
     pointer('move',lerp(x,x1,j/9),lerp(y,y1,j/9));update()
    }
    assert(Math.abs(item.open-target)<.03)
    assert.equal(coatCode(),start,'mid-drag changed saved look')
    const cancel=target===.61
    pointer(cancel?'cancel':'up',x1,y1);update(32)
    if(cancel)assert.equal(coatCode(),start)
    else assert(Math.abs(coatOpening(s.coat)-target)<.03)
    assert.equal(item.open,coatOpening(s.coat))
    assert(!coats.zipper&&!coats.held&&!props.held&&!controls.carrying)
    assert(pinValid(fitToken()))
    s.tweezerDrag=s.grabThroughCoat=false
   }
   dragMode=true
   console.log('OK',style,'tab, tilted view, partial, cancel, open, closed and tool priority')
  }else assert(!item.fabric.zip)
  // A small pull deforms one sleeve, leaving the opposite cuff free.
  const wrist=grid[arms[1].at(0,15)],other=grid[arms[0].at(0,15)]
  const center=wrist.clone(),still=other.clone()
  assert.equal(inRoom(center)?.item,item,'cuff')
  coats.begin(item,center)
  for(let j=0;j<13;j++){
   assert(!coats.move(new V(29+Math.sin(j),-9,0),0,0,false,.12))
   update(1)
  }
  assert(wrist.distanceTo(center)>24&&other.distanceTo(still)<4)
  assert(coats.held.stress<.48)
  coats.finish();update(55)
  assert(wrist.distanceTo(center)<2,'cloth did not recover')
  const grabPoint=style==='knit'?point:style==='bear'?grid[cap.at(6,2)]:wrist
  coats.begin(item,grabPoint.clone());coats.move(new V(-43,-10,7),0);update(4)
  assert(!coats.move(new V(-198,-18,36),24))
  update(12)
  assert(coats.held&&!props.held&&coats.item===item&&coatCode()===coatCode(desired))
  coats.finish();update(34)
  assert.equal(coats.item,item)
  coats.update(time+=16.67,{noCoat:true},null)
  assert(!m.visible)
  const p=coats.drop()
  assert(m.visible,'wardrobe visibility leaked into the room')
  assert.equal(p.cloth.open,coatOpening(desired))
  assert(!p.held&&p.kind==='coat'&&p.group.parent===ward.room&&m.parent===p.group)
  if(cap){
   const tab=p.cloth.fabric.zip
   const hit=inRoom(tab.point,false)
   assert(hit?.zip||inRoom(tab.tip,false)?.zip,'loose tab is not selectable')
   pointer('down',313.5,313.5)
   const drag=coats.zipper
   assert(drag?.prop===p&&controls.carrying===p&&!props.held)
   const goal=drag.track[16]
   pointer('move',drag.x+goal.x,drag.y+goal.y)
   pointer('up',drag.x+goal.x,drag.y+goal.y)
   assert.equal(s.floorCoats[style].zip,50)
   assert(!coats.zipper&&!controls.carrying&&!props.held)
   dragMode=true
  }
  props.begin(p,p.pos.clone())
  assert(!s.coat&&!coats.item&&coats.loose.size===1)
  assert.equal(props.list.length,original+1)
  assert.equal(fitToken(),under)
  assert.equal(waste.numberReady(true),0,'held item must stay in hand')
  props.release(false)
  // Translate together just as a furniture move would. Drop at a
  // clear site where a table or a bed rail cannot catch one sleeve.
  assert(props.transport(p,-195-p.pos.x,722-p.pos.y,74-p.pos.z,true))
  update(13,true)
  assert(p.pos.z<71&&p.velocity.z<0,'missing gravity')
  update(146,true)
  valid(m)
  assert(p.sleep&&p.z0>=wardFloorZ-1)
  const above=grid.filter(q=>q.z>wardFloorZ+28).length
  assert(above<grid.length*.09,'loose shell still holds the torso shape')
  assert(Math.min(...grid.map(q=>q.z))>=wardFloorZ-.06)
  assert(!coats.moving,'cloth never goes idle')
  assert.equal(waste.numberReady(true),1)
  const row=s.floorCoats[style]
  assert(row.fold.length===3*grid.length&&row.fold.every(Number.isFinite))
  const q=grid[front.at(5,7)].clone()
  const before=JSON.parse(JSON.stringify(s.floorCoats))
  s.floorCoats=before;coats.restore();update(3)
  const stored=coats.loose.get(style),shape=stored.cloth.cage.grid
  assert(stored!==p&&props.list.length===original+1)
  assert(shape[front.at(5,7)].distanceTo(q)<2,'reload lost fold')
  if(cap)assert.equal(stored.cloth.open,.5,'lost zipper on reload')
  const target=shape[front.at(2,9)]
  const hit=inRoom(target)
  assert.equal(hit?.item?.key,stored.key,'room pick after release')
  const lift=new V(hit.world.x,-hit.world.y,hit.world.z)
  props.begin(stored,lift)
  props.move(lift.x+15,lift.y+6,lift.z+76)
  update(12,true)
  assert(stored.pos.z>lift.z+37,'cannot re-grip a loose panel')
  props.release(false);update(110,true)
  if(style==='knit'){
   assert.equal(waste.sendAll(true),1)
   assert.equal(waste.takeBack(true),1)
   assert.equal(waste.sendAll(true),1)
   for(let j=0;j<57;j++)waste.tick(time+=250)
   assert(!coats.loose.size&&!s.floorCoats,'recycled coat returned')
  }else{
   s.coat=desired;update()
   assert.equal(props.list.length,original)
   assert(!coats.loose.size&&!s.floorCoats)
   s.coat=null;update()
  }
  count++
  console.log(style,'OK',grid.length,'nodes',m.geometry.index.count/3,'triangles')
 }
 assert(count===3&&props.list.length===original)
 assert(!coats.held&&!coats.moving&&!coats.item)
 console.log('OK fit, pick, hood, front, elastic pullback, transfer, free fall, save/load, recovery and reuse')
 // Even a large touch displacement keeps ownership until the player
 // explicitly selects the wardrobe's drop action.
 s.coat=readCoat({style:'shell'})
 update(41)
 const cur=coats.item,at=cur.cage.grid[cur.cage.front.at(2,11)]
 // Pull along the arm on the touch surface. At close zoom the swipe
 // covers almost half the view, but the cuff must remain in our hand.
 const sleeve=cur.cage.arms[0],cuff=cur.cage.grid[sleeve.at(0,16)]
 assert.equal(inRoom(cuff)?.item,cur)
 pointer('down',313.5,313.5)
 for(let j=1;j<=10;j++){
  pointer('move',313.5-3*j,313.5+30*j);update(1)
  assert(controls.carrying===cur&&coats.held?.slide,'lost cuff during touch pull')
 }
 pointer('up',283.5,613.5)
 assert.equal(s.coat.cuffs[1],0)
 assert(s.coat.cuffs[0]>=95,'sleeve failed to deploy '+s.coat.cuffs)
 update(46)
 console.log('OK close-zoom touch sleeve deployment',s.coat.cuffs)
 // The other sleeve can be pushed up in one continuous touch drag.
 const opposite=cur.cage.arms[1],path=opposite.path,cam=controls.camera
 const hit=inRoom(cur.cage.grid[opposite.at(0,opposite.h)],true,0,0,565)
 assert.equal(hit?.item,cur)
 const depth=-hit.world.clone().applyMatrix4(cam.matrixWorldInverse).z
 const scale=627/(2*depth*Math.tan(cam.fov*Math.PI/360))
 const toElbow=new V().subVectors(path.elbow,path.wrist).setLength(path.length-path.upper)
 const toUpper=new V().subVectors(path.shoulder,path.elbow).setLength(path.upper-path.high+4)
 pointer('down',313.5,313.5)
 assert.equal(coats.held?.slide?.side,1)
 let u=0,v=0
 for(let j=1;j<=24;j++){
  const go=toElbow.clone().multiplyScalar(Math.min(1,j/16)).addScaledVector(toUpper,Math.max(0,(j-16)/8))
  u=313.5+go.x*scale;v=313.5+go.y*scale
  pointer('move',u,v);update()
  if(j===16)assert(Math.abs(coats.held.slide.length+70)<6)
 }
 pointer('up',u,v);update(42)
 assert.deepEqual(s.coat.cuffs,[100,-100])
 console.log('OK touch roll to elbow and upper arm',s.coat.cuffs)
 assert.equal(inRoom(at)?.item,cur)
 pointer('down',313.5,313.5);pointer('move',344,313)
 assert.equal(controls.carrying,cur);assert(coats.held&&s.coat)
 update(4)
 pointer('up',344,313)
 assert(!coats.held&&!controls.carrying&&s.coat)
 update(40);assert.equal(inRoom(at)?.item,cur)
 pointer('down',313.5,313.5)
 for(let i=1;i<=7;i++){pointer('move',313.5+i*35,313);update(1,true)}
 assert(s.coat&&controls.carrying===cur&&coats.held&&!props.held)
 pointer('up',558.5,313)
 assert(!props.held&&!controls.carrying&&coats.item===cur&&s.coat)
 assert(coats.drop());assert(!s.coat&&!coats.item&&!props.held)
 coats.clear();update()
 assert.equal(props.list.length,original)
 console.log('OK long touch pull, release, re-grip and explicit drop')
 // Place a patch of fabric across a horizontal capsule well away
 // from the nearest table. Let it settle, then remove that support.
 const groups=simulation.groups,x=-254,y=780,z=wardFloorZ+24,r=16
 const box={x0:x-r-18,x1:x+r+18,y0:y-r,y1:y+r,z0:z-r,z1:z+r}
 const bar={...box,tag:'limb',spans:[{...box,a:new V(x-18,y,z),b:new V(x+18,y,z),x:36,y:0,z:0,l2:36**2,r}]}
 try{
  simulation.groups=[bar]
  const grid=[new V(x,y,z+55),new V(x,y+64,z+55),new V(x+2,y,z-29)]
  for(const p of grid)p.prev=p.clone()
  const patch=coatMotion(THREE,{style:'bear'},{grid,springs:[]}),still=new V()
  const fall=()=>{for(let i=0;i<112&&patch.moving;i++)patch.falling(null,null,0,still)}
  fall()
  assert(!patch.moving&&!patch.unsupported)
  assert(grid[0].z>z+r&&grid[0].z<z+r+2)
  assert(grid[1].z<wardFloorZ+2&&grid[2].z<wardFloorZ+2,'one-sided support')
  bar.off=true
  assert(patch.unsupported,'loading did not track the limb')
  patch.wake();fall()
  assert(!patch.moving&&grid[0].z<wardFloorZ+2,'cloth hovering after support removed')
 }finally{simulation.groups=groups}
 console.log('OK local cloth contact, clearance below limb and wake on support loss')
}
