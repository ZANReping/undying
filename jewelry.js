// Bands are defined in bind rows. Their surfaces and free parts are
// resolved against the final pose in makeJewelry, below.
const jewelKinds={
 thigh:{name:'腿环',ids:[5,6],span:108,range:[327,369],r:20.6},
 ankle:{name:'脚环',ids:[5,6],span:72,range:[477,505],r:10.4},
 neck:{name:'项链',ids:[0],span:112,range:[102,107],r:13.4},
 wrist:{name:'手环',ids:[1,2],span:67,range:[231,255],r:7.8},
 ring:{name:'戒指',ids:[1,2],span:30,range:[.38,.85],r:2.8}
}
const jewelStyles={
 // band and double are lined fabrics or solid metal. Only soft bands
 // request pressure. Link and pearl rows slide within the joint stops.
 garter:{name:'缎带结',kind:'thigh',form:'band',tone:'#432d47',width:10.6,press:64,trim:true,ornament:'bow'},
 rosie:{name:'双层蔷薇',kind:'thigh',form:'double',tone:'#ca7288',width:13,press:54,ornament:'rose'},
 medallion:{name:'金扣皮环',kind:'thigh',form:'band',tone:'#513733',width:8,press:72,trim:true,ornament:'clasp'},
 thighChain:{name:'星垂链',kind:'thigh',form:'chain',tone:'#efc981',width:3.3,slip:2.1,ornament:'star',swing:9.3},
 ankleBells:{name:'铃铛',kind:'ankle',form:'chain',tone:'#f1ba67',width:2.6,slip:5.5,ornament:'bell',swing:5.4},
 anklePearls:{name:'珍珠串',kind:'ankle',form:'pearls',tone:'#ffebd8',width:3.6,slip:3.8},
 ankleCord:{name:'双股绳',kind:'ankle',form:'double',tone:'#a9324c',width:5,press:50,ornament:'bead'},
 ankleDrop:{name:'水滴',kind:'ankle',form:'band',tone:'#c1d0e1',width:2.7,ornament:'drop',slip:4.8,swing:6},
 pendant:{name:'心形吊坠',kind:'neck',form:'chain',tone:'#f4c786',width:2.1,ornament:'heart',swing:13.4},
 pearlChoker:{name:'珍珠',kind:'neck',form:'pearls',tone:'#ffeddb',width:3.45,ornament:'drop',swing:7.2},
 velvet:{name:'天鹅绒',kind:'neck',form:'band',tone:'#322b44',width:5.3,press:38,trim:true,ornament:'jewel'},
 lariat:{name:'星芒',kind:'neck',form:'chain',tone:'#d9e8fe',width:2.25,ornament:'star',swing:16.5},
 bangle:{name:'素圈',kind:'wrist',form:'band',tone:'#efc981',width:3,slip:5.7},
 bracelet:{name:'星链',kind:'wrist',form:'chain',tone:'#cbd6e8',width:2.3,slip:4.7,ornament:'star',swing:5.2},
 cuff:{name:'搭扣腕带',kind:'wrist',form:'band',tone:'#3b4765',width:7,trim:true,ornament:'clasp',press:55},
 charms:{name:'琉璃珠',kind:'wrist',form:'pearls',tone:'#63bbae',width:3.1,slip:3.3,ornament:'bead'},
 plainRing:{name:'素面',kind:'ring',form:'band',tone:'#f2c279',width:1.37},
 haloRing:{name:'宝石',kind:'ring',form:'band',tone:'#cedbf0',width:1.13,ornament:'jewel'},
 duetRing:{name:'交叠双环',kind:'ring',form:'double',tone:'#ebac91',width:2.37},
 sealRing:{name:'印章',kind:'ring',form:'band',tone:'#ccb477',width:2.18,ornament:'seal'}
}
const jewelSlots={}
for(const [kind,group] of Object.entries(jewelKinds)){
 for(const id of group.ids){
  if(kind==='ring'){
   for(let f=0;f<5;f++)jewelSlots[kind+id+f]={kind,id,f}
  }else jewelSlots[kind+id]={kind,id}
 }
}
function jewelValue(style,v={}){
 const def=jewelStyles[style]
 const norm=(n,fallback)=>Number.isFinite(n)?clamp(Math.round(n),0,100):fallback
 const tone=typeof v.tone==='string'&&/^#[\da-f]{6}$/i.test(v.tone)?v.tone.toLowerCase():def.tone
 const value={style,tone,height:norm(v.height,50),pressure:def.press?norm(v.pressure,def.press):0}
 // Keep the canonical encoding of older saved outfits when facing forward.
 const turn=Number.isFinite(v.turn)?((Math.round(v.turn)%360+540)%360)-180:0
 if(turn)value.turn=turn
 return value
}
function cleanJewels(v){
 const clean={}
 for(const [key,slot] of Object.entries(jewelSlots)){
  const row=v?.[key],style=row?.style
  if(typeof style==='string'&&Object.hasOwn(jewelStyles,style)&&jewelStyles[style].kind===slot.kind)clean[key]=jewelValue(style,row)
 }
 return clean
}

// There can be one loose copy of each design per mount. Validate a
// saved pose before constructing a physical item, independent of books.
function readLooseJewels(){
 const clean={}
 for(const [key,row] of Object.entries(s.floorJewels||{})){
  const slot=row?.slot,style=row?.value?.style
  if(typeof slot!=='string'||typeof style!=='string'||!Object.hasOwn(jewelSlots,slot)||!Object.hasOwn(jewelStyles,style)||
     key!==slot+'-'+style||jewelStyles[style].kind!==jewelSlots[slot].kind||
     s.jewels[slot]?.style===style||!Array.isArray(row.pose)||row.pose.length!==7||
     !row.pose.every(Number.isFinite)||!row.pose.slice(3).every(v=>Math.abs(v)<=1.001))continue
  const pose=row.pose.slice()
  if(Math.hypot(...pose.slice(3))<.01)continue
  clean[key]={slot,value:jewelValue(style,row.value),pose}
 }
 s.floorJewels=clean
 // Ignore transfers whose matching object was discarded during load,
 // so a later removal of the same design starts with a fresh timer.
 for(const [field,prefix] of [['binLoads','jewel-'],['dissolving','p-jewel-']]){
  const records=s[field]
  if(!records)continue
  for(const key of Object.keys(records)){
   if(key.startsWith(prefix)&&!Object.hasOwn(clean,key.slice(prefix.length)))delete records[key]
  }
  if(!Object.keys(records).length)delete s[field]
 }
}

// The local frame uses +Y along the limb, +Z out through the clasp.
// Only fitted surfaces have dynamic vertices. A row of beads/links
// is one draw call, including its individual metal highlights.
function makeJewelry(T,parent,patient){
 const V=T.Vector3,M=T.Matrix4
 const TAU=2*Math.PI,N=25,cs=new Float32Array(N),sn=new Float32Array(N)
 for(let i=0;i<N;i++){cs[i]=Math.cos(i*TAU/N);sn[i]=Math.sin(i*TAU/N)}
 const root=new T.Group(),worn=new Map(),pressed=[]
 root.name='Accessories';root.visible=false;parent.add(root)
 const stack={remember:c=>pressed.push(c)}
 const axis=new V(),u=new V(),v=new V(),mid=new V(),tmp=new V(),end=new V(),mat=new M()
 const gravity=new V(0,0,-1),orientation=new T.Quaternion()
 const shapes=new Map()
 let moving=false,lastTime,table,lastSet,grip=null,props,owner
 const loose=new Map()
 function changed(){
  if(grip||lastSet!==s.jewels||props&&owner!==s.floorJewels)return true
  let count=0
  for(const key in lastSet){
   const row=worn.get(key),v=lastSet[key]
   if(!row||row.style!==v.style||row.tone!==v.tone||row.height!==v.height||row.pressure!==v.pressure||
    row.turn!==v.turn||row.pull)return true
   count++
  }
  return count!==worn.size
 }
 function shape(key){
  if(shapes.has(key))return shapes.get(key)
  let g
  if(key==='link')g=new T.TorusGeometry(1,.206,7,14)
  else if(key==='rim')g=new T.TorusGeometry(1,.132,7,26)
  else if(key==='pearl')g=new T.SphereGeometry(1,16,10)
  else if(key==='stone')g=new T.OctahedronGeometry(1,1)
  else if(key==='seal')g=new T.CylinderGeometry(.95,1,.5,8)
  else{
   const outline=new T.Shape()
   if(key==='heart'){
    outline.moveTo(0,-.51)
    outline.bezierCurveTo(-.58,-1.43,-1.56,-.45,-.84,.23)
    outline.lineTo(0,1.03);outline.lineTo(.84,.23)
    outline.bezierCurveTo(1.56,-.45,.58,-1.43,0,-.51)
   }else if(key==='bow'){
    outline.moveTo(0,0);outline.bezierCurveTo(.95,-.76,1.16,-.72,1,.1)
    outline.bezierCurveTo(1,.56,.59,.48,0,0)
   }else if(key==='tail'){
    outline.moveTo(.02,.02);outline.lineTo(.39,-.03);outline.lineTo(.74,.93)
    outline.lineTo(.43,.79);outline.lineTo(.29,1.08);outline.closePath()
   }else{
    for(let j=0;j<10;j++){
     const d=j%2?.47:1,x=d*Math.sin(j*Math.PI/5),y=-d*Math.cos(j*Math.PI/5)
     if(j)outline.lineTo(x,y)
     else outline.moveTo(x,y)
    }
    outline.closePath()
   }
   g=new T.ExtrudeGeometry(outline,{depth:.15,bevelThickness:.065,bevelSize:.04,bevelSegments:2,curveSegments:7})
  }
  shapes.set(key,g)
  return g
 }
 function metal(color,shine=56){
  return new T.MeshPhongMaterial({color,specular:shine>35?0x99908c:0x3f333b,shininess:shine,side:T.DoubleSide})
 }
 function add(group,geometry,material){
  const mesh=new T.Mesh(geometry,material)
  mesh.receiveShadow=true
  group.add(mesh);return mesh
 }
 function ornament(row){
  const {def,group,color,gold,gem}=row,key=def.ornament
  if(!key)return
  const pivot=new T.Group(),head=new T.Group()
  group.add(pivot);pivot.add(head)
  row.pivot=pivot;row.head=head
  const size=def.kind==='thigh'?3.75:def.kind==='neck'?2.95:def.kind==='ring'?1.04:1.92
  head.scale.setScalar(size)
  function part(type,m,x,y,z,w,h,d){
   const o=add(head,shape(type),m)
   o.position.set(x,y,z);o.scale.set(w,h,d)
   return o
  }
  if(def.swing){
   // Alternate the small hanging links, sharing one instance buffer.
   const n=Math.max(3,Math.round(def.swing/1.55))
   const stem=row.stem=new T.InstancedMesh(shape('link'),color,n)
   for(let i=0;i<n;i++){
    const unit=def.swing/n
    tmp.set(0,(i+.5)*unit,0)
    const q=new T.Quaternion().setFromAxisAngle(new V(0,1,0),i%2?.76:-.76)
    stem.setMatrixAt(i,mat.compose(tmp,q,new V(.52*unit,.76*unit,.56*unit)))
   }
   pivot.add(stem)
   row.eye=add(pivot,shape('rim'),gold)
   row.eye.scale.setScalar(.34*size);row.eye.rotation.y=Math.PI*.4
   row.velocity=new V();row.tip=new V();row.prev=new V()
  }
  if(key==='bow'){
   for(const sign of [-1,1]){
    const loop=part('bow',color,0,-.21,.06,sign*1.73,1.52,1.31)
    loop.rotation.y=-sign*.17
    const crease=part('pearl',gold,.78*sign,-.37,.43,.46,.048,.052)
    crease.rotation.z=-sign*.24
    part('tail',color,0,-.02,0,sign*1.54,1.66,1)
   }
   part('pearl',gold,0,-.13,.42,.38,.48,.31)
  }else if(key==='rose'){
   for(let i=0;i<8;i++){
    const a=i*TAU/8
    const o=part('pearl',color,.59*Math.cos(a),.59*Math.sin(a),.14,.71,.48,.44)
    o.rotation.set(.24,.45,a+.61)
   }
   part('pearl',gold,0,0,.56,.45,.45,.4)
  }else if(key==='clasp'){
   const ring=part('rim',gold,0,0,.14,1.05,.88,.75);ring.rotation.z=.32
   part('pearl',gold,-.27,0,.27,.8,.076,.1)
  }else if(key==='jewel'){
   part('rim',gold,0,0,.1,.84,.97,1)
   part('stone',gem,0,0,.21,.79,.95,.53)
  }else if(key==='seal'){
   const disk=part('seal',color,0,0,.07,1.09,1.17,1.21)
   disk.rotation.x=Math.PI*.5
   part('star',gold,0,0,.4,.59,.59,.44)
  }else if(key==='bell'){
   part('pearl',color,0,0,0,.94,.89,.94)
   part('rim',gold,0,.2,0,.95,.95,.91).rotation.x=Math.PI*.5
   part('pearl',gold,0,.9,0,.31,.3,.31)
  }else if(key==='drop'){
   part('pearl',gold,0,-.76,.05,.4,.4,.4)
   part('stone',gem,0,.1,.04,.77,1.14,.68)
  }else if(key==='bead'){
   part('pearl',color,0,0,0,.96,.96,.83)
   part('rim',gold,0,0,0,.98,.98,.94).rotation.y=Math.PI*.42
  }else{
   part(key,color,0,0,-.1,1,1,1)
   part('stone',gem,0,-.06,.17,.33,.33,.31)
  }
 }
 function band(row){
  const {def}=row,duo=def.form==='double',fabric=!!def.press
  const geometry=row.geo=new T.BufferGeometry(),profile=row.profile=[]
  const index=[],colors=[]
  const base=new T.Color(0xffffff)
  function rail(h,tint){
   const half=duo?.276:1,first=profile.length
   const edge=base.clone().multiplyScalar(.68)
   const welt=new T.Color(0xffdb99)
   const cross=[[-1,.25,edge],[-.91,.82,base],[-.78,1,def.trim?welt:base],[-.65,1,base],
    [0,fabric?1.04:1.33,base],[.65,1,base],[.78,1,def.trim?welt:base],[.91,.82,base],[1,.25,edge]]
   for(let j=0;j<cross.length;j++){
    const [height,offset,color]=cross[j]
    profile.push([h+height*half,offset])
    const highlight=def.trim&&color===welt
    for(let i=0;i<N;i++){
     const brightness=highlight?1:tint
     colors.push(brightness*color.r,brightness*color.g,brightness*color.b)
     if(!j)continue
     const a=N*(first+j-1)+i,b=N*(first+j-1)+(i+1)%N
     index.push(a,b,a+N,b,b+N,a+N)
    }
   }
  }
  if(duo){rail(-.63,.87);rail(.63,1)}
  else rail(0,1)
  const P=new T.BufferAttribute(new Float32Array(colors.length),3)
  geometry.setAttribute('position',P.setUsage(T.DynamicDrawUsage))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(index)
  // Set the thread colour per vertex so a custom hue never tints the
  // narrow metallic piping. Keep a copy for consecutive colour edits.
  row.swatch=new Float32Array(colors)
  row.bandMat=row.color.clone();row.bandMat.vertexColors=true
  row.bandMat.color.set(0xffffff)
  geometry.boundingSphere=new T.Sphere(new V(),60)
  add(row.group,geometry,row.bandMat)
 }
 function make(key,value,attached=true){
  const def=jewelStyles[value.style],group=new T.Group(),slot=jewelSlots[key]
  const row={key,def,group,slot,style:value.style,scan:new Float32Array(N*3),surface:new Float32Array(N*3),
   center:new V(),normal:new V(),axis:new V(),offset:0,speed:0,
   label:jewelKinds[slot.kind].name+' · '+def.name,mobile:true,jewel:true,attached,
   gold:metal(0xffd687),color:metal(value.tone,def.press?16:57),gem:metal(0x6eabd7,87)}
  group.name='Jewel '+key
  if(attached){root.add(group);worn.set(key,row)}
  if(def.form==='chain'||def.form==='pearls'){
   const chain=def.form==='chain'
   const num=row.count=2*Math.round(Math.PI*(jewelKinds[slot.kind].r+def.width*.57)/(def.width*(chain?.92:1.04)))
   row.points=Array.from({length:N+1},()=>new V());row.arc=new Float32Array(N+1)
   const field=row.links=new T.InstancedMesh(shape(chain?'link':'pearl'),row.color,num)
   field.instanceMatrix.setUsage(T.DynamicDrawUsage)
   field.boundingSphere=new T.Sphere(new V(),60)
   field.receiveShadow=true;group.add(field)
  }else band(row)
  ornament(row)
  group.traverse(o=>{
   if(!o.isMesh)return
   if(attached)o.userData.jewel=key
   // Instance positions, not just the source bead's local bounds,
   // determine visibility when the ring is lying in the room.
   if(o.isInstancedMesh)o.userData.deforms=true
  })
  return row
 }
 function dispose(row){
  row.bandMat?.dispose();row.geo?.dispose();row.links?.dispose();row.stem?.dispose()
  row.color.dispose();row.gold.dispose();row.gem.dispose()
 }
 function drop(row){
  if(grip?.item===row)grip=null
  root.remove(row.group)
  dispose(row)
  worn.delete(row.key)
 }
 function dye(row,tone){
  if(row.tone===tone)return
  row.tone=tone
  row.color.color.set(tone)
  if(row.geo){
   const c=new T.Color(tone),attr=row.geo.attributes.color,data=row.swatch
   for(let i=0;i<attr.count;i++){
    const j=3*i
    if(data[j]===data[j+1])attr.setXYZ(i,data[j]*c.r,data[j]*c.g,data[j]*c.b)
   }
   attr.needsUpdate=true
  }
  row.gem.color.set(tone).offsetHSL(.46,.23,-.13)
 }

 // Sample the same transported rows used by the skinner. The wrist,
 // ankle and knee can turn independently of the lower arm or shin.
 function locate(slot,y){
  const {id,f,kind}=slot
  if(!id){
   if(trunk.upper.gone)return false
   const n=spine.neck
   bodyPoint(mid,trunk.upper,n.x,n.y,c7Z)
   axis.set(0,atlasY,atlasZ).applyMatrix4(patient.skull.matrix).sub(mid).normalize().negate()
   bodyVector(tmp,trunk.upper,0,1,0,false,110)
   if(neckJoint.mark)axis.copy(tmp)
   mid.addScaledVector(axis,y-110.7)
   axis.lerp(tmp,.84).normalize()
   bodyVector(u,trunk.upper,0,0,1,false,110)
  }else{
   const c=segmentAt(id,y)
   if(!c||c.gone||!c.edges.length)return false
   const h=Math.floor(y),bone=c.edges.find(e=>y<=e.b.by)||c.edges.at(-1)
   const sample=table?.[c.row],r=sample?.[f!=null?283:h]
   if(f!=null){
    const pad=bone.contacts?.[f],limit=rig[id].limits?.[f]
    if(!pad?.root||limit&&y-263-handBones[f][1]>limit)return false
    const a=pad.root,b=pad[0]
    mid.set(a.x,a.y,a.z);end.set(b.x,b.y,b.z)
    if(!Number.isFinite(mid.x+end.x))return false
    axis.subVectors(end,mid).normalize()
    mid.lerp(end,(y-263-handBones[f][1])/handBones[f][5][0])
   }else if(r&&r.link===bone){
    const b=sample[h+1],f=y-h
    mid.set(r.x,r.y,r.z)
    if(b?.link===bone)mid.lerp(end.set(b.x,b.y,b.z),f)
    axis.set(-r.s*r.cp,r.c*r.cp,r.sp)
    if(b?.link===bone)axis.lerp(end.set(-b.s*b.cp,b.c*b.cp,b.sp),f).normalize()
   }else{
    const a=bone.a,b=bone.b
    mid.set(a.x,a.y,nodeHeight(id,a));end.set(b.x,b.y,nodeHeight(id,b))
    axis.subVectors(end,mid).normalize()
    mid.lerp(end,clamp((y-a.by)/(b.by-a.by),0,1))
   }
   if(r)u.set(-r.c*r.st+r.s*r.sp*r.ct,-r.s*r.st-r.c*r.sp*r.ct,r.cp*r.ct)
   else u.set(0,0,1)
  }
  if(!(axis.lengthSq()>.5))return false
  u.projectOnPlane(axis)
  if(u.lengthSq()<.001)u.set(1,0,0).projectOnPlane(axis)
  if(u.lengthSq()<.001)u.set(0,1,0).projectOnPlane(axis)
  u.normalize()
  const turn=kind==='ankle'?.81:kind==='thigh'?.43:0
  if(turn)u.applyAxisAngle(axis,side(id)*turn)
  v.crossVectors(axis,u).normalize()
  return Number.isFinite(mid.x+mid.y+mid.z)
 }
 function bindHeight(slot,t){
  const [a,b]=jewelKinds[slot.kind].range,y=lerp(a,b,t/100)
  if(slot.f==null)return y
  const bone=handBones[slot.f]
  // The web covers a larger part of the short digits. Keep even
  // the proximal rim on the separate phalanx chart on both hands.
  const start=slot.f===4?.69:slot.f===3?.6:a
  return 263+bone[1]+bone[5][0]*lerp(start,b,t/100)
 }
 function focus(key,reference=false){
  const slot=jewelSlots[key],row=worn.get(key)
  const span=jewelKinds[slot.kind].span
  // Frame the middle of the available travel during fitting. Following
  // the clasp as it rotates would visually undo the player's adjustment.
  if(!reference&&row?.group.visible){
   mid.copy(row.center);axis.copy(row.axis);u.copy(row.normal)
  }else if(!locate(slot,bindHeight(slot,50)))return {center:mid.set(314,190,3),span:460}
  // Frame the selected piece from its outward normal even if the
  // hand has rotated edge-on to the room camera.
  const up=new V(-axis.x,axis.y,-axis.z),front=new V(u.x,-u.y,u.z)
  const basis=new T.Quaternion().setFromRotationMatrix(mat.makeBasis(v.crossVectors(up,front),up,front))
  return {center:mid,span,basis}
 }
 // Sliding is driven by gravity along the current limb and inertia
 // relative to the moving anchor. Joint stops bound travel in bind space.
 function slip(row,dt,range,y){
  if(!row.def.slip)return y
  if(grip?.item===row){
   row.prevAnchor?.copy(mid);row.speed=0
   return clamp(y+row.offset,range[0],range[1])
  }
  const {prevAnchor}=row
  if(!prevAnchor){row.prevAnchor=mid.clone();return y}
  const shift=tmp.subVectors(mid,prevAnchor)
  const teleport=shift.lengthSq()>3600||dt===0
  const follow=teleport?0:clamp(shift.dot(axis),-3,3)
  prevAnchor.copy(mid)
  const travel=row.def.slip
  const target=travel*gravity.dot(axis)
  let k=dt
  if(teleport){row.speed=0;row.offset=0}
  else row.speed-=follow*1.8
  while(k>0){
   const h=Math.min(k,1/90)
   row.speed+=(68*(target-row.offset)-12*row.speed)*h
   row.offset+=row.speed*h;k-=h
   const bounded=clamp(row.offset,Math.max(-travel,range[0]-y),Math.min(travel,range[1]-y))
   if(bounded!==row.offset){row.offset=bounded;row.speed*=-.09}
  }
  if(Math.abs(row.speed)>.08)moving=true
  return y+row.offset
 }
 function textile(slot,y){
  if(slot.id<5)return 0
  const sock=s.footwear?.[slot.id-5]
  if(!sock||!sock.sock||sock.sock==='none')return s.tights?.29:0
  const cut=footStyle(sock)
  const start=lerp(cut.top,540,sock.peel||0)
  const thickness=sock.sock==='slouch'?2.2:sheerSock(sock.sock)?.32+.37*cut.thickness/100:.95
  return (s.tights?.29:0)+thickness*footSoft(start-6,start+2,y)
 }
 function fit(row,value,dt){
  const {slot,def,group}=row,{id,kind,f}=slot,catalog=jewelKinds[kind]
  const base=bindHeight(slot,value.height)
  if(!locate(slot,base))return false
  const y=slip(row,dt,catalog.range,base)
  if(y!==base&&!locate(slot,y))return false
  if(value.turn){
   u.applyAxisAngle(axis,value.turn*Math.PI/180)
   v.crossVectors(axis,u).normalize()
  }
  const chain=id?segmentAt(id,y):null,version=patient.surfaceIndex.version
  const r=f!=null?handBones[f][3]:catalog.r
  if(!row.contact||row.contact.chain!==chain||row.contact.version!==version||
    Math.abs(base-row.bind)>9||!id&&row.node!==spine.neck){
   row.bind=base
   row.node=id?null:spine.neck
   row.contact=makeRopeContact(patient,stack,{
    data:{region:id,bind:[314,base,0]},chain,neck:!id,node:row.node,pin:f!=null?{op:{f}}:null
   })
  }
  const pitch=def.width*.5,depth=value.pressure*.01*(1-row.pull*.85),layer=textile(slot,y)
  // Sample the compressed surface, then roll back just this band if
  // the centre no longer has a supporting cross-section.
  const contact=row.contact
  const press=def.press&&depth>0
  if(!contact.faces.length)return false
  if(press){
   const twin=def.form==='double'
   const size=pitch*(twin?.277:.78)
   contact.press(mid,axis,r,size,depth,u,false,depth*(kind==='thigh'?.91:.73),
    {closed:true,apart:twin?pitch*.63:0})
  }
  row.fall=!id&&row.links?(def.form==='chain'?5.1:2.6)*(.78+.22*gravity.dot(axis)):0
  contact.fit(mid,axis,u,v,r,(row.fall||pitch)/1.94,null,null,row.scan)
  if(contact.hits<5){
   if(contact.count)pressed.pop().revert()
   return false
  }
  row.center.copy(mid);row.axis.copy(axis);row.normal.copy(u)
  row.y=y;row.layer=layer
  group.position.copy(mid)
  group.quaternion.setFromRotationMatrix(mat.makeBasis(v,axis,u))
  // Three sections capture the change of radius through a cuff on a
  // tapered limb. A small conservative envelope spans coarse triangles.
  const margin=kind==='ring'?.105:kind==='thigh'?.56:kind==='neck'?.42:.33
  const extra=layer+margin+(def.slip?.19:0)
  const scan=row.scan,surface=row.surface
  for(let i=0;i<3*N;i++){
   const j=i%N
   const a=scan[j?i-1:i+N-1],b=scan[j+1===N?i-N+1:i+1]
   const lift=row.pull?row.pull*Math.min(6,r*.33)*Math.max(0,cs[j]*grip.nz+sn[j]*grip.nx)**2:0
   surface[i]=Math.max(scan[i],.38*(a+b)+.24*scan[i])+extra+lift
  }
  return true
 }

 function sew(row){
  const {geo,profile,surface,def}=row,P=geo.attributes.position,w=def.width*.5
  const lip=def.kind==='ring'?.34:def.form==='double'?.41:def.press?.63:.69
  let i=0
  for(const [h,bump] of profile){
   const base=h<0?0:2*N
   for(let j=0;j<N;j++){
    const d=lerp(surface[N+j],surface[base+j],Math.abs(h))+lip*bump
    P.setXYZ(i++,sn[j]*d,h*w,cs[j]*d)
   }
  }
  P.needsUpdate=true;geo.computeVertexNormals()
 }
 const scale=new V(),rot=new T.Quaternion(),tangent=new V(),normal=new V(),down=new V(0,1,0),roll=new T.Quaternion(),right=new V(1,0,0)
 function thread(row){
  const {count,links,surface,def,points,arc}=row
  const chain=def.form==='chain',w=def.width
  // A pendant loads the front of its necklace. Trace the fitted section
  // at that height and spread the links by *arc length*, including at
  // the flat sides of an ankle or over the slope of the collarbone.
  let length=0
  for(let i=0;i<=N;i++){
   const j=i%N,t=row.fall?Math.max(cs[j],0)**1.8:0
   const d=lerp(surface[N+j],surface[2*N+j],t)+(chain?.39:.47)*w
   const p=points[i].set(d*sn[j],t*row.fall,d*cs[j])
   if(i)length+=p.distanceTo(points[i-1])
   arc[i]=length
  }
  const spacing=length/count
  for(let i=0,j=1;i<count;i++){
   const at=spacing*i
   while(j<N&&arc[j]<at)j++
   const a=points[j-1],b=points[j]
   const f=(at-arc[j-1])/(arc[j]-arc[j-1]||1)
   tmp.lerpVectors(a,b,f)
   tangent.subVectors(b,a).normalize()
   normal.set(tmp.x,0,tmp.z).projectOnPlane(tangent).normalize()
   end.crossVectors(normal,tangent)
   rot.setFromRotationMatrix(mat.makeBasis(tangent,end,normal))
   if(chain)rot.multiply(roll.setFromAxisAngle(right,i%2?.84:-.72))
   scale.set(chain?spacing*.77:spacing*.505,w*(chain?.41:.48),w*(chain?.49:.46))
   links.setMatrixAt(i,mat.compose(tmp,rot,scale))
  }
  links.instanceMatrix.needsUpdate=true
 }
 const origin=new V(),dir=new V(),prior=new V()
 function adorn(row,dt){
  const {def,pivot,group,surface,head,tip,velocity,prev}=row
  const pearl=def.form==='pearls',len=def.swing
  const offset=pearl?def.width*.88:def.form==='chain'?def.width*.62:def.kind==='ring'?.47:.72
  pivot.position.set(0,row.fall,surface[row.fall?2*N:N]+offset)
  if(!len)return
  const {axis,normal}=row
  origin.copy(pivot.position).applyQuaternion(group.quaternion).add(row.center)
  // A mass at the end of the little connector. A change in wrist or
  // ankle velocity moves the support first. Limit radial travel at the
  // surface and redirect any remaining impulse around it.
  const lift=def.kind==='neck'?.56:def.kind==='ankle'?.31:.23
  const reset=!row.live||dt===0||origin.distanceToSquared(prev)>len*len*16
  if(reset){
   dir.copy(axis).multiplyScalar(.65).addScaledVector(gravity,.86)
   dir.addScaledVector(normal,Math.max(0,lift-dir.dot(normal))).normalize()
   tip.copy(origin).addScaledVector(dir,len);velocity.set(0,0,0)
  }
  const floor=bedPresent()&&!belowBed(origin.x,origin.y,origin.z)?mattressZ:wardFloorZ
  let k=dt
  do{
   const h=Math.min(k,1/90)
   prior.copy(tip)
   // The first few links have a little bending stiffness.
   velocity.addScaledVector(gravity,925*h).addScaledVector(axis,113*h).multiplyScalar(Math.exp(-6.4*h))
   dir.subVectors(tip,origin).addScaledVector(velocity,h)
   if(dir.lengthSq()<.0001)dir.copy(axis)
   dir.normalize()
   if(dir.dot(normal)<lift){
    dir.projectOnPlane(normal)
    if(dir.lengthSq()<.0001)dir.copy(axis)
    dir.setLength(Math.sqrt(1-lift*lift)).addScaledVector(normal,lift)
   }
   const min=clamp((floor+head.scale.x-origin.z)/len,-1,.99)
   if(dir.z<min){
    dir.z=0
    if(dir.lengthSq()<1e-5)dir.set(0,1,0)
    dir.setLength(Math.sqrt(1-min*min));dir.z=min
   }
   tip.copy(origin).addScaledVector(dir,len)
   if(h>0)velocity.subVectors(tip,prior).multiplyScalar(1/h).projectOnPlane(dir).clampLength(0,176)
   k-=h
  }while(k>0)
  if(velocity.lengthSq()>.5||!row.live||origin.distanceToSquared(prev)>.04)moving=true
  prev.copy(origin);row.live=true
  dir.applyQuaternion(orientation.copy(group.quaternion).invert())
  head.position.copy(dir).multiplyScalar(len)
  head.quaternion.setFromUnitVectors(down,dir)
  row.stem.quaternion.copy(head.quaternion)
 }
 // A free band keeps its colour and details. Relax the fitted contour
 // to an ellipse and give the rim its own rounded arc contacts, leaving
 // the hole open. All coordinates here use the room's positive Y down.
 function relax(row){
  const {slot,def,surface,group}=row,kind=slot.kind,chain=!!row.links
  const size=kind==='ring'?handBones[slot.f][3]:jewelKinds[kind].r
  const a=size*(chain?1.16:1)+.22,b=size*(chain?.81:1)+.22
  const lip=chain?def.width*(def.form==='chain'?.39:.47):kind==='ring'?.28:.49
  const radius=t=>1/Math.hypot(Math.sin(t)/a,Math.cos(t)/b)
  row.fall=0
  for(let i=0;i<N;i++)surface[i]=surface[N+i]=surface[2*N+i]=radius(i*TAU/N)
  if(chain)thread(row)
  else sew(row)
  const contacts=[],count=kind==='ring'?8:12
  const rim=chain?def.width*.88:kind==='ring'?.74:1.32
  const point=t=>new V(Math.sin(t),0,Math.cos(t)).multiplyScalar(radius(t)+lip)
  for(let i=0;i<count;i++){
   const lo=point((i-.5)*TAU/count),hi=point((i+.5)*TAU/count)
   const center=lo.clone().lerp(hi,.5),dir=hi.sub(lo)
   contacts.push({center:center.toArray(),size:[dir.length()+rim*.56,def.width,rim],
    q:new T.Quaternion().setFromAxisAngle(down,Math.atan2(-dir.z,dir.x)),round:rim*.44})
  }
  if(row.pivot){
   const {head,pivot,stem}=row,r=head.scale.x,len=def.swing||0
   pivot.position.set(0,0,b+(chain?def.width*.66:lip+.19))
   // Unloaded pendants lie outward from the loop. Keep their connector
   // and charm in the same contact frame when picking them up again.
   if(len){
    head.position.set(0,0,len)
    stem.rotation.x=head.rotation.x=Math.PI/2
    contacts.push({center:[0,0,pivot.position.z+len*.5],size:[1.18,1.18,len],round:.57})
   }
   const width=def.ornament==='bow'?3.5:def.ornament==='rose'?2.7:2
   contacts.push({center:[0,0,pivot.position.z+len+r*.19],size:[width*r,len?r*1.18:2*r,len?2*r:1.2*r],round:r*.53})
  }
  group.updateMatrix()
  return contacts
 }
 const token=(key,value)=>key+'-'+value.style
 function recall(id){
  const p=loose.get(id)
  if(!p)return false
  if(owner===s.floorJewels){
   delete owner[id]
   p.leaveBin?.()
   if(s.binLoads?.[p.key]){
    delete s.binLoads[p.key]
    if(!Object.keys(s.binLoads).length)delete s.binLoads
   }
   if(s.dissolving){
    delete s.dissolving['p-'+p.key]
    if(!Object.keys(s.dissolving).length)delete s.dissolving
   }
  }
  loose.delete(id);props.remove(p)
  return true
 }
 function spawn(id,record){
  const {slot,value,pose}=record
  const row=make(slot,value,false),{group,def}=row
  dye(row,value.tone)
  const shapes=relax(row)
  group.position.fromArray(pose).clamp(new V(wardWalk.x0,wardWalk.y0,wardFloorZ),new V(wardWalk.x1,wardWalk.y1,wardPoseZ))
  group.quaternion.fromArray(pose,3).normalize()
  const mass={thigh:.33,ankle:.13,wrist:.105,ring:.036,neck:.19}[def.kind]
  const p=props.add('jewel-'+id,row.label,group,{record:false,kind:'jewel',mass,shapes})
  p.jewelRow=row
  p.dispose=()=>dispose(row)
  p.recycle=()=>recall(id)
  p.savePose=()=>{
   if(owner!==s.floorJewels||loose.get(id)!==p)return
   p.pos.toArray(pose);p.q.toArray(pose,3)
  }
  loose.set(id,p);props.wake(p);p.savePose()
  group.updateWorldMatrix(true,true)
  return p
 }
 function syncLoose(){
  if(!props)return
  if(owner!==s.floorJewels){
   grip=null
   for(const id of loose.keys())recall(id)
   owner=s.floorJewels??={}
   for(const [id,record] of Object.entries(owner))spawn(id,record)
  }
  // Trying a different design, then using Reset, must not eat an item
  // or cancel a running bin timer. Reconcile on leaving the fitting room.
  if(loose.size&&!dialog.open)for(const [key,value] of Object.entries(s.jewels||{}))recall(token(key,value))
 }
 function connect(roomProps){
  props=roomProps
  syncLoose()
 }
 function placeFree(key,value,point,q){
  const id=token(key,value)
  if(loose.has(id))return loose.get(id)
  const pose=[...point.toArray(),...q.toArray()]
  return spawn(id,owner[id]={slot:key,value:jewelValue(value.style,value),pose})
 }
 function fromCloset(before){
  if(!props)return
  syncLoose()
  // Only pieces actually removed in this visit go to the floor. A
  // change of colour or a swap is a fitting, not another physical copy.
  for(const [key,value] of Object.entries(before)){
   if(s.jewels[key])continue
   const slot=jewelSlots[key],r=jewelKinds[slot.kind].r
   if(!locate(slot,bindHeight(slot,value.height)))continue
   const sign=slot.id?side(slot.id):1
   const point=mid.clone()
   point.x+=sign*(r*2+18)
   point.z+=r+10
   if(slot.f!=null)point.y+=slot.f*10
   placeFree(key,value,point,new T.Quaternion().setFromAxisAngle(right,Math.PI/2))
  }
 }
 function clear(){
  for(const id of loose.keys())recall(id)
 }

 // Freeze the guide at pointer-down. Gravity and the underlying bone
 // can still move; neither counts towards the player's removal gesture.
 function begin(item,point,view=new V(0,0,-1),vertical=new V(0,1,0),pixel=.28,fitting=false){
  if(grip||!props||!root.visible||!item?.group.visible||worn.get(item.key)!==item)return false
  const value=s.jewels[item.key]
  if(value?.style!==item.style)return false
  const axis=item.axis.clone(),guide=axis.clone().projectOnPlane(view)
  const projection=guide.length()
  if(projection<.14)guide.copy(vertical)
  else guide.normalize()
  const across=new V().crossVectors(view,guide).normalize()
  const local=point.clone().sub(item.center).applyQuaternion(item.group.quaternion.clone().invert())
  const radius=Math.hypot(local.x,local.z)||1
  const length=bindHeight(item.slot,100)-bindHeight(item.slot,0)
  // A tiny finger chart still gets enough screen travel for fine input.
  const span=clamp(length*projection,pixel*45,pixel*245)
  const reach=jewelKinds[item.slot.kind].r
  grip={item,base:value,value,local,guide,across,span,view:view.clone(),point:point.clone(),
   fitting,path:fitting?null:dragTrace(0,0,0),
   nx:local.x/radius,nz:local.z/radius,delta:new V(),stress:0,turn:0,edge:0,
   slack:clamp(reach*1.7+item.def.width,pixel*58,pixel*104),pixel}
  return true
 }
 function move(delta,height=0,angle=0){
  if(!grip)return
  const g=grip,{item,guide,across,span,base,slack,pixel}=g
  const d=g.delta.set(delta.x,-delta.y,delta.z+height)
  g.turn+=angle
  const along=d.dot(guide),cross=d.dot(across)
  const wanted=base.height+100*along/span
  const stop=clamp(wanted,0,100)
  // Turn the clasp around the fitted cross-section. Sideways motion
  // alone never opens a clasp, even during a twist or a long swipe.
  const radians=cross/Math.max(pixel*54,jewelKinds[item.slot.kind].r*1.6)+g.turn
  g.value=jewelValue(base.style,{...base,height:stop,turn:(base.turn||0)+radians*180/Math.PI})
  if(g.fitting)return
  g.path.point(d.x,d.y,d.z)
  const extra=(wanted-stop)*span/100
  const edge=Math.sign(extra)
  // Require further outward motion past the stop. A single noisy
  // event followed by sub-pixel jitter cannot unlatch the band.
  if(!edge||edge!==g.edge){
   g.edge=edge
   g.threshold=Math.max(slack,Math.abs(extra)+pixel*8)
  }
  const tension=Math.abs(extra)/g.threshold
  g.stress=tension
  g.ready=tension>=1
  g.pull=clamp(tension,0,1)
 }
 function detach(carry=false){
  if(!grip||grip.fitting)return
  const g=grip,{item,value,base,local}=g,{key,group,slot}=item
  if(s.jewels[key]!==base||!group.visible||!root.visible){
   grip=null
   return
  }
  const q=group.quaternion.clone()
  const aim=g.delta.clone()
  const dir=aim.clone().projectOnPlane(item.axis)
  const reach=jewelKinds[slot.kind].r
  // Open the clasp towards the camera, clear the supporting limb and
  // hand the actual grabbed point to the shared free-body solver.
  const lift=g.view.clone().negate().projectOnPlane(item.axis)
  if(lift.lengthSq()<.04)lift.copy(item.normal)
  lift.normalize()
  if(dir.lengthSq()<1)dir.copy(lift)
  else dir.normalize().addScaledVector(lift,.82).normalize()
  if(dir.z<-.1)dir.copy(lift)
  const pos=g.point.clone().add(aim).sub(local.clone().applyQuaternion(q))
  const separation=pos.clone().sub(item.center).dot(dir)
  pos.addScaledVector(dir,Math.max(0,reach*2+item.def.width*.6+2-separation))
  const baseZ=bedPresent()&&!belowBed(pos.x,pos.y,pos.z)?mattressZ:wardFloorZ
  pos.z=Math.max(pos.z,baseZ+reach+3)
  delete s.jewels[key]
  // A quick button release may precede the first posed drag frame.
  // Force the next skin update to restore the pressure imprint.
  grip=null;lastSet=null
  const p=placeFree(key,value,pos,q)
  drop(item)
  if(carry)return props.begin(p,local.clone().applyQuaternion(p.q).add(p.pos))
  // Transfer the last deliberate hand motion. The clearance correction
  // and spring opening are not part of that velocity. An off-centre
  // pull shares its impulse between translation and tumbling.
  const lever=local.clone().applyQuaternion(p.q)
  p.velocity.copy(g.path.velocity(5.4))
  p.spin.crossVectors(lever,p.velocity).multiplyScalar(1/Math.max(1,reach*reach+lever.lengthSq())).clampLength(0,.125)
  p.velocity.sub(tmp.crossVectors(p.spin,lever))
  return p
 }
 function finish(cancel=false,release=false){
  if(!grip)return
  const {item,base,value,ready}=grip
  if(!cancel&&s.jewels[item.key]===base){
   if(release&&ready)return detach()
   s.jewels[item.key]=value
  }
  grip=null
 }

 // Resolve tiny targets in screen space only on pointer-down. Sample
 // actual band or link surfaces, never the empty centre of the loop.
 // The controller re-casts through the best sample to test occlusion.
 function near(x,y,camera,pad){
  let best=null,d2=pad*pad
  const sample=new V(),matrix=new M()
  function consider(row,item){
   if(!row.group.visible)return
   const {geo,links}=row
   const n=links?links.count:N
   for(let i=0;i<n;i++){
    if(links){
     links.getMatrixAt(i,matrix)
     sample.set(0,row.def.form==='chain'?1:0,0).applyMatrix4(matrix)
    }else{
     const pos=geo.attributes.position
     sample.fromBufferAttribute(pos,4*N+i).lerp(end.fromBufferAttribute(pos,4*N+(i+1)%N),.35)
    }
    sample.applyMatrix4(row.group.matrixWorld).project(camera)
    if(sample.z>1||sample.z< -1)continue
    const px=(1+sample.x)*313.5,py=(1-sample.y)*313.5
    const score=(x-px)**2+(y-py)**2
    if(score<d2){best={x:px,y:py,item};d2=score}
   }
  }
  if(root.visible)for(const row of worn.values())consider(row,row)
  for(const p of loose.values())consider(p.jewelRow,p)
  return best
 }
 function restore(){
  const changed=pressed.length>0
  while(pressed.length)pressed.pop().revert()
  return changed
 }
 function pose(t,inside,rows){
  if(rows)table=rows
  syncLoose()
  moving=!!grip
  const dt=lastTime==null||t-lastTime>350?0:clamp((t-lastTime)*.001,0,.08)
  lastTime=t
  const requested=lastSet=s.jewels
  for(const row of worn.values())if(requested?.[row.key]?.style!==row.style)drop(row)
  root.visible=false
  if(inside||!requested)return false
  for(const key in requested){
   const held=grip?.item.key===key&&requested[key]===grip.base
   const value=held?grip.value:requested[key]
   if(!Object.hasOwn(jewelSlots,key)||jewelStyles[value?.style]?.kind!==jewelSlots[key].kind)continue
   const row=worn.get(key)||make(key,value)
   row.height=value.height;row.pressure=value.pressure;row.turn=value.turn;row.pull=held?grip.pull||0:0
   dye(row,value.tone)
   row.group.visible=fit(row,value,dt)
   if(!row.group.visible){row.live=false;continue}
   root.visible=true
   if(row.links)thread(row)
   else sew(row)
   if(row.pivot)adorn(row,dt)
  }
  return pressed.length>0
 }
 return {root,worn,focus,restore,pose,changed,connect,loose,begin,move,finish,detach,fromCloset,clear,near,
  get held(){return grip},get moving(){return moving||!!grip}}
}
