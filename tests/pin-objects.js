// node tests/continuity.cjs --pin-objects
{
 const V=THREE.Vector3,U=a.anchors,C=a.controls,{props,fixtures}=a.ward
 avatar=a
 Object.assign(globalThis,{sfx(){},save(){},say(){},log(){},reticle:{style:{},firstElementChild:{},classList:{toggle(){}}}})
 Object.assign(s,{motion:true,pain:0,loose:{},detail:true,marks:[],footwear:barePair(),outfit:'gym'})
 for(let i=0;i<10;i++)simulate()
 let time=1200
 a.render(time+=50)
 const tick=n=>{while(n--)props.tick()}
 const p=props.items.get('vial0')
 const goal=new V(-88,721,182)
 props.begin(p,p.pos.clone().add(new V(4.1,0,6)))
 props.move(...goal.toArray())
 tick(135)
 const data=U.capture(null,{item:p})
 assert.equal(data.key,p.key)
 props.release(false)
 const measured=v=>new V().fromArray(data.local).applyQuaternion(p.q).add(p.pos).distanceTo(v)
 assert(U.attach(data))
 const r=U.rows[0],start=p.q.clone()
 assert(measured(r.target)<.001)
 let peak=0
 for(let i=0;i<320;i++){
  props.tick();peak=Math.max(peak,measured(r.target))
 }
 console.log('prop',peak,p.sleep,p.q.angleTo(start),p.pos.toArray())
 assert(peak<.001&&p.q.angleTo(start)>.1&&p.sleep)
 // A mounted fixture uses its existing ground-plane transform.
 const cart=fixtures.byName.monitor
 const q={item:cart,px:cart.x,py:cart.y,world:new V(cart.x+3,-cart.y,39)}
 const x=cart.x,y=cart.y
 assert(U.attach(U.capture(null,q)))
 assert(!fixtures.move(cart,x-37,y-2))
 assert.equal(cart.x,x)
 assert.equal(U.rows.length,2)
 a.field={live:new Map(),threads:new Map()}
 const erase=makeEraser(THREE,{wipe(){return null}}, {pins:[]},C)
 const ray=new THREE.Ray(new V(r.target.x,-r.target.y,r.target.z+185),new V(0,0,-1))
 erase.set({layer:'brush',size:12})
 assert(!erase.hit(ray,Infinity))
 erase.set({layer:'items',size:12})
 const hit=erase.hit(ray,Infinity)
 assert(hit?.erasable===r)
 erase.start();erase.dab(hit);erase.finish(true)
 assert.equal(U.rows.length,1)
 assert(!p.sleep);tick(32)
 assert(measured(r.target)>33)
 assert(erase.undo());tick(2)
 assert.equal(U.rows.length,2)
 assert(measured(r.target)<.001)
 assert(erase.clearAll())
 assert(!U.rows.length&&erase.undo()&&U.rows.length===2)
 assert(erase.clear(true));assert.equal(U.rows.length,0)
 assert(fixtures.move(cart,x-6,y-4))
 resetCarrier()
 erase.undo()
 assert.equal(U.rows.length,0)
 console.log('OK fixture lock, eraser hit, dropped prop, undo, clear all, generation reset')
}
