// Use the game geometry, including welded chart boundaries. An average
// length conceals the handful of edges that used to stretch fivefold.
{
 const {position,rest}=g.attributes
 const p=position.array,r=rest.array,base=a.patient.scanned
 const length=(v,i,j)=>Math.hypot(v[i]-v[j],v[i+1]-v[j+1],v[i+2]-v[j+2])
 function pose(n){
  for(let k=0;k<n;k++)simulate()
  a.render(1200)
 }
 function start(outfit){
  grab=null;Object.assign(s,{outfit,marks:[],motion:false,loose:{},health:100,mind:100,pain:0,coma:false})
  for(const id of ids){delete rig[id];delete growing[id]}
  spine.head=vec(314,56);spine.neck=vec(314,111)
  for(const q of [trunkPadding.left,trunkPadding.right]){q.load.fill(0);q.d.fill(0);q.v.fill(0)}
  gaze.x=gaze.y=reaction.pull=0
  Object.assign(faceState,{blink:0,clench:0,jaw:0,flinch:0,stress:0,breath:0})
  rebuildRig();a.render(10);pose(56)
 }
 function measure(fit,arm,side,neutral){
  const tris=g.index.array,ratios=[]
  for(let i=0;i<g.drawRange.count;i+=3){
   const a=tris[i]*3,b=tris[i+1]*3,c=tris[i+2]*3
   if(fit?Math.min(a,b,c)<base*3:Math.max(a,b,c)>=base*3)continue
   const x=side*(r[a]+r[b]+r[c])/3,y=(r[a+1]+r[b+1]+r[c+1])/3
   if(arm?(x<20||y<=109||y>=169):(x<0||y<=220||y>=311))continue
   for(const [u,v] of [[a,b],[b,c],[c,a]]){
    const l=length(neutral,u,v)
    if(l>.25)ratios.push(length(p,u,v)/l)
   }
  }
  assert(ratios.length>1000&&ratios.every(Number.isFinite))
  ratios.sort((x,y)=>x-y)
  return [ratios[Math.floor(.99*ratios.length)],ratios.at(-1)]
 }
 // Measure the physical area, including the back of each binding.
 // An oblique projection alone can make a constant-size cuff look small.
 function surface(v,i,j,k){
  const x=v[j]-v[i],y=v[j+1]-v[i+1],z=v[j+2]-v[i+2]
  const u=v[k]-v[i],w=v[k+1]-v[i+1],h=v[k+2]-v[i+2]
  return .5*Math.hypot(y*h-z*w,z*u-x*h,x*w-y*u)
 }
 function drift(look,id,neutral){
  const F=g.index.array,region=a.patient.sections.regionAt,section=g.attributes.section.array
  const arm=id<3,d=side(id),full=look==='sailor',light=dressFit(look).outerTop==='none'
  let before=0,now=0,areaChange=0,count=0
  for(let t=0;t<g.drawRange.count;t+=3){
   const i=F[t],j=F[t+1],k=F[t+2]
   if(full?Math.max(i,j,k)>=base:Math.min(i,j,k)<base)continue
   const u=3*i,v=3*j,w=3*k
   const x=(r[u]+r[v]+r[w])/3,y=(r[u+1]+r[v+1]+r[w+1])/3,z=(r[u+2]+r[v+2]+r[w+2])/3
   if(full){
    if(region[i]!==3)continue
    if(arm?(x*d<20||y<110||y>166):(y<265||z<=0||i>=patientAsset.scanN))continue
   }else if(light){
    if(x*d<0||panelEdges(x,y,z,region[i],look)<0)continue
    if(arm?(x*d<14||y>=152):y<225)continue
   }else{
    if(region[i]!==id)continue
    const edge=panelEdges(x,y,z,id,look,section[i*4+1])
    if(edge<.2||edge>4.3)continue
   }
   const m=surface(neutral,u,v,w),q=surface(p,u,v,w)
   before+=m;now+=q;areaChange+=Math.abs(q-m);count++
  }
  assert(count>64&&before>50)
  return [100*(now/before-1),100*areaChange/before]
 }
 function switchBack(look){
  const prev=p.slice(),n=3*(look==='sailor'?a.patient.scanned:a.patient.vertexCount)
  s.outfit=look==='gym'?'classic':'gym';pose(0)
  s.outfit=look;pose(0)
  let peak=0
  for(let i=0;i<n;i+=3){
   if(i<3*base&&look!=='sailor'||r[i+1]<113||r[i+1]>318)continue
   peak=Math.max(peak,Math.abs(p[i]-prev[i]),Math.abs(p[i+1]-prev[i+1]),Math.abs(p[i+2]-prev[i+2]))
  }
  assert(peak<.13,look+' changed cut while held '+peak)
 }
 // --garments --tops exercises each armhole cut with the same live
 // grips and limits as the original four full outfits.
 const tops=process.argv.includes('--tops')
 const looks=['sailor','classic','gym','underwear']
 if(tops)looks.push('none.none.blush.petal','none.none.sun.lemon','none.none.tank.biker')
 for(const look of looks){
  start(look)
  const fit=look!=='sailor',neutral=p.slice(0,a.patient.vertexCount*3)
  const tests=[[1,270,45,109,-.24,.63,1],[1,195,81,32,-.51,.15,2],[2,358,45,109,.24,.63,1]]
  if(!tops)tests.push([5,212,350,120,.29,.56,1],[6,416,350,120,-.29,.56,1],[5,170,309,30,0,.03,1])
  const line=[],sizes=[]
  for(const [id,x,y,raise,roll,k,index] of tests){
   start(look)
   const arm=id<3,c=rig[id].main,edge=c.edges[index],{a,b}=edge
   grab={c,n:k>.5||!a.invMass?b:a,edge,k,x,y,raise,roll,startX:lerp(a.x,b.x,k),startY:lerp(a.y,b.y,k)}
   pose(46)
   assert(p.every(Number.isFinite)&&g.attributes.normal.array.every(Number.isFinite))
   const [change,local]=drift(look,id,neutral)
   sizes.push(change.toFixed(2)+'/'+local.toFixed(2))
   const edging=look==='gym'||look==='classic'
   assert(Math.abs(change)<(edging?3.6:6)&&local<(edging?5:21),look+' '+id+' area '+[change,local])
   if(x===170||x===270)switchBack(look)
   if(!fit&&!arm)continue
   const [p99,peak]=measure(fit,arm,side(id),neutral)
   line.push(p99.toFixed(2)+'/'+peak.toFixed(2))
   assert(p99<2.17&&peak<(fit?2.84:3.51),look+' '+id+' '+line)
  }
  console.log('OK ',look,'area change, signed and absolute %',sizes.join(' '))
  console.log('OK ',look,tops?'shoulder extension p99/peak':'shoulder and pelvis extension p99/peak',line.join(' '))
 }
 grab=null
}
