// One pattern, independently graded pieces. Shape, garment coordinates and bind
// planes change only on dressing. The simulation updates the posed cloth.
// Carry the clavicle and the axilla on different arcs as an arm rises.
// A single bulge about the shoulder pivot leaves a notch at the acromion
// and piles the inner sleeve against the ribs. Work in the elevation
// plane so a forward lift cannot push the chest out to the side.
function liftShoulderCap(r,d){
 const x=-r.s*r.cp,y=r.c*r.cp,z=r.sp
 const forward=footSoft(.57,.95,z)*footSoft(.49,-.22,y)*footSoft(-.43,.07,x*d)
 const effort=footSoft(.34,-.55,y)*footSoft(.08,.72,x*d)
 if(effort+forward<.0001)return null
 const span=Math.hypot(x,z),dx=x/span,dz=z/span,steep=clamp(-y/span,0,1.12)
 const reachForward=forward*(1-effort)
 return (px,py,pz)=>{
  const X=px-r.x,Z=pz-r.z
  const along=dx*X+dz*Z,across=dz*X-dx*Z
  // Only evaluate the three exponentials for lateral lift. The
  // forward term has finite support in the elevation plane.
  let lift=0
  if(effort){
   const v=py-r.y+Math.max(0,along)*steep
   const side=footSoft(-20,16,v)
   const a=(along-4.1)/8.6,b=(along-11)/14.5,c=(along-16.6)/17.3
   const cap=5.02*Math.exp(-a*a)+2.08*Math.exp(-b*b)
   const axilla=6.48*Math.exp(-c*c)
   let dy=lerp(cap,axilla,side)
   // The outer crest spans two separately weighted rows of the pattern.
   // Blend their upper tangents toward one common arc. Cap the correction
   // so the underside and the ends of the deltoid retain their volume.
   if(py<r.y-6&&Math.abs(along-3)<14&&Math.abs(across)<13){
    const reach=footSoft(14,4,Math.abs(along-3))*footSoft(13,4,Math.abs(across))
    const crest=16.8+2.1*steep+(.12+.55*steep)*along
    dy+=1.52*reach*footSoft(-6,-11,py-r.y)*Math.tanh((py-r.y+crest-dy)/1.8)
   }
   lift=effort*dy*(1-.21*footSoft(9,21,Math.abs(across)))
  }
  // Under forward flexion the sleeve climbs towards the scapula.
  // Support its upper surface between the two caps in the local
  // elevation plane. The correction vanishes at the cuff and chest.
  if(!reachForward||along<=1||along>=33||across<=-11||across>=24||py-r.y>=16||py-r.y<=-14)return lift
  const bridge=footSoft(1,17,along)*footSoft(33,21,along)*
   footSoft(-11,-1,across)*footSoft(24,12,across)*footSoft(16,-5,py-r.y)
  return lift+reachForward*bridge*10.9*Math.tanh((py-r.y+14)/8.2)
 }
}
// Weight measured on the unposed surface. The two charts share a
// saddle at the axilla, then diverge into the humerus and rib cage.
// Transfer the missing weight along the arm only. A rigid transform
// of the whole body must not change this partition.
function shoulderShare(w,y,arm){
 const high=footSoft(142,116,y),cap=footSoft(33,49,w)
 const rim=high+(1-high)*cap
 return arm?lerp(rim,1,clamp((y-133)/31,0,1)):rim*footSoft(152,133,y)
}

// The skin across an armhole is a continuous surface. Humeral rotation
// about a stationary ball joint alone folds the inner courses over at
// large elevation. Open a swept shoulder section in the rib frame, then
// join the sleeve tangentially to the moving upper-arm cross-section.
function makeArmSweep(pattern,bind,p){
 const {arms,collar,sides,frontN,backN,shoulderN:cap,bridgeN}=pattern.armholes
 const ringN=cap+bridgeN,last=32,short=pattern.armholes.shortReturn
 const frontSpan=20,backSpan=13
 const blend=new Float32Array(4*last)
 for(let i=0;i<last;i++){
  const u=i/last,v=1-u
  blend.set([u*u*(3-2*u),u*v*v,-u*u*v,footSoft(last,last-6,i)],i*4)
 }
 const fit=[null]
 for(let id=1;id<=2;id++){
  const {theta,bands}=arms[id]
  const shell=collar.map(row=>Array.from({length:cap+1},(_,i)=>
   3*row[((id===2?frontN:frontN+cap+backN)+i)%row.length]))
  const rib=sides.map(row=>Array.from({length:bridgeN+1},(_,i)=>
   3*row[((id===2?frontN:frontN+bridgeN+backN)+i)%row.length]))
  const arc=theta.map(a=>[side(id)*Math.sin(a),Math.cos(a)])
  const start=id===2?frontN:frontN+cap+backN
  const fair=[]
  for(const q of [-1,1]){
   const rows=[]
   for(let i=1;i<collar.length+sides.length;i++){
    const lower=i>=collar.length,row=lower?sides[i-collar.length]:collar[i]
    const col=lower?(id===2?frontN:frontN+bridgeN+backN):start
    const at=j=>3*row[(col+(q===1?(lower?bridgeN:cap):0)+q*j+row.length)%row.length]
    const size=(q===1)===(id===1)?frontSpan:backSpan
    const work=[]
    for(let j=1;j<size;j++)work.push(at(j),footSoft(size,0,j))
    rows.push([at(0),new Float32Array(work)])
   }
   fair.push(...rows)
  }
  // Fair the two meridians where the shoulder section meets the
  // chest. Match tangents in both directions, also at the shared join.
  const mix=[]
  for(let i=0;i<collar.length+sides.length;i++){
   const lower=i>=collar.length,row=lower?sides[i-collar.length]:collar[i]
   const col=lower?(id===2?frontN:frontN+bridgeN+backN):start
   const at=j=>3*row[(col+j+row.length)%row.length]
   const ease=footSoft(0,2.5,i)*footSoft(17,6,i-collar.length)
   if(!ease)continue
   for(const q of [-1,1]){
    const mid=q===1?(lower?bridgeN:cap):0
    const wide=(q===1)===(id===1)?17:11,n=lower?6:11
    for(let j=-n+1;j<wide;j++)mix.push(at(mid+q*j),at(mid+q*j-1),at(mid+q*j+1),ease*footSoft(1,.41,j>0?j/wide:-j/n))
   }
  }
  fit.push({shell,rib,arc,bands,fair,overhead:0,change:new Float32Array(3*fair.length),mix:Float32Array.from(mix),tmp:new Float32Array(mix.length)})
 }
 // The fitted top and exposed skin share triangles, including the trim
 // and pick coordinates. Trace the first covered course on each side
 // of the armhole in the same material chart as the visible garment.
 function panelSupport(id,outfit){
  const sign=side(id),origin=id===2?frontN:0
  const edge=new Float32Array(frontSpan+bridgeN+backSpan),points=[]
  const at=(row,j)=>row[(row.length+origin+sign*j)%row.length]
  const row=i=>pattern.rows[i-pattern.base]
  const saddle=row(sides[0][0]).y,neck=row(collar[0][0]).y,end=row(sides.at(-1)[0]).y
  for(let i=0;i<edge.length;i++){
   let previous=0,previousY=saddle
   edge[i]=end
   for(const ring of sides){
    const {x,y,z}=row(at(ring,i-frontSpan))
    const dist=panelEdges(x,y,z,3,outfit.key)
    if(dist>=0){
     edge[i]=previous<0?lerp(y,previousY,dist/(dist-previous)):y
     break
    }
    previous=dist;previousY=y
   }
  }
  for(let i=1;i<edge.length;i++){
   // Share tension between adjacent columns at a cup corner. A high
   // side panel has less exposed length available than a narrow band.
   let height=0,sum=0
   for(let m=Math.max(0,i-6);m<=Math.min(i+6,edge.length-1);m++){
    const weight=Math.exp(-((m-i)**2)/8)
    height+=weight*edge[m];sum+=weight
   }
   const j=i-frontSpan,away=Math.max(0,-j,j-bridgeN)
   // Courses are denser at the front. Spread the pull by length in
   // the material chart, so a few short edges do not take all of it.
   const root=row(at(sides[0],j<0?0:bridgeN)),point=row(at(sides[0],j))
   const distance=away?Math.hypot(point.x-root.x,point.z-root.z):0
   // A high rear edge has a shorter run to the shoulder blade.
   // Spread its transition up the yoke before the two charts meet.
   const line=height/sum,rise=footSoft(saddle+10,saddle+4,line)
   const rear=footSoft(-1,2,j-bridgeN)
   const pivot=Math.max(neck,saddle-distance*(.8+1.65*rear*rise))
   const margin=.85+1.65*footSoft(saddle+8,saddle+15,line)+1.75*rise
   const stop=Math.max(pivot+1.5,line-margin)
   const room=footSoft(saddle,lerp(saddle,end,.75),stop)
   const start=pivot+Math.max(0,stop-pivot-8)*room*room*footSoft(6,0,away)
   const add=v=>{
    const t=clamp((row(v).y-start)/(stop-start),0,1)
    const w=lerp(t,t*t*(3-2*t),.45)
    if(w>0)points.push(3*v,w,0,0,0)
   }
   // The yoke uses the long shoulder arc instead of the short rib
   // bridge. Leave the common edge and all arm vertices free to turn.
   if(away)for(const ring of collar)add(at(ring,j>0?j+cap-bridgeN:j))
   for(const ring of sides)add(at(ring,j))
  }
  const clearance=edge[frontSpan+(bridgeN>>1)]-saddle
  return {points:Float32Array.from(points),tension:.25*footSoft(12,8,clearance)}
 }
 function capturePanel(id,outfit){
  if(outfit.outerTop!=='none'||outfit.innerTop==='none')return
  const arm=fit[id]
  if(arm.top!==outfit.innerTop){
   arm.support=panelSupport(id,outfit)
   arm.top=outfit.innerTop
  }
  // Current rib fit already includes the pressure, cup motion, breath
  // and shoulder straps. Never constrain these against the rest pose.
  const list=arm.support.points
  for(let i=0;i<list.length;i+=5){
   const k=list[i]
   list[i+2]=p[k];list[i+3]=p[k+1];list[i+4]=p[k+2]
  }
  return arm.support
 }
 function supportPanel(list,tc,ts){
  // Limit only the extra travel from unfolding the axilla. Let the
  // free edge open transversely in the rib frame. Fully supported
  // cloth can still give a little, with no hard stop or pose switch.
  const give=.66
  for(let i=0;i<list.length;i+=5){
   const k=list[i],w=list[i+1]
   const x=list[i+2]-p[k],y=list[i+3]-p[k+1],z=list[i+4]-p[k+2]
   const f=w*(1-give/Math.sqrt(give*give+x*x+y*y+z*z))
   const lateral=.55*(1-w)*(tc*x+ts*y)
   p[k]+=f*(x-tc*lateral);p[k+1]+=f*(y-ts*lateral);p[k+2]+=f*z
  }
 }
 function sweep(id,r,tc,ts,outfit){
  const d=side(id),{shell,rib,arc,bands,fair,change}=fit[id]
  const tx=-r.s*r.cp,ty=r.c*r.cp,tz=r.sp
  const dx=d*(tc*tx+ts*ty),dy=tc*ty-ts*tx
  // Continue through vertical. Fade in the medial sector before the
  // branch wraps and before projection onto the trunk plane collapses.
  fit[id].overhead=0
  const theta=Math.atan2(dx,dy)
  const yaw=theta<-1.57?theta+Math.PI*2:theta
  const strength=footSoft(.27,1.12,yaw)*footSoft(.22,.82,r.cp)*footSoft(4.28,3.43,yaw)
  if(!strength)return 0
  // In this local frame +X always points laterally, even when prone.
  const m=1-strength,high=footSoft(1.14,3.03,yaw)
  // Elevation beyond the shoulder turns the axillary section with
  // the upper arm. Keep its transverse width at full reach. A fixed
  // yoke otherwise leaves the first ring almost edge-on to the shaft.
  const overhead=footSoft(1.77,3.11,yaw)*footSoft(.54,.93,r.cp)
  fit[id].overhead=overhead*strength
  const a=.526+yaw*.431+.79*overhead,ca=Math.cos(a),sa=Math.sin(a)
  const x=-1.76-1.35*high+2.1*tz*tz+1.8*overhead,y=-2.4-3.99*high-.76*overhead,z=1.4+tz*3.74
  const nx=d*tc,ny=d*ts
  const ex=nx*ca+ts*sa,ey=ny*ca-tc*sa
  const span=10.72+1.32*high-.89*overhead
  const ox=r.x+nx*x-ts*y,oy=r.y+ny*x+tc*y,oz=r.z+z
  const sx=nx*(1.1+.32*overhead)-ts*1.14,sy=ny*(1.1+.32*overhead)+tc*1.14
  const deflect=7.3+1.83*high-27.7*overhead,align=.72*overhead
  const unfoldRibs=footSoft(.04,.7,overhead)
  const panel=capturePanel(id,outfit)
  // When the gap to the top is short, share tension with the inside
  // of the fold. Project the rib support up to the level of the
  // armhole before fitting the arc, preserving the shoulder joint.
  // As the arm crosses back inwards, the side seam loses tension.
  const tension=panel?.tension?panel.tension*footSoft(-.4,0,dx):0
  const mid=bridgeN>>1,k0=rib[short][mid],drop=bind[k0+1]-bind[rib[0][mid]+1]
  const anchorX=p[k0]+ts*drop,anchorY=p[k0+1]-tc*drop
  for(let u=0;u<fair.length;u++){
   const k=fair[u][0]
   change[u*3]=p[k];change[u*3+1]=p[k+1];change[u*3+2]=p[k+2]
  }
  for(let j=0;j<ringN;j++){
   const lateral=d*arc[j][0],face=arc[j][1],reach=span*lateral
   const b=3*bands[last][j]
   // Spread the folds in depth at the two ends of the rib bridge.
   // Keep the exposed crown round as the bridge turns underneath it.
   const depth=14.55+6.6*overhead*footSoft(-.27,-.91,lateral)
   // The front and back returns meet the side panel sooner than
   // the middle of the arch. Share more load at those two corners.
   const pull=tension*(1-lateral)*(.5+1.2*face*face)
   const X=lerp(ox+ex*reach,anchorX,pull),Y=lerp(oy+ey*reach,anchorY,pull),Z=oz+face*depth
   const along=Math.hypot(p[b]-X,p[b+1]-Y,p[b+2]-Z)
   const angle=a+(.7-.66*high+.39*overhead)*footSoft(-.13,-1,lateral)+high*(.26+.09*overhead)*footSoft(.26,1,lateral)
   const c=Math.cos(angle),s=Math.sin(angle),curve=along*.97
   const ux=(nx*s-ts*c)*curve,uy=(ny*s+tc*c)*curve,uz=.28*tz*curve
   // Match the outgoing tangent measured two rows beyond the join.
   // This avoids twisting back into the old sleeve before the weld.
   const end=3*bands[last+2][j]
   const mx=p[end]-p[b],my=p[end+1]-p[b+1],mz=p[end+2]-p[b+2]
   const alongEnd=align?align/Math.max(1,Math.hypot(mx,my,mz)):0
   const vx=((1-align)*tx+alongEnd*mx)*curve
   const vy=((1-align)*ty+alongEnd*my)*curve
   const vz=((1-align)*tz+alongEnd*mz)*curve
   // Follow the measured distal ring, including torsion and pressure.
   for(let i=0;i<last;i++){
    const w=blend[i*4],h=blend[i*4+1],l=blend[i*4+2]
    const out=3*bands[i][j],amount=strength*lerp(blend[i*4+3],1,overhead)
    p[out]+=amount*(lerp(X,p[b],w)+ux*h+vx*l-p[out])
    p[out+1]+=amount*(lerp(Y,p[b+1],w)+uy*h+vy*l-p[out+1])
    p[out+2]+=amount*(lerp(Z,p[b+2],w)+uz*h+vz*l-p[out+2])
   }
   // Collar to superior arch, then the short return into the rib cage.
   if(j<=cap){
    const l=shell[0][j],h=shell.length
    const shoulder=footSoft(.22,.96,lateral)
    const length=Math.hypot(X-p[l],Y-p[l+1])*.81
    // u²(1-u) changes only the final tangent, leaving the collar
    // position and slope intact while rounding the acromion.
    const bendX=(X-p[l]-4*sx-length*(nx*s-ts*c))*shoulder
    const bendY=(Y-p[l+1]-4*sy-length*(ny*s+tc*c))*shoulder
    for(let i=1;i<h;i++){
     const n=shell[i][j],t=(bind[n+1]-112.4)/20.6
     const u=t*(1+.45*(1-t)),bump=4*u*(1-u)
     p[n]=m*p[n]+strength*(lerp(p[l],X,u)+bump*(sx+.25*u*bendX))
     p[n+1]=m*p[n+1]+strength*(lerp(p[l+1],Y,u)+bump*(sy+.25*u*bendY))
     p[n+2]=m*p[n+2]+strength*(lerp(p[l+2],Z,u)+bump*((2.65-.18*overhead)*face-.44*lateral))
    }
   }
   if(!j||j>=cap){
    // Interpolate the two returns in material space. A longer
    // axillary wall can align with the humerus without widening
    // the shoulder or pulling the ribs down with a resting arm.
    const col=j===0?0:ringN-j
    for(let pass=0;pass<2;pass++){
     const weight=pass?unfoldRibs:1-unfoldRibs
     if(!weight)continue
     const h=pass?rib.length-1:short,l=rib[h][col]
     // The long return also touches every short row. Compensate for
     // its subsequent blend so that their contributions sum to one.
     const scale=strength*weight/(pass?1:weight+unfoldRibs*(1-strength))
     for(let i=1;i<h;i++){
      const n=rib[i][col],t=i/h,q=t*(1-t),bowl=q*(1-t)
      const amount=scale*footSoft(h,h-5,i)
      const bend=bowl*deflect+q*(t*9-q*13)*overhead
      p[n]+=amount*(lerp(X,p[l],t)-bend*nx-p[n])
      p[n+1]+=amount*(lerp(Y,p[l+1],t)-bend*ny-p[n+1])
      p[n+2]+=amount*(lerp(Z,p[l+2],t)+q*1.5*face-p[n+2])
     }
    }
   }
  }
  for(let i=0;i<fair.length;i++){
   const k=fair[i][0],rows=fair[i][1]
   const x=p[k]-change[3*i],y=p[k+1]-change[3*i+1],z=p[k+2]-change[3*i+2]
   for(let j=0;j<rows.length;j+=2){
    const b=rows[j],w=rows[j+1]
    p[b]+=w*x;p[b+1]+=w*y;p[b+2]+=w*z
   }
  }
  const {mix,tmp}=fit[id]
  for(let pass=0;pass<7;pass++){
   for(let i=0;i<mix.length;i+=4){
    const k=mix[i],a=mix[i+1],b=mix[i+2],weight=.42*strength*mix[i+3]
    for(let u=0;u<3;u++)tmp[i+u]=p[k+u]+weight*(p[a+u]+p[b+u]-2*p[k+u])
   }
   for(let i=0;i<mix.length;i+=4){
    const k=mix[i];p[k]=tmp[i];p[k+1]=tmp[i+1];p[k+2]=tmp[i+2]
   }
  }
  // Apply after smoothing so the moving shoulder cannot transfer
  // its displacement back across the supported edge.
  if(panel)supportPanel(panel.points,tc,ts)
  return strength
 }
 // Linear blends of two nearly opposite skin frames can have a zero
 // determinant. Fit the actual arm sections in material coordinates.
 // Transport the swing and the remaining roll separately. Only replace
 // collapsed sections; retain pressure and muscle relief as residuals.
 const V=THREE.Vector3,Q=THREE.Quaternion
 const tmp=new V(),x=new V(),y=new V(),z=new V(),swing=new Q(),q=new Q()
 const table=Array.from({length:37},()=>({c:new V(),u:new V(),v:new V(),t:new V()}))
 for(let id=1;id<=2;id++){
  const arm=fit[id],arc=arm.arc
  // Uneven sampling at the saddle needs a least-squares basis.
  const gram=new THREE.Matrix3().set(0,0,0,0,0,0,0,0,0),g=gram.elements
  for(const [a,b] of arc){
   g[0]++;g[1]+=a;g[2]+=b;g[3]+=a;g[4]+=a*a;g[5]+=a*b;g[6]+=b;g[7]+=b*a;g[8]+=b*b
  }
  gram.invert()
  arm.basis=arc.map(([a,b])=>new V(1,a,b).applyMatrix3(gram))
 }
 function measure(arm,i){
  const {c,u,v,t}=table[i],ring=arm.bands[i]
  c.setScalar(0);u.setScalar(0);v.setScalar(0)
  for(let j=0;j<ringN;j++){
   const a=arm.basis[j]
   tmp.fromArray(p,ring[j]*3)
   c.addScaledVector(tmp,a.x);u.addScaledVector(tmp,a.y);v.addScaledVector(tmp,a.z)
  }
  t.crossVectors(v,u)
  const area=t.length()
  if(area>.001)t.multiplyScalar(1/area)
  return area
 }
 function preserve(id,pattern){
  if(pattern.blouse||trunk.cuts.some(m=>m.y<166)||rig[id].cuts.some(m=>m.y<178))return
  const arm=fit[id],start=table[0],end=table[36]
  let load=0
  for(let i=0;i<=36;i+=3){
   const area=measure(arm,i)
   const min=lerp(123+34*arm.overhead,82+14*arm.overhead,i/36)
   load=Math.max(load,footSoft(1.01,.8,area/min))
  }
  if(load<.001){arm.roll=null;return}
  for(let i=1;i<36;i++)if(i%3)measure(arm,i)
  // Rigid parts at the two ends provide the tangent frames. A swing
  // about the intervening axis does not accumulate any axial spin.
  if(start.t.lengthSq()<.5||end.t.lengthSq()<.5)return
  swing.setFromUnitVectors(start.t,end.t)
  x.copy(start.u).normalize().applyQuaternion(swing)
  let twist=Math.atan2(tmp.crossVectors(x,end.u).dot(end.t),x.dot(end.u))
  if(Math.abs(arm.roll)>2.43&&Math.abs(twist)>2.56&&twist*arm.roll<0)twist+=Math.sign(arm.roll)*2*Math.PI
  arm.roll=clamp(twist,-4.32,4.32)
  for(let i=1;i<36;i++){
   const w=i/36,t=w*w*(3-2*w)
   const amount=load*footSoft(0,7,i)*footSoft(36,28,i)
   const {c,u,v}=table[i]
   const ca=Math.cos(t*arm.roll),sa=Math.sin(t*arm.roll)
   q.identity().slerp(swing,t)
   x.copy(start.u).normalize().applyQuaternion(q)
   y.copy(start.t).applyQuaternion(q)
   z.crossVectors(x,y)
   // Preserve the graded taper and the elliptic section rather than
   // multiplying the shrunken vertices by an unbounded scale factor.
   const width=lerp(clamp(start.u.length(),10.1,12.2),clamp(end.u.length(),8.8,10.6),t)
   const depth=lerp(clamp(start.v.length(),12.1,14.6-1.4*arm.overhead),clamp(end.v.length(),9.9,12.1),t)
   const ring=arm.bands[i]
   for(let j=0;j<ringN;j++){
    const k=3*ring[j],a=arm.arc[j][0],b=arm.arc[j][1]
    const ax=width*a*ca+depth*b*sa,az=depth*b*ca-width*a*sa
    const residual=1-.35*amount
    p[k]+=amount*(ax*x.x+az*z.x-a*u.x-b*v.x)+(c.x+a*u.x+b*v.x-p[k])*(1-residual)
    p[k+1]+=amount*(ax*x.y+az*z.y-a*u.y-b*v.y)+(c.y+a*u.y+b*v.y-p[k+1])*(1-residual)
    p[k+2]+=amount*(ax*x.z+az*z.z-a*u.z-b*v.z)+(c.z+a*u.z+b*v.z-p[k+2])*(1-residual)
   }
  }
 }
 function roundFold(id){
  // The ribs and upper arm share a short edge. With the arm down
  // their first rows can leave that edge in nearly the same direction.
  // Blend the tip towards the chord, in the local frame of this fold.
  const {rib,bands}=fit[id]
  for(let j=1;j<bridgeN;j++){
   const k=rib[0][j],a=rib[1][j],b=3*bands[1][ringN-j]
   const ax=p[a]-p[k],ay=p[a+1]-p[k+1],az=p[a+2]-p[k+2]
   const bx=p[b]-p[k],by=p[b+1]-p[k+1],bz=p[b+2]-p[k+2]
   const m=Math.sqrt((ax*ax+ay*ay+az*az)*(bx*bx+by*by+bz*bz))
   const w=.39*footSoft(-.94,-.44,(ax*bx+ay*by+az*bz)/Math.max(.001,m))
   p[k]+=w*(ax+bx);p[k+1]+=w*(ay+by);p[k+2]+=w*(az+bz)
  }
 }
 const unfold=(frames,tc,ts,outfit,raised)=>{
  if(outfit.blouse||trunk.cuts.some(q=>q.y<166))return
  for(let id=1;id<=2;id++){
   if(rig[id].cuts.some(m=>m.y<178))continue
   raised[id]=Math.max(raised[id],sweep(id,frames[id][128],tc,ts,outfit))
  }
 }
 unfold.preserve=preserve
 // A ring may keep its area even when one short course turns back
 // into the previous ring. Keep the signed advance across each edge
 // positive without changing the girth or pulling the rig into place.
 unfold.fair=(id,r,pattern)=>{
  if(pattern.blouse||trunk.cuts.some(m=>m.y<166)||rig[id].cuts.some(m=>m.y<178))return
  roundFold(id)
  if(r.c*r.cp>.55)return
  const bands=fit[id].bands
  const minStep=.08
  for(let pass=0;pass<3;pass++){
   let changed=false
   for(let i=0;i<36;i++){
    const ring=bands[i],next=bands[i+1]
    let cx=0,cy=0,cz=0
    for(let j=0;j<ringN;j++){
     const k=3*ring[j]
     cx+=p[k];cy+=p[k+1];cz+=p[k+2]
    }
    cx/=ringN;cy/=ringN;cz/=ringN
    for(let j=0;j<ringN;j++){
     const a=3*ring[j],b=3*ring[(j+1)%ringN],c=3*next[j]
     const x=p[a],y=p[a+1],z=p[a+2],u=p[b]-x,v=p[b+1]-y,w=p[b+2]-z
     const nx=(y-cy)*w-(z-cz)*v,ny=(z-cz)*u-(x-cx)*w,nz=(x-cx)*v-(y-cy)*u
     const h=(p[c]-x)*nx+(p[c+1]-y)*ny+(p[c+2]-z)*nz
     const n=nx*nx+ny*ny+nz*nz
     if(n<1e-8||h>0&&h*h>minStep*minStep*n)continue
     const shift=(minStep*Math.sqrt(n)-h)/n
     // The first row is welded to the trunk. Share later corrections
     // equally so a compressed course cannot push the whole arm.
     const part=i?.5:0
     p[a]-=nx*shift*part;p[a+1]-=ny*shift*part;p[a+2]-=nz*shift*part
     p[c]+=nx*shift*(1-part);p[c+1]+=ny*shift*(1-part);p[c+2]+=nz*shift*(1-part)
     changed=true
    }
   }
   if(!changed)break
  }
 }
 return unfold

}


// The scapulae glide on the rib cage and rotate upward as each
// humerus rises. Use the upper thoracic material frame, so that
// rolling the carrier never counts as a shrug or protraction.
function makeBackSurface(rows,base,p){
 const {abs,exp}=Math,bell=x=>exp(-x*x)
 const surface=[],blades=[null,{},{}]
 const smooth=footSoft
 for(let j=0;j<rows.length;j++){
  const {id,x,y,z}=rows[j],w=abs(x)
  if(id!==3||y<=108||y>=264||z>=-2||w>=38)continue
  const mask=smooth(-2,-15,z)*smooth(38,27,w)*smooth(108,121,y)*smooth(264,239,y)
  if(!mask)continue
  // The groove is shallow over the thorax. Paraspinal columns
  // broaden as they pass the lower rib margin and meet the sacrum.
  const lumbar=bell((y-211)/32),rib=bell((y-167+.43*w)/12)
  const ridge=bell((w-6.1-1.4*lumbar)/(4.9+1.4*lumbar))
  const line=bell(x/(3.3+1.22*lumbar+.83*rib))
  const crest=bell((y-224-.61*w)/9.5)*bell((w-18)/12)
  const column=((.48+.39*lumbar)*ridge-(.62+.30*lumbar)*line)*
   (1-.26*bell((y-180)/13)-.23*smooth(224,250,y))
  const spine=.17*bell(x/2.15)*Math.cos((y-118)*.62)*smooth(208,155,y)
  const shoulder=bell((y-113-.43*w)/9)*bell((w-11)/12)
  const flank=bell((w-26+.34*(y-160))/7)*bell((y-166)/25)
  const hollow=bell((y-234)/4.2)*bell((w-12)/3.5)
  const relief=column+spine+.79*shoulder+.63*flank+.52*crest-.55*hollow+
   .44*rib*smooth(4,17,w)-.53*bell((y-181+.48*w)/10)*smooth(5,20,w)
  surface.push(3*(base+j)+2,x,y,mask,relief,lumbar*(.4*ridge+.25*line),0)
 }
 const mesh=Float32Array.from(surface)
 function articulate(r,id){
  const b=blades[id],cut=rig[id].mark?.y<145||trunk.cuts.some(q=>q.y<162)
  const reach=cut?0:r.sp,lateral=cut?0:-r.s*r.cp*side(id)
  const y=cut?1:r.c*r.cp
  const tilt=cut?0:rig[id].main?.clavicle||0
  if(abs(b.reach-reach)<.0005&&abs(b.y-y)<.0005&&abs(b.side-lateral)<.0005&&abs(b.tilt-tilt)<.0005)return false
  b.reach=reach;b.y=y;b.side=lateral;b.tilt=tilt
  const lift=smooth(.89,-.86,y),out=smooth(-.5,.62,lateral)
  const overhead=overheadReach(y,reach)
  // Use the same upward rotation phase as the physical socket.
  const rotation=bladeTravel(y,overhead)
  const glide=reach*3.7+out*.78+1.32*overhead+(1.67-3.35*smooth(.16,1,rotation))*rotation
  b.x=18.3+glide+1.24*lift;b.height=139.5-6.3*lift-1.13*reach-1.84*overhead-1.15*rotation-15*(tilt-.28*overhead)
  const angle=.038+lift*(.48+.21*out)-.09*reach+.21*overhead+.23*rotation
  b.co=Math.cos(angle);b.sn=Math.sin(angle)
  b.gain=1-.22*reach+.16*lift
  return true
 }
 // Compact, C1-continuous relief in blade coordinates. Its inferior
 // angle travels laterally on elevation. The medial border and the
 // narrow hollow next to it move together, with no normal-map slip.
 function lobe(x,y){
  const a=1-x*x-y*y
  return a>0?a*a:0
 }
 function contour(b,w,y){
  const x=w-b.x,t=y-b.height
  const u=x*b.co-t*b.sn,v=t*b.co+x*b.sn
  const inner=u+6.5-.11*v
  const blade=1.49*lobe(u/12.4,v/20)+.61*lobe((u+1.8)/6.6,(v-10)/8.3)
  const edge=.64*lobe(inner/3.9,(v+1.4)/15)-.49*lobe((inner+3.74)/3.85,v/15)
  const ridge=.63*lobe((u-2)/13,(v+5.3+.24*u)/4.6)
  return (blade+edge+ridge)*b.gain*smooth(2,9,w)*smooth(37,26,w)
 }
 return function pose(frames,fit){
  if(fit.blouse)return
  const left=articulate(frames[1][128],1),right=articulate(frames[2][128],2)
  const spine=spineCurve(trunk.upper)
  const curve=spine?clamp(spine.rows[58].tz-spine.rows[115].tz,-1,1):0
  const weight=fit.outerTop!=='none'?(fit.visibleTop==='tee'?.56:.32):fit.visibleTop==='tank'?.78:1
  for(let i=0;i<mesh.length;i+=7){
   const x=mesh[i+1],y=mesh[i+2]
   if(y<166&&(x<0?left:right))mesh[i+6]=contour(blades[x<0?1:2],abs(x),y)
   p[mesh[i]]-=weight*mesh[i+3]*(mesh[i+4]+mesh[i+5]*curve+mesh[i+6])
  }
 }
}

function makeTailor(pattern,geo,bind,rest,local,p,N,region,pool){
 const {rows,base,end,index}=pattern,section=geo.attributes.section.array
 const {PI,sin,cos,abs,exp,sqrt}=Math
 const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
 const bell=x=>exp(-x*x)
 const relief=pool.take(Float32Array,rows.length*3)
 const weights=new Float32Array(rows.length),driver=pool.take(Uint8Array,rows.length)
 const transport=pool.take(Float32Array,rows.length),rootRoll=new Float64Array(7)
 const girdle=pool.take(Float32Array,rows.length),fan=pool.take(Float32Array,rows.length)
 const deltoid=[null,[],[]],axilla=[null,[],[]]
 // The support row, transition to the shoulder, pressure weights and
 // distance from the torso axis depend on the pattern, not the pose.
 const blend=pool.take(Float64Array,rows.length*8),partId=pool.take(Uint8Array,rows.length)
 // The section offset, pressure coefficient and two blend weights
 // depend only on the selected pattern. Rebuild on dressing, not on drag.
 let clothAxes
 
 for(let j=0;j<rows.length;j++){
  const {x,y,z,id}=rows[j],i=base+j,k=i*3
  rest[k]=x;rest[k+1]=y;rest[k+2]=z
  const w=abs(x),arm=y<175
  const idHint=arm?(x<0?1:2):(x<0?5:6)
  // A continuous shoulder field crosses the shared saddle. The medial
  // sleeve can stretch down the arm while the chest falls back towards
  // the sternum. Never switch abruptly between two competing weights.
  let weight
  if(arm){
   const share=shoulderShare(w,y,id!==3)
   girdle[j]=share*smooth(18,49,w)*smooth(106,119,y)*smooth(153,124,y)
   fan[j]=share*smooth(34,54,w)*smooth(111,124,y)*smooth(154,132,y)*smooth(-18,6,z)
   if(w>15&&y>108&&y<169){
    // Wrap the cap in the plane of elevation. The clavicle has
    // less travel than the outside of the arm. Taper out before
    // reaching the original scan at the lower end of the sleeve.
    const shell=share*smooth(15,36,w)*smooth(108,115,y)*smooth(169,134,y)
    const clavicle=(1-.43*smooth(35,16,w))*(1-.34*smooth(125,114,y)*smooth(39,28,w))
    const arc=11.65*Math.tanh((y-126.6)/8.75)-.16-4*smooth(126,140,y)*smooth(40,56,w)
    deltoid[idHint].push(k,x-43.3*side(idHint),z+3,shell*clavicle*arc,share*smooth(21,34,w)*smooth(109,119,y)*smooth(169,154,y))
   }
   if(y>132&&y<169&&w>5){
    const sleeve=id<3
    // This constraint only closes the fold next to the upper arm.
    // Across the front panel the pressure is already transferred
    // through the two tissue layers and the garment chart.
    const scale=smooth(132,138,y)*smooth(169,156,y)*(sleeve?1:smooth(46,36,w)*smooth(14,28,w))
    if(scale>0)axilla[idHint].push(k,sleeve?1:-1,scale,.33*smooth(133,138,y))
   }
   const head=smooth(18.7,51.5,w)*smooth(105,145,y+.38*(w-43))
   const inside=smooth(51,35,w)
   const spread=smooth(133,167.5,y)
   const insert=lerp(spread,clamp((y-133)/34,0,1),.64*inside*smooth(133,136,y))
   weight=id===3?share*head*smooth(160,133,y):lerp(share*head,1,insert)
  }else{
   // The saddle uses shorter courses near the medial thigh. Measure
   // its flexion by distance from the arch, not by course count.
   girdle[j]=smooth(239,282,y)*smooth(31,0,w)
   const span=clamp((y-280.04)/34.96,0,1)
   const centre=id===3?0:lerp(span,smooth(280.04,315,y),.31)
   weight=lerp(centre,smooth(235,305,y),smooth(0,31,w))
  }
  driver[j]=id===3?(weight>.0001?idHint:0):id
  weights[j]=weight
  transport[j]=arm?.68*smooth(169,135,y):0
  bind[k+1]=y
  section[4*i]=id;section[4*i+1]=0;section[4*i+2]=z;section[4*i+3]=-1
 }
 for(const i of [1,2]){
  deltoid[i]=Float32Array.from(deltoid[i])
  axilla[i]=Float32Array.from(axilla[i])
 }
 const join=makeTailorSeams(pattern,bind,rest,p,N,region,pool)
 const raised=new Float64Array(3)
 const tissueMotion=bodyTissue.mount(rest,bind,region,base,end,pool)
 // The support map uses the same pressure coefficients as dress().
 // Start with the unposed panel so repeated contacts cannot accumulate
 // the transverse displacement or stretch the lower edge of a shirt.
 function contactFront(pos,home,fit){
  const scan=fit.blouse
  for(let i=0;i<home.length;i+=4){
   const k=home[i],x=home[i+1],y=home[i+2],z=home[i+3]
   if(scan){
    const w=rest[k]
    pos[k]=x+Math.sign(w)*samplePad(trunkPadding,w,(y-109)/116)*Math.min(1,abs(w)/27)
    pos[k+1]=y;pos[k+2]=z
   }else{
    const j=k/3-base,h=8*j,sign=blend[h+5],q=blend[h+6],l=q|0
    const pad=sign<0?trunkPadding.left.d:trunkPadding.right.d
    const force=lerp(pad[l],pad[Math.min(samples,l+1)],q-l)*blend[h+4]
    const drift=clamp(sign*force*.22,-1.45,1.45),gain=relief[3*j]
    pos[k]=x+sign*force*blend[h+2]+gain*drift
    pos[k+1]=local[k+1]
    pos[k+2]=z-gain*abs(drift)*.34
   }
  }
  tissueMotion(pos,scan,fit,true)
 }
 // The top, V-shaped waistband and leg openings are measured on the
 // same continuous torso and thigh rows. Their shader uses these same
 // seam curves in raw coordinates, including on the back.
 // Evaluate each half once in rest space, before joining the waistband.
 // The four base blocks and one reusable variation buffer serve every
 // combination. No vertices from a live pose enter this cache.
 const grades=[]
 function grade(style,top,garment){
  const flag=top?1:2
  const tank=garment==='tank'
  const jean=garment==='denim',safety=garment==='biker'
  // Linings can use the same pattern number as bare skin. Cache the
  // unsupported profile separately so dressing order cannot imprint it.
  const exposed=top&&garment==='none'
  const key=exposed?7:jean?5:safety?6:top&&(style===1||style===2||tank)?0:style
  const slot=grades[key]??={data:new Float64Array(3*rows.length),ready:0}
  if(!key&&slot.garment!==garment){slot.ready=0;slot.garment=garment}
  if(slot.ready&flag)return slot.data
  const gym=style===2,light=style>=3,blank=style===4
  const cutPoint={}
  for(let j=0;j<rows.length;j++){
   const v=rows[j],{x,y,z,id,shift}=v,i=j+base
   if((y<218.5)!==top)continue
   const d=x<0?-1:1,w=abs(x)
   const a=Math.atan2(.69*x,z),sa=sin(a),ca=cos(a),front=smooth(-1,14,z)
   let X=x,Y=y+(v.rise||0),Z=z
   // Round the deltoid over the humeral head on both sides. Retain
   // a shallow groove as it meets the pectoral fold and tapers off.
   if(w>25&&y>112&&y<163){
    const cap=smooth(112,124,y)*smooth(163,137,y)*smooth(25,36,w)
    const radial=z+3+.21*(y-128),dir=Math.tanh(radial/7)
    const crest=bell((w-42-.22*(y-126))/8.6)
    const lobe=crest*bell((y-132-.11*radial)/14.8)
    const fold=bell((w-32.5-.36*(y-124))/3.85)*bell((y-126)/10)
    Z+=cap*dir*(1.36*lobe-.52*fold)
    X+=cap*d*bell((w-54)/6.8)*(.62*bell((y-133)/7.8)-.47*bell((y-144)/9.6))
   }
   // Lay the volume over the rib cage, measured across the sternum
   // and along each oblique chest wall. The upper pole has a longer
   // slope to the clavicle; the shorter lower return meets the band.
   // The sides carry a little more of the weight when lying supine.
   if(id===3&&y<241){
    const q=w-18.35-.064*(y-150)
    const h=y-152.25-.069*q
    const u=q/(q<0?14.65:16.1),v=h/(h<0?20.35:11.75)
    const d2=1-u*u-v*v
    // A smooth roll-off at the footprint avoids a sphere seam or a
    // discontinuity of the normal at the support panel.
    const bowl=sqrt(.5*(d2+sqrt(d2*d2+.086)))
    const side=smooth(.8,10.8,w)*smooth(36.2,29.5,w)
    const fall=front*smooth(112,135,y)*smooth(170,161.3,y)
    const settled=fall*side*bowl
    const cradle=y-164.55+.0205*(w-16.3)**2
    const shelf=front*side*bell(cradle/2.02)
    const bridge=front*bell(w/6.6)*bell((y-149.4)/14.1)
    const sling=front*bell((w-26.3+.14*(y-142))/7.35)*bell((y-141.5)/12.68)
    const ribbon=front*smooth(1,7,w)*smooth(34,23,w)
    const clavicle=y-125.37+.232*w+.0049*(w-15.7)**2
    const muscle=(.73*bell(clavicle/1.51)-.42*bell((clavicle+2.74)/2.58))*ribbon
    relief[3*j]=settled
    // A common chest-wall footprint under every layer of cloth.
    // The oblique upper attachment continues into the axillary fold.
    const axillary=front*bell((w-26.4+.23*(y-146))/6.1)*bell((y-143.5)/13.6)
    const slope=side*front*bell((y-154)/11.8)*bell((w-21.5)/11.9)
    const pressure=tank?9.3:blank?10.35:light?11.16:gym?8.88:8.97
    Z+=1.14*slope+.73*axillary-.24*bridge
    X+=d*(.51*axillary+.43*slope)
    Z+=settled*pressure+.78*sling-shelf*(light?.71:.29)
    Z+=tank?2.61*bridge:blank?.64*bridge:light?-bridge*1.6:bridge*(gym?3.89:4.33)
    Z+=muscle*(light?1:.46)-.64*front*bell(w/3.56)*bell((y-124)/3.51)
    X+=d*smooth(1,23,w)*(settled*(light?2.63:1.79)+.58*sling)
    if(exposed&&front&&w<36&&y>123&&y<176){
     // Redistribute the standing volume below the long upper slope.
     // The lateral attachment turns up before it meets the arm. Retain
     // the fixed rib outline and the original size grading at the rim.
     const pad=front*smooth(1,6,z)*smooth(123,136,y)*smooth(176,169,y)*smooth(36,29,w)
     const breast=bell((w-16.6-.025*(y-151))/14)
     const slack=bell((y-142.2)/9.3)*breast
     const sternum=bell(w/6.3)*bell((y-150.5)/13.8)
     const fold=y-167.15+.046*(w-15.4)**2
     const roll=bell((fold+6.7)/6.38)*bell((w-15.64)/10.8)
     const crease=bell(fold/2.05)*bell((w-15.8)/12.8)
     const inner=bell((w-8.5)/4.76)*bell((y-151)/10.4)
     const lateral=bell((w-27.5)/6.4)*bell((y-151)/12.7)
     const dome=bell((y-153)/9)*bell((w-16.7)/9.3)
     Z+=pad*(-1.79*slack-2.16*sternum+2.99*roll-.83*crease+.4*inner+.44*lateral+.49*dome)
     X+=d*pad*smooth(0,10,w)*(-1.02*breast*bell((y-152)/11.6)+.54*lateral)
    }
    // Model one continuous abdominal surface across the former shirt
    // join. Obliques and lower costal margins fade before the side seam.
    const wall=smooth(163,182,y)*smooth(241,222,y)*front
    const central=wall*bell(x/20.44)
    const rib=y-176.26-.49*w+.0042*w*w
    const flank=w-19.7-.0067*(y-191)**2
    const iliac=y-229.6+.57*w
    // The superior fold projects slightly, the lower wall slopes
    // back to a shallow central knot. No separate cap or colour patch.
    const bottom=y-205.28+.072*x
    const across=x+.085*sin(bottom*1.71)-.028
    const pit=(across/(.97+.11*Math.tanh(bottom*1.72)))**2+(bottom/1.74)**2
    relief[3*j+1]=central
    relief[3*j+2]=wall*smooth(11,29,w)
    // Keep the oblique sides flatter than the midline as the abdominal
    // wall widens over the pelvis. The lower dome blends into both charts.
    const belly=1.81*bell((y-211.6+.0058*x*x)/18.7)*bell(x/20.5)
     +.59*bell((y-221+.14*w)/12.8)*bell((w-14)/12)
    const line=.63*bell((w-8.58)/6.53)-.33*bell(x/2.68)
    const flats=.64*bell(rib/4.62)*smooth(30,16,w)-.34*bell((rib-4.76)/3.25)
    const sides=.37*bell((flank-4.79)/5.7)-.48*bell(flank/3.71)-.43*bell(iliac/2.72)*smooth(10,26,w)
    const hood=bell((bottom+1.17-.33*across*across)/.46)*bell(across/1.22)
    const floor=bell((bottom-.59)/.52)*bell((across-.12)/.54)
    const channel=bell((across+.105)/.51)*bell((bottom+.17)/1.23)
    const edge=.395*exp(-pit*.34)-1.69*exp(-pit)+.358*hood+.475*floor-.628*channel
      -.175*bell((bottom+.65-.29*across*across)/.32)*bell(across/1.15)
    const ease=tank?lerp(.43,1,smooth(197,218,y)):light?1:gym?.31:.23
    Z+=wall*ease*(belly+line*bell((y-190.9)/22.2)+flats+sides+edge*(light&&!tank?1:0))
    X-=d*.48*smooth(19,31,w)*bell((y-191)/12.74)
   }
   if(id===3&&top&&!blank){
    if(light){
     const edge=panelEdges(x,y,z,id,'underwear')
     const hem=underBand(w,front)-y
     const trim=.43*bell((edge-.7)/.72)+.19*bell((edge-1.85)/.61)
     const strap=w-20.6-.038*(y-120.)
     const dart=w-21.5-.35*(y-136)+.014*(y-141)**2
     const bow=bell(x/2.81)*bell((y-145.27)/2.48)
     const tape=.58*bell((hem-3.79)/1.07)+.21*bell((hem-1.46)/.83)
     const frame=Math.max(abs(strap)-1.74,abs(y-119.1)-1.12)
     const band=bell((dart-.25)/.83)*smooth(134,147,y)
     const pressure=.21*bell((hem+1.2)/1.53)*smooth(14,31,w)
     const wire=y-164.55+.0205*(w-16.3)**2
     const support=.32*bell((wire-.74)/1.01)*smooth(1,6,w)*smooth(30,26,w)
     const depth=smooth(-1.21,.95,edge)*(.87+.052*cos(a*15)+tape+front*(.31*band+.75*bow+.54*bell(frame/.77)+support))+trim-pressure
     X+=depth*sa;Z+=depth*ca
    }else{
     cutPoint.x=X;cutPoint.y=Y;cutPoint.z=Z
     cutwork.jacket(garment,v,cutPoint)
     X=cutPoint.x;Y=cutPoint.y;Z=cutPoint.z
    }
   }else if(id<3){
    const center=43.3+(y-128)*7.2/65,u=x*d-center
    const dz=z+3+(y-128)*14/65
    if(!light){
     cutPoint.x=X;cutPoint.y=Y;cutPoint.z=Z
     cutwork.sleeve(garment,v,u,dz,cutPoint)
     X=cutPoint.x;Y=cutPoint.y;Z=cutPoint.z
    }
    section[i*4+1]=u;section[i*4+2]=dz
   }else if(blank){
    // The undecorated figure uses the same uninterrupted base surface.
    // No garment ease, fasteners, raised edging or fabric contact.
    if(id>3){
     section[4*i+1]=shift;section[4*i+2]=z+3+11*(y-278)/114
    }
   }else if(light){
    // One cut and one thickness field for the waistband, the saddle
    // and both moving leg openings, including their shared vertices.
    const edge=panelEdges(x,y,z,id,'underwear')
    const band=y-229.8-5.16*bell(w/19)*front+2.44*smooth(31,49,w)
    const welt=.52*bell((band-3.48)/1.45)+.38*bell((edge-.84)/1.16)
    const dart=w-24+(y-237)*(.42-.0024*(y-237))
    const panel=.27*bell(dart/1.14)*front*smooth(1.8,5,band)
    const wrap=smooth(247,279,y)*smooth(25,5,w)
    const depth=(.84+.86*welt+panel+.068*cos(18*a)*(1-wrap))*smooth(-1.26,1.05,edge)
      -.16*bell((edge+1.04)/1.46)
    const radial=depth*(1-wrap*bell((z+2.4)/17.5))
    X+=radial*sa*smooth(0,7,w)
    Z+=radial*lerp(ca,Math.tanh((z+2.4)/12.7),wrap)+.54*front*bell(w/7.55)*bell((y-271.86)/6.21)
    if(id>3){
     section[4*i+1]=shift;section[4*i+2]=z+3+11*(y-278)/114
    }
   }else if(id===3){
    const belt=smooth(217.5,220,y)*smooth(233,230,y)
    const trim=bell((y-219.4)/1.04)+bell((y-231.1)/1.02)
    const waist=safety?smooth(217.5,221,y)*smooth(231,228.5,y)*1.26+.49*bell((y-229.7)/1.26):
     belt*1.36+trim*1.02
    const fold=(sin(16*a-2.8)*.39+sin(26*a+2.57)*.23)*(safety?.28:1)
    const pocket=.47*bell((y-219.2-w*.43)/2.12)*smooth(12,30,w)*front
    const gather=y-244.7+.53*(w-17)-.008*(w-17)**2+1.54*d
    const bias=bell(gather/2.33)-.64*bell((gather-3.08)/2.22)
    const pocketRidge=bell((y-221.8-.49*w)/1.54)*smooth(13,26,w)
    let depth=1.87+waist*(safety?.52:1)+.92*fold*smooth(225,244,y)
    if(jean){
     // The front and rear pockets follow the stitch charts in denimPanel.
     // Ease their thickness out before the shared leg and waistband rows.
     const entry=y-230.9-.87*(w-19)+.012*(w-19)**2
     const facing=smooth(17,22,w)*smooth(45,39,w)*smooth(230,235,y)
     const mouth=.67*bell((entry-1.38)/1.36)-.39*bell((entry+.62)/1.08)
     const px=w-22.2-.117*(y-251),py=y-254+.157*(w-22.2)
     const border=Math.max(abs(px)-11.9,-py-13,py+.43*abs(px)-14)
     const patch=.54*smooth(1.4,-1.12,border)+.27*bell((border+.62)/1.42)
     const seat=smooth(-3,-16,z)
     depth+=front*(facing*mouth+.61*smooth(8,24,w)*bias)
       +seat*(patch+.28*bell((y-239.48+.214*w)/1.61))*smooth(278,268,y)
    }else if(!safety)depth+=pocket+front*smooth(8,24,w)*(.76*bias+(gym?.06:1.1)*pocketRidge)
    X+=depth*sa;Z+=depth*ca
    if(gym){
     const rib=(safety?.075:.36)*sin(a*43)*belt+(safety?.09:.34)*bell((y-225.18)/.87)
     Z+=ca*rib;X+=sa*rib
    }else{
     const buckle=Math.max(w-5.8,abs(y-224.46)-3.27)
     const loop=smooth(2.27,1.24,abs(w-25.1))*bell((y-224.7)/5.85)
     Z+=front*(1.24*bell(buckle/.98)+.86*bell((w-17.72)/1.44)*bell((y-224.5)/1.43)+1.68*loop)
    }
   }else{
    const center=26-(y-278)*4/114,u=x*d-center
    const dz=z+3+11*(y-278)/114,theta=Math.atan2(u,dz)
    const cutoff=jean||safety?shortsLine(jean,w,z):gym?306.74-2.25*shift:311.37
    const cuff=bell((y-cutoff+3.1)/2.7)
    const hem=bell((y-cutoff+.8)/1.04)
    const blend=v.anchor,s=sin(theta)
    // Spread the folded binding over several rows. On the inside of a
    // raised knee a one-row drop can turn the facing back into the leg.
    const facing=smooth(27,14,w)
    // Denim has an extra layer in the turned hem. Blend its thickness
    // across the neighbouring courses on the compressed inner thigh.
    const extra=jean?.95*smooth(35,16,w):0
    const taper=smooth(cutoff+1.18+.87*facing+extra,cutoff-1.14-1.64*facing-extra,y)
    const ripples=.39*cos(9*theta+y*.054)+.19*cos(16*theta-2.17)+.16*sin(5*theta-y*.214)
    const arc=y-cutoff+12.3+.32*u+.71*cos(u*.24)+.82*d
    const slack=bell(arc/3.32)-.62*bell((arc-4.19)/2.49)
    const soft=Math.max(facing*smooth(12,1,cutoff-y),smooth(30,19,w)*smooth(301,290,y))
    // A folded woven cuff holds its shape. Elastic knit has a flatter
    // return with little gathering, even on the outside of the thigh.
    const release=lerp(.4,1,smooth(2,17,w))*(1-.76*soft)
    const yarn=safety?.21:jean?.77:1
    // Thin only the turned denim on the inside of a flexed leg.
    const facingEase=(cuff*.59+hem*(.81-.49*soft))*(jean?1-.43*soft:1)
    const ease=((gym?2.13:2.31)+facingEase+(ripples*1.08+.92*slack)*release*yarn)*taper
    const vX=lerp(sa,d*s,blend)*smooth(.04,12,w)
    X+=vX*ease;Z+=lerp(ca*smooth(0,12,Math.hypot(.69*x,z)),cos(theta),blend)*ease
    section[4*i+1]=shift;section[4*i+2]=dz
   }
   // Follow the roll of the shared gusset. At the bottom its normal
   // points along Y; projecting fabric radially in XZ there would send
   // neighbouring courses to opposite sides of the same body row.
   if(!blank&&y>256&&y<296&&w<15){
    const gusset=smooth(256,275,y)*smooth(296,281,y)*smooth(15,2,w)
    const nz=Math.tanh((z+2.4)/13),ny=1-nz*nz
    const cloth=light?.84*smooth(-1.26,1.05,panelEdges(x,y,z,id,'underwear')):gym?2.07:2.18
    const shell=gusset*cloth*gussetScale(nz)
    X=lerp(X,x,gusset)
    Y+=shell*ny
    Z=lerp(Z,z,gusset)+shell*nz
   }
   // At the armhole there is no room to add the full ease of both
   // the bodice and the sleeve. Taper their facing layers together.
   if(!light&&y<174){
    const release=smooth(133,141,y)
    const inner=smooth(122,133,y)*smooth(171,159,y)*smooth(18,32,w)*smooth(48,39,w)
    const meet=inner*smooth(20,10,abs(z+2.25+.11*(y-133)))
    X=lerp(X,x+d*(id===3?-.1:.6*release),meet)
    Z=lerp(Z,z,meet*.89)
   }
   // The scan narrows quickly towards the neck. Project trim along
   // the front instead of pulling the shoulder sideways at a sharp UV
   // angle. Fade the rise on the top where a row spans the full slope.
   if(id===3&&y<127){
    const s=smooth(112,123,y),t=smooth(111.8,119.6,y)
    X=lerp(x,X,light?.025+.32*s:s)
    Z=lerp(z,Z,t)
   }
   // Landmark sections in the rest pose. Separate the lumbar arch,
   // iliac crest, upper pelvis and posterior projection so a change in
   // depth never scales the thigh or pinches the waistband.
   if(y>150&&y<313&&id>=3){
    const flank=smooth(6,32,w)
    const back=smooth(-1,-17,z),frontHip=smooth(3,19,z)
    const lumbar=bell((y-193.1)/20.6)
    const iliac=bell((y-221.7+.11*w)/11.8)
    const flare=bell((y-255.7)/13.8)
    const waist=-.69*lumbar+.48*bell((y-208.7)/8.3)
    const outer=.84*iliac-.55*bell((y-238.4)/11.5)+.74*flare
    const sidewall=smooth(150,166,y)*smooth(305,292,y)
    X+=d*flank*sidewall*(waist+outer)*(.53+.47*smooth(20,35,w))
    const sacrum=bell(x/8.8)*bell((y-237.8)/16.7)
    const crown=bell((w-20.3)/16.7)*bell((y-260.6+.091*w)/21.86)
    const transition=bell((y-273.61-.22*w)/6.5)*bell((w-21.3)/14.7)
    const centre=bell(x/6.36)*bell((y-261)/17.7)
    const crease=bell((y-248.4+.46*w)/5.6)*bell((w-27.)/11.8)
    const rim=bell((w-23.36-.18*(y-215.))/6.81)
    // The lower abdominal wall rolls towards the oblique leg opening.
    // Carry it over the pelvis/leg chart boundary in material space.
    const lower=1.48*bell((y-239.6+.11*w)/18.2)*bell(x/21.9)
    const socket=bell((y-279.75+.65*w-.0042*(w-12)**2)/5.31)*bell((w-26.8)/13.54)
    // Sweep the envelope into the proximal hamstrings. The saddle
    // spans both leg charts and has its own independent arch height.
    const apron=smooth(256,274,y)*smooth(305,282,y)
    const inner=smooth(18,2,w)*apron
    const adductor=bell((w-14.8)/9.46)*bell((y-286.25+.38*w)/12.5)
    const lift=inner*bell((z+2.4)/16.7)
    Y-=2.18*lift
    X+=d*(.81*back*crown+.59*outer*flank*sidewall-.43*adductor*smooth(0,11,w))
    Z+=.82*frontHip*adductor-.73*inner*Math.tanh((z+2.4)/14)
    const shape=3.33*lumbar+1.02*sacrum-9.76*crown+1.73*transition+2.13*centre
    Z+=sidewall*(back*shape+frontHip*(.84*iliac*rim-.59*crease-.51*lumbar+.98*lower-.54*socket))
   }
   if(!top&&!light&&!safety){
    cutPoint.x=X;cutPoint.y=Y;cutPoint.z=Z
    cutwork.shorts(garment,v,cutPoint)
    X=cutPoint.x;Y=cutPoint.y;Z=cutPoint.z
   }
   slot.data[3*j]=X;slot.data[3*j+1]=Y;slot.data[3*j+2]=Z
  }
  slot.ready|=flag
  return slot.data
 }
 // Allow the front of the cloth to turn under the seam gradually.
 // The original flat pattern has far more rows along the two openings
 // than at their junction. Narrowing the join alone makes a deep V.
 // Bake the extra path length once, in the same frame as the pattern.
 let seamAllowance,seamStencil,gussetDrivers
 function turnAllowance(list,k,row,x,y,z,length,extended){
  const v=z+2.4,w=abs(x)
  const extra=extended?0:length*smooth(250,272,row.y)*smooth(317,279,row.y)*
   smooth(14,2.5,abs(row.x))*bell((row.z+2.4)/15)
  const u=y+extra-265
  // A rounded turn, tangent to both panels. Only take up inward
  // slack. Preserve the outside contour and the original edge UVs.
  const radius=Math.cbrt(abs(u/(16.3+length))**3+abs(v/24.7)**3)
  const slack=1-radius,soft=.064
  const pad=slack<=-soft?0:slack>=soft?slack:(slack+soft)**2/(4*soft)
  const weight=smooth(-4,8,z)*smooth(258,270,y+extra)*smooth(301,288,y+extra)*smooth(13,4,w)
  const gain=.96*weight*pad/Math.max(.25,radius)
  const fan=(extended?2.6:1.8)*row.anchor*smooth(0,10,v)*smooth(20,11,z)*
   smooth(295,283,y+extra)*smooth(11,3,abs(row.x))
  if(extra||gain||fan)list.push(k,Math.sign(row.x)*fan,extra+gain*u,gain*v)
 }
 function cut(fit){
  cachedLegs=false
  lastStyle=null;panelsFor=null
  clothAxes??=pool.take(Float64Array,rows.length*6)
  // Where native cloth replaces one half, the other half may meet
  // unadorned skin, not the unseen part of a second fitted garment.
  const upper=grade(fit.up||4,true,fit.visibleTop),lower=grade(fit.down||4,false,fit.visibleBottom)
  if(fit.visibleTop==='none')bodyTissue.fitFront(rows,upper)
  const top=garmentCodes[fit.visibleTop]>4
  const bottom=garmentCodes[fit.visibleBottom]>4
  const out={x:0,y:0,z:0}
  const up=cutNumber(fit,true),down=cutNumber(fit,false)
  const extended=fit.visibleBottom==='petal'||fit.visibleBottom==='lemon'
  const drivers=extended?[[],[]]:null
  const length=fit.skirt||fit.visibleBottom==='none'?0:extended?7.1:fit.outerBottom==='none'?4.5:2.7
  const allowance=[]
  for(let j=0;j<rows.length;j++){
   const {x,y,z,id}=rows[j],k=(base+j)*3
   const shape=y<218.5?upper:lower
   let X=shape[3*j],Y=shape[3*j+1],Z=shape[3*j+2]
   if(bottom&&y>=183&&id>=3){
    out.x=X;out.y=Y;out.z=Z
    bottomGrade(fit,rows[j],X,Y,Z,out)
    X=out.x;Y=out.y;Z=out.z
   }
   // The lined panel bridges the two openings. Remove the inherited
   // inward pull of the body block only inside the visible lining.
   if(fit.outerBottom==='none'&&fit.lining!=='none'&&id>=3&&
      y>256&&y<296&&abs(x)<18){
    const edge=panelEdges(x,y,z,id,fit.key,rows[j].shift)
    // The padded turn is continuous under the binding. Fitting its
    // volume to the narrow trim itself would invert the first rows.
    const pad=smooth(-9,3.2,edge)
    const turn=extended?lerp(pad,smooth(293,284,y),returnWeight(abs(x),z)):pad
    const lining=turn*smooth(256,274,y)*smooth(296,282,y)*smooth(18,2,abs(x))
    // The centre course is lower than its neighbours even in the
    // pattern. Ease just that seam into the two adjacent courses.
    Y+=(.88+.4*bell(x/1.54))*lining*bell((z+2.4)/16.7)
    Z+=.37*lining*Math.tanh((z+2.4)/14)
   }
   // Carry the shared cloth course past the top of the notch. Ease
   // the adjoining rows over a wider span so the turn stays welded
   // during a stride, without adding a rigid quad between the legs.
   if(length&&id>=3&&y>250&&y<317&&abs(x)<14){
    if(extended){
     const course=smooth(250,272,y)*smooth(317,279,y)*smooth(14,2.5,abs(x))
     Y+=length*course*bell((z+2.4)/15)
     X*=1-.73*course*smooth(8,2.4,abs(x))*bell((z+2.4)/13)
    }
    turnAllowance(allowance,k,rows[j],X,Y,Z,length,extended)
   }
   if(top&&(id<3||id===3&&y<282)){
    out.x=X;out.y=Y;out.z=Z
    blouseGrade(fit,rows[j],X,Y,Z,out)
    X=out.x;Y=out.y;Z=out.z
   }
   if(fit.outerTop==='tunic'&&y>=198&&id===3&&y<258){
    // Carry the shirt tail across the waistband. The lower block may
    // change underneath it without imprinting its fly on the front.
    const edge=255.8-.0038*x*x-2.3*smooth(-3,12,z)*bell(x/2.83)-y
    const amount=smooth(-1.11,1.68,edge)*smooth(198,218,y)
    if(amount){
     out.x=x;out.y=y;out.z=z
     cutwork.jacket('tunic',rows[j],out)
     X=lerp(X,out.x,amount);Y=lerp(Y,out.y,amount);Z=lerp(Z,out.z,amount)
    }
   }
   if(up||down){
    const upper=y<218.5||fit.outerTop==='tunic'&&y<249
    out.x=X;out.y=Y;out.z=Z
    changeCut(out,rows[j],fit,upper,upper?up:down)
    X=out.x;Y=out.y;Z=out.z
   }
   // Match the high waist of the original pleated skirt, including
   // its anterior offset. Let the fitted side share the scan's rotation
   // at the seam and ease back into the usual torso frame.
   const join=fit.hybrid&&id===3?smooth(165,188,y)*smooth(221,198,y):0
   if(join){
    const phi=Math.atan2((x*.62),z-.52)
    const radius=32.34+.18*(y-193.55)
    const lip=.44*bell((y-(fit.blouse?198:189))/1.07)
    X=lerp(X,.78+(radius+lip)*sin(phi),join)
    Z=lerp(Z,7.09+(20.83+.11*(y-193.55)+lip)*cos(phi),join)
   }
   // Arm root and leg root offsets in the bind frame. Undo the original
   // rest orientation only once; do not scale limb thickness on flexion.
   bind[k]=314+X;bind[k+2]=Z
   const t=8*j,radial=bind[k]-314
   partId[j]=id
   blend[t]=y;blend[t+1]=smooth(232,112,y);blend[t+2]=smooth(224,192,y)
   blend[t+3]=lerp(smooth(249,214,y),smooth(228,110,y),join);blend[t+4]=clamp(abs(radial)/31,0,1)
   blend[t+5]=Math.sign(radial)
   blend[t+6]=clamp((y-109)/116,0,1)*samples
   blend[t+7]=y-Math.floor(y)
   if(id===3){local[k]=X;local[k+1]=Y;local[k+2]=Z}
   else{
    const arm=id<3
    const axis=arm?43.3+(y-128)*7.2/65:26-(y-278)*4/114
    local[k]=X-side(id)*axis;local[k+1]=Y-y
    local[k+2]=Z+(arm?3+14*(y-128)/65:3+11*(y-278)/114)
   }
   if(garment){
    garment.shape[3*j]=bind[k];garment.shape[3*j+1]=local[k+1];garment.shape[3*j+2]=bind[k+2]
   }
   const hint=driver[j],off=6*j,z0=bind[k+2]
   // The rear panel follows the pelvis. Fade that influence across
   // the flanks before the outer edge starts following the femur.
   const posterior=y>217&&z0<0?smooth(217,249,y)*smooth(-1,-17,z0)*
    smooth(311,263,y)*smooth(47,28,abs(rows[j].x)):0
   // The lower abdominal wall is attached to the pelvic rim. A lifted
   // leg can gather the fabric and skin at the crease but should not
   // drag the entire anterior wall into the rotating femoral frame.
   const apron=y>205?smooth(-3,14,z0)*smooth(282,251,y)*smooth(39,19,abs(radial)):0
   clothAxes[off+4]=girdle[j]*(1-.43*posterior)*(1-.89*apron)
   if(hint){
    const arm=hint<3,delta=y-(arm?128:278)
    const sx=arm?43.3+delta*7.2/65:26-delta*4/114
    const sz=arm?-3-delta*14/65:-3-delta*11/114
    const u=id===3?radial-side(hint)*sx:local[k]
    clothAxes[off]=u;clothAxes[off+1]=id===3?0:local[k+1]
    clothAxes[off+2]=id===3?z0-sz:local[k+2]
    clothAxes[off+3]=Math.sign(u)*Math.min(1,abs(u)/(arm?11:24))
    // The back of a longer gusset hangs from the pelvis. Transfer
    // rotation to the two legs gradually across the bias of the cloth.
    const gusset=extended&&hint>=5?smooth(28,7,abs(x))*smooth(268,276,y)*
     smooth(320,296,y)*smooth(16,-10,z):0
    const drive=weights[j]*(1-.57*posterior)*(1-.74*apron)
    clothAxes[off+5]=drive
    if(gusset&&drive){
     // Keep the long bias for a deep fold. A sideways slide only
     // loads the short return, leaving the lower rows on the femur.
     const bias=drive*.9*gusset
     drivers[hint-5].push(off+5,drive,bias,bias*smooth(300,283,y))
    }
   }
  }
  gussetDrivers=drivers?.map(values=>({data:Float64Array.from(values),load:0,deep:0}))
  seamAllowance=Float32Array.from(allowance)
  if(seamAllowance.length)seamStencil??=hipPatch(true)
  geo.attributes.bindPoint.needsUpdate=true
  geo.attributes.section.needsUpdate=true
 }
 function azimuth(y){return -1.7+Math.max(0,117-y)*.69}
 // Flexion can load the central panel. Abduction opens the two leg
 // holes independently so one swinging femur cannot tow the other.
 function lateralOpening(a,b){
  // A thigh can be horizontal yet point mostly sideways. Keep the
  // medial seam on the pelvis while a lateral swing dominates flexion.
  const spread=Math.max(a.s*a.cp,-b.s*b.cp)
  const down=Math.min(a.c*a.cp,b.c*b.cp)
  const tilt=Math.max(abs(a.sp),abs(b.sp))
  // When the other leg stays unloaded, a side swing may also
  // have substantial forward travel. Release it from the shared
  // load once the shafts are clearly moving apart.
  const free=Math.max(smooth(.75,.97,a.c*a.cp)*smooth(.11,.4,-b.s*b.cp),
   smooth(.75,.97,b.c*b.cp)*smooth(.11,.4,a.s*a.cp))*smooth(-.69,-.43,down)
  const load=smooth(.81,.42,tilt)*smooth(-.13,.32,down)
  const swing=Math.max(free,smooth(.18,.47,spread)*smooth(-.57,-.31,down)*smooth(.98,.71,tilt))
  // A long gusset can slide along the inner leg. Shorter panels
  // still share tension when the motion becomes a forward lift.
  return Math.max(load,swing*(gussetDrivers?1:smooth(-.12,.08,spread-tilt)))
 }
 // A lifted leg rotates the lining around the socket. An outward
 // swing changes the cut of its own opening, not the opposite hinge.
 function forwardFold(a){
  const lateral=abs(a.s*a.cp)
  return smooth(.47,.17,lateral)*smooth(.24,.54,a.sp-.5*lateral)
 }
 function seamRotation(u,v){
  const diff=smooth(.37,1.14,abs(u-v))*smooth(.37,-.67,Math.min(u,v))
  return lerp(.37+.293*diff,.285,smooth(.86,.28,Math.max(u,v)))
 }
 const bridge=pool.take(Float64Array,9)
 function pelvicFrame(frames){
  bridge.fill(0)
  const A=frames[5][278],B=frames[6][278]
  const open=smooth(0,.16,A.s*A.cp-B.s*B.cp)*lateralOpening(A,B)
  const share=seamRotation(A.c*A.cp,B.c*B.cp)*(1-open)
  for(let id=5;id<=6;id++){
   const r=frames[id][278],other=frames[11-id][278],d=side(id),offset=-26*d
   const x=-r.s*r.cp,y=r.c*r.cp,z=r.sp
   // In a side reach, the leg that is leaving contact must not
   // tow the centre in the direction of the trailing knee. Evaluate
   // a single forward fold against a neutral opposite hip.
   const follow=smooth(.04,.23,-d*other.s*other.cp)
   const release=smooth(.035,.22,d*x)*Math.max(smooth(.22,.57,other.sp),follow)
   const lifted=forwardFold(r)*smooth(.52,.15,abs(other.sp))
   const turn=clamp((.998-y)*4,0,1)*lerp(share*(1-release),seamRotation(y,1),lifted)
   if(!turn)continue
   // Transport the shared panel by the same shortest rotation as
   // the femur. Rotating the centre by the projected yaw alone drags
   // the inseam sideways when a raised thigh approaches vertical.
   const q=turn/Math.max(.001,1+y)
   bridge[0]-=q*x*x*offset;bridge[1]+=turn*x;bridge[2]-=q*x*z
   bridge[3]-=turn*x*offset;bridge[4]+=turn*(y-1);bridge[5]-=turn*z
   bridge[6]-=q*x*z*offset;bridge[7]+=turn*z;bridge[8]-=q*z*z
  }
 }
 // Keeping an arm raised while changing the outfit must not make
 // that pose the pattern's new rest length. Construct a neutral frame
 // at the two roots, with no contact pressure or remembered twist.
 const fits=new Map(),panels=[]
 let neutral,lastStyle,reference
 function form(){
  if(neutral)return neutral
  neutral=[]
  for(const id of [1,2,5,6]){
   const arm=id<3,d=side(id),start=arm?128:278,span=arm?65:114
   const dx=d*(arm?7.39:-3.29),dy=arm?63.45:113.75,dz=arm?-14:-7.64
   const yaw=Math.atan2(-dx,dy),pitch=Math.atan2(dz,Math.hypot(dx,dy))
   const c=cos(yaw),s=sin(yaw),cp=cos(pitch),sp=sin(pitch)
   const table=neutral[id]=[]
   for(let y=arm?94:207;y<=(arm?180:328);y++){
    const t=(y-start)/span
    table[y]={x:314+(arm?43.3:26)*d+t*dx,y:start+t*dy,z:-3+t*dz,
     c,s,cp,sp,ct:1,st:0,squeeze:0,left:0,right:0,
     sag:arm?0:-.12*sin(Math.PI*clamp(t,0,1))}
   }
  }
  return neutral
 }
 function fitted(style,id,variant){
  // The same block can have distinct graded silhouettes: gym/biker,
  // classic/denim, and a shirt-tail overlapping the top of the shorts.
  // Reusing the first garment's rim would make the next fit order-dependent.
  const key=id+':'+variant
  // Only the lowest torso interval belongs to the legs. Exclude
  // disconnected rows when building the lattice, even those with zero
  // output weight: their mass would still pull on neighbouring cells.
  const start=id<3?104:Math.max(213,trunk.cuts.at(-1)?.y??0)
  const cached=fits.get(key)
  if(cached?.start===start)return cached.panel
  // Only the compact graph and rim coordinates survive a style switch.
  if(lastStyle!==style){
   reference??=new Float32Array(3*end)
   if(style==='sailor'){
    for(let i=0;i<base;i++){
     if(region[i]!==3)continue
     const k=i*3,y=bind[k+1]
     reference[k]=314+.964*rest[k];reference[k+1]=y
     reference[k+2]=.94*rest[k+2]+3+2*smooth(228,110,y)
    }
   }else skin(form(),1,0,0,reference)
   lastStyle=style
  }
  const panel=makeFixedFit(id,style,rest,reference,region,base,end,weights,start,pool,panels,
   id>=5&&dressFit(s.outfit).visibleBottom==='gym'?rows:null)
  fits.set(key,{start,panel})
  return panel
 }
 function steady(frames,style,armOnly){
  const fit=dressFit(style)
  for(const id of [1,2,5,6]){
   const arm=id<3
   if(armOnly!=null&&arm!==armOnly)continue
   const piece=arm?fit.top:fit.bottom
   if(piece==='none'||!arm&&fit.skirt||rig[id].cuts.some(m=>m.y<(arm?178:326)))continue
   const r=frames[id][arm?128:278]
   const angle=r.yaw+side(id)*(arm?.116:-.029)
   const tilt=r.pitch+(arm?.216:.067)
   const effort=smooth(.0015,.047,1-cos(angle)*cos(tilt)+.48*(1-r.ct))
   if(effort>.001){
    const variant=arm?fit.visibleTop:fit.outerTop==='tunic'?'tunic.'+fit.visibleBottom:fit.visibleBottom
    fitted(piece,id,variant+'.'+cutNumber(fit,arm))?.apply(p,effort)
   }
  }
 }
 function armCarrier(id,y){return id<3||id===3&&y<175}
 // From the iliac crests down the graded pattern has zero breath,
 // lateral padding and torso-turn weights. Reuse just that stage of
 // skinning, before seam relaxation, tissue response and compression.
 // Keep the same invalidation as the rendered legs, including changes
 // to the pattern, the carrier and each independent joint frame.
 const lower=[]
 for(let j=0;j<rows.length;){
  if(rows[j].y<249){j++;continue}
  const first=j++
  while(j<rows.length&&rows[j].y>=249)j++
  const live=p.subarray(3*(base+first),3*(base+j))
  lower.push({first,end:j,live,saved:new Float32Array(live.length)})
 }
 // The last regular thigh courses start at 294. Borrow eight more
 // courses above that ring to spread tension into the curved panel.
 const cuffs=[]
 for(const id of [5,6]){
  const start=rows.findIndex(r=>r.id===id&&r.y===294)
  let end=start
  while(rows[end].y===294)end++
  const n=end-start,from=start-8*n
  while(rows[end]?.id===id)end++
  const last=(end-from)/n-1
  cuffs.push({id,start,from,n,last,z:new Float32Array(end-from),slip:new Float32Array(2*(end-from))})
 }
 // Flatten a folded binding without crushing its material area.
 // v runs down one column of the pattern, w across its neighbours.
 // |w x v| before and after contact gives the lost strip area. Slide
 // the cloth perpendicular to w in the support plane, leaving the
 // contact height unchanged. Read all neighbours before writing back.
 function pressCuff({from,n,last,z,slip},sport){
  const origin=3*(base+from),step=3*n
  for(let i=0;i<n;i++){
   const edge=sport?306.74-2.25*rows[from+i].shift:311.37
   const rim=last+edge-rows[from+last*n].y
   const lo=Math.ceil(rim-6),hi=Math.ceil(rim+.6)
   let x=0,y=0
   for(let j=lo,h=i+n*j;j<hi;j++,h+=n){
    const a=origin+3*h,b=a+step
    const old=z[h+n]-z[h],vz=p[b+2]-p[a+2]
    if(abs(vz-old)>.00001){
     const l=i?h-1:h+n-1,r=i<n-1?h+1:h-n+1
     const u=origin+3*l,v=origin+3*r
     const vx=p[b]-p[a],vy=p[b+1]-p[a+1]
     const wx=p[v]-p[u]+p[v+step]-p[u+step],wy=p[v+1]-p[u+1]+p[v+step+1]-p[u+step+1]
     const wz=p[v+2]-p[u+2]+p[v+step+2]-p[u+step+2],ow=z[r]-z[l]+z[r+n]-z[l+n]
     const face=wx*vy-wy*vx
     const before=sqrt((wx*old-ow*vx)**2+(wy*old-ow*vy)**2+face*face)
     const after=sqrt((wx*vz-wz*vx)**2+(wy*vz-wz*vy)**2+face*face)
     // Fade at an edge-on fold so a sign change cannot flip the seam.
     const f=clamp((before-after)/Math.max(.01,wx*wx+wy*wy+wz*wz),0,2)*clamp(face,-1,1)
     x-=wy*f;y+=wx*f
    }
    slip[2*h]=x;slip[2*h+1]=y
   }
   // Keep the join to the scan fixed. The open end has more give
   // than the seat, where adjacent rows are also under hip tension.
   for(let j=1,h=i+n;j<last;j++,h+=n){
    const f=.39*smooth(0,lo,j)+.61*Math.max(0,(j-hi)/(last-hi))
    const dx=j<=lo?0:j>=hi?x:slip[2*(h-n)],dy=j<=lo?0:j>=hi?y:slip[2*(h-n)+1]
    slip[2*(h-n)]=dx-f*x;slip[2*(h-n)+1]=dy-f*y
   }
  }
  for(let h=0,k=origin+step;h<2*n*(last-1);h+=2,k+=3){
   p[k]+=slip[h];p[k+1]+=slip[h+1]
  }
 }
 // A thick turned hem shortens abruptly inside a hip bend. Share the
 // change in tangent along each warp strand, never across the thigh.
 // Its end points and the welded saddle stay fixed. Sample the original
 // positions on every frame, so resting for longer adds no extra creep.
 const kernels=[null]
 for(let width=1;width<=11;width++){
  const c=new Float32Array(width+1)
  let sum=0
  for(let i=0;i<=width;i++){
   c[i]=exp(-2.3*(i/width)**2)
   sum+=c[i]*(i?2:1)
  }
  for(let i=0;i<=width;i++)c[i]/=sum
  kernels.push(c)
 }
 const warp=new Float32Array(12)
 // Hem filtering, contact, relaxation and normals run sequentially.
 // Share the synchronous transfer area without growing the mesh heap.
 const hemCourses=pool.vector?.hemCourses
 const loom=pool.ops&&new Float32Array(pool.transfer.buffer,pool.transfer.byteOffset,pool.transfer.length)
 const paths=cuffs.map(({id,n,start:row,from,last})=>{
  const span=last-(row-from)/n,step=3*n,start=3*(base+row)
  const length=span*2*step
  const batch=hemCourses&&loom&&p.buffer===loom.buffer&&length+24*span<=loom.length
  const spans=batch?loom.subarray(0,length):new Float32Array(length),weights=new Float32Array(2*span*n)
  for(let i=0,k=start-span*step;i<weights.length;i++,k+=3){
   weights[i]=smooth(263,279,rest[k+1])*smooth(4,14,abs(rest[k]))
  }
  return {id,n,span,step,start,spans,weights,batch}
 })
 // Across a compressed cuff the thickness step at its binding can
 // exceed the spacing of two courses. Slide those courses within the
 // contact plane. Keep both ends and the normal clearance unchanged.
 function spreadCuffs(frames,pattern){
  const style=pattern.visibleBottom
  if(style!=='denim'&&style!=='gym'&&style!=='classic')return
  for(const {id,from,n,last} of cuffs){
   const a=frames[id][278],axis=clamp(a.c*a.cp,-1,1)
   if(axis>.28||a.sp<.05||rig[id].cuts.some(m=>m.y<=332))continue
   const b=sqrt(Math.max(.00001,1-axis*axis)),ex=-a.s*a.cp/b,ez=a.sp/b
   const sport=style==='gym'
   const gain=(sport?smooth(.28,-.32,axis):smooth(.23,-.38,axis))*smooth(.28,.76,ez)
   if(!gain)continue
   const st=sqrt(.5*(1-axis)),ct=sqrt(.5*(1+axis))
   const step=n*3,stride=step*last
   for(let i=0,k=3*(base+from);i<n;i++,k+=3){
    const end=k+stride,l=k+step*(last-8)
    // End the slip before the common seam. The rear of a woven
    // binding stays on the uncompressed side of a raised thigh.
    const front=sport?smooth(-17,5,bind[l+2]):smooth(-8,9,bind[l+2])
    const w=gain*smooth(4,14,abs(bind[l]-314))*front*smooth(-10,7,(bind[l]-314-26*side(id))*ex+(bind[l+2]+3)*ez)
    if(!w)continue
    for(let j=1,m=k+step;j<last;j++,m+=step){
     const u=j/last
     const dx=lerp(p[k],p[end],u)-p[m],dy=lerp(p[k+1],p[end+1],u)-p[m+1],dz=lerp(p[k+2],p[end+2],u)-p[m+2]
     const shift=w*.94*((ex*dx+ez*dz)*ct-dy*st)
     const slide=w*.78*(ez*dx-ex*dz)
     p[m]+=ex*ct*shift+ez*slide;p[m+1]-=st*shift;p[m+2]+=ez*ct*shift-ex*slide
    }
   }
  }
 }
 function softenHem(frames,pattern){
  const style=pattern.visibleBottom,denim=style==='denim'
  if(!denim&&style!=='biker'&&style!=='classic'&&style!=='gym')return
  for(const {id,n,span,step,start,spans,weights,batch} of paths){
   if(rig[id].cuts.some(m=>m.y<=324))continue
   const r=frames[id][278]
   // Leave the small creases visible when the garment is unloaded.
   const axis=r.c*r.cp,strength=(style==='classic'||denim)?1:smooth(.989,.756,axis)
   // A turned elastic still rounds the thickness step between
   // courses when a resting or nearly straight leg takes pressure.
   const elastic=style==='gym'?.105:0
   if(strength<.0001&&!elastic)continue
   const wide=denim||style==='gym'
   // Widen the filter on the folded hem as its outer arc shortens.
   const amount=wide?smooth(.93,.3,axis):style==='classic'?
    smooth(.24,-.18,axis)*smooth(.26,.74,-side(id)*r.s*r.cp):0
   const radius=amount?11:4
   for(let j=1-span;j<span;j++){
    const width=Math.min(radius,span-abs(j))
    let c=kernels[width]
    if(amount<1&&width>4){
     const k=kernels[4]
     for(let a=0;a<=width;a++)warp[a]=lerp(a<=4?k[a]:0,c[a],amount)
     c=warp
    }
    if(batch){
     loom.set(c,spans.length+(j+span)*12)
     continue
    }
    for(let i=0,k=start+j*step,h=(j+span)*step;i<step;i++,h++,k++){
     let v=p[k]*c[0]
     for(let a=1,t=step;a<=width;a++,t+=step)v+=c[a]*(p[k-t]+p[k+t])
     spans[h]=v
    }
   }
   if(batch)hemCourses(p.byteOffset+4*(start-span*step),spans.byteOffset,
    spans.byteOffset+spans.byteLength,step,span,radius)
   const flex=style==='gym'?smooth(.3,-.35,axis)*smooth(.3,.76,r.sp):0
   for(let i=n,k=start-(span-1)*step;i<weights.length;i++,k+=3){
    // The narrow elastic on running shorts holds the edge length.
    const band=style==='gym'?Math.max(smooth(303,291,rest[k+1]),flex):1
    const u=weights[i]*Math.max(elastic,strength*band),h=i*3
    p[k]+=(spans[h]-p[k])*u
    p[k+1]+=(spans[h+1]-p[k+1])*u
    p[k+2]+=(spans[h+2]-p[k+2])*u
   }
  }
 }
 // The two fitted panels can overlap when the knees pass one another.
 // Resolve their contact in the current hip frame so either leg can
 // slide above the other. Never separate the skeleton or pin a knee.
 const innerCourses=[],crossCourses=[],turns=[],saddle=pattern.saddle.map(i=>3*i)
 function innerCourse(k,id,u,y,z){
  if((id!==5&&id!==6)||y<=262||y>=395||u>=37)return
  const w=smooth(262,269,y)*smooth(0,1.1,u)*smooth(368,335,y)*smooth(22,11,u)
  // Fade in below the shared row. Continue across the fitted/scan
  // boundary to avoid an annular ridge at the end of the panel.
  const belly=1-smooth(302,281,y)*smooth(2,13,abs(z+3))
  // As one leg slides over the other the contact rolls from the
  // inside to the front of the shaft. Only visit the wider band
  // when converging, without adding any resting volume there.
  const roll=smooth(395,363,y)*smooth(37,24,u)*smooth(296,321,y)
  if(w||roll){
   const list=w?innerCourses:crossCourses,d=side(id)
   list.push(k,d*w,smooth(286,302,y)*smooth(368,328,y)*belly,d*roll)
  }
  if(k<base*3||!w||y>=321)return
  // A deep crossover bears against the *front* of the opposite
  // opening. Spread that load into the surrounding rows on each
  // side, with zero travel at the common stitch and the scan join.
  const taper=smooth(260,282,y)*smooth(321,297,y)*smooth(-27,-13,z)*smooth(24,9,z)
  const share=taper*Math.max(smooth(0,7,u),smooth(276,295,y))*smooth(22,8,u)
  if(share)turns.push(k,3.3*side(id)*share)
 }
 for(let j=0;j<rows.length;j++){
  const {x,y,id}=rows[j],k=3*(base+j),u=abs(x)
  innerCourse(k,id,u,y,rows[j].z)
 }
 for(let i=0;i<base;i++)if(bind[3*i+1]>303)innerCourse(3*i,region[i],abs(bind[3*i]-314),bind[3*i+1],bind[3*i+2])
 const core=innerCourses.length,medial=new Float32Array(core+crossCourses.length)
 medial.set(innerCourses);medial.set(crossCourses,core)
 const innerBand=medial.subarray(0,core),turnLoad=Float32Array.from(turns)
 // Contact continues below the shared row. Follow each strip back to
 // its own stitch instead of matching vertices by their posed height.
 // Ease in later at the front to preserve the rounded turn of the hem.
 function contactStrips(skin){
  const strips=[[],[]]
  for(const {root,side,u,indices} of pattern.inseams){
   // The adductors meet farther forward than a lining. Leave a few
   // mobile rows between this contact and the welded saddle.
   const across=smooth(-1,skin?-.625:-.55,u)*(skin?smooth(.68,.2,u):smooth(.455,-.09,u))
   if(!across)continue
   const front=smooth(-.55,.09,u),links=[]
   for(let j=0;j<indices.length;j++){
    const t=(j+1)/indices.length
    const w=across*smooth((skin?.067:.111)*front,.211+(skin?.15:.222)*front,t)
    // A free muscle tapers over most of the thigh. Only an oblique
    // contact can carry load as far as the last few material rows.
    if(w&&t<1)links.push(3*indices[j],w*smooth(1,.556,t),w*smooth(1,.915,t))
   }
   strips[side<0?0:1].push({root:3*root,links:Float32Array.from(links)})
  }
  return strips
 }
 const liningStrips=contactStrips(false),skinStrips=contactStrips(true)
 // Carry the medial courses between the pelvic stitch and their own
 // thigh. The central meridian provides a smooth strain field, including
 // at a right angle, where blending two radial positions leaves a loop.
 const adductors=[]
 for(let id=5;id<=6;id++){
  const bands=pattern.legBands[id],last=bands.length-1
  const mid=pattern.inseams.find(strip=>strip.side===side(id)&&strip.root===pattern.saddle[pattern.saddle.length>>1])
  const data=[]
  for(let i=1;i<last;i++){
   const u=i/last,t=u*(1-.54*(1-u)*(1-u))
   const list=[]
   for(const v of bands[i]){
    const row=rows[v-base]
    const gain=smooth(0,.34,u)*smooth(40,-3,abs(row.x))*(1-.27*smooth(5,32,abs(row.z+2.4)))
    if(gain>.0001)list.push(3*v,gain)
   }
   data.push({k:3*mid.indices[i-1],w:t*t*(3-2*t),v:t*(1-t)*(1-t),e:-t*t*(1-t),list:Float32Array.from(list)})
  }
  adductors[id]={from:3*mid.root,to:3*mid.indices[last-1],data}
 }
 // Support compressed lateral fibres on a rounded arc about the
 // hip hinge. Move normally to the bisector so skin can slide along
 // the crease. Attenuate at its poles and at the edge of the panel.
 function supportHip(a,id,opening,layered,knit){
  const sideX=-a.s*a.cp,axial=clamp(a.c*a.cp,-1,1)
  // The crease on each trouser leg already has some fabric ease.
  // Increase its support only as that same leg approaches horizontal.
  const high=smooth(.39,.03,axial)
  const flex=opening*(layered?.09+.45*high:knit?.42+.38*high:1)
  const weight=flex*smooth(.12,.66,sideX*side(id))*smooth(-.46,-.035,axial)
  if(!weight)return
  const c=sqrt(.5*(1+axial)),s=sqrt(.5*(1-axial))
  const ex=sideX/(2*c*s),ez=a.sp/(2*c*s)
  const radius=23.18/Math.max(.59,c),rounding=.62*s*s/(c*c)
  for(const k of arcFold[id]){
   if(k<3*base)continue
   const h=abs(bind[k+1]-278)
   if(h>=36)continue
   const x=p[k]-a.x,y=p[k+1]-a.y,z=p[k+2]-a.z
   const w=x*ex+z*ez,q=c*y+s*w,r=c*w-s*y
   if(r<=0||abs(q)>21)continue
   const v=z*ex-x*ez
   const target=sqrt(radius*radius+rounding*q*q)
   const gap=target-sqrt(r*r+1.27*v*v)
   if(gap<=-3)continue
   const gain=weight*(gussetDrivers?smooth(34,9,h):smooth(36,18,h))*smooth(21,6,abs(q))*smooth(0,17,r)
   const offset=gain*9.6*Math.tanh(.079*(gap>=3?gap:(gap+3)*(gap+3)/12))
   p[k]+=ex*c*offset;p[k+1]-=s*offset;p[k+2]+=ez*c*offset
  }
 }
 function releaseMedial(a,id,opening){
  const d=side(id),x=-a.s*a.cp,y=a.c*a.cp,z=a.sp
  // A short binding already stretches on a forward lift. Share that
  // load during flexion without restraining the outward swing.
  const ease=gussetDrivers?1:1-.55*smooth(.43,.63,abs(z))*smooth(.035,.41,y)
  const free=opening*ease*smooth(0,.25,x*d)*smooth(-.62,-.13,y)*(1-.12*smooth(.02,.43,abs(z)))
  if(!free)return
  const {from,to,data}=adductors[id]
  const X=p[from],Y=p[from+1],Z=p[from+2]
  const dx=p[to]-X,dy=p[to+1]-Y,dz=p[to+2]-Z
  const length=Math.hypot(dx,dy,dz)
  // Hermite tangents at the pelvic end and the full femoral section.
  // Keep depth free for compression against the other thigh.
  const ty=length*sqrt((1+y)*.5),tx=length*x*.89
  for(const {k,w,v,e,list} of data){
   const vx=(X+w*dx+v*tx+e*length*x-p[k])*free*.98
   const vy=(Y+w*dy+v*ty+e*length*y-p[k+1])*free*.9
   const vz=(Z+w*dz+e*length*z-p[k+2])*free*.11
   for(let j=0;j<list.length;j+=2){
    const i=list[j],scale=list[j+1]
    p[i]+=vx*scale;p[i+1]+=vy*scale;p[i+2]+=vz*scale
   }
  }
 }
 function shapeInseam(a,b,dx,dy,dz,ex,ey,ez,hip,strength,skin=false){
  const mid=saddle[saddle.length>>1],cx=p[mid],cy=p[mid+1],cz=p[mid+2]
  const L=Math.atan2(dx,dy),R=Math.atan2(ex,ey)
  const angle=.5*(L+R),nx=cos(angle),ny=-sin(angle)
  const tx=(a.x+b.x)*.5-cx,ty=(a.y+b.y)*.5-cy,axis=tx*nx+ty*ny
  const lean=smooth(.065,.32,abs(ny)),reach=10+11*lean
  const twist=.36*(dz-ez)/hip*lerp(smooth(2,10,abs(dz-ez)),1,lean)
  const load=smooth(0,.081,L-R),approach=smooth(0,.008+.078*lean,L-R)
  const spread=load*(.41+.59*smooth(.036,skin?.19:.24,abs(ny)))
  // Two thighs leaning together need less depth clearance than a
  // crossing at the same projected angle with one knee raised.
  const tilt=b.sp-a.sp
  const slant=smooth(.06,.47,abs(tilt)+abs(ny))*(.69+.31*smooth(.085,.28,abs(tilt)))
  const inward=sin((L-R)*.5),leanIn=hip*.5*(1-nx)
  for(let i=0;i<2;i++){
   // The relaxed contour is graded in its own femur frame, even
   // when the opposite side has already left the contact zone.
   const side=i?1:-1,strips=skin?skinStrips[i]:liningStrips[i]
   const phi=side<0?L:R,c=cos(phi),s=-sin(phi)
   const origin=tx*c+ty*s,span=10+11*smooth(.065,.32,abs(s))
   const support=smooth(.54,.05,-side*s),alignment=nx*c+ny*s
   if(!support&&!approach)continue
   for(let r=0;r<strips.length;r++){
    const {root,links}=strips[r],x=p[root]-cx,y=p[root+1]-cy
    const rootOff=.33*(x*c+y*s),run=.33*(y*c-x*s)
    const offset=.33*(x*nx+y*ny),along=.33*(y*nx-x*ny)
    for(let j=0;j<links.length;j+=3){
     const k=links[j],u=p[k]-cx,v=p[k+1]-cy,h=v*c-u*s
     const depth=clamp(h,0,41)
     const profile=.003+depth*depth*(.00125+.000234*Math.max(0,depth-14))
     const target=rootOff+(origin-rootOff)*smooth(0,span,h-run)+side*profile
     const shift=(target-u*c-v*s)*support*(skin?smooth(36,19,h):1)
     const weight=strength*lerp(links[j+1],links[j+2],spread)
     if(!approach){
      p[k]+=shift*c*weight;p[k+1]+=shift*s*weight
      continue
     }
     // A converging pair shares a tangent only where its projected
     // profiles meet. Keep longitudinal motion and depth unconstrained.
     const h2=v*nx-u*ny
     const plane=axis+twist*(p[k+2]-cz)*smooth(0,25,h2)
     const margin=skin?.002+(.012+.096*slant)*smooth(.25,5.3,h2):.001+.016*smooth(4,12,h2)
     const tangent=offset+(plane-offset)*smooth(0,reach,h2-along)+side*margin
     const correction=tangent-u*nx-v*ny
     const clip=side*(correction-shift*alignment)
     const overlap=leanIn+depth*inward-profile
     const press=Math.max(load*smooth(-.17,0,overlap),approach*smooth(-.008,0,clip))
     p[k]+=lerp(shift*c,correction*nx,press)*weight
     p[k+1]+=lerp(shift*s,correction*ny,press)*weight
    }
   }
  }
  // If both legs lean the same way the far end of one strip can
  // still cross the bisector. Correct only the compressive part,
  // leaving the tangent and the end of the strip free to slide.
  const beside=skin?strength*load*smooth(.09,.36,abs(ny))*smooth(.28,.09,abs(tilt)):0
  if(beside)for(let j=0;j<core;j+=4){
   const k=medial[j],w=medial[j+1],side=w<0?-1:1
   const x=p[k]-cx,y=p[k+1]-cy,h=y*nx-x*ny
   if(h<=12||h>=50)continue
   const plane=axis+twist*(p[k+2]-cz)*smooth(0,25,h)
   const gap=side*(x*nx+y*ny-plane)
   if(gap>=.165)continue
   const lift=gap<-.115?.025-gap:(.165-gap)**2/.56
   const shift=beside*w*lift*smooth(12,19,h)*smooth(50,32,h)
   p[k]+=nx*shift;p[k+1]+=ny*shift
  }
  // With one leg above the other the contact normal turns down the
  // thigh. A flat divider makes the silhouette jump between the front
  // and back of the leg. Use a rounded surface in the same bisector
  // frame, tapering both in material space and at the edge of contact.
  const closing=b.s*b.cp-a.s*a.cp
  // Use the rolling front contact only for a forward lift. A leg
  // extending back also produces a height difference at the knees.
  const forward=smooth(-.05,.085,Math.max(a.sp,b.sp))
  const roll=skin?strength*smooth(.06,.29,closing)*smooth(.02,.23,abs(tilt)):
   smooth(.04,.31,closing)*smooth(.045,.24,abs(tilt))
  const cross=roll*smooth(.34,.7,Math.min(a.c*a.cp,b.c*b.cp))*forward
  if(!cross)return
  const front=smooth(.79,.46,abs(tilt)),lift=.5*(a.sp+b.sp)
  const fadeIn=2.2-1.25*front,full=11-front
  // The stronger the oblique load, the farther the line of contact
  // rolls around the thigh. Round that transition over more of the
  // projected radius, retaining clearance only under compression.
  const shear=smooth(0.19,0.32,abs(tilt)*Math.max(-a.s*a.cp,b.s*b.cp))
  const advance=4+11*shear,clearance=0.36*shear
  // Once the shafts pass each other, rolling pressure is carried
  // by a shorter arc. Ease out across the long original triangles
  // as well as in depth, leaving the central adductors in contact.
  const crossed=skin?smooth(.73,.95,closing):0
  for(let j=0;j<core;j+=4){
   const k=medial[j],weight=medial[j+1],d=weight<0?-1:1
   const x=p[k]-cx,y=p[k+1]-cy
   const h=y*nx-x*ny,r=x*nx+y*ny
   if(h<=-10||h>=56||d*r>=21)continue
   const turn=smooth(0,18,h),reach=h+advance*turn
   const z=p[k+2]-cz-lift*reach
   if(abs(z)>=24)continue
   // A point on the front reaches contact earlier than one
   // behind the axis. Ease this lead in below the shared edge.
   const lead=(.36+.2*smooth(0,5,h))*front*z
   if(h+lead<=fadeIn)continue
   const start=smooth(fadeIn,full,h+lead)
   // Use the separation between the shafts for the slope, bounded
   // by the thickness of the soft contact once the axes cross.
   const slope=tilt*(9+.76*reach)/Math.max(.6*hip,hip-closing*reach)
   const edge=Math.max(0,abs(z)-6)
   const margin=skin?.053+(.64+.36*smooth(29,37,h))*smooth(17,34,h):.022
   const target=axis*turn-z*slope+d*(margin+edge*edge*.012+clearance*turn)
   // At the end of the contact patch the front can still push
   // against the lower leg. Do not pull the separating faces back.
   const travel=target-r
   if(d*travel<=0&&h>=39)continue
   // Skin yields on the loaded side, with only limited tangential
   // traction on release. A symmetric clamp pinches the raised leg.
   const push=d*travel>0
   const share=crossed?1-.49*crossed*smooth(9,19,abs(bind[k]-314)):1
   const amount=cross*abs(weight)*share*start*smooth(56,skin?37:33,h)*
    smooth(24,skin&&push?15-3*crossed:11,abs(z))*smooth(21,7,d*r)
   const shift=skin?amount*(push?clamp(travel,-12,12):5.5*Math.tanh(travel/5.5)*smooth(39,22,h)):
    6*amount*Math.tanh(travel/6)*(push?1:smooth(39,23,h))
   // The surface turns into depth on an oblique crossing. Resolve
   // compression along that normal so the far edge can slide away.
   const nz=skin&&push?slope*smooth(12,32,h):0,move=shift/(1+nz*nz)
   p[k]+=nx*move;p[k+1]+=ny*move
   if(nz)p[k+2]+=nz*move
  }
 }
 // Carry the allowance with the rotating femur. A fixed sideways
 // offset fights a leg sweeping across the pelvis: two neighbouring
 // courses can collapse before the pressure against the other leg
 // has even reached them. Keep the original width while distributing
 // its motion between the side, length and depth of each opening.
 const returnAxes=new Float64Array(6)
 function orientReturn(i,r,scale){
  const angle=r.s*r.cp,turn=angle*scale*smooth(.34,.62,i?angle:-angle)
  const lift=turn*r.sp,inv=1/sqrt(1+lift*lift)
  returnAxes[i]=sqrt(Math.max(0,1-turn*turn))*inv
  returnAxes[i+1]=turn*inv
  returnAxes[i+2]=lift*inv
 }
 function spreadReturn(list,a,b,left,right,scale){
  orientReturn(0,a,scale);orientReturn(3,b,scale)
  for(let j=0;j<list.length;j+=2){
   const k=list[j],weight=list[j+1],u=weight<0?0:3
   const amount=weight*(u?right:left)
   p[k]+=returnAxes[u]*amount
   p[k+1]+=returnAxes[u+1]*amount
   p[k+2]+=returnAxes[u+2]*amount
  }
 }
 // Under extension and adduction the short back courses can fold
 // against their own root. Fair each loaded strip between two points
 // on that same leg. Match the end tangents and leave both anchors,
 // the shared pelvic row and the front of the leg in place.
 const rearEnd=19,rearTracks=[],rearBlend=[]
 for(let j=1;j<rearEnd;j++){
  const t=j/rearEnd
  rearBlend.push([smooth(1,.72,t),.4*t+.6*t*t*(3-2*t),.72*t*(1-t)*(1-t)*rearEnd/4,t*t*(t-1)*rearEnd/6])
 }
 for(let id=5;id<=6;id++){
  const bands=pattern.legBands[id],tracks=rearTracks[id]=[]
  for(let i=0;i<bands[0].length;i++){
   const k=3*bands[0][i],weight=smooth(27,9,abs(rest[k]))*smooth(-4,-13,rest[k+2])
   if(!weight)continue
   const offsets=new Uint32Array(rearEnd+4)
   for(let j=0;j<offsets.length;j++)offsets[j]=3*bands[j][i]
   tracks.push({offsets,weight})
  }
 }
 function flexRear(id,r,other){
  const inward=side(id)*r.s*r.cp
  const back=smooth(-.2,-.39,r.sp)
  const folded=smooth(.04,-.45,other.c*other.cp)*smooth(.25,.6,other.sp)
  const load=smooth(.065,.22,inward)*Math.max(back,.65*folded)
  if(!load)return
  const tracks=rearTracks[id]
  for(let i=0;i<tracks.length;i++){
   const {offsets:k,weight}=tracks[i],blend=load*weight
   for(let c=0;c<3;c++){
    const start=p[k[0]+c],span=p[k[rearEnd]+c]-start
    const rise=p[k[4]+c]-start,tail=p[k[rearEnd+3]+c]-p[k[rearEnd-3]+c]
    for(let j=1;j<rearEnd;j++){
     const h=k[j]+c,w=rearBlend[j-1]
     p[h]+=blend*w[0]*(start+span*w[1]+rise*w[2]+tail*w[3]-p[h])
    }
   }
  }
 }
 // Carry the volume of the pubic arch around the shared row and
 // into the gluteal fold. Material distances and gradients are fixed.
 // Only pressure and the relative rotation of the femurs vary.
 let pelvicRows
 function pelvicContour(){
  const data=[]
  for(let i=base;i<end;i++){
   const k=3*i,x=rest[k],y=rest[k+1],z=rest[k+2],w=abs(x)
   if(w>=31||y<=239||y>=311)continue
   const bank=smooth(248,271,y)*smooth(305,277,y)*smooth(-11,15,z)*bell(w/9.35)
   const mound=smooth(239,259,y)*smooth(289,267,y)*smooth(4,18,z)*smooth(22,14,w)*bell(w/12)*bell((y-265)/13.9)
   const t=smooth(254,269,y)*smooth(2,19,z)*smooth(299,279,y)*smooth(12,8,w)
   const width=3.05+.1*Math.max(0,269-y)
   const roll=t*bell((w-width)/2.72),centre=t*bell(w/1.92)
   const arch=smooth(253,276,y)*smooth(-19,-5,z)*smooth(311,277,y)*smooth(21,7,w)
   const wrap=arch*bell((z+3.8)/10)*bell(w/6.3)
   // The buttock rolls into the hamstring obliquely. Fade the fold
   // before the outer silhouette and before the back of the thigh.
   const lower=smooth(251,272,y)*smooth(301,280,y)*smooth(-11,-23,z)*smooth(30,20,w)
   const turn=y-277.7-.16*w+.006*(w-14)**2
   const seat=lower*bell((w-12)/10.6)*bell((turn+7)/9.4)
   const fold=lower*bell((w-15)/12)*bell(turn/3.5)
   const dy=3.69*arch+1.29*bank+.41*roll-.14*centre+.82*seat
   const dz=1.43*mound+1.92*bank+1.21*roll-.42*centre-1.2*seat+.56*fold
   if(dy||dz||arch)data.push(k,smooth(-4,4,x),dy,dz,arch,wrap)
  }
  return Float32Array.from(data)
 }
 function settleArch(upright,tilt,closing){
  const strength=smooth(.29,.63,upright)
  if(!strength)return
  const [left,right]=bodyTissue.pelvic
  const spread=.13*smooth(0,.75,-closing)
  const lift=3.2*smooth(.14,.73,tilt)
  const wrap=1.1*smooth(.04,.31,closing)*smooth(.12,.58,tilt)
  const data=pelvicRows??=pelvicContour()
  for(let j=0;j<data.length;j+=6){
   const k=data[j],load=lerp(left.load,right.load,data[j+1])
   const press=strength*(1-.16*load-spread)
   p[k+1]+=press*(data[j+2]+lift*data[j+4]+wrap*data[j+5])
   p[k+2]+=press*data[j+3]
  }
 }
 function settleInseam(frames,outer,paired,bare){
  if(!saddle.length||rig[5].mark?.y<334||rig[6].mark?.y<334||trunk.cuts.some(c=>c.y>261))return
  const a=frames[5][278],b=frames[6][278],f=frames[5][333],g=frames[6][333]
  const dx=f.x-a.x,dy=f.y-a.y,dz=f.z-a.z,ex=g.x-b.x,ey=g.y-b.y,ez=g.z-b.z
  const hx=b.x-a.x,hy=b.y-a.y,hz=b.z-a.z
  const hip=sqrt(hx*hx+hy*hy+hz*hz)
  if(hip<1)return
  const upright=Math.min(a.c*a.cp,b.c*b.cp)
  const tilt=abs(a.sp-b.sp),approach=b.s*b.cp-a.s*a.cp
  if(bare)settleArch(upright,tilt,approach)
  const ia=1/Math.max(1,dx*dx+dy*dy+dz*dz),ib=1/Math.max(1,ex*ex+ey*ey+ez*ez)
  // The medial surfaces cease facing each other when a thigh folds
  // away. A common separating plane then projects thigh skin through
  // the back of the hip. Let the local capsule contacts take over.
  const facing=(dx*ex+dy*ey+dz*ez)*sqrt(ia*ib)
  const inwardL=(hx*dx+hy*dy+hz*dz)/hip,inwardR=-(hx*ex+hy*ey+hz*ez)/hip
  const inward=Math.max(inwardL,inwardR)
  const span=Math.hypot(f.x-g.x,f.y-g.y,f.z-g.z)
  // Parallel tilted shafts are closer across their normal than at
  // the sample points. Widen the transition by the lost transverse
  // clearance so a small rotation cannot switch on a full correction.
  const speedL=inwardL*sqrt(ia),speedR=inwardR*sqrt(ib)
  const slant=Math.min(.48,.5*abs(speedL-speedR))
  const pad=hip*slant*slant
  // With both knees up the common plane cuts back into the thigh
  // root. Transfer part of its load to the paired material rows.
  const gain=smooth(hip+2.2*pad,hip+.25*pad-1.25,span)*smooth(.42,.88,facing)*(1-.7*paired)
  // The muscle belongs to its own leg. Only a compressive impulse
  // may act across the gap, never an increase in resting volume.
  const closing=speedL+speedR
  // As the shafts cross, retire the extended band before its
  // separating direction can point back through the opening.
  const sideGain=smooth(.27,.59,facing)*smooth(.03,.2,closing)*smooth(.78,.57,Math.max(speedL,speedR))
  // Under oblique load a long, narrow scan triangle can straddle
  // the whole contact boundary. Widen the pressure falloff with
  // the angle between the shafts, only on the rolling contact.
  const falloff=2.8*sideGain*(1-facing)
  const limit=sideGain?medial.length:core
  const fullness=outer==='none'?1.94:1.55
  const left=fullness*smooth(.68,.96,a.c*a.cp),right=fullness*smooth(.68,.96,b.c*b.cp)
  const oblique=smooth(.83,.38,facing)
  const fromLeft=oblique*smooth(4,18,inwardL),fromRight=oblique*smooth(4,18,inwardR)
  const active=gain||sideGain||left||right
  const press=pool.ops?.pressThigh
  if(active&&press&&p.buffer===loom.buffer&&limit+saddle.length<=loom.length){
   // Vertex offsets are exact in Float32 for the whole mesh pool.
   loom.set(sideGain?medial:innerBand);loom.set(saddle,limit)
   press(p.byteOffset,loom.byteOffset,limit,loom.byteOffset+4*limit,saddle.length,
    a.x,a.y,a.z,b.x,b.y,b.z,dx,dy,dz,ex,ey,ez,ia,ib,left,right,fromLeft,fromRight,gain,sideGain,falloff)
  }else if(active)for(let j=0;j<limit;j+=4){
   const k=medial[j],load=medial[j+1],sideLoad=medial[j+3],d=(load||sideLoad)<0?-1:1
   const y=p[k+1],z=p[k+2],other=d<0?fromRight:fromLeft
   let radius=load?(d<0?left:right)*medial[j+2]:0
   // When one knee crosses over, the shared normal is unreliable.
   // Leave room for the other capsule only inside its contact patch.
   if(radius&&other){
    const start=d<0?b:a,vx=d<0?ex:dx,vy=d<0?ey:dy,vz=d<0?ez:dz
    const u=p[k]-start.x,v=y-start.y,w=z-start.z
    const t=clamp((u*vx+v*vy+w*vz)*(d<0?ib:ia),0,1.65)
    const rx=u-t*vx,ry=v-t*vy,rz=w-t*vz
    radius*=1-other*smooth(34*34,29*29,rx*rx+ry*ry+rz*rz)
   }
   const x=p[k]-load*radius
   p[k]=x
   const pressure=Math.max(gain*abs(load),sideGain*abs(sideLoad))
   if(!pressure)continue
   // Signed distance to the local bisector of the two swept axes.
   const t=clamp(((x-a.x)*dx+(y-a.y)*dy+(z-a.z)*dz)*ia,0,1.65)
   const u=clamp(((x-b.x)*ex+(y-b.y)*ey+(z-b.z)*ez)*ib,0,1.65)
   const ax=a.x+t*dx,ay=a.y+t*dy,az=a.z+t*dz
   let nx=b.x+u*ex-ax,ny=b.y+u*ey-ay,nz=b.z+u*ez-az
   const sep2=nx*nx+ny*ny+nz*nz
   if(sep2<=16*16)continue
   const len=sqrt(sep2)
   // At the common seam, follow the actual welded edge. Weight several
   // samples to avoid snapping as the nearest stitch changes.
   let offset=0,anchor=0
   if(y<a.y+17){
    let dist=225,total=0
    for(let q=0;q<saddle.length;q+=2){
     const h=saddle[q],v=y-p[h+1],w=z-p[h+2],r=v*v+w*w
     const weight=1/((r+4)*(r+4))
     dist=Math.min(dist,r)
     anchor+=p[h]*weight;total+=weight
    }
    anchor/=total
    offset=smooth(17,1,y-a.y)*smooth(225,12,dist)
   }
   const blend=1-offset
   const gap=d*(offset*(x-anchor)*len+blend*((x-ax)*nx+(y-ay)*ny+(z-az)*nz-.5*sep2))
   const over=.016*len-gap,soft=(.4+falloff*abs(sideLoad))*len
   if(over<=-soft)continue
   nx=blend*nx+offset*len;ny*=blend;nz*=blend
   const squared=nx*nx+ny*ny+nz*nz
   if(squared<1)continue
   const shift=over>soft?over:(over+soft)*(over+soft)/(4*soft)
   // The separating normal turns through 180 degrees if the
   // axes intersect. Fade out before it can invert a row.
   const push=d*Math.min(shift*pressure,8*sqrt(squared))/squared*smooth(16,36,len)
   p[k]+=push*nx;p[k+1]+=push*ny;p[k+2]+=push*nz
  }
  // The two closest-axis normals lose their leverage as the thighs
  // become perpendicular. Transfer to the transverse contact there.
  const crossing=smooth(7,19,inward)*smooth(20,43,abs(dz-ez))*smooth(-.25,.1,upright)*smooth(.71,.33,upright)
  if(crossing)spreadReturn(turnLoad,a,b,crossing,crossing,1)
  if(bare){
   // A lifted pair of parallel thighs needs independent support.
   // With the knees approaching one another, let the two medial
   // surfaces share a tangent instead of holding the initial gap.
   const parallel=smooth(.18,.62,Math.max(a.sp,b.sp))*smooth(.24,.02,approach)
   const hold=smooth(.32,.64,upright)*smooth(-.15,0,approach)*(1-parallel)
   if(hold)shapeInseam(a,b,dx,dy,dz,ex,ey,ez,hip,hold,true)
   const strength=smooth(.3,.66,upright)*smooth(-.3,-.04,approach)
   if(strength){
    seamStencil??=hipPatch(true)
    const lean=smooth(.26,.64,abs(a.s*a.cp+b.s*b.cp))
    relaxPatch(seamStencil.front,1.83*strength*smooth(.1,.42,tilt),.61)
    relaxPatch(seamStencil,(2+4.95*lean+1.86*smooth(.24,.51,tilt))*strength,.55)
   }
   return
  }
  if(!seamAllowance?.length)return
  // When a raised leg crosses the centre, the short inside courses
  // can reverse order. Give each opening room along its own tangent.
  // The first row is welded to the pelvis, so its lateral weight is 0.
  // Short bindings take shear even in a shallow crossing.
  const shear=gussetDrivers?smooth(2,14,inward)*smooth(.97,.5,upright):smooth(6,21,inward)
  if(shear){
   const left=smooth(10,27,inwardL)*smooth(.97,.6,a.c*a.cp)
   const right=smooth(10,27,inwardR)*smooth(.97,.6,b.c*b.cp)
   // A longer lining takes part of the turn at the pelvis.
   if(left||right)spreadReturn(seamStencil.fan,a,b,left,right,gussetDrivers ? .45 : 1)
   relaxPatch(seamStencil,7*shear,.69)
  }
  // As the two axes diverge, release the cloth to its individual
  // leg frames. Everything here precedes the final pelvis transform.
  const opened=smooth(-2,13,span-hip)*lateralOpening(a,b)
  // In a crossover the axes can already diverge at the sample near
  // mid-thigh. Test their initial closing rate at the sockets, too.
  const compress=smooth(.01,.34,closing)*smooth(.27,.62,upright)
  const stretch=Math.max(opened,compress,smooth(.48,.84,facing)*smooth(88,61,span)*smooth(.28,.82,upright))
  // Release the lifted binding according to its own flexion. The
  // axial term keeps it unloaded past vertical as the sine falls.
  const fold=Math.max(forwardFold(a),forwardFold(b))*smooth(.27,.04,closing)
  const bend=Math.max(a.sp,b.sp)-Math.min(0,upright)
  const tension=lerp(stretch,smooth(.94,.5,bend),fold)
  if(tension){
   for(let j=0;j<seamAllowance.length;j+=4){
    const k=seamAllowance[j]
    p[k]+=tension*seamAllowance[j+1];p[k+1]+=tension*seamAllowance[j+2];p[k+2]+=tension*seamAllowance[j+3]
   }
   relaxPatch(seamStencil.front,4,.57*tension)
   const support=Math.max(opened,compress,smooth(.38,.62,upright)*smooth(.48,.62,facing))
   if(gussetDrivers&&support)shapeInseam(a,b,dx,dy,dz,ex,ey,ez,hip,support)
   // The relaxed path is a property of each leg. Waiting for the far
   // knee to open enough used to stretch a stationary thigh sideways.
   const release=Math.max(opened,smooth(.71,.93,upright)*smooth(.16,0,closing))
   if(release){
    const layered=outer!=='none',knit=dressFit(s.outfit).visibleBottom==='biker'
    const own=release*(layered?.12:knit?.45:1)
    releaseMedial(a,5,own);releaseMedial(b,6,own)
    supportHip(a,5,opened,layered,knit);supportHip(b,6,opened,layered,knit)
   }
  }
  if(!gussetDrivers){
   flexRear(5,a,b);flexRear(6,b,a)
  }
 }
 // A deep fold shortens the inside of the hip. Project only the
 // compressed courses onto the tangent bisecting pelvis and femur.
 // Preserving the other two coordinates keeps both the original
 // cross section and the visible fold, including in a turned carrier.
 const crease=[,,,,,[],[]]
 // In a deep fold keep a longer anterior arc between the abdominal
 // wall and the femur. Give the narrow shared row to the tangent
 // projection, fading radial rotation out farther from the centre.
 const hipFlex=(axis,forward)=>smooth(-.05,-.54,axis)*smooth(.23,.71,forward)
 for(let j=0;j<partId.length;j++){
  const {x,y,id}=rows[j]
  if(y>242&&y<316&&(id===3||id>=5)&&abs(x)>1.5)crease[x<0?5:6].push(3*(base+j))
 }
 function seatFold(frames,id,garment){
  const a=frames[id][278],axis=a.c*a.cp
  // The outer cloth reaches compression earlier than the thinner
  // inner layer. Start turning its courses before they fold back.
  const thick=garment==='gym'||garment==='denim'||garment==='classic'
  const early=thick?.76:.45
  if(axis>early)return
  const sine=sqrt((1-axis)*.5),cosine=sqrt((1+axis)*.5)
  const n=Math.max(.000001,2*cosine*sine)
  const ex=-a.s*a.cp/n,ez=a.sp/n
  const ux=ex*sine,uy=cosine,uz=ez*sine
  const weight=smooth(early,thick?.38:.1,axis),sideX=26*side(id)
  const cut=rig[id].mark?.y||1000
  const last=trunk.cuts.at(-1)?.y||0
  const inner=thick?-1:4,outer=thick?16:18
  const flex=hipFlex(axis,a.sp)
  for(const k of crease[id]){
   const y=bind[k+1],h=y-278
   if(y>cut-1||y<last+1)continue
   const x=bind[k]-314,w=(x-sideX)*ex+(bind[k+2]+3)*ez
   if(w<=inner)continue
   const bend=flex*smooth(21,6,abs(h))
   const amount=weight*smooth(inner,outer,w)*smooth(0,lerp(7.6,3,bend),abs(x))*smooth(37,7,abs(h))*
    smooth(1,12,cut-y)*smooth(1,12,y-last)
   // Preserve a fraction of each course even at maximum flexion.
   const q=(p[k]-a.x)*ux+(p[k+1]-a.y)*uy+(p[k+2]-a.z)*uz
   // Limit extra arc length to the crease. Applying its derivative
   // all the way up to the abdomen pulls that panel inside the body.
   const arc=.381*h+(bend?2.44*bend*Math.tanh(h/7):0)
   const shift=(arc-2*sine-q)*amount
   p[k]+=shift*ux;p[k+1]+=shift*uy;p[k+2]+=shift*uz
  }
 }
 // A chord between two rigid transforms loses the anterior surface
 // in flexion. Transport a rounded course along the bisector instead.
 // Keep the longitudinal spacing from seatFold and give fitted hems
 // more freedom to follow their own inextensible panels.
 const arcFold=[,,,,,[],[]]
 for(let j=0;j<partId.length;j++){
  const {x,y,id}=rows[j]
  if(y>196&&y<362&&(id===3||id>=5))arcFold[x<0?5:6].push(3*(base+j))
 }
 for(let i=0;i<base;i++){
  const y=bind[3*i+1],id=region[i]
  if(y>303&&y<362&&(id===5||id===6))arcFold[id].push(3*i)
 }
 function arcHip(frames,id,garment){
  const a=frames[id][278],axis=clamp(a.c*a.cp,-1,1)
  if(axis>.92||a.sp<.05)return
  const n=Math.max(.000001,sqrt(1-axis*axis)),ex=-a.s*a.cp/n,ez=a.sp/n
  const st=sqrt(.5*(1-axis)),ct=sqrt(.5*(1+axis))
  const weight=smooth(.92,.23,axis)*smooth(.26,.87,ez)*smooth(-.92,-.57,axis),d=side(id)
  if(!weight)return
  const width=41+Math.max(0,st/ct-.65)*11
  const stiff=garment==='denim'||garment==='classic'||garment==='gym'
  const fabric=stiff?.128*smooth(.63,.91,ez):garment==='biker'?.34:.59
  const cut=rig[id].mark?.y||1000
  const last=trunk.cuts.at(-1)?.y||0
  const other=frames[11-id][278]
  const common=smooth(.35,.07,abs(a.sp-other.sp)+abs(a.c*a.cp-other.c*other.cp)+abs(a.s*a.cp-other.s*other.cp))
  for(const k of arcFold[id]){
   if(k<3*base)continue
   const y=bind[k+1],h=(region[k/3]===3?0:y)+local[k+1]-278
   if(y>cut-1||y<last+1)continue
   const x=bind[k]-314
   const u=weight*lerp(smooth(2,21,abs(x)),1,common)*smooth(41,14,abs(h))*
    smooth(1,12,cut-y)*smooth(1,12,y-last)
   if(u<=0)continue
   const along=h>6?h:h< -6?0:(h+6)*(h+6)/24
   const dx=x-d*(26-4/114*along),dz=bind[k+2]+3+11/114*along
   const w=ex*dx+ez*dz
   const span=35+.38*w,dist=abs(h)
   const broad=dist>span?dist:.5*(span+h*h/span)
   const u0=clamp(h/width,-1,1)
   const cross=w*ct+st*broad
   const alongArc=h*ct-w*st*u0
   const Y=alongArc*ct-cross*st,W=alongArc*st+cross*ct
   const q=ct*(p[k+1]-a.y)+st*((p[k]-a.x)*ex+(p[k+2]-a.z)*ez)
   const shift=(q-alongArc)*.89
   const amount=u*fabric*(1-clothBend(garment))*(garment==='gym'?smooth(.33,-.27,axis):1)
   p[k]+=(a.x+dx+ex*(W-w+st*shift)-p[k])*amount
   p[k+1]+=(a.y+Y+ct*shift-p[k+1])*amount
   p[k+2]+=(a.z+dz+ez*(W-w+st*shift)-p[k+2])*amount
  }
 }
 function clothBend(garment){
  return garment==='denim'||garment==='classic'?0.3:garment==='gym'?0.54:garment==='biker'?0.49:1
 }
 // In deep flexion a rigid rotation reverses the order of the inner
 // courses. Work in the bisecting plane of the femur and the pelvis.
 // Give the compressed arc a positive derivative and broaden its radius
 // as the two surfaces touch, preserving freedom to slide sideways.
 function fanHip(frames,id,garment){
  const a=frames[id][278],axis=clamp(a.c*a.cp,-1,1)
  if(axis>.62||a.sp<.06)return
  const n=Math.max(.000001,sqrt(1-axis*axis)),ex=-a.s*a.cp/n,ez=a.sp/n
  const st=sqrt(.5*(1-axis)),ct=sqrt(.5*(1+axis)),d=side(id)
  // Stiff hems still have to travel around the inside of a deep fold.
  const bend=lerp(clothBend(garment),1,.66*(garment==='gym'?smooth(.18,-.48,axis):smooth(-.08,-.43,axis)))
  const weight=bend*(garment==='gym'?smooth(.27,-.3,axis):smooth(.62,-.16,axis))*smooth(.32,.93,ez)
  if(!weight)return
  const cut=rig[id].mark?.y||1000,last=trunk.cuts.at(-1)?.y||0,other=frames[11-id][278]
  const common=smooth(.54,.04,abs(a.sp-other.sp)+abs(a.c*a.cp-other.c*other.cp)+abs(a.s*a.cp-other.s*other.cp))
  const deep=smooth(.22,-.67,axis)
  const fan=28+20*hipFlex(axis,a.sp)
  for(const k of arcFold[id]){
   const y=bind[k+1],h=k<3*base?y-278:(region[k/3]===3?0:y)+local[k+1]-278
   if(y>cut-1||y<last+1)continue
   const x=bind[k]-314,dist=abs(h)
   const along=h>6?h:h< -6?0:(h+6)*(h+6)/24
   const dx=x-d*(26-4/114*along),dz=bind[k+2]+(k<3*base?0:3+11/114*along)
   const w=ex*dx+ez*dz
   if(w<=-2)continue
   const u=weight*lerp(smooth(3,fan,abs(x)),1,common)*smooth(-2,16,w)*smooth(80,41,dist)*
     smooth(1,16,cut-y)*smooth(1,16,y-last)
   if(u<=0)continue
   const sy=p[k+1]-a.y,sz=(p[k]-a.x)*ex+(p[k+2]-a.z)*ez
   const q=ct*sy+st*sz,r=ct*sz-st*sy
   const reach=Math.min(41,(17+w*.21)*st/Math.max(.23,ct))
   const width=sqrt(25*25+1.28*reach*reach)
   const slope=ct*(h-reach*Math.tanh(h/width))
   const span=33+14*deep+.18*w
   const radial=w*ct+st*(dist<span?.5*(span+h*h/span):dist)
   const dq=(slope-q)*u,dr=(radial-r)*u*.48
   const z=dr*ct+dq*st
   p[k]+=z*ex;p[k+1]+=ct*dq-st*dr;p[k+2]+=z*ez
  }
 }
 // For deep flexion use the plane normal to the bisector of the
 // pelvic and femoral axes. The two sides can slide in that plane.
 // When the leg adducts, part of the opposite abdominal panel can
 // bear on this thigh too. Never pull the other leg across the seam.
 function hipPressure(frames,id){
  const a=frames[id][278],axis=clamp(a.c*a.cp,-1,1)
  if(axis>.16||a.sp<.18)return 0
  const near=rig[id].mark?.y??500,last=trunk.cuts.at(-1)?.y||0
  if(near<=280||last>274)return 0
  const n=sqrt(Math.max(.00001,1-axis*axis)),ex=-a.s*a.cp/n,ez=a.sp/n
  const st=sqrt(.5*(1-axis)),ct=sqrt(.5*(1+axis)),d=side(id)
  const inward=Math.max(0,-d*ex*n)
  const gain=smooth(-.09,-.49,axis-.94*inward)*smooth(.28,.7,ez)*smooth(.16,-.1,axis)
  if(!gain)return 0
  // With a crossed leg the thicker central abdominal wall bears
  // on the quadriceps. Share that pressure farther down the leg.
  const middle=4.2*smooth(.02,.21,inward),margin=.68+.29*smooth(.14,.36,inward)
  for(let pass=0;pass<2;pass++){
   const strip=arcFold[pass?11-id:id]
   for(const k of strip){
    const y=bind[k+1],h=y-278,dist=abs(h)
    if(dist>=79||y<=last+1||y>=near-1)continue
    if(pass&&(region[k/3]!==3||h>=0))continue
    const x=p[k]-a.x,z=p[k+2]-a.z,b=p[k+1]-a.y
    const lateral=-d*(x*ez-z*ex),across=x*ex+z*ez
    const r=ct*across-st*b
    if(r<=4||lateral>=53||lateral<=-43)continue
    let contact=gain*smooth(4,14,r)*smooth(1,14,y-last)*smooth(1,14,near-y)
    if(pass){
     // During a roll a crossed thigh's bisector can reach the far
     // hip. Taper its load over the abdominal wall before the welded
     // row, where the other femur takes over. Keep the centre shared.
     const w=abs(rest[k])
     contact*=smooth(42,21,w)*(1-smooth(17,36,w)*smooth(245,268,y))
    }
    const weight=contact*smooth(53,29,lateral)*smooth(-43,-25,lateral)*smooth(79,58,dist)*smooth(1,9,dist)
    // Both skins approach the same rounded profile. The soft positive
    // part tapers compression to zero before the surfaces separate.
    const q=ct*b+st*across
    const volume=1.35+6.45*smooth(-6,22,lateral)+middle*smooth(-17,9,lateral)*smooth(11,27,r)
    const center=smooth(6,25,r)*volume*(1-.31*smooth(28,55,r))
    const sign=h<0?-1:1,delta=margin+sign*(center-q),soft=3
    let move=delta< -soft?0:sign*weight*(delta>soft?delta:.25*(delta+soft)*(delta+soft)/soft)
    // At the welded lateral fold keep positive spacing along the
    // tangent. A flat clamp there reverses the narrow last two rows.
    const tangent=contact*smooth(30,10,dist)*smooth(5,-17,lateral)*smooth(-41,-25,lateral)
    move+=tangent*(center+ct*.55*h-q-move)
    p[k]+=move*st*ex;p[k+1]+=move*ct;p[k+2]+=move*st*ez
   }
  }
  return gain
 }
 // Redistribute excess shear on the shared inner rows. A deep fold can
 // drive their incident edges almost parallel while the two thighs have
 // different inclinations. Work on the original welded triangles only.
 let hipStencil
 function hipPatch(seam){
  // Include the posterior turn of the hip. Truncating the stencil at
  // the side of the thigh leaves a hard edge in a deep diagonal fold.
  const near=new Map()
  for(let i=0;i<index.length;i+=3)for(let o=0;o<3;o++){
   const k=3*index[i+o]
   if(k<3*base)continue
   const {x,y,z}=rows[k/3-base]
   if(seam?(y<=260||y>=313||abs(x)>=20||z<=-27):
    (y<231||y>316||abs(x)>67||abs(x)>12&&z< -26))continue
   if(!near.has(k))near.set(k,new Set())
   near.get(k).add(3*index[i+(o+1)%3]).add(3*index[i+(o+2)%3])
  }
  const links=[],lookup=[],gain=[],weights=[],fan=[],front=[],tension=[]
  for(const [k,h] of near){
   const {x,y,z}=rows[k/3-base]
   if(seam){
    const w=smooth(260,277,y)*smooth(313,293,y)*smooth(20,12,abs(x))*smooth(-27,-13,z)
    if(w<=.001)continue
    const {id,anchor}=rows[k/3-base]
    if(id===5||id===6){
     const t=anchor*smooth(19,5,abs(x))*smooth(304,290,y)*smooth(-13,-4,z)*smooth(23,14,z)
     if(t)fan.push(k,4.6*side(id)*t)
    }
    const turn=smooth(269,276,y)*smooth(303,289,y)*smooth(16,6,abs(x))*smooth(-5,5,z)*smooth(22,17,z)
    if(turn>.001){front.push(k,links.length,h.size);tension.push(turn)}
    weights.push(w)
   }else{
    const w=smooth(231,248,y)*smooth(318,308,y)*smooth(67,54,abs(x))*Math.max(smooth(-26,-7,z),smooth(12,3,abs(x)))
    const f=smooth(-7,7,x)
    // Include the full span loaded by hipPressure on the anterior
    // abdominal wall, even when the opposite thigh is unloaded.
    const frontLoad=smooth(42,21,abs(x))*smooth(284,275,y)*smooth(4,17,z)
    gain.push(w,f,Math.max(smooth(.5,.2,abs(f-.5)),frontLoad))
   }
   lookup.push(k,links.length,h.size);links.push(...h)
  }
  const patch={indices:Int32Array.from(lookup),links:Int32Array.from(links),gain:Float32Array.from(gain),
   load:seam?Float32Array.from(weights):new Float64Array(lookup.length/3),
   fan:Float32Array.from(fan),buf:new Float32Array(lookup.length)}
  // The common case needs just the front turn. Both passes operate
  // sequentially, so share the neighbour table and scratch memory.
  if(seam)patch.front={indices:Int32Array.from(front),load:Float32Array.from(tension),links:patch.links,buf:patch.buf}
  return patch
 }
 function spreadHip(frames,pressure,bare,paired){
  const fit=dressFit(s.outfit),thick=!fit.skirt&&fit.outerBottom!=='none'
  const gain=id=>{
   const a=frames[id][278],axis=a.c*a.cp
   if(thick)return smooth(.26,-.31,axis)*smooth(.07,.39,a.sp)
   // A lateral swing carries the crease around the socket. Release
   // the front arch before its load can stretch the rear stitch.
   const arch=bare?.7*smooth(.48,.13,axis)*smooth(.38,.26,abs(a.s*a.cp)):0
   return Math.max(arch,smooth(.38,-.49,axis))*smooth(.23,.64,a.sp)
  }
  const l=Math.max(paired,gain(5)),r=Math.max(paired,gain(6))
  if(!l&&!r)return
  hipStencil??=hipPatch(false)
  const {indices,gain:weights,load}=hipStencil
  const cut=trunk.cuts.at(-1)?.y||0,till5=rig[5].mark?.y||500,till6=rig[6].mark?.y||500
  // Only share load through the seam when folding into the pelvis.
  // During abduction decay to zero at the stitch on each side, so
  // smoothing the compressed hip cannot pull on the unloaded leg.
  const a=frames[5][278],b=frames[6][278]
  const opening=smooth(0,.16,a.s*a.cp-b.s*b.cp)*lateralOpening(a,b)
  const maximum=Math.max(l,r)
  for(let h=0,i=0;i<indices.length;h++,i+=3){
   const f=weights[i+1],y=bind[indices[i]+1],end=f>.5?till6:till5
   const shared=lerp(lerp(l,r,f),maximum,weights[i+2]*pressure)
   const own=(f<.5?l:r)*smooth(0,.28,abs(f-.5))
   const bend=lerp(shared,own,opening)
   load[h]=.76*weights[i]*bend*smooth(2,9,y-cut)*smooth(3,10,end-y)
  }
  relaxPatch(hipStencil,4+7*smooth(0,.8,pressure)+17*paired)
 }
 function relaxPatch({indices,links,load,buf},passes,strength=1){
  // The binding has fixed Float32 weights. The wider hip patch uses
  // double-precision live loads and stays on the ordinary path.
  const relax=pool.ops?.relaxCourses
  if(relax&&load instanceof Float32Array&&p.buffer===loom.buffer){
   const a=indices.length,b=a+links.length,c=b+load.length
   if(c+a<=loom.length){
    const table=pool.transfer,offset=table.byteOffset
    table.set(indices);table.set(links,a);loom.set(load,b)
    relax(p.byteOffset,offset,offset+4*a,offset+4*b,offset+4*c,load.length,passes,strength)
    return
   }
  }
  for(let pass=0;pass<passes;pass++){
   const amount=strength*Math.min(1,passes-pass)
   for(let i=0,h=0;i<indices.length;i+=3,h++){
    const k=indices[i],n=indices[i+2],u=load[h]*amount
    if(!u){buf[i]=buf[i+1]=buf[i+2]=0;continue}
    let x=0,b=0,z=0
    for(let a=indices[i+1],t=a+n;a<t;a++){
     const m=links[a]
     x+=p[m];b+=p[m+1];z+=p[m+2]
    }
    buf[i]=(x/n-p[k])*u;buf[i+1]=(b/n-p[k+1])*u;buf[i+2]=(z/n-p[k+2])*u
   }
   for(let i=0;i<indices.length;i+=3){
    const k=indices[i]
    p[k]+=buf[i];p[k+1]+=buf[i+1];p[k+2]+=buf[i+2]
   }
  }
 }
 // Deep flexion can gather several material rows at the adductor
 // origin. Re-space them along the *posed* curves. Each curve starts
 // at the pelvic stitch and ends at the first free thigh (row 304).
 // This step preserves both ends and works on each leg independently.
 let outletFit
 function makeOutletFit(){
  const count=33,tracks=[]
  for(const id of [5,6]){
   const rings=pattern.legBands[id]
   for(let j=0;j<rings[0].length;j++){
    const v=rows[rings[0][j]-base]
    const gain=smooth(25,5,abs(v.x))*smooth(-22,-11,v.z)
    if(!gain)continue
    const path=new Int32Array(count+1),arc=new Float64Array(count+1)
    for(let i=0;i<=count;i++){
     const k=path[i]=3*rings[i][j]
     if(!i)continue
     const a=path[i-1]
     arc[i]=arc[i-1]+Math.hypot(rest[k]-rest[a],rest[k+1]-rest[a+1],rest[k+2]-rest[a+2])
    }
    tracks.push({path,arc,gain})
   }
  }
  // Fair shear across the inner band only. The short anterior
  // return has a different spacing and stays on the pubic arch.
  seamStencil??=hipPatch(true)
  const stencil={...seamStencil,load:seamStencil.load.slice()}
  for(let j=0;j<stencil.load.length;j++){
   const k=stencil.indices[3*j]
   const end=23+.9*smooth(1,6,abs(rest[k]))
   stencil.load[j]*=smooth(267,275,rest[k+1])*smooth(end,19,rest[k+2])
  }
  return {count,tracks,stencil,total:new Float64Array(count+1),buf:new Float64Array(3*count)}
 }
 // With both legs tilted to the same side, material points directly
 // opposite each other can slide past the entire width of the seam.
 // Absorb shear symmetrically about their moving midpoint. Taper to
 // zero on the fixed stitch, the lateral thigh and the free shaft.
 function balanceAdductors(a,b,paired){
  const axes=a.c*a.cp*b.c*b.cp+a.s*a.cp*b.s*b.cp+a.sp*b.sp
  const swing=abs(a.s*a.cp+b.s*b.cp)
  const contact=paired*smooth(-.35,.29,axes)*smooth(.04,.46,swing)*smooth(.37,0,a.s*a.cp-b.s*b.cp)
  if(!contact)return
  const L=pattern.legBands[5],R=pattern.legBands[6],n=L[0].length
  const front=n-(saddle.length-1)
  for(let j=0;j<n;j++){
   const start=3*L[0][j],x=abs(rest[start]),z=rest[start+2]
   const weight=contact*smooth(24,3,x)*smooth(-24,-9,z)
   if(!weight)continue
   const opposite=(n+front-j)%n,turn=smooth(12,21,z)
   for(let h=1;h<43;h++){
    const k=3*L[h][j],m=3*R[h][opposite]
    const f=smooth(43,17,h)*weight*lerp(1,smooth(0,8,h),turn)
    const dy=(p[m+1]-p[k+1])*.42*f,dz=(p[m+2]-p[k+2])*.42*f
    p[k+1]+=dy;p[m+1]-=dy;p[k+2]+=dz;p[m+2]-=dz
    const half=.5*(p[m]-p[k]),mid=.5*(p[m]+p[k]),width=.5*(rest[m]-rest[k])
    const radius=lerp(half,width,.43*f)+.85*smooth(0,7,h)*f
    p[k]=mid-radius;p[m]=mid+radius
   }
  }
 }
 // A tightly folded shaft can bear on the far side of the pubic
 // arch while the knees are at different heights. Preserve a cushion
 // on the loaded side. Distribute its return down the medial wall,
 // leaving the centre stitch and the free thigh in place.
 function supportAdductor(id,r,other,paired){
  const d=side(id),axis=r.c*r.cp
  const flex=smooth(.12,-.45,axis)*smooth(.35,.6,r.sp)
  const inward=smooth(-.34,.28,d*r.s*r.cp)
  const load=flex*inward*Math.max(smooth(-.1,.23,d*other.s*other.cp),paired)
  if(!load)return
  const rings=pattern.legBands[id]
  for(let j=0;j<rings[0].length;j++){
   const weight=4.2*d*load*smooth(26,4,abs(rest[3*rings[0][j]]))
   if(!weight)continue
   for(let i=2;i<43;i++){
    const k=3*rings[i][j]
    p[k]+=weight*smooth(1,17,i)*smooth(43,27,i)*smooth(21,6,rest[k+2])
   }
  }
 }
 function settleOutlet(frames,paired,opening){
  const a=frames[5][278],b=frames[6][278]
  const bend=Math.max(paired,smooth(.36,-.32,a.c*a.cp)*smooth(.22,.69,a.sp),
   smooth(.36,-.32,b.c*b.cp)*smooth(.22,.69,b.sp))
  if(!bend)return
  const {count,tracks,stencil,total,buf}=outletFit??=makeOutletFit()
  for(const {path,arc,gain} of tracks){
   for(let i=1;i<=count;i++){
    const a=path[i-1],k=path[i]
    total[i]=total[i-1]+Math.hypot(p[k]-p[a],p[k+1]-p[a+1],p[k+2]-p[a+2])
   }
   const scale=total[count]/arc[count],amount=.83*gain*bend
   for(let i=1,j=1;i<count;i++){
    const length=arc[i]*scale
    while(j<count&&total[j]<length)j++
    const a=path[j-1],b=path[j],k=path[i]
    const t=(length-total[j-1])/Math.max(.00001,total[j]-total[j-1])
    for(let h=0;h<3;h++)buf[3*i+h]=lerp(p[k+h],lerp(p[a+h],p[b+h],t),amount)
   }
   for(let i=1;i<count;i++){
    const k=path[i]
    p[k]=buf[3*i];p[k+1]=buf[3*i+1];p[k+2]=buf[3*i+2]
   }
  }
  if(paired)balanceAdductors(a,b,paired)
  supportAdductor(5,a,b,paired)
  supportAdductor(6,b,a,paired)
  // During abduction the medial fibres follow their own femur.
  // Smoothing across the shared row here would tow the other leg.
  relaxPatch(stencil,20*bend*(1-opening),.71)
 }
 // Include the original scan beyond the last fitted ring. An index
 // on both sides of the join must receive its displacement only once.
 let legRings
 function touchBands(){
  if(!legRings){
   legRings={}
   for(const id of [5,6]){
    const indices=new Set()
    for(let i=0;i<base;i++){
     if(region[i]===id&&bind[i*3+1]>305&&bind[i*3+1]<376&&Math.abs(bind[i*3]-314)<46)indices.add(i)
    }
    for(const row of pattern.legBands[id])for(const i of row)indices.delete(i)
    legRings[id]=[...pattern.legBands[id],Array.from(indices)]
   }
  }
  return legRings
 }
 // Reproject the contact after the seam relaxation. The first ring is
 // welded, so the load starts at zero there. Use a broad return along
 // the thigh to take up the larger radius of a flexible base.
 let contactBanks
 function fitContactBanks(){
  const [a,b]=bodyTissue.pelvic
  const load=2.15*bodyTissue.shaft*Math.min(a.contactRange,b.contactRange)
  if(!load)return
  contactBanks??=[5,6].map(id=>{
   const rings=pattern.legBands[id],pairs=[]
   for(let h=1;h<rings.length;h++){
    const f=smooth(0,6,h)*smooth(rings.length-1,26,h)*(1+.51*smooth(9,22,h))
    for(const vertex of rings[h]){
     const k=3*vertex,x=abs(rest[k]),y=rest[k+1],z=rest[k+2]
     if(x>22||z< -15||z>23)continue
     const w=f*smooth(22,5,x)*Math.exp(-(((z-4.04-.161*(y-284))/9.7)**2))
     if(w>.00001)pairs.push(k,side(id)*w)
    }
   }
   return Float32Array.from(pairs)
  })
  for(let i=0;i<2;i++){
   const bank=contactBanks[i],gain=load*(1-bodyTissue.pelvic[i].spread)
   for(let j=0;j<bank.length;j+=2)p[bank[j]]+=gain*bank[j+1]
  }
 }
 const unfold=makeArmSweep(pattern,bind,p)
 const posterior=makeBackSurface(rows,base,p)
 let cachedLegs=false
 function pose(frames,tc,ts,breath,legRest){
  const parked=!trunk.cuts.length&&!trunk.upper.x&&!trunk.upper.y&&!trunk.upper.z&&!turned(trunk.upper)
  const reuse=parked&&legRest&&cachedLegs
  skin(frames,tc,ts,breath,p,reuse)
  if(parked&&!reuse)for(const pair of lower)pair.saved.set(pair.live)
  cachedLegs=parked
  join.relax(reuse)
  raised.fill(0)
  for(let id=1;id<=2;id++){
   const r=frames[id][128],lift=smooth(.46,-.28,r.c*r.cp)
   if(!lift||rig[id].cuts.some(m=>m.y<178))continue
   const span=Math.max(.001,Math.hypot(r.s*r.cp,r.sp))
   const x=-r.s*r.cp/span,z=r.sp/span,strip=deltoid[id],cap=liftShoulderCap(r,side(id))
   if(cap&&!dressFit(s.outfit).blouse&&!trunk.cuts.some(c=>c.y<166)){
    raised[id]=footSoft(.34,-.40,r.c*r.cp)*footSoft(.09,.68,-r.s*r.cp*side(id))
   }
   for(let j=0;j<strip.length;j+=5){
    const k=strip[j],a=x*strip[j+1]+z*strip[j+2]
    const move=strip[j+3]*lift*lerp(.24,1,smooth(-8,7,a))
    p[k]+=x*move;p[k+2]+=z*move
    if(cap&&strip[j+4])p[k+1]-=strip[j+4]*cap(p[k],p[k+1],p[k+2])
   }
  }
  const pattern=dressFit(s.outfit)
  posterior(frames,pattern)
  seatFold(frames,5,pattern.visibleBottom);seatFold(frames,6,pattern.visibleBottom)

  arcHip(frames,5,pattern.visibleBottom);arcHip(frames,6,pattern.visibleBottom)
  fanHip(frames,5,pattern.visibleBottom);fanHip(frames,6,pattern.visibleBottom)
  steady(frames,s.outfit,false)
  const pressure=Math.max(hipPressure(frames,5),hipPressure(frames,6))
  const bare=pattern.visibleBottom==='none'&&!s.tights&&saddle.length>0&&
   !(rig[5].mark?.y<334||rig[6].mark?.y<334||trunk.cuts.some(c=>c.y>260))
  const left=frames[5][278],right=frames[6][278]
  const paired=bare?smooth(.93,.42,Math.max(left.c*left.cp,right.c*right.cp))*
   smooth(.24,.56,Math.min(left.sp,right.sp)):0
  spreadHip(frames,pressure,bare,paired)
  // Resolve the arm against the actual loaded garment. Displacing the
  // side panel after this step would push it back through the sleeve.
  if(!pattern.blouse)tissueMotion(p,false,pattern,true)
  // Both sides of the axilla meet on a curved contact surface. As
  // the shoulder comes forward, press the inner arm and the ribs in
  // opposite directions along its normal. Only touch the short strip
  // that can be loaded. The two charts still share their top edge.
  for(let id=1;id<=2;id++){
   const r=frames[id][128],d=side(id)
   const medial=r.s*r.cp*d,down=r.c*r.cp
   const pressure=Math.max(shoulderReach(r.sp,medial,down),
    .68*footSoft(.02,.36,r.sp)*footSoft(-.07,.18,medial)*footSoft(.15,.51,down))
   // A near-parallel arm can touch the flank before the humerus has
   // swung forward. In that case resolve only actual overlap.
   const adjacent=footSoft(.84,.991,down)*footSoft(-.19,-.048,medial)
   if(pressure+adjacent<.0001||rig[id].cuts.some(m=>m.y<178))continue
   const strip=axilla[id]
   for(let j=0;j<strip.length;j+=4){
    const k=strip[j],dir=strip[j+1]
    const z=p[k+2]-trunk.upper.z-2,slope=.21+.017*z
    const separation=abs(p[k]-314-trunk.upper.x)-34.5+z*(.21+.0085*z)
    const gap=strip[j+3]+.36*pressure-dir*separation
    if(gap< -17)continue
    // The arm can slide over the ribs. The ribs themselves have
    // only a thin compliant layer, not the depth of the upper arm.
    const overlap=adjacent*footSoft(13,6,z)*Math.max(0,gap)
    const compression=Math.max(overlap,pressure*2.1*Math.log1p(exp(gap/2.1)))/(1+slope*slope)
    const travel=1.25+2.56*smooth(4,18,z)
    const shift=dir*strip[j+2]*(dir>0?compression:travel*Math.tanh(compression/travel))
    p[k]+=d*shift;p[k+2]+=slope*shift
   }
  }
  if(trunk.cuts.length&&trunk.cuts[0].y<175){
   for(let j=0,k=3*base;j<partId.length;j++,k+=3){
    if(partId[j]!==3||bind[k+1]>=175)continue
    const d=trunkPart(bind[k+1])
    if(!d)continue
    p[k]+=d.x-trunk.upper.x;p[k+1]+=d.y-trunk.upper.y;p[k+2]+=d.z-trunk.upper.z
   }
  }
  unfold(frames,tc,ts,pattern,raised)
  softenHem(frames,pattern)
  spreadCuffs(frames,pattern)
  tissueMotion(p,false,pattern,false,true)
  for(let id=1;id<=2;id++)if(raised[id])join.round(id,raised[id],false)
  for(let id=1;id<=2;id++)unfold.preserve(id,pattern)
  steady(frames,s.outfit,true)
  for(let id=1;id<=2;id++)unfold.fair(id,frames[id][128],pattern)
  const sport=pattern.visibleBottom==='gym',binding=sport||pattern.visibleBottom==='classic'
  if(binding)for(const q of cuffs){
   for(let i=0,k=3*(base+q.from)+2;i<q.z.length;i++,k+=3)q.z[i]=p[k]
  }
  // Only the exposed contact layer flattens. The pattern and rest fit
  // always keep their full, unloaded sagittal radius. For an intact,
  // locally driven rig every row has the same host. The tilted/curved
  // contact pass has already handled all of them in that frame.
  const allLocal=localMount(trunk.upper)&&!trunk.parts.length&&
   !rig[1].mark&&!rig[2].mark&&!rig[5].mark&&!rig[6].mark
  if(!allLocal)for(let j=0,k=3*base;j<partId.length;j++,k+=3){
   const z=p[k+2]
   if(z>=-24)continue
   const id=partId[j],y=bind[k+1]
   const host=id===3?bodyShift(y):rig[id].mark&&y>=rig[id].mark.y?null:limbBase(id)
   if(localMount(host)||seatMaterial(id,y))continue
   if(z> -91&&overEdge(p[k],p[k+1])<0){
    p[k+2]=id<3?armCushion(p[k],p[k+1],z):-24-4.55*Math.tanh((-24-z)/4.55)
   }
   else if(z<wardFloorZ+3)p[k+2]=floorContactZ(z)
  }
  if(!pattern.skirt)settleInseam(frames,pattern.outerBottom,paired,bare)
  if(bare){
   const opening=lateralOpening(left,right)*smooth(.035,-.19,right.s*right.cp-left.s*left.cp)
   if(opening){
    releaseMedial(left,5,opening);releaseMedial(right,6,opening)
    supportHip(left,5,opening,false,false);supportHip(right,6,opening,false,false)
   }
   settleOutlet(frames,paired,opening)
   if(bodyTissue.shaft)fitContactBanks()
  }
  // Fair the weld once, after both sides of the original mesh
  // have received the contact displacement for this frame.
  join.thigh(frames,pattern.visibleBottom)
  if(bare&&bodyTissue.shaft)bodyTissue.seatThighs?.(p,touchBands())
  normals()
  join.shade()
  for(let id=1;id<=2;id++)if(raised[id])join.round(id,raised[id],true)
 }
 // The same rows drive many thousands of vertices. Transfer only the
 // courses that touch a moving bone. Split torso panels keep their
 // per-vertex owner. After a limb cut, pack only the extra pairs of
 // rows that are actually referenced by the graded sleeve or trouser.
 function fittedBlock(){
  const stride=400,table=pool.take(Float64Array,7*stride*13)
  const lo=new Int32Array(7).fill(stride),hi=new Int32Array(7)
  const pivots=pool.take(Float64Array,35),pads=pool.take(Float32Array,2*(samples+1))
  const shape=pool.take(Float32Array,rows.length*3)
  for(let i=0;i<rows.length;i++){
   const id=driver[i],y=Math.floor(rows[i].y)
   if(!id)continue
   if(y<0||y+1>=stride)return null
   lo[id]=Math.min(lo[id],y);hi[id]=Math.max(hi[id],y+1)
  }
  // Temporary indices share the existing synchronous transfer buffer.
  // Nothing retains these views after the skinning call.
  let mounts,owners,style,split
  function packedRow(dst,k,r){
   dst[k]=r.x;dst[k+1]=r.y;dst[k+2]=r.z
   dst[k+3]=r.c;dst[k+4]=r.s;dst[k+5]=r.cp;dst[k+6]=r.sp
   dst[k+7]=r.ct;dst[k+8]=r.st;dst[k+9]=r.left;dst[k+10]=r.right
   dst[k+11]=r.squeeze;dst[k+12]=r.sag
  }
  function splitCourses(){
   const pairs=new Map(),slots=new Uint16Array(rows.length)
   for(let j=0,k=3*base;j<rows.length;j++,k+=3){
    const id=driver[j],y=bind[k+1]
    if(!id||partId[j]===3||!rig[id].mark||y<rig[id].mark.y)continue
    const key=segmentAt(id,y).row*stride+Math.floor(blend[j*8])
    // Zero selects the attached chain. Nonzero slots are one-based
    // offsets to adjacent rows, even at a fractional section plane.
    if(!pairs.has(key))pairs.set(key,1+2*pairs.size)
    slots[j]=pairs.get(key)
   }
   return {cuts:ids.map(id=>rig[id].cuts),keys:Int32Array.from(pairs.keys()),slots}
  }
  function dress(frames,tc,ts,breath,reuse){
   let index=0,offsets=0,slots=0,extra=0,cut=false
   const pieces=trunk.bands
   if(trunk.cuts.length&&(!simulation.webBudget||pieces.length>255))return false
   for(const id of ids){
    if(growing[id]||rig[id].mark&&!simulation.webBudget)return false
    if(rig[id].mark)cut=true
    pivots[28+id]=rig[id].mark?.y||0
    const links=frames[id],pivot=links[joints[id][0]]
    pivots[4*id]=pivot.x;pivots[4*id+1]=pivot.y;pivots[4*id+2]=pivot.z
    pivots[4*id+3]=rootRoll[id]
    for(let h=lo[id],k=13*(id*stride+h);h<=hi[id];h++,k+=13){
     const r=links[h]
     if(!r)return false
     packedRow(table,k,r)
    }
   }
   pads.set(trunkPadding.left.d);pads.set(trunkPadding.right.d,samples+1)
   if(trunk.cuts.length){
    const buffer=pool.transfer,bytes=(rows.length+7)&~7
    if(bytes+24*pieces.length>buffer.byteLength)return false
    if(mounts!==pieces||style!==s.outfit){
     owners??=new Uint8Array(rows.length)
     for(let j=0,k=3*base;j<owners.length;j++,k+=3){
      const i=armCarrier(partId[j],blend[8*j])?0:pieces.indexOf(bodyShift(bind[k+1]))
      if(i<0){mounts=null;return false}
      owners[j]=i
     }
     mounts=pieces;style=s.outfit
    }
    index=buffer.byteOffset;offsets=index+bytes
    new Uint8Array(buffer.buffer,index,rows.length).set(owners)
    const v=new Float64Array(buffer.buffer,offsets,3*pieces.length)
    for(let j=0,k=0;j<pieces.length;j++){
     const d=pieces[j]
     v[k++]=d.x;v[k++]=d.y;v[k++]=d.z
    }
   }
   if(cut){
    if(!split||ids.some((id,i)=>split.cuts[i]!==rig[id].cuts))split=splitCourses()
    const {keys}=split
    if(keys.length){
     const buffer=pool.transfer
     slots=offsets?offsets+24*pieces.length:buffer.byteOffset
     extra=slots+((split.slots.byteLength+7)&~7)
     if(keys.length>32767||extra+208*keys.length>buffer.byteOffset+buffer.byteLength)return false
     new Uint16Array(buffer.buffer,slots,rows.length).set(split.slots)
     const dst=new Float64Array(buffer.buffer,extra,26*keys.length)
     for(let j=0;j<keys.length;j++){
      const key=keys[j],source=frames[Math.floor(key/stride)],h=key%stride
      if(!source?.[h]||!source[h+1])return false
      packedRow(dst,26*j,source[h])
      packedRow(dst,26*j+13,source[h+1])
     }
    }
   }else split=null
   if(reuse)for(const pair of lower)pair.live.set(pair.saved)
   const d=trunk.upper
   pool.ops.dress(p.byteOffset+12*base,rows.length,blend.byteOffset,clothAxes.byteOffset,shape.byteOffset,
    partId.byteOffset,driver.byteOffset,relief.byteOffset,girdle.byteOffset,fan.byteOffset,transport.byteOffset,
    bridge.byteOffset,table.byteOffset,stride,pivots.byteOffset,pads.byteOffset,samples,tc,ts,breath,
    +!!(d.x||d.y||d.z),d.x,d.y,d.z,+reuse,index,offsets,slots,extra)
   return true
  }
  return {shape,dress}
 }
 const garment=pool.ops&&fittedBlock()
 function skin(frames,tc,ts,breath,out,reuse=false){
  const grading=out!==p
  // Only a leg swinging inward loads its side of the gusset. Always
  // start from the cut pattern so successive frames cannot add strain.
  // Update the same sparse weights for the JS and WebAssembly paths.
  if(gussetDrivers&&!reuse)for(let id=5;id<=6;id++){
   const d=gussetDrivers[id-5],f=frames[id][278]
   const load=grading||rig[id].mark?.y<334?0:smooth(.1,.35,side(id)*f.s*f.cp)
   const deep=load?smooth(.59,.32,f.c*f.cp):0
   if(d.load===load&&d.deep===deep)continue
   d.deep=deep;d.load=load
   const values=d.data
   for(let i=0;i<values.length;i+=4)clothAxes[values[i]]=values[i+1]-load*lerp(values[i+3],values[i+2],deep)
  }
  pelvicFrame(frames)
  // The mounted limb carries its material axes through the spine's
  // rotation. Only distribute the remaining swing-frame correction
  // over the sleeve. Reapplying the whole yaw near the vertical pole
  // twists the shoulder against the humerus, even on a passive lift.
  for(const id of [1,2]){
   const r=frames[id][128]
   rootRoll[id]=wrap(Math.atan2(r.s*r.sp,r.c+r.cp)-(r.twist||0))
  }
  if(!grading&&pool.ops&&garment&&garment.dress(frames,tc,ts,breath,reuse))return
  const left=trunkPadding.left.d,right=trunkPadding.right.d
  const moving=!grading&&(trunk.cuts.length||trunk.upper.x||trunk.upper.y||trunk.upper.z)
  const fit=clothAxes
  // A material course shares its interpolation point and transported
  // basis. At a cut, choose the owning chain individually as before.
  let band=-1,limb=0,st=0,ct=1,overhead=0,cx=0,cy=0,cz=0
  let next=reuse?lower[0]:null,block=0,skip=next?.first??-1
  for(let j=0,k=3*base,r0=0,off=0;j<partId.length;j++,r0+=8,k+=3,off+=6){
   if(j===skip){
    next.live.set(next.saved)
    j=next.end-1;r0=8*j;k=3*(base+j);off=6*j
    next=lower[++block];skip=next?.first??-1
    continue
   }
   const id=partId[j],y=blend[r0]
   const x=bind[k]-314,z=bind[k+2],a=blend[r0+1]
   const b=blend[r0+2],sign=blend[r0+5],t=blend[r0+3]
   const d=sign<0?left:right,u=blend[r0+6],l=u|0
   const force=grading?0:lerp(d[l],d[l<samples?l+1:l],u-l)*blend[r0+4]
   const w=x*(1+.005*breath*a)+sign*force*b
   let X=314+w+(tc*w-ts*(y-230)-w)*t,Y=(id===3?local[k+1]:id>=5?y+local[k+1]:y)+(ts*w+(tc-1)*(y-230))*t
   let Z=z*(1+.021*breath*a)+breath*.95*a
   if(id===3){
    const u=relief[j*3],v=relief[j*3+1],flank=relief[j*3+2]
    // Local pressure and torso roll move each side independently. At
    // the midline the support goes to zero, keeping the seam welded.
    const drift=clamp(ts*5.7+sign*force*.22,-1.45,1.45)
    X+=u*(drift+.21*sign*breath)+sign*flank*.178*breath
    Z+=breath*(u*.18+v*.47)-u*Math.abs(drift)*.34
   }
   if(y>237&&girdle[j]>0){
    const f=fit[off+4],h=y-278,d=z+3
    X+=f*(bridge[0]+bridge[1]*h+bridge[2]*d)
    Y+=f*(bridge[3]+bridge[4]*h+bridge[5]*d)
    Z+=f*(bridge[6]+bridge[7]*h+bridge[8]*d)
   }
   if(moving){
    const part=armCarrier(id,y)?trunk.upper:bodyShift(bind[k+1])
    if(part){X+=part.x;Y+=part.y;Z+=part.z}
   }
   const hint=driver[j]
   if(hint){
    const mark=!grading&&rig[hint].mark,free=id!==3&&mark&&bind[k+1]>=mark.y
    const h=y|0,table=frames[free?segmentAt(hint,bind[k+1]).row:hint],r=table[h]
    if(hint!==limb||y!==band||mark){
     limb=hint;band=y
     const q=blend[r0+7],v=table[h+1]
     cx=lerp(r.x,v.x,q);cy=lerp(r.y,v.y,q);cz=lerp(r.z,v.z,q)
     st=r.st;ct=r.ct
     const turn=rootRoll[hint]*transport[j]
     if(!free&&abs(turn)>.00001){
      const a=turn*(mark?smooth(mark.y,mark.y-11,y):1)
      const c=cos(a),s=sin(a)
      st=r.st*c+r.ct*s;ct=r.ct*c-r.st*s
     }
     overhead=hint<3&&!free?smooth(.58,-.57,r.c*r.cp)*(mark?smooth(mark.y,mark.y-13,y):1):0
    }
    const u=fit[off],dy=fit[off+1],depth=fit[off+2]
    const push=(u<0?r.left:r.right)*fit[off+3],pad=u<0?-push:push
    const lx=(u+push)*(1+r.squeeze*.38)
    const lz=depth*(1-r.squeeze-.023*pad)+r.sag
    const dx=lx*ct-lz*st,dz=lx*st+lz*ct
    const tx=cx+r.c*dx+r.s*(r.sp*dz-r.cp*dy)
    const ty=cy+r.s*dx-r.c*(r.sp*dz-r.cp*dy)
    const tz=cz+r.cp*dz+r.sp*dy
    const drive=fit[off+5]
    let f=mark&&id!==3?Math.max(drive,smooth(mark.y-9,mark.y,y)):drive
    // The clavicle and scapula elevate with the arm. Keep the top of
    // the deltoid riding over the joint instead of folding onto itself.
    const lift=overhead*girdle[j]
    if(lift>0)f-=f*(1-f)*.75*lift*clamp(.71+z*.045,0,1)
    if(f>=.99999){X=tx;Y=ty;Z=tz}
    else{
     // Rotate around the root at approximately constant radius. Linear
     // skinning alone collapses the shoulder under lateral abduction.
     const origin=frames[hint][rig[hint].main.nodes[0].by]
     const ox=origin.x,oy=origin.y,oz=origin.z
     const ux=X-ox,uy=Y-oy,uz=Z-oz
     const vx=tx-ox,vy=ty-oy,vz=tz-oz
     const ax=lerp(ux,vx,f),ay=lerp(uy,vy,f),az=lerp(uz,vz,f)
     const size=lerp(ux*ux+uy*uy+uz*uz,vx*vx+vy*vy+vz*vz,f)
     const scale=1+.76*clamp(sqrt(size/Math.max(.01,ax*ax+ay*ay+az*az))-1,0,.49)
     X=ox+ax*scale;Y=oy+ay*scale;Z=oz+az*scale
    }
    if(lift>0){
     X+=sign*3.64*fan[j]*overhead;Y-=lift*4.58
     Z+=lift*(z+2.2)*.048
    }
   }

   out[k]=X;out[k+1]=Y;out[k+2]=Z
  }
 }
 // Recompute actual normals in posed space. Never cross the two halves
 // of an active cut, even when one half is tumbling several bones away.
 // Each regular cell is stored as (a,b,c), (c,b,d). Group complete
 // interior cells once. Singles and joins with the original scan keep
 // their triangle-wise path, as do panels spanning an open shoulder.
 function quadRuns(index){
  const cells=[]
  for(let i=0;i<index.length;){
   const a=index[i],b=index[i+1],c=index[i+2],d=index[i+5]
   if(a>=base&&b>=base&&c>=base&&d>=base&&c===index[i+3]&&b===index[i+4]){
    const h=cells.length-1
    if(cells[h]===i)cells[h]=i+6
    else cells.push(i,i+6)
    i+=6
   }else i+=3
  }
  return cells
 }
 const wholePanels={faces:index,cells:quadRuns(index)}
 const faceBatch=pool.ops&&pool.transfer
 let packedFaces=null,blocks
 function quadNormals(index,lo,hi){
  const round=Math.fround
  for(let i=lo;i<hi;i+=6){
   const a=3*index[i],b=3*index[i+1],c=3*index[i+2],d=3*index[i+5]
   const bx=p[b],by=p[b+1],bz=p[b+2],cx=p[c],cy=p[c+1],cz=p[c+2]
   const x=bx-p[a],y=by-p[a+1],z=bz-p[a+2]
   const u=cx-p[a],v=cy-p[a+1],w=cz-p[a+2]
   const tx=y*w-z*v,ty=z*u-x*w,tz=x*v-y*u
   const h=bx-cx,j=by-cy,k=bz-cz,l=p[d]-cx,m=p[d+1]-cy,n=p[d+2]-cz
   const sx=j*n-k*m,sy=k*l-h*n,sz=h*m-j*l
   N[a]+=tx;N[a+1]+=ty;N[a+2]+=tz
   // Keep the same Float32 rounding between the two face additions.
   N[b]=round(N[b]+tx)+sx;N[b+1]=round(N[b+1]+ty)+sy;N[b+2]=round(N[b+2]+tz)+sz
   N[c]=round(N[c]+tx)+sx;N[c+1]=round(N[c+1]+ty)+sy;N[c+2]=round(N[c+2]+tz)+sz
   N[d]+=sx;N[d+1]+=sy;N[d+2]+=sz
  }
 }
 // A change to an arm cut only changes which triangles can contribute
 // to the normal. Keep that decision until topology or pattern changes.
 let panelsFor=null,trimmed
 function normalFaces(){
  const a=rig[1],b=rig[2]
  if(panelsFor&&panelsFor.a===a&&panelsFor.b===b)return panelsFor
  trimmed??=new Uint32Array(index.length)
  let j=0
  for(let i=0;i<index.length;i+=3){
   const x=index[i]*3,y=index[i+1]*3,z=index[i+2]*3,h=bind[x]<314?1:2
   const low=Math.min(bind[x+1],bind[y+1],bind[z+1]),high=Math.max(bind[x+1],bind[y+1],bind[z+1])
   if(low<186&&segmentAt(h,low)!==segmentAt(h,high))continue
   trimmed[j++]=index[i];trimmed[j++]=index[i+1];trimmed[j++]=index[i+2]
  }
  const faces=trimmed.subarray(0,j)
  panelsFor={a,b,faces,cells:quadRuns(faces)}
  return panelsFor
 }
 function normals(){
  const first=base*3
  const m1=rig[1].mark?.y??999,m2=rig[2].mark?.y??999
  const clipped=m1<186||m2<186
  const {faces,cells}=clipped?normalFaces():wholePanels
  if(pool.ops&&p.buffer===pool.ops.memory.buffer&&N.buffer===p.buffer){
   if(packedFaces!==faces){
    blocks=[]
    for(let i=0;i<faces.length;i+=faceBatch.length)blocks.push(faces.subarray(i,i+faceBatch.length))
    packedFaces=faces
   }
   N.fill(0,first,3*end)
   for(const block of blocks){
    faceBatch.set(block)
    pool.ops.panelNormals(p.byteOffset,N.byteOffset,faceBatch.byteOffset,block.length,first)
   }
   pool.ops.normalizePanels(N.byteOffset,first,3*end)
   return
  }
  N.fill(0,first,3*end)
  let run=0,next=cells[0]
  for(let i=0;i<faces.length;i+=3){
   if(i===next){
    const stop=cells[run+1]
    quadNormals(faces,i,stop)
    i=stop-3;run+=2;next=cells[run]
    continue
   }
   const a=faces[i]*3,b=faces[i+1]*3,c=faces[i+2]*3
   const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
   const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
   const tx=y*w-z*v,ty=z*u-x*w,tz=x*v-y*u
   if(a>=first){N[a]+=tx;N[a+1]+=ty;N[a+2]+=tz}
   if(b>=first){N[b]+=tx;N[b+1]+=ty;N[b+2]+=tz}
   if(c>=first){N[c]+=tx;N[c+1]+=ty;N[c+2]+=tz}
  }
  for(let k=first;k<3*end;k+=3){
   const x=N[k],y=N[k+1],z=N[k+2],len=sqrt(x*x+y*y+z*z)
   if(len<1e-6){N[k]=0;N[k+1]=0;N[k+2]=1}
   else{N[k]=x/len;N[k+1]=y/len;N[k+2]=z/len}
  }
 }
 function releaseCuffs(fit){
  const sport=fit.visibleBottom==='gym'
  if(!sport&&fit.visibleBottom!=='classic')return
  for(const q of cuffs)if(!rig[q.id].cuts.some(m=>m.y>277&&m.y<323))pressCuff(q,sport)
 }
 return {cut,pose,steady,weights,driver,tissueMotion,contactFront,releaseCuffs}
}
// Fair a few rows on either side of the five zippers. All UV duplicates
// are constrained as one vertex. The normal stencil also crosses the seam,
// avoiding independent hard highlights on the upper arm or thigh.
function makeTailorSeams(pattern,bind,rest,p,N,region,pool){
 const {base,end,rim,index,keep}=pattern
 const groups=[],weld=new Map(),lookup=new Int32Array(end).fill(-1)
 const weight=(x,h,w)=>clamp(1-Math.abs(x-h)/w,0,1)
 for(let i=0;i<end;i++){
  const k=3*i,id=region[i],x=rest[k],y=rest[k+1],z=rest[k+2],by=bind[k+1]
  let alpha=0
  if(i<base&&id===0&&y>92.9&&Math.abs(x)<20&&z<10&&z>-23)alpha=weight(y,97.9,5.2)
  if(i>=base&&id===3&&y<112.2)alpha=weight(y,104.97,7.25)
  if(id===1||id===2)alpha=weight(by,170.5,10.1)
  if(id===5||id===6)alpha=weight(by,318.6,11.3)
  if(i>=base&&y>112&&y<148){
   if(y>119)alpha=Math.max(alpha,.94*weight(y,133,14.5))
   else if(Math.abs(x)>14)alpha=Math.max(alpha,.13*weight(y,119,7))
  }
  if(i>=base&&y>252&&y<287)alpha=Math.max(alpha,.58*weight(y,268.8,15))
  if(!alpha)continue
  const key=i>=base?i:id+'/'+x+'/'+y+'/'+z
  if(!weld.has(key)){
   weld.set(key,groups.length);groups.push({k,all:[],near:new Set(),alpha,id,by})
  }
  const h=weld.get(key);lookup[i]=h;groups[h].all.push(k)
 }
 const tri=[]
 for(const F of [keep,index])for(let j=0;j<F.length;j+=3){
  const a=F[j],b=F[j+1],c=F[j+2]
  if(lookup[a]<0&&lookup[b]<0&&lookup[c]<0)continue
  tri.push(a*3,b*3,c*3)
  for(let h=0;h<3;h++){
   const i=lookup[F[j+h]]
   if(i<0)continue
   groups[i].near.add(F[j+(h+1)%3]*3);groups[i].near.add(F[j+(h+2)%3]*3)
  }
 }
 // Three smooth passes and a small reverse pass use exactly the same
 // neighbourhood. Keep the adjacency, copy lists and weights packed.
 // Thigh and hip seams have no neighbours on the mobile upper panel.
 // Arrange them after shoulder and collar rows, within each chart. The
 // index remap changes neither the winding nor the summation order.
 const rank=g=>(g.k>=3*base?2:0)+(g.by>=220?1:0)
 groups.sort((a,b)=>rank(a)-rank(b))
 const count=groups.length,faces=new Int32Array(tri)
 let upperScan=0,original=0,upperFit=0
 let independent=true
 for(let i=0;i<count;i++){
  const g=groups[i],section=rank(g)
  if(section===0)upperScan++
  if(section<2)original++
  if(section<3)upperFit++
  for(const k of g.all)lookup[k/3]=i
  if(section&1){
   if(rest[g.k+1]<249)independent=false
   for(const k of g.near)if(rest[k+1]<249)independent=false
  }
 }
 const lo=pool.take(Uint32Array,count+1),copy=pool.take(Uint32Array,count+1),coeff=new Float64Array(count)
 const enabled=pool.take(Uint8Array,count),id=new Uint8Array(count),row=new Float64Array(count)
 const neighbors=[],seams=[]
 for(let i=0;i<count;i++){
  const g=groups[i]
  neighbors.push(...g.near);seams.push(...g.all)
  lo[i+1]=neighbors.length;copy[i+1]=seams.length
  coeff[i]=g.alpha;id[i]=g.id;row[i]=g.by
 }
 const from=pool.take(Uint32Array,neighbors),to=pool.take(Uint32Array,seams)
 const destination=new Int32Array(faces.length)
 for(let i=0;i<faces.length;i++)destination[i]=lookup[faces[i]/3]*3
 // An intact join is a small fixed stencil. After the first pass every
 // welded copy is identical. Keep intermediate positions densely packed
 // and scatter to the full mesh only once. A cut retains the original
 // indexing, including each disabled neighbour on its own side.
 const perimeter=[],edgeMap=new Map(),inside=pool.take(Uint32Array,from.length)
 for(let i=0;i<from.length;i++){
  const k=from[i],index=lookup[k/3]
  if(index>=0)inside[i]=3*index
  else{
   if(!edgeMap.has(k)){edgeMap.set(k,3*(count+perimeter.length));perimeter.push(k)}
   inside[i]=edgeMap.get(k)
  }
 }
 const edge=new Uint32Array(perimeter)
 const scratch=pool.take(Float32Array,3*(count+edge.length)),interim=pool.take(Float32Array,scratch.length)
 const coeffs=[pool.take(Float64Array,2*count),pool.take(Float64Array,2*count)]
 for(let j=0;j<2;j++)for(let i=0;i<count;i++){
  const n=lo[i+1]-lo[i],f=n>0?coeff[i]*(j?-.2:.653):0
  coeffs[j][2*i]=1-f;coeffs[j][2*i+1]=f/Math.max(1,n)
 }
 // A reused lower panel has exactly the same inputs: the saved lower
 // skin and both scanned legs restored from their completed stencils.
 // Keep the output in scratch until a leg, cut or style invalidates it.
 let intact=false,mask=null
 function relax(parked){
  const fit=dressFit(s.outfit)
  const whole=!fit.hybrid&&!neckJoint.mark&&!rig[1].mark&&!rig[2].mark&&!rig[5].mark&&!rig[6].mark
  const reuse=parked&&whole&&intact&&independent
  const limit=reuse?upperFit:count,jump=reuse?upperScan:-1
  if(whole){
   if(!intact){enabled.fill(1);mask=null}
  }else if(!mask||mask.hybrid!==fit.hybrid||mask.blouse!==fit.blouse||mask.neck!==!!neckJoint.mark||
     ids.some((n,i)=>mask.cuts[i]!==rig[n].cuts)){
   // Only cuts and the two garment layers affect seam eligibility.
   // A new cut or repair replaces the affected chain in rebuildRig().
   mask={hybrid:fit.hybrid,blouse:fit.blouse,neck:!!neckJoint.mark,cuts:ids.map(n=>rig[n].cuts)}
   const fixed=[]
   let unique=true
   for(let i=0;i<count;i++){
    const n=id[i],mark=rig[n]?.mark
    const hidden=fit.hybrid&&(n===3?row[i]<193.55:n<=2)===fit.blouse
    enabled[i]=!hidden&&!(neckJoint.mark&&n===0)&&(!mark||rig[n].cuts.every(m=>Math.abs(m.y-row[i])>13))
    if(!enabled[i]){
     if(copy[i+1]-copy[i]!==1)unique=false
     fixed.push(3*i,to[copy[i]])
    }
   }
   // A disabled multi-copy weld may be split in space. In that case
   // keep reading the original per-corner indices between passes.
   if(unique&&fixed.length<=count)mask.fixed=Uint32Array.from(fixed)
  }
  const fixed=simulation.webBudget&&pool.ops&&mask?.fixed
  if(whole||fixed){
   for(let j=0,v=count*3;j<edge.length;j++,v+=3){
    const k=edge[j]
    scratch[v]=interim[v]=p[k];scratch[v+1]=interim[v+1]=p[k+1];scratch[v+2]=interim[v+2]=p[k+2]
   }
   // Pin the non-moving rows to the original input in both buffers.
   // Enabled rows then need only a single final scatter to the skin.
   if(fixed)for(let j=0;j<fixed.length;j+=2){
    const v=fixed[j],k=fixed[j+1]
    scratch[v]=interim[v]=p[k];scratch[v+1]=interim[v+1]=p[k+1];scratch[v+2]=interim[v+2]=p[k+2]
   }
  }
  intact=whole
  if(pool.ops){
   pool.ops.fairSeams(p.byteOffset,count,limit,jump,original,+(whole||!!fixed),enabled.byteOffset,
    copy.byteOffset,to.byteOffset,lo.byteOffset,from.byteOffset,inside.byteOffset,
    coeffs[0].byteOffset,coeffs[1].byteOffset,scratch.byteOffset,interim.byteOffset)
   return
  }
  for(let pass=0;pass<4;pass++){
   const dense=whole&&pass!==0,weights=coeffs[+(pass===3)]
   const src=dense?(pass&1?interim:scratch):p,dest=whole&&!(pass&1)?interim:scratch
   const index=dense?inside:from
   for(let i=0,v=0;i<limit;i++,v+=3){
    if(i===jump){
     i=original;v=i*3
     if(i>=limit)break
    }
    if(!enabled[i])continue
    const k=dense?v:to[copy[i]],a=lo[i],b=lo[i+1]
    let x=0,y=0,z=0
    for(let j=a;j<b;j++){
     const h=index[j];x+=src[h];y+=src[h+1];z+=src[h+2]
    }
    const t=weights[2*i],s=weights[2*i+1]
    dest[v]=src[k]*t+x*s
    dest[v+1]=src[k+1]*t+y*s
    dest[v+2]=src[k+2]*t+z*s
   }
   if(whole&&pass!==3)continue
   for(let i=0;i<count;i++){
    if(!enabled[i])continue
    for(let j=copy[i];j<copy[i+1];j++){
     const k=to[j]
     p[k]=scratch[i*3];p[k+1]=scratch[i*3+1];p[k+2]=scratch[i*3+2]
    }
   }
  }
 }
 // A fitted vertex has one index and normals() already covered every
 // incident face. Only the scan border needs the welded normal stencil.
 // Retain the full stencil when a shoulder section clips a triangle.
 const boundary=[],rimNormals=new Float32Array(3*original)
 for(let j=0;j<faces.length;j+=3){
  if(faces[j]<base*3||faces[j+1]<base*3||faces[j+2]<base*3)boundary.push(j)
 }
 const strip=Uint32Array.from(boundary)
 const staging=pool.ops?.seamFaces&&pool.transfer
 const weights=staging&&new Float64Array(staging.buffer,staging.byteOffset,staging.length/2)
 function clippedNormals(){
  if(!weights||!pool.ops||count>weights.length||p.buffer!==staging.buffer||N.buffer!==p.buffer)return false
  const step=Math.floor(staging.length/6)*3,offset=staging.byteOffset
  for(let k=0;k<faces.length;k+=step){
   const end=Math.min(faces.length,k+step)
   staging.set(faces.subarray(k,end));staging.set(destination.subarray(k,end),step)
   pool.ops.seamFaces(p.byteOffset,scratch.byteOffset,offset,offset+4*step,end-k)
  }
  weights.set(coeff)
  pool.ops.seamFinish(N.byteOffset,scratch.byteOffset,offset,enabled.byteOffset,copy.byteOffset,to.byteOffset,count)
  return true
 }
 function shade(){
  const clip=(rig[1].mark?.y??999)<186||(rig[2].mark?.y??999)<186
  const limit=clip?count:original,length=clip?faces.length/3:strip.length
  const shadeBuffer=clip?scratch:rimNormals
  shadeBuffer.fill(0,0,3*limit)
  if(clip&&simulation.webBudget&&clippedNormals())return
  for(let j=0;j<length;j++){
   const i=clip?j*3:strip[j]
   const a=faces[i],b=faces[i+1],c=faces[i+2]
   const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
   const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
   const dx=y*w-z*v,dy=z*u-x*w,dz=x*v-y*u
   for(let j=0;j<3;j++){
    const l=destination[i+j]
    if(l<0||l>=3*limit)continue
    shadeBuffer[l]+=dx;shadeBuffer[l+1]+=dy;shadeBuffer[l+2]+=dz
   }
  }
  for(let i=0;i<limit;i++){
   if(!enabled[i])continue
   const x=shadeBuffer[i*3],y=shadeBuffer[i*3+1],z=shadeBuffer[i*3+2]
   const len=Math.sqrt(x*x+y*y+z*z)
   if(len<1e-7)continue
   const t=clamp(coeff[i]*1.8,0,1)
   for(let j=copy[i];j<copy[i+1];j++){
    const k=to[j]
    N[k]=lerp(N[k],x/len,t);N[k+1]=lerp(N[k+1],y/len,t);N[k+2]=lerp(N[k+2],z/len,t)
   }
  }
 }
 // Both folds of the axilla turn with the arm. Follow the connected
 // surface of the lifted side, including the posterior shoulder.
 const caps=[null,[],[]]
 for(let i=original;i<upperFit;i++){
  const k=groups[i].k,x=rest[k],y=rest[k+1],z=rest[k+2],u=Math.abs(x)
  if(y<=111||y>=148||u<=15||u>=55)continue
  const w=footSoft(15,22,u)*footSoft(55,47,u)*footSoft(111,118,y)*footSoft(148,137,y)*(.49+.51*footSoft(0,6,Math.abs(z+1)))
  if(w>.001&&lo[i+1]>lo[i])caps[x<0?1:2].push(i,k,w)
 }
 caps[1]=new Float64Array(caps[1]);caps[2]=new Float64Array(caps[2])
 const capWork=new Float32Array(Math.max(caps[1].length,caps[2].length))
 function round(side,lift,shading){
  const list=caps[side],field=shading?N:p,passes=shading?3:8
  for(let pass=0;pass<passes;pass++){
   for(let j=0;j<list.length;j+=3){
    const i=list[j],k=list[j+1],start=lo[i],last=lo[i+1]
    let x=0,y=0,z=0
    for(let h=start;h<last;h++){
     const m=from[h]
     x+=field[m];y+=field[m+1];z+=field[m+2]
    }
    const gain=.72*lift*list[j+2],w=gain/(last-start),a=1-gain
    x=x*w+field[k]*a;y=y*w+field[k+1]*a;z=z*w+field[k+2]*a
    const f=shading?1/Math.max(.001,Math.sqrt(x*x+y*y+z*z)):1
    capWork[j]=x*f;capWork[j+1]=y*f;capWork[j+2]=z*f
   }
   for(let j=0;j<list.length;j+=3){
    const k=list[j+1]
    field[k]=capWork[j];field[k+1]=capWork[j+1];field[k+2]=capWork[j+2]
   }
  }
 }
 // The final bent leg meets the fitted panel across a mixed row of
 // original and replacement vertices. Reuse its welded neighbourhood
 // after transport. Both sides share the adjustment and normals.
 const thighRows=[]
 for(let i=0;i<count;i++)if(id[i]>=5&&row[i]>306&&lo[i+1]>lo[i])thighRows.push(i)
 const legEdge=Uint32Array.from(thighRows),work=new Float32Array(legEdge.length*3)
 function thigh(frames,garment){
  const ease=i=>{
   if(rig[i].cuts.some(m=>m.y<342))return 0
   // The contact band crosses this weld, even at shallow angles.
   // A skirt bypasses that band and only loads the join in a fold.
   if(!pattern.skirt)return 1
   const f=frames[i][278]
   const raised=footSoft(.07,-.48,f.c*f.cp)*footSoft(.27,.74,f.sp)
   const out=-side(i)*f.s*f.cp
   // Carry lateral tension across the join, before the last
   // tailored ring can reverse against an original scan triangle.
   return Math.max(raised,.8*footSoft(.09,.29,out))
  }
  const left=ease(5),right=ease(6)
  if(!left&&!right)return
  // The folded woven binding reaches the last fitted course.
  // Carry its tangent into the original mesh through the same weld.
  const heavy=garment==='classic'||garment==='denim'
  // The outer arc of a deeply flexed and adducted thigh puts a
  // narrow row of the scan under shear, even in a thin garment.
  // Continue across the weld only on the loaded side.
  const diagonal=i=>{
   if(heavy)return 1
   const r=frames[i][278]
   return footSoft(.4,.06,r.c*r.cp)*footSoft(.18,.45,side(i)*r.s*r.cp)*footSoft(.32,.62,r.sp)
  }
  const moreL=left*diagonal(5),moreR=right*diagonal(6)
  const passes=moreL||moreR?4:2
  for(let pass=0;pass<passes;pass++){
   const l=pass<2?left:moreL,r=pass<2?right:moreR
   for(let j=0,h=0;j<legEdge.length;j++,h+=3){
    const i=legEdge[j],k=to[copy[i]],f=0.63*coeff[i]*(id[i]===5?l:r)
    let x=0,y=0,z=0
    const a=lo[i],b=lo[i+1]
    for(let v=a;v<b;v++){
     const m=from[v]
     x+=p[m];y+=p[m+1];z+=p[m+2]
    }
    work[h]=(x/(b-a)-p[k])*f
    work[h+1]=(y/(b-a)-p[k+1])*f
    work[h+2]=(z/(b-a)-p[k+2])*f
   }
   for(let j=0,h=0;j<legEdge.length;j++,h+=3){
    const i=legEdge[j]
    for(let m=copy[i];m<copy[i+1];m++){
     const k=to[m]
     p[k]+=work[h];p[k+1]+=work[h+1];p[k+2]+=work[h+2]
    }
   }
  }
 }
 return {relax,shade,round,thigh}
}

// The auxiliary fit follows material coordinates. Each sample averages
// a small neighbourhood on the same piece of fabric. Distances through
// a seam are measured on the graded pattern, never on a deformed pose.
function makeFixedFit(id,style,rest,bind,region,base,end,weights,firstRow,pool,panels,sport){
 const full=style==='sailor',arm=id<3,d=id===1||id===5?-1:1
 const {abs,min,floor,sqrt}=Math
 const smooth=footSoft,grid=full?6.75:arm?6.25:7.5
 const keys=new Map(),connection=[],mass=[],index=[],coeff=[],influence=[],off=[0],verts=[]
 const centroid=[]
 const light=style==='underwear'
 for(let i=full?0:base;i<(full?base:end);i++){
  const k=i*3,x=rest[k],y=rest[k+1],z=rest[k+2],w=d*x,part=region[i]
  if(full&&part!==3||!full&&part!==id&&part!==3||w< -3.2)continue
  if(y<firstRow||(arm?(y>175||w<9):y>323.9))continue
  const edge=panelEdges(x,y,z,part,style)
  if(edge< -9&&(light||full||part!==id||edge< -14))continue
  const h=arm?smooth(13,28,w)*smooth(169,148,y)*smooth(106,111,y):smooth(219,250,y)*smooth(319,304,y)*lerp(smooth(280.04,302,y),1,smooth(0,14,w))
  // At deep flexion the inside of the thigh shortens. Fade the fixed
  // trouser panel into the flexible gusset rather than pushing a full
  // rest-length strip through the crease.
  const give=!arm&&!light&&!full?1-.49*smooth(32,15,w)*smooth(260,278,y)*smooth(302,290,y):1
  const lock=give*h*smooth(-9,1,edge)*(arm&&part===3&&!light&&!full?1-.48*smooth(136,147,y)*smooth(164,153,y)*smooth(22,35,w):1)
  const q=full?0:weights[i-base]
  const shift=arm?12.74*q:9.3*q
  // Separate the underarm from the flank and the two inside hems.
  // Adjacent points in space may be on different material panels.
  const u=(w+shift)/grid,v=y/grid,t=z/grid
  const a=floor(u),b=floor(v),c=floor(t),f=u-a,g=v-b,hz=t-c
  const start=index.length
  for(let j=0;j<8;j++){
   const alpha=(j&1?f:1-f)*(j&2?g:1-g)*(j&4?hz:1-hz)
   if(alpha<.004)continue
   const key=(a+(j&1))*65536+(b+((j&2)>>1))*256+c+(j>>2)
   let node=keys.get(key)
   if(node===undefined){
    node=keys.size;keys.set(key,node);mass.push(0);centroid.push(0,0,0)
    connection.push(new Set())
   }
   const m=3*node
   mass[node]+=alpha
   centroid[m]+=alpha*bind[k];centroid[m+1]+=alpha*bind[k+1];centroid[m+2]+=alpha*bind[k+2]
   for(let h=start;h<index.length;h++)connection[index[h]/3].add(node)
   index.push(m);coeff.push(alpha)
  }
  verts.push(k);off.push(index.length);influence.push(lock)
 }
 const nodes=keys.size
 if(!nodes)return
 const from=Int32Array.from(verts),offset=Int32Array.from(off)
 const map=(nodes*3<65536?Uint16Array:Int32Array).from(index),weight=Float32Array.from(coeff),power=Float32Array.from(influence)
 const inv=Float32Array.from(mass,m=>1/m),flat=[]
 for(let i=0;i<centroid.length;i++)centroid[i]/=mass[(i/3)|0]
 for(let i=0;i<nodes;i++)for(const j of connection[i]){
  const a=i*3,b=j*3,x=centroid[a]-centroid[b],y=centroid[a+1]-centroid[b+1],z=centroid[a+2]-centroid[b+2]
  const r=sqrt(x*x+y*y+z*z)
  if(r<.49||r>grid*2.17)continue
  const factor=clamp(.56*min(mass[i],mass[j]),.12,.9)
  const ratio=clamp(mass[i]/(mass[i]+mass[j]),.23,.77)
  flat.push(a,b,r,factor*(1-ratio),factor*ratio)
 }
 const E=Float32Array.from(flat),A=new Float32Array(nodes*3),P=new Float32Array(A.length)
 const rim=arm?(style==='gym'?159.5:154.6):(style==='gym'?306.74:311.37)
 const mask=new Float32Array(from.length),ends=[],basePose=new Float64Array(12),now=new Float64Array(12)
 const strip=new Float32Array(from.length*3)
 if(!light&&!full){
  for(let i=0;i<from.length;i++){
   const k=from[i]
   if(region[k/3]!==id)continue
   // Follow the curved elastic line used by the visible running
   // shorts. A straight ring grips the wrong courses at the sides.
   const h=rest[k+1]-rim+(sport?2.25*sport[k/3-base].shift:0)
   // Spread inner-sleeve strain over a longer bias-cut section.
   const a=arm?lerp(smooth(-10,-2,h),smooth(style==='classic'?-16:-21,-2,h),smooth(54,37,abs(rest[k])))*smooth(13.2,.27,h):0
   const t=smooth(284.8,303.25,rest[k+1])
   const f=smooth(0,23,abs(rest[k]))
   mask[i]=arm?a:lerp(t,smooth(-24,-6,h),f)*smooth(min(13.64,323.35-rim),-.02,h)
   if(!arm){
    const width=abs(rest[k])
    // A lifted thigh compresses the front of the shorts while the back
    // stretches. Give the back a longer run into the hem and retain ease
    // on the folded side. Blend in rest space so the fit follows a roll.
    const edge=smooth(min(13.64,323.35-rim),-.02,h)
    const rear=smooth(10,-12,rest[k+2])
    const rise=smooth(278,rim-2,rest[k+1])
    const back=lerp(rise*edge,mask[i],smooth(13,35,width))
    const front=mask[i]*lerp(.1,1,Math.max(smooth(4,21,width),smooth(289,307,rest[k+1])))*
     lerp(smooth(-21,-5,h),1,smooth(19,33,width))
    // End the hold on the final fitted course, before the scan takes
    // over. Otherwise the exposed strip at the join doubles back.
    mask[i]=lerp(front,back,rear)*smooth(316,Math.max(310,rim),rest[k+1])
   }
   if(Math.abs(h+2.3)<3.74)ends.push(k)
  }
 }
 const border=Int32Array.from(ends)
 const rimRows=[],affected=[]
 for(let i=0;i<from.length;i++){
  if(mask[i])rimRows.push(i)
  if(power[i]||mask[i])affected.push(i)
 }
 const trim=Uint32Array.from(rimRows),target=Uint32Array.from(affected)
 // Use the rim's rest cross-section to recover two perpendicular
 // directions on the posed cuff. Normalise both before transporting
 // the trim. Length changes in a bone cannot enlarge the opening.
 const offsets=new Float32Array(border.length*2)
 for(let i=0;i<border.length;i++){
  offsets[2*i]=bind[border[i]]-314
  offsets[2*i+1]=bind[border[i]+2]
 }
 function resolve(p,M){
  let cx=0,cy=0,cz=0
  for(let i=0;i<border.length;i++){
   const k=border[i]
   cx+=p[k];cy+=p[k+1];cz+=p[k+2]
  }
  const w=1/border.length
  cx*=w;cy*=w;cz*=w
  let a=0,b=0,c=0,u=0,v=0,r=0
  for(let i=0;i<border.length;i++){
   const k=border[i],x=p[k]-cx,y=p[k+1]-cy,z=p[k+2]-cz
   const s=offsets[2*i],t=offsets[2*i+1]
   a+=s*x;b+=s*y;c+=s*z
   u+=t*x;v+=t*y;r+=t*z
  }
  const h=1/Math.max(1e-5,Math.sqrt(a*a+b*b+c*c))
  a*=h;b*=h;c*=h
  const dot=a*u+b*v+c*r
  u-=dot*a;v-=dot*b;r-=dot*c
  const l=1/Math.max(1e-5,Math.sqrt(u*u+v*v+r*r))
  u*=l;v*=l;r*=l
  M[0]=cx;M[1]=cy;M[2]=cz
  M[3]=a;M[4]=b;M[5]=c
  M[6]=v*c-r*b;M[7]=r*a-u*c;M[8]=u*b-v*a
  M[9]=u;M[10]=v;M[11]=r
 }
 if(border.length){
  resolve(bind,basePose)
  for(let i=0;i<from.length;i++){
   if(!mask[i])continue
   const k=from[i],M=basePose
   const x=bind[k]-M[0],y=bind[k+1]-M[1],z=bind[k+2]-M[2]
   for(let j=0;j<3;j++)strip[3*i+j]=x*M[3+3*j]+y*M[4+3*j]+z*M[5+3*j]
  }
 }
 function keepBorder(p,amount){
  if(!border.length)return
  const M=now
  resolve(p,M)
  for(let m=0;m<trim.length;m++){
   const i=trim[m],k=from[i],u=strip[3*i],v=strip[3*i+1],w=strip[3*i+2]
   const f=mask[i]*amount
   for(let j=0;j<3;j++)p[k+j]+=f*(M[j]+u*M[3+j]+v*M[6+j]+w*M[9+j]-p[k+j])
  }
 }
 // All samples still drive the material lattice. Only vertices with
 // nonzero panel or rim weights receive the constrained displacement.
 const input=new Float32Array(from.length*3),delta=new Float32Array(target.length*3)
 const compression=arm?(light?.96:.2):.05,scale=full?.65:light?.96:arm?.19:.65
 // Each side has one live lattice. Refill its slot only on a pattern
 // change. Visiting the whole wardrobe cannot exhaust the kernel heap.
 const bindings=[from,offset,map,weight,power,inv,A,P,E],views=[],at=[]
 let slot
 if(pool.ops&&map instanceof Uint16Array){
  let bytes=0
  for(const v of bindings){at.push(bytes);bytes=(bytes+v.byteLength+7)&~7}
  // Sleeve lattices peak below 512 KiB, hip lattices below 640 KiB.
  // Leave headroom for both. Equal-sized slots would crowd out the
  // hem tables and disable subsequent kernels after an outfit change.
  const capacity=(arm?544:672)*1024
  if(bytes<=capacity){
   slot=panels[id]??={memory:pool.take(Uint8Array,capacity),owner:null}
   for(let i=0;i<bindings.length;i++){
    const v=bindings[i]
    at[i]+=slot.memory.byteOffset
    views.push(new v.constructor(slot.memory.buffer,at[i],v.length))
   }
  }
 }
 let last=-1,shared=false
 // A parked elbow or knee can keep its panel correction. Carry the
 // difference, not final coordinates, so breathing still passes through.
 function apply(p,ease){
  if(ease<=.0005)return
  // A translation of the carrier cancels in every lattice constraint.
  // Compare relative motion, and share at most one neighbouring frame
  // for a gently moving panel. Refit immediately on release or rotation.
  const hauling=holdsBody(grab)&&(s.far!==false||simulation.webLoad)&&!trunk.cuts.length
  if(abs(last-ease)<.005){
   let changed=false
   const first=from[0],dx=p[first]-input[0],dy=p[first+1]-input[1],dz=p[first+2]-input[2]
   const tolerance=hauling&&!shared?(s.far===false?.32:1.35):.066
   for(let i=0,j=0;i<from.length;i++,j+=3){
    const k=from[i]
    if(abs(p[k]-input[j]-dx)>tolerance||abs(p[k+1]-input[j+1]-dy)>tolerance||abs(p[k+2]-input[j+2]-dz)>tolerance){
     changed=true;break
    }
   }
   if(!changed){
    shared=hauling
    for(let i=0,j=0;i<target.length;i++,j+=3){
     const k=from[target[i]]
     p[k]+=delta[j];p[k+1]+=delta[j+1];p[k+2]+=delta[j+2]
    }
    return
   }
  }
  last=ease;shared=false
  for(let i=0,j=0;i<from.length;i++,j+=3){
   const k=from[i]
   input[j]=p[k];input[j+1]=p[k+1];input[j+2]=p[k+2]
  }
  keepBorder(p,ease*(arm?.62:.44))
  if(pool.ops&&slot&&p.buffer===pool.ops.memory.buffer){
   if(slot.owner!==from){
    for(let i=0;i<bindings.length;i++)views[i].set(bindings[i])
    slot.owner=from
   }
   pool.ops.panelFit(p.byteOffset,at[0],from.length,at[1],at[2],at[3],at[4],at[5],nodes,
    at[6],at[7],at[8],E.length,compression,ease,scale)
  }else solve(p,ease)
  keepBorder(p,ease*(sport?.99:.964))
  for(let i=0,j=0;i<target.length;i++,j+=3){
   const n=target[i],k=from[n],u=3*n
   delta[j]=p[k]-input[u];delta[j+1]=p[k+1]-input[u+1];delta[j+2]=p[k+2]-input[u+2]
  }
 }
 function solve(p,ease){
  A.fill(0)
  for(let i=0;i<from.length;i++){
   const k=from[i],x=p[k]-314,y=p[k+1]-207,z=p[k+2]
   const hi=offset[i+1]
   for(let j=offset[i];j<hi;j++){
    const q=map[j],f=weight[j]
    A[q]+=x*f;A[q+1]+=y*f;A[q+2]+=z*f
   }
  }
  for(let i=0,k=0;i<nodes;i++,k+=3){
   const v=inv[i]
   P[k]=A[k]*=v;P[k+1]=A[k+1]*=v;P[k+2]=A[k+2]*=v
  }
  for(let pass=0;pass<4;pass++){
   const dir=pass&1?-5:5
   for(let k=dir>0?0:E.length-5;k>=0&&k<E.length;k+=dir){
    const i=E[k]|0,j=E[k+1]|0
    const x=P[j]-P[i],y=P[j+1]-P[i+1],z=P[j+2]-P[i+2]
    const t=1-E[k+2]/sqrt(.0001+x*x+y*y+z*z)
    // The inside of a flexed hip must be able to compress. Pushing
    // those short edges back to full length folds the surface over
    // itself. The extension constraint still keeps the hem in place.
    const s=t<0?t*compression:t
    const a=s*E[k+3],b=s*E[k+4]
    P[i]+=a*x;P[i+1]+=a*y;P[i+2]+=a*z
    P[j]-=b*x;P[j+1]-=b*y;P[j+2]-=b*z
   }
  }
  for(let i=0;i<P.length;i++)P[i]-=A[i]
  for(let i=0;i<from.length;i++){
   if(!power[i])continue
   let x=0,y=0,z=0
   const hi=offset[i+1]
   for(let j=offset[i];j<hi;j++){
    const q=map[j],f=weight[j]
    x+=P[q]*f;y+=P[q+1]*f;z+=P[q+2]*f
   }
   const k=from[i],v=power[i]*ease*scale
   p[k]+=x*v;p[k+1]+=y*v;p[k+2]+=z*v
  }
 }
 return {apply}
}
