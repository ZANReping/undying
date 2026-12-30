// node tests/continuity.cjs --pin-outfits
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
 const {coats,ward,controls}=a,{props,station}=ward,V=THREE.Vector3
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

 const U=a.anchors
 for(let i=0;i<15;i++)simulate()
 a.render(time+=40)
 const goal=props.items.get('vial0')
 assert(inRoom(goal.pos)?.item===goal)
 pointer('down',313.5,313.5)
 assert(controls.canPin())
 pointer('move',345,310)
 for(let j=0;j<10;j++)props.tick()
 assert(controls.pinDrag())
 pointer('up',345,310)
 assert.equal(U.rows[0].data.key,goal.key)
 assert(!controls.moving&&!controls.canPin())
 for(let j=0;j<55;j++)props.tick()
 U.clear()
 for(const style of coatStyles){
  s.coat=readCoat({style})
  a.render(time+=38);update(44)
  const item=coats.item,{cage}=item
  const {front,grid}=cage
  const heldAt=grid[front.at(3,7)].clone()
  assert(inRoom(heldAt)?.item?.coat)
  pointer('down',313.5,313.5)
  assert(controls.canPin()&&coats.held)
  pointer('move',349.5,345)
  update(7)
  const {node}=coats.held
  assert(controls.pinDrag())
  pointer('up',349.5,345)
  assert(!coats.held&&!controls.moving&&!controls.canPin())
  const before=node.clone()
  update(55);U.pose()
  assert(node.distanceTo(before)<.03&&node.distanceTo(node.ref)>5)
  U.clear();update(56)
  assert(node.distanceTo(before)>6&&node.distanceTo(node.ref)<3)
 }
 s.coat=null
 s.headwear={owned:['beret'],worn:['beret']}
 readHeadwear()
 a.render(time+=90)
 const hat=a.headwear.get('beret')
 const o=hat.root
 const centre=o.position.clone().applyQuaternion(o.parent.quaternion).add(o.parent.position)
 assert.equal(inRoom(centre)?.item?.id,'beret')
 pointer('down',313.5,313.5)
 assert(controls.canPin()&&a.headwear.held)
 pointer('move',342,332)
 assert(controls.pinDrag());pointer('up',342,332)
 for(let j=0;j<42;j++){simulate();if(j%11===0)a.render(time+=166)}
 const row=U.rows[0]
 assert(row&&row.data.kind==='hat')
 const actual=new V().fromArray(row.data.local).applyQuaternion(o.quaternion).add(o.position)
 .applyQuaternion(o.parent.quaternion).add(o.parent.position)
 assert(row.target.distanceTo(actual)<.5)
 s.headwear.worn=[]
 a.render(time+=50)
 assert(!U.rows.length)
 console.log("OK touch, clothing, attachment and cleanup")
}
