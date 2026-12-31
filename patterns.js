// Continuous sections from the gluteal fold to the femoral condyles.
// Entries are lateral and sagittal radii, then lateral/depth offsets
// in bone space. Both the garment and the scan use these coordinates.
const thighRows=[
 [278,24.51,25.25,0,0],[290,23.88,24.68,.08,.06],
 [302,23.08,23.94,.20,.08],[314,22.04,23.07,.35,.08],
 [326,20.93,22.03,.51,.08],[338,19.79,20.99,.54,.03],
 [350,18.55,19.92,.41,-.05],[362,17.29,18.76,.20,-.17],
 [372,16.28,17.71,.04,-.19],[382,15.46,16.79,-.14,-.18],
 [392,14.85,16.41,-.24,.09]]
function thighSection(y){
 let j=1
 while(j<thighRows.length-1&&y>thighRows[j][0])j++
 const a=thighRows[j-1],b=thighRows[j],h=b[0]-a[0],t=clamp((y-a[0])/h,0,1)
 const p=thighRows[Math.max(0,j-2)],q=thighRows[Math.min(thighRows.length-1,j+1)]
 const curve=k=>lerp(a[k],b[k],t*t*(3-2*t))+h*t*(1-t)*(
  (1-t)*(b[k]-p[k])/(b[0]-p[0])-t*(q[k]-a[k])/(q[0]-a[0]))
 return [curve(1),curve(2),curve(3),curve(4)]
}
// Sew the alternate outfits directly into the original skin. The front,
// back and gussets below are charts on ONE indexed surface. Their border
// vertices are shared. The final five rows reuse indices from the scan.
// Pattern coordinates are in the same table units as the rig.
function makePatterns(scan){
 const {n:base,src:source,tris,region:old}=scan
 const PI=Math.PI,{sin,cos,abs,sqrt}=Math
 const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
 const threshold=[98,176,176,0,0,324,324]
 const keep=new Uint8Array(base)
 const representative=new Int32Array(base),seams=new Map()
 const saved=[],border=new Map()
 for(let i=0;i<base;i++){
  const id=old[i],y=source[8*i+1],h=threshold[id]
  if(id===3||(id===0?y>=h:y<h))continue
  keep[i]=1;representative[i]=i
  if(abs(y-h)>18)continue
  const key=id+'/'+source[8*i]+'/'+y+'/'+source[8*i+2]
  if(seams.has(key))representative[i]=seams.get(key)
  else seams.set(key,i)
 }
 function use(a,b,c){
  if(!(keep[a]&&keep[b]&&keep[c]))return
  saved.push(a,b,c)
  const id=old[a],h=threshold[id]
  if(abs(source[8*a+1]-h)>14&&abs(source[8*b+1]-h)>14&&abs(source[8*c+1]-h)>14)return
  // Count edges in the whole retained band, keeping only those touching
  // the new seam. The opposite side of the band is not a physical seam.
  const q=[representative[a],representative[b],representative[c]]
  for(let i=0;i<3;i++){
   const a=q[i],b=q[(i+1)%3]
   if(abs(source[8*a+1]-h)>12||abs(source[8*b+1]-h)>12||a===b)continue
   const k=Math.min(a,b)*base+Math.max(a,b)
   const edge=border.get(k)
   if(!edge)border.set(k,{a,b,count:1})
   else edge.count++
  }
 }
 for(const f of [tris,scan.patches])for(let j=0;j<f.length;j+=3){
  const a=f[j],id=old[a]
  if(f!==tris&&(id===1||id===2)&&source[a*8+1]>300)continue
  use(a,f[j+2],f[j+1])
 }
 const adj=new Map(),rim={}
 for(const e of border.values())if(e.count===1){
  for(const [a,b] of [[e.a,e.b],[e.b,e.a]]){
   if(!adj.has(a))adj.set(a,[])
   adj.get(a).push(b)
  }
 }
 const visited=new Set()
 for(const start of adj.keys()){
  if(visited.has(start))continue
  const loop=[]
  let i=start
  while(i!=null&&!visited.has(i)){
   visited.add(i);loop.push(i)
   i=adj.get(i).find(n=>!visited.has(n))
  }
  const id=old[start]
  if(!rim[id]||rim[id].length<loop.length)rim[id]=loop
 }
 const rows=[],index=[]
 function vertex(id,x,y,z,anchor=1,shift=0){
  const i=rows.length
  rows.push({id,x,y,z,anchor,shift})
  return base+i
 }
 function pt(i){
  if(i>=base)return rows[i-base]
  const j=i*8,id=old[i]
  // Approximate only for ordering the zipper. The vertex itself is the
  // original point, including its current pressure and pose.
  return {x:source[j]-(id>0&&id<3?side(id)*.35:0),y:source[j+1],
    z:source[j+2]+(id===0?15:id<3?-9:-5)}
 }
 function orient(a){
  let s=0
  for(let j=0;j<a.length;j++){
   const p=pt(a[j]),q=pt(a[(j+1)%a.length])
   s+=p.z*q.x-p.x*q.z
  }
  return s<0?[a[0],...a.slice(1).reverse()]:a
 }
 const list=(n,f)=>Array.from({length:n},(_,i)=>f(i/n,i))
 const neckPhase=new Map()
 function joinNeck(a,b){
  // The neck scan doubles back at the collar tips. A perimeter
  // parameter makes the whole radial seam spiral at those folds.
  // Redistribute the small backtracks without changing edge order.
  const tau=2*PI,n=a.length,m=b.length
  const theta=a.map(i=>Math.atan2(source[8*i],source[8*i+2]+5.5))
  for(let j=1;j<n;j++)theta[j]=theta[j-1]+wrap(theta[j]-theta[j-1])
  for(let pass=0;pass<18;pass++){
   for(let i=0;i<n;i++){
    const k=(i+1)%n,d=theta[k]+(k===0?tau:0)-theta[i]
    if(d<.049){const h=.5*(.049-d);theta[k]+=h;theta[i]-=h}
   }
  }
  a.forEach((i,j)=>neckPhase.set(i,theta[j]))
  const phase=i=>pt(i).neckAngle
  let best=Infinity,offset=0
  for(let j=0;j<m;j++){
   const h=abs(wrap(phase(b[j])-theta[0]))
   if(h<best){offset=j;best=h}
  }
  b=b.slice(offset).concat(b.slice(0,offset))
  const A=[...theta,theta[0]+tau],B=[theta[0]+wrap(phase(b[0])-theta[0])]
  for(let j=1;j<m;j++)B.push(B[j-1]+wrap(phase(b[j])-B[j-1]))
  B.push(B[0]+tau)
  for(let j=0,k=0;j<n||k<m;){
   // Compare prospective diagonals instead of joining every dense
   // point to the previous coarse point.
   if(k===m||j<n&&A[j+1]+A[j]<=B[k]+B[k+1]){
    index.push(a[j%n],a[(j+1)%n],b[k%m]);j++
   }else{
    index.push(a[j%n],b[(k+1)%m],b[k%m]);k++
   }
  }
 }
 function row(a,b,align=false){
  const neck=a===rim[0]
  // Advance the two contours together in arc length. This also handles
  // irregular scan boundaries without duplicating their UV seams.
  a=orient(a);b=orient(b)
  if(neck){joinNeck(a,b);return b}
  const n=a.length,m=b.length
  if(n===m&&!align){
   for(let j=0;j<n;j++){
    const k=(j+1)%n
    index.push(a[j],a[k],b[j],b[j],a[k],b[k])
   }
   return b
  }
  let offset=0,best=Infinity
  const p=pt(a[0])
  for(let j=0;j<m;j++){
   const q=pt(b[j]),d=(q.x-p.x)**2+(q.z-p.z)**2
   if(d<best){best=d;offset=j}
  }
  b=b.slice(offset).concat(b.slice(0,offset))
  function arc(ids){
   const s=[0]
   for(let i=0;i<ids.length;i++){
    const p=pt(ids[i]),q=pt(ids[(i+1)%ids.length])
    s.push(s[i]+Math.hypot(q.x-p.x,q.z-p.z))
   }
   return s.map(t=>t/s[ids.length])
  }
  const A=arc(a),B=arc(b)
  for(let j=0,k=0;j<n||k<m;){
   if(k===m||j<n&&A[j+1]<=B[k+1]){
    index.push(a[j%n],a[(j+1)%n],b[k%m]);j++
   }else{
    index.push(a[j%n],b[(k+1)%m],b[k%m]);k++
   }
  }
  return b
 }
 // Nonuniform, C1 cubic profiles through measured widths and depths.
 function profile(table,y){
  let i=1
  while(i<table.length-1&&table[i][0]<y)i++
  const a=table[Math.max(0,i-2)],b=table[i-1],c=table[i],d=table[Math.min(i+1,table.length-1)]
  const dy=c[0]-b[0],t=clamp((y-b[0])/dy,0,1),h=t*(1-t)
  return b.slice(1).map((q,j)=>{
   const k=j+1,l=(c[k]-a[k])/(c[0]-a[0]),r=(d[k]-b[k])/(d[0]-b[0])
   return lerp(q,c[k],t*t*(3-2*t))+h*dy*lerp(l,-r,t)
  })
 }
 const H=1.157,h=.915,ax=44.26,az=-2.72,ar=10.84,ad=14.95
 const width=(ax-ar*sin(h))/sin(H),depth=ad*cos(h)/cos(H)
 const trunk=[
  [133,width,depth,az],[139,36.3,22.9,1.29],[148,36.05,23.8,3.28],
  [157,34.7,22.94,3.13],[170,32.52,20.8,2.06],[182,30.66,18.82,1.],
  [194,29.69,18.6,.54],[205,30.78,19.41,.45],[218,34.9,21.06,.39],
  [234,41.65,23.45,.15],[249,45.32,25,-.69],[260,47.8,25.72,-1.34],[270,49.2,26.25,-2.25]]
 // The outer contour keeps a positive slope to the widest part
 // of the deltoid. Use the arm axis itself for the shoulder target.
 const yoke=[
  [105,12.26,12,6.06],[107.5,13.15,12.69,5.2],[110.3,18.7,13.6,3.71],
  [113.5,29.6,15.1,1.94],[116,37.74,16.64,.73],[118.25,44.16,17.91,-.1],
  [121,49.16,19.6,-.71],[124,52.46,20.98,-1.46],
  [128,53.96,21.98,-2.09],[133,ax+ar,depth,az]]
 const humerus=[
  [133,ax,ar,ad,az],[137,44.64,10.86,14.78,-3.94],
  [142,45.03,10.72,14.32,-5.62],[149,45.51,10.29,13.32,-7.60],
  [156,46.06,9.9,12.08,-8.86],[162,46.21,9.34,11.54,-9.51],
  [166,46.45,9.28,11.16,-9.92],[171,47.11,9.39,11.02,-10.38]]
 // Split the yoke into the chest and both armholes at the underarm.
 // Spend the new rings on the front, where the clavicles, curved
 // panels, navel and moving material edges need the extra resolution.
 const frontN=80,backN=50,shoulderN=40,bridgeN=12
 const chestR=[],chestA=[],arms={}
 const upper=[],angles=[]
 const armholes={collar:[],sides:[chestR],arms,frontN,backN,shoulderN,bridgeN}
 const add=(ring,theta,index)=>{ring.push(index);if(theta!=null)angles.push(theta)}
 const span=(a,b,n,f)=>{for(let j=0;j<n;j++)f(lerp(a,b,j/n),j)}
 for(const d of [1,-1]){
  const a=d===1?0:PI,chestN=d===1?frontN:backN
  span(a-H,a+H,chestN,(v,j)=>{
   const id=j===0?(d===1?1:2):3
   const k=vertex(id,width*sin(v),133,az+depth*cos(v),0)
   add(upper,a-.892+1.784*j/chestN,k);chestR.push(k);chestA.push(v)
  })
  const id=d>0?2:1,ring=[],theta=[]
  // Work from front to back on the right, back to front on the left.
  span(-h,PI+h,shoulderN,(v,j)=>{
   const phi=d>0?v:PI-v
   const k=vertex(id,d*(ax+ar*sin(phi)),133,az+ad*cos(phi),0)
   add(upper,a+.892+(PI-1.784)*j/shoulderN,k)
   ring.push(k);theta.push(phi)
   if(!j){chestR.push(k);chestA.push(a+H)}
  })
  // Shared vertices run in the reverse direction in the sleeve opening.
  const bridge=[]
  for(let j=1;j<bridgeN;j++){
   const t=j/bridgeN,v=a+H+t*(PI-2*H)
   const k=vertex(id,width*sin(v),133,az+depth*cos(v),0)
   bridge.push(k);chestR.push(k);chestA.push(v)
  }
  arms[id]={ring,theta,bridge,d}
 }
 for(const id of [1,2]){
  const {ring,theta,bridge,d}=arms[id]
  ring.push(upper[id===2?frontN+shoulderN:0],...bridge.slice().reverse())
  span(PI+h,PI*2-h,bridgeN,v=>theta.push(d===1?v:PI-v))
 }
 // The shoulder-to-neck surface narrows into the actual neck of the GLB.
 let prev=rim[0]
 for(const y of [105.1,106,107,108.2,109.5,110.5,111.5,112.4,113.25,114.15,115,116,117,118,119,120,121,122,123,124,125,126,127,128,129.5,131,132]){
  const [w,r,z]=profile(yoke,y),f=smooth(111,132,y)
  const ring=angles.map((v,i)=>{
   const q=pt(upper[i]),x=w*sin(v)
   const apex=smooth(28,42,abs(q.x))*smooth(112,124,y)
   // Upper arm head is rounded in depth even before the armpit
   // divides into two surfaces. Do not pinch it to an ellipse.
   const cap=(q.z-az)*lerp(r/depth,1,apex*.65)
   const j=vertex(3,lerp(x,q.x*(w/(ax+ar)),f),y,z+lerp(r*cos(v),cap,f),0)
   if(y<=113.25)rows[j-base].neckAngle=v
   return j
  })
  if(y>=112.4)armholes.collar.push(ring)
  row(prev,ring);prev=ring
 }
 row(prev,upper)
 prev=chestR
 const courses=[]
 for(let y=134;y<=257;y++){
  courses.push(y)
  if(y>=166&&y<=170||y>=202&&y<=208||y>=217&&y<=221||y>=230&&y<=233)courses.push(y+.5)
 }
 for(const y of courses){
  const [w,r,z]=profile(trunk,y)
  const ring=chestA.map(v=>{
   // Concentrate the front samples on the navel. Reuse the existing
   // rings and shared index order (including the distance mesh).
   if(y<195||y>215||Math.abs(v)>.45)return vertex(3,w*sin(v),y,z+r*cos(v),0)
   const dy=y-205.28,dx=w*sin(v)
   const density=Math.exp(-((dx/6.32)**2+(dy/5.7)**2))*smooth(10,7,Math.abs(dy))*smooth(.45,.34,Math.abs(v))
   const phi=v*(1-.69*density),h=y-.334*dy*density
   const [wide,depth,center]=profile(trunk,h)
   return vertex(3,wide*sin(phi),h,center+depth*cos(phi),0)
  })
  // High elevation draws the underarm farther down the lateral
  // rib cage than the return used by a lowered upper arm.
  if(y===154)armholes.shortReturn=armholes.sides.length
  if(y<=165)armholes.sides.push(ring)
  row(prev,ring);prev=ring
 }
 // Upper arms transition to the exact scanned circumference just above
 // the elbow. Bond strength fades from the torso frame to the bone frame.
 for(const id of [1,2]){
  const {ring,theta,d}=arms[id]
  let prev=ring
  const bands=arms[id].bands=[ring]
  for(let j=1;j<=36;j++){
   const y=133+j
   const [x,w,r,z]=profile(humerus,y)
   const q=theta.map((v,i)=>{
    const seam=pt(ring[i])
    // Only the short shared strip under the arm needs to unfold.
    // The outside already meets at exactly the same position.
    const f=i<shoulderN?1:smooth(132,143,y)
    const px=lerp(seam.x,d*(x+w*sin(v)),f)
    const pz=lerp(seam.z,z+r*cos(v),f)
    return vertex(id,px,y,pz,smooth(132,149,y))
   })
   bands.push(q)
   row(prev,q);prev=q
  }
  row(prev,rim[id],true)
 }
 // The two openings share a single, rounded saddle. Its transverse
 // tangent is horizontal along the centre seam. Starting both thighs
 // straight down here would press their first faces back to back.
 const outerN=70,insideN=22,seat=[],legs={},bridge=[]
 const belt=268.55,dome=1.55,bias=.35,pivot=-2.4,sweep=24.7
 for(const d of [1,-1]){
  const arc=[]
  span(0,PI,outerN,v=>{
   const f=d*cos(v),u=sin(v)
   const k=vertex(3,d*49.22*u,belt+dome*f**4-bias*f,pivot+f*(sweep+8.2*u*u),0)
   arc.push(k);seat.push(k)
  })
  legs[d>0?6:5]={arc,d}
 }
 for(let i=1;i<insideN;i++){
  const v=PI*i/insideN
  // A longer roll into the front and back keeps the cloth from
  // folding into a narrow vertical groove between the two openings.
  const c=cos(v),arc=9.92*sin(v)*(1+.23*c*c)
  bridge.push(vertex(3,0,belt+dome-bias*c+arc,pivot+sweep*c,0))
 }
 for(let j=1;j<11;j++){
  const u=j/11,t=smooth(0,1,u),y=lerp(257,belt,u)
  const [w,r,z]=profile(trunk,y)
  const ring=seat.map((idx,i)=>{
   const p=pt(idx),a=PI*i/outerN
   return vertex(3,lerp(w*sin(a),p.x,t),y+(p.y-belt)*t,lerp(z+r*cos(a),p.z,t),0)
  })
  row(prev,ring,j===1);prev=ring
 }
 row(prev,seat)
 // At the two ends of the saddle the outgoing direction turns through
 // the diagonal, then follows the outside of the leg. Match the last
 // course to the measured thigh, including its slope in all three axes.
 const legPoint=(d,v,y)=>{
  const [rx,rz,ox,oz]=thighSection(y)
  return [d*(26-4*(y-278)/114+ox+rx*sin(v)),-3-11*(y-278)/114+oz+rz*cos(v)]
 }
 // Keep the shared row in depth order, including its two end points.
 // The two leg loops wind in opposite directions along this row.
 const saddle=[seat[outerN],...bridge.slice().reverse(),seat[0]],inseams=[]
 for(const id of [5,6]){
  const {arc,d}=legs[id]
  arc.push(seat[id===6?outerN:0],...(d===1?bridge.slice().reverse():bridge))
  const strips=arc.slice(outerN+1).map((root,i)=>({
   root,side:d,u:d*(2*(i+1)/insideN-1),indices:[]
  }))
  inseams.push(...strips)
  const directions=arc.map((idx,i)=>{
   const a=i<outerN?lerp(-.943,PI+.943,i/outerN):lerp(PI+.943,2*PI-.943,(i-outerN)/insideN)
   const v=d>0?a:PI-a,p=pt(idx)
   const [x,z]=legPoint(d,v,294),[x1,z1]=legPoint(d,v,295)
   const w=abs(p.x),outer=i<=outerN,ramp=smooth(0,17,w)
   // Let the opening tangent turn over several columns on the shared
   // arc. A hard switch to zero at its first vertex makes two strips
   // converge halfway down the cubic, leaving a nearly flat triangle.
   const inset=Math.min(i-outerN,outerN+insideN-i)
   const corner=outer?1-ramp:1-smooth(0,insideN*.38,inset)
   const open=(outer?24.2*ramp:0)+6.5*corner
   const across=outer?lerp(10.6,2.7*smooth(19,50,w),ramp):10.6+1.26*sin(PI*(i-outerN)/insideN)
   const roll=-(p.z-pivot)*.04*corner
   return {p,v,x,z,dx:23*(x1-x),dz:23*(z1-z),open,across,roll}
  })
  let prev=arc
  // Retain the course order so the medial skin can follow this femur
  // through a wide swing without sampling the opposite leg.
  const bands=legs[id].bands=[arc]
  for(let j=1;j<=45;j++){
   const f=clamp(j/23,0,1),t=smooth(0,1,f)
   const start=f*(1-f)**2,end=f*f*(1-f)
   const ring=directions.map(({p,v,x,z,dx,dz,open,across,roll})=>{
    if(j>23){
     const y=294+j-23,[x1,z1]=legPoint(d,v,y)
     return vertex(id,x1,y,z1,1,sin(v))
    }
    const px=lerp(p.x,x,t)+start*d*across-end*dx
    const py=lerp(p.y,294,t)+start*open-end*23
    const pz=lerp(p.z,z,t)+start*roll-end*dz
    return vertex(id,px,py,pz,t,sin(v))
   })
   for(let i=0;i<strips.length;i++)strips[i].indices.push(ring[outerN+1+i])
   bands.push(ring)
   row(prev,ring);prev=ring
  }
  row(prev,rim[id],true)
 }
 // Blend the posterior shoulder into the thoracic curve *across*
 // the armhole split. Independent radial charts otherwise put the
 // deepest point of the back exactly on the horizontal seam.
 const scapula=[[109,-9.6],[113,-13.7],[117,-16.69],[121,-18.7],
  [125,-20.12],[129,-20.98],[133,-21.36],[137,-21.52],[141,-21.41],
  [146,-21.17],[153,-20.45],[161,-19.36],[167,-18.76]]
 const backRows=new Map()
 for(const q of rows){
  const {x,y,z}=q
  if(y<=109||y>=166||z>-3||abs(x)>40)continue
  if(!backRows.has(y)){
   const [,radius,centre]=profile(y<=133?yoke:trunk,y)
   backRows.set(y,profile(scapula,y)[0]-(centre-radius))
  }
  const f=smooth(-3,-17,z)*smooth(40,23,abs(x))*smooth(109,116,y)*smooth(166,151,y)
  const dx=(abs(x)-19)/9.2,dy=(y-138)/13
  const blade=.64*Math.exp(-dx*dx-dy*dy)-.34*Math.exp(-x*x/10)
  q.z+=f*(backRows.get(y)-blade)
 }
 // Round the humeral cap into the clavicle above the saddle and shape
 // both sides of the same underarm edge. The first shared edge has
 // identical offsets on the chest and sleeve. The inside of the upper
 // arm gains clearance from the ribs as the two charts separate.
 const fall=n=>Math.exp(-n*n)
 for(const q of rows){
  const {x,y,z,id}=q
  if(y<=110||y>=164||abs(x)<21)continue
  const w=abs(x),d=Math.sign(x)
  const saddle=smooth(25,39,w)*smooth(46,39,w)*fall((z+2.61)/11.43)
  const chest=-2.41*fall((y-133)/4.32)-1.29*fall((y-140)/8.21)
  const sleeve=1.24*fall((y-144)/9.21)
  const release=id===3?0:smooth(133,140,y)
  q.x+=d*saddle*lerp(chest,sleeve,release)
  // Round the shared underarm course so that its two outgoing
  // tangents spread across the saddle before descending the arm.
  if(y>=133){
   const turn=smooth(133,134,y)*fall((y-134)/3.17)*fall((w-36)/4.51)*fall((z+2.8)/9.33)
   q.x+=d*(id===3?-1:1)*.73*turn
   // Keep a complete course on each arm at one material height.
   // The rounded rise belongs to the shape, not to the bind plane.
   if(id<3)q.rise=-.48*turn
   else q.y-=.48*turn
  }
  const across=smooth(25,34,w)*smooth(48,39,w)
  const cap=across*smooth(113,122,y)*smooth(138,125,y)
  if(cap>0){
   const front=smooth(1,7,z),rear=smooth(-7,-12,z)
   const face=11.93-.105*(w-35)-.009*(y-126)**2
   const back=-15.12+.052*(w-35)-.16*(y-125)
   q.z+=cap*(.94*front*(face-z)+.73*rear*(back-z))
  }
  // Ease over the deltoid insertion. The anterior and posterior heads
  // meet the upper arm at different heights and fade into the scan.
  if(id<3){
   const axis=44.26+(y-133)*.087,side=w-axis
   const bulge=fall((y-140.18+.26*side)/12.53)*smooth(133,141,y)
   q.x+=d*.65*bulge*smooth(-2,9,side)
   q.z+=(.65*smooth(-1,6,z)-.21*smooth(-8,-18,z))*bulge
  }
 }
 const end=base+rows.length
 const region=new Uint8Array(end);region.set(old)
 const src=new Float32Array(end*8);src.set(source)
 rows.forEach(({id,x,y,z},j)=>{
  const i=base+j;region[i]=id
  src[8*i]=x;src[8*i+1]=y;src[8*i+2]=z;src[8*i+7]=1
 })
 Object.assign(scan,{region,src,n:end})
 return {rows,rim,armholes,neckPhase,saddle,inseams,legBands:[,,,,,legs[5].bands,legs[6].bands],base,end,keep:new Uint32Array(saved),index:new Uint32Array(index)}
}

// Mix the actual scan with either half of the fitted model. Only a ring
// inside the high waistband is replaced. The complete cravat stays with
// the top and the lining, pleats and skirt constraints stay with the skirt.
// No new vertex IDs are needed, including at texture atlas splits.
function sewWaist(pattern,native,fit,region,rest,bind){
 const out=[],N=pattern.end,seen=new Map(),pair=new Map()
 const upper=fit.blouse
 const key=i=>{
  if(i>=pattern.base)return i
  const k=i*3,s=rest[k]+'/'+rest[k+1]+'/'+rest[k+2]
  if(!seen.has(s))seen.set(s,i)
  return seen.get(s)
 }
 function edge(i,j){
  const u=key(i),v=key(j),k=Math.min(u,v)*N+Math.max(u,v)
  if(!pair.delete(k))pair.set(k,[u,v])
 }
 function append(f,orig){
  for(let j=0;j<f.length;j+=3){
   const a=f[j],b=f[j+1],c=f[j+2],id=region[a]
   const y=bind[3*a+1]+bind[3*b+1]+bind[3*c+1]
   let top=id<3
   if(id===3){
    if(orig){
     const tie=y<3*211&&rest[3*a+2]+rest[3*b+2]+rest[3*c+2]>3*32
     top=y<3*fit.waist||tie
    }else top=y<3*(upper?197.95:189.1)
   }
   if(top!==(orig?upper:!upper))continue
   out.push(a,b,c)
   if(id!==3||y<3*178||y>3*210)continue
   edge(a,b);edge(b,c);edge(c,a)
  }
 }
 append(native,true);append(pattern.keep,false);append(pattern.index,false)
 const arcs=[new Map(),new Map()]
 for(const [a,b] of pair.values()){
  const y=bind[3*a+1],z=rest[3*a+2]
  if(y<185||y>201||z>32)continue
  const top=(a<pattern.base)===upper
  arcs[top?0:1].set(top?b:a,top?a:b)
 }
 // The native belt has irregular courses. Use a minimum-cost path
 // between its two contours instead of connecting nearest vertices
 // independently, which leaves slivers at the back of the belt.
 function loop(next){
  const start=next.keys().next().value,list=[]
  let i=start
  do{
   if(i==null||list.length>=next.size)throw Error('Invalid waist contour')
   const k=3*i,scan=i<pattern.base
   const x=scan?.964*rest[k]-.78:bind[k]-314.78
   const y=bind[k+1],z=scan?.94*rest[k+2]-4.09+2*footSoft(228,110,y):bind[k+2]-7.09
   list.push({i,x,y,z,angle:Math.atan2(x*.64,z)})
   i=next.get(i)
  }while(i!==start)
  if(list.length!==next.size)throw Error('Multiple waist contours')
  let j=0
  for(let k=1;k<list.length;k++)if(Math.abs(list[k].angle)<Math.abs(list[j].angle))j=k
  return list.slice(j).concat(list.slice(0,j),list[j])
 }
 const A=loop(arcs[0]),B=loop(arcs[1]),n=A.length,m=B.length
 const cost=new Float64Array(n*m).fill(Infinity),step=new Uint8Array(n*m)
 cost[0]=0
 function grade(a,b,c){
  const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z
  const u=c.x-a.x,v=c.y-a.y,w=c.z-a.z
  const area=((y*w-z*v)*a.x*.42+(x*v-y*u)*a.z)/20.5
  return (area<=.002?1e6:0)+.45/Math.max(.002,area)
 }
 for(let i=0;i<n;i++)for(let j=0;j<m;j++){
  const a=A[i],b=B[j],k=i*m+j
  if(!k)continue
  const d=(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2
  const t=i?cost[k-m]+grade(A[i-1],a,b):Infinity
  const l=j?cost[k-1]+grade(B[j-1],a,b):Infinity
  cost[k]=d+Math.min(t,l);step[k]=+(t<l)
 }
 const bridge=out.length
 for(let i=n-1,j=m-1;i||j;){
  if(step[i*m+j]){out.push(A[i-1].i,A[i].i,B[j].i);i--}
  else{out.push(B[j-1].i,A[i].i,B[j].i);j--}
 }
 return {index:Uint32Array.from(out),bridge}
}
