// Visibility, support and collision have to change together, with
// purchases and props intact across repeated visits.
{
 const w=a.ward,p=w.props,f=w.fixtures,d=trunk.upper
 function run(n){for(let j=0;j<n;j++)simulate();a.render(1280)}
 avatar=a
 Object.assign(s,{outfit:'gym',motion:false,pain:0,clinic:{rapid:true,shock:true,recycler:true},layout:{},loose:{}})
 w.station.sync()
 function hide(...keys){
  s.roomHidden=Object.fromEntries(keys.map(k=>[k,true]))
  w.syncEquipment()
 }
 run(16)
 const total=f.parts.length,count=()=>p.list.filter(i=>i.group.visible).length,placed=count()
 assert(total>24&&placed>10&&f.railHeight(207,145)>mattressZ)
 hide(...roomKeys)
 assert(!bedPresent()&&!w.bed.visible&&!installed('rapid')&&!installed('recycler'))
 assert.equal(f.parts.length,0);assert.equal(count(),0)
 assert.equal(f.railHeight(207,145),-Infinity)
 run(115)
 assert(Math.abs(d.z-(wardFloorZ-mattressZ))<2)
 resetCarrier();rebuildRig(true)
 assert.equal(d.z,wardFloorZ-mattressZ)
 assert.equal(d.vz,0)
 run(1)
 assert(Math.abs(d.z-(wardFloorZ-mattressZ))<2)
 for(let j=0;j<2;j++){
  hide()
  assert(w.bed.visible&&installed('rapid')&&installed('shock')&&installed('recycler'))
  assert.equal(f.parts.length,total);assert.equal(count(),placed)
  hide('bed')
  assert(!w.bed.visible&&count()===placed&&f.parts.length<total&&f.railHeight(207,145)===-Infinity)
  hide('monitor','chart','iv','supply')
  assert(w.bed.visible&&!installed('rapid')&&!installed('shock')&&ownsKit('shock'))
  assert.equal(count(),0)
 }
 hide()
 console.log('OK bedless floor recovery, reversible layout and independent parked colliders',total,placed)
}
