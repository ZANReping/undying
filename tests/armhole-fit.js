// node tests/continuity.cjs --armhole-fit [--sweep]
// Measure the visible edge in the final indexed mesh. Holding the rib cage
// still separates armhole strain from changes in breathing and gravity.
{
 const V=THREE.Vector3,d=trunk.upper,P=position.array,R=rest.array,deg=Math.PI/180
 const {sides,arms}=a.patient.pattern.armholes
 const configurations=['none.none.blush.petal','none.none.sun.lemon','underwear','none.none.tank.biker']
 const sweep=process.argv.includes('--sweep')
 let time=2000
 Object.assign(s,{outfit:configurations[0],motion:false,physicsSleep:false,marks:[],loose:{},
  footwear:barePair(),pain:0,health:100,mind:100,softness:100,detail:true})
 avatar=a;simulation.webBudget=18
 resetCarrier();rebuildRig(true)
 for(let i=0;i<18;i++)simulate()
 d.z=180
 function align(id,lift,reach,spin){
  const c=rig[id].main,root=c.nodes[0],at=new V()
  const front=reach*deg,t=lift*deg
  const dir=bodyVector(new V(),d,side(id)*Math.sin(t)*Math.cos(front),Math.cos(t)*Math.cos(front),Math.sin(front),false,128)
  c.overhang=true;c.resting=false;c.roll=spin
  // Anchor a second time with the actual upper-arm direction. This
  // includes clavicle elevation and the gliding scapula on both sides.
  for(let pass=0;pass<3;pass++){
   anchorRoot(c,root,d)
   at.set(root.x,root.y,nodeHeight(id,root))
   for(const {b,len} of c.edges){
    at.addScaledVector(dir,len)
    b.x=b.px=at.x;b.y=b.py=at.y
    b.lift=b.prevLift=at.z-bindHeight(id,b);b.liftV=b.vz=b.z=0
   }
  }
 }
 function pose(left,right,reach=0,spin=0){
  align(1,left,reach,-spin)
  align(2,right,reach,spin)
  contactBounds();restIsland.asleep=false;a.render(time+=60)
 }
 // Estimate the motion of the piping from the material points on
 // both sides of it. Separately check transverse strain in the panel.
 const length=(field,i,j)=>Math.hypot(field[i]-field[j],field[i+1]-field[j+1],field[i+2]-field[j+2])
 for(const outfit of configurations){
  let slide=0,drift=0,peak=0,returnError=0,checked=0,opening=Infinity
  for(const cup of sweep?cupSizes:['C']){
   s.outfit=outfit;s.cup=cup;bodyTissue.resize()
   pose(10,10)
   const neutral=P.slice(),rim=[],edges=[]
   for(const course of sides.slice(1)){
    for(let i=0;i<course.length;i++){
     const k=3*course[i],x=R[k],y=R[k+1],z=R[k+2]
     if(Math.abs(x)<19)continue
     const edge=panelEdges(x,y,z,3,outfit)
     if(Math.abs(edge)<.65)rim.push(k)
     const l=3*course[(i+1)%course.length]
     if(edge>=0&&panelEdges(R[l],R[l+1],R[l+2],3,outfit)>=0)
      edges.push(k,l,length(neutral,k,l))
    }
   }
   assert(rim.length>40&&edges.length>900)
   function measure(left,right,reach=0,roll=0){
    pose(left,right,reach,roll)
    checked++
    for(const k of rim){
     slide=Math.max(slide,Math.abs(neutral[k+1]-P[k+1]))
     if((R[k]<0?left:right)===10){
      drift=Math.max(drift,Math.hypot(P[k]-neutral[k],P[k+1]-neutral[k+1],P[k+2]-neutral[k+2]))
     }
    }
    for(let i=0;i<edges.length;i+=3)peak=Math.max(peak,length(P,edges[i],edges[i+1])/edges[i+2])
    if(left===180&&right===180&&!reach)for(const id of [1,2]){
     const bridge=arms[id].bridge,k=3*bridge[bridge.length>>1]
     opening=Math.min(opening,neutral[k+1]-P[k+1])
    }
   }
   for(const angle of [45,90,115,130,145,160,175,180]){
    measure(angle,10);measure(10,angle);measure(angle,angle)
   }
   for(const reach of [-26,18,44])for(const roll of [-1.2,1.2])measure(165,155,reach,roll)
   // A change while held must never reuse a different cut's support
   // map, nor retain an offset when the original garment is restored.
   s.outfit=outfit===configurations[0]?'underwear':configurations[0]
   pose(174,171);s.outfit=outfit;measure(180,180)
   pose(10,10)
   for(const k of rim)for(let j=k;j<k+3;j++)returnError=Math.max(returnError,Math.abs(P[j]-neutral[j]))
  }
  console.log(outfit,{checked,slide,drift,peak,returnError,opening})
  assert(slide<2.5&&peak<1.75,'edge stretched out of the chest panel')
  assert(drift<.02&&returnError<.01,'unloaded side moved or failed to return')
  assert(opening>15,'axilla stopped opening with the raised arm')
 }
}
