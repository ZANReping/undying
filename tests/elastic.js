// node tests/continuity.cjs --elastic
{
 Object.assign(s,{motion:true,pain:0,detail:true,loose:{},bonds:[],footwear:barePair()})
 const V=THREE.Vector3,T=THREE,{props}=a.ward
 const points=makeTouchPoints(T,a.model,a.patient,a.loose,a.ward)
 const bonds=makeBonds(T,a.model,a.patient,a.loose,props,points)
 function knob(key,x,y,z){
  const g=new T.Group()
  g.position.set(x,y,z)
  const p=props.add(key,key,g,{kind:'rod',mass:.45,shapes:[{size:[6,6,6],capsule:true}]})
  props.fixed(p,true)
  return p
 }
 const q=p=>({item:p,world:new V(p.pos.x,-p.pos.y,p.pos.z+3)})
 const left=knob('anchor-a',160,791,40),right=knob('anchor-b',230,791,40)
 const pin=knob('deflector',195,791,68)
 for(const p of [left,right])bonds.put(13,q(p),{strength:75,color:'#a43517'})
 bonds.pose(false)
 const row=bonds.pins[0],g=row.cable
 assert(row.active&&g.spans.length>=48&&g.arc>140)
 const attr=row.mesh.geometry.attributes.position
 const check=()=>{
  bonds.step();bonds.pose(false)
  assert(attr.array.every(Number.isFinite))
  assert(g.spans.every(v=>v.r>.24&&v.l2<25&&v.l2>.00001))
 }
 for(let i=0;i<24;i++)check()
 const initial=g.peak,arc=g.arc
 // Press a real rigid body through the straight span in sub-radius
 // increments. End distances remain fixed throughout the collision.
 let contacts=0,max=0,min=Infinity
 for(let i=0;i<52;i++){
  pin.pos.z=50-i*.13;props.sync(pin)
  check()
  contacts+=g.contacts;max=Math.max(max,g.peak)
  for(const v of g.spans){
   const a=v.a,b=v.b,m=clamp(((pin.pos.x-a.x)*v.x+(pin.pos.y-a.y)*v.y+(pin.pos.z-a.z)*v.z)/v.l2,0,1)
   min=Math.min(min,pin.pos.distanceTo(new V().lerpVectors(a,b,m))-v.r-3)
  }
 }
 console.log('press',initial,max,contacts,min,g.arc-arc,g.length)
 assert(contacts>10&&max>1.3&&min>-.27)
 assert(g.arc>arc+.11)
 pin.fixed=false;pin.sleep=false;pin.velocity.setScalar(0);check()
 assert(pin.velocity.z>0,'no counterforce')
 props.fixed(pin,true);pin.pos.z=63;props.sync(pin)
 for(let j=0;j<85;j++)check()
 assert(g.peak<.52,'failed to relax '+g.peak)
 const rendered=attr.array.slice()
 for(let i=0;i<12;i++)bonds.pose(false)
 assert(rendered.every((v,i)=>Math.abs(v-attr.array[i])<.0001),'display refresh advanced physics')
 const original=g.arc
 right.pos.x=180;props.sync(right)
 for(let j=0;j<8;j++)check()
 assert(g.arc<original*.49)
 const save=JSON.parse(JSON.stringify(s.bonds));s.bonds=save
 bonds.pose(false)
 assert(bonds.pins.length===1&&bonds.pins[0].cable.arc<original*.49)
 assert(bonds.undo(13)&&!bonds.pins.length&&!s.bonds.length)
 for(const p of [left,right,pin])props.remove(p)
 console.log('OK contact, deflection, recoil, arc-length retessellation, reload and undo')
}
