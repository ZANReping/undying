// Room coordinates share the skeleton's bed plane. Z=0 is the pelvis,
// the mattress is at -32 and the floor is at -206.
function createWard(T,scene,renderer,software){
 const room=new T.Group()
 room.scale.y=-1;scene.add(room)
 const {PI:pi,sin,cos}=Math
 let seed=181
 function noise(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
 function material(color,shine=22,spec=0x252a36,options={}){
  return new T.MeshPhongMaterial({color,shininess:shine,specular:spec,...options})
 }
 const steel=material(0x687a81,54,0x8193a7),brass=material(0xb38355,50,0xefbd85)
 const dark=material(0x22313b),trim=material(0x101822),rubber=material(0x11151c,7,0x171719)
 const enamel=material(0x809792,25,0x36485b),ivory=material(0xd9d4c6),red=material(0x8d352c)
 const glow=c=>new T.MeshBasicMaterial({color:c,fog:false})
 const mint=glow(0x84ffdc),gold=glow(0xffb554),band=glow(0xc5f5ff)
 const tube=material(0x4b2528),brown=material(0x99502c,79,0xecc391)
 function add(p,x,y,z){
  const q=new T.Group();p.add(q);q.position.set(x,y,z);return q
 }
 const fixed=add(room,0,0,0),fixtures=createFixtures(T,room)
 function obj(p,g,m,x,y,z,shadow=true){
  const a=new T.Mesh(g,m);a.position.set(x,y,z);p.add(a)
  a.castShadow=shadow&&!m.isMeshBasicMaterial;a.receiveShadow=!m.isMeshBasicMaterial;return a
 }
 const unit=new T.BoxGeometry(1,1,1)
 function box(p,m,x,y,z,w,h,d,r=0,pitch=0,rimSteps=2){
  if(!r){
   const a=obj(p,unit,m,x,y,z);a.scale.set(w,h,d);return fixtures.shape(a,{type:'box',w,h,d})
  }
  // Soft cases need a denser fillet where the weave turns at the seam.
  const count=length=>2*rimSteps+(pitch?Math.max(1,Math.ceil((length-2*r)/pitch)):1)
  const div={x:count(w),y:count(h),z:count(d)}
  const g=new T.BoxGeometry(w,h,d,div.x,div.y,div.z),pos=g.attributes.position,n=g.attributes.normal
  const q=new T.Vector3(),base=new T.Vector3(),edge=new T.Vector3(w/2,h/2,d/2)
  r=Math.min(r,w*.49,h*.49,d*.49)
  for(let i=0;i<pos.count;i++){
   q.fromBufferAttribute(pos,i)
   for(const k of ['x','y','z']){
    const a=q[k]/edge[k],span=1-2*rimSteps/div[k],rim=a-clamp(a,-span,span)
    base[k]=clamp(a/span,-1,1)*(edge[k]-r)
    q[k]=Math.abs(rim)<1e-6?0:rim*div[k]/5
   }
   q.normalize()
   n.setXYZ(i,q.x,q.y,q.z)
   base.addScaledVector(q,r);pos.setXYZ(i,base.x,base.y,base.z)
  }
  return fixtures.shape(obj(p,g,m,x,y,z),{type:'box',w,h,d,r})
 }
 function cylinder(p,m,x,y,z,r,l,rt=r,segments=20,open=false){
  const a=obj(p,new T.CylinderGeometry(rt,r,l,segments,1,open),m,x,y,z)
  a.rotation.x=pi/2
  const diameter=Math.max(r,rt)*2
  return fixtures.shape(a,{type:'cylinder',w:diameter,h:l,d:diameter})
 }
 function rail(p,m,r,pts){
  const path=new T.CatmullRomCurve3(pts.map(v=>new T.Vector3(...v)))
  return fixtures.shape(obj(p,new T.TubeGeometry(path,pts.length*4,r,8,false),m,0,0,0),{type:'tube',path,r})
 }
 function texture(w,h,paint){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
  paint(canvas.getContext('2d'),w,h)
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex
 }
 function print(p,x,y,z,w,h,paint,lit=false){
  const map=texture(512,256,paint)
  const m=lit?new T.MeshBasicMaterial({map,fog:false}):material(0xffffff,14,0x141923,{map})
  const a=obj(p,new T.PlaneGeometry(w,h),m,x,y,z,false);a.scale.y=-1;return a
 }
 function label(str,sub,bg='#25333b',fg='#efe6cc'){
  return g=>{
   g.fillStyle=bg;g.fillRect(0,0,512,256);g.strokeStyle=fg;g.lineWidth=5;g.strokeRect(12,12,488,232)
   g.fillStyle=fg;g.font='bold 106px monospace';g.textAlign='center';g.fillText(str,256,138)
   g.font='bold 39px monospace';g.fillText(sub,256,210)
  }
 }
 // Surface wear and window shadows are in room space, not screen space.
 const floorTex=texture(1792,1792,(g,w,h)=>{
  g.fillStyle='#111821';g.fillRect(0,0,w,h)
  for(let j=0;j<28;j++)for(let i=0;i<28;i++){
   const x=i*64,y=j*64
   const l=((i+j)%2?24:16)+noise()*5
   g.fillStyle='hsl('+(197+noise()*23)+' 16% '+l+'%)'
   g.fillRect(x+1,y+1,62.6,62.6)
   g.fillStyle='#d1f5ff26';g.fillRect(x+1,y+1,62,1.5);g.fillRect(x+1,y+1,1,62)
   g.fillStyle='#10142063';g.fillRect(x+2,y+62,62,1.5)
  }
  for(let i=0;i<69000;i++){
   g.fillStyle=i%2?'#14212b26':'#edead50f'
   g.fillRect(noise()*w,noise()*h,noise()*5,noise()*2.3)
  }
  g.save();g.translate(733,960);g.rotate(-.43)
  const light=g.createLinearGradient(-600,0,770,0)
  light.addColorStop(0,'#70e3ff00');light.addColorStop(.4,'#95e1ff39');light.addColorStop(1,'#7bcef600')
  g.fillStyle=light
  for(let i=-5;i<5;i++)g.fillRect(-630,i*95,1400,61)
  g.restore()
  g.fillStyle='#bca7728f'
  for(const x of [666,1123]){
   g.fillRect(x,479,3,832)
   for(let i=0;i<16;i++)g.fillRect(x-3,498+52*i,9,3)
  }
  // Painted docking bays follow the actual floor grid. All four are
  // empty and traversable. No new colliders or per-frame draw calls.
  g.save()
  g.translate(896,896);g.scale(1,-1)
  g.textAlign='center';g.textBaseline='middle'
  for(let i=0;i<4;i++){
   const c=i%2?'#b8f1e46b':'#fed29c6e'
   g.fillStyle=c;g.strokeStyle=c;g.lineWidth=3
   for(const side of [-1,1]){
    for(const end of [-1,1]){
     const x=side*216,y=-605+end*130
     g.beginPath();g.moveTo(x-side*54,y);g.lineTo(x,y);g.lineTo(x,y-end*40);g.stroke()
    }
    for(let j=0;j<7;j++)g.fillRect(side*216-2,-665+20*j,4,10)
    g.fillRect(side*117-47,-607,94,2)
   }
   g.save();g.translate(0,-605);g.rotate(-i*pi/2)
   g.font='bold 61px monospace';g.fillText('0'+(i+1),0,-3)
   g.font='bold 14px monospace';g.fillText('B A Y',0,39)
   g.restore()
   g.rotate(pi/2)
  }
  g.restore()
  const v=g.createRadialGradient(896,896,258,896,896,1225)
  v.addColorStop(0,'#06112700');v.addColorStop(1,'#06101dc9')
  g.fillStyle=v;g.fillRect(0,0,w,h)
 })
 const floorMat=material(0xffffff,15,0x192632,{map:floorTex})
 const floor=obj(room,new T.PlaneGeometry(roomSpan,roomSpan),floorMat,314,313,wardFloorZ,false)
 const shadeTex=texture(128,128,g=>{
  const v=g.createRadialGradient(64,64,3,64,64,64)
  v.addColorStop(0,'rgba(3,5,14,1)');v.addColorStop(.55,'rgba(3,5,14,.6)');v.addColorStop(1,'rgba(3,5,14,0)')
  g.fillStyle=v;g.fillRect(0,0,128,128)
 })
 // Cart and floor accents share a radial falloff. An RGBA vertex stream
 // lets every projection retain its own opacity in a single draw.
 const shadowHandles=new Set(),inverseRoom=new T.Matrix4(),localShadow=new T.Matrix4()
 const contacts=new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({
  transparent:true,vertexColors:true,map:shadeTex,depthWrite:false}))
 contacts.name='接触阴影';contacts.raycast=()=>{};contacts.renderOrder=-2
 contacts.frustumCulled=false;room.add(contacts)
 let capacity=0
 function contact(p,x,y,z,w,h,opacity){
  const a=new T.Object3D()
  a.position.set(x,y,z);a.scale.set(w,h,1);a.opacity=opacity
  a.dispose=()=>{shadowHandles.delete(a);a.removeFromParent()}
  p.add(a);shadowHandles.add(a)
  return a
 }
 function projectShadows(){
  const needed=shadowHandles.size
  if(needed>capacity){
   capacity=Math.max(64,capacity*2,needed)
   const geo=new T.BufferGeometry(),uv=new Float32Array(8*capacity),ix=[]
   for(let i=0;i<capacity;i++){
    const k=4*i
    ix.push(k,k+2,k+1,k+2,k+3,k+1)
    uv.set([0,1,1,1,0,0,1,0],i*8)
   }
   geo.setIndex(ix)
   geo.setAttribute('uv',new T.BufferAttribute(uv,2))
   geo.setAttribute('color',new T.BufferAttribute(new Float32Array(capacity*16).fill(1),4).setUsage(T.DynamicDrawUsage))
   geo.setAttribute('position',new T.BufferAttribute(new Float32Array(capacity*12),3).setUsage(T.DynamicDrawUsage))
   contacts.geometry.dispose();contacts.geometry=geo
  }
  const {position,color}=contacts.geometry.attributes
  room.updateWorldMatrix(true,false)
  inverseRoom.copy(room.matrixWorld).invert()
  let i=0
  const intensity=s.locations?.active==='whitebox'?.48:1
  shadows:for(const a of shadowHandles){
   if(!a.visible||a.opacity<=.001||!a.parent)continue
   for(let p=a.parent;p&&p!==room;p=p.parent)if(!p.visible)continue shadows
   a.updateWorldMatrix(a.parent!==room,false)
   const m=localShadow.multiplyMatrices(inverseRoom,a.matrixWorld).elements
   for(let j=0;j<4;j++,i++){
    const u=(j&1)-.5,v=.5-(j>>1)
    position.setXYZ(i,m[12]+u*m[0]+v*m[4],m[13]+u*m[1]+v*m[5],m[14]+u*m[2]+v*m[6])
    color.setW(i,a.opacity*intensity)
   }
  }
  contacts.geometry.setDrawRange(0,i*1.5)
  position.needsUpdate=color.needsUpdate=true
 }
 contact(fixed,321,311,-205.4,457,984,.9)
 // Mattress, quilted welting, pillow and a tubular steel undercarriage.
 const fabric=texture(512,512,g=>{
  g.fillStyle='#79848d';g.fillRect(0,0,512,512)
  for(let i=0;i<512;i++){
   g.fillStyle=i%2?'#fff4df0c':'#070c1e0c';g.fillRect(0,i,512,1);g.fillRect(i,0,1,512)
  }
  for(let i=0;i<14500;i++){
   g.fillStyle=i%2?'#f7ebcf11':'#18203415';g.fillRect(noise()*512,noise()*512,1,1)
  }
 })
 const cloth=material(0xe5e1ee,8,0x141822,{map:fabric})
 const linen=material(0xdae2e1,12,0x1b1922)
 box(fixed,dark,314,303,-78,217,606,23,8)
 box(fixed,steel,314,303,-69,219,608,7,3)
 // Match the physical support surface. The small folds are centred on
 // the same height as the compliant contact layer, including at the hips.
 const sheetZ=mattressZ,mattressTop=mattressZ-4
 box(fixed,cloth,314,303,mattressTop-17,205,593,34,14)
 const sheet=new T.PlaneGeometry(178,566,44,98),pos=sheet.attributes.position
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),y=pos.getY(i)
  // Loft falls away to the bound edge of the sheet. Keep the curved
  // mattress sides low enough for the heel to roll over the piping.
  const loft=footSoft(0,18,Math.min(89-Math.abs(x),283-Math.abs(y)))
  const creases=.45*sin(.098*y+Math.abs(x)*.064+sin(y*.033)*2)+.22*sin(.24*y+.19*x+2*sin(x*.042))+.08*sin(.41*y+x*.32)
  pos.setZ(i,(mattressTop-sheetZ)*(1-loft)+loft*creases)
 }
 sheet.computeVertexNormals()
 const linenTop=obj(fixed,sheet,cloth,314,303,sheetZ,false)

 // The sheet is triangulated from top left to bottom right in rows.
 // Follow the same b–d diagonal as PlaneGeometry, including the small
 // height differences underneath the two heels. Off the quilt the
 // exposed mattress is flat, then curves over its rounded edge.
 fixtures.sheetHeight=(x,y,unloaded=false)=>{
  if(!unloaded&&!bedPresent())return wardFloorZ
  const u=(x-225)*44/178,v=(586-y)*98/566
  const edge=Math.max(Math.abs(x-314)-88.5,Math.abs(y-303)-282.5,0)
  if(edge>0)return mattressTop-14+Math.sqrt(Math.max(0,196-edge*edge))
  const col=clamp(Math.floor(u),0,43),row=clamp(Math.floor(v),0,97)
  const a=row*45+col,fx=u-col,fy=v-row
  const z=fx+fy<1?pos.getZ(a)*(1-fx-fy)+pos.getZ(a+1)*fx+pos.getZ(a+45)*fy:
   pos.getZ(a+46)*(fx+fy-1)+pos.getZ(a+45)*(1-fx)+pos.getZ(a+1)*(1-fy)
  return Math.max(mattressTop,z+sheetZ)
 }
 for(const d of [-1,1]){
  const x=314+d*106
  box(fixed,steel,x,302,-43,7,579,9,3)
  box(fixed,brass,x,302,-40,2.6,568,4,1)
  box(fixed,steel,x,302,-121,7,548,9)
  for(const y of [28,578]){
   const tx=314+d*92
   cylinder(fixed,steel,tx,y,-132,6.5,102)
   cylinder(fixed,brass,tx,y,-102,7,11)
   box(fixed,dark,tx,y,-178,17,17,18,3)
   const wheel=cylinder(fixed,rubber,tx,y,-192,14,12)
   wheel.rotation.y=pi/2;wheel.rotation.x=0
   const hub=cylinder(fixed,steel,tx,y,-192,7,14);hub.rotation.set(0,pi/2,0)
   contact(fixed,tx,y,-205,55,48,.92)
  }
  for(const y of [62,265,335,540]){
   cylinder(fixed,dark,x,y,-49,5,21);cylinder(fixed,brass,x,y,-37,3.3,3)
  }
  for(const y of [118,393]){
   fixtures.guard(
    rail(fixed,steel,2.65,[[x,y,-64],[x,y,-25],[x,y+9,-15],[x,y+72,-15],[x,y+82,-25],[x,y+82,-64]]),
    box(fixed,dark,x,y+40,-14,7.6,55,7.7,3))
  }
 }
 for(const y of [4,602]){
  fixtures.guard(
   rail(fixed,steel,4.7,[[212,y,-71],[212,y,-22],[224,y,-8],[404,y,-8],[416,y,-22],[416,y,-71]]),
   box(fixed,dark,314,y,-34,185,9,45,4),
   cylinder(fixed,brass,212,y,-24,5.8,9),cylinder(fixed,brass,416,y,-24,5.8,9))
 }
 print(fixed,314,607,-34,49,24,label('07','STATION'),true).rotation.x=-pi/2
 const pillowMesh=box(fixed,linen.clone(),314,65,-25,161,94,24,11,2.4,5)
 pillowMesh.rotation.z=-.024
 const pillow=makePillow(T,pillowMesh,texture,noise)
 const bedShade=mattressOcclusion(T,cloth,pillow,fixtures,renderer?.capabilities?.isWebGL2)
 const support=[]
 for(let i=0;i<16;i++)support.push(contact(room,314,313,-28.25,10,10,.66))
 // Medical trolleys, castors, shallow drawers and enamel trays.
 function cart(x,y,w,h,z){
  const a=add(room,x,y,z)
  contact(a,5,3,-205.2-z,w*1.76,h*1.9,.8)
  box(a,enamel,0,0,-6,w,h,10,4)
  box(a,dark,0,0,0,w-6,h-6,2)
  box(a,steel,0,0,-108,w-5,h-5,6,2)
  box(a,dark,0,0,-27,w-12,h-14,30,4)
  box(a,enamel,0,h*.5-5,-27,w-15,5,26,2)
  box(a,brass,0,h*.5,-26,33,6,4,1.8)
  for(let i of [-1,1]){
   box(a,steel,0,i*(h/2-2),1,w,4,6,1.3)
   box(a,steel,i*(w/2-2),0,1,4,h,6,1.3)
   for(let j of [-1,1]){
    const X=i*(w*.5-6),Y=j*(h*.5-6)
    cylinder(a,steel,X,Y,(-190-z)/2,3,184+z)
    cylinder(a,rubber,X,Y,-191-z,6,11)
    box(a,rubber,X,Y,-197-z,10,16,17,4)
   }
  }
  return a
 }
 // The carts keep their own handles and frame. Inventory occupies the
 // independent room root so it can leave the cart, stack and fall.
 const props=makeProps(T,room,fixtures,contact)
 const drug=cart(103,332,137,104,-26)
 const supply=fixtures.register('supply','药品车',drug,69,55,6)
 const glass=material(0xd6f6ff,93,0xebfaff,{opacity:.195,transparent:true,depthWrite:false})
 const amber=material(0xdf9467,82,0xffefd9,{opacity:.26,transparent:true,depthWrite:false})
 // Two soft light strips reflected by the curved bottle wall. Keep
 // transparency at normal incidence, including in front of the liquid.
 for(const m of [glass,amber]){
  m.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 vEye=normalize(vViewPosition);
    vec3 glassR=reflect(-vEye,normal);
    float edge=pow(1.-clamp(dot(vEye,normal),0.,1.),3.);
    float strip=1.-smoothstep(.016,.073,abs(glassR.x+.44+.16*glassR.y));
    float key=strip*smoothstep(-.9,.26,glassR.z)+.37*pow(max(0.,glassR.y),11.);
    outgoingLight+=vec3(.51,.72,.78)*(.91*key+.32*edge);
    diffuseColor.a=clamp(diffuseColor.a+edge*.47+key*.262,0.,.91);
    #include <opaque_fragment>`)
  }
 }
 function knurl(mat){
  const map=texture(512,64,(g,w,h)=>{
   g.fillStyle='#fff';g.fillRect(0,0,w,h)
   for(let i=0;i<w;i+=8){
    g.fillStyle='#b5b3b3';g.fillRect(i,6,2,h-12)
    g.fillStyle='#dfdada';g.fillRect(i+2,6,1,h-12)
   }
   g.fillStyle='#9f9c9a';g.fillRect(0,h-4,w,3)
  })
  const m=mat.clone();m.map=map;return m
 }
 const caps=[knurl(brass),knurl(red)]
 function vialLabel(i){
  const map=texture(512,88,(g,w,h)=>{
   g.fillStyle='#eee5ce';g.fillRect(0,0,w,h)
   g.scale(-1,1);g.translate(-w,0)
   for(let x=0;x<w;x+=256){
    g.fillStyle=i<3?'#30545e':'#823529'
    g.fillRect(x+8,8,65,72)
    g.fillStyle='#fff5de';g.font='bold 41px monospace';g.fillText('0'+(i+1),x+16,58)
    g.fillStyle='#1c333f';g.font='bold 23px monospace';g.fillText('LAB  /  07',x+86,35)
    g.fillRect(x+86,45,153,2)
    for(let j=0;j<34;j++)g.fillRect(x+86+j*4.4,54,(j*7)%3+1,19)
   }
  })
  return material(0xffffff,11,0x171615,{map})
 }
 const dose=[0x8b3718,0x258083,0xb25043,0xb97923,0x4b7499,0x702f44]
 function bottle(i,x,y,h,r,cap){
  const total=h*1.085,body=add(room,x,y,total*.5+1),lo=-total*.5
  const bottleGlass=i%3===1?glass:amber
  cylinder(body,bottleGlass,0,0,lo+h*.42,r,h*.84,r,36)
  cylinder(body,bottleGlass,0,0,lo+h*.889,r,h*.114,r*.62,36)
  cylinder(body,caps[+(i>=3)],0,0,lo+h,r*.74,h*.17,r*.74,40)
  cylinder(body,steel,0,0,lo+h*.924,r*.739,.74)
  cylinder(body,vialLabel(i),0,0,lo+h*.31,r+.19,h*.223,r+.19,36,true)
  cylinder(body,cap,0,0,lo+h*.416,r+.23,h*.032)
  const stamp=print(body,0,0,lo+total+.05,r*.96,r*.48,(c,w,h)=>{
   c.fillStyle=i<3?'#c69969':'#963e39';c.fillRect(0,0,w,h)
   c.font='bold 205px monospace';c.fillStyle='#fff2d7';c.textAlign='center';c.fillText('0'+(i+1),256,203)
  })
  stamp.name='瓶盖编号'
  const fluid=bottleLiquid(T,body,r-.61,h*.811,lo+h*.43,dose[i],.52+.069*(i%4))
  props.add('vial'+i,'药瓶 0'+(i+1),body,{dock:supply,fluid,mass:.94,shapes:[
   {cylinder:true,size:[2*r,2*r,h*.897],center:[0,0,lo+h*.4485]},
   {cylinder:true,size:[r*1.474,r*1.474,h*.19],center:[0,0,lo+h*.99]}]})
 }
 for(let j=0;j<2;j++)for(let i=0;i<3;i++)bottle(3*j+i,9+i*21,-33+23*j,26+11*(1-j),8.6,j?red:brass)
 const pan=add(room,-32,-17,3.5),panShapes=[{size:[54,55,5],round:1.54}]
 box(pan,steel,0,0,0,54,55,5,2)
 for(const d of [-1,1]){
  box(pan,steel,26*d,0,3.1,2,54,3,.86)
  box(pan,steel,0,26.5*d,3.1,51,2,3,.86)
  panShapes.push({size:[2,54,3],round:.86,center:[26*d,0,3.1]},
   {size:[51,2,3],round:.86,center:[0,26.5*d,3.1]})
 }
 props.add('tray','搪瓷托盘',pan,{dock:supply,mass:1.36,shapes:panShapes})
 for(let i=0;i<4;i++){
  const a=add(room,-33,-17,8+i*4)
  const pad=box(a,ivory,0,0,0,42,41,4,1.8,3.1)
  a.rotation.z=.05*sin(i*5)
  pad.userData.pinch='纱布';pad.userData.range=11
  props.add('gauze'+i,'纱布 '+(i+1),a,{dock:supply,mass:.27,shapes:[{size:[42,41,4],round:1.8}]})
 }
 for(let i=0;i<3;i++){
  const a=add(room,-52+18*i,28,2.5)
  for(const k of [-1,1])rail(a,steel,1.19,[[0,-14,0],[k*2.5,-2,0],[k*4,9,0],[k*3.5,14,0]])
  box(a,brass,0,-10,0,4,7,2.6,1)
  a.rotation.z=-.25
  props.add('forceps'+i,'器械镊 '+(i+1),a,{dock:supply,mass:.42,shapes:[{size:[9.5,30,2.9],round:1.42}]})
 }
 const pack=add(room,26,26,4.5)
 box(pack,linen,0,0,0,56,28,7,3)
 print(pack,0,0,3.61,45,23,label('MED','STERILE','#eee1ce','#853e3a'))
 props.add('packet','无菌包',pack,{dock:supply,mass:.7,shapes:[{size:[56,28,7],round:3}]})
 // Stand and transparent infusion reservoir.
 const pole=add(room,130,114,0),stand=add(pole,-130,-114,0)
 contact(pole,0,0,-205.2,169,163,.76)
 const iv=fixtures.register('iv','输液架',pole,48,48,48,[208,231,277,35,2.5])
 cylinder(stand,steel,130,114,-40,3,296)
 cylinder(stand,dark,130,114,-113,5.5,131)
 for(let i=0;i<5;i++){
  const x=130+cos(i*1.257)*42,y=114+sin(i*1.257)*42
  rail(stand,steel,3,[[130,114,-179],[x,y,-191]])
  cylinder(stand,rubber,x,y,-198,6,14)
 }
 rail(stand,steel,2.4,[[109,114,96],[113,114,106],[162,114,106],[168,114,100],[167,114,93]])
 const unitIV=add(room,35,0,61)
 cylinder(unitIV,glass,0,0,0,13,52)
 cylinder(unitIV,steel,0,0,26,12,5);cylinder(unitIV,ivory,0,0,-28,7,6)
 cylinder(unitIV,glass,0,0,-36,4,12)
 for(let i=0;i<6;i++)box(unitIV,ivory,1,12,17-i*6,i%2?6:11,1.2,.95)
 const reservoir=bottleLiquid(T,unitIV,12.32,49,0,0x57a3af,.603,.15)
 props.add('reservoir','输液瓶',unitIV,{dock:iv,mass:1.6,fluid:reservoir,shapes:[
  {cylinder:true,size:[26,26,54.5],center:[0,0,1.25]},{cylinder:true,size:[8,8,16],center:[0,0,-34]}]})
 // A stationary coupler stays on the stand when the bottle is lifted.
 rail(stand,steel,1.1,[[130,114,18],[152,114,18],[165,116,18]])
 cylinder(stand,steel,165,116.5,17.5,4,3)
 fixtures.link(iv,tube,1.3,[[165,116.5,19],[165,125,-12],[157,182,-61],[176,237,-79],[195,246,-62],[208,231,-44]])
 // Tilted CRT with a live trace, engraved fascia, pilot lamps and cables.
 const cartRight=cart(538,160,145,114,-35)
 const ecg=fixtures.register('monitor','监护车',cartRight,73,61,6,[417,271,302,-53,2])
 box(cartRight,dark,0,0,5,106,76,8,3)
 box(cartRight,steel,0,7,16,87,44,19,5)
 const monitor=add(cartRight,0,-4,49);monitor.rotation.x=-.46
 box(monitor,enamel,0,0,0,128,87,65,9)
 box(monitor,dark,0,0,31,120,80,8,4)
 box(monitor,rubber,-14,0,36,84,63,5,2)
 const crt=print(monitor,-14,0,39,77,55,()=>{},true)
 const g=crt.material.map.image.getContext('2d')
 for(let i=0;i<3;i++){
  cylinder(monitor,steel,43,-4+i*16,39,6,6)
  cylinder(monitor,dark,43,-4+i*16,43,4.7,4)
  box(monitor,ivory,43,-6+i*16,45.1,.95,4,1)
 }
 for(let i=0;i<3;i++)cylinder(monitor,[mint,gold,red][i],35+i*9,-24,37,2.6,5)
 for(let i=0;i<8;i++)box(monitor,trim,64,2+i*3,0,1,1.5,25)
 for(let i=0;i<3;i++)fixtures.link(ecg,i===1?tube:rubber,1.65,[[485+i*6,162,-8],[470-i*3,210,-55],[462+i*9,247,-149],[445+i*3,282,-154],[417,271-i*4,-50]])
 const board=cart(552,412,106,95,-62)
 const fileCart=fixtures.register('chart','病历车',board,54,51,6)
 const chart=add(room,-7,1,3);chart.rotation.z=.21
 box(chart,brass,0,0,0,60,79,4,1.8)
 print(chart,0,0,2.2,56,75,(g,w,h)=>{
  g.fillStyle='#e6d9c3';g.fillRect(0,0,w,h);g.fillStyle='#642d31';g.font='bold 33px monospace';g.fillText('WARD / 07',30,56)
  for(let j=0;j<12;j++){g.fillStyle='#655557';g.fillRect(28,70+j*14,200+220*noise(),2)}
 })
 box(chart,steel,0,-36,4,28,7,4,1.4)
 props.add('notes','病历夹',chart,{dock:fileCart,mass:1.3,shapes:[{size:[60,79,4],round:1.8},
  {size:[28,7,4],round:1.4,center:[0,-36,4]}]})
 const stylus=add(room,36,-5,2.87)
 box(stylus,brass,0,0,0,3.6,55,3.6,1.68)
 box(stylus,dark,0,-18,.34,4.2,18,4.1,1.85)
 box(stylus,steel,0,-15,2.4,1.5,13,.75,.3)
 stylus.rotation.z=.108
 props.add('stylus','记录笔',stylus,{dock:fileCart,mass:.28,shapes:[{size:[3.6,55,3.6],round:1.68},
  {size:[4.2,18,4.1],center:[0,-18,.34],round:1.85},{size:[1.5,13,.75],center:[0,-15,2.4],round:.3}]})
 const bloom=texture(128,128,g=>{
  const halo=g.createRadialGradient(64,64,0,64,64,64)
  for(const [r,alpha] of [[0,1],[.14,.5],[.4,.14],[1,0]])halo.addColorStop(r,'rgba(255,255,255,'+alpha+')')
  g.fillStyle=halo;g.fillRect(0,0,128,128)
 })
 function halo(p,x,y,z,w,h,color,opacity){
  const light=new T.Sprite(new T.SpriteMaterial({map:bloom,color,opacity,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
  light.position.set(x,y,z);light.scale.set(w,h,1);p.add(light)
 }
 halo(monitor,-14,0,42,130,118,0x4cffdc,.16)
 halo(monitor,36,-24,41,27,27,0x66ffdf,.52)
 for(const d of [-1,1]){
  box(fixed,dark,314+107*d,299,-74,6,47,15,2)
  box(fixed,mint,314+110*d,299,-74,2,31,3)
  halo(fixed,314+112*d,299,-74,89,72,0x40ffe7,.36)
 }
 // Perimeter walls are cut away on the camera side of the diorama.
 const walls=[]
 for(let i=0;i<4;i++){
  const a=i*pi/2,wall=add(room,314+sin(a)*(wardHalf-8),313-cos(a)*(wardHalf-8),0)
  wall.rotation.z=a;walls.push(wall)
  box(wall,dark,0,0,51,roomSpan,14,516)
  box(wall,trim,0,10,-188,roomSpan,19,34)
  for(let j=-5;j<=5;j++){
   box(wall,enamel,j*160,9,-96,157,7,141)
   box(wall,steel,j*160,16,-19,160,9,5)
   box(wall,trim,j*160,11,125,155,6,246)
   box(wall,material(0x344953),j*160,18,126,146,4,236)
  }
  for(const x of [-464,464]){
   box(wall,rubber,x,22,96,278,16,173)
   box(wall,glow(0x8dbbc9),x,31,96,257,4,150)
   for(let j=0;j<11;j++)box(wall,dark,x,40,28+j*14,259,13,5).rotation.x=-.4
   box(wall,band,x,37,205,205,12,6)
   for(const dx of [-65,0,65])halo(wall,x+dx,50,205,220,161,0x90e5ff,.42)
  }
  box(wall,trim,0,23,-20,222,17,364)
  print(wall,0,36,203,132,66,label('07','ISOLATION','#0f2535','#9febe8'),true).rotation.x=-pi/2
  box(wall,trim,-139,26,-10,27,24,47,3)
  box(wall,gold,-139,39,0,19,4,6)
  halo(wall,-139,43,0,60,60,0xffad58,.5)
  for(let d of [-1,1]){
   box(wall,dark,53*d,33,-20,102,9,351)
   box(wall,steel,53*d,40,53,65,10,98,4)
   box(wall,glow(0x3d6573),53*d,46,53,56,4,87)
   box(wall,brass,22*d,43,-56,30,7,5)
  }
 }
 // Merge immobile surfaces by material to keep WebGL draw calls bounded.
 function batch(parent){
  const bins=new Map()
  parent.updateMatrixWorld(true)
  const inv=parent.matrixWorld.clone().invert()
  parent.traverse(o=>{
   // A deformable surface owns both its original transform and its
   // adjacency. Keep it independently pickable after material batching.
   if(!o.isMesh||o.material.transparent||o===crt||o.userData.pinch||o.userData.deforms)return
   const m=o.material
   if(!bins.has(m))bins.set(m,[])
   bins.get(m).push(o)
  })
  for(const [m,list] of bins){
   if(list.length<2)continue
   const ps=[],ns=[],uv=[],idx=[]
   for(const o of list){
    const geo=o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)),off=ps.length/3
    for(let i=0;i<geo.attributes.position.array.length;i++){
     ps.push(geo.attributes.position.array[i]);ns.push(geo.attributes.normal.array[i])
    }
    uv.push(...geo.attributes.uv.array)
    for(let i=0;i<geo.index.count;i++)idx.push(geo.index.array[i]+off)
    o.removeFromParent();geo.dispose()
   }
   const geo=new T.BufferGeometry()
   for(const [name,arr,n] of [['position',ps,3],['normal',ns,3],['uv',uv,2]])geo.setAttribute(name,new T.Float32BufferAttribute(arr,n))
   geo.setIndex(idx);obj(parent,geo,m,0,0,0)
  }
 }
 fixtures.attach(fixed)
 batch(fixed);walls.forEach(batch)
 // The ward remains an open diorama in overhead and room views. From
 // the side, continue the wall panels and overhead service rails up to
 // the new lift limit. Share each parent's camera-side cutaway.
 const upperWalls=walls.map(wall=>{
  const p=add(wall,0,0,0),top=wardCeilingZ+120,base=308
  const span=top-base,z=base+span*.5
  box(p,dark,0,0,z,roomSpan,14,span)
  for(let j=-5;j<=5;j++){
   const x=160*j
   box(p,trim,x,11,z,155,6,span-26)
   box(p,dark,x,15,z-23,145,4,span-99)
   box(p,steel,x,18,base+48,149,5,5)
   if(j%2===0){
    box(p,steel,x,16,top-48,133,7,19)
    box(p,band,x,21,top-49,120,3,8)
   }
  }
  for(const h of [base+7,top-7])box(p,trim,0,15,h,roomSpan,18,13)
  batch(p)
  for(const o of p.children)o.castShadow=false
  return p
 })
 for(const p of fixtures.items)batch(p.group)
 for(const p of props.list)batch(p.group)
 fixed.visible=bedPresent()
 const station=makeWardStation(T,{room,cart:cartRight,fixtures,box,add,print,cylinder,material,glow,batch,steel,rubber,trim,dark,enamel,brass})
 const machine=simulation.machine=typeof makeApparatus==='function'?makeApparatus(T,room,fixtures):null
 simulation.props=props
 const query=makeTriangleQuery(T)
 room.traverse(o=>{
  if(o.isMesh&&!o.userData.deforms&&o.raycast===T.Mesh.prototype.raycast&&o.geometry.index?.count>144)
   o.raycast=query.raycast
 })
 const location=typeof makeLocationManager==='function'?makeLocationManager(T,{
  room,props,fixtures,texture,contact,floorMat,floorTex,cloth,linen:pillowMesh.material,steel,walls
 }):null
 const screen=new T.Frustum(),vp=new T.Matrix4()
 let lastTrace=-200,oldBpm,oldPhase,oldAmplitude,oldOff
 let layoutFlags=s.roomHidden
 function syncEquipment(){
  const bed=bedPresent(),changed=fixed.visible!==bed
  layoutFlags=s.roomHidden
  fixed.visible=bed
  station.sync()
  fixtures.syncEquipment(true)
  if(changed)changeBedSupport(bed)
  restIsland.asleep=false;restIsland.quiet=restIsland.slow=0
 }
 function update(t,camera,signals,patient,loose){
  if(layoutFlags!==s.roomHidden)syncEquipment()
  if(fixed.visible){
   pillow.update(t)
   bedShade.update(t,patient,loose,props)
  }
  const pos=camera.position
  const lateral=Math.abs(camera.matrixWorld.elements[10])<.86
  for(const p of upperWalls)p.visible=lateral
  for(const wall of walls)wall.visible=(wall.position.x-314)*(pos.x-314)+(wall.position.y-313)*(-pos.y-313)<(wardHalf-8)*(wardHalf-104)
  location?.update(t,camera)
  let j=0
  for(const c of simulation.chains)for(const e of c.edges){
   const {a,b}=e
   const o=support[j++];if(!o)continue
   const radius=profile(e.id,(a.by+b.by)/2)[1]
   const h=(nodeHeight(e.id,a)+nodeHeight(e.id,b))*.5
   o.position.x=(a.x+b.x)/2;o.position.y=(a.y+b.y)/2
   const floor=belowBed(o.position.x,o.position.y,h)
   const lift=Math.max(0,h-wardFloorZ-radius)
   o.visible=floor&&lift<115
   if(!o.visible)continue
   o.position.z=wardFloorZ+.49
   o.scale.set(radius*4.5+lift*.53,Math.max(3*radius,dist(a,b)*1.65),1)
   o.rotation.z=downAngle(a,b);o.opacity=.43/(1+lift*.086)
  }
  for(;j<support.length;j++)support[j].visible=false
  projectShadows()
  if(!cartRight.visible)return
  if(t-lastTrace>70||t<lastTrace){
   // Skip the 512 × 256 texture upload when close-ups exclude the
   // monitor, or when its trace, readout and amplitude are unchanged.
   const off=isDown(),bpm=signals?.bpm??Math.round(72+vitalScale('pain')*.58)
   const phase=signals?.pulse??(s.motion?t*.0012:0),amp=signals?.amplitude??1
   if(off===oldOff&&(off||oldBpm===bpm&&phase===oldPhase&&oldAmplitude===amp))return
   crt.updateWorldMatrix(true,false)
   screen.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
   if(!screen.intersectsObject(crt))return
   oldOff=off;oldBpm=bpm;oldPhase=phase;oldAmplitude=amp;lastTrace=t
   g.fillStyle='#04171e';g.fillRect(0,0,512,256)
   g.fillStyle='#194048'
   for(let i=0;i<512;i+=26){g.fillRect(i,0,1.6,256);g.fillRect(0,i,512,1.6)}
   g.fillStyle='#9effde';g.font='bold 36px monospace';g.fillText('ECG',18,44)
   g.font='bold 58px monospace';g.fillText(!off?String(bpm):'--',392,60)
   g.strokeStyle='#66ffd4';g.lineWidth=5;g.shadowColor='#00ffbb';g.shadowBlur=12
   g.beginPath()
   for(let i=0;i<512;i++){
    const k=(i+194*(phase+.15))%194
    const peak=(n,w)=>Math.exp(-(((k-n)/w)**2))
    const q=!off?peak(23,7)*11+peak(66,3.4)*81-peak(72,4)*43+peak(97,11)*19:0
    g.lineTo(i,143-q*amp)
   }
   g.stroke();g.shadowBlur=0
   g.fillStyle='#ffb867';g.font='bold 29px monospace';g.fillText(isDown()?'SpO2    --       NIBP  -- /--':'SpO2    98       NIBP  116/74',16,236)
   crt.material.map.needsUpdate=true
  }
 }
 return {room,bed:fixed,syncEquipment,update,fixtures,pillow,props,contacts,bedShade,station,location,machine}
}

// One receiver-space field, in table coordinates. The blanket and its
// rounded sides sample the same map. No transparent quads can float above
// a fold or draw a second shadow where two weighted parts overlap.
function mattressOcclusion(T,material,pillow,fixtures,webgl2){
 const W=112,H=304,S=W*H,x0=202,y0=-1
 const compression=new Float32Array(S),height=new Float32Array(S),ink=new Uint8Array(S)
 const previous=new Uint8Array(S),tmp=new Uint8Array(S),pixels=new Uint8Array(S)
 const map=new T.DataTexture(pixels,W,H,webgl2?T.RedFormat:T.LuminanceFormat)
 map.magFilter=map.minFilter=T.LinearFilter
 map.needsUpdate=true
 function shade(under){return shader=>{
  shader.uniforms.bedContact={value:map}
  shader.uniforms.underPillow={value:under}
  shader.vertexShader='varying vec3 bedUV;\n'+shader.vertexShader.replace('#include <project_vertex>',`
   #include <project_vertex>
   vec3 bedPos=(modelMatrix*vec4(transformed,1.)).xyz;
   bedUV=vec3((bedPos.x-202.)/224.,(1.-bedPos.y)/608.,smoothstep(-43.,-33.,bedPos.z));`)
  shader.fragmentShader='uniform sampler2D bedContact; uniform float underPillow; varying vec3 bedUV;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec2 p=bedUV.xy*vec2(224.,608.)-vec2(112.,66.);
   vec2 extent=abs(vec2(p.x-.024*p.y,p.y+.024*p.x))-vec2(69.,36.);
   float rim=underPillow*(1.-smoothstep(6.,19.,length(max(extent,vec2(0.)))));
   float occlusion=max(rim,texture2D(bedContact,bedUV.xy).r)*bedUV.z;
   outgoingLight*=1.-vec3(.54,.49,.42)*occlusion;
   #include <opaque_fragment>`)
 }}
 material.onBeforeCompile=shade(.84)
 pillow.mesh.material.onBeforeCompile=shade(0)
 for(let j=0,k=0;j<H;j++)for(let i=0;i<W;i++,k++){
  const x=x0+2*i+1,y=y0+2*j+1
  height[k]=fixtures.sheetHeight(x,y,true)
  // Rounded rectangle of the underside of the fixed, rotated pillow.
  if(y>119)continue
  const u=x-314,v=y-65
  const dx=Math.max(0,Math.abs(u-.024*v)-69),dy=Math.max(0,Math.abs(v+.024*u)-36)
  const mask=footSoft(13,6,Math.sqrt(dx*dx+dy*dy))
  const heightRatio=mask*Math.max(0,(1-u*u/6480)*(1-v*v/2209))
  height[k]=lerp(height[k],-13,mask)+6.65*heightRatio
  compression[k]=10.1*heightRatio
 }
 const powerByGap=new Uint8Array(193)
 for(let i=0;i<=192;i++){
  const gap=i*.25-17
  powerByGap[i]=250*footSoft(-17,-5,gap)*footSoft(31,0,gap)
 }
 function deposit(x,y,z,r){
  if(z>5||z< -58)return
  const u=(x-x0)*.5-.5,v=(y-y0)*.5-.5
  if(u<0||v<0||u>=W-1||v>=H-1)return
  const cell=Math.round(v)*W+Math.round(u)
  const gap=z-height[cell]+compression[cell]*pillow.depth
  if(gap>31||gap< -17)return
  const power=powerByGap[Math.round((gap+17)*4)]
  if(!power)return
  const span=.5*r+.041*Math.max(0,gap)
  const u0=Math.max(0,Math.ceil(u-span)),u1=Math.min(W-1,Math.floor(u+span))
  const v0=Math.max(0,Math.ceil(v-span)),v1=Math.min(H-1,Math.floor(v+span))
  const limit=span*span
  for(let j=v0;j<=v1;j++){
   const max=limit-(j-v)*(j-v)
   for(let i=u0,k=j*W+u0;i<=u1;i++,k++)if(power>ink[k]&&(i-u)*(i-u)<max)ink[k]=power
  }
 }
 // A separable tent softens the union of the silhouettes. Skip both
 // the filter and the 34 kB upload if the footprint did not change.
 function blur(input,out,start,n,stride){
  const b=stride*2,c=stride*3
  // The three-texel guard band lies outside the mattress.
  for(let j=3,k=start+c;j<n-3;j++,k+=stride)
   out[k]=(4*input[k]+3*(input[k-stride]+input[k+stride])+2*(input[k-b]+input[k+b])+input[k-c]+input[k+c]+8)>>4
 }
 const casting=new Uint8Array(S)
 let revision=-1,probes,last=-Infinity,stored,lastPose=-Infinity,pad=0
 function moved(p){
  for(let i=0,h=0;i<probes.length;i+=11,h+=3){
   const k=probes[i]
   if(p[k+2]>=5&&stored[h+2]>=5)continue
   if(Math.abs(stored[h]-p[k])+Math.abs(stored[h+1]-p[k+1])+Math.abs(stored[h+2]-p[k+2])>.62)return true
  }
  return false
 }
 function update(t,mesh,loose,props){
  const geo=mesh?.visible&&mesh.geometry,G=geo?.index
  if(G&&revision===G.version&&t>=last&&t-last<24)return
  last=t
  if(G){
   // Sample only the live index range. Clothing changes and new cuts
   // invalidate this compact list. Movement only changes the positions.
   if(revision!==G.version){
    revision=G.version
    const n=Math.min(geo.drawRange.count,G.count)
    probes=new Uint32Array(Math.ceil(n/67))
    for(let i=0,j=0;i<n;i+=67)probes[j++]=3*G.array[i]
    stored=new Float32Array(3*Math.ceil(probes.length/11))
    lastPose=-Infinity
   }
   const p=geo.attributes.position.array
   // A camera orbit or rolling bottle alone cannot change the body mask.
   // Recheck the whole set periodically, including very small motions.
   if(t<lastPose||t-lastPose>320||Math.abs(pad-pillow.depth)>.045||moved(p)){
    lastPose=t;pad=pillow.depth;ink.fill(0)
    for(let i=0,h=0;i<probes.length;i+=11,h+=3){
     const k=probes[i]
     stored[h]=p[k];stored[h+1]=p[k+1];stored[h+2]=p[k+2]
    }
    for(let j=0;j<probes.length;j++){
     const k=probes[j]
     if(p[k+2]<5)deposit(p[k],p[k+1],p[k+2],5.9)
    }
    casting.set(ink)
   }else ink.set(casting)
  }else{revision=-1;ink.fill(0)}
  for(const item of props.list){
   if(!item.group.visible||item.z0>5||item.z1< -58||item.x1<x0||item.x0>x0+2*W)continue
   for(const {at,r} of item.samples)deposit(at.x,at.y,at.z-r,Math.max(4.6,r+2))
  }
  if(loose)for(const item of loose.pieces.values()){
   if(!item.mesh.visible)continue
   const {p,cord,radius,worldBounds}=item
   if(cord?.enabled){
    for(let i=0;i<cord.coords.length;i++){
     const q=cord.coords[i],r=cord.radii[i]
     deposit(q.x,q.y,q.z-r,r+2.8)
    }
   }else if(worldBounds.length){
    for(const b of worldBounds)deposit(p.x+b.x,p.y+b.y,p.z+b.z,5.5)
   }else deposit(p.x,p.y,p.z-radius,radius+2)
  }
  let i=0
  while(i<S&&ink[i]===previous[i])i++
  if(i===S)return
  previous.set(ink)
  for(let j=0;j<H;j++)blur(ink,tmp,j*W,W,1)
  for(let i=0;i<W;i++)blur(tmp,pixels,i,H,W)
  map.needsUpdate=true
 }
 return {map,update}
}

