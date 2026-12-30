// A detached shoe or stocking lives in the same physical scene
// as the supplies and furniture. Save the actual size, dye and tears at release.

function makeLooseWear(T,pattern){
 const V=T.Vector3,Q=T.Quaternion,props=simulation.props,live=new Map()
 const valid=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite)
 const qSole=new Q().setFromAxisAngle(new V(1,0,0),sockBend),query=makeTriangleQuery(T)
 const identity=new Q(),inverse=new Q(),direction=new V()
 // Retain pre-variant keys for existing supports and saved timers.
 // A red and a blue pair may be on the floor at the same time.
 const toneOf=(part,kind)=>kind==='shoe'?part.shoeTone:part.sockTone
 const keyOf=(id,kind,key,style)=>{
  const tone=toneOf(style,kind)
  return 'wear-'+id+'-'+kind+'-'+key+(tone?'-'+tone:'')+
   (style.band?'-band-'+style.band.low+'-'+style.band.high:'')
 }
 const worn=row=>{
  const piece=s.footwear[row.id-5]
  // A loose band coexists with the rest of its sock. Replacing that
  // sock in the closet clears its old bands in the same way as tears.
  if(row.band&&piece.bands?.some(([key,low,high,v])=>key===row.key&&low===row.band.low&&high===row.band.high&&Math.abs(v)===1))return false
  return piece[row.kind]===row.key&&toneOf(footStyle(piece),row.kind)===toneOf(row,row.kind)
 }
 const within=(v,min,max)=>v.clamp(new V(wardWalk.x0,wardWalk.y0,min),new V(wardWalk.x1,wardWalk.y1,max))
 let book=null
 const occupied=new Map()
 // A tweezer selects a material point on the live triangle. The render
 // mesh can switch LOD after the pick, but its vertex buffer stays put.
 function sample(out,P,k){
  const {a,b,c,u,v,w}=k
  return out.set(P[a]*u+P[b]*v+P[c]*w,P[a+1]*u+P[b+1]*v+P[c+1]*w,P[a+2]*u+P[b+2]*v+P[c+2]*w)
 }
 function findPinch(q){
  const entry=live.get(q.patch.userData.looseKey)
  if(!entry||entry.item.mesh!==q.patch||!q.triangle||entry.p.fixed)return null
  return {kind:'knit',entry,label:entry.p.label,text:entry.p.label+' · 夹住织点'}
 }
 function beginPinch(h){
  const {p,item}=h.op.entry,q=h.origin,P=item.pos,{a,b,c}=q.triangle
  const at=q.world.clone();at.y=-at.y
  at.sub(p.pos).applyQuaternion(inverse.copy(p.q).invert())
  const v=new V()
  T.Triangle.getBarycoord(at,new V().fromArray(P,3*a),new V().fromArray(P,3*b),new V().fromArray(P,3*c),v)
  if(v.x<-.001||v.y<-.001||v.z<-.001)v.set(1,0,0)
  // Activation waits for actual travel. A tap or cancelled orbit
  // must not wake, unfold or throw an object resting on the floor.
  h.stitch={a:3*a,b:3*b,c:3*c,u:v.x,v:v.y,w:v.z,offset:new V(),pad:new V(),roll:0}
 }
 function followPinch(h,out){
  const {p,item}=h.op.entry
  sample(out,item.pos,h.stitch).applyQuaternion(p.q).add(p.pos)
  out.y=-out.y
  return out
 }
 function movePinch(h,motion,cam){
  const entry=h.op.entry,{p,item}=entry,k=h.stitch
  if(live.get(p.key)!==entry||p.fixed)return -1
  if(!k.grasp){
   if(props.held&&props.held!==p)return -1
   k.start=sample(new V(),item.pos,k).applyQuaternion(p.q).add(p.pos)
   props.begin(p,k.start)
   k.grasp=p.grasp;k.engaged=p.startedGrounded||p.grounded?0:1;p.pincer=k
  }
  if(props.held!==p||k.grasp!==p.grasp)return -1
  const at=k.start,travel=motion.length()
  const view=direction.set(0,0,1).applyQuaternion(cam.quaternion)
  const lift=5*footSoft(1,27,travel)*footSoft(.32,.87,Math.abs(view.z))
  const rim=rimAssist(at.x,at.y,at.x+motion.x,at.y-motion.y,p.z0,travel,Math.abs(view.z))
  const z=at.z+motion.z,rise=clamp(h.raise+Math.max(lift,rim),wardFloorZ-z,wardCeilingZ-z)
  if(Math.abs(view.z)>.51)motion.addScaledVector(view,rise/view.z)
  else motion.z+=rise
  const target=h.offset.copy(motion);target.y=-target.y
  target.add(at);within(target,wardFloorZ,wardCeilingZ)
  if(h.roll!==k.roll){
   view.y=-view.y
   props.turn(view,h.roll-k.roll)
   k.roll=h.roll
  }
  // Spend the first few millimetres on stretching a small patch of
  // yarn. Once taut, transfer travel to the existing collision body.
  const ease=clamp(item.yarn.stretch*5.6,4.4,8)
  k.offset.subVectors(target,at)
  const dist=k.offset.length()
  k.engaged=Math.max(k.engaged,footSoft(6,25,dist),footSoft(.03,.42,Math.abs(k.roll)))
  k.offset.multiplyScalar(ease*Math.tanh(.86*dist/ease)/(dist||1))
  props.move(target.x-k.offset.x,target.y-k.offset.y,target.z-k.offset.z)
  return Math.min(1,dist/(ease*1.8))
 }
 function endPinch(h,keep){
  const p=h.op.entry.p
  if(props.held!==p||p.grasp!==h.stitch.grasp)return
  props.release(keep)
 }

 // The shoe is authored in ankle coordinates. Use its actual sole normal
 // as the vertical body axis. Reflection for the opposite foot stays on
 // the mesh only, never in a dynamic body's unit quaternion.
 // Transfer the existing geometry and GPU material to a clean
 // object without the worn shoe's leg references or picking callback.
 function releasedShoe(source){
  const {id,key,tone,pads}=source,{geometry,material,name}=source.mesh
  const mesh=new T.Mesh(geometry,material)
  mesh.name=name;mesh.castShadow=mesh.receiveShadow=true
  mesh.matrixAutoUpdate=false
  source.detach()
  source.transferred=true
  const full=geometry.userData.surfaceCount
  return {id,key,tone,pads,mesh,kind:'shoe',distanceView(on){
   geometry.setDrawRange(on?full:0,on?geometry.index.count-full:full)
  }}
 }
 function shoe(row,source){
  const {id,key}=row,sign=side(id),sport=key==='sneakers',boot=key==='boots',slide=key==='slippers',open=key==='sandals'||slide
  const mary=key==='maryjanes',high=key==='heels',post=high?heelPosts[row.shoeTone]:0
  const pivot=boot?new V(0,9,-12):new V(0,slide?35:27,slide?-35:high?-34:open?-32:-29)
  const item=source?releasedShoe(source):makeShoe(T,id,key,pattern(id),row.shoeTone,!!row.snug),{mesh}=item
  mesh.userData.snug=!!row.snug
  const axes=new T.Matrix4().makeRotationFromQuaternion(qSole.clone().invert())
  mesh.matrix.makeScale(sign,1,1).multiply(axes).setPosition(-pivot.x,-pivot.y,-pivot.z)
  mesh.matrixWorldNeedsUpdate=true
  const shapes=[]
  function fit(x,y,z,w,d,h,round=4,q=identity){
   if(high)z-=archDrop(post-6.43,y,-z)
   shapes.push({center:[x*sign-pivot.x,y-pivot.y,z-pivot.z],size:[w,d,h],round,q})
  }
  // Separate heel and forefoot supports let the arched outsole rock.
  // Keep the volume over a sandal open, apart from its actual straps.
  const base=slide?[3.73,6.85,4.85,5.4][row.shoeTone]:0
  const heel=boot?49:sport?45.4:slide?36+base:open?39.7:high?41.2:mary?48.4:46.8
  const tip=sport?51:slide?44.3+base:open?47.65:high?46.7:48.6
  fit(-.6,open?5:3.5,4.05-heel,open?21.6:23.3,open?23:26,8.1,2.3)
  if(high){
   // Split the flared neck and the tip. The arch beneath the waist
   // remains open even when the shoe is lying on its side.
   const block=row.shoeTone===2
   fit(-.6,5,-heel-3.8,18.4,19,8.1,2.45)
   fit(-.6,7,-heel-3.8-post*.5,block?16:3.1,block?20:4.2,post-7.6,1.3)
  }
  fit(-.22,23,3.94-(tip-(open?4:2.6)),24.2,22,7.88,2.3)
  fit(-.71,42,4.18-tip,30.3,26,8.36,2.3)
  fit(-2.55,open?57:58,5.42-tip,26,open?14:16,8.18,2.6)
  if(slide&&!row.shoeTone){
   fit(-6,47.5,-33,2.1,2.6,19,1)
   for(const s of [-1,1])fit(s*9,30,-19,5.5,23,8,2)
  }else if(open){
   if(slide&&row.shoeTone===1)fit(-1,53,-32.3,29,22,21.5,7)
   fit(-1,36,-21,26.9,22,6.2,2.6)
   for(const s of [-1,1])fit(-.88+s*12.82,36,-31.6,4.1,23.1,17,1.94)
   if(!slide){
    fit(-.71,10,-4.9,20.9,20,12,5)
    fit(-.6,9,-23,21.6,8,20,3)
   }
  }else{
   fit(-.8,5,boot||sport?-21:-26,24.8,30,boot||sport?43:34,6)
   if(high||mary){
    for(const s of [-1,1])fit(s*11.4,27,-30.7,4.7,30,20,2.1)
    if(mary||row.shoeTone===3)fit(-.31,20,-8.4,21,10,9,3)
    if(high&&row.shoeTone===1)fit(-.2,0,2,19,18,9,3)
   }else fit(-.31,27,sport?-21:-24,27.7,30,sport?42:36,7)
   fit(-1,45,-31,31.1,25,23.6,7)
   fit(-2.5,56,-32.4,29,19.6,18.5,7)
  }
  if(boot){
   // Follow the tilted shaft in the ankle basis, with room for the
   // raised, buckled cuff and a tapered ankle below it.
   const axis=qSole.clone().invert()
   fit(.48,-15*soleC,15*soleD,24.9,46,25.4,7,axis)
   fit(.53,-52*soleC,52*soleD,28.5,43,28.9,9,axis)
   fit(1.25,-89*soleC,89*soleD,37.3,40.5,36.5,11,axis)
  }
  return {item,shapes,pivot,mass:boot?2.43:sport?.93:slide?.46:high?.98:mary?1.07:open?.56:1.25}
 }
 // The toe box, straps and raised buckle can all become supports if the
 // shoe tips over. Keep the exposed samples of the actual shoe, in its
 // own frame. One shared cache per style avoids rebuilding on redress.
 const supports=new Map()
 function fitShoe(p,mesh){
  const base=p.key+(mesh.userData.snug?'/snug':'')
  let hull=supports.get(base)
  if(!hull){
   const vertices=mesh.geometry.attributes.leather.array,seen=new Set(),axis=new V()
   const M=mesh.matrix
   // A small patch of neighbouring stitches shares a tight bound.
   // Reject whole patches whose best corner cannot beat this support.
   const block=3*48,boxes=new Float32Array(Math.ceil(vertices.length/block)*6)
   for(let j=0,k=0;j<vertices.length;j+=block,k+=6){
    let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
    const end=Math.min(vertices.length,j+block)
    for(let i=j;i<end;i+=3){
     const x=vertices[i],y=vertices[i+1],z=vertices[i+2]
     x0=Math.min(x0,x);x1=Math.max(x1,x)
     y0=Math.min(y0,y);y1=Math.max(y1,y)
     z0=Math.min(z0,z);z1=Math.max(z1,z)
    }
    boxes[k]=x0;boxes[k+1]=y0;boxes[k+2]=z0;boxes[k+3]=x1;boxes[k+4]=y1;boxes[k+5]=z1
   }
   hull=[]
   for(let i=-6;i<152;i++){
    if(i<0)axis.setScalar(0).setComponent((-i-1)>>1,i%2?1:-1)
    else{
     const z=1-2*i/151,r=Math.sqrt(1-z*z),a=i*2.39996
     axis.set(r*Math.cos(a),r*Math.sin(a),z)
    }
    let best=-Infinity,k=0
    const {x,y,z}=axis,hx=x>0?3:0,hy=y>0?4:1,hz=z>0?5:2
    for(let j=0,l=0;j<vertices.length;j+=block,l+=6){
     if(x*boxes[l+hx]+y*boxes[l+hy]+z*boxes[l+hz]<=best)continue
     const stop=Math.min(vertices.length,j+block)
     for(let m=j;m<stop;m+=3){
      const d=x*vertices[m]+y*vertices[m+1]+z*vertices[m+2]
      if(d>best){best=d;k=m}
     }
    }
    if(seen.has(k))continue
    seen.add(k)
    hull.push(new V().fromArray(vertices,k).addScaledVector(axis,-.63).applyMatrix4(M))
   }
   supports.set(base,hull)
  }
  for(const point of p.samples)point.r*=.77
  for(const local of hull)p.samples.push({local,r:.82,at:new V()})
  p.sampleBounds=()=>{
   for(let j=p.samples.length-hull.length;j<p.samples.length;j++){
    const {at,r}=p.samples[j]
    p.x0=Math.min(p.x0,at.x-r);p.x1=Math.max(p.x1,at.x+r)
    p.y0=Math.min(p.y0,at.y-r);p.y1=Math.max(p.y1,at.y+r)
    p.z0=Math.min(p.z0,at.z-r);p.z1=Math.max(p.z1,at.z+r)
   }
  }
  props.sync(p)
 }
 function sock(row){
  const {id,key}=row,sign=side(id),slouch=key==='slouch',liner=key==='liner',sheer=sheerSock(key)
  const band=row.band,slen=band?clamp((band.end-band.top-53)/140,0,1.06):clamp((489-row.top)/140,0,1.06)
  const weight=liner?-.48:slouch?1.24:sheer?(row.thickness-40)*.007:0
  const holes=(Array.isArray(row.tears)?row.tears:s.footwear[id-5].wear?.[key]||[])
   .slice(0,24).filter(t=>valid(t,4)&&t[2]>0&&t[2]<=24)
  // Use the original stitch and tear chart, but release all skin anchors.
  const item=makeStocking(T,id,pattern(id),key,holes,null,true,footStyle({...row,sock:key}),band)
  const {mesh,pos,field}=item,top=band?.top??item.top,end=band?.end??item.end
  if(band)mesh.name+=' · 袜段'
  mesh.material.side=T.DoubleSide
  // Course distance is measured on the dressed pattern. Empty knit
  // contracts, but it still has a calf, an ankle, a heel and a toe.
  // A long stocking must not use the dimensions of a rolled cuff.
  const span=Math.max(9,end-top),soft=sheer?.95-(row.thickness-8)*.0037:slouch?.46:.56
  const len=span*(liner?.765:slouch?.623:.643-.037*soft+.022*slen)
  const stretch=1.106+.41*soft+.013*slen+.00067*(50-row.tightness)
  const bandScale=band?.58+.42*footSoft(8,41,span):1
  const depth=(4.18+weight*.55+.19*slen)*bandScale,wide=(11.3+weight*.91+slen*1.47)*bandScale
  const count=19,last=count-1,spacing=len/last
  let initial=Number.isFinite(row.roll)?clamp(row.roll,3,span*.62):span*.438
  const B=pos.length-3,stride=3*(sockColumns+1)
  const local=new Float32Array(pos.length),relief=new Float32Array(pos.length/3)
  const weights=new Float32Array(relief.length),floors=new Float32Array(relief.length/(sockColumns+1)+1)
  // Follow the same heel and cuff as the material chart. Thicker knit
  // keeps a rounder section and a stacked sock retains its oblique folds.
  const cuff=v=>footSoft(12,4,span*v)
  const heel=v=>Math.exp(-(((top+span*v-4)/13)**2))
  const foot=v=>footSoft(2,54,top+span*v)
  const taper=v=>Math.sqrt(Math.max(.0001,1-footSoft(51,71,top+span*v)))
  const breadth=v=>wide*(.824+.139*footSoft(-16,-77,top+span*v)+.123*foot(v)+.172*heel(v)+.12*cuff(v))*taper(v)
  const thickness=v=>depth*(.885+.49*cuff(v)+.36*heel(v)+.12*foot(v))*taper(v)
  const puff=slouch?puffCourses(top,row):null
  for(let k=0;k<B;k+=3){
   const a=k/3%(sockColumns+1)===sockColumns?0:field[k]
   const d=field[k+1]-top,v=clamp(d/span,0,1)
   const ridge=Math.sin(4*a+8*v)+.49*Math.cos(2*a-16*v)
   const tier=slouch?(d-puff.start)/puff.step:-1
   const wave=Math.sin((tier>=0&&tier<=puff.count?2*Math.PI*tier:d*.276)+.62*ridge+.39*Math.sin(a+13*v))
   const tab=key==='short'&&row.sockTone===3?1.74*Math.cos(a):0
   const scallop=(key==='short'||liner)&&row.sockTone===2||sheer&&row.lace?-.69*Math.cos(8*a):0
   const fade=taper(v),edge=cuff(v)
   const bulge=1+(slouch?.112:.042)*wave+.026*ridge+.021*Math.sin(8*a+4*v)
   const ca=Math.cos(a),sa=Math.sin(a)
   local[k]=sign*breadth(v)*bulge*sa
   local[k+1]=(tab+scallop)*edge+fade*(.39*ridge+.65*Math.cos(a+v*6.2)*(1-edge))
   local[k+2]=thickness(v)*bulge*ca*(.94+.15*sa*sa)+fade*(.52*wave-.41*Math.sin(.27*d))
   // A scoop offsets the front stitches, not the shared centre of
   // the row. Retain the closed heel and the full contact length.
   if(liner)local[k+1]+=(row.sockTone===0?.31:.26)*len*footSoft(-.72,.92,ca)*(1-v)
   relief[k/3]=v
  }
  relief[B/3]=1
  const nodes=Array.from({length:count},(_,j)=>{
   const at=j/last
   return {c:new V(0,(at-.5)*initial,0),prev:new V(),v:new V(),u:new V(),n:new V(),goal:new V(),at,
    width:breadth(at),depth:thickness(at),heel:heel(at),foot:foot(at)}
  })
  // Keep the existing prop owner. Its rounded contacts and support probes
  // now travel with short runs of cloth, including when the toe folds back.
  const shapes=Array.from({length:last},(_,j)=>({
   center:[0,initial*((j+.5)/last-.5),0],size:[2*wide,initial/last,2*depth],round:2.6
  }))
  const up=new V(),kick=new V(),old=new V(),gravity=new V(),base=new V(),change=new V()
  const high=new Float64Array(count),across=new V()
  const tangent=new V(),pin=new V(),actual=new V(),tmp=new V(),plane=new V(0,1,0)
  const along=new V(),lateral=new V(),normal=new V(),basis=new T.Matrix4(),heading=new V(),lastGoal=new V()
  let knot=null
  let heldAt=null,grip=0,origin=0,tension=0,comp=0,damp=0,unfold=0,slide=0,settle=0
  let wasHeld=false,edgeZ=0,trail=0
  const tail=count*6,slots=tail+16
  const saved=valid(row.knit,slots)
  if(Number.isFinite(row.comp))comp=clamp(row.comp,0,.4)
  if(saved){
   const a=row.knit
   for(let j=0;j<count;j++){
    nodes[j].c.fromArray(a,j*6).clampLength(0,330)
    nodes[j].v.fromArray(a,j*6+3).clampLength(0,12)
   }
   tension=clamp(a[tail],0,1)
   grip=clamp(Math.round(a[tail+1]),0,B/3)*3
   origin=relief[grip/3]
   pin.fromArray(a,tail+2).clampLength(0,320)
   damp=clamp(a[tail+5],-.14,.14)
   plane.fromArray(a,tail+6).normalize()
   unfold=clamp(a[tail+9],0,1);slide=clamp(a[tail+10],0,1)
   settle=clamp(a[tail+11],0,1);edgeZ=a[tail+12]
   old.fromArray(a,tail+13).clampLength(0,19)
   wasHeld=tension>0
   if(tension){
    if(valid(row.stitch,6)){
     const [a,b,c,u,v,w]=row.stitch
     if([a,b,c].every(i=>i>=0&&i<=B&&i%3===0)&&Math.min(u,v,w)>=-.001&&Math.abs(u+v+w-1)<.001)
      knot={a,b,c,u,v,w}
    }
    stitch()
   }
  }else{
   // Migrate the former twelve-ring bundle and the earlier sway pose.
   // Keep the direction of a saved fold but relax its shortened courses.
   if(valid(row.knit,78)){
    tmp.fromArray(row.knit,66).sub(change.fromArray(row.knit))
    if(tmp.lengthSq()>1)plane.copy(tmp).normalize()
   }
   if(valid(row.sway,3)){
    tmp.fromArray(row.sway).clampLength(0,6)
    for(const n of nodes)n.c.addScaledVector(tmp,1.88*(n.at-.53)**2)
    delete row.sway
   }
  }
  // Sample the last worn pose in the same course coordinates as the
  // free yarn. A stocking coming off the toes can be only a few courses
  // long. Starting it at its wardrobe length would teleport both ends.
  // A save is made at pointer-up, before the first gravity tick. Keep
  // a short-lived snapshot of the compressed knit until it unfolds.
  // The physics state remains the nineteen live courses in row.knit.
  let packed
  if(saved&&row.roll&&typeof row.fold==='string'&&row.fold.length===8*pos.length/3){
   try{
    const bytes=atob(row.fold)
    if(bytes.length===2*pos.length){
     packed=new Float32Array(pos.length)
     for(let i=0;i<packed.length;i++)
      packed[i]=((bytes.charCodeAt(i*2+1)<<24|bytes.charCodeAt(i*2)<<16)>>16)/512
    }
   }catch{delete row.fold}
  }
  function saveFold(){
   const bytes=new Uint8Array(2*packed.length)
   for(let i=0;i<packed.length;i++){
    const value=clamp(Math.round(packed[i]*512),-32768,32767)
    bytes[2*i]=value;bytes[2*i+1]=value>>8
   }
   let text=''
   for(let i=0;i<bytes.length;i+=4096)text+=String.fromCharCode(...bytes.subarray(i,i+4096))
   row.fold=btoa(text)
  }
  function unseat(source,group){
   const A=source.pos
   if(A.length!==pos.length)return
   const inv=group.quaternion.clone().invert()
   packed=new Float32Array(A.length)
   // Vertices of the adjacent pieces are absent from the draw call.
   // Extend each boundary sample along its own unused wale, so hidden
   // samples cannot pull a knot, contact or saved pose across the room.
   const segment=band&&source.bands[band.part]
   for(let k=0;k<=B;k+=3){
    let from=k
    if(segment&&source.partitions[k/3]!==band.part){
     const col=k/3%(sockColumns+1)
     from=segment.stop[col]<0?segment.first*3:
      clamp(Math.floor(k/stride),segment.start[col],segment.stop[col])*stride+3*col
    }
    tmp.fromArray(A,from).sub(group.position).applyQuaternion(inv).toArray(packed,k)
   }
   let index=0,length=0
   for(let j=0;j<count;j++){
    const a=nodes[j]
    while(index+stride<B&&relief[(index+stride)/3]<=a.at)index+=stride
    if(j===last&&(!segment||segment.cap))a.c.fromArray(packed,B)
    else{
     a.c.setScalar(0)
     for(let k=0;k<sockColumns;k++)a.c.add(tmp.fromArray(packed,index+3*k))
     a.c.multiplyScalar(1/sockColumns)
    }
    if(j)length+=a.c.distanceTo(nodes[j-1].c)
   }
   initial=row.roll=clamp(length,3,span*.62)
   plane.subVectors(nodes[last].c,nodes[0].c).normalize()
  }
  function stitch(){
   origin=relief[grip/3]
   let x=local[grip],z=local[grip+2]
   if(knot){
    const {a,b,c,u,v,w}=knot
    origin=relief[a/3]*u+relief[b/3]*v+relief[c/3]*w
    sample(actual,local,knot);x=actual.x;z=actual.z
   }
   const falloff=knot?.035:.008
   for(let k=0;k<=B;k+=3){
    const r=(local[k]-x)**2+(len*(relief[k/3]-origin))**2+(local[k+2]-z)**2
    weights[k/3]=1/(1+r*falloff)**2
   }
   if(knot){
    // Weld the two seam copies, keeping the barycentric contact exact.
    for(const k of [knot.a,knot.b,knot.c]){
     weights[k/3]=1
     if(k===B)continue
     if(k%stride===0)weights[(k+stride-3)/3]=1
     if(k%stride===stride-3)weights[(k-stride+3)/3]=1
    }
   }
  }
  function pick(p){
   heldAt=p.grasp
   knot=p.pincer?.grasp===p.grasp?p.pincer:null
   let min=Infinity
   for(let k=0;k<=B;k+=3){
    const r=actual.fromArray(pos,k).distanceToSquared(p.grasp)
    if(r<min){min=r;grip=k}
   }
   pin.copy(p.grasp);stitch()
   if(knot){
    const r=origin*last,i=Math.min(last-1,r|0)
    knot.pad.lerpVectors(nodes[i].c,nodes[i+1].c,r-i).sub(p.grasp)
    row.stitch=[knot.a,knot.b,knot.c,knot.u,knot.v,knot.w]
   }else delete row.stitch
   lastGoal.copy(p.grasp).applyQuaternion(p.q).add(p.initial)
   trail=0
  }
  function store(){
   const a=row.knit=Array.isArray(row.knit)?row.knit:[]
   a.length=slots
   for(let j=0;j<count;j++){
    nodes[j].c.toArray(a,j*6);nodes[j].v.toArray(a,j*6+3)
   }
   a[tail]=tension;a[tail+1]=grip/3;pin.toArray(a,tail+2);a[tail+5]=damp
   plane.toArray(a,tail+6);a[tail+9]=unfold;a[tail+10]=slide;a[tail+11]=settle;a[tail+12]=edgeZ
   old.toArray(a,tail+13);row.comp=comp
  }
  function projectHeading(){
   plane.projectOnPlane(up)
   if(plane.lengthSq()<.012)plane.set(0,1,0).projectOnPlane(up)
   if(plane.lengthSq()<.012)plane.set(1,0,0).projectOnPlane(up)
   plane.normalize();lateral.crossVectors(plane,up).normalize()
  }
  // Sample only the lower envelope of the cloth. Querying all room
  // objects here would include our own moving contact boxes. The rigid
  // solver already handles the supplies and furniture.
  function bedLevel(x,y,z,r){
   let h=belowBed(x,y,z)?wardFloorZ+r:footBed(x,y)+r
   if(z>-53)h=Math.max(h,simulation.fixtures.railHeight(x,y,r))
   const skin=simulation.skin
   if(skin)h=Math.max(h,skin.pad(x,y,z+6,r))
   for(const g of simulation.groups){
    if(g.off||!Number.isFinite(g.x0)||g.tag==='trunk'&&skin||
     x<g.x0-r||x>g.x1+r||y<g.y0-r||y>g.y1+r||g.z1+r<h||z<g.z0-r)continue
    for(const b of g.spans){
     if(!b.r||x<b.x0-r||x>b.x1+r||y<b.y0-r||y>b.y1+r)continue
     const u=x-b.a.x,v=y-b.a.y,d=b.x*b.x+b.y*b.y
     const t=d>.001?clamp((b.x*u+b.y*v)/d,0,1):b.z>0?1:0
     const k=(b.r+r)**2-(u-b.x*t)**2-(v-b.y*t)**2
     const c=b.a.z+t*b.z
     if(k>0&&c<z+r)h=Math.max(h,c+Math.sqrt(k))
    }
   }
   return h
  }
  // Collapsed knit is a ribbon, with a much smaller bending modulus
  // than its axial stiffness. Keep enough air in the folded layers to
  // prevent the two hanging ends of a stocking cutting through each other.
  const pliancy=clamp(.28+.71*soft-.116*weight,.4,1)
  // The welt retains a little loft even on a fine, very flexible mesh.
  const air=1-.342*pliancy+.043*footSoft(.77,.96,pliancy)
  // Small cut-off lengths keep the same save layout. Adjacent samples
  // of a wide cuff overlap intentionally and must not repel each other.
  const scale=Math.min(1,len/45)
  const skip=Math.max(3,Math.ceil(1.4*depth/Math.max(.01,spacing)))
  function separateFolds(){
   for(let j=0;j<count-skip;j++){
    const a=nodes[j]
    for(let k=j+skip;k<count;k++){
     const b=nodes[k],sep=Math.min((a.depth+b.depth)*air*.93,spacing*(k-j)*.79)
     const dx=b.c.x-a.c.x
     if(Math.abs(dx)>sep)continue
     const dy=b.c.y-a.c.y
     if(Math.abs(dy)>sep)continue
     const dz=b.c.z-a.c.z,d2=dx*dx+dy*dy+dz*dz
     if(d2>=sep*sep||d2<1e-7)continue
     change.set(dx,dy,dz).multiplyScalar(.34*(sep/Math.sqrt(d2)-1))
     a.c.sub(change);b.c.add(change)
    }
   }
  }
  function integrate(p,held,ground){
   if(held&&heldAt!==p.grasp)pick(p)
   const rest=!held&&(p.sleep||p.grounded)
   const engage=held&&knot?knot.engaged:1
   damp=damp*.54+((rest?.225+.064*soft:0)-comp)*.248
   comp=clamp(comp+damp,0,.4)
   tension=clamp(tension+(held?.137:-.092),0,1)
   if(!tension&&knot){knot=null;delete row.stitch}
   if(!held&&p.pincer)p.pincer=null
   // The ribbed cuff opens under its own tension. A thick, rolled up
   // knit takes longer to pay out than a thin, stretched stocking.
   unfold=Math.min(1,unfold+(held?.081:row.roll?.032+.011*soft-.004*weight:.053))
   if(unfold>=.59&&packed){delete row.fold;packed=null}
   if(unfold>=1&&row.roll)delete row.roll
   kick.subVectors(old,p.velocity).applyQuaternion(inverse).clampLength(0,6)
   old.copy(p.velocity)
   const start=held?origin:.5
   const available=held?Math.max(0,p.goal.z-p.pos.z-ground-depth):Infinity
   const free=footSoft(8,len*.72+9,available)
   // Horizontal motion combs out the folds behind the leading end. Keep
   // that heading when it stops, also across a drop, a spin or a reload.
   if(held){
    // Pointer travel sets the lay. A small backwards oscillation of
    // the prop's damped servo must not reverse it when the finger stops.
    tmp.subVectors(p.goal,lastGoal).applyQuaternion(inverse).projectOnPlane(up)
    lastGoal.copy(p.goal)
    const speed=tmp.length()
    if(speed*engage>.16){
     heading.copy(tmp).multiplyScalar((start>.5?1:-1)/speed)
     trail=clamp(trail+speed*.036*engage,0,1)
     slide=clamp(slide+.012*speed*engage*(1-free),0,1)
    }
    if(trail>.001){
     let turn=Math.atan2(heading.dot(lateral),heading.dot(plane))
     const gain=.29*trail*(1-.938*free)
     turn=clamp(turn,-1.22,1.22)*gain
     plane.multiplyScalar(Math.cos(turn)).addScaledVector(lateral,Math.sin(turn))
     projectHeading()
     trail*=.959
    }
    slide*=1-.086*free
   }
   // A material point runs through a bend at landing. Do not force the
   // long end of a hanging sock through the surface or prop the pointer
   // up at its previous hanging height.
   base.setScalar(0)
   if(held){
    if(knot){
     // The jaws are on a surface stitch, not on the centre line.
     // Preserve that offset instead of snapping the entire tube to it.
     pin.copy(knot.offset).applyQuaternion(inverse).add(p.grasp)
     base.copy(p.grasp).addScaledVector(knot.pad,1-.75*free)
    }else base.copy(pin)
    base.addScaledVector(up,clamp(p.goal.z-p.pos.z-p.grasp.dot(up),-7,7))
   }
   const flat=1-free,room=held?Math.min(available,Math.max(0,base.dot(up)-ground-depth)):0
   const size=lerp(initial,len,footSoft(0,1,unfold))*(held?lerp(1.075+.084*slide,stretch,free):1+.075*slide)
   const support=rest?1:footSoft(17,2,-ground)
   // The centre of mass can already be past the mattress while some
   // courses still rest on the rail. Query the full material span.
   const edge=overEdge(p.pos.x,p.pos.y),reach=size*.55+wide
   const nearBed=!held&&edge<reach&&p.pos.z>-106&&p.pos.z<55
   const roomToBend=row.roll?footSoft(0,.56,unfold):1
   const overhang=nearBed?footSoft(-106,-66,p.pos.z)*footSoft(55,7,p.pos.z)*roomToBend:0
   let peak=-Infinity
   if(overhang)across.copy(lateral).applyQuaternion(p.q)
   settle=lerp(settle,support,rest?.43:.17)
   gravity.copy(up).negate()
   gravity.addScaledVector(kick,.014).normalize()
   // The cuff only needs a strong restoring force while unrolling.
   // Once open, preserve momentum when a hand changes direction or
   // drops a folded sock. Floor friction takes over gradually.
   const relaxed=footSoft(.66,1,unfold)
   const pressure=lerp(.239-.028*soft,rest?.133-.044*pliancy:.169-.041*pliancy,relaxed)
   const release=held?0:tension*relaxed
   const doubled=footSoft(.08,.39,Math.min(origin,1-origin))
   // When a doubled knit reaches a surface, each successive course
   // deposits behind the preceding one. Static friction holds that
   // pleat until a lateral pull takes up the slack.
   const laid=doubled*(1-.82*slide)*roomToBend
   const friction=held||overhang?0:relaxed*settle*laid
   let work=0
   for(const n of nodes){
    const {at,c,v,goal}=n,t=at-start,r=Math.abs(t),d=r*size
    const dir=t<0?-1:1,fold=footSoft(0,.23,r)
    // The foot turns at the knitted heel. The empty tube is flatter than
    // a worn sock; small oblique folds remain, particularly on bulky yarn.
    const slack=1-.67*slide
    const heelTurn=sign*(n.foot*13.6-n.heel*3.1)*scale
    const arc=slack*(Math.sin(8.6*at+.61)*len*.039+Math.sin(18.9*at)*1.72*scale)
    const ripple=scale*(.57+.32*weight)*Math.sin(24.5*at+.65*Math.cos(11.2*at))
    if(held){
     const h=Math.min(d*.979,room)
     // Rounded return around the picked stitch. The two hanging runs
     // fall almost parallel on a mid-foot grab, without losing length.
     const bridge=4.3*scale*footSoft(0,17,h)
     const slackLen=Math.max(0,d-room)
     const bunch=laid*footSoft(0,18,slackLen)*(.33+.15*pliancy)
     const run=d-h*(.94+.036*pliancy)+bridge-slackLen*bunch
     goal.copy(base).addScaledVector(gravity,h)
     goal.addScaledVector(plane,dir*run)
     goal.addScaledVector(lateral,(arc+heelTurn)*fold*(.92-.57*free))
     if(flat>.01)goal.addScaledVector(up,(1.31+.84*ripple)*flat*fold)
     if(bunch>.001){
      // The wavelength is bounded by the spacing between live rows.
      const phase=slackLen/Math.max(4.8,spacing*.87)
      goal.addScaledVector(up,bunch*(1-Math.cos(phase))*Math.min(9,.86*spacing))
      // Spend compressed length along the floor as well as upwards.
      goal.addScaledVector(lateral,bunch*dir*Math.sin(phase*.74)*Math.min(.19*len,25))
     }
    }else{
     goal.copy(plane).multiplyScalar(t*size)
     goal.addScaledVector(lateral,(arc+heelTurn)*roomToBend)
     const drift=scale*(2.76*Math.cos(10*at)+slack*1.73*Math.sin(15.4*at))
     goal.addScaledVector(up,lerp(drift,ripple*.83+n.heel*.83+.84*cuff(at),settle)*roomToBend)
     if(overhang){
      tmp.copy(goal).applyQuaternion(p.q).add(p.pos)
      const r=Math.max(1,n.depth*.86),w=n.width-.53*r,x=tmp.x,y=tmp.y
      const z=Math.max(bedLevel(x,y,p.pos.z,r),
       bedLevel(x-w*across.x,y-w*across.y,p.pos.z,r),
       bedLevel(x+w*across.x,y+w*across.y,p.pos.z,r))
      high[Math.round(at*last)]=z
      peak=Math.max(peak,z)
     }
    }
   }
   if(overhang){
    // Find the two ends of the footprint in material coordinates.
    // Spend fabric on a vertical drop rather than lengthening a course.
    // Balance the offsets about the centre of mass of the whole yarn.
    const step=size/last,slope=step*.72,low=peak-54
    let a=0,b=last
    while(a<last&&high[a]<low)a++
    while(b>0&&high[b]<low)b--
    for(let i=1;i<count;i++)high[i]=Math.max(high[i],high[i-1]-slope)
    for(let i=last-1;i>=0;i--)high[i]=Math.max(high[i],high[i+1]-slope)
    let sag=0,run=0
    for(let i=0;i<count;i++){
     const free=step*Math.max(0,a-i,i-b),hang=free*footSoft(0,17,free)
     const z=hang*(.86+.114*pliancy)+Math.min(31,Math.max(0,peak-high[i]-.72*free))*.91
     const y=(i<a?-1:1)*hang*(.47+.072*pliancy)
     nodes[i].goal.addScaledVector(up,-z*overhang).addScaledVector(plane,-y*overhang)
     sag+=z;run+=y
    }
    // A short tail can hang freely. If the centre falls outside the
    // contact interval, tension in the longer tail overcomes friction.
    const load=Math.max(0,a-last*.5,last*.5-b)*step
    if(load>0&&peak>wardFloorZ+24&&p.z0<peak){
     tmp.copy(plane).applyQuaternion(p.q)
     tmp.multiplyScalar(a>last*.5?-1:1)
     const pull=overhang*footSoft(0,19,load)
     // Limited by sliding speed. Tension pays out the yarn, without
     // adding energy to a garment already travelling past the rail.
     p.velocity.addScaledVector(tmp,Math.min(.81*pull,Math.max(0,2.1-p.velocity.dot(tmp))))
     if(rest)p.velocity.z+=Math.min(.34*pull,Math.max(0,.29-p.velocity.z))
    }
    if(a||b!==last)for(const n of nodes)
     n.goal.addScaledVector(up,sag*overhang/count).addScaledVector(plane,run*overhang/count)
   }
   for(const n of nodes){
    const {v,c,goal,at}=n,r=Math.abs(at-start),fold=footSoft(0,.23,r)
    const head=held?(1-fold)*.049:0
    change.subVectors(goal,c)
    if(friction>.001){
     const vertical=change.dot(up),lock=footSoft(.26,.71,friction)
     change.multiplyScalar(1-lock).addScaledVector(up,lock*vertical)
    }
    v.addScaledVector(change,pressure*(1-.961*release)+head)
    v.addScaledVector(kick,(held?.22+.68*fold:.12+.31*r))
    v.multiplyScalar(rest?.51:.686+.044*soft).clampLength(0,held?11.4:9.1)
    n.prev.copy(c);c.add(v)
   }
   // Limit axial strain and diffuse bending forces. The two sides of a
   // fold can point in opposite directions without stretching one ring.
   const max=size/last*1.17,min=size/last*(.69-.137*pliancy)
   const bend=(.055-.034*pliancy)*(1-.87*friction)
   for(let pass=0;pass<4;pass++){
    for(let k=1;k<count;k++){
     const j=pass%2?count-k:k,a=nodes[j-1].c,b=nodes[j].c
     change.subVectors(b,a)
     const d=change.length()
     if(d<.001||d>=min&&d<=max)continue
     const w=held?clamp((origin*last-j+.5)*.4+.5,.05,.95):.5
     change.multiplyScalar(1-clamp(d,min,max)/d)
     a.addScaledVector(change,w);b.addScaledVector(change,w-1)
    }
    if(pass%2&&unfold>.83&&(tension>0||held||!rest))separateFolds()
    for(let j=1;j<last;j++){
     const a=nodes[j].c
     a.lerp(tmp.addVectors(nodes[j-1].c,nodes[j+1].c).multiplyScalar(.5),bend)
    }
   }
   // The rigid owner only receives a single separating impulse. A
   // course touching the side of a round rail can otherwise pin the
   // whole fabric there. Project the upper contact into that course
   // locally and let the next length pass distribute the deflection.
   if(overhang&&p.z1>-18){
    for(const n of nodes){
     tmp.copy(n.c).applyQuaternion(p.q).add(p.pos)
     const r=Math.max(.9,n.depth*(1-comp))
     const z=simulation.fixtures.railHeight(tmp.x,tmp.y,r)
     const lift=z-tmp.z
     if(lift>0&&lift<r+4.2)n.c.addScaledVector(up,Math.min(3,lift*.92))
    }
   }
   if(held){
    const r=origin*last,i=Math.min(last-1,r|0)
    tmp.lerpVectors(nodes[i].c,nodes[i+1].c,r-i)
    change.subVectors(base,tmp)
    for(const n of nodes)n.c.addScaledVector(change,1-footSoft(.01,.29,Math.abs(n.at-origin)))
   }
   for(const n of nodes){
    // A constrained yarn direction must not store fictitious velocity
    // against a strain stop and keep an otherwise quiet cloth awake.
    // Static friction delays the full hanging pose until the picked
    // stitch has used up its local slack on a resting sock.
    if(engage<1)n.c.lerp(n.prev,1-engage)
    n.v.subVectors(n.c,n.prev).clampLength(0,12)
    work=Math.max(work,n.v.lengthSq())
   }
   if(rest){
    // Very little angular momentum survives in a wet or soft textile.
    // Let the contact solver settle only after the fabric has caught up.
    p.spin.multiplyScalar(.22);p.velocity.x*=.78;p.velocity.y*=.78
    if(overhang&&settle>.54&&Math.abs(p.velocity.z)<1.3)p.velocity.z*=.27
    // Settle relative to a resting support as well as to a hard floor.
    // Otherwise the alternating contacts of two folded heels can keep
    // gravity accelerating the top item into the lower one indefinitely.
    if(p.grounded&&p.supportShape?.g?.sleep&&p.supportShape.g.kind==='sock'&&Math.abs(p.velocity.z)<1.1)p.velocity.z*=.22
    if(!p.sleep&&(work>.12||unfold<1||tension>0))p.still=0
   }
  }
  function frames(){
   for(let j=0;j<count;j++){
    const n=nodes[j]
    tangent.subVectors(nodes[Math.min(last,j+1)].c,nodes[Math.max(0,j-1)].c)
    const strain=tangent.length()/(spacing*(j===0||j===last?1:2))
    if(tangent.lengthSq()<1e-6)tangent.copy(plane)
    tangent.normalize()
    // Transport the same cross-section through the fold. The keeper
    // direction avoids a half-turn at the lowest point of a hanging U.
    n.u.copy(lateral).projectOnPlane(tangent)
    if(n.u.lengthSq()<.017)n.u.copy(plane).projectOnPlane(tangent)
    n.u.normalize()
    n.n.crossVectors(n.u,tangent)
    const neck=footSoft(knot?.084:.175,0,Math.abs(n.at-origin))*tension*(knot?.54:1)
    const radius=(1-.29*clamp(strain-1,0,.87))*(1-.65*neck)
    // Let the weave shear around a horizontal curve so the inside
    // hem does not invert when its radius falls below the knit width.
    n.u.lerp(lateral,.84*footSoft(1.06,.73,strain))
    n.u.multiplyScalar(radius*(1+comp*.17))
    // Bend each transverse row into a shallow U. Edges fold more
    // freely where the picked stitch carries the suspended weight.
    const turn=1-Math.min(1,strain)
    const bias=tension*footSoft(.53,.09,Math.abs(origin-n.at))
    n.heave=turn*pliancy*Math.sin(n.at*26.2+.8)
    n.fold=pliancy*(.35*turn+.54*bias+.21*settle)
    const sag=footSoft(.12,.87,Math.abs(tangent.dot(up)))
    n.crease=pliancy*(.46*turn+tension*(.56*sag+.58*neck))
    n.u.multiplyScalar(1-.22*n.crease)
    n.n.multiplyScalar(radius*(1-comp)*air*(1-.3*turn))
   }
  }
  function contacts(p){
   // Three samples per section also make the folded tail a support for
   // other objects. Reuse their vectors for the entire life of the cloth.
   if(p.samples.length!==3*count){
    p.samples=Array.from({length:3*count},()=>({local:new V(),r:1,at:new V()}))
    p.inertia=len*len*.098+wide*wide*.32
   }
   let radius=0
   for(let j=0;j<count;j++){
    const a=nodes[j],r=Math.max(.91,a.depth*a.n.length())
    for(let t=-1;t<=1;t++){
     const s=p.samples[j*3+1+t]
     s.r=t?.76*r:r
     s.local.copy(a.c).addScaledVector(a.u,t*Math.max(0,a.width-.69*r))
     s.local.addScaledVector(a.n,(t?.11:-.14)*a.width*a.crease)
     radius=Math.max(radius,s.local.length()+s.r)
    }
    if(j===last)continue
    const b=nodes[j+1],v=p.volumes[j]
    tangent.subVectors(b.c,a.c)
    const len=tangent.length()
    if(len<1e-4)tangent.copy(plane)
    else tangent.multiplyScalar(1/len)
    along.addVectors(a.u,b.u).projectOnPlane(tangent)
    if(along.lengthSq()<.0001)along.copy(plane).projectOnPlane(tangent)
    along.normalize();normal.crossVectors(along,tangent)
    v.center.lerpVectors(a.c,b.c,.5)
    v.q.setFromRotationMatrix(basis.makeBasis(along,tangent,normal))
    const h=.5*(r+Math.max(.91,b.depth*b.n.length()))
    v.r=Math.max(.65*scale,Math.min(h,len*.49))
    v.hx=Math.max(0,(a.width*a.u.length()+b.width*b.u.length())*.5-v.r)
    v.hy=Math.max(0,len*.5-.37*v.r)
    v.hz=Math.max(0,h-v.r)
   }
   p.radius=radius
   props.sync(p)
  }
  function drape(p,step){
   inverse.copy(p.q).invert();up.set(0,0,1).applyQuaternion(inverse)
   projectHeading()
   const held=!!(p.held||p.chase||simulation.anchors?.get(p))
   if(step&&!held&&wasHeld){
    // Rebase the frame on the new centre of mass without moving a
    // stitch when the player releases an end of the garment.
    change.setScalar(0)
    for(const n of nodes)change.add(n.c)
    change.multiplyScalar(1/count)
    for(const n of nodes)n.c.sub(change)
    pin.sub(change)
    p.pos.add(tmp.copy(change).applyQuaternion(p.q))
   }
   wasHeld=held||!step&&wasHeld
   const bed=overEdge(p.pos.x,p.pos.y)<-22&&p.pos.z>=mattressZ
   const floor=bed?mattressZ:wardFloorZ
   // Soft yarn absorbs the last fraction of a unit. A rolling rigid
   // contact can otherwise alternate between ground and air forever.
   if(step&&!held&&p.z0<floor+.61&&p.z0>floor-1.3&&Math.abs(p.velocity.z)<1.24){
    p.grounded=true;p.velocity.z*=.17
   }
   const support=!held&&!p.fixed&&(p.sleep||p.grounded)&&p.z0>floor+.66?p.z0:-Infinity
   const ground=step||!saved?Math.max(floor,support)+.061-p.pos.z:edgeZ
   edgeZ=ground
   if(step)integrate(p,held,ground)
   else if(!saved&&p.sleep)props.wake(p)
   frames();contacts(p)
   const roll=packed?1-footSoft(0,.59,unfold):0
   for(let j=0;j<=B;j+=stride){
    const h=relief[j/3]*last,i=Math.min(h|0,last-1),t=h-i,a=nodes[i],b=nodes[i+1]
    // Interpolate the centre line and its tangent together, so the
    // turn from a lifted cuff into the laid-flat tail has no hard kink.
    const prev=nodes[Math.max(0,i-1)].c,nextC=nodes[Math.min(last,i+2)].c
    const h0=t*(1-t)*(1-t)*.5,h1=t*t*(t-1)*.5
    const s=t*t*(3-2*t)
    actual.lerpVectors(a.c,b.c,s).addScaledVector(tmp.subVectors(b.c,prev),h0)
     .addScaledVector(change.subVectors(nextC,a.c),h1)
    const {x:x0,y:y0,z:z0}=actual
    let level=ground
    if(bed&&!held){
     base.copy(actual).applyQuaternion(p.q).add(p.pos)
     const drop=Math.max(0,overEdge(base.x,base.y)-4)
     level=Math.max(wardFloorZ+.061-p.pos.z,level-drop*2.15)
    }
    floors[j/stride|0]=level
    const ux=lerp(a.u.x,b.u.x,t),uy=lerp(a.u.y,b.u.y,t),uz=lerp(a.u.z,b.u.z,t)
    const nx=lerp(a.n.x,b.n.x,t),ny=lerp(a.n.y,b.n.y,t),nz=lerp(a.n.z,b.n.z,t)
    tangent.subVectors(b.c,a.c).multiplyScalar(6*t*(1-t))
     .addScaledVector(tmp,.5*(1-t)*(1-3*t)).addScaledVector(change,.5*t*(3*t-2)).normalize()
    // Width follows the actual local crease instead of scaling the
    // contact thickness equally across every cross section.
    const apex=footSoft(.136,.016,Math.abs(h/last-origin))*tension
    const crease=lerp(a.crease,b.crease,t)
    const fold=lerp(a.fold,b.fold,t),buckle=lerp(a.heave,b.heave,t)
    const phase=6.1*h/last,flute=fold*Math.sin(phase)
    const width=Math.max(.82,lerp(a.width,b.width,t))
    const next=Math.min(j+stride,B+3)
    for(let k=j;k<next;k+=3){
     const x=local[k],y=local[k+1]*(1-.88*apex)
     const ax=x/width
     const z=(local[k+2]+.49*crease*width*(ax*ax-.41)
      +.16*width*(flute*ax+buckle*(1-ax*ax)))*(1-.57*apex)
     let dx=x*ux+z*nx+y*tangent.x,dy=x*uy+z*ny+y*tangent.y,dz=x*uz+z*nz+y*tangent.z
     if(roll){
      // Preserve the loaded cross section around its moving centre.
      // Only local fold detail relaxes here. The centre line, velocity
      // and contact hull are advanced by the yarn solver from tick one.
      if(!step&&!saved){
       packed[k]-=x0;packed[k+1]-=y0;packed[k+2]-=z0
      }
      dx=lerp(dx,packed[k],roll);dy=lerp(dy,packed[k+1],roll);dz=lerp(dz,packed[k+2],roll)
     }
     pos[k]=x0+dx;pos[k+1]=y0+dy;pos[k+2]=z0+dz
    }
   }
   // Pull the individual stitch to the pincer, not the entire ring.
   change.setScalar(0)
   if(tension){
    change.copy(pin)
    if(held){
     tmp.subVectors(p.goal,p.pos).applyQuaternion(inverse).sub(p.grasp).clampLength(0,knot?12:7)
     change.add(tmp)
    }
    if(knot)sample(actual,pos,knot)
    else actual.fromArray(pos,grip)
    change.sub(actual).clampLength(0,knot?18:held?16:6.8).multiplyScalar(held?1:tension)
   }
   let bottom=Infinity
   for(let k=0;k<=B;k+=3){
    const w=tension?weights[k/3]:0
    const x=pos[k]+change.x*w,y=pos[k+1]+change.y*w,z=pos[k+2]+change.z*w
    const h=x*up.x+y*up.y+z*up.z-floors[k/stride|0]
    // Compress against the floor continuously. Hard clipping folds
    // adjacent rows onto the same footprint and can flip their faces.
    const lift=h<.48?.2304/(.96-h)-h:0
    bottom=Math.min(bottom,h+lift)
    pos[k]=x+up.x*lift;pos[k+1]=y+up.y*lift;pos[k+2]=z+up.z*lift
   }
   if(!held&&!bed&&(p.grounded||p.sleep)&&bottom>.002){
    const sink=bottom
    for(let k=0;k<=B;k+=3){
     pos[k]-=up.x*sink;pos[k+1]-=up.y*sink;pos[k+2]-=up.z*sink
    }
   }
   if(!step&&!saved&&packed)saveFold()
   if(step||packed)store()
   item.finishLoose()
  }
  return {item,shapes,pivot:new V(),mass:(.158+.14*slen+weight*.22)*(1-.27*pliancy),drape,unseat}
 }
 const snapshot3=(p,row,key)=>{row[key]=p.toArray(row[key]||[])}
 function load(row,initial,source,anchor){
  const {kind,id,key}=row,uid=keyOf(id,kind,key,row)
  const group=new T.Group(),model=kind==='shoe'?shoe(row,source):sock(row),{item}=model
  const mesh=item.mesh
  mesh.userData.looseWear=true
  if(kind==='sock'){
   mesh.userData.pinch=mesh.name
   mesh.userData.looseKey=uid
  }
  mesh.raycast=query.raycast
  group.add(mesh)
  if(initial)initial(group,model)
  else{
   group.position.fromArray(row.p)
   group.quaternion.fromArray(row.q).normalize()
  }
  within(group.position,wardFloorZ,wardPoseZ)
  const p=props.add(uid,mesh.name,group,{kind,shapes:model.shapes,record:false,mass:model.mass})
  if(kind==='shoe')fitShoe(p,mesh)
  p.dispose=()=>{
   p.fitting?.clear()
   item.dispose?.()
   mesh.geometry.dispose();mesh.material.dispose()
  }
  const previous=kind==='shoe'?p.q.clone():null
  p.savePose=(advance=true)=>{
   if(p.fitting)row.seat=[p.fitting.slide,p.fitting.speed]
   else delete row.seat
   if(advance&&previous){
    // The shared prop solver prescribes the rotation while held.
    // Capture its latest shortest-arc velocity for a spinning release.
    if(p.held){
     const d=inverse.copy(previous).invert().premultiply(p.q)
     p.spin.set(d.x,d.y,d.z).multiplyScalar(d.w<0?-2:2).clampLength(0,.088)
    }
    previous.copy(p.q)
   }
   if(advance)model.drape?.(p,true)
   snapshot3(p.pos,row,'p');snapshot3(p.q,row,'q')
   if(p.sleep){delete row.v;delete row.spin}
   else{snapshot3(p.velocity,row,'v');snapshot3(p.spin,row,'spin')}
   if(p.dock)row.dock=p.dock.key
   else delete row.dock
   props.saveRest(p,row)
  }
  if(initial){props.wake(p)}
  else{
   if(valid(row.v,3))p.velocity.fromArray(row.v).clampLength(0,11.2)
   if(valid(row.spin,3))p.spin.fromArray(row.spin).clampLength(0,.234)
   const host=row.sleep&&simulation.fixtures?.byName?.[row.dock]
   if(host){p.dock=host;p.local.copy(p.pos).sub(host.group.position)}
   props.readRest(p,row)
  }
  model.drape?.(p,false)
  const entry={row,p,item}
  live.set(uid,entry)
  if(kind==='shoe'&&(source||valid(row.seat,2))&&rig[id].parts.at(-1).edges.at(-1).foot){
   const prev=occupied.get(id)
   prev?.p.fitting?.clear()
   occupied.set(id,entry)
   p.fitting=makeShoeContact(T,p,item,model.pivot,item.mesh,pattern(id),anchor,refit=>{
    occupied.delete(id);delete row.seat
    if(refit&&s.footwear[id-5].shoe==='none'&&live.get(uid)===entry){
     const data=s.footwear[id-5]
     data.shoe=row.key;data.shoeTone=row.shoeTone
     discard(p)
    }
   })
   if(!source){
    p.fitting.slide=clamp(row.seat[0],0,196)
    p.fitting.speed=clamp(row.seat[1],-9,17)
    props.wake(p)
   }
  }
  return p
 }
 function forgetLoad(key){
  if(!s.binLoads?.[key])return
  delete s.binLoads[key]
  if(!Object.keys(s.binLoads).length)delete s.binLoads
 }
 function sync(){
  if(!props)return
  const rows=s.floorWear
  if(book!==rows){
   for(const {p} of live.values())props.remove(p)
   live.clear();book=null
   if(!Array.isArray(rows))return
   const restored=[]
   for(const row of rows){
    if(!row||![5,6].includes(row.id)||!['shoe','sock'].includes(row.kind)||
      !valid(row.p,3)||!valid(row.q,4))continue
    const {id,kind,key}=row
    if(key==='none'||shoeChoice(kind==='shoe'?shoeNames:sockNames,key)!==key)continue
    if(row.band){
     const {part,cuts,top,end,low,high}=row.band
     if(kind!=='sock'||!Array.isArray(cuts)||!cuts.length||cuts.length>28||
       !cuts.every((y,j)=>Number.isFinite(y)&&y>=278&&y<=577&&(!j||y>cuts[j-1]))||
       !Number.isInteger(part)||part<0||part>cuts.length||low!==(cuts[part-1]||0)||high!==(cuts[part]||610)||
       !Number.isFinite(top)||!Number.isFinite(end)||top< -180||end>80||end<top)continue
    }
    Object.assign(row,footStyle({...row,[kind]:key}))
    if(live.has(keyOf(id,kind,key,row))||worn(row))continue
    restored.push(row);load(row)
   }
   book=s.floorWear=restored
  }
  // The wardrobe owns a single physical item per side and style. Don't
  // discard a resting item during a preview the player can still undo.
  if(!live.size||typeof dialog!=='undefined'&&dialog.open)return
  for(const [uid,{p,row}] of live){
   if(!worn(row))continue
   forgetLoad(uid);live.delete(uid);props.remove(p)
   book.splice(book.indexOf(row),1)
  }
 }
 function discard(p){
  const item=live.get(p?.key)
  if(!item||item.p!==p)return false
  const i=book.indexOf(item.row)
  if(i>=0)book.splice(i,1)
  forgetLoad(p.key);live.delete(p.key);props.remove(p)
  if(!book.length)delete s.floorWear
  return true
 }
 function clear(){
  for(const uid of live.keys())forgetLoad(uid)
  delete s.floorWear;sync()
 }
 function drop(item,hold){
  if(!props)return
  sync()
  const {kind,id,key}=item
  const style=item.style||footStyle({...s.footwear[id-5],[kind]:key})
  const row={id,kind,key,...style}
  if(hold?.section){
   const {part,low,high,top,end}=hold.section
   row.band={part,low,high,top,end,cuts:rig[id].cuts.map(x=>x.y)}
  }
  const uid=keyOf(id,kind,key,row)
  if(live.has(uid))return
  if(kind==='shoe'&&item.snug)row.snug=true
  if(kind==='sock')row.tears=(item.holes||s.footwear[id-5].wear?.[key]||[]).map(h=>h.slice())
  book??=(s.floorWear=[])
  book.push(row)
  const p=load(row,(group,body)=>{
   if(!hold){
    // Removing footwear directly from the closet places it beside the
    // actual ankle, including a turned or separated lower limb.
    const ankle=rig[id].parts.at(-1).edges.at(-1).a
    group.position.set(ankle.x+side(id)*(kind==='shoe'?48:31),ankle.y+(kind==='shoe'?3:45),
     nodeHeight(id,ankle)+(kind==='shoe'?79:45))
    group.quaternion.setFromEuler(new T.Euler(0,side(id)*.37,side(id)*.13))
   }else if(kind==='shoe'){
    const m=item.mesh.matrix.clone().multiply(new T.Matrix4().makeRotationFromQuaternion(qSole))
    m.decompose(group.position,group.quaternion,new V())
    group.position.add(body.pivot.clone().applyQuaternion(group.quaternion))
   }else{
    const bounds=new T.Box3(),P=item.mesh.geometry.attributes.position
    if(row.band){
     const v=new V()
     for(let i=0;i<item.partitions.length;i++)if(item.partitions[i]===row.band.part)bounds.expandByPoint(v.fromBufferAttribute(P,i))
    }else bounds.setFromBufferAttribute(P)
    bounds.getCenter(group.position)
    const axis=new V(hold.axis.x,-hold.axis.y,hold.axis.z).normalize()
    if(axis.lengthSq()>.5)group.quaternion.setFromUnitVectors(new V(0,1,0),axis)
    body.unseat(item,group)
   }
  },hold?.direct&&kind==='shoe'?item:null,hold?.anchor)
  if(hold&&!hold.direct){
   p.velocity.copy(hold.flick||hold.vector).multiplyScalar(.091).clampLength(0,2.61)
   p.velocity.y*=-1
   p.spin.set(-p.velocity.y*.013,p.velocity.x*.013,side(id)*.009)
  }
  p.savePose(!row.roll)
  return p
 }
 function fromCloset(previous){
  if(!props)return
  for(const [i,foot] of previous.entries())for(const kind of ['shoe','sock']){
   if(foot[kind]!=='none'&&s.footwear[i][kind]==='none'&&!rig[i+5].parts.at(-1).gone)drop({kind,id:i+5,key:foot[kind],snug:foot.sock==='none'&&(foot.shoe==='sandals'||foot.shoe==='slippers'),style:footStyle(foot),holes:foot.wear?.[foot.sock]})
  }
  sync()
 }
 function distanceView(on){
  for(const {item} of live.values())item.distanceView(on)
 }
 return {sync,clear,drop,fromCloset,live,occupied,distanceView,discard,findPinch,beginPinch,followPinch,movePinch,endPinch}
}
