// node tests/continuity.cjs --pin-body
{
 const V=THREE.Vector3,d=trunk.upper
 const rn=x=>+x.toFixed(2)
 let tm=2000
 Object.assign(s,{motion:true,pain:0,loose:{},detail:true,marks:[],footwear:barePair(),physicsSleep:false,softness:100})
 simulation.webBudget=18;avatar=a
 function render(){a.render(tm+=73)}
 function step(n){while(n-->0)simulate()}
 function reset(bed,outfit){
  grab=null;s.roomHidden={bed:!bed};a.ward.syncEquipment()
  resetCarrier()
  for(const id of ids){delete rig[id];delete growing[id]}
  spine.head=vec(314,56);spine.neck=vec(314,111)
  Object.assign(s,{cup:'C',outfit});markRevision++;rebuildRig();step(38);render()
 }
 const C=a.controls,U=a.anchors,pts=makeTouchPoints(THREE,a.model,a.patient,a.loose,a.ward)
 Object.assign(globalThis,{target:{style:{}},reticle:{style:{},classList:{toggle(){}}}})
 function pick(id,y,up=0,x=0){
  const point=id===0?new V(314,y,42):id===3?new V(314,y,29):new V(bindX(id,y),y,5)
  const q=pts.closest(point,49,k=>k===id,true)
  if(!q?.n)throw Error('miss')
  C.beginGrip(q,313,313,1)
  if(!up&&!x)return
  for(let i=1;i<=26;i++){grab.height=grab.zero+up*i/26;grab.x=grab.startX+x*i/26;simulate()}
  step(16);render()
 }
 const pin=(...args)=>{pick(...args);assert(C.canPin());assert(C.pinDrag())}
 const errors=()=>U.rows.map(r=>rn(r.target.distanceTo(r.site.pos)))
 function run(bed,mounts,args,label=''){
  reset(bed,'gym')
  for(const p of mounts)pin(...p)
  const max=U.rows.map(()=>0)
  assert.equal(U.rows.length,mounts.length)
  assert(!C.canPin()&&!C.moving)
  for(let i=0;i<135;i++){
   if(i===30&&args)pick(...args)
   if(i===76){if(grab)letGo(grab,false);grab=null}
   simulate()
   if(i%7===1){
    render()
    const err=errors()
    for(let j=0;j<err.length;j++)max[j]=Math.max(err[j],max[j])
    assert(Number.isFinite(d.z)&&U.rows.length===mounts.length)
    if(i>125)assert(err.every(v=>v<1.6),label+' residual '+err)
   }
  }
  assert(max.every(v=>v<5),label+' peak '+max)
  console.log('OK',label,'peak errors',max)
 }
 run(true,[[1,256,73],[2,255,70]],[3,235,142,86],'wrists')
 run(true,[[3,182,145],[5,370,42]],[2,267,36,117],'mid')
 run(false,[[3,195,135],[0,62,32]],[5,425,123,62],'head')
 run(false,[[6,320,40]],[3,180,180,154],'thigh')
 run(true,[[6,475,77]],[3,251,144,115],'ankle')
 // A topological change replaces the edge but preserves the address.
 reset(true,'gym')
 pin(5,478,74)
 const r=U.rows[0]
 s.marks=[{p:5,id:5,i:7,cut:true,...cutSite(5,392)}];markRevision++;rebuildRig();render()
 assert(U.rows[0]===r&&r.chain.free)
 for(let i=0;i<99;i++){
  simulate()
  if(i%9===0){render();assert(errors()[0]<3)}
 }
 assert(errors()[0]<.45)
 U.clear()
 step(90);render()
 assert(pts.read(r.site)&&r.target.distanceTo(r.site.pos)>30)
 console.log('OK carried anchor across a rebuild, erasing restored free fall')
}
