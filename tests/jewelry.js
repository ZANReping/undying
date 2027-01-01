// node tests/continuity.cjs --jewelry
// Render the actual fitted scan, including the articulated finger tracks.
{
 avatar=a
 Object.assign(s,{health:300,mind:100,pain:0,outfit:'gym',motion:true,marks:[],softness:100,roomHidden:{}})
 readHeadwear();readCloset();readSalon();readLacquer();readDressing()
 resetCarrier();rebuildRig(true)
 const jewelry=a.patient.jewels,T=THREE,keys=Object.keys(jewelSlots)
 const render=(ticks=2)=>{
  for(let j=0;j<ticks;j++)simulate(true)
  a.render(time+=40)
 }
 let time=1600,minimum=25
 render(10)
 assert(!jewelry.root.visible&&!jewelry.moving)
 const cinch=g.attributes.cinch.array
 function verify(){
  assert.equal(jewelry.worn.size,keys.length)
  for(const [key,row] of jewelry.worn){
   const count=row.contact.hits
   minimum=Math.min(minimum,count)
   assert(row.group.visible&&count>=12,key+' missed section '+count)
   const {center,basis}=jewelry.focus(key)
   assert(center.distanceTo(row.group.position)<.001&&Math.abs(basis.length()-1)<1e-5)
   assert(row.surface.every(v=>Number.isFinite(v)&&v>0))
   if(row.links){
    assert(row.links.instanceMatrix.array.every(Number.isFinite))
    assert(row.arc.at(-1)>4)
   }else{
    const A=row.geo.attributes
    for(const name of ['position','normal','color'])assert(A[name].array.every(Number.isFinite))
   }
   if(row.tip){
    assert(Math.abs(row.tip.distanceTo(row.prev)-row.def.swing)<.0001)
    assert(row.stem.instanceMatrix.array.every(Number.isFinite))
   }
  }
 }
 for(let variant=0;variant<4;variant++){
  for(const [key,slot] of Object.entries(jewelSlots)){
   const options=Object.keys(jewelStyles).filter(k=>jewelStyles[k].kind===slot.kind)
   s.jewels[key]=jewelValue(options[variant])
  }
  render(4);verify()
  for(const height of [0,100]){
   for(const v of Object.values(s.jewels))v.height=height
   render();verify()
  }
 }
 // Only the skin under one band should change. Removing it restores
 // the exact pre-contact attributes, with no cumulative squeezing.
 const config=jewelValue('garter',{height:58,pressure:96})
 s.jewels={thigh5:config}
 render()
 const band=jewelry.worn.get('thigh5'),pressed=position.array.slice()
 assert(band.contact.count>20)
 assert(cinch.some(x=>x!==0))
 assert(jewelry.restore()&&!jewelry.restore())
 const clean=position.array.slice(),normals=normal.array.slice()
 assert(!cinch.some(x=>x!==0))
 let max=0
 for(let j=0;j<clean.length;j+=3){
  const delta=Math.hypot(pressed[j]-clean[j],pressed[j+1]-clean[j+1],pressed[j+2]-clean[j+2])
  if(delta){
   assert.equal(a.patient.sections.regionAt[j/3],5,'pressure crossed to another limb')
   max=Math.max(max,delta)
  }
 }
 assert(max>.2&&max<5,'invalid compression '+max)
 for(let j=0;j<6;j++){
  jewelry.pose(time+=16,false)
  assert(jewelry.restore())
 }
 assert(position.array.every((v,j)=>v===clean[j]))
 assert(normal.array.every((v,j)=>v===normals[j]))
 config.pressure=0;render()
 assert(!jewelry.restore()&&!cinch.some(x=>x!==0))
 // Move the anchor beneath a hanging pendant. Its length stays
 // constrained and its motion decays under a stationary support.
 s.jewels={neck0:jewelValue('pendant'),wrist1:jewelValue('bracelet')}
 render(6)
 const chain=jewelry.worn.get('neck0')
 const start=chain.tip.clone()
 const n=spine.neck
 n.x+=5
 jewelry.pose(time+=16,false)
 n.x-=5
 assert(chain.tip.distanceTo(start)>.01&&jewelry.moving)
 for(let j=0;j<132;j++)jewelry.pose(time+=25,false)
 assert(chain.velocity.length()<1&&!jewelry.moving,'pendant never settled '+chain.velocity.length())
 s.jewels={}
 render()
 assert(!jewelry.worn.size&&!jewelry.root.children.length&&!jewelry.root.visible&&!jewelry.moving)
 const mat=a.patient.mesh.material
 let ref
 for(const color of ['','#c08a6b','#50332e','']){
  s.skinTone=color
  render()
  const shader={uniforms:{},vertexShader:T.ShaderLib.phong.vertexShader,fragmentShader:T.ShaderLib.phong.fragmentShader}
  mat.onBeforeCompile(shader,{})
  // Facial movement rebuilds strips of skin from the neutral atlas.
  // Verify the compiled material passes the same gain to both strips.
  const fragment=shader.fragmentShader
  for(const region of ['ocular','oralSurface'])
   assert(fragment.includes(region+'(raw.xy,albedo,skinGain,wet)'))
  assert(fragment.includes('skin*skinGain,max(restore,recover)'))
  const oral=fragment.slice(fragment.indexOf('vec3 oralSurface('),fragment.indexOf('skin=innerContact(skin,p,oralHit'))
  assert.match(oral,/vec3 skin=skinAt\(p\);[\s\S]*pinchCorner[\s\S]*skin\*=skinGain;[\s\S]*vec3 cavity=/)
  assert.equal(oral.match(/\bskinGain\b/g).length,2,'one parameter and one use of the gain')
  const tint=shader.uniforms.skinTint
  if(!ref)ref=tint
  assert.equal(ref,tint)
  assert.equal(tint.value.w,+!!color)
  if(!color)assert.deepEqual(tint.value.toArray(),[1,1,1,0])
  else assert(tint.value.x<1&&tint.value.y>0&&tint.value.z>0)
 }
 console.log('PASS 20 designs on 17 mounts, minimum radial samples',minimum,'peak pressure displacement',max.toFixed(3))
 console.log('PASS reversible pressure, pendulum constraint & sleep, skin uniform reuse and reset')
}
