// An open clearing with several parallax layers. Distant terrain and
// foliage are batched separately from objects in reach of the player.
function furnishForest(D){
 const {T,tau,rng,root,sky,group,box,oval,tube,rod,lathe,ring,patch,block,thing,
  keep,canvas,baked,furnishing,lamps,global,floor,time}=D
 const {sin,cos,PI,pow}=Math,base=group(root,314,313,floor),fields=group(root,0,0,floor)
 const tint=new T.Color()
 sky.set(0xb9dbe3)
 const skyMap=canvas(2048,1024,(g,w,h)=>{
  const c=g.createLinearGradient(0,0,0,575)
  c.addColorStop(0,'#297ec5');c.addColorStop(.56,'#6bb9f4')
  c.addColorStop(.9,'#b9e5fa');c.addColorStop(1,'#e5eee5')
  g.fillStyle=c;g.fillRect(0,0,w,h)
  for(let i=0;i<27;i++){
   const x=rng()*w,y=225+pow(rng(),.56)*256,b=(520-y)*.34
   for(let j=0;j<19;j++){
    const dx=rng()*6-3,d=b*(1-.205*Math.abs(dx))*(.46+.51*rng())
    for(const u of [x-w,x,x+w]){
     g.save();g.translate(u+dx*b,y-d*.5);g.scale(1,.51)
     const a=g.createRadialGradient(0,-d*.45,d*.07,0,0,d*1.85)
     a.addColorStop(0,'#fffef9d4');a.addColorStop(.55,'#f7fdffab')
     a.addColorStop(.74,'#f7fcff78');a.addColorStop(1,'#effaff00')
     g.fillStyle=a;g.fillRect(-2*d,-2*d,4*d,4*d);g.restore()
    }
   }
  }
 })
 const air=new T.Mesh(new T.SphereGeometry(5420,48,26),keep(new T.MeshBasicMaterial({
  side:T.DoubleSide,map:skyMap,fog:false,depthWrite:false})))
 air.rotation.x=PI*.5;air.renderOrder=-9;air.userData.nonPicking=true;air.raycast=()=>{};root.add(air)
 time.push((t,cam)=>air.position.set(cam.position.x,-cam.position.y,cam.position.z))

 // A square inner ring follows the playable floor exactly. Let hills
 // rise only beyond its perimeter so feet still meet the visible dirt.
 const hill=(a,r)=>Math.min(1,Math.max(0,(r-1120)/942))*(136+133*sin(9*a+1.2)+79*cos(13*a-.15)+61*sin(r*.004+8*a))
 patch(base,0xffffff,'leaves',128,26,(u,v)=>{
  const a=u*tau,r=lerp((wardHalf-16)/Math.max(Math.abs(cos(a)),Math.abs(sin(a))),4480,v**1.54)
  const z=hill(a,r)-2+v*47
  const s=.72+.17*rng()+.07*sin(a*24+v*9)
  return [r*cos(a),r*sin(a),z,tint.set(0x628447).multiplyScalar(s)]
 },true,true)
 // Thin outlines of real branches above and between the coarse canopy
 // volumes. Texture and alpha test are shared by every near tree.
 function leafCards(needle){
  const map=canvas(256,256,g=>{
   function twig(x,y,X,Y,width,depth){
    g.lineWidth=width;g.strokeStyle=depth?'#9b9177':'#b2c07f'
    g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke()
    const a=Math.atan2(Y-y,X-x)
    for(let j=0;j<(depth?9:13);j++){
     const t=(j+1)/(depth?10:13)
     for(let d of [-1,1]){
      const b=a+d*(.37+.6*rng())
      const u=lerp(x,X,t),v=lerp(y,Y,t)
      if(depth){
       const L=(94-58*t)*(.79+.53*rng())
       twig(u,v,u+L*cos(b),v+L*sin(b),2.1,0)
      }else{
       const L=needle?12:9+rng()*10
       const shade=Math.round(145+(1-v/280)*57+rng()*61)
       g.fillStyle='rgb('+shade+','+shade+','+(shade*.9)+')'
       g.beginPath();g.ellipse(u+L*.7*cos(b),v+L*.7*sin(b),L,needle?2:4.7+.28*L,b,0,tau);g.fill()
      }
     }
    }
   }
   twig(126,243,128,35,5,1)
   if(!needle)for(let d of [-1,1])twig(127,231,128+d*75,88,3.5,1)
  })
  return keep(new T.MeshLambertMaterial({vertexColors:true,map,alphaTest:.36,side:T.DoubleSide}))
 }
 const leaves=leafCards(false),needles=leafCards(true)
 function spray(p,m,x,y,z,a,span,len,rise,col){
  patch(p,col,m,2,1,(u,v)=>{
   const q=len*v,side=(u-.5)*span*(.68+.5*v)
   return [x+q*cos(a)-side*sin(a),y+q*sin(a)+side*cos(a),z+v*rise+.25*Math.abs(side)]
  })
 }
 const palettes=[
  [0x2b553d,0x3b8653,0x7eb754,0xabc848],
  [0x295344,0x417e56,0x89b852,0xb9db62],
  [0x2d4c43,0x437153,0x729c50,0x99be57],
  [0x204e43,0x285943,0x488058,0x64a368]]
 const bark=0x714b35,pine=0x493a31,birch=0xd6ceae
 // Build scalloped, colour-graded clumps rather than opaque flat quads.
 // Use a single surface finish for the tree crowns and branch network.
 function cluster(p,x,y,z,r,h,palette,far=false){
  const phase=rng()*tau
  if(!far)for(let j=0;j<13;j++){
   const a=tau*j/13+phase
   const f=sin(j*2.4+.52*phase)
   spray(p,leaves,x+r*.64*cos(a),y+r*.64*sin(a),z+h*f*.76,a,r*.94,r*.65,h*(.78*f-.14),palette[f<-.2?1:f>.5?3:2])
  }
  patch(p,0xffffff,'leaves',far?8:13,far?5:8,(u,v)=>{
   const a=tau*u,b=PI*(v-.5)
   const f=1+.102*sin(a*5+phase+4*v)+.108*cos(3*a-11*v+phase)
   const t=r*cos(b)*f,q=(v*.76+.21*rng())*3
   const i=Math.floor(q)
   const c=tint.set(palette[i]).lerp(leafTone.set(palette[i+1]),q-i)
   return [x+cos(a)*t,y+sin(a)*t,z+h*sin(b)*f,c]
  },true)
 }
 const leafTone=new T.Color()
 function spruce(p,x,y,z,H,width,far){
  const r=H*.038
  rod(p,pine,[x,y,z-(far?144:16)],[x,y,z+H*.94],r,'leaves',r*.36,7)
  const steps=far?4:6
  for(let i=0;i<steps;i++){
   const f=i/steps,o=x+sin(i*2.13)*width*.059,b=width*(1-.76*f)
   const level=i===steps-1?1:.49+.62*f
   if(!far)for(let j=0;j<22;j++){
    const a=tau*j/22+2.4*i
    spray(p,needles,o+.39*b*cos(a),y+.39*b*sin(a),z+H*(level-.08),a,.54*b,b*(.62+.28*rng()),-b*(.61+.37*rng()),f>.7?0x689341:0x488349)
   }
   patch(p,0xffffff,'leaves',far?10:19,3,(u,v,k,j)=>{
    const a=u*tau+.62*i,d=b*[.035,1,.77,.013][j]*(.87+.19*sin(k*29+i))
    const h=[.09,0,.108,1][j]
    const w=(1-f)*.18+.142
    const C=tint.set(palettes[3][j]).multiplyScalar(.78+f*.33+.24*rng())
    return [o+d*cos(a),y+d*sin(a),z+H*(level-w+w*h-(j===1?.069*rng():.004)),C]
   },true)
  }
 }
 function broad(p,x,y,z,H,w,k,far){
  const offset=sin(x*.13+1+k),r=H*.054,wood=k===1?birch:bark,C=palettes[k]
  const dx=offset*.066*H,dy=.039*H*cos(x)
  const n=far?4:7
  patch(p,wood,'leaves',far?7:12,6,(u,v,i,j)=>{
   const a=u*tau,t=r*(1-.6*v**.37)*1.65*(.92+.12*cos(5*a))
   return [x+cos(a)*t+dx*v*v,y+sin(a)*t+dy*v,z+H*.76*v-19-(far&&j===0?132:0),tint.set(wood).multiplyScalar(.71+.079*(i%4)+.18*rng())]
  },true)
  if(!far){
   for(let i=0;i<5;i++){
    const a=i*tau/5
    rod(p,wood,[x,y,z+r*1.43],[x+2*r*cos(a),y+2*r*sin(a),z-4],.6*r,'leaves',5,6)
   }
   if(k===1)for(let i=0;i<23;i++){
    const t=.08+.72*rng(),a=rng()*tau,R=r*(1-.6*t**.37)*1.62
    oval(p,0x6a584a,x+cos(a)*R+dx*t*t,y+sin(a)*R+dy*t,z+.74*t*H,R*.56,R*.12,2.8,'leaves',6,3).rotation.z=a+PI*.5
   }
  }
  for(let i=0;i<n;i++){
   const a=tau*i/n+x
   const b=(i%2?.72:.48)*w
   const X=x+dx+b*cos(a),Y=y+dy+b*sin(a),Z=z+H*(.62+.147*rng())
   const q=.4+rng()*.28
   rod(p,wood,[x+dx*q*q,y+dy*q,z+H*.76*q-27],[X,Y,Z],r*.49,'leaves',r*.13,6)
   cluster(p,X,Y,Z,w*(far?.74:.63),H*(.135+.07*rng()),C,far)
  }
  cluster(p,x+dx,y+dy,z+.81*H,.84*w,.19*H,C,far)
 }
 // Beyond the clearing, wrap the tree line around all 360 degrees.
 const fringe=Array.from({length:14},()=>group(root,314,313,floor))
 for(let k=0;k<2;k++)for(let i=0;i<50;i++){
  const a=(i+.67*rng())*tau/50
  const r=1420+k*790+rng()*286,sector=fringe[Math.floor(a*fringe.length/tau)]
  const x=r*cos(a),y=r*sin(a),z=hill(a,r)
  const h=(.71+.61*rng())*(k?963:826),w=h*(.18+.095*rng())
  if(k===0&&i%4===1)broad(sector,x,y,z,h,w,i%3,true)
  else spruce(sector,x,y,z,h,w,true)
  if(!k&&i%2===0)cluster(sector,x*.98,y*.98,z+54,253,178,palettes[i%3],true)
 }
 baked(base,false,false)
 for(const o of fringe)baked(o,false,false)

 // Keep the trees on the camera side from occluding the operating area.
 // Cut away only the side crossed by the viewing ray, even in panorama.
 const sight=new T.Vector3(),groves=[]
 for(const [x,y,height,r,k] of [
  [-404,-362,844,327,0],[-126,-451,918,191,3],[73,-428,874,207,1],
  [538,-496,992,185,3],[862,-405,841,254,2],[1011,-276,998,240,3],
  [1090,112,833,225,0],[1026,540,970,318,1],[1040,828,811,249,3],
  [807,1050,738,217,2],[412,1115,1042,217,3],[57,1070,863,177,1],
  [-216,990,886,226,3],[-416,823,862,267,0],[-502,377,986,213,3],
  [-457,44,801,218,1]]){
  const p=group(root,x,y,floor)
  if(k===3)spruce(p,0,0,0,height,r,false)
  else broad(p,0,0,0,height,r,k,false)
  groves.push({p,x,y,height,r})
  baked(p,true,false)
  const trunk=furnishing('树干',x,y,107,104,0,false)
  block(trunk,0,0,height*.26,k===3?64:83,85,height*.52,0,true)
 }
 time.push((t,camera)=>{
  camera.getWorldDirection(sight)
  const L=Math.hypot(sight.x,sight.y)
  const dx=L>.01?sight.x/L:0,dy=L>.01?-sight.y/L:0
  const cx=camera.position.x-314,cy=-camera.position.y-313
  const extent=Math.hypot(cx,cy)
  for(let i=0;i<fringe.length;i++){
   const a=tau*(i+.5)/fringe.length
   const near=cx*cos(a)+cy*sin(a)
   // Avoid the outside of the distant tree line along the view ray.
   fringe[i].visible=near<Math.max(767,.51*extent)
  }
  for(const {p,x,y,height,r} of groves){
   const ahead=(x-camera.position.x)*dx+(y+camera.position.y)*dy
   const slope=sight.z/Math.max(L,.01)
   const z=camera.position.z-floor+ahead*slope
   const eye=(314-x)*dx+(313-y)*dy
   const side=Math.abs((x-camera.position.x)*dy-(y+camera.position.y)*dx)
   p.visible=!(eye>128&&ahead>-r&&z<height+1.34*r*Math.abs(slope)&&side<1.6*r+.42*Math.max(0,ahead))
  }
 })
 // Loose turf, ground cover, fern fronds and drifts of fallen leaves
 // share the same buffers. Only leaves in the air change each frame.
 const arrays={pos:[],idx:[],rgb:[]}
 function face(a,b,c,ca,cb=ca,cc=cb){
  const g=arrays,N=g.pos.length/3
  g.pos.push(...a,...b,...c)
  for(const t of [ca,cb,cc])tint.set(t).toArray(g.rgb,g.rgb.length)
  g.idx.push(N,N+1,N+2)
 }
 const dry=[0xd89036,0xd8c85e,0xa86937,0xe4ad4c,0x909443,0x67532b]
 function leaf(x,y,z,angle,r,C){
  const a=cos(angle),b=sin(angle),w=r*.38
  const p=[x-r*a,y-r*b,z],q=[x+r*a,y+r*b,z+.2]
  const c=[x,y,z+w*.52],l=[x-b*w,y+a*w,z+w*.19],k=[x+b*w,y-a*w,z+w*.2]
  face(p,c,l,C);face(l,c,q,C);face(c,p,k,C);face(k,q,c,C)
 }
 function fern(x,y,b){
  const r=18+rng()*51
  for(let i=0;i<8;i++){
   const a=i*.785+rng()*.39,A=cos(a),B=sin(a)
   const R=r*(.64+.57*rng())
   const q=[x,y,b],C=i%3?0x80b43d:0x5c943f
   const f=(d,e=0,h=0)=>[x+A*R*d-B*e,y+B*R*d+A*e,b+R*(1.85*d-1.3*d*d)+h]
   face(q,f(.45,.89),f(1.08),0x436824,C)
   for(let j=1;j<10;j++){
    const v=j*.094,w=R*(1-v)**.61
    for(const d of [-1,1]){
     face(f(v),f(v+.135,d*.048*w,1),f(v+.18,d*.21*w,3),0x3a762d,C,j>6?0xaec74f:C)
    }
   }
  }
 }
 for(let i=0;i<490;i++){
  const x=rng()*1850-607,y=rng()*1850-610
  const fringe=Math.min(1,Math.abs(x-286-cos(y*.006)*145)/437)
  if(rng()<fringe*.87+.035)for(let j=0;j<10;j++){
   const X=x+rng()*41-21,Y=y+rng()*46-20,w=2+rng()*6,h=9+rng()*32
   face([X-w,Y,0],[X+w,Y,-1],[X+29*rng()-17,Y+22*rng()-13,h],0x305431,0x3d6025,j%2?0x96bf52:0xbad14f)
  }
  leaf(x,y,1+rng(),i*2.4,4+rng()*12,dry[i%6])
  if(i%5===0)leaf(x+19,y+23,.93,i*8,13,dry[(i+1)%6])
  if(i%3===1&&fringe>.89)fern(x,y,0)
 }
 for(let i=0;i<39;i++){
  const a=tau*i/39+(rng()-.5)*.2,r=(664+rng()*240)/Math.max(Math.abs(cos(a)),Math.abs(sin(a)))
  const x=314+r*cos(a),y=313+r*sin(a)
  const w=43+rng()*92
  if(i%3!==0)cluster(fields,x,y,17,w,w*.69,palettes[i%3],true)
  else{
   const rock=oval(fields,0x787968,x,y,-9,w,w*.69,w*.71,'leaves',9,5)
   rock.rotation.z=i*.32
   cluster(fields,x,y,w*.5,w*.71,w*.19,palettes[2],true)
  }
  fern(x+41,y,0)
 }
 for(let i=0;i<28;i++){
  const x=(i%2?702:-121)+rng()*311-127,y=-335+rng()*1358
  const col=[0xfff2c4,0xfbb332,0xffebde,0xf69a60][i%4]
  for(let j=0;j<6;j++){
   const u=x+rng()*91,v=y+rng()*65,h=15+rng()*29
   face([u-1,v-1,0],[u+1,v+2,0],[u+1,v,h],0x41702c,0x729e3d)
   for(let k=0;k<6;k++){
    const a=k*tau/6
    face([u,v,h],[u+8*cos(a-.48),v+8*sin(a-.48),h+4],[u+8*cos(a+.48),v+8*sin(a+.48),h+3],0xd89035,col)
   }
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(arrays.pos,3))
 g.setAttribute('color',new T.Float32BufferAttribute(arrays.rgb,3))
 g.setIndex(arrays.idx);g.computeVertexNormals()
 D.put(fields,g,0xffffff,'leaves')
 baked(fields,false,false)
 const flicker=new T.BufferGeometry(),count=36,pts=new T.BufferAttribute(new Float32Array(count*12),3)
 const colors=[],ix=[]
 for(let j=0;j<count;j++){
  const n=j*4
  ix.push(n,n+1,n+2,n,n+2,n+3)
  for(let i=0;i<4;i++)tint.set(dry[j%6]).multiplyScalar(i===0?1.35:1).toArray(colors,colors.length)
 }
 flicker.setAttribute('position',pts.setUsage(T.DynamicDrawUsage));flicker.setIndex(ix)
 flicker.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 const drift=new T.Mesh(flicker,D.surface('lit'));drift.frustumCulled=false;drift.userData.nonPicking=true;drift.raycast=()=>{}
 root.add(drift)
 time.push(t=>{
  const sec=t*.001
  for(let i=0;i<count;i++){
   const j=i*4,b=sec*1.67+7*i,w=4+.64*(i%7),a=(.789*i+sec/(8.9+i%11))%1
   const x=314+(651+i%4*62)*cos(i*1.99)+83*sin(b*.42)+286*(a-.5)
   const y=313+827*sin(i*.79)+67*cos(b*.43)
   const z=floor+881*(1-a)+8*sin(b)
   const dx=w*cos(3*b),dy=w*sin(3*b),h=.78*cos(1.8*b)*w
   pts.setXYZ(j,x-dx,y-dy,z-h);pts.setXYZ(j+1,x+.37*dy,y-.37*dx,z+.91)
   pts.setXYZ(j+2,x+dx,y+dy,z+h);pts.setXYZ(j+3,x-.37*dy,y+.37*dx,z+1.55)
  }
  pts.needsUpdate=true
 })

 // Narrow columns of dust-lit air behind the clearing. Depth testing
 // keeps every strip behind the objects that intercept the light.
 const light=canvas(128,256,(c,w,h)=>{
  const g=c.createLinearGradient(0,0,w,0)
  for(const [f,a] of [[0,0],[.14,.13],[.24,.44],[.31,.38],[.34,.8],[.51,1],[.78,.66],[1,0]])g.addColorStop(f,'rgba(255,255,255,'+a+')')
  c.fillStyle=g;c.fillRect(0,0,w,h)
  c.globalCompositeOperation='destination-in'
  const b=c.createLinearGradient(0,0,0,h)
  b.addColorStop(0,'transparent');b.addColorStop(.46,'white');b.addColorStop(.97,'transparent')
  c.fillStyle=b;c.fillRect(0,0,w,h)
 })
 const sun=keep(new T.MeshBasicMaterial({map:light,transparent:true,opacity:.13,blending:T.AdditiveBlending,
  depthWrite:false,side:T.DoubleSide,vertexColors:true}))
 sun.forceSinglePass=true
 const rays=group(root)
 for(const [x,y,w] of [[-92,-337,301],[271,-376,144],[198,-363,102],[678,67,167],[796,30,47],[-171,115,186],[-135,60,69],[745,733,136]]){
  patch(rays,0xffe695,sun,1,1,(u,v)=>[x-272*v+(u-.5)*w*(1-.34*v),y-207*v,floor-23+771*v])
 }
 baked(rays,false,false)

 const cedar=0x9d6039,oak=0xc4874d,honey=0xe9ac63,metal=0x494631,cream=0xffefc8
 const table=furnishing('野餐桌',-174,216,394,338,.085)
 for(let i=-2;i<=2;i++)box(table,i%2?oak:0xb97941,i*36,0,148,35,334,11,'wood',2.4)
 block(table,0,0,148,179,332,11,3)
 for(const d of [-1,1]){
  for(const m of [-1,1]){
   const y=m*118
   rod(table,cedar,[d*114,y,1],[d*39,y,146],13,'wood',11,6)
   block(table,d*73,y,73,67,17,141,6)
   box(table,cedar,0,y,75,391,21,19,'wood',3)
   block(table,0,y,75,392,18,18,4)
   for(const w of [53,86])oval(table,metal,d*w,y+m*12,w===53?117:77,4.2,4.1,4.1,'metal',8,5)
  }
  for(let j=0;j<2;j++)box(table,j?oak:0xb87642,d*(136+39*j),0,91,38,329,12,'wood',3)
  block(table,d*155,0,91,77,329,12,5)
 }
 // A red check picnic runner with a curved fall beyond the planks.
 const cloth=canvas(256,256,(c,w,h)=>{
  c.fillStyle='#fff3cf';c.fillRect(0,0,w,h)
  for(let i=0;i<9;i++){
   c.fillStyle='#ba3f39a3';c.fillRect(i*32,0,16,h);c.fillRect(0,i*32,w,16)
   c.fillStyle='#f1ad7d';c.fillRect(i*32+3,0,1,h);c.fillRect(0,i*32+3,w,1)
  }
 })
 const mat=keep(new T.MeshLambertMaterial({map:cloth,side:T.DoubleSide}))
 patch(table,0xffffff,mat,72,8,(u,v)=>{
  const x=(u-.5)*279,y=(v-.5)*132+46,h=Math.max(0,Math.abs(x)-87)
  const k=1-Math.exp(-h*.16)
  return [clamp(x,-87,87)+Math.sign(x)*k*(6+.28*h*(.5+.32*sin(v*19))),y,154.61-h*k+.44*sin(v*19)]
 })
 const basket=group(table,-1,-89,153.75)
 lathe(basket,oak,[[0,0],[45,0],[60,63],[54,66],[40,4],[0,4]],'wood',20)
 for(let i=0;i<25;i++){
  const a=i*tau/25
  rod(basket,cedar,[45*cos(a),45*sin(a),3],[60*cos(a),60*sin(a),63],2.66,'wood',2.66,6)
 }
 for(let i=0;i<=9;i++)ring(basket,i%2?honey:0xcb8d55,0,0,i*7,46+i*1.71,46+i*1.71,3.03,'wood',22)
 tube(basket,cedar,[[0,-59,59],[0,-61,102],[0,-39,133],[0,0,141],[0,45,132],[0,63,99],[0,59,58]],5,'wood')
 block(table,-1,-89,187,119,119,70,0,true)
 for(let j=-1;j<=1;j++){
  const o=group(basket,19*j-5,24*j,32)
  o.rotation.y=.47+j*.27
  lathe(o,0xe6a253,[[0,0],[16,2],[19,86],[17,105],[11,116],[0,118]],'satin',13)
  for(let i=0;i<4;i++)oval(o,cream,0,16.65,49+i*16,13,2.89,3.65,'satin',9,4).rotation.y=-.53
 }
 function mug(o){
  lathe(o,0x2b787a,[[0,-21],[20,-21],[22,-18],[23,20],[21,20],[19,-16],[15,-18],[0,-18]],'enamel',26)
  lathe(o,cream,[[20.97,20],[19,-15],[0,-17]],'enamel',26)
  ring(o,0x26394c,0,0,20.51,22,22,1.95,'enamel',28)
  ring(o,0x2b686b,24,0,.4,11,15,3.3,'enamel',18).rotation.x=PI/2
  for(let i=0;i<7;i++){
   const a=tau*i/7
   oval(o,0xffedcc,21.78*sin(a),21.78*cos(a),2,3.3,3.3,3.3,'satin',7,4)
  }
 }
 function apple(o){
  patch(o,0xffffff,'enamel',20,14,(u,v)=>{
   const a=tau*u,b=PI*v,r=sin(b)*(20.5-2*cos(b))*(1+.052*cos(5*a))
   return [r*cos(a),r*sin(a),-21*cos(b)-5*v**16*(1+.22*cos(a*5)),tint.set(v<.3?0xa0291d:0xd9472d).multiplyScalar(.87+.22*sin(a))]
  },true)
  rod(o,0x563a19,[0,0,14],[5,1,32],1.85,'wood',1.12)
  oval(o,0x498133,11,1,29,11,5,1.21,'leaves',9,4).rotation.y=-.31
 }
 function cone(o){
  oval(o,0x7c461b,0,0,-3,10,10,17,'wood',11)
  for(let i=0;i<36;i++){
   const a=2.4*i,v=i/35,r=4+8*sin(.65+v*2.32)
   const m=oval(o,i%2?0x945a2c:0xb7804a,r*cos(a),r*sin(a),v*35-18,4.27,5,7.2,'wood',7,4)
   m.rotation.set(0,.71-.41*v,a,'ZXY')
  }
 }
 thing('mug','搪瓷杯',table,-36,24,176,.37,[{size:[44,44,42],cylinder:true},{size:[18,6,28],center:[28,0,0]}],mug,-1.84)
 thing('apple','苹果',table,33,76,176,.46,[{size:[42,42,41],round:20}],apple)
 const stump=furnishing('年轮树桩',806,343,207,202)
 lathe(stump,bark,[[0,2],[117,2],[99,29],[96,129],[95,136],[0,136]],'wood',23)
 lathe(stump,0xd99c57,[[0,136.1],[87,136.1],[87,136.3],[0,136.3]],'wood',29)
 block(stump,0,0,68,198,198,137,0,true)
 for(let j=1;j<10;j++)ring(stump,0xb47843,5,-3,136.47,j*9.1,j*8.6,.85,'wood',27)
 for(let j=0;j<17;j++){
  const a=j*tau/17
  rod(stump,j%2?pine:bark,[109*cos(a),109*sin(a),3],[88*cos(a),88*sin(a),129],12,'wood',9,6)
 }
 for(let i=0;i<3;i++)thing('cone'+i,'松果',stump,45*cos(i*2),43*sin(i*2),160,.2,[{size:[32,32,46],round:15}],cone)
 // A canvas shelter with separate roof panels, poles and guy lines.
 const tent=furnishing('野营帐篷',745,-127,391,335,.37)
 const sand=0xeeba67,dark=0x6a3921,fly=0xd88533
 box(tent,0x595627,0,0,5,377,320,10,'cloth',3)
 for(const d of [-1,1]){
  patch(tent,d>0?fly:sand,'cloth',18,14,(u,v)=>{
   const b=v*(1-v)*4
   return [d*(195*u-4*b*sin(u*PI)+2*sin(29*u)*b),336*v-168,267*(1-u)+7-19*b+18*u**7*b]
  })
  rod(tent,cream,[d*195,169,7],[0,169,273],3.4,'cloth')
  patch(tent,0x8c501f,'cloth',12,3,(u,v)=>[d*194*u*(1-v),-161,7+266*v])
  patch(tent,0xdaa452,'cloth',12,6,(u,v)=>[d*(194-93*u)*(1-v),166-7*sin(17*u)*sin(v*4),7+266*v])
  block(tent,d*118,0,66,141,328,131,5)
  rod(tent,cream,[d*146,144,71],[d*249,212,4],2,'cloth')
  rod(tent,dark,[d*249,212,0],[d*251,212,31],4,'wood')
  rod(tent,cedar,[0,d*176,1],[0,d*161,304],5,'wood')
 }
 block(tent,0,0,6,381,326,12,3)
 block(tent,0,0,174,159,326,143,5)
 rod(tent,honey,[0,-181,274],[0,181,274],4.2,'cloth')
 const R=global(table,0,62,376),J=global(tent,0,133,95)
 lamps.push([R.x,R.y,R.z,0xffdc80,32142,481],[J.x,J.y,J.z,0xffb957,36313,336])
}

