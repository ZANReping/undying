// Secondary motion on the assembled garment. The fitted panels and the
// skirt contact pass define the moving boundary. Integrate residual cloth
// motion in world space on a sparse grid, with individual warp and weft
// couplings. All plies use the same final position as picking and seams.
function makeFabric(geometry,sections,surface,pattern){
 const {position,normal,rest,bindPoint}=geometry.attributes
 const P=position.array,N=normal.array,R=rest.array,B=bindPoint.array
 const {abs,min,max,floor,sqrt,atan2,PI}=Math,S=footSoft
 const stats={builds:0,stations:0,vertices:0,panels:0,updates:0,asleep:0,peak:0,velocity:0,speed:0,active:0}
 // Caps and intersection vertices are derived from the clipped base by
 // sections.follow. Never integrate a second set of springs on a cap.
 const seen=new Uint8Array(pattern.base+pattern.rows.length)
 let version=-1,panels=[],last=-1,applied=false,moving=false
 // Natural frequencies and allowances depend on the cut. A blouse
 // releases at its waist, a shirt under a waistband remains tucked.
 const grades={
  sailor:[.85,1.38,.22],classic:[.72,.97,.205],gym:[1,1.47,.147],tee:[1.17,1.8,.123],
  ribbon:[1.29,2.17,.109],storm:[.79,1.34,.162],tunic:[1.22,2.13,.122],
  denim:[.63,.88,.226],indigo:[1.09,1.85,.157],biker:[.38,.44,.315]
 }
 function grid(name,id,lo,hi,rows,columns,article,tight,variant){
  const skirt=name==='skirt'
  const [fluid,allowance,spring]=tight?[.25,.29,.342]:skirt?[1.07,1.89,.139]:grades[article]||[.41,.51,.288]
  const gain=[1,1.058,1.106,.953][variant]||1
  const n=rows*columns
  const data={id,name,lo,hi,columns,rows,n,fluid:fluid*gain,limit:allowance*gain,stiff:spring,
   score:new Float32Array(n).fill(Infinity),point:new Int32Array(n).fill(-1),
   nodes:new Float32Array(n*3),speed:new Float32Array(n*3),previous:new Float32Array(n*3),
   inertial:new Float32Array(n*3),drive:new Float32Array(n*3),bind:[],factors:[],
   before:null,ready:false,quiet:0,active:0,changed:true}
  panels.push(data)
  return data
 }
 function add(panel,i,x,y,z,weight){
  const {columns:w,rows:h,lo,hi,bind,factors,point,score}=panel
  const u=(atan2(x,z)/(2*PI)+.5)*w,v=clamp((h-1)*(y-lo)/(hi-lo),0,h-1)
  const row=min(h-2,floor(v)),col=floor(u)%w,a=row*w+col,b=row*w+(col+1)%w
  const fx=u-floor(u),fy=v-row
  const nearest=(fy>.5?w:0)+(fx>.5?b:a),cost=min(fx,1-fx)**2+min(fy,1-fy)**2
  if(cost<score[nearest]){point[nearest]=i;score[nearest]=cost}
  bind.push(i,a*3,b*3)
  factors.push((1-fx)*(1-fy)*weight,fx*(1-fy)*weight,(1-fx)*fy*weight,fx*fy*weight)
 }
 function build(fit){
  version=surface.version;panels=[];last=-1
  stats.builds++;stats.vertices=stats.stations=0
  const shirt=fit.visibleTop,pants=fit.visibleBottom
  const woven=fit.outerTop!=='none',under=fit.outerBottom==='none',skirt=fit.skirt
  const long=shirt==='ribbon'||shirt==='storm',sleeves=woven&&!fit.blouse
  const top=cutNumber(fit,true),lower=cutNumber(fit,false)
  const cuff=long?257.2:shirt==='gym'||shirt==='tee'?159.5:154.6
  const length=shirt==='tunic'?255.8:fit.band,hem=skirt?333:pants==='denim'?300:311
  const upper=shirt!=='none'?grid('bodice',3,120,length,woven?9:6,10,shirt,!woven,top):null
  const lowerBody=pants!=='none'?grid(skirt?'skirt':'seat',3,fit.band,skirt?hem:279,skirt?10:6,12,pants,under,lower):null
  const sleeve=[null],leg=[]
  if(sleeves)for(const id of [1,2])sleeve[id]=grid('sleeve',id,132,cuff,long?10:4,7,shirt,false,top)
  if(!skirt&&(pants==='classic'||pants==='gym'||pants==='denim'||pants==='biker'))
   for(const id of [5,6])leg[id]=grid('leg',id,271,hem,4,8,pants,false,lower)
  const ids=sections.regionAt,faces=surface.triangles
  seen.fill(0)
  for(let j=0;j<faces.length;j++){
   const v=faces[j]
   if(v>=seen.length||seen[v])continue
   seen[v]=1
   const id=ids[v],k=v*3,y=B[k+1],x=R[k],z=R[k+2],w=abs(x)
   if(!id||y<112||y>351||id<=2&&y>cuff||id>4&&y>hem+4)continue
   let panel,gain,u=x,r=z
   if(id===3){
    const tunic=shirt==='tunic'&&y>fit.band&&y<length-.0038*w*w-2.3*S(-3,12,z)*Math.exp(-((x/2.83)**2))
    if(tunic||!lowerPiece(fit,id,y,z)){
     if(!upper)continue
     panel=upper
     const edge=length-y
     const pinned=shirt==='tunic'||!skirt&&(shirt==='storm'||shirt==='tee')
     const shoulder=S(113,140,y)*S(46,32,w)
     const room=fit.blouse&&z>32?.91:shirt==='tunic'?lerp(.32,1,S(164,250,y)):
       (.32+.37*S(140,178,y))*(pinned?1:S(0,18,edge))
     gain=shoulder*room*S(.08,pinned?3:7,edge)
     if(!woven||y<135||fit.blouse&&!skirt&&y>184)gain*=S(0,5,panelEdges(x,y,z,id,fit.key))
     u*=.69
    }else{
     if(!lowerBody)continue
     panel=lowerBody
     const start=shirt==='tunic'?length:fit.band
     if(skirt){
      const drop=S(start,start+max(15,hem-start-10),y)
      gain=drop*(1-.68*S(325,350,y))
      // The inner lining is in contact with the thighs. Leave its
      // collision solution intact while the outer pleats trail it.
      gain*=S(16,32,Math.hypot(x*.61,z))
     }else{
      gain=.46*S(start+2,start+17,y)*S(276,260,y)
      if(under)gain*=S(0,5,panelEdges(x,y,z,id,fit.key))
     }
     u*=.66
    }
   }else if(id<=2){
    panel=sleeve[id]
    if(!panel)continue
    // The sleeve's first two courses straddle the clipped socket.
    // They must be carried rigidly together by fragments.shoulder.
    const socket=rig[id].cuts.some(c=>c.y<136)
    const sign=side(id),t=socket?S(135.5,150,y):S(130,149,y)
    u=x-sign*(43.3+.11*(y-128)+S(190,252,y)*9.82)
    r=z+3+min(35,y-128)*.15
    const loose=long?.59+.41*S(188,238,y):.96
    // Blend out at the base of the shoulder, cuff seam and elbow.
    gain=t*loose*S(.1,long?7:3.9,cuff-y)*(1-.43*S(16,2,abs(193-y)))
    if(long)gain*=.59+.41*S(0,10,abs(y-174))
   }else{
    panel=leg[id]
    if(!panel)continue
    u=x-side(id)*(25.75-.048*(y-278));r=z+4.92
    const edge=panelEdges(x,y,z,id,fit.key,pattern.rows[v-pattern.base]?.shift||0)
    gain=.85*S(276,293,y)*S(.05,5.38,edge)*S(.6,16,w)
   }
   if(!(gain>.004))continue
   const cuts=id===3?trunk.cuts:rig[id].cuts
   for(const cut of cuts)gain*=S(.21,6.1,abs(y-cut.y))
   if(gain<=.004)continue
   // Atlas splits share physical motion even when only one copy is
   // referenced by the active triangle list. Sample the visible copy.
   add(panel,k,u,y,r,gain)
   const copies=sections.copies(v)
   if(copies)for(const i of copies)if(i!==v){
    seen[i]=1
    add(panel,i*3,u,y,r,gain)
   }
  }
  panels=panels.filter(p=>p.bind.length)
  for(const p of panels){
   const {n,columns:w,rows:h,point}=p
   const links=[],cuts=p.id===3?trunk.cuts:rig[p.id].cuts
   for(let j=0;j<n;j++){
    // Missing stations occur at armholes and on narrow straps.
    // Do not stretch the opposite side to fill one.
    if(point[j]<0)continue
    const row=floor(j/w),col=j%w
    const right=row*w+(col+1)%w,below=j+w
    for(const k of [right,below]){
     if(k>=w*h||point[k]<0)continue
     const y0=B[point[j]+1],y1=B[point[k]+1]
     if(cuts.some(c=>(c.y<=y0)!==(c.y<=y1)))continue
     links.push(j*3,k*3,k===below?.072:.045)
    }
   }
   p.links=Float32Array.from(links)
   p.bind=Uint32Array.from(p.bind);p.factors=Float32Array.from(p.factors)
   p.before=new Float32Array(p.bind.length)
   p.score=null
   stats.vertices+=p.bind.length/3;stats.stations+=n
  }
  stats.panels=panels.length
 }
 function restore(){
  if(!applied)return
  for(const p of panels)if(p.applied){
   const ids=p.bind,base=p.before
   for(let j=0;j<ids.length;j+=3){
    const k=ids[j];P[k]=base[j];P[k+1]=base[j+1];P[k+2]=base[j+2]
   }
   p.applied=false
  }
  applied=false
 }
 // The anchor acceleration is measured once per displayed pose.
 // The implicit damping term remains stable when frames are skipped.
 function drive(p,step,reset){
  const {point,previous,inertial,drive}=p
  let velocity=0
  for(let i=0,j=0;i<point.length;i++,j+=3){
   const k=point[i]
   if(k<0)continue
   const x=N[k],y=N[k+1],z=N[k+2]
   const support=P[k+2]<wardFloorZ+2||P[k+2]<-24&&P[k+2]>-36&&overEdge(P[k],P[k+1])<0
   const fall=support?0:p.stiff*p.limit*.38
   for(let r=0;r<3;r++){
    const value=P[k+r],d=reset?0:(value-previous[j+r])/step
    const rate=clamp(d,-8,8),a=reset?0:rate-inertial[j+r]
    velocity=max(velocity,abs(rate))
    previous[j+r]=value;inertial[j+r]=rate
    drive[j+r]=-p.fluid*(.19*a+.027*rate)+fall*(r===0?x*z:r===1?y*z:z*z-1)
   }
  }
  return velocity
 }
 function solve(p,dt){
  const {nodes:x,speed:v,links,drive,limit,stiff,point}=p
  const slices=Math.ceil(dt/.74),h=dt/slices,loss=1/(1+h*(.341+stiff*.84))
  for(let n=0;n<slices;n++){
   for(let i=0;i<v.length;i++)v[i]=(v[i]+h*(drive[i]-stiff*x[i]))*loss
   for(let k=0;k<links.length;k+=3){
    const a=links[k],b=links[k+1],f=h*links[k+2]
    for(let j=0;j<3;j++){
     const amount=(x[a+j]-x[b+j])*f
     v[a+j]-=amount;v[b+j]+=amount
    }
   }
   for(let i=0,j=0;i<point.length;i++,j+=3){
    if(point[i]<0)continue
    const a=x[j]+=h*v[j],b=x[j+1]+=h*v[j+1],c=x[j+2]+=h*v[j+2]
    const l=a*a+b*b+c*c
    if(l>limit*limit){
     const scale=limit/sqrt(l)
     for(let k=j;k<j+3;k++){x[k]*=scale;v[k]*=.42}
    }
   }
  }
  let speed=0,maxOffset=0
  for(let j=0;j<x.length;j+=3){
   const k=point[j/3]
   if(k<0)continue
   const dx=x[j],dy=x[j+1],dz=x[j+2],offset=dx*N[k]+dy*N[k+1]+dz*N[k+2]
   // Slide at contact. Do not turn tangential lag into inward
   // pressure or wind material into the posed body underneath.
   const inward=min(0,offset+.11)
   if(inward){
    for(let r=0;r<3;r++)x[j+r]-=inward*N[k+r]
    const push=min(0,v[j]*N[k]+v[j+1]*N[k+1]+v[j+2]*N[k+2])
    for(let r=0;r<3;r++)v[j+r]-=push*N[k+r]
   }
   speed=max(speed,abs(v[j]),abs(v[j+1]),abs(v[j+2]))
   maxOffset=max(maxOffset,abs(dx),abs(dy),abs(dz))
  }
  p.active=maxOffset
  return speed
 }
 function apply(p){
  const ids=p.bind,w=p.factors,x=p.nodes,stride=p.columns*3,base=p.before
  for(let j=0,i=0;j<ids.length;j+=3,i+=4){
   const k=ids[j],a=ids[j+1],b=ids[j+2],c=a+stride,d=b+stride
   const u=w[i],v=w[i+1],r=w[i+2],s=w[i+3]
   const px=base[j]=P[k],py=base[j+1]=P[k+1],pz=base[j+2]=P[k+2]
   P[k]=px+u*x[a]+v*x[b]+r*x[c]+s*x[d]
   P[k+1]=py+u*x[a+1]+v*x[b+1]+r*x[c+1]+s*x[d+1]
   const dz=u*x[a+2]+v*x[b+2]+r*x[c+2]+s*x[d+2]
   const bed=pz< -22&&pz> -36&&overEdge(px,py)<0
   P[k+2]=pz+max(min(0,(bed?-25.6:wardFloorZ+.12)-pz),dz)
  }
  p.applied=applied=true
 }
 function pose(t,fit){
  const prior=moving
  if(!s.motion||!Number.isFinite(t)){
   version=-1;moving=false;stats.active=stats.speed=stats.velocity=0
   return prior
  }
  if(version!==surface.version){
   // All base vertices stay in place on a distal partition. Reuse
   // spring stations and their momentum only if every new plane is
   // beyond its panel, including the hem allowance. A cut across
   // even one sleeve still rebuilds its links before the next step.
   const same=version>=0&&surface.partitionOf===version&&panels.every(p=>
    p.id===3||rig[p.id].cuts.every(c=>c.y>p.hi+10.1))
   if(same)version=surface.version
   else build(fit)
  }
  if(t===last){
   for(const p of panels)if(p.active>.001)apply(p)
   return moving
  }
  const reset=last<0||t<last||t-last>320
  const step=reset?1:clamp((t-last)*.06,.32,3.3)
  last=t
  stats.updates++;stats.peak=stats.active=stats.velocity=stats.speed=0
  for(const p of panels){
   const velocity=drive(p,step,reset)
   stats.speed=max(stats.speed,velocity)
   if(reset){
    // Seed the static hanging pose on a refit or after a suspended tab.
    // Starting at zero would produce a false burst of motion, waking
    // every sleeping limb even when moving a remote prop.
    for(let i=0;i<p.nodes.length;i++)p.nodes[i]=p.drive[i]/p.stiff
    p.speed.fill(0)
    for(let i=0;i<4;i++)solve(p,3)
    p.speed.fill(0);p.quiet=7
   }
   const rest=p.quiet>6&&velocity<.007
   const residual=rest?0:solve(p,step)
   if(rest)stats.asleep++
   if(velocity>.025||residual>.009)p.quiet=0
   else p.quiet++
   if(p.quiet<6&&(velocity>.025||residual>.009))stats.active++
   stats.peak=max(stats.peak,p.active);stats.velocity=max(stats.velocity,residual)
   if(p.active>.001)apply(p)
  }
  moving=stats.active>0
  return reset||moving||prior
 }
 return {restore,pose,stats,get moving(){return moving}}
}
