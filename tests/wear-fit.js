// node tests/continuity.cjs --wear-fit
{
 const {footwear:wear}=a.patient,{props}=a.ward,{loose}=wear
 const V=THREE.Vector3,col=sockColumns+1,slot=wear.sides[0]
 Object.assign(s,{footwear:barePair(),pain:0,detail:true,motion:false})
 const piece=s.footwear[0]
 for(let i=0;i<77;i++)simulate()
 let t=190
 const pose=(style={})=>{
  Object.assign(piece,style)
  a.render(t)
  return slot.sock
 }
 const {bindPoint}=g.attributes
 pose()
 const base=position.array.slice(),faces=[]
 const point=new V(),u=new V(),v=new V(),w=new V()
 const ix=g.index.array,iy=bindPoint.array
 function area(out,P,k){
  point.fromArray(P,3*ix[k])
  return out.crossVectors(u.fromArray(P,3*ix[k+1]).sub(point),v.fromArray(P,3*ix[k+2]).sub(point))
 }
 for(let k=0;k<g.drawRange.count;k+=3){
  const i=ix[k],y=iy[3*i+1]
  if(a.patient.sections.regionAt[i]!==5||y<325||y>530)continue
  const n=area(new V(),base,k)
  if(n.lengthSq()>1e-12)faces.push({n,k,y})
 }
 function checkCuff(top){
  for(const {n,k,y} of faces){
   if(Math.abs(top-y)>23)continue
   const dot=area(w,position.array,k).dot(n)
   assert(dot>0&&dot*dot>=.16*w.lengthSq()*n.lengthSq(),'folded skin at '+top+' vertex '+ix[k])
  }
 }
 const start=pose({sock:'nude',tightness:100}),g0=start.mesh.geometry
 const stream=g0.attributes.position,mat=start.mesh.material
 let previous=0
 for(let top=343;top<=500;top++){
  const item=pose({top})
  assert(item===start&&g0===item.mesh.geometry&&stream===g0.attributes.position&&mat===item.mesh.material)
  assert.equal(item.top,top-518)
  assert.equal(item.field[1],top-518)
  assert.equal(item.pos.length,stream.count*3)
  const geom=g0.drawRange
  assert.equal(geom.start,0)
  assert(geom.count&&(!previous||geom.count<=previous))
  previous=geom.count
  assert(item.pos.every(Number.isFinite)&&item.norm.every(Number.isFinite))
  checkCuff(top)
 }
 console.log('OK all 158 hem positions reuse their buffers with exact height and stable compressed skin')
 for(const sock of ['black','white','nude','fishnet']){
  const item=pose({sock,tightness:0,thickness:8,top:384})
  assert.equal(item.mesh.material.transparent,true)
  const thin=item.pos.slice()
  let strain=0
  for(let i=0;i<base.length;i++)strain=Math.max(strain,Math.abs(base[i]-position.array[i]))
  assert(strain<.0001,'loose cuff still pressing '+strain)
  pose({thickness:120})
  let growth=0,n=0
  for(let i=0;i<thin.length;i+=3){
   if(item.field[i+1]<-110||item.field[i+1]>-51)continue
   growth+=u.fromArray(thin,i).distanceTo(v.fromArray(item.pos,i));n++
  }
  assert(n>800&&growth/n>.33,'thickness has no effect')
  pose({tightness:100})
  for(let i=0;i<base.length;i++)strain=Math.max(strain,Math.abs(base[i]-position.array[i]))
  assert(strain>1,'tight cuff has no effect')
  for(const peel of [.1,.47,.89]){
   pose({peel})
   assert(item.pos.every(Number.isFinite))
   checkCuff(item.top+peel*(item.end-item.top+11)+518)
  }
  delete piece.peel
 }
 console.log('OK all four sheer variants, independent thickness and compression, paused removal')
 // The right side of the image showed a crescent of exposed skin on
 // the kneecap at an oblique angle, especially in the lower LOD.
 const c=a.controls,ray=new THREE.Raycaster()
 c.reset(true);c.state.center.set(314,-388,-10)
 Object.assign(c.state,{distance:177,tilt:.27,turn:.29,roll:-.29});c.place()
 for(const thickness of [8,40]){
  Object.assign(s.footwear[1],{sock:'black',thickness})
  pose();a.scene.updateMatrixWorld(true)
  const sock=wear.sides[1].sock
  for(const far of [false,true]){
   sock.distanceView(far)
   for(const [x,y] of [[518,392],[499,333],[518,383],[516,411]]){
    ray.setFromCamera({x:x/360-1,y:1-y/360},c.camera)
    const cloth=ray.intersectObject(sock.mesh,false)[0]
    const skin=ray.intersectObject(a.patient.mesh,false)[0]
    assert(cloth&&skin&&skin.distance-cloth.distance>.07,'knee coverage '+[x,y,thickness,far])
   }
  }
 }
 c.reset();s.footwear[1].sock='none'
 console.log('OK oblique knee clearance at 8 D and 40 D, full and distant meshes')
 const long=pose({sock:'long',top:436,tightness:50}).pos.slice()
 const slouch=pose({sock:'slouch'})
 assert.equal(long.length,slouch.pos.length)
 const peaks=[],phases=[]
 for(let k=0;k<8;k++){
  const profile=[]
  for(let i=3*k*6;slouch.field[i+1]<-5;i+=3*col){
   const d=u.fromArray(long,i).distanceTo(v.fromArray(slouch.pos,i))
   profile.push(d)
  }
  const ridges=profile.map((d,i)=>i).filter(i=>profile[i]>2.45&&profile[i]>profile[i-1]&&profile[i]>profile[i+1])
  phases.push(ridges[0]);peaks.push(ridges.length)
 }
 assert(Math.min(...peaks)>=3,'cylindrical slouch sock '+peaks)
 assert(Math.max(...phases)-Math.min(...phases)>=2,'folds are parallel rings')
 console.log('OK slouch hem and oblique folds',peaks.join(' '))
 const heights=[489,494,484,498]
 const saveShape=[]
 for(const [sockTone,y] of heights.entries()){
  const item=pose({sock:'short',sockTone})
  assert.equal(item.top,y-518)
  let lo=Infinity,hi=-Infinity
  for(let i=1;i<3*sockColumns;i+=3){lo=Math.min(lo,item.pos[i]);hi=Math.max(hi,item.pos[i])}
  saveShape.push(hi-lo)
 }
 assert(saveShape[2]>saveShape[0]+1&&saveShape[3]>saveShape[0]+3)
 console.log('OK four short socks, measured rim contours',saveShape.map(v=>v.toFixed(2)))
 // Allow different colours of an existing item to remain in the room.
 // Removing or repairing another pair never updates this bundle's chart.
 for(const tone of [1,2]){
  piece.wear.long=[[-61,.31,10,.05]]
  pose({shoe:'loafers',sock:'long',shoeTone:tone,sockTone:tone,top:397+8*tone,tightness:tone*33})
  const before=readPair(s.footwear)
  piece.sock=piece.shoe='none'
  loose.fromCloset(before);pose()
  assert.equal(loose.live.size,tone*2)
  assert.equal(s.floorWear.length,tone*2)
 }
 delete piece.wear.long
 const tick=n=>{while(n--)props.tick()}
 for(const [j,{p,item}] of [...loose.live.values()].entries()){
  props.begin(p,p.pos)
  props.move(-174,633+j*89,114)
  props.turn(new V(1,0,0),.79)
  tick(91);props.release();tick(245)
  const m=new THREE.Matrix4().compose(p.pos,p.q,new V(1,1,1)).multiply(item.mesh.matrix)
  const P=item.mesh.geometry.attributes.position
  let min=Infinity
  for(let i=0;i<P.count;i++)min=Math.min(min,u.fromBufferAttribute(P,i).applyMatrix4(m).z)
  assert(p.sleep&&Math.abs(min-wardFloorZ)<.67,p.key+' floor clearance '+(min-wardFloorZ))
 }
 s.floorWear=JSON.parse(JSON.stringify(s.floorWear));loose.sync()
 for(const {row,item,p} of loose.live.values()){
  assert.equal(item.kind==='shoe'?item.tone:item.style.sockTone,row.sockTone)
  assert(p.sleep&&props.items.has(p.key))
  if(item.kind==='sock'){
   assert.equal(item.style.top,397+8*row.sockTone)
   assert.equal(item.style.tightness,row.sockTone*33)
   assert.equal(item.mesh.children.length,1)
  }
 }
 pose({sock:'long',shoe:'loafers',shoeTone:2,sockTone:1})
 assert.equal(loose.live.size,2)
 for(const {row} of loose.live.values())assert(row.kind==='shoe'?row.shoeTone===1:row.sockTone===2)
 loose.clear();assert.equal(loose.live.size,0)
 console.log('OK same model in different dyes, tear snapshot, physical drops, restore and selective redress')
}
