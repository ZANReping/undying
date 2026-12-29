// node tests/continuity.cjs --blouses
// Follow both sleeves through an outfit change while the arms are asleep,
// then check wrist and elbow seams on a bent and inverted rig.
{
 const P=position.array,N=normal.array,B=g.attributes.bindPoint
 const region=a.patient.sections.regionAt,base=a.patient.scanned
 Object.assign(s,{marks:[],loose:{},motion:true,detail:true,pain:0,footwear:barePair()})
 const step=n=>{while(n--)simulate()}
 const cuffs=[]
 for(let i=0;i<base;i++)if((region[i]===1||region[i]===2)&&B.getY(i)>209&&B.getY(i)<242)cuffs.push(i)
 assert(cuffs.length>20)
 let time=2700
 function change(top,bottom='gym',inner='none'){
  s.outfit=layerKey(top,bottom,inner,'none')
  markRevision++
  a.render(time+=60)
  assert(P.every(Number.isFinite)&&N.every(Number.isFinite))
  return Float32Array.from(cuffs.flatMap(i=>[P[i*3],P[i*3+1],P[i*3+2]]))
 }
 function drift(A,C){
  let sum=0
  for(let k=0;k<A.length;k+=3)sum+=Math.hypot(A[k]-C[k],A[k+1]-C[k+1],A[k+2]-C[k+2])
  return sum*3/A.length
 }
 function seam(){
  const F=g.index.array
  let peak=0,count=0
  for(let k=0;k<g.drawRange.count;k++){
   const i=F[k],j=F[k%3===2?k-2:k+1]
   if(region[i]!==1&&region[i]!==2||B.getY(i)<160||B.getY(i)>261)continue
   const h=3*i,l=3*j
   const span=Math.hypot(P[h]-P[l],P[h+1]-P[l+1],P[h+2]-P[l+2])
   peak=Math.max(peak,span)
   count++
  }
  console.log('sleeve edges',s.outfit,count,peak.toFixed(2))
  assert(count>100&&peak<13)
 }
 step(36)
 const normals=()=>Float32Array.from(cuffs.flatMap(i=>[N[i*3],N[i*3+1],N[i*3+2]]))
 const short=change('tee'),shortN=normals(),gray=change('storm'),puff=change('ribbon')
 console.log(cuffs.length,'forearm vertices, mean sleeve ease',drift(short,gray),drift(short,puff))
 assert(drift(short,gray)>1.4&&drift(short,puff)>drift(short,gray)+.6)
 assert(drift(shortN,normals())>.03)
 assert(drift(short,change('tunic'))<.05)
 assert(drift(shortN,normals())<.005)
 assert(drift(gray,change('storm','sailor','sun'))<.05)
 for(const inner of ['tank','blush','sun']){
  change('none','gym',inner)
  assert(panelEdges(17,151,26,3,s.outfit)>0)
  assert.equal(panelEdges(17,194,19,3,s.outfit)>0,inner==='tank')
  assert(panelEdges(48,187,8,1,s.outfit)<0)
  if(inner==='tank')continue
  const hit=(x,y,z=23)=>panelEdges(x,y,z,3,s.outfit)>0
  // Narrow straps connect the two panels on both sides of the
  // shoulder. The lining and back elastic stay continuous.
  for(const sign of [-1,1]){
   for(let y=110;y<=161;y++){
    assert(hit(sign*(20.9+.038*(y-119)),y),inner+' front strap')
    assert(hit(sign*(22.4-11.2*footSoft(110,145,y)),y,-16),inner+' back strap')
   }
   assert(!hit(sign*22.38,121))
   for(let x=13;x<=26;x++)for(let y=146;y<=160;y++)assert(hit(sign*x,y))
   for(let x=0;x<34;x++)for(const z of [-16,0,23])assert(hit(sign*x,162.2,z))
  }
  assert(!hit(0,148)&&!hit(26,151,-16))
  assert.equal(hit(0,155),inner==='blush')
  assert(hit(3,160,-12))
  assert.equal(hit(3,159.4,-12),inner==='sun')
  assert(!hit(3,159,-12))
 }
 const c=rig[2].main,edge=c.edges[0],n=edge.b
 grab={c,edge,n,x:399,y:113,raise:22,k:1,roll:0,startX:n.x,startY:n.y}
 step(64)
 for(const top of ['storm','ribbon']){
  change(top)
  assert(panelEdges(51,239,4,2,s.outfit)>0&&panelEdges(51,265,4,2,s.outfit)<0)
  seam()
 }
 grab=null
 const d=trunk.upper
 d.frame.q.setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI)
 d.z=47;refreshFrame(d)
 for(const id of ids)for(const n of rig[id].main.nodes){
  const z=nodeHeight(id,n)
  n.x=n.px=628-n.x
  n.lift+=d.z-2*z
 }
 for(const top of ['storm','tunic','ribbon','tee']){change(top,'sailor','tank');seam()}
}
