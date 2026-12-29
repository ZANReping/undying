// node tests/continuity.cjs --cuff-limit
// Use actual projected stitches, the tool controller, grip and storage.
{
 avatar=a
 const C=a.controls,W=a.patient.footwear,H=createHandles(()=>{})
 Object.assign(globalThis,{renderArea:{clientWidth:390},reticle:{style:{}},save(){},sfx(){},say(){},log(){}})
 Object.assign(s,{motion:false,selected:12,outfit:'gym',detail:true,footwear:barePair()})
 for(let i=0;i<50;i++)simulate()
 let t=1400
 function pose(){
  a.render(t+=74)
  a.scene.updateMatrixWorld(true)
  Object.assign(C.state,{turn:-.12,tilt:.19,distance:470})
  C.state.center.set(314,-454,0);C.place()
 }
 function pick(side,shoe=false){
  const slot=W.sides[side],item=shoe?slot.shoe:slot.sock
  const P=item.mesh.geometry.attributes.position
  const v=new THREE.Vector3()
  for(let i=0;i<Math.min(P.count,shoe?1000:420);i+=shoe?11:3){
   v.fromBufferAttribute(P,i).applyMatrix4(item.mesh.matrixWorld).project(C.camera)
   const x=313.5*(v.x+1),y=313.5*(1-v.y),q=C.hit(x,y,true)
   if(q?.attire===item&&(shoe||q.needle.d-item.top<15))return {x,y,q}
  }
 }
 function pull(side,touch,dist,keep=true){
  const point=pick(side)
  assert(point,'No accessible cuff '+JSON.stringify(s.footwear[side]))
  const {x,y,q}=point
  assert(H.start(x,y,q,{pointerType:touch?'touch':'mouse'}))
  const c=H.current,h=W.hold
  assert(h.path&&c.op.fine&&!c.op.blocked)
  // Move a finger along the current screen-space tangent. The excess
  // at the shoe should be discarded, not owed on the next reversal.
  let u=x,v=y
  for(const delta of dist){
   const before=h.arc
   for(let i=0;i<Math.abs(delta);i+=4){
    const dir=h.path.dirs[Math.round(h.arc/4)].clone().applyQuaternion(C.camera.quaternion.clone().invert())
    u+=dir.x*Math.sign(delta)*4/c.scale
    v-=dir.y*Math.sign(delta)*4/c.scale
    H.move(c.start+95+i,u,v)
   }
   if(delta<0)assert(h.arc<before,'Reverse pull failed')
   pose()
  }
  H.finish(keep);pose()
  return h
 }
 const pairs=[['boots','white'],['loafers','short'],['sandals','long'],['slippers','slouch'],
  ['maryjanes','long'],['heels','short',1],['sneakers','black'],['boots','long'],['heels','nude',2]]
 const limits=[]
 for(let index=0;index<pairs.length;index++){
  const side=index%2,[shoe,sock,shoeTone=0]=pairs[index]
  const data=s.footwear[side]={shoe,sock,shoeTone,wear:{}}
  const other=JSON.stringify(s.footwear[1-side])
  pose()
  const item=W.sides[side].sock
  const v=W.sides[side].shoe.mesh.geometry.attributes.leather.array
  let top=Infinity
  for(let i=1;i<v.length;i+=3)top=Math.min(top,v[i])
  const h=pull(side,!!side,[205])
  const d=item.top+data.peel*h.path.length
  assert(top-d>=0&&top-d<4,'Cuff missed rim '+[shoe,d,top])
  assert(data.shoe===shoe&&data.sock===sock)
  assert.equal(data.peel,readPair(JSON.parse(JSON.stringify(s.footwear)))[side].peel)
  const previous=data.peel
  pull(side,!side,[-16],false)
  assert.equal(data.peel,previous)
  pull(side,!side,[25,-8])
  assert((data.peel||0)<previous)
  assert.equal(JSON.stringify(s.footwear[1-side]),other)
  limits.push([shoe,shoeTone,d.toFixed(2)])
 }
 const side=0,data=s.footwear[side],previous=data.peel
 assert(previous>0)
 data.shoe='none';pose()
 assert.equal(W.sides[side].sock.stopped,previous)
 pull(side,true,[8])
 assert(data.peel>previous)
 s.footwear[side]={sock:'short',shoe:'boots',wear:{}}
 pose()
 assert(!pick(side),'Hidden short sock picked through a boot')
 const q=pick(side,true).q
 assert(!H.find(q,false,true)&&H.find(q,true,true).shoe)
 s.selected=1
 assert(H.find(pick(1).q).rip)
 console.log('OK independent shoe rims, actual mouse/touch grips, reverse, cancel, reload and footwear removal',limits)
}
