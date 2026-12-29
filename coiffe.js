// The original atlas, material IDs and triangles never change. Retract
// an old section along meridians of the scalp before inserting a new
// layer. A seam vertex is classified solely by its original position.
// All dimensions below use the original scan's crown as Y=0.
function tailorCoif(v,n,parts){
 const x=v.x/.956-.46,y=v.y/.955+52,z=v.z/.935-1.6
 const r=Math.max(.0001,Math.sqrt(x*x+z*z)),h=y-44
 const angle=Math.atan2(x,z),phase=Math.abs(angle)
 const side=footSoft(.53,.855,phase),back=footSoft(1.595,1.97,phase)
 const bx=x/r,bz=z/r
 let dr=0,dh=0,sweep=0,bend=0
 function retract(id,weight,scale,limit){
  if(weight<=0)return
  const o=parts[id],scanned=o.cut==='scan'
  if(scanned&&o.length===100&&o.volume===100&&!o.flow)return
  const t=footSoft(7,limit,y),tip=footSoft(.28,1,t)
  const bulk=(o.volume-100)*.01
  if(scanned){
   dr+=weight*t*(bulk*(id?16:8)-.15*tip*Math.min(0,o.length-100))
   dh+=weight*t*(o.length-100)*(id?.417:.312)
   sweep+=weight*tip*o.flow*(id?.0043:.0048)
   return
  }
  const theta=Math.atan2(h,r),s=footSoft(-1.18,-.53,theta)
  const turn=Math.max(0,theta+1.07)*scale*s
  const d=Math.sqrt(h*h+r*r)
  // The replacement should emerge from the retained roots. Comb the
  // old free tips under the cap, otherwise their ends form little shelves
  // through the temples when a long or pulled-back style is chosen.
  const gathered=parts[3].cut==='pony'||parts[3].cut==='twins'||parts[3].cut==='chignon'||parts[3].cut==='weave'
  const taper=id===0?4.82:id===3?(gathered?6.9:4.66):4.95
  const radius=lerp(d,40.26+.26*(d-44)-taper*tip+1.34*bulk,t)
  const q=theta-turn
  dr+=weight*(radius*Math.cos(q)-r)
  dh+=weight*(radius*Math.sin(q)-h)
  bend+=weight*turn
 }
 retract(0,1-side,.585,68)
 retract(x<0?1:2,side*(1-back),.366,90)
 retract(3,back,parts[3].cut==='off'?.38:.201,94)
 if(!dr&&!dh&&!sweep)return
 const ca=Math.cos(angle+sweep),sa=Math.sin(angle+sweep)
 const rho=Math.max(r*.3,r+dr)
 v.set((.46+rho*sa)*.956,(h+dh-8)*.955,(1.6+rho*ca)*.935)
 const nr=n.x*bx+n.z*bz,nt=n.x*bz-n.z*bx
 const u=nr*Math.cos(bend)+n.y*Math.sin(bend)
 n.set(u*sa+nt*ca,n.y*Math.cos(bend)-nr*Math.sin(bend),u*ca-nt*sa).normalize()
}

// Centre lines for the new locks. A lock has a closed lenticular section,
// a cut profile and a set of finer ridges. Adjacent locks have different
// root directions. Neither the symmetry nor the curls use a flat card.
function cutLibrary(parts){
 const guides=[],tau=Math.PI*2,pi=Math.PI
 const counts=[0,0,0,0]
 const rand=k=>Math.sin(2.372*k+4.301)
 function tuft(zone,line,width,depth,options={}){
  const part=parts[zone],s=zone===1?-1:1
  const length=1+(part.length*.01-1)*(zone===0?.48:.86)
  const spread=1+(part.volume*.01-1)*.82
  const ordinal=counts[zone]++,seed=rand(ordinal+1+zone*35)
  const points=line.map(([x,y,z],i)=>{
   const u=i/(line.length-1),a=footSoft(.07,.99,u)
   const long=u>0?Math.max(0,y-(zone===0?28:zone===3?50:45)):0
   const offset=part.flow*.01*a*(zone===0?13:zone===3?27:19)
   const volume=(spread-1)*a
   if(!options.fixed){
    if(zone===0){
     x+=offset;z+=volume*10+Math.min(0,length-1)*-4
    }else{
     x+=Math.sign(x)*volume*24+(zone===3?offset:offset*s)
     z+=volume*(zone===3?-22:7)
    }
    y+=long*(length-1)
   }
   return [(x+.46)*.956,(y-52)*.955,z*.935]
  })
  guides.push({points,zone,ordinal,width:width*spread,depth:depth*spread,seed,...options})
 }
 const f=parts[0].cut
 if(f==='air'||f==='line'||f==='petal'){
  const straight=f==='line',baby=f==='petal',N=straight?15:baby?13:12
  for(let i=0;i<N;i++){
   const t=i/(N-1)*2-1,a=Math.abs(t),sig=rand(i+5)
   const end=t*(baby?25:26)+.62*sig
   const y=straight?57.45+a*a*1.02+sig*1.05:baby?45.1+8.22*a*a+1.95*sig:56.5+3.9*sig+6*a**5
   const gap=straight?.32:baby?1.73:3.17
   const swing=gap*Math.sin(i*1.91+2.6)
   const z=41.72-a*a*11.7
   const tip=straight?end:end+.6*swing+(baby?-t:2*t)
   const h=straight?4.63:baby?5.73:3.27
   const rx=end*.25,hi=4.1+a*2.1
   tuft(0,[[rx,hi,13],[end*.49,7.9+a*3.66,27.4-a*a*4.5],[end*.82-swing*.42,17,38.25-7.5*a*a],
    [end-swing,32.3,z+3.3],[end-swing*.38,y*.56+14,z+2.5+sig],[tip,y,z-1.3+sig]],
    h+.57*sig,2.52+sig*.45,{bias:.32,cut:straight?.82:baby?.49:.28,soft:.11,glide:straight?.5:.88,tilt:-t*.24})
   if(!straight&&i%2)
    tuft(0,[[rx,14,27],[end*.8,23,41-a*a*7],[end+2,37,z+3.5],[end+2.7+swing,y+4,z+1.22]],
     1.21,.88,{soft:.16,cut:.26,thin:true})
  }
 }else if(f==='curtain'||f==='sweep'){
  for(let s of [-1,1]){
   const sweep=f==='sweep',wide=sweep&&s>0,N=wide?11:sweep?4:8
   for(let i=0;i<N;i++){
    const u=i/(N-1),a=rand(i+s*9)
    const x0=sweep?-14:0
    const end=wide?19+13*u:sweep?28+6*u:24+8.1*u
    const h=wide?60-9*Math.sin(pi*u)+8*u+1.8*a:sweep?55+11*u:57+14*u+2.9*a
    const turn=wide?-16+21*u:(sweep?18:3.4)+u*14
    const mid=wide?3+22*u:(sweep?23.3:9.7)+u*15
    const down=wide?16+15*u:(sweep?29:18)+12*u
    tuft(0,[[x0+s*u*3,6.5,17],[x0+s*(4+4*u),9.32+5*u,29-5*u],
     [s*turn,20.4+u*5,40-7*u],[s*mid,35-u*3,46.2-11*u+a],
     [s*down,h-11,41.5-12*u],[s*end,h,32-10*u+2*a]],
     4.8+a*.82,2.64+.38*a,{cut:.42,soft:.16,bias:.42,tilt:-s*.36,twist:s*.62})
   }
  }
 }
 for(let s of [-1,1]){
  const zone=s<0?1:2,side=parts[zone].cut
  if(side==='scan'||side==='off')continue
  function local(path,w,d,opt){tuft(zone,path.map(([x,y,z])=>[s*x,y,z]),w,d,opt)}
  if(side==='plait'){
   local([[12,11,19],[22,22,29],[31,36,26],[35,49,21],[36,70,18],[34,95,17],[37,114,19],[35,128,17]],4.72,3.7,
    {braid:true,twist:s,cut:.91,soft:.68,turns:4.5})
   local([[15,14,24],[30,28,28],[30,48,30],[28,64,28],[24,75,25]],1.78,1.29,{soft:.25,tilt:-s*.25})
   local([[25,16,18],[38,36,18],[40,52,15],[35,70,10],[40,84,9]],2.7,1.91,{soft:.28})
  }else if(side==='curl'){
   for(let i=0;i<3;i++){
    let path=[[16+6*i,12+i*5,16],[29+4*i,25,30-i*6],[34+5*i,43,25-i*6]]
    for(let k=0;k<=18;k++){
     const a=k/18,u=a*1.58*tau-.6+i*.8,r=(7.35-i)*(.75+.4*Math.sin(pi*a))
     path.push([34.5+i*5+Math.cos(u)*r,52+a*(73-i*11),23-8*i+Math.sin(u)*r])
    }
    local(path,4.32-i*.6,1.85,{curl:true,cut:.58,soft:.37,twist:s*4.56})
   }
  }else{
   const hime=side==='hime',wisp=side==='wisp',N=wisp?3:6
   for(let i=0;i<N;i++){
    const u=i/(N-1),r=rand(i+s*9),x=26+u*15,z=30-22*u
    const high=hime?79+3*u+1.08*r:wisp?95-14*u+6.3*r:133-10*u+10*r
    const v=hime?-1.4:2+r*4
    const path=[[10+6*u,4.7,14-u*6],[20+9.3*u,13,27-16*u],
     [29+11*u,33,31-18*u],[27+15*u,51,z+4.5],[x+1,66,z+1],
     [x+(wisp?-3.17+2*r:1.38),high*.6+27,z+1.17*r],[x+v,high,z-1.7+3*r]]
    if(!hime)path.splice(-1,0,[x+(wisp?-3.9:4.3)+2*r,high-14,z+2+4.5*r])
    local(path,wisp?2.13-i*.41:5.83+r*.7,wisp?1.23:2.49+1.21*u,
     {tilt:-s*.26,cut:hime?.884:.4,soft:hime?.22:.61,twist:s*(wisp?.67:-.42)})
   }
  }
 }
 const cut=parts[3].cut
 if(['straight','wave','crop'].includes(cut)){
  const N=cut==='crop'?22:26
  for(let i=0;i<N;i++){
   const t=(i+.25)/(N-.5),a=1.44+t*(tau-2.88),s=Math.sin(a),c=Math.cos(a),r=rand(i+10)
   const wave=cut==='wave',short=cut==='crop'
   const length=short?72+3.7*r+6.4*c:wave?178+13*r-19*c:195+8*r-18*c
   const path=[[s*9,3,8*c],[s*27,9.4,26*c],[s*40.3,24.9,40.2*c],[s*43.6,49,44*c]]
   if(short)path.push([s*(43+2*r),length-9,c*42],[s*(39+r*3),length,c*38])
   else for(let j=0;j<=(wave?15:6);j++){
    const u=j/(wave?15:6),y=65+(length-65)*u
    const freq=8.6*u+4.4*a+2*r
    const sway=wave?(1-Math.exp(-6*u))*(8.8+3.1*r):1.35
    const x=46+12*u+5*Math.sin(u*4.1)+r*2
    path.push([s*x+sway*Math.sin(freq),y,
     c*(44+u*1.4+3*r)-u*19.4+sway*Math.cos(freq)+r*1.4])
   }
   tuft(3,path,5.94+1.1*r,3.14+.72*r,{tilt:.17*r,cut:short?.44:.56+.16*r,
    soft:short?.21:wave?.68:.79,twist:(wave?1.04:.38)*r})
  }
 }else if(['pony','twins','weave','chignon'].includes(cut)){
  // Converging swept sections over the dome continue into the tie.
  const single=cut==='pony',up=cut==='chignon',braid=cut==='weave'
  for(const s of [-1,1]){
   const cx=single?0:up?37:braid?33:42,cy=single?19:up?14:braid?67:30,cz=single?-36:up?-17:braid?-22:-21
   const pos=(x,y,z)=>[x*s,y,z]
   // Follow meridians all the way from the temporal hairline and
   // the nape to the tie. This avoids a ridge where the swept crown
   // formerly doubled back along a chord through the head.
   const wrap=single?20:17
   const axis=(x,y,z)=>{
    const d=Math.hypot(x,y,z)
    return [x/d,y/d,z/d]
   }
   const pole=axis(cx,cy-43,cz)
   for(let i=0;i<wrap;i++){
    const t=(i+.27)/(wrap-.46),r=rand(i+10*s),fromTop=t<.524
    const a=fromTop?3.124-1.93*(t/.524):1.194+.3*(t-.524)/.476
    const tilt=fromTop?-1.327+1.136*(t/.524)**2:-.191+1.022*(t-.524)/.476
    const l=Math.sin(a)*Math.cos(tilt),b=Math.cos(a)*Math.cos(tilt)
    const source=[l,Math.sin(tilt),b],line=[]
    const twist=.115*Math.cos(t*pi)
    for(let j=0;j<=8;j++){
     const v=j/8,m=Math.sin(v*pi)
     const d=axis(...source.map((q,k)=>lerp(q,pole[k],v)+(k===1?-twist*m:k===0?.1*m:0)))
     const rho=30.4+9.6*footSoft(.0,.51,v)+.58*r*m-2.1*footSoft(.82,1,v)
     line.push(pos(rho*d[0],43+(rho+2)*d[1],rho*d[2]))
    }
    line.push(pos(cx,cy,cz))
    tuft(3,line,5.98+.52*r,1.71+.42*r,{fixed:true,tilt:r*.193,cut:.53,soft:.038,cap:true})
   }
   if(single&&s===1)continue
   if(up){
    for(let i=0;i<7;i++){
     const a=i*tau/7,p=[]
     for(let j=0;j<=14;j++){
      const t=j/14,b=t*tau*1.16+a
      const part=parts[3],h=14.6*(.25+.0075*part.volume)*Math.sin(t*pi)**.7
      p.push(pos(cx+h*Math.cos(b),cy-6+h*Math.sin(b)+part.flow*.12*t,cz-.16*part.length*t+4*Math.sin(b*2)))
     }
     tuft(3,p,5.73,4.74,{fixed:true,tilt:a,soft:.079,cut:.82,curl:true})
    }
   }else if(braid){
    tuft(3,[pos(cx-5,cy-13,cz),pos(cx,cy,cz),pos(40,80,-17),pos(47,101,-13),pos(53,129,-11),pos(62,157,-8),pos(64,176,-6),pos(62,184,-5)],
     9.37,7.8,{braid:true,soft:.93,turns:5,twist:s})
   }else{
    const N=single?18:11
    for(let i=0;i<N;i++){
     const a=i*tau/N,t=rand(i*3.117+5),x=Math.sin(a),z=Math.cos(a)
     const path=single?[[0,cy+8,cz+9],[x*5,16,-39],[x*12,10+t*6,-47+z*9],
      [x*23,36,-60+16*z],[x*29+t*8,79,-56+15*z],[x*38+6*t,134,-50+14*z],[x*42+17*t,186+17*t,-45+11*z]]:
      [pos(cx-8,cy+9,cz+5),pos(cx+2,cy,cz),pos(60+9*x,29+4*t,-25+10*z),
       pos(65+13*x,63,-29+13*z),pos(66+16*x,114,-18+14*z),pos(71+17*x+8*t,162,-4+17*z),
       pos(61+14*x+13*t,194+18*t,-11+18*z)]
     tuft(3,path,7.3+t*.86,4.9+t,{cut:.54,soft:.92,tail:true,twist:.56*x})
    }
   }
  }
 }
 return guides
}
