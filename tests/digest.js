// node tests/continuity.cjs --digest
{
 const {ward,waste,patient}=a,{station,props,fixtures}=ward
 s.clinic={recycler:true}
 station.sync()
 const {position:r,bath}=station
 assert(r.rim-r.z>110&&r.level-r.z>80&&r.rim-r.level>19)
 let time=1200
 const wait=n=>{do waste.tick(time+=200);while(--n>0)}
 const place=(p,x=0,y=0)=>{
  p.pos.set(r.x+x,r.y+y,13);props.sync(p);props.wake(p)
  let above=0,deep=0
  for(let j=0;j<107;j++){
   props.tick()
   if(p.z0>r.level)above=Math.max(above,-p.velocity.z)
   if(p.z0<r.level-52)deep=Math.max(deep,-p.velocity.z)
  }
  assert(p.z0<r.z+.3&&p.z0>r.z-3)
  assert(above>4&&deep<3,[above,deep])
  wait(1)
  return waste.pending.get('p-'+p.key)
 }
 const before=bath.bubbles.instanceMatrix.array.slice()
 wait(3)
 assert(!bath.plane.material.depthWrite&&bath.plane.material.transparent)
 assert(!before.every((v,i)=>v===bath.bubbles.instanceMatrix.array[i]))
 assert(bath.bubbles.isInstancedMesh&&bath.bubbles.count>=20)
 const base=bath.liquid.color.clone(),op=bath.liquid.opacity
 assert(op<.64&&!s.bathMix)
 const red=props.items.get('vial2'),blue=props.items.get('vial4')
 const q=place(red,-43,20)
 assert(q&&q.tint.r>q.tint.g*2&&q.tint.r>q.tint.b*2)
 wait(26)
 const half=bath.liquid.color.clone(),opacity=bath.liquid.opacity
 assert(half.r>base.r&&half.g<base.g&&opacity>op+.08)
 assert(bath.stains[0].w>0&&Math.abs(bath.stains[0].x+43)<.5)
 const stamp=q.time
 dialog.open=true;wait(18);dialog.open=false
 assert.equal(q.time,stamp);assert(!s.bathMix)
 props.begin(red,red.pos);wait(1)
 assert.equal(bath.liquid.opacity,op)
 assert(bath.liquid.color.equals(base)&&!s.bathMix)
 props.release()
 place(red,-43,20);wait(63)
 assert(s.bathMix?.length===4&&s.recycled.includes('vial2'))
 assert(bath.liquid.opacity>opacity)
 const fixed=JSON.parse(JSON.stringify(s.bathMix))
 const savedColor=bath.liquid.color.clone()
 const p=place(blue,39,-12);wait(32)
 assert(p.tint.b>p.tint.r*2&&bath.liquid.color.b>savedColor.b)
 const preview=bath.liquid.color.clone()
 assert.deepEqual(s.bathMix,fixed)
 const snapshot=structuredClone(s.dissolving)
 waste.reset()
 s.bathMix=fixed;s.dissolving=snapshot
 const reload=makeDisposal(THREE,ward,patient,a.loose,a.remnants,null,a.field)
 reload.tick(time+=50)
 assert(bath.liquid.color.equals(preview))
 assert(reload.pending.get('p-vial4')?.time===snapshot['p-vial4'])
 for(let j=0;j<36;j++)reload.tick(time+=200)
 const m=s.bathMix
 assert(Math.abs(m[0]-(q.tint.r+p.tint.r)*.5)<1e-5&&Math.abs(m[2]-(q.tint.b+p.tint.b)*.5)<1e-5)
 assert(m[3]>fixed[3]&&bath.liquid.opacity>.90)
 fixtures.move(station.cart,738,710)
 reload.tick(time+=27)
 assert(bath.tilt.length()>.002&&bath.tilt.length()<=.073)
 for(let j=0;j<100;j++)reload.tick(time+=31)
 assert(bath.tilt.length()<.001&&bath.bubbles.instanceMatrix.array.every(Number.isFinite))
 assert.deepEqual(s.bathMix,m)
 console.log('OK physical depth, drag, bubbles, slosh, interrupted load, pause, pigment preview, two-color reload and permanent mixing',
  [op,opacity,bath.liquid.opacity].map(v=>v.toFixed(3)))
 const fixedMix=makeBathMix(THREE)
 for(let i=0;i<102;i++){
  fixedMix.reset();fixedMix.add(i===101?p:q);fixedMix.commit()
 }
 assert(s.bathMix[3]<=4.2&&s.bathMix[2]>q.tint.b&&s.bathMix.every(Number.isFinite))
 s.bathMix=[null,1,0,NaN];fixedMix.reset();assert(!fixedMix.load)
 // Use actual knit dyes and geometric vertex colors.
 const knit=knitMaterial(THREE,'slouch',0,footStyle({sock:'slouch'}))
 const block=new THREE.BoxGeometry(3,4,6)
 const value=(m,geo=block)=>{
  const input={subject:{mass:1},kind:'prop',meshes:[{mesh:new THREE.Mesh(geo,m),m}]}
  bathTint(THREE,input,patient)
  return input.tint
 }
 assert.equal(value(knit).getHex(),0xf3f5fb)
 knit.userData.fitSock(0,{sockTone:2})
 assert.equal(value(knit).getHex(),sockYarn('slouch',2))
 const colors=new Float32Array(block.attributes.position.count*3)
 for(let i=0;i<colors.length;i+=3)colors[i+2]=.7
 block.setAttribute('color',new THREE.BufferAttribute(colors,3))
 const custom=value(new THREE.MeshPhongMaterial({vertexColors:true}))
 assert(custom.b>.69&&!custom.r&&!custom.g)
 console.log('OK bounded history and per-mesh yarn/vertex pigment')
}
