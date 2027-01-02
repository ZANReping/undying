// The catalogue and the contact tool share a single mould. Its local
// +Z axis runs outwards from the rounded tip. Distances here are along
// the centreline, so bending never pumps the shaft through a contact.
function makeSiliconeMesh(T,natural=false){
 const sides=natural?48:32,rows=[],indices=[],colors=[],cx=[],cy=[]
 const relief=[],squash=[],bias=[]
 const plum=0xa45189,rose=0xdf82ac,grape=0x583660,gold=0xffc17b
 // Each section is measured in tip radii, shaft lengths and base radii.
 function ring(t,u,r,color){
  const c=new T.Color(color),start=colors.length/3
  rows.push({t,u,r,start,c})
  for(let j=0;j<(r?sides:1);j++){
   let scale=1,flat=1,shift=0,tone=1
   if(natural){
    const a=j*2*Math.PI/sides,x=cx[j],y=cy[j]
    // Low relief on a continuous surface. End each groove before
    // the rim, so motion never pulls a separate decal off the skin.
    const body=Math.sin(Math.PI*u)**.68
    const ridge=Math.exp(68*(Math.cos(a-.8-.49*Math.sin(5*u)-.095*Math.sin(19*u))-1))
     +.69*Math.exp(90*(Math.cos(a+1.83+.57*Math.sin(8*u))-1))
    const seam=Math.exp(32*(Math.sin(a)-1))
    const crown=u===0?Math.exp(-(((t-1.71)/.47)**2)):0
    const root=u===1?Math.sin(Math.min(1,(t+2.1)/1.68)*Math.PI*.5)**2:0
    scale+=body*(.021*ridge+.012*seam+.009*Math.sin(2*a+8*u))
     -crown*(.13*seam+.033*y)+root*(.13*Math.cos(2*a)-.13*seam)
    flat-=.063*crown+.047*body+.12*root
    shift=.18*root+.033*body
    const slit=!u&&t<.24?Math.exp(-((x*r)**2*285+((y*r)**2)*10)):0
    tone+=.019*Math.sin(3*a-5*u)*body-.029*body*ridge-.53*slit-.093*crown*seam
   }
   colors.push(c.r*tone,c.g*tone,c.b*tone)
   relief.push(scale);squash.push(flat);bias.push(shift)
  }
  if(!start)return
  const prev=rows.at(-2)
  for(let j=0;j<sides;j++){
   const k=(j+1)%sides,a=prev.start,b=start
   if(!prev.r)indices.push(a,b+k,b+j)
   else if(!r)indices.push(a+j,a+k,b)
   else indices.push(a+j,a+k,b+j,b+j,a+k,b+k)
  }
 }
 for(let j=0;j<sides;j++){
  cx.push(Math.cos(2*Math.PI*j/sides));cy.push(Math.sin(2*Math.PI*j/sides))
 }
 if(natural){
  // Soft paired root, shaft, sulcus and an asymmetric corona.
  // Retain the axial length and stop used by the contact solver.
  for(let j=0;j<=14;j++){
   const a=j*Math.PI/28,f=Math.sin(a)
   ring(1.46*(1-Math.cos(a)),0,.99*f,new T.Color(0xde928c).lerp(new T.Color(0xca7478),f))
  }
  for(const [z,r,c] of [[1.55,1.007,0xd47d80],[1.66,1.03,0xd87f82],[1.73,1.034,0xd77d81],
    [1.8,1.021,0xbe626e],[1.86,.985,0xab5561],[1.91,.899,0x994e55],
    [1.99,.869,0xb56b66],[2.06,.873,0xd88c7d],[2.16,.911,0xe6a38b],[2.25,.928,0xe2a088]])
   ring(z,0,r,c)
  for(let i=0;i<=48;i++){
   const u=i/48
   const col=new T.Color(0xe6a58c).lerp(new T.Color(0xb96f62),u**1.5)
   ring(2.32-4.42*u,u,.927+.025*Math.sin(2*Math.PI*u)+.056*u+.006*Math.sin(39*u),col)
  }
  for(const [z,r,c] of [[-1.93,1.021,0xc77c6b],[-1.73,1.083,0xc37b68],[-1.53,1.216,0xbf7566],
   [-1.34,1.393,0xbc7366],[-1.12,1.504,0xb76e60],[-.91,1.54,0xb06a5e],
   [-.68,1.504,0xb06a5e],[-.46,1.391,0xa86057],[-.29,1.215,0xa76154],
   [-.16,.97,0x9d584f],[-.068,.65,0x995348],[-.018,.32,0x975449],[0,0,0x935046]])
   ring(z,1,r,c)
 }else{
  for(let j=0;j<=9;j++){
   const a=j*Math.PI/18
   ring(1.28*(1-Math.cos(a)),0,.985*Math.sin(a),rose)
  }
  ring(1.6,0,1.012,rose);ring(1.81,0,1,rose)
  ring(1.94,0,.947,0xd171a2);ring(2.06,0,.904,0xbc5d93);ring(2.2,0,.902,0xc2689a)
  for(let i=0;i<=24;i++){
   const u=i/24
   const shade=new T.Color(0xdd80a9).lerp(new T.Color(plum),u*u)
   ring(2.35-4.45*u,u,.914+.096*u+.032*Math.sin(Math.PI*u*2),shade)
  }
  for(const [z,r,col] of [[-1.89,1.019,plum],[-1.74,1.036,grape],[-1.69,1.055,grape],
     [-1.65,1.06,gold],[-1.51,1.06,gold],[-1.47,1.055,grape],[-1.4,1.045,grape],
     [-1.27,1.04,plum],[-1.12,1.07,plum],[-.93,1.17,plum],[-.76,1.34,plum],
     [-.61,1.6,0xb75b92],[-.48,1.8,0xbc6899],[-.35,1.88,0xbc6899],[-.23,1.89,plum],
     [-.09,1.82,grape],[0,1.67,grape],[-.01,1.47,grape],[-.16,1.31,grape],[-.31,.95,plum],[-.4,0,plum]]){
   ring(z,1,r,col)
  }
 }
 const geometry=new T.BufferGeometry()
 const position=new T.BufferAttribute(new Float32Array(colors.length),3).setUsage(T.DynamicDrawUsage)
 geometry.setAttribute('position',position)
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 geometry.setIndex(indices)
 const mesh=new T.Mesh(geometry,new T.MeshPhongMaterial({vertexColors:true,shininess:natural?18:29,specular:natural?0x352324:0x413342}))
 mesh.castShadow=mesh.receiveShadow=true
 mesh.userData.deforms=true
 let last=null
 function shape(length,radius,pivot,bendX,bendY,press=0,external=false,pulse=0,confined=0){
  if(last&&last[6]===external&&last[7]===pulse&&Math.abs(last[8]-confined)+Math.abs(last[0]-length)+Math.abs(last[1]-radius)+
     Math.abs(last[2]-pivot)+Math.abs(last[3]-bendX)+Math.abs(last[4]-bendY)+Math.abs(last[5]-press)<.0005)return
  last=[length,radius,pivot,bendX,bendY,press,external,pulse,confined]
  const arc=Math.hypot(bendX,bendY),curve=arc/length
  const dx=arc?bendX/arc:0,dy=arc?bendY/arc:0
  for(const {t,u,r,start} of rows){
   const h=t*radius+u*length,offset=h-pivot
   const a=curve*(external?offset:Math.max(0,offset))
   const co=Math.cos(a),sn=Math.sin(a)
   const centre=a?(1-co)/curve:0,z=a?pivot+sn/curve:h
   // The narrow compression band travels with the point of support.
   const k=1-press*Math.exp(-((offset/(radius*1.64))**2))
   const beat=pulse&&offset>0?.032*pulse*Math.sin(Math.PI*u)**2:0
   const R=radius*r*(1+beat)
   // The flexible base yields across the thighs and spreads slightly
   // along the unconstrained axis. Keep the outer and recessed rings
   // together, preserving the cup's wall thickness and return edge.
   const root=confined&&u===1?Math.min(1,Math.max(0,1.68+t)):0
   const flatten=confined*(natural?.105:.225)*root*root*(3-2*root)
   for(let j=0;j<(r?sides:1);j++){
    const i=start+j,w=R*relief[i]
    const x=w*cx[j]*k*(1+.32*flatten)
    const y=(w*cy[j]*squash[i]+bias[i]*radius)*(external?1/k:k)*(1-flatten),dot=x*dx+y*dy
    const shift=centre+(co-1)*dot
    position.setXYZ(start+j,x+dx*shift,y+dy*shift,z-sn*dot)
   }
  }
  position.needsUpdate=true
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  if(geometry.boundingBox)geometry.computeBoundingBox()
 }
 // Evaluate the same longitudinal profile for digit stops and the
 // section view. Stop at the end plane before the recessed suction cup.
 function profile(h,length,radius,color){
  if(h<0||h>length)return 0
  let lo=0,hi=rows.length-1
  if(!natural)hi-=4
  while(hi-lo>1){
   const mid=(lo+hi)>>1,q=rows[mid]
   if(q.t*radius+q.u*length<h)lo=mid
   else hi=mid
  }
  const a=rows[lo],b=rows[hi],f=(h-a.t*radius-a.u*length)/((b.t-a.t)*radius+(b.u-a.u)*length)
  if(color)color.copy(a.c).lerp(b.c,f)
  return radius*(a.r+(b.r-a.r)*f)
 }
 return {mesh,shape,profile,natural}
}

// Original bedside instruments, in the same units as the posed figure.
// Local X runs from the working end to the operator. Static parts are
// merged by finish. The jaws, chain, bit, slide and plungers stay movable.
function makeInstruments(T){
 const cache=new Map(),materials={}
 const metal=0xc6d1d5,steel=0x7f929d,edge=0xf7f9f5,iron=0x45505a,brass=0xd59649,bronze=0x98522e
 const rubber=0x222632,black=0x10151d,grip=0x303947,red=0xa93427,orange=0xe76321,safety=0xf3ad31
 const ice=0x66e4f9,ocean=0x297292,lilac=0x9067d8,mint=0x47d6ad,linen=0xf7eddb,gauze=0xe2d5c1
 const pi=Math.PI,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
 function finish(kind){
  if(materials[kind])return materials[kind]
  const glossy=kind===1,coat=kind===2
  const mat=kind===3?new T.MeshBasicMaterial({vertexColors:true}):
   new T.MeshPhongMaterial({vertexColors:true,specular:glossy?0x888888:coat?0x444447:0x11151a,shininess:glossy?88:coat?46:15})
  if(glossy)mat.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    // A brushed steel reflection of the strip lights in the ward.
    vec3 r=reflect(-normalize(vViewPosition),normal);
    float strip=exp(-pow(abs(r.y-.23*r.x-.52)*7.2,2.));
    float border=pow(1.-max(.0,dot(normal,normalize(vViewPosition))),3.);
    outgoingLight=outgoingLight*(.71+.23*r.y)+diffuseColor.rgb*(.148+.18*border)+
     vec3(.67,.78,.88)*(.48*strip+.36*border)+vec3(.17,.133,.095)*max(0.,-r.y);
    #include <opaque_fragment>
   `)
  }
  if(glossy)mat.customProgramCacheKey=()=> 'brushed-ward'
  return materials[kind]=mat
 }
 function build(i,natural=false){
  const root=new T.Group(),joints=[],drive=[]
  function part(x=0,y=0,z=0,parent=root){
   const node=new T.Group()
   node.position.set(x,y,z);parent.add(node)
   node.userData.batches=new Map();joints.push(node)
   return node
  }
  const base=part()
  const up=V(0,1,0)
  // Transform and colour just once. The finished model has one draw per
  // moving part and finish, independent of the number of screws and ribs.
  function add(parent,g,col,kind=0,at=V(),quat){
   const bins=parent.userData.batches
   let b=bins.get(kind)
   if(!b){b={pos:[],nor:[],tint:[],idx:[]};bins.set(kind,b)}
   if(quat)g.applyQuaternion(quat)
   const P=g.attributes.position,N=g.attributes.normal,src=g.index?.array
   const begin=b.pos.length/3,c=new T.Color(col)
   for(let j=0;j<P.count;j++){
    b.pos.push(P.getX(j)+at.x,P.getY(j)+at.y,P.getZ(j)+at.z)
    b.nor.push(N.getX(j),N.getY(j),N.getZ(j))
    b.tint.push(c.r,c.g,c.b)
   }
   if(src)for(const v of src)b.idx.push(begin+v)
   else for(let v=0;v<P.count;v++)b.idx.push(begin+v)
   g.dispose()
  }
  function facet(node,col,points,z,depth,bevel=.16,kind=0){
   const path=new T.Shape()
   points.forEach(([x,y],j)=>j?path.lineTo(x,y):path.moveTo(x,y))
   path.closePath()
   const g=new T.ExtrudeGeometry(path,{depth,bevelEnabled:bevel>.001,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,curveSegments:4})
   add(node,g,col,kind,V(0,0,z-depth*.5))
  }
  function box(node,col,x,y,z,w,h,d,r=.12,kind=0){
   const u=w*.5,v=h*.5,f=Math.min(u*.72,v*.72,r)
   if(f<.01){add(node,new T.BoxGeometry(w,h,d),col,kind,V(x,y,z));return}
   facet(node,col,[[x-u+f,y-v],[x+u-f,y-v],[x+u,y-v+f],[x+u,y+v-f],
    [x+u-f,y+v],[x-u+f,y+v],[x-u,y+v-f],[x-u,y-v+f]],z,d,Math.min(r*.39,d*.45),kind)
  }
  function rod(node,col,start,end,r1,r2=r1,kind=1,n=18,open=false){
   const a=V(...start),b=V(...end),dir=b.clone().sub(a),len=dir.length()
   if(len<.001)return
   const q=new T.Quaternion().setFromUnitVectors(up,dir.normalize())
   add(node,new T.CylinderGeometry(r2,r1,len,n,1,open),col,kind,a.lerp(b,.5),q)
  }
  const axle=(node,col,a,b,r,r2=r,y=0,z=0,kind=1,n=22)=>rod(node,col,[a,y,z],[b,y,z],r,r2,kind,n)
  const rivet=(node,col,x,y,z,r,h=.56,kind=1,n=16)=>rod(node,col,[x,y,z],[x,y,z+h],r,r,kind,n)
  function screw(node,x,y,z,r=.91){
   rivet(node,iron,x,y,z,r,.32)
   rivet(node,metal,x,y,z+.3,r*.72,.32,1,8)
   rivet(node,black,x,y,z+.626,r*.366,.043,0,6)
  }
  function pipe(node,col,coords,r,kind=0,n=22){
   const points=coords.map(p=>V(...p))
   add(node,new T.TubeGeometry(new T.CatmullRomCurve3(points),n,r,9,false),col,kind)
  }
  function bead(node,col,x,y,z,w,h=w,d=w,kind=1){
   add(node,new T.SphereGeometry(1,16,11).scale(w,h,d),col,kind,V(x,y,z))
  }
  function band(node,x1,x2,y,z,r,c1=grip,c2=rubber){
   axle(node,c1,x1,x2,r,r,y,z,0,16)
   for(let j=x1+.64;j<x2-.37;j+=1.71)axle(node,c2,j,j+.55,r+.16,r+.16,y,z,0,16)
  }
  function handle(node,x,y,z,dx,dy,r,col=grip){
   rod(node,col,[x,y,z],[x+dx,y+dy,z],r*.91,r,0,14)
   for(let k=0;k<8;k++){
    const a=.11*k+.059,b=a+.042
    rod(node,rubber,[x+dx*a,y+dy*a,z],[x+dx*b,y+dy*b,z],r*.97+r*a*.1,r*.97+r*a*.1,0,14)
   }
   rod(node,iron,[x+dx*.97,y+dy*.97,z],[x+dx*1.06,y+dy*1.06,z],r*1.08,r*1.04)
  }
  function mark(node,x,y,z,size,col=linen){
   const r=size*.5,l=.28*r
   box(node,col,x,y,z,size,2*l,.09,.01,2)
   box(node,col,x,y,z+.045,2*l,size,.085,.01,2)
  }
  function vent(node,x,y,z,rows,step,h){
   for(let l=0;l<rows;l++){
    const u=x+step*l
    facet(node,black,[[u,y-h*.5],[u+1.24,y-h*.5],[u+2.92,y+h*.5],[u+1.68,y+h*.5]],z,.26,.086)
   }
  }
  if(i===0){
   // Slim, detachable surgical blade with a hollow locating slot.
   facet(base,metal,[[0,0],[10,4.28],[23,4.58],[27,3.16],[26,.02],[10,.04],[4,-.43]],0,.49,.105,1)
   facet(base,edge,[[0,0],[5,-.48],[19,.05],[15,.93],[6,.42]],.27,.08,.014,1)
   facet(base,steel,[[0,0],[10.2,4.42],[22,4.46],[19,3.42],[10.25,3.31]],.32,.064,.012,1)
   box(base,iron,17.92,2.67,.38,10.6,.81,.27,.31)
   box(base,edge,21.86,2.44,.53,2.31,.63,.13,.21,1)
   facet(base,steel,[[20,2.6],[23,1.08],[28,-.35],[34,.11],[33,4.72],[24,3.53]],0,1.41,.34,1)
   box(base,metal,46.8,2.37,0,34.6,6.95,2.39,1.3,1)
   box(base,iron,46.5,2.37,1.68,30.1,4.1,.34,.91,1)
   for(let j=0;j<14;j++)box(base,j>10?brass:steel,33+j*1.77,2.37,1.95,.71,4.57,.3,.09,1)
   box(base,ocean,60.13,2.38,1.88,2.61,3.6,.47,.67,2)
   screw(base,60.13,2.38,2.09,.86)
  }else if(i===12){
   // Offset spring forceps. The two leaves flex about their bonded heel.
   // Both V tips close on the local origin, the material point of contact.
   const tail=52.8
   box(base,steel,55.8,0,0,7.6,3.13,3.84,.89,1)
   box(base,iron,56.4,0,0,3.5,3.22,3.92,.66)
   rivet(base,metal,56.4,0,1.91,.85,.18)
   rivet(base,iron,56.4,0,2.095,.41,.044,0,8)
   for(const d of [-1,1]){
    const g=part(tail)
    const leaf=(col,xy,z,thick,r=.068,mat=1)=>facet(g,col,xy.map(([x,y])=>[x-tail,d*y]),z,thick,r,mat)
    leaf(metal,[[.05,.075],[3.2,.22],[8.7,1.6],[16,1.92],[30,1.8],[48,.46],[53,.12],[54,1.3],[47,2.18],[28,4.24],[14.4,3.53],[8,2.86],[2.53,.87],[.05,.53]],0,1.12)
    leaf(edge,[[.12,.13],[2.91,.27],[8.8,1.72],[17.2,2.19],[9.7,2.27],[3.2,.66],[.12,.34]],.62,.081,.022)
    for(let j=0;j<5;j++)box(g,steel,1.22+j*.47-tail,d*(.143+j*.038),0,.16,.185,1.14,.029,1)
    leaf(steel,[[14,2.21],[29,1.92],[47,.63],[50,.95],[46,2.46],[29,4.57],[19,4.13],[14,3.44]],0,3.48,.26)
    leaf(0x236778,[[16,2.47],[29,2.24],[45,1.14],[46.4,2.29],[29.2,4.32],[19,3.94],[16,3.39]],0,3.94,.154,2)
    leaf(0x69dedc,[[25,3.9],[29,4.06],[43,2.33],[42,2.73],[29,4.38]],2.046,.098,.023,2)
    for(let j=0;j<13;j++){
     const x=22+j*1.31,y=3.21-.096*Math.max(0,x-29)
     box(g,j%3?0x183844:iron,x-tail,d*y,0,.42,1.92,4.37,.094)
    }
    leaf(edge,[[47.17,.58],[50.9,.34],[51.3,1.53],[47.9,1.99]],.86,.14,.043)
    drive.push((t,p)=>{g.rotation.z=-d*.094*(1-p);g.position.x=tail*Math.cos(g.rotation.z)})
   }
  }else if(i===13){
   // Two loose loops and a tensioned third strand. The holder remains
   // empty in the room once both ends have been attached.
   for(let j=0;j<3;j++){
    const loop=part(26,3-j*3,j*2.6-2.6)
    const points=Array.from({length:40},(_,k)=>{
     const a=k*pi/20
     return V(23*Math.cos(a),12.5*Math.sin(a),1.42*Math.sin(2*a+j*.91))
    })
    add(loop,new T.TubeGeometry(new T.CatmullRomCurve3(points,true),64,1.24,9,true),
     [0x963727,0xe27842,0xffbd69][j],2)
    loop.rotation.x=(j-1)*.61;loop.rotation.z=(j-1)*.45
    drive.push((t,p)=>{loop.scale.x=1+.29*p;loop.scale.y=1-.14*p})
   }
  }else if(i===14){
   const roll=part(32)
   for(const [r,c,z,h] of [[16,0x964628,-.12,12],[15.6,0xffcf88,0,12.15],[11,0xd1b998,0,12.3]]){
    const path=new T.Shape();path.absarc(0,0,r,0,2*pi,false)
    const hole=new T.Path();hole.absarc(0,0,r===16?15.55:r===15.6?10.91:9.71,0,2*pi,true)
    path.holes.push(hole)
    add(roll,new T.ExtrudeGeometry(path,{depth:h,bevelEnabled:false,curveSegments:35}),c,0,V(0,0,z-h*.5))
   }
   for(const side of [-1,1])for(let k=0;k<7;k++)
    add(roll,new T.TorusGeometry(11.6+k*.6,.058,4,60),0xbe9369,0,V(0,0,6.08*side))
   const flap=part(30.8,-15.8)
   box(flap,0xfec769,-15.5,0,0,31,.62,11.98,.06)
   box(flap,0xdf623e,-15.5,.39,0,31,.24,11.98,.02,2)
   for(let j=0;j<9;j++)box(flap,linen,-2-j*3.22,.55,.15,.64,.1,10.5,.04)
   drive.push((t,p)=>{flap.scale.x=1+p*.28;roll.rotation.z=.49*p})
  }else if(i===15){
   // Tapered natural hair, metal ferrule and a varnished handle.
   const tip=part(12)
   axle(tip,0x304762,-12,-5,.15,3.7,0,0,0,32)
   axle(tip,0x42789c,-5,1,3.7,3.05,0,0,0,32)
   for(let k=0;k<20;k++){
    const a=pi*k/10,c=Math.cos(a),d=Math.sin(a)
    pipe(tip,k%3===0?0x80bbca:k%2?0x5a91ae:0x193345,[[.4,3*c,3*d],[-5,3.69*c,3.69*d],[-10.8,.7*c,.7*d]],.095,0,10)
   }
   axle(base,metal,12,23,3.51,2.77)
   for(let j=0;j<3;j++)axle(base,j===1?brass:iron,20+j,20.48+j,3.08)
   axle(base,0x773825,22.96,34,2.84,3.31,0,0,2)
   axle(base,0xca7734,33.98,75,3.31,1.25,0,0,2)
   bead(base,0x743729,75,0,0,1.53,1.24,1.24,2)
   for(let j=0;j<3;j++)axle(base,j===2?brass:linen,29+j,29.46+j,3.32)
   drive.push((t,p)=>{tip.rotation.z=-p*.21;tip.scale.x=1-.1*p})
  }else if(i===16){
   const pin=part()
   axle(pin,edge,0,3,.02,.31)
   axle(base,steel,2.7,9.9,.61,2.07)
   axle(base,metal,9.8,13,2.07,3.83)
   band(base,12.9,33,0,0,4.02,0x453851,rubber)
   axle(base,steel,33,34.77,4.06)
   axle(base,0x53456e,34.71,60,4.84,4.84,0,0,2)
   axle(base,lilac,35,38.3,4.91,4.91,0,0,2)
   axle(base,brass,39,39.44,4.94)
   for(let j=0;j<4;j++)axle(base,grip,52+j*1.39,52.68+j*1.39,4.91)
   box(base,black,45.5,.22,4.74,10,4.5,.36,.8)
   for(let j=0;j<4;j++)box(base,mint,42.94+j*1.67,.1,5.02,.96,2.37,.11,.06,3)
   axle(base,iron,59.9,63,4.8,3.2)
   axle(base,metal,62.99,66,2.2,1.7)
   pipe(base,grip,[[66,0,0],[73,1,.3],[77,4,1],[82,6.77,1.82],[84,12,2]],1.31)
   drive.push((t,p)=>pin.position.x=.4*p*(1+Math.sin(t*.1)))
  }else if(i==='jet'){
   // Pressure bottle, recessed nozzle and a moving trigger. +X goes
   // from the emitting orifice through the centre of the pump body.
   const teal=0x21859e,foam=0xe4f6ee,pump=part(28,-4)
   axle(base,orange,.2,6,2.05,3.09)
   axle(base,brass,0,.43,1.09);axle(base,iron,-.07,.05,.65)
   axle(base,grip,5.9,16.2,3.07,3.22)
   for(let j=0;j<4;j++)axle(base,teal,7+j*2,7.9+j*2,3.48)
   facet(base,teal,[[12,-3],[15,-5],[42,-5],[49,-1],[48,4],[43,6],[19,6],[12,3]],0,9,.82)
   facet(base,foam,[[15,-1],[18,-2],[42,-2],[46,1],[44,3],[18,3]],0,10.6,.32)
   facet(base,grip,[[33,-4],[42,-3],[49,-20],[46,-22],[39,-21]],0,8,.67)
   facet(base,teal,[[35,-6],[40,-5],[46,-19],[41,-19]],0,9.03,.28)
   pipe(base,teal,[[19,-4,0],[22,-12,0],[31,-13,0],[39,-12,0]],1.05)
   pipe(pump,orange,[[0,0,0],[-1.1,-2.7,0],[-.6,-5.1,0],[.1,-5.8,0]],1.37)
   axle(base,iron,16,20,4.2,5,10)
   axle(base,0x46bfcf,20,47,5.44,5.44,10,0,2,24)
   axle(base,teal,46.8,50,5.54,3.5,10)
   for(const edge of [21,43.7])axle(base,foam,edge,edge+1.44,5.64,5.64,10)
   axle(base,safety,49.8,52,3.36,3.36,10)
   for(const sign of [-1,1]){
    box(base,teal,30,.42,sign*5.57,18,.9,.13,.1)
    for(let k=0;k<6;k++)box(base,foam,25+k*2.8,9.52,sign*5.44,.51,1.7+(k%2)*1.18,.21,.08)
    for(const x of [17,42])rivet(base,steel,x,.57,5.41*sign,.73,.24*sign)
   }
   drive.push((t,p)=>pump.rotation.z=.27*p*(.82+.18*Math.sin(t*.043)))
  }else if(i===17){
   const fill=part(17)
   rod(base,edge,[0,0,0],[2,0,0],1.14,1.74,1,24,true)
   axle(base,iron,.32,.41,1.21,1.21)
   axle(base,metal,2.12,2.74,1.91,2.04)
   axle(base,linen,1.97,10,1.7,3.68,0,0,2)
   band(base,10,16,0,0,5.32,linen,steel)
   axle(base,ocean,15,19,4.75,9.28,0,0,2)
   axle(fill,0x389aae,1.8,32,9.22,9.22,0,0,2,32)
   axle(base,0x406678,48.7,51.6,9.52,8.76,0,0,2)
   box(base,linen,34,.72,8.93,20.7,10.2,1.03,1.02)
   mark(base,29.45,.91,9.94,6.64,0x1b7e91)
   for(let j=0;j<4;j++)box(base,ocean,38.6-j%2,3.2-j*1.55,9.95,6.8-j%2*2,.62,.1,.03)
   box(base,ocean,34.12,.74,9.94,.32,7.2,.07,.01,2)
   for(const a of [19.16,46.92])axle(base,0x276475,a,a+.54,9.37,9.37,0,0,1,32)
   for(let j=0;j<12;j++)box(base,ice,23+j*1.95,-6.4,6.71,.48,j%3===0?2.76:1.4,.34,.06)
   drive.push((t,p)=>{fill.scale.y=1-.037*p;fill.scale.z=1-.037*p})
  }else if(i===19){
   // A full-tang cleaver. Local origin is the middle of its working edge.
   const oak=0x703323,wood=0xb26937
   facet(base,steel,[[-22,.76],[-23,13],[-21.5,16.8],[15.8,15.7],[19.4,14.5],[20.7,8.5],[17.6,.4],[2,-.34],[-13,-.28]],0,1.42,.26,1)
   for(const s of [-1,1]){
    facet(base,metal,[[-22,1],[-22.8,12.9],[-21.27,15.57],[15,14.31],[18.32,13.4],[19.47,8.62],[16.8,1]],s*.78,.13,.091,1)
    facet(base,edge,[[-22.18,.77],[-22.43,2.52],[-5,1.8],[17.77,2.47],[17.34,.28],[4,-.45],[-11,-.44]],s*.905,.08,.015,1)
    facet(base,iron,[[-20.42,15.72],[15.72,14.38],[12.28,12.69],[-21.2,13.52]],s*.911,.05,.031)
    rivet(base,iron,-17.36,11.52,.89*s,1.56,s*.11)
    rivet(base,black,-17.36,11.52,s,1.14,s*.08)
    for(let j=0;j<3;j++)box(base,iron,11+j*1.22,10.36-j*.36,s*.988,.54,2.31,.07,.02)
   }
   axle(base,iron,16,24,3.12,2.34,11.61)
   axle(base,brass,20.33,23.67,3.61,3.4,11.61)
   axle(base,oak,23,46.8,3.19,3.68,11.61,0,0)
   for(let k=0;k<6;k++){
    const y=10.31+k*.56
    pipe(base,k%2?wood:0x944829,[[24,y,2.75],[30,y-.24,3.16],[36,y+.22,3.24],[46,y,3.36]],.129,0,12)
   }
   for(const x of [26.47,34.5,43.2])rivet(base,brass,x,11.6,-3.64,.95,7.31)
   axle(base,iron,46.5,48.2,3.79,3.81,11.61)
   axle(base,brass,47.8,49.1,3.86,3.29,11.61)
  }else if(i===20){
   const hide=0x713224,braid=0xae653f
   // A tapered leather lash with a rolling wave from the grip to the fall.
   const path=[],links=[]
   for(let j=0;j<=34;j++){
    const u=j/34
    path.push(V(57*u,11.63*Math.sin(2*pi*u)*(1-.21*u),2.73*Math.sin(pi*u)))
   }
   for(let j=0;j<34;j++){
    const p=path[j],v=path[j+1].clone().sub(p),node=part(...p.toArray())
    const a=.32+1.49*j/34,b=.32+1.49*(j+1)/34
    axle(node,j%2?hide:0x88392b,0,1,a,b,0,0,0,9)
    axle(node,j%2?0x55201a:braid,.34,.53,a+.035,b+.052,0,0,0,9)
    links.push(node)
   }
   const lay=V(1,0,0),u=V(),v=V()
   drive.push((t,p)=>{
    const start=Math.min(1,p)
    for(let j=0;j<=34;j++){
     const f=j/34
     v.copy(path[j]);v.y=v.y*(1-.87*start)+9*start*Math.sin(8*f+t*.021)*Math.sin(pi*f)
     v.z+=5.6*Math.sin(pi*f)*start*Math.cos(8*f+t*.019)
     if(j>0){
      const node=links[j-1]
      node.position.copy(u);u.subVectors(v,u)
      node.scale.x=u.length()+.024
      node.quaternion.setFromUnitVectors(lay,u.normalize())
     }
     u.copy(v)
    }
   })
   pipe(base,oakTint(),[[0,0,0],[-4,-1.7,.5],[-6,-2.3,.8]],.39)
   function oakTint(){return 0x743c27}
   band(base,57.1,76,0,0,2.63,hide,0x512218)
   for(const x of [56,74.9])axle(base,brass,x,x+1.8,3.21)
   pipe(base,hide,[[76,0,0],[83,-2,0],[83,4,1],[79,3,1],[76,1,1]],.72)
  }else if(i===21){
   const hemp=0xb3783b
   for(let j=0;j<4;j++){
    const points=[]
    for(let k=0;k<=70;k++){
     const h=k/70*pi*2,a=h*16+j*.62
     points.push([22+17.7*Math.cos(h),13.7*Math.sin(h)+j*2.69,1.22*j+.36*Math.cos(a)])
    }
    pipe(base,j%2?0xce934d:0x986639,points,1.89,0,76)
    const thread=points.map(([x,y,z],l)=>[x+Math.cos(l*1.46)*1.23,y+Math.sin(l*1.46)*1.3,z+1.04])
    pipe(base,0xefd48e,thread,.41,0,92)
   }
   pipe(base,hemp,[[4,0,0],[1,-3,2],[.4,4,3],[9,7,6],[18,13,6],[32,16,4],[47,11,1]],1.83,0,38)
   for(let i=0;i<4;i++)pipe(base,0x684535,[[20+i,-9,1],[20+i,-7,6],[20+i,-12,7],[20+i,-16,3],[20+i,-13,-3],[20+i,-9,1]],.97)
   rod(base,brass,[44,12.2,1.5],[51,9,.2],2.29,2.26)
   rod(base,steel,[50,9.6,.5],[52,8.6,.06],2.36,2.12)
  }else if(i===22){
   const thread=0x267c85
   // A curved polished needle, swaged eye and wound bobbin.
   const needle=part()
   const curve=[]
   for(let j=0;j<=28;j++){
    const t=j/28*2.67-.35
    curve.push([12.56*(Math.cos(.35)-Math.cos(t)),12.56*(Math.sin(t)+Math.sin(.35)),0])
    if(j)rod(needle,j%3?metal:edge,curve[j-1],curve[j],Math.min(.76,j*.112),Math.min(.76,(j+1)*.112),1,10)
   }
   const eye=curve.at(-1)
   bead(needle,steel,...eye,1.63,.9,.8)
   const bob=part(38,-3,0)
   axle(bob,thread,-6,6,8.2,8.2,0,0,2)
   for(let i=-5.6;i<6;i+=.73)axle(bob,i>0?0x5bc6bc:0x399398,i,i+.32,8.33)
   for(const side of [-1,1])axle(bob,linen,6*side,7.48*side,9.91,9.82)
   pipe(base,thread,[eye,[25,13,0],[32,9.45,1],[34,2,6],[35,-7,7],[38,-10,3]],.55)
   pipe(base,thread,[[40,-7,5],[35,-16,3],[18,-12,0],[14,-6,0],[20,-4,0],[29,-9,-1]],.49,0,32)
   drive.push((t,p)=>{bob.rotation.x=p*3.25})
  }else if(i===23){
   // Twin steel leaves, silicone pads and a visible return spring.
   const arms=[]
   for(const d of [-1,1]){
    const arm=part(11,0,0)
    arms.push(arm)
    facet(arm,metal,[[-11,.49*d],[-10,2.58*d],[-7.1,2.96*d],[-.12,1.13*d],[9.6,4.55*d],[10,3.13*d],[.7,.14*d],[-7.6,1.57*d]],0,3.55,.19,1)
    box(arm,grip,-9.11,d*.66,0,4.28,1.1,4.93,.21)
    for(let k=0;k<4;k++)box(arm,steel,-10.77+k*1.04,d*.18,0,.35,.32,4.36,.07,1)
    rod(arm,d<0?0xab5145:0xde6953,[3,d*1.91,0],[11,d*4.43,0],1.62,1.88,2)
    bead(arm,brass,10.68,d*4.41,0,1.76,1.69,1.73)
   }
   rivet(base,iron,11,0,-2.79,2.66,5.58)
   screw(base,11,0,2.74,1.92)
   for(let j=0;j<5;j++)rivet(base,brass,11,0,-2.41+j*.89,2.17,.43)
   drive.push((t,p)=>{arms[0].rotation.z=(1-p)*.16;arms[1].rotation.z=-(1-p)*.16})
  }else if(i===24){
   // A two-ended vinyl block in a printed paper sleeve. Compress at
   // the contact point; the grip travels with the undeformed body.
   const tip=part(),sleeve=part()
   facet(tip,0xf69391,[[.53,-6],[4.18,6.01],[16,6.01],[16,-6]],0,8.61,.85)
   box(sleeve,0xf0ece2,34.52,0,0,21.6,12.04,8.57,.76)
   box(sleeve,0x254766,23.64,0,0,23,13.27,9.8,.63,2)
   for(const d of [-1,1]){
    const z=4.92*d
    facet(sleeve,0x55c5bb,[[13,-6.51],[16.4,-6.51],[22,6.51],[18.6,6.51]],z,.09,.02)
    facet(sleeve,linen,[[17.75,-6.51],[18.72,-6.51],[24.32,6.51],[23.35,6.51]],z,.09,.02)
    facet(sleeve,0xf0a362,[[26,-.17],[29.5,3.32],[33,-.17],[29.5,-3.66]],z,.13,.04)
    for(let j=0;j<3;j++)box(sleeve,0x4784a0,22.6+3.22*j,d*6.58,0,.62,.22,7.1,.07)
    for(const x of [13.32,34.07])box(sleeve,0x91dbd6,x,0,z,.37,11.24,.19,.04)
   }
   drive.push((t,p)=>{tip.scale.set(1-.1*p,1+.035*p,1+.068*p);sleeve.position.x=-1.23*p})
  }else if(i===25){
   const mould=makeSiliconeMesh(T,natural)
   base.add(mould.mesh)
   mould.mesh.rotation.y=Math.PI/2
   drive.push((t,p)=>{
    const length=46-14*p
    mould.mesh.position.set((46-length)*.5,4*p,0)
    mould.shape(length,3.08-.95*p,0,0,-.69*p)
   })
  }else if(i===18){
   const body=part(36)
   axle(body,0x397e78,-31,31,5.02,5.02,0,0,0,36)
   for(const d of [-1,1]){
    bead(body,0x397e78,31*d,0,0,5.02,5.02,5.02,0)
    for(let j=0;j<4;j++){
     const a=22+j*1.66
     axle(body,j?0x326c6e:0x8ccfbe,d*a,d*(a+.69),5.09,5.09,0,0,2)
    }
   }
   for(let j=0;j<13;j++){
    const l=j%3?1.23:2.19
    box(body,0x9acdbd,-18+3*j,0,5,.27,l,.12,.03)
   }
   drive.push((t,p)=>{body.scale.x=1-.07*p;body.scale.y=body.scale.z=1+.035*p})
  }else if(i===1){
   for(const d of [-1,1]){
    const g=part(20,0,0)
    facet(g,steel,[[-20,d*.2],[-20,d*1.04],[-6,d*4.63],[.3,d*5.14],[8,-d*2.8],[25,-d*6.7],[23,-d*10],[3,-d*6.23],[-3,0]],d*.35,2.82,.35,1)
    facet(g,metal,[[-19,d*.58],[-9,d*1.25],[-3,d*2.22],[-5,d*3.88]],2.15,.28,.068,1)
    for(let j=0;j<9;j++)box(g,iron,-18+j*1.41,d*(.76+.123*j),2.32,.44,1.1,.21,.044,1)
    facet(g,d>0?red:0xc14526,[[9,-d*2.51],[16,-d*4.2],[32,-d*6.51],[43,-d*11.6],[44,-d*15.4],[37,-d*14.9],[22,-d*11.4],[8,-d*9.72]],0,5.22,.92,2)
    facet(g,rubber,[[12,-d*5.1],[28,-d*7.61],[42,-d*12.2],[41,-d*15.4],[27,-d*12],[13,-d*9.71]],3.07,.38,.17)
    for(let j=0;j<7;j++)box(g,grip,17+j*2.7,-d*(7.51+.63*j),3.49,.83,3.13,.24,.09)
    drive.push((t,p)=>{g.rotation.z=d*(-.149+.164*p)})
   }
   rivet(base,iron,20,0,1.7,5.31,1.45)
   rivet(base,metal,20,0,3.02,4.48,.72,1,10)
   screw(base,20,0,3.74,2.31)
   pipe(base,steel,[[34,-6,-.86],[38,-2,-.78],[35,0,-.78],[38,3,-.78],[34,6,-.86]],.48,1)
  }else if(i===2){
   // The striking face sits at the origin; the handle sweeps upward.
   rod(base,steel,[0,0,0],[1.98,0,0],7.91,8.46)
   axle(base,metal,1.97,4.86,8.46,8.16)
   axle(base,iron,4.8,10.42,7.01,5.29)
   box(base,steel,16.69,0,0,13.7,14.3,13,2.1,1)
   box(base,iron,16.78,.25,7.33,7.61,10.7,.34,1.23,1)
   box(base,brass,16.81,.07,7.96,4.37,8.13,.31,1.02,2)
   facet(base,metal,[[21,-6.1],[33,-3.5],[35,-1.77],[35,2.61],[22,6.7]],0,10.2,.85,1)
   box(base,iron,34.47,.31,0,2.19,5.3,10,.53,1)
   screw(base,16.59,0,8.46,1.63)
   rod(base,brass,[16.48,5.31,0],[21.58,36.3,0],4.34,3.97,2)
   rod(base,iron,[16.5,6.85,0],[17.43,13.15,0],5.01,4.79)
   rod(base,safety,[20.73,29.21,0],[21.6,35.25,0],5.11,4.86,2)
   handle(base,21.47,34.61,0,4.44,31.3,4.79)
   rod(base,safety,[25.79,64.04,0],[26.35,66.63,0],5.36,5.57,2)
  }else if(i===3){
   for(const d of [-1,1]){
    axle(base,steel,2,14,1.64,2.1,d*5.6)
    axle(base,brass,6,13,2.53,2.75,d*5.6)
    bead(base,edge,2,d*5.6,0,1.77)
    for(let j=0;j<3;j++)axle(base,bronze,7+2*j,7.53+2*j,2.66,2.8,d*5.6)
   }
   box(base,rubber,34.2,0,0,40.1,18.5,8.35,2.18)
   box(base,ocean,23,0,0,20.6,19.54,9.33,2.5,2)
   box(base,black,24,0,6.02,13.7,11.7,.67,1.19)
   for(let j=0;j<4;j++)box(base,j<3?ice:iron,19.1+2.91*j,0,6.98,1.68,6.28,.49,.29,3)
   for(let j=0;j<6;j++)box(base,grip,36.8+2.7*j,0,5.09,1.3,14,.71,.45)
   box(base,orange,39.71,9.62,0,7.82,2.27,5,.54,2)
   box(base,iron,54.46,0,0,2.86,14.41,6.51,1.49,1)
   screw(base,15.51,6.8,5.62);screw(base,50.18,-6.48,5.31)
  }
  else if(i===4){
   const bit=part()
   axle(bit,metal,0,3.71,.05,1.45)
   axle(bit,iron,3.6,25.7,1.43)
   for(let k=0;k<2;k++){
    const points=[]
    for(let j=0;j<75;j++){
     const angle=k*pi+j*.253
     points.push([2.75+j*.266,1.31*Math.cos(angle),1.31*Math.sin(angle)])
    }
    pipe(bit,k?metal:steel,points,.49,1,88)
   }
   axle(bit,steel,23,27,3.17,5.92)
   axle(bit,rubber,27,37,6.64,8.39,0,0,0)
   for(let k=0;k<14;k++){
    const j=k*pi/7
    rod(bit,iron,[27.4,6.5*Math.cos(j),6.5*Math.sin(j)],[36.7,8.25*Math.cos(j),8.25*Math.sin(j)],.54,.61)
   }
   axle(base,metal,37,39.13,8.4)
   axle(base,iron,39,44,8.45,9.62)
   box(base,safety,60,0,0,33,20.45,17.5,3.4,2)
   box(base,rubber,77.54,0,0,8.7,19.3,16.74,2.65)
   box(base,orange,52.3,0,10.1,13.6,11.34,1.32,1.84,2)
   vent(base,63,-.6,10.1,5,2.59,11.65)
   rivet(base,rubber,52.26,0,10.87,3.4,.67)
   screw(base,52.26,0,11.46,2.21)
   screw(base,46,7.04,10.1);screw(base,70,-7.91,10.1)
   facet(base,grip,[[53,-8],[67,-8],[73,-35.34],[59,-37],[61,-28.4],[57,-18.8]],0,12.68,1.1)
   handle(base,61.75,-12.69,0,4.9,-21.8,6.72)
   box(base,orange,53.2,-13.31,0,7.22,6.73,8.6,1.35,2)
   box(base,rubber,64,-40,0,29,10,17,1.91)
   box(base,safety,64,-36.83,0,28,3.83,17.4,.61,2)
   box(base,steel,58.4,-41.4,8.83,8.87,1.77,.38,.13)
   drive.push((t,p)=>{bit.rotation.x=t*.052*p})
  }else if(i===5){
   // A shrouded nozzle, two-tone pressure canister, gauge and hose.
   axle(base,iron,0,2.16,8.63,8.97)
   axle(base,bronze,1.8,17.1,8.8,6.41)
   for(let j=0;j<12;j++){
    const a=j*pi/6
    rod(base,rubber,[4.1,8.46*Math.cos(a),8.46*Math.sin(a)],[12.73,7.09*Math.cos(a),7.09*Math.sin(a)],.72,.71,0)
   }
   axle(base,brass,15,18.2,7.61)
   axle(base,steel,18,41,4.16)
   for(let j=0;j<7;j++)axle(base,iron,19.3+2.91*j,20.68+2.91*j,5.23)
   pipe(base,brass,[[1,-8.7,1],[8,-11.33,1],[24,-9.1,1],[40,-6.82,1],[59,-5.88,1]],1.04,1)
   bead(base,safety,1,-8.77,1,1.55,1.14,1.14,3)
   box(base,rubber,58,0,0,35,18.34,16,2.97)
   box(base,red,54.62,0,0,27,17.7,17.3,2.2,2)
   vent(base,45,0,10.13,5,2.61,11.7)
   handle(base,64.32,-7.96,0,7.73,-23.5,6.12)
   box(base,safety,57.22,-12.23,0,7.73,6.68,6.65,.81,2)
   box(base,iron,69.7,-32.7,0,15.4,4.21,14,1.05,1)
   axle(base,brass,71,78,6.67)
   axle(base,iron,78,86,8.4,11.2)
   axle(base,red,84,117,11.25,11.25,0,0,2)
   bead(base,red,116.86,0,0,6.4,11.21,11.21,2)
   for(const x of [84.7,111.96]){
    axle(base,iron,x,x+3.55,11.74)
    axle(base,metal,x+.78,x+2.14,11.91)
   }
   axle(base,linen,93.07,103.9,11.38,11.38,0,0,0)
   facet(base,orange,[[95,-4],[103,-4],[99,3.8]],11.48,.15,.09,2)
   box(base,iron,99,-.71,11.73,1.17,3.92,.17,.03)
   pipe(base,rubber,[[72,-33,-1.3],[85.7,-37,-3.1],[99,-25.8,-4],[97,-10.43,-2.1]],1.87)
   pipe(base,brass,[[40,2,0],[51.4,15,0],[71,16,0],[77,2,0]],1.16,1)
   rivet(base,brass,67.6,10.41,2,6.97,6.5)
   rivet(base,iron,67.6,10.41,8.4,6.03,.36)
   rivet(base,linen,67.6,10.41,8.81,5.22,.32,0)
   for(let j=0;j<9;j++){
    const a=-.42+j*.51
    rivet(base,iron,67.6+Math.cos(a)*4.18,10.41+Math.sin(a)*4.18,9.16,.33,.16)
   }
   const dial=part(67.6,10.41,9.51)
   box(dial,red,1.23,.08,0,5.39,.49,.27,.14)
   rivet(dial,rubber,0,0,.19,.86,.56)
   drive.push((t,p)=>{dial.rotation.z=2.8-p*(1.75+.19*Math.sin(.018*t))})
  }else if(i===6){
   const slide=part()
   box(base,iron,28,-4.66,0,51,7.93,9.2,1.29,1)
   axle(base,rubber,0,47,3.13)
   axle(base,metal,0,3.8,3.74)
   box(slide,iron,28,1.8,0,53.31,9.9,11.13,1.11,1)
   box(slide,steel,28,4.25,5.76,51.78,3.18,.83,.43,1)
   box(slide,black,30,3.13,6.21,12.74,4.45,.47,.82)
   box(slide,steel,29,3.16,6.63,10.97,2.78,.24,.26,1)
   for(let j=0;j<7;j++)box(slide,rubber,39.41+2.12*j,1.77,6.24,1.05,8.56,.49,.07)
   box(slide,black,49.61,7.52,0,6.23,2.01,8.79,.46)
   box(slide,black,4.53,7.18,0,3.5,2.24,3.6,.34)
   box(slide,red,4.6,7.65,1.95,1.73,.99,.55,.09,2)
   facet(base,grip,[[35,-6.1],[51,-4.72],[53,-9.84],[61,-34.57],[44,-38.77],[41.3,-20.68]],0,11.47,1.44)
   facet(base,black,[[39.2,-11.81],[49.8,-10.5],[56.46,-32.41],[45.79,-35.2]],6.41,1.22,.63)
   for(let j=0;j<9;j++)box(base,grip,45+j*.69,-13-j*2.25,7.39,9.32,.86,.63,.16)
   screw(base,43.88,-14.2,7.8,1.35);screw(base,51.92,-30.39,7.84)
   pipe(base,iron,[[22,-6,0],[21.37,-15,0],[25.4,-18,0],[35,-18,0],[42,-16.64,0]],1.39,1)
   pipe(base,steel,[[33.61,-7,0],[34.12,-11,0],[31.5,-14.3,0]],1.04,1)
   box(base,black,52,-36.77,0,20.21,5.56,12.72,.88)
   box(base,steel,38.76,-4.9,6,7.1,2.37,.98,.51,1)
   box(slide,grip,12.99,1.36,6.12,18.9,2.62,.4,.38)
   box(slide,steel,13.78,1.29,6.43,15.81,.6,.29,.1,1)
   for(let n=0;n<4;n++)box(base,black,5.48+3.24*n,-7.6,5,1.77,2.52,1.02,.1)
   rivet(base,red,43.07,-4.8,6.63,.89,.38,2)
   drive.push((t,p)=>{slide.position.x=5.9*p})
  }else if(i===7){
   // A guide bar and an endless chain around both sprockets.
   const r=6.13,L=63.2,left=6.91,right=left+L
   // Local X of the cutting envelope at the nose. The cutters sit
   // 1.23 beyond the chain pitch circle and have half-height .9.
   root.userData.nose=left-r-1.23-.9
   root.userData.guide={start:left,end:81.1-40.9/2,half:r-.555,z:1.5}
   box(base,steel,(left+right)/2,0,0,L,2*r-1.11,3,.23,1)
   for(const x of [left,right])rivet(base,steel,x,0,-1.51,r-.41,3.02)
   box(base,iron,41,0,1.58,52.8,3.09,.18,1)
   box(base,metal,42,.16,1.8,47.2,1.26,.18,.48,1)
   screw(base,left,0,1.43,1.72)
   const chainLen=2*L+2*pi*r,count=54
   const teeth=new T.InstancedMesh(new T.BoxGeometry(2.47,1.97,3.96),new T.MeshPhongMaterial({color:iron,specular:0x717d89,shininess:78}),count)
   const cutters=new T.InstancedMesh(new T.BoxGeometry(1.41,1.8,2.68),new T.MeshPhongMaterial({color:metal,specular:0x9aa2a8,shininess:56}),count/2)
   teeth.frustumCulled=cutters.frustumCulled=false
   base.add(teeth,cutters)
   let phase=0
   const matrix=new T.Matrix4()
   drive.push((t,p,dt)=>{
    phase=(phase+dt*(.043+.069*p)*p)%chainLen
    for(let n=0;n<count;n++){
     const k=(chainLen*n/count+phase)%chainLen
     let u=0,x,y
     if(k<L){x=left+k;y=r}
     else if(k<L+pi*r){u=-(k-L)/r;x=right-r*Math.sin(u);y=r*Math.cos(u)}
     else if(k<L*2+pi*r){u=-pi;x=right-(k-L-pi*r);y=-r}
     else{u=-pi-(k-L*2-pi*r)/r;x=left-r*Math.sin(u);y=r*Math.cos(u)}
     matrix.makeRotationZ(u).setPosition(x,y,0);teeth.setMatrixAt(n,matrix)
     if(n%2===0){
      matrix.setPosition(x-1.23*Math.sin(u),y+1.23*Math.cos(u),n%4?.84:-.84)
      cutters.setMatrixAt(n/2,matrix)
     }
    }
    teeth.instanceMatrix.needsUpdate=cutters.instanceMatrix.needsUpdate=true
   })
   box(base,iron,81.1,0,0,40.9,31,20.43,3.39,1)
   box(base,orange,85.61,.85,0,32.6,31.94,21.24,3.43,2)
   box(base,red,90,-5.4,11.84,24.42,20.3,2.61,2.51,2)
   box(base,grip,89.13,-4.82,13.49,18.42,14.96,1.29,2.09)
   vent(base,81.68,-4.83,15.12,6,2.51,11.69)
   box(base,linen,85.72,7.44,12.51,6.13,3.34,.39,.28,2)
   box(base,black,85.72,7.44,12.78,4.87,.89,.35,.08)
   rivet(base,iron,66.6,.17,10.65,10.1,2.04)
   rivet(base,steel,66.6,.17,12.56,7.81,1.47)
   screw(base,66.6,.17,14.11,2.28)
   box(base,rubber,86.42,16.6,0,19.46,6.23,17.65,1.74)
   for(let n=0;n<5;n++)box(base,iron,78.74+3.67*n,16.66,9.24,2.12,4.93,.89,.31,1)
   pipe(base,rubber,[[76,-12.88,13.8],[69,1.7,17],[61,19,13.5],[65,25.8,5],[73,24.18,-10],[78.23,5.61,-13.02]],2.68,0,32)
   rod(base,iron,[59,9.84,-11],[55.3,19.58,-11],2.1)
   box(base,rubber,54.83,19.41,.42,4.9,9.6,27.3,1.16)
   pipe(base,orange,[[99,-11.2,2],[114,-15,2],[131,-14.91,2],[133.23,-7,2],[131.8,5.02,2],[116.18,10.36,2],[100.1,10.26,2]],3.07,2,34)
   handle(base,104.2,10.5,2,21.68,-1.93,3.86)
   box(base,black,110.35,4.21,2,9.22,3.41,4.56,.51)
   rivet(base,rubber,96.12,9.21,11.53,5.03,2.51)
   rivet(base,brass,96.12,9.21,13.89,3.47,.65)
   screw(base,81.11,9.51,11.69,1.38)
  }
  else if(i===8){
   const roll=part(21,8,0)
   facet(base,gauze,[[0,-.1],[3,1.8],[9,1.48],[17,1.13],[25,.47],[24,-1.33],[7,-.38]],0,16.1,.23)
   for(let x=1;x<14;x+=1.94)box(base,linen,x,.9,0,.21,1.27,16.51,.03)
   rivet(roll,gauze,0,0,-8.64,9.26,17.32,0,36)
   for(let j=0;j<5;j++){
    rivet(roll,j%2?0xc3ab93:linen,0,0,8.68+j*.09,9.04-j*.93,.16,0,36)
   }
   rivet(roll,bronze,0,0,9.21,4.29,.31)
   rivet(roll,black,0,0,9.55,3.39,.16,0)
   box(base,linen,32.4,-2.03,5.2,19.69,13.81,4.06,1.39)
   box(base,gauze,32.4,-2.13,7.81,17.38,11.82,.68,.36)
   mark(base,32.4,-2.03,8.27,9.2,red)
   drive.push((t,p)=>{roll.rotation.z=-p*2.15;roll.position.x=21+p*3.29})
  }else if(i===9){
   axle(base,metal,0,7,2.53,3.11)
   axle(base,ocean,6.84,15,4.33,4.79,0,0,2)
   box(base,linen,16.42,-3.09,0,11.25,15.72,9,1.5,2)
   box(base,ice,14.81,5.53,0,11.54,3.97,8.43,.97,2)
   rod(base,metal,[17,-8.4,0],[17,-14.3,0],5.96,10.2)
   rod(base,ocean,[17,-13.61,0],[17,-49.2,0],10.24,10.24,2,26)
   for(const y of [-13.84,-48.96])rod(base,steel,[17,y+.87,0],[17,y-.92,0],10.76,10.76)
   rod(base,linen,[17,-19,0],[17,-38.7,0],10.36,10.36,2)
   rod(base,ice,[17,-38.2,0],[17,-41.45,0],10.39,10.39,2)
   for(let j=0;j<3;j++){
    const a=pi*j/3,x=Math.cos(a)*6.5,y=Math.sin(a)*6.5
    rod(base,ocean,[17-x,-28-y,10.6],[17+x,-28+y,10.6],.67,.67,2)
   }
   for(let j=0;j<3;j++)box(base,steel,17,-43.3-1.47*j,10.36,8,.61,.29,.05)
  }else{
   const tint=i===10?lilac:mint,body=i===10?0x543980:0x157f71
   axle(base,metal,0,1.81,.032,.39)
   axle(base,edge,1.77,17.4,.38)
   axle(base,steel,16.74,19.44,1.34,1.71)
   axle(base,tint,19.4,23.5,2.14,2.58,0,0,2)
   axle(base,linen,23.25,25.61,2.86,4.05,0,0,2)
   axle(base,steel,25.44,27,4.72)
   const liquid=part(27),piston=part(51.6)
   axle(liquid,body,0,24.88,4.11,4.11,0,0,2)
   box(liquid,tint,12.43,.56,3.08,24.89,5.12,1.9,.49,2)
   axle(piston,rubber,-.52,2.36,4.3,4.3,0,0,0)
   axle(piston,metal,2.36,16.08,2.39)
   axle(piston,tint,16.08,18.21,6.83,6.83,0,0,2)
   axle(piston,linen,15.13,16.36,5.6,5.6,0,0,2)
   for(const d of [-1,1]){
    rod(base,metal,[26.33,4.04*d,.6],[55.28,4.04*d,.6],.65,.65)
    rod(base,edge,[26.3,2.71*d,3.36],[55.28,2.71*d,3.36],.27)
   }
   for(let j=0;j<12;j++){
    const r=j%3===0?3.05:1.84
    box(base,linen,29.64+j*1.96,-2.16+r*.5,4.22,.29,r,.32,.033)
   }
   box(base,tint,55.51,0,0,2.47,16,8.47,1.04,2)
   axle(base,steel,53.21,54.62,4.78)
   drive.push((t,p)=>{piston.position.x=51.6-13.33*p;liquid.scale.x=1-.535*p})
  }
  for(const node of joints){
   for(const [kind,b] of node.userData.batches){
    const g=new T.BufferGeometry()
    for(const [key,data] of [['position',b.pos],['normal',b.nor],['color',b.tint]]){
     g.setAttribute(key,new T.Float32BufferAttribute(data,3))
    }
    g.setIndex(b.idx);g.computeBoundingSphere()
    node.add(new T.Mesh(g,finish(kind)))
   }
   delete node.userData.batches
  }
  function animate(t,p,dt=0){for(const move of drive)move(t,p,dt)}
  animate(0,0)
  root.name='Instrument '+i
  return {root,animate}
 }
 function get(i,natural=false){
  const key=i===25&&natural?'25/natural':i
  if(!cache.has(key))cache.set(key,build(i,natural))
  return cache.get(key)
 }
 return {get}
}

// Inspect the in-game object, including all moving subassemblies. Borrow
// its scene node for one draw and restore it before gameplay resumes.
function makeToolStudio(T,kit){
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-80,80,60,-60,1,1500)
 scene.add(new T.HemisphereLight(0xe0f2ff,0x978495,1.2))
 for(const [x,y,z,color,power] of [[-250,490,320,0xffe2be,2.72],[-70,-140,440,0xd1e4ff,.85],[450,-200,-121,0x7baefa,1.95]]){
  const light=new T.DirectionalLight(color,power)
  light.position.set(x,y,z);scene.add(light)
 }
 const v=new T.Vector3(),axis=new T.Quaternion()
 return (t,r,view)=>{
  const info=view.controls
  if(!info)return
  const {i,yaw,pitch,zoom,roll,play}=info
  const dt=clamp(t-info.last,0,65)
  info.last=t
  if(play)info.clock+=dt
  const natural=i===25&&typeof s!=='undefined'&&!!s.workshop?.[25]?.natural
  const u=info.clock,key=[i,natural,yaw,pitch,zoom,roll,u].join('/')
  if(key===info.drawn)return
  const ctx=view.getContext('2d')
  if(!ctx||ctx.isContextLost?.())return
  const model=kit.get(i,natural),obj=model.root,owner=obj.parent
  v.copy(obj.position);axis.copy(obj.quaternion)
  scene.add(obj);obj.position.set(0,0,0);obj.quaternion.identity()
  const span=view.width/view.height
  const w=Math.min(r.domElement.width,Math.floor(r.domElement.height*span),view.width),h=Math.round(w/span)
  try{
   if(!w||!h)return
   if(!model.centre){
    model.animate(0,0,0)
    const box=new T.Box3().setFromObject(obj,true)
    model.centre=box.getCenter(new T.Vector3())
    model.dimensions=box.getSize(new T.Vector3())
   }
   const centre=model.centre,size=model.dimensions
   const phase=.5-.5*Math.cos(u*.0029)
   model.animate(u,[4,7].includes(i)?.86:phase,play?dt:0)
   // Keep the long axis in view as the two-finger roll changes.
   const x=Math.abs(Math.cos(roll)),y=Math.abs(Math.sin(roll))
   const b=1.12*Math.max((size.x*x+size.y*y)/span,size.y*x+size.x*y,size.z)
   cam.left=-.5*b*span*zoom;cam.right=-cam.left
   cam.top=.5*b*zoom;cam.bottom=-cam.top
   cam.position.set(480*Math.sin(yaw)*Math.cos(pitch),480*Math.sin(pitch),480*Math.cos(yaw)*Math.cos(pitch)).add(centre)
   cam.lookAt(centre);cam.rotateZ(roll);cam.updateProjectionMatrix()
   // Leave a cleared filter border. When drawing a smaller buffer onto
   // a high DPI canvas, bilinear sampling reaches one row beyond h.
   r.setViewport(0,0,w,h);r.setScissor(0,0,w+2,h+2);r.setScissorTest(true)
   r.render(scene,cam)
   ctx.clearRect(0,0,view.width,view.height)
   ctx.drawImage(r.domElement,0,r.domElement.height-h,w,h,0,0,view.width,view.height)
  }finally{
   scene.remove(obj);if(owner)owner.add(obj)
   obj.position.copy(v);obj.quaternion.copy(axis)
  }
  info.drawn=key
 }
}
function openInstrument(){
 openPanel('工具图鉴',`
  <div class="studio">
   <canvas id="instrumentView" width="854" height="550" aria-label="单指转动工具，双指扭转或缩放"></canvas>
   <span id="inventoryNo"></span>
  </div>
  <div class="inventory">
   <div class="captionRow"><strong id="inventoryName"></strong><span id="inventoryClass"></span></div>
   <div id="inventoryList" role="group" aria-label="切换工具"></div>
   <div class="demo"><button id="studioPlay"></button><button id="studioHome">回正</button></div>
   <div class="hint">拖动旋转 · 双指扭转或缩放 · 滚轮缩放</div>
  </div>`)
 const view=el('instrumentView')
 const state=view.controls={play:s.motion,clock:0,last:performance.now()}
 // A paused display still needs a fresh copy when its backing store returns.
 view.addEventListener('contextrestored',()=>{state.drawn=null})
 function home(){
  const angle=[-.34,-.29,.68,-.27,-.18,-.2,-.25,-.153,-.24,-.53,-.35,-.35,-.35,.23,-.39,-.49,-.41,-.37,-.42,-.32,-.25,-.61,-.46,-.31,-.52,-.42][state.i]
  Object.assign(state,{yaw:.24,pitch:.23,roll:angle,zoom:1,drawn:null})
 }
 function status(){
  el('studioPlay').textContent=state.play?'暂停演示':'开始演示'
  el('studioPlay').setAttribute('aria-pressed',state.play)
 }
 const items=tools.map(([name],i)=>{
  const b=document.createElement('button')
  b.title=name;b.setAttribute('aria-label',name)
  b.append(sprite(i));el('inventoryList').append(b)
  viewerAction(b,()=>show(i))
  return b
 })
 function show(i){
  state.i=i;state.clock=0;home()
  items.forEach((b,j)=>b.setAttribute('aria-pressed',j===i))
  el('inventoryNo').textContent=String(i+1).padStart(2,'0')+'  /  '+tools.length
  el('inventoryName').textContent=tools[i][0]
  el('inventoryClass').textContent=tools[i][1]+(unlocked(i)?'':' · 未解锁')
  view.setAttribute('aria-label',tools[i][0]+'，单指转动，双指扭转或缩放')
 }
 status();show(s.selected)
 inspectionInput(view,state)
 viewerAction(el('studioHome'),home)
 viewerAction(el('studioPlay'),()=>{state.play=!state.play;status()})
}

