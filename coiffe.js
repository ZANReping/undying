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
  // The scan's leading edge sits above the forehead on one side
  // of the parting. Ease it into the cap before the new roots fan
  // apart, so the overlap follows the strands across both temples.
  const under=id===0&&o.cut!=='off'?2.25*footSoft(4,16,y)*footSoft(42,23,y):0
  const radius=lerp(d,40.26+.26*(d-44)-taper*tip+1.34*bulk,t)-under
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
     x+=offset
    }else{
     x+=Math.sign(x)*volume*24+(zone===3?offset:offset*s)
     z+=volume*(zone===3?-22:7)
    }
    y+=long*(length-1)
   }
   if(!zone){
    // Sweep across the forehead at a measured clearance. Derive the
    // depth after the length and parting controls have moved the tuft.
    // The first few millimetres grow from within the retained crown.
    const side=x/41.6,h=(y-41)/41.55
    const arc=1.6+42.35*Math.sqrt(Math.max(.02,1-h*h-side*side))
    const brow=42.17-.0131*x*x-.185*Math.max(0,y-50)
    const profile=lerp(arc,Math.max(arc,brow),footSoft(24,43,y))
    z=profile+z+volume*8.4-3.7*footSoft(13,2.6,y)
   }
   return [(x+.46)*.956,(y-52)*.955,z*.935]
  })
  guides.push({points,zone,style:part.cut,ordinal,width:width*spread,depth:depth*spread,seed,...options})
 }
 const f=parts[0].cut
 // The longitudinal profiles are offsets from the skull in the
 // tuft's own parting. Keep the two temples independent of the fringe.
 if(f==='air'||f==='line'||f==='petal'){
  const straight=f==='line',baby=f==='petal',N=straight?17:baby?15:13
  const part=straight?1.9:baby?-1.1:2.2
  for(let i=0;i<N;i++){
   const t=i/(N-1)*2-1,a=Math.abs(t),sig=rand(i+5),phase=rand(i+2.7)
   // Work in groups of adjacent locks. A small parting and uneven
   // overlapping tips avoid a row of identical points across the brow.
   const group=Math.sin(8.3*t+.31)
   const end=t*26.7+(straight?.57:.82)*sig+group*(straight?.68:1.18)
   const y=straight?55.4+2.57*a*a+.93*sig+.56*group:baby?45.1+8.75*a*a+1.45*sig:55.4+3.4*sig+8*a**5
   const bend=(straight?.62:baby?1.38:2.33)*Math.sin(i*1.91+2.6)
   const tip=straight?end+.69*phase+.88*t:end+.49*bend+(baby?-1.3*t:2.15*t-.55*group)
   const width=(straight?3.2:baby?3.25:2.38)+.34*phase
   const x0=part+end*.25,yr=2.34+2.85*a+.83*phase
   const z=phase*.54+.32*sig
   const row=[[x0,yr,-.71],[end*.51+part*.7,9.4+3*a,-.4],
     [end*.78+part*.45-bend*.15,18+1.6*a,.46+z*.36],
     [end*.93-bend*.57,29.4,.91+z*.8],[end-bend,y*.57+6,1.12+z],
     [end-bend*.46,y-5.2,.22+z],[tip,y,-.26+z*.64]]
   tuft(0,row,width,1.68+.31*sig,{cut:straight?.878+.046*phase:baby?.57+.12*phase:.33,soft:.108,tilt:-t*.34,blunt:straight})
   if(!straight&&i%2){
    const drift=.77+1.1*sig
    tuft(0,row.map(([x,y,z],j)=>[x+drift+1.8*phase*j/6,y+j*.49,z+1.3]),
      .73+.18*phase,.58,{soft:.13,cut:.19,thin:true})
   }
  }
 }else if(f==='curtain'||f==='sweep'){
  const sweep=f==='sweep',part=sweep?-9.4:1.3
  for(let s of [-1,1]){
   const wide=sweep&&s>0,N=wide?12:sweep?6:9
   for(let i=0;i<N;i++){
    const u=i/(N-1),wave=rand(i+s*9),seed=rand(1.2*i+13*s)
    const end=s*(wide?18+12.5*u:sweep?24+6.2*u:20.7+9.3*u)
    const y=(wide?58+3*u:sweep?55+9.3*u:56.6+13.4*u)+2.3*wave
    // The broad side of a side part spans the crown. Turn the
    // guides there before they surface, following the existing whorl.
    const root=part+s*(.86+(wide?13.7:7.3)*u)
    const x9=part*.95+s*(1.55+(wide?20.3:11.8)*u)
    const x19=wide?-5.9+24*u:part*.91+s*(2.14+17.6*u)
    const x31=wide?.47+24.7*u:part*.68+s*(5.28+20.1*u)
    const x43=wide?9.3+18.5*u:part*.36+s*(11.5+16.7*u)
    const up=wave*.56+.26*seed+1.41*(1-u)
    const arc=[[root,2.9+3.18*u,-.84],[x9,9.7+u*2.8,-.32+up*.32],
     [x19,18.7+.57*wave,up*.67+.62],[x31,30.9+1.93*seed,up+.47],
     [x43,42.5+2.69*seed,up+.98],[lerp(x43,end,.78)+s*1.25,y-6.73,up-.03],
     [end,y,-.1+.57*wave]]
    tuft(0,arc,3.14+seed*.63,1.76+.27*wave,{cut:.31,soft:.14,tilt:-s*.27,twist:s*.33})
    if(i%3===1)tuft(0,arc.map(([x,y,z],j)=>[x+s*(seed-1.36*j/6),y+.64*j,z+1.55]),
     .76,.6,{soft:.155,cut:.13,thin:true,tilt:-s*.23})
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
    // Keep the small temple flick in order even on the shorter wisps.
    // The old penultimate point could be above the preceding two.
    if(wisp){
     path[4][1]=lerp(51,high,.36)
     path[5][1]=lerp(51,high,.59)
    }
    if(!hime)path.splice(-1,0,[x+(wisp?-3.9:4.3)+2*r,wisp?lerp(51,high,.78):high-14,z+2+4.5*r])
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
     tuft(3,path,7.3+t*.86,4.9+t,{cut:.54,soft:.92,tail:true,knot:single?0:s,twist:.56*x})
    }
   }
  }
 }
 return guides
}
