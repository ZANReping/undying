// node tests/continuity.cjs --ground-rest
// A face-down landing varies slightly in height as the gaze follows a
// remote item. Check a slow gaze sweep, then a sudden look and a new lift.
{
 const props=a.ward.props,bottle=props.items.get('vial0'),pt=bottle.pos.clone()
 const d=trunk.upper,r=restIsland
 Object.assign(s,{outfit:'sailor',motion:true,pain:0})
 markRevision++;rebuildRig()
 for(let i=0;i<24;i++)simulate()
 let time=1500
 a.render(time)
 // The equipment under the original trajectory can catch the trunk
 // before the floor. Exercise that landing as well as an unobstructed
 // fall with the original 160-tick deadline.
 const clear=process.env.DIRECT_DROP==='1'
 Object.assign(d,clear?{x:528,y:10,z:12}:{x:335,y:66,z:12})
 d.frame.released=true
 d.frame.q.setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI)
 refreshFrame(d)
 for(let i=0;i<(clear?160:510);i++){
  simulate()
  if(i%2)a.render(time+=1000/30)
  assert(!r.asleep,'fully awake during a direct simulation step')
  if(!clear&&d.z< -120&&r.still&&r.quiet===20)break
 }
 assert(d.z< -120&&d.frame.grounded&&turned(d))
 props.begin(bottle,pt)
 let skipped=0,lowest=d.z,highest=d.z
 for(let i=0;i<95;i++){
  gaze.x=Math.sin(i*.05)
  props.move(pt.x+38*gaze.x,pt.y+16*Math.sin(i*.069),pt.z+54)
  simulate()
  if(r.asleep&&r.age>0)skipped++
  lowest=Math.min(lowest,d.z);highest=Math.max(highest,d.z)
  assert(r.age<=6)
  if(i%3===0)a.render(time+=50)
 }
 assert(skipped>25,'small vertical contact changes kept waking the body')
 assert(highest-lowest>.015,'head support stopped responding')
 assert(bottle.pos.distanceTo(pt)>30)
 function settle(){
  for(let i=0;i<110;i++){
   simulate()
   if(r.asleep&&r.age===1)return
  }
  assert.fail('inverted body did not settle')
 }
 settle()
 gaze.x=gaze.x<0?1:-1
 simulate()
 assert(!r.asleep,'large change of gaze did not refresh the head support')
 settle()
 const z=d.z
 d.vz=4
 simulate()
 assert(!r.asleep&&!d.frame.grounded&&d.z>z+1,'new lift was ignored')
 props.release()
 console.log('OK inverted support height range',highest-lowest,'rest ticks',skipped)
}
