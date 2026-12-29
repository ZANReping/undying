// Real pointer attachments and skull pose. Pulling a fringe must not
// stretch a brow, or let strands pass underneath the tied fabric.
{
 const {locks,hair,skull,precision:pr}=a.patient,T=THREE,V=T.Vector3
 const vec=new V(),P=position.array,N=normal.array,ids=[],skin=[]
 for(let i=0;i<hairSamples.end;i++){
  if(locks.field[i]>0)ids.push(i)
  if(locks.field[i]<0)skin.push(i)
 }
 s.motion=false;s.detail=true;s.pain=0
 s.outfit='sailor'
 s.headwear={owned:headItems.slice(),worn:[]};readHeadwear()
 let t=380,tested=0
 const render=()=>{a.render(t+=46);a.scene.updateMatrixWorld(true)}
 render()
 const before=P.slice()
 const c=a.controls
 c.reset(true);c.state.distance=301;c.state.center.set(311,-36,44);c.place()
 const q=c.hit(313.5,313.5),op=pr.find(q)
 assert.equal(op.zone,'hair')
 pr.begin(op,q)
 for(const [x,y,z] of [[43,17,18],[-100,-20,30],[3,12,-33],[0,0,30]]){
  pr.restore()
  pr.move(new V(x,y,z),-.52);pr.step(20);pr.apply()
  let moved=0,crown=0,root=0
  for(const i of skin)assert(P[3*i]===before[3*i]&&P[3*i+1]===before[3*i+1]&&P[3*i+2]===before[3*i+2])
  for(const i of ids){
   const k=3*i,d=Math.hypot(P[k]-before[k],P[k+1]-before[k+1],P[k+2]-before[k+2])
   assert(d<68&&Math.abs(vec.fromArray(N,k).length()-1)<.005)
   if(rest.array[k+1]<7){
    root++
    assert(d<.001,'the parting detached from the head')
   }
   if(d>.15){
    moved++
    if(rest.array[k+1]<26)crown++
   }
  }
  assert(root>60&&moved>10000&&crown>450,[root,moved,crown])
 }
 pr.release(false);pr.restore()
 assert.deepEqual(P,before)
 hair.setVisible(false);render()
 for(let i=0;i<g.drawRange.count;i++)assert(!(locks.field[g.index.array[i]]>0),'residual hair triangle')
 hair.setVisible(true)
 for(const type of ['blindfold','gauze']){
  s.headwear.worn=[type]
  for(const f of [0,1,-1]){
   s.headwear.mounts[type]={x:3*f,y:2.8*f,roll:5*f}
   render()
   const inv=skull.matrix.clone().invert(),band=a.headwear.get(type).wrap
   const check=()=>{
    let max=0,count=0
    for(const i of ids){
     const {x,y,z}=vec.fromArray(P,3*i).applyMatrix4(inv)
     const d=band.radius(x,y,z)
     if(!d)continue
     max=Math.max(max,d-Math.hypot(x,z))
     count++
    }
    assert(max<.003&&count>400,[type,f,count,max])
    tested+=count
   }
   check()
   pr.begin(op,q)
   pr.move(new V(31,-19,-17),.6);render();check()
   pr.release(false);pr.restore()
  }
 }
 console.log('OK',ids.length,'independent hair vertices, bare scalp and',tested,'wrap clearances')
}
