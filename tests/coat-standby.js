// node tests/continuity.cjs --coat-standby
// A breathing surface can move a sleeve slightly between quiet redraws.
// Count animation requests and uploads, not wall time or apparent FPS.
{
 avatar=a
 const {coats,ward}=a,dt=1000/60
 Object.assign(s,{outfit:'gym',motion:true,pain:0,far:true})
 markRevision++;rebuildRig()
 let t=1500
 for(let i=0;i<24;i++)simulate()
 a.render(t)
 for(let i=0;i<80;i++){simulate();simulate();a.render(t+=2*dt)}
 simulation.last=t;simulation.lag=0
 for(const style of coatStyles){
  const budget=createFrameBudget(true)
  s.coat=readCoat({style,sleeve:Number(process.env.SLEEVE)})
  faceState.next=Infinity;faceState.started=-1e4
  let last=t,draws=0,moving=0,quiet=0,uploads=0
  for(let i=0;i<600;i++){
   t+=dt
   const settled=restIsland.still&&restIsland.quiet>=8&&!ward.props.moving&&!coats.moving
   if(!budget.due(t,last,false,false,settled,false,true,false))continue
   last=t
   const before=coats.item?.fabric.mesh.geometry.attributes.position.version
   a.cadence(budget.elapsed,budget)
   advance(t);a.render(t)
   if(i<120)continue
   draws++;moving+=+coats.moving;quiet+=+budget.quiet
   uploads+=+(before!==coats.item.fabric.mesh.geometry.attributes.position.version)
  }
  assert(quiet>=80&&moving<draws*.32,style+' breath requested active frames '+JSON.stringify({draws,moving,quiet}))
  assert(uploads>0&&uploads<draws,'quiet folds should follow significant changes without continuous uploads')
  const {cage}=coats.item,arm=cage.arms[0]
  const cuff=cage.grid[arm.at(5,arm.h)],origin=cuff.clone()
  coats.begin(coats.item,origin)
  coats.move(new THREE.Vector3(26,4,0),0)
  assert(coats.moving&&coats.held,'lost first input after sleep')
  coats.update(t+=dt,false,null,true)
  assert(cuff.distanceTo(origin)>18,'reused pose ignored a tug')
  coats.finish()
  console.log('OK',style,{draws,quiet,moving,uploads})
 }
}
