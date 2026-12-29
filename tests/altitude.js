// node tests/continuity.cjs --altitude
{
 const V=THREE.Vector3,C=a.controls,{camera:cam,state}=C,{props}=a.ward,{loose}=a
 const target={style:{},setPointerCapture(){}},events={}
 Object.assign(globalThis,{target,window:{addEventListener(){}},point:e=>[e.clientX,e.clientY],actions:{cancel(){},handles:{wheel:()=>false},bladeWheel:()=>false,leave(){}},
  reticle:{style:{},firstElementChild:{},classList:{toggle(){}}},renderArea:{clientWidth:627},roomFrame:{x0:0,x1:627,y0:0,y1:627,span:627,contains:(x,y)=>x>=0&&x<=627&&y>=0&&y<=627}})
 document.addEventListener=(k,f)=>events[k]=f
 const button=viewerAction
 viewerAction=()=>{}
 C.install()
 viewerAction=button;delete globalThis.window
 ready=true
 Object.assign(s,{motion:true,detail:true,pain:0,loose:{},marks:[],footwear:barePair()})
 let time=1000
 const advance=n=>{while(n--)loose.update(time+=16.667,false)}
 const wheel=d=>target.onwheel({deltaY:d,preventDefault(){}})
 const key=code=>events.keydown({code,preventDefault(){}})
 const steps=n=>{while(n--)simulate()}
 const reload=()=>{markRevision++;rebuildRig();steps(5);a.render(time+=99)}
 const copy=v=>JSON.parse(JSON.stringify(v))
 const away=(o)=>-o.clone().applyMatrix4(cam.matrixWorldInverse).z
 assert(wardCeilingZ>=500)
 reload()
 const p=props.items.get('vial0'),host=a.ward.fixtures
 props.begin(p,p.pos)
 props.move(-249,778,wardCeilingZ+90)
 assert.equal(p.goal.z,wardCeilingZ)
 for(let i=0;i<110;i++)props.tick()
 props.release()
 assert(p.pos.z>wardCeilingZ-10)
 const saved=copy(host.layout()),high=p.pos.clone()
 host.restore()
 host.restore(saved)
 assert(p.pos.distanceTo(high)<.001&&!p.sleep,'high save changed or levitated')
 for(let i=0;i<260&&!p.sleep;i++)props.tick()
 assert(p.sleep&&Math.abs(p.z0-wardFloorZ)<.31)
 const legacy=copy(saved)
 legacy.contents.vial0.p[2]=117
 host.restore(legacy)
 assert.equal(p.pos.z,117)
 host.restore()
 console.log('OK supply lift, layout round trip, landing and old coordinates')
 // Real canvas ray pick and release. A raised bottle must strike the
 // mattress rather than bypassing it on its way to the room floor.
 globalThis.save=()=>{}
 dragMode=true
 props.wake(p);p.pos.set(376,478,50);props.sync(p)
 a.scene.updateMatrixWorld(true)
 C.reset(true);state.distance=215;state.center.set(376,-478,50);C.place()
 const pointer={clientX:313.5,clientY:313.5,pointerId:7,button:0}
 target.onpointerdown(pointer)
 assert.equal(C.carrying?.key,p.key)
 const first=cam.position.clone()
 wheel(-80)
 assert(first.distanceTo(cam.position)<.001)
 for(let j=0;j<32;j++)wheel(-140)
 for(let j=0;j<78;j++)props.tick()
 assert(p.pos.z>565&&p.z1<cam.position.z-cam.near)
 target.onpointerup({...pointer,type:'pointerup'})
 assert(!props.held)
 for(let j=0;j<210&&!p.sleep;j++)props.tick()
 // The rigid mattress box is at -32, below the soft linen profile.
 assert(p.sleep&&Math.abs(p.z0+32)<.09,'missed mattress '+p.z0)
 host.restore();dragMode=false
 console.log('OK ray pickup, near-plane protection and high fall to mattress')
 a.patient.organs.ensure()
 for(const key of ['heart','colon']){
  const part=a.patient.organs.part(key),mesh=part.mesh
  mesh.updateWorldMatrix(true,false)
  const ix=mesh.geometry.index.array,j=Math.floor(ix.length*.425/3)*3
  const face={a:ix[j],b:ix[j+1],c:ix[j+2]},sample={...face,w:new V(.2,.38,.42)}
  const at=sampleVisceralContact(mesh.geometry.attributes.position.array,sample,new V()).applyMatrix4(mesh.matrixWorld)
  const op={kind:'part',part,face,fine:true}
  const body=loose.begin(op,at),dest=new V(-240,-776,wardCeilingZ-25).sub(at)
  for(let i=1;i<=44;i++){loose.move(op,dest.clone().multiplyScalar(i/44),0,i/44,1,new V());advance(1)}
  advance(12);loose.release(true)
  const height=body.p.z
  assert(height>460,'low '+key+' '+height)
  s.loose=copy(s.loose);loose.hydrate()
  assert(Math.abs(body.p.z-height)<.12)
  if(key==='colon')assert(body.cord.enabled,'lost line at altitude')
  advance(325)
  assert(body.rest&&body.p.z<wardFloorZ+42&&body.p.z>=wardFloorZ,'bad landing '+key+' '+body.p.z)
  loose.restore(key);advance(1)
  console.log('OK organ, reload and landing',key,height.toFixed(2))
 }
 s.marks=[{id:0,p:0,neck:true,cut:true,y:neckLine,x:314}, {id:1,p:1,cut:true,i:7,...cutSite(1,172)}]
 reload()
 const h=spine.head
 Object.assign(h,{x:825,y:816,px:825,py:816,z:0,vz:0,settle:0,spin:0,frame:null})
 C.reset(true)
 Object.assign(state,{distance:182})
 state.center.set(h.x,-h.y,h.z);C.place()
 const orientation=cam.quaternion.clone(),initial=cam.position.clone()
 const world=new V(h.x+14,-h.y,h.z+26),px=world.clone().project(cam)
 C.beginGrip({n:h,c:spine,world},313.5*(1+px.x),313.5*(1-px.y),1)
 wheel(-80);key('ArrowUp')
 assert(grab.height>7&&cam.position.distanceTo(initial)<.001)
 for(let i=0;i<80;i++)wheel(-120)
 const goal=world.clone().add(new V(grab.x-grab.startX,grab.startY-grab.y,grab.height))
 assert(grab.height>wardCeilingZ-1)
 assert(away(goal)>cam.near+49&&cam.quaternion.angleTo(orientation)<.0001)
 assert(goal.clone().project(cam).distanceTo(new V(px.x,px.y,goal.clone().project(cam).z))<.001)
 for(let j=0;j<108;j++)stepHead()
 assert(h.z>wardCeilingZ-3)
 grab=null
 for(let j=0;j<210;j++)stepHead()
 assert(h.z<wardFloorZ+62&&h.z>wardFloorZ+25)
 console.log('OK wheel, keyboard, macro pick projection, head and gravity')
 const c=rig[1].parts.at(-1),edge=c.edges.at(-1),k=.52
 for(const n of c.nodes){n.px=n.x-=419;n.py=n.y+=451}
 const start=new V().set(lerp(edge.a.x,edge.b.x,k),-lerp(edge.a.y,edge.b.y,k),
  lerp(nodeHeight(1,edge.a),nodeHeight(1,edge.b),k))
 C.reset(true);state.center.copy(start);state.distance=1000;C.place()
 C.beginGrip({c,edge,n:edge.b,k,world:start},313.5,313.5,1)
 beginGripLine(grab,cam)
 for(let j=0;j<12;j++){
  const a={x:313.5,y:313.5,d:65,angle:0}
  twistLimb(grab,a,{...a,d:130},cam);C.moveGrip(0,0)
 }
 assert(grab.height>=wardCeilingZ-1)
 steps(102)
 const held=lerp(nodeHeight(1,edge.a),nodeHeight(1,edge.b),k)
 assert(held>wardCeilingZ-49,'limb still limited '+held)
 grab=null
 steps(173)
 assert(c.nodes.every(n=>nodeHeight(1,n)<wardFloorZ+88),'hung above floor')
 console.log('OK touch chord, free wrist, landing',held.toFixed(3))
 const d=trunk.upper
 C.reset(true);state.tilt=Math.PI*.5;state.distance=1000
 d.x=-497;d.y=-325
 const point=new V(314+d.x,-d.frame.cy-d.y,d.z)
 state.center.copy(point);C.place()
 const orientation2=cam.quaternion.clone()
 C.beginGrip({c:spine,n:d,world:point},313.5,313.5,1)
 C.moveGrip(0,-650)
 assert(grab.height>540&&cam.quaternion.angleTo(orientation2)<.0001)
 assert(state.center.z>122,'raised carrier outside side view')
 for(let i=0;i<118;i++)integrateTrunk()
 assert(d.z>540)
 grab=null
 for(let i=0;i<180;i++)integrateTrunk()
 assert(d.z<wardFloorZ+85&&d.frame.grounded)
 console.log('OK side lift and torso landing')
}
