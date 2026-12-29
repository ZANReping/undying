// Bilateral material patches in the carrier coordinate system. Each
// patch has a fixed fascial attachment and two mobile 3x3 layers. A
// broad pressure changes volume distribution, not the width of a bone.
function makeBodyTissue(){
 const patches=[],pt={},gravity={},change={}
 for(const rear of [false,true])for(const sign of [-1,1]){
  const nodes=[]
  for(let l=0;l<2;l++)for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
   const x=314+sign*((rear?20.2:18.25)+i*(rear?15.5:11.2))
   const y=(rear?260.2:150.9)+(j<0?(rear?20:15):(rear?18:10))*j
   const z=rear?-24-6*l:22+8*l
   nodes.push({x,y,z,i,j,l,body:null,prev:new THREE.Vector3(),v:new THREE.Vector3(),
    disp:new THREE.Vector3(),speed:new THREE.Vector3(),next:new THREE.Vector3(),links:[]})
  }
  for(let i=0;i<18;i++){
   const n=nodes[i]
   for(const j of [i-1,i+1,i-3,i+3]){
    const t=nodes[j]
    if(t&&n.l===t.l&&Math.abs(t.i-n.i)+Math.abs(t.j-n.j)===1)n.links.push(t)
   }
  }
  patches.push({rear,sign,nodes,load:0,deep:new Float64Array(27),surface:new Float64Array(27)})
 }
 // Two longitudinal supports move in each trunk piece's own frame.
 // Keep the cage soft between the rib margin and the iliac crests.
 // Never sample a spring from the opposite side of a section plane.
 const lumbar=new WeakMap()
 let sagging=false
 function settleBack(soft){
  sagging=false
  for(const d of trunk.bands){
   const f=d.frame
   if(f.hi<=129||f.lo>=243)continue
   let support=lumbar.get(d)
   if(!support){
    support=[157,203].map(y=>({y,offset:new THREE.Vector3(),speed:new THREE.Vector3()}))
    lumbar.set(d,support)
   }
   bodyVector(gravity,d,0,0,-1,true)
   for(const n of support){
    const y=clamp(n.y,f.lo,f.hi),u=n.offset,v=n.speed
    bodyPoint(pt,d,314,y,0)
    const bed=belowBed(pt.x,pt.y,pt.z)?wardFloorZ:mattressZ
    const radius=Math.hypot(gravity.x*(n.y===157?37:32),gravity.z*(n.y===157?23:19))
    const gap=pt.z-bed-radius
    const free=footSoft(9,26,gap),gain=free*(n.y===157?1.32:1.97)*(.6+.4*soft)
    const x=gain*gravity.x,b=gain*gravity.y,z=gain*gravity.z
    if(!s.motion){u.set(x,b,z);v.set(0,0,0)}
    else{
     // Releasing the load is spring driven. Re-contact damps velocity
     // earlier, so returning to the mattress cannot produce a hard pop.
     const damp=.52+.23*free
     v.x=(v.x+.17*(x-u.x))*damp
     v.y=(v.y+.17*(b-u.y))*damp
     v.z=(v.z+.17*(z-u.z))*damp
     u.add(v).clampLength(0,2.35)
     if(!gain&&u.lengthSq()+v.lengthSq()<1e-6){u.set(0,0,0);v.set(0,0,0)}
    }
    if(u.lengthSq()>0)sagging=true
   }
  }
 }
 function reset(){
  sagging=false
  for(const d of trunk.bands||[])lumbar.delete(d)
  for(const p of patches){
   p.load=0;p.deep.fill(0);p.surface.fill(0)
   for(const n of p.nodes){
    n.body=null;n.speed.set(0,0,0);n.disp.set(0,0,0)
   }
  }
 }
 // Convert the tensor-product Bezier patch to power coefficients once
 // per simulation step. Skin vertices store their immutable patch UVs.
 function bake(nodes,start,c){
  for(let row=0;row<3;row++){
   const j=start+row*3
   const a=nodes[j].disp,b=nodes[j+1].disp,d=nodes[j+2].disp
   const k=row*3
   c[k]=a.x;c[k+1]=2*(b.x-a.x);c[k+2]=a.x-2*b.x+d.x
   c[k+9]=a.y;c[k+10]=2*(b.y-a.y);c[k+11]=a.y-2*b.y+d.y
   c[k+18]=a.z;c[k+19]=2*(b.z-a.z);c[k+20]=a.z-2*b.z+d.z
  }
  for(let i=0;i<27;i+=9)for(let j=i;j<i+3;j++){
   c[j+6]+=c[j]-2*c[j+3]
   c[j+3]=2*(c[j+3]-c[j])
  }
 }
 function evalPatch(c,i,u,v){
  const a=c[i]+u*(c[i+1]+u*c[i+2])
  const b=c[i+3]+u*(c[i+4]+u*c[i+5])
  const d=c[i+6]+u*(c[i+7]+u*c[i+8])
  return a+v*(b+v*d)
 }
 function advance(){
  const fit=dressFit(s.outfit),soft=clamp((s.softness??100)*.01,.45,1.55)
  settleBack(soft)
  for(const patch of patches){
   const {rear,sign,nodes}=patch
   const style=rear?fit.down:fit.up
   const give=soft*(rear?.76:style===3?.63:style===4?1:style===2?.77:.68)
   const localLoad=rear?0:samplePad(trunkPadding,sign,(151-109)/116)
   let sum=0
   for(let index=0;index<18;index++){
    const n=nodes[index],{i,j,l,disp,speed,next}=n
    const d=bodyShift(n.y)
    bodyPoint(pt,d,n.x,n.y,n.z)
    const vx=pt.x-n.prev.x,vy=pt.y-n.prev.y,vz=pt.z-n.prev.z
    const reset=n.body!==d||vx*vx+vy*vy+vz*vz>25*25
    n.prev.copy(pt)
    bodyVector(change,d,vx-n.v.x,vy-n.v.y,vz-n.v.z,true,n.y)
    n.v.set(reset?0:vx,reset?0:vy,reset?0:vz)
    n.body=d
    // Rotate gravity into the material frame. Relative acceleration
    // drives inertia, so a steady drag cannot permanently stretch a patch.
    bodyVector(gravity,d,0,0,-1,true,n.y)
    const spring=l?(rear?.164:.127):rear?.26:.224
    const mobility=(l?1:.42)*(1-.122*(i*i+j*j))*(rear&&j>0?.74:1)*give
    const scale=reset||!s.motion?0:mobility*(rear?.115:.159)
    const ax=clamp(change.x,-4.2,4.2)*scale
    const ay=clamp(change.y,-4.2,4.2)*scale
    const az=clamp(change.z,-4.2,4.2)*scale
    // Bed contact is unilateral. In free space the posterior tissue
    // can settle under its own weight, even when turned face down.
    const bed=belowBed(pt.x,pt.y,pt.z)?wardFloorZ:mattressZ
    const gap=pt.z-bed
    const facing=Math.max(0,rear?-gravity.z:gravity.z)
    const compression=footSoft(9,-2,gap)*facing
    // The same front patch may be pressed by an arm or supported by
    // the bed after a roll. Overlapping supports share the load.
    let load=rear?compression:compression+(1-compression)*clamp(-localLoad*.37,0,1)
    const pin=grab?.pad
    if(s.motion&&pin&&grab.n===d&&pin.rear===rear){
     const dist=((pin.x-n.x)/14)**2+((pin.y-n.y)/14)**2
     if(dist<5)load+=Math.exp(-dist)*(.38+.29*reaction.pull)
    }
    sum+=load
    const push=rear?2.12*load:-2.33*load
    const g=rear?1.12:1.67
    const gx=mobility*(g*gravity.x+sign*(.32+.68*i)*load)
    const gy=mobility*(g*gravity.y+j*load*.53)
    const gz=mobility*(g*(gravity.z+(rear?0:1))+push)
    if(reset||!s.motion){
     next.set(gx,gy,gz);speed.set(0,0,0)
     continue
    }
    let sx=0,sy=0,sz=0
    for(const other of n.links){
     if(other.body!==d)continue
     sx+=other.disp.x-disp.x;sy+=other.disp.y-disp.y;sz+=other.disp.z-disp.z
    }
    const mate=nodes[index+(l?-9:9)].disp
    const k=l?.055:.035,t=l?.087:.044,drag=l?.736:.663
    speed.x=(speed.x+spring*(gx-disp.x)+sx*k+t*(mate.x-disp.x)-ax)*drag
    speed.y=(speed.y+spring*(gy-disp.y)+sy*k+t*(mate.y-disp.y)-ay)*drag
    speed.z=(speed.z+spring*(gz-disp.z)+sz*k+t*(mate.z-disp.z)-az)*drag
    // Superior connective tissue is tension-only. The deep sheet
    // does not stretch as far as the superficial compartment.
    if(j<0&&disp.y>.41)speed.y-=.09*(disp.y-.41)
    next.copy(disp).add(speed).clampLength(0,l?4.28:2.12)
   }
   // Approximate lateral incompressibility through the divergence of
   // the neighbouring displacement field. Keep the midline attached.
   for(let k=0;k<18;k++){
    const n=nodes[k],p=n.next,inner=nodes[k<9?k+9:k-9]
    const strain=(rear?-1:1)*(p.z-(k<9?0:inner.next.z))
    n.disp.set(p.x-sign*n.i*strain*.16,p.y-n.j*strain*.124,p.z)
   }
   patch.load=sum/18
   bake(nodes,0,patch.deep);bake(nodes,9,patch.surface)
  }
 }
 // A quadratic tensor product keeps the displacement and its tangent
 // continuous across cell boundaries. Sample the same field for the
 // outside, the mobile gland and the deep connective layer.
 function patchU(x,rear){return clamp(.5+(Math.abs(x)-(rear?20.2:18.25))/(rear?39:29),0,1)}
 function patchV(y,rear){return clamp(.5+(y-(rear?260.2:150.9))/(rear?44:31),0,1)}
 function sample(out,x,y,rear,layer=1){
  const p=patches[(rear?2:0)+(x>=0?1:0)]
  const u=patchU(x,rear),v=patchV(y,rear)
  const a=p.deep,b=p.surface
  out.x=lerp(evalPatch(a,0,u,v),evalPatch(b,0,u,v),layer)
  out.y=lerp(evalPatch(a,9,u,v),evalPatch(b,9,u,v),layer)
  out.z=lerp(evalPatch(a,18,u,v),evalPatch(b,18,u,v),layer)
  return out
 }
 function mount(rest,bind,region,base,n){
  const backs=[[],[]]
  const fitted=[],native=[],bell=x=>Math.exp(-x*x),ease=footSoft
  for(let i=0;i<n;i++){
   const id=region[i],k=i*3,scan=i<base
   if(id!==3&&id<5)continue
   const x=rest[k],w=Math.abs(x),y=scan?bind[k+1]:rest[k+1],z=rest[k+2]
   if(id===3&&y>129&&y<243){
    const lower=ease(157,203,y),back=ease(6,-16,z),side=ease(9,32,w)
    const give=.56+.44*back+.19*side*(1-back)
    const support=ease(129,165,y)*ease(243,212,y)*give
    backs[+scan].push(k,y,support*(1-lower),support*lower)
   }
   const rear=y>=214
   let weight=0
   if(!rear&&id===3&&y>119&&y<174&&z>3){
    const q=w-18.3-.056*(y-150)
    weight=ease(2,14,z)*ease(119,138,y)*ease(174,161,y)*ease(.8,11,w)*ease(36,25,w)
    weight*=.25+.75*bell(q/17.6)*bell((y-150)/(y<150?21:16))
   }else if(rear&&y<306&&z<1){
    weight=ease(1,-17,z)*ease(214,247,y)*ease(306,274,y)*ease(0,12,w)*ease(49,33,w)
    weight*=bell((w-20.2)/21.9)*bell((y-261)/25.9)
   }
   if(weight<.00001)continue
   const list=scan?native:fitted
   const u=patchU(x,rear),v=patchV(y,rear)
   list.push(k,u,v,weight,(rear?2:0)+(x>=0?1:0),id,y)
  }
  const front=Float32Array.from(fitted),source=Float32Array.from(native)
  const rows=backs.map(list=>Float32Array.from(list))
  return function apply(pos,scan,fit){
   if(sagging){
    const data=rows[+scan],single=trunk.parts.length?null:lumbar.get(trunk.upper)
    for(let i=0;i<data.length;i+=4){
     const k=data[i],l=data[i+2],r=data[i+3]
     const pair=single||lumbar.get(bodyShift(data[i+1]))
     if(!pair)continue
     const u=pair[0].offset,v=pair[1].offset
     pos[k]+=l*u.x+r*v.x;pos[k+1]+=l*u.y+r*v.y;pos[k+2]+=l*u.z+r*v.z
    }
   }
   const list=scan?source:front
   for(let i=0;i<list.length;i+=7){
    const k=list[i],u=list[i+1],v=list[i+2],w=list[i+3],q=list[i+4],id=list[i+5],y=list[i+6],rear=q>=2
    if(scan&&!(rear?fit.skirt:fit.blouse)||!scan&&(rear?fit.skirt:fit.blouse))continue
    if(id!==3&&(scan||rig[id].mark&&y>=rig[id].mark.y))continue
    const f=w*(scan?(rear?.54:.77):1)
    const m=patches[q].surface
    pos[k]+=f*evalPatch(m,0,u,v)
    pos[k+1]+=f*evalPatch(m,9,u,v)
    pos[k+2]+=f*evalPatch(m,18,u,v)
   }
  }
 }
 return {patches,advance,mount,sample,reset,evalPatch,patchU,patchV}
}
const bodyTissue=makeBodyTissue()

