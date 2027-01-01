// A gesture owns one ink mask and any attachments it crossed. Keep
// descriptors only, never references to disposed geometry or textures.
function makeEraser(T,ink,bonds,controls){
 const layers={all:'全部',items:'固定物',brush:'颜料',tattoo:'刺青'}
 const history=[],point=new T.Vector3()
 let current=null,config,armed=0
 function set(a){config=a;armed=0;if(!Object.hasOwn(layers,a.layer))a.layer='all'}
 function items(){return config.layer==='all'||config.layer==='items'}
 function reset(){history.length=0;current=null;armed=0}
 function field(){return avatar.field}
 // Editor picking runs only for this tool, between the camera and the
 // first opaque surface. The centre of a wrapped hoop can be inside
 // a finger, so test the deformed path itself. Tape uses its drawn grid.
 function hit(ray,limit){
  if(!config||!items())return
  const kit=field()
  const fixed=avatar.anchors
  if(!bonds.pins.length&&!kit.live.size&&!kit.threads.size&&!fixed?.rows.length)return
  const radius=Math.min(24,.5*config.size)
  let best=Infinity,depth=Infinity,match
  const o=ray.origin,d=ray.direction
  function probe(row,x,y,z,pad){
   const a=x-o.x,b=-y-o.y,c=z-o.z,t=a*d.x+b*d.y+c*d.z
   // World pins are on-screen targets even when the anchored surface
   // rotates away. Only this mark may be picked through a foreground.
   if(t<0||!row.worldPin&&t>limit+pad+.56)return
   const r=(a-t*d.x)**2+(b-t*d.y)**2+(c-t*d.z)**2
   if(r>(radius+pad)**2)return
   const gap=Math.max(0,Math.sqrt(r)-pad)
   if(gap>best+.03||gap>=best-.03&&t>=depth)return
   best=gap;depth=t;match=row
  }
  const pos=(row,v,pad)=>probe(row,v.x,v.y,v.z,pad)
  if(fixed)for(const row of fixed.rows)pos(row,row.target,fixed.radius(o.distanceTo(point.set(row.target.x,-row.target.y,row.target.z))))
  if(match)return {world:ray.at(depth,point).clone(),distance:depth,erasable:match,p:-1}
  for(const row of bonds.pins){
   if(!row.mesh.visible||row===bonds.first)continue
   if(row.tie){
    if(row.cable)for(const p of row.cable.points)pos(row,p,row.cable.radius+.24)
   }else{
    const g=row.mesh.geometry,A=g.attributes.position.array
    const end=row.b||row.data.lid?A.length:3*(row.a.film?.points.length||1)
    for(let k=0;k<end;k+=3)probe(row,A[k],A[k+1],A[k+2],.63)
   }
   pos(row,row.a.pos,.7)
   if(row.b)pos(row,row.b.pos,.7)
  }
  for(const list of [kit.live,kit.threads])for(const row of list.values()){
   if(!row.active)continue
   for(const p of row.spots)pos(row,p,row.clip?2.65:.81)
   for(const curve of row.lines)for(const p of curve.points)pos(row,p,row.mark?.46:1.23)
   if(row.end)pos(row,row.end.pos,5.1)
  }
  if(match)return {world:ray.at(depth,point).clone(),distance:depth,erasable:match,p:-1}
 }
 function start(bulk=false){
  armed=0
  const layer=config.layer
  current={rows:[],layer,last:null,ink:layer==='items'||bulk?null:ink.begin(24,config)}
 }
 function take(row){
  if(row.worldPin){
   const edit=avatar.anchors.detach(row)
   if(edit)current.rows.push(edit)
   return
  }
  const bond=!!row.data.type
  const edit=(bond?bonds:field()).detach(row)
  if(!edit)return
  edit.bond=bond
  current.rows.push(edit)
  if(edit.mark)current.changed=true
 }
 function dab(q){
  if(!current)return
  if(q?.erasable&&items()){
   take(q.erasable);current.last=null
   return
  }
  if(!current.ink||!q?.anchor){current.last=null;return}
  ink.strokeAt(q,config.size*.5,!!current.last)
  current.last=q
 }
 function stroke(fromX,fromY,x,y,q){
  // On a coalesced event sample between the two pointer positions.
  // Keep the real hit test and its occlusion rules for every sample.
  const d=Math.hypot(x-fromX,y-fromY)
  if(d<.35)return
  const gap=Math.max(4,Math.min(13,config.size*.39))
  const n=Math.min(12,Math.ceil(d/gap))
  for(let j=1;j<n;j++)dab(controls.hit(lerp(fromX,x,j/n),lerp(fromY,y,j/n),true))
  dab(q)
 }
 function restore(edit){
  if(edit.blood)avatar.workshop?.blood?.restore(edit.blood)
  if(edit.ink)ink.undo(24,edit.ink)
  for(let i=edit.rows.length-1;i>=0;i--){
   const patch=edit.rows[i]
   ;(patch.worldPin?avatar.anchors:patch.bond?bonds:field()).reattach(patch)
  }
  if(edit.changed)drawWounds()
 }
 function finish(ok,bulk=false){
  const edit=current
  if(!edit)return
  current=null;edit.last=null
  if(!bulk&&edit.ink&&!ink.end(ok))edit.ink=null
  if(!ok){restore(edit);return}
  if(!edit.ink&&!edit.rows.length&&!edit.blood)return '没有可清除的内容。'
  if(edit.changed)drawWounds()
  history.push(edit)
  if(history.length>16)history.shift()
  const n=edit.rows.length
  const msg=[n?'已移除 '+n+' 件固定物':'',edit.ink?(edit.layer==='tattoo'?'已擦除刺青':edit.layer==='brush'?'已擦除颜料':'已擦除着色'):'',edit.blood?'已清除血污':''].filter(Boolean).join('，')+'。'
  log('橡皮擦',msg);save()
  return msg
 }
 function clear(confirmed=false){
  if(current)return
  const now=performance.now()
  if(!confirmed&&(!armed||armed<now)){
   armed=now+4500
   return '再点一次，清除全场'+(config.layer==='all'?'固定物与着色':layers[config.layer])+'。'
  }
  start(true)
  if(items()){
   const kit=field()
   for(const row of avatar.anchors?.rows.slice()||[])take(row)
   for(const row of bonds.pins.slice())take(row)
   for(const row of kit.live.values())take(row)
   for(const row of kit.threads.values())take(row)
  }
  if(config.layer!=='items')current.ink=ink.wipe(config.layer)
  if(config.layer==='all')current.blood=avatar.workshop?.blood?.clear()
  return finish(true,true)
 }
 function clearBlood(){
  if(current)return
  const blood=avatar.workshop?.blood?.clear()
  if(!blood)return '没有可清除的血污。'
  current={rows:[],blood}
  return finish(true,true)
 }
 // The rail has its own confirmation panel. Use the very same undo
 // entry, without changing the eraser brush's selected layer or size.
 function clearAll(){
  const previous=config
  config={layer:'all'}
  try{return clear(true)}
  finally{config=previous}
 }
 function undo(){
  armed=0
  const edit=history.pop()
  if(!edit)return false
  restore(edit);save()
  return true
 }
 return {layers,set,reset,hit,start,dab,stroke,finish,undo,clear,clearAll,clearBlood,get armed(){return armed}}
}
