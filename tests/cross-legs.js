{
 const tick=n=>{while(n--)simulate()}
 let most=0,least=Infinity,count=0
 Object.assign(s,{outfit:'gym',motion:true,detail:true,pain:0,loose:{},marks:[],footwear:barePair()})
 function pose(id,j,rise,xShift=65,yShift=25,duration=42){
  grab=null;markRevision++;for(const k of ids){delete rig[k];delete growing[k]}resetCarrier();rebuildRig(true);tick(67)
  const c=rig[id].main,o=rig[11-id].main,E=c.edges[j-1],n=E.b,d=side(id)
  const pos=l=>l.nodes.map(m=>[d*(m.x-314),m.y,nodeHeight(l.id,m)])
  const st=pos(o)
  const offset=()=>Math.max(...pos(o).map((r,i)=>Math.hypot(r[0]-st[i][0],r[1]-st[i][1])))
  grab={c,n,edge:E,k:1,x:n.x,y:n.y,startX:n.x,startY:n.y,spatial:true,height:n.lift||0,zero:n.lift||0,roll:0,raise:0}
  let peak=0
  for(let i=1;i<=duration+18;i++){
   const u=Math.min(i/duration,1)
   grab.x=grab.startX-xShift*u*d
   grab.y=grab.startY-yShift*u
   grab.height=grab.zero+rise*Math.min(1,3*u)
   simulate()
   peak=Math.max(peak,offset())
  }
  const end=pos(c),delta=end[j][0]-pos(o)[j][0],z=end[j][2]-pos(o)[j][2]
  grab=null;tick(68)
  const e=pos(c),b=pos(o)
  assert(delta<0&&e[j][0]<b[j][0],'upper leg failed to cross')
  assert(peak<1.5&&offset()<1.7,'lower leg displaced')
  assert(z>5&&e[j][2]-b[j][2]>5,'upper leg failed to remain on top')
  count++;most=Math.max(most,peak,offset());least=Math.min(least,z,e[j][2]-b[j][2])
 }

 for(const bed of [true,false]){
  avatar=a
  s.roomHidden={bed:!bed}
  a.ward.syncEquipment()
  for(const id of [5,6]){
   pose(id,2,0)
   pose(id,2,18)
   pose(id,3,40)
  }
 }
 console.log('OK',count,'crossings, largest drift',most.toFixed(2),'smallest vertical separation',least.toFixed(2))
}
