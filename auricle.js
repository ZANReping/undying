function auricleBase(h,z){
 // Cubic fit through both temples and the retreating ramus of the jaw.
 return 27.859+z*(.10925+z*(-.01032+z*.000052))+
  h*(-.52836+z*(.01212+.000275*z)+h*(-.01283+.000642*z+.000133*h))
}
// The two ear roots have different UV seams. Work on welded edge keys
// and keep the old triangle slots, as hairs and paint refer to them.
function remodelEars(scan){
 const P=scan.src,T=scan.tris,start=scan.n
 const {field}=makeHairField(scan,start)
 const patches=[[],[]],borders=[new Map(),new Map()],weld=new Map()
 function seam(i){
  const k=i*8,id=P[k]+'/'+P[k+1]+'/'+P[k+2]
  if(weld.has(id))return weld.get(id)
  weld.set(id,i)
  return i
 }
 function edge(m,i,j){
  if(i===j)return
  const key=Math.min(i,j)*start+Math.max(i,j)
  if(m.has(key))m.delete(key)
  else m.set(key,[i,j])
 }
 for(let k=0;k<T.length;k+=3){
  const a=T[k],b=T[k+1],c=T[k+2]
  if(field[a]>=0||field[b]>=0||field[c]>=0)continue
  const y=(P[a*8+1]+P[b*8+1]+P[c*8+1])/3
  if(y<47||y>77)continue
  const x=(P[a*8]+P[b*8]+P[c*8])/3-.46
  if(Math.abs(x)<12)continue
  const z=(P[a*8+2]+P[b*8+2]+P[c*8+2])/3,side=+(x>0)
  if(((y-62)/15)**2+(z/11.7)**2>1)continue
  const m=borders[side],i=seam(a),j=seam(b),l=seam(c)
  edge(m,i,j);edge(m,j,l);edge(m,l,i);patches[side].push(k)
 }
 const add=[],shadow=[],faces=[],ids=[],rows=[],slide=[]
 const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
 const bell=(x,y)=>Math.exp(-x*x-y*y)
 const tau=Math.PI*2
 for(let index=0;index<2;index++){
  const d=index?1:-1,loop=new Map(borders[index].values()),points=[]
  const first=loop.keys().next().value
  let j=first
  do{
   if(j==null||points.length>=loop.size)throw Error('Open pinna seam')
   points.push(j);j=loop.get(j)
  }while(j!==first)
  if(points.length!==borders[index].size)throw Error('Disconnected ear boundary')
  ids.push(...patches[index])
  // Profile in the ear plane, from the notch over the tragus past
  // the free lobule and back around the long posterior margin. The
  // contour is deliberately wider above the auditory canal.
  const outline=[[3.16,-.68],[3.66,.48],[3.76,1.97],[3.35,3.13],[4.06,4.52],
   [4.57,6.12],[4.32,7.78],[2.86,8.84],[1.44,8.48],[.06,6.99],
   [-2.14,4.9],[-4.46,2.61],[-6.07,-.24],[-6.64,-3.03],[-6.28,-5.7],
   [-5.39,-7.59],[-3.84,-8.82],[-1.51,-9.17],[.81,-8.62],[2.41,-7.39],
   [3.71,-5.26],[4.06,-3.25],[3.78,-1.78]]
  const segments=4*outline.length
  function profile(t){
   const n=outline.length,r=(n+d*t*n/tau)%n,j=Math.floor(r),v=r-j
   function evalAxis(axis){
    const a=outline[(j+n-1)%n][axis],b=outline[j%n][axis]
    const c=outline[(j+1)%n][axis],e=outline[(j+2)%n][axis]
    return b+.5*v*(c-a+v*(2*a-5*b+4*c-e+v*(3*(b-c)+e-a)))
   }
   const z=evalAxis(0),h=evalAxis(1)
   const len=Math.hypot(z+.83,h)
   // The rim terminates above the tragus. On the posterior margin
   // it melts into the lower limb of the antihelix and the lobule.
   const helix=Math.max(smooth(-.88,-3.46,h),smooth(1.46,-1.22,z)*smooth(6.1,1.26,h))
   const inner=1-Math.min(.33,(1.75+.41*helix)/len)
   const root=.365+(.49-.156*smooth(-.7,-4.3,h))*smooth(-3.64,3.89,z)*smooth(8,4.7,h)+.064*smooth(.47,3.37,h)
   return {z,h,inner,helix,root,t}
  }
  const paths=Array.from({length:segments},(_,i)=>profile(i*tau/segments))
  // Evaluate a swept cartilage fold without splitting the surface.
  // Arc length is short enough to evaluate these only at mesh build.
  function relief(z,h,curve){
   let e=40
   for(let i=1;i<curve.length;i++){
    const a=curve[i-1],b=curve[i],u=b[0]-a[0],v=b[1]-a[1]
    const x=z-a[0],y=h-a[1],t=Math.max(0,Math.min(1,(x*u+y*v)/(u*u+v*v)))
    const width=a[2]+t*(b[2]-a[2])
    e=Math.min(e,((x-u*t)**2+(y-v*t)**2)/(width*width))
   }
   return Math.exp(-e)
  }
  const fold=[[.18,3.69,.75],[-1.11,2.87,.96],[-2.45,1.28,1.17],[-3.15,-.22,1.21],
   [-3.33,-1.64,1.19],[-3.18,-3.57,1.16],[-2.85,-4.93,1.08],[-2.51,-6.29,.91]]
  const crus=[[-3.24,-1.19,1],[-1.91,-2.04,.89],[-.42,-3.33,.82],[1.19,-5.14,.68]]
  const rootHelix=[[3.21,-4.08,1.17],[2.62,-2.57,1],[1.78,-1.61,.83],[.61,-1.04,.72],[-.94,-.72,.62]]
  const tragus=[[2.66,.36,.78],[2.29,1.18,.87],[2.3,1.95,.81],[2.62,2.44,.67]]
  const antiTragus=[[-.56,3.36,.86],[.04,3.31,.85],[.62,3.16,.7]]
  function plate(h,z){
   return Math.max(2.26,31.99-.268*h-.0104*h*h-.201*z-auricleBase(h,z))
  }
  function point(t,z,h,thickness,shade,weight=1,motion=1){
   const u=(z+.83-.19*h)/5.36,v=h/9.19,x=auricleBase(h,z)+thickness
   const id=start+add.length/8
   add.push(.46+d*x,62+h,z,.08984,.185,d,.39,0)
   shadow.push(shade)
   rows.push(d,weight,u,v);slide.push(motion)
   return {id,t}
  }
  const hz=(p,q)=>[p.z*q-.83*(1-q),p.h*q]
  function front(p,q){
   const [z,h]=hz(p,q*p.inner)
   const stem=relief(z,h,fold),branch=relief(z,h,crus)
   const curve=stem+branch*(1-.96*stem)
   const base=relief(z,h,rootHelix),tab=relief(z,h,tragus),tip=relief(z,h,antiTragus)
   const bowl=bell((z+.24)/2.39,(h-1.05)/2.06)
   const canal=bell((z-.95)/.99,(h-1.22)/1)
   const cymba=bell((z-.45)/1.61,(h+2.54)/1.45)
   const valley=bell((z+1.55)/1.37,(h+4.22)/1.8)
   const notch=bell((z-1.52)/.99,(h-3.37)/1.09)
   const lobe=bell((z-2.25)/2.11,(h-5.88)/2.44)
   const recess=.81*bowl+1.04*canal+.54*cymba+.32*valley+.32*notch
   const form=-.28+1.08*curve+1.08*base+1.32*tab+.88*tip+.98*lobe-recess
   const fall=smooth(.72,1,q)*p.helix
   const rise=form+fall*(-.48-form)
   const shade=.079+.32*recess+.175*bowl+.191*fall+.027*lobe
   const thick=plate(h,z)+rise
   if(q===1){p.rise=rise;p.shade=shade}
   return point(p.t,z,h,thick,shade)
  }
  // Sweep *under* the folded helix before turning back to the free
  // edge. Each row lists distance across the rim, outward height,
  // ambient occlusion, and the corresponding soft lobe coordinates.
  const roll=[[.148,-.52,.51,.14,.02],[.264,-.404,.61,.26,.04],[.26,-.08,.42,.37,.06],
   [.17,.297,.27,.47,.068],[.149,.61,.18,.55,.06],[.238,.924,.12,.64,.042],
   [.419,1.091,.08,.72,0],[.641,1.064,.077,.798,-.077],[.82,.827,.09,.87,-.19],
   [.942,.486,.106,.931,-.38],[1,.012,.136,1,-.76]]
  function rim(p,[a,b,c,r,w]){
   const t=p.helix,q=p.inner+(1-p.inner)*(r+(a-r)*t)
   const [z,h]=hz(p,q)
   const rise=b*t+(p.rise*(1-r*r)+w)*(1-t)
   const shade=c*t+(p.shade+(.141-p.shade)*r)*(1-t)
   const thick=plate(h,z)+rise
   if(r===1)p.outer=thick
   return point(p.t,z,h,thick,shade)
  }
  // A convex reverse face flows into a short attachment at the concha.
  // It leaves an actual hollow behind the superior and posterior edges.
  const back=[[.025,.15],[.088,.294],[.18,.414],[.31,.545],[.46,.66],[.64,.746],
   [.8,.801],[.945,.865],[1,.916],[.98,.955],[.879,1]]
  function reverse(p,[a,b]){
   const q=1-(1-p.root)*a,[z,h]=hz(p,q)
   const curve=bell((z+2.36)/2.7,(h+.61)/4.38)
   const thick=p.outer*(1-b)+.27*b+(.228+.25*p.helix-.48*curve)*Math.sin(b*Math.PI)
   return point(p.t,z,h,thick,.15+.23*b*b,1-.71*b*b)
  }
  // Fit the surrounding skin to *this* side of the head. Interpolate
  // the residual between the broad cubic and the tangents measured
  // on the perimeter. This keeps a round temple behind the free edge
  // without imposing the flatter temple slope on the lower jaw.
  const seamData=points.map(i=>{
   const k=i*8,h=P[k+1]-62,z=P[k+2],r=1/Math.max(.36,d*P[k+5]),q=.054
   return {h,z,off:d*(P[k]-.46)-auricleBase(h,z),
    dh:P[k+6]*r-(auricleBase(h+q,z)-auricleBase(h-q,z))/(2*q),
    dz:-P[k+7]*r-(auricleBase(h,z+q)-auricleBase(h,z-q))/(2*q)}
  })
  function collar(p,q){
   const [z,h]=hz(p,1-(1-p.root)*.879)
   const v=(h+.1)/9.19,u=(z+.83-.19*h)/5.36,theta=Math.atan2(v,u)
   const hh=h+(11.94*Math.sin(theta)-h)*q
   const zz=z+(-.83+1.95*Math.sin(theta)+8.14*Math.cos(theta)-z)*q
   let sum=0,weight=0
   if(q>.24)for(const m of seamData){
    const a=hh-m.h,b=zz-m.z,w=1/(3.11+a*a+b*b)**2.8
    sum+=w*(m.off+.58*(a*m.dh+b*m.dz));weight+=w
   }
   const correction=weight?.82*smooth(.24,1.18,q)*sum/weight:0
   const rise=.27*(1-smooth(-.3,.34,q))+correction
   return point(p.t,zz,hh,rise,.32*(1-smooth(.02,.71,q)),.29*(1-smooth(-.12,.53,q)),1-q)
  }
  // Advance around each loop independently. The final stitch uses the
  // *original* vertex numbers, including the skin behind each earlobe.
  function join(a,b){
   let i=0,j=0
   const next=(r,k)=>k+1<r.length?r[k+1].t:k<r.length?r[0].t+tau:Infinity
   while(i<a.length||j<b.length){
    const u=a[i%a.length].id,v=b[j%b.length].id
    if(next(a,i)<next(b,j))faces.push(u,v,a[++i%a.length].id)
    else faces.push(u,v,b[++j%b.length].id)
   }
  }
  const begin=add.length/8
  const center=front(paths[0],0)
  let ring
  const strip=(fn,n=segments)=>{
   const next=Array.from({length:n},(_,i)=>fn(paths[i*segments/n]))
   if(!ring)for(let i=0;i<n;i++)faces.push(center.id,next[i].id,next[(i+1)%n].id)
   else join(ring,next)
   ring=next
  }
  for(let i=1;i<=25;i++)strip(p=>front(p,i/25),i<5?23:i<10?46:segments)
  for(const row of roll)strip(p=>rim(p,row))
  const faceEnd=add.length/8
  for(const row of back)strip(p=>reverse(p,row))
  for(const r of [.075,.19,.35,.56,.8,1])strip(p=>collar(p,r),r>.5?46:segments)
  for(let i=0;i<ring.length;i++){
   const item=ring[i],k=(item.id-start)*8
   const a=(add[k+1]-62)/11.94
   item.t=d*Math.atan2(a,(add[k+2]+.83-1.95*a)/8.14)
   if(i&&item.t<ring[i-1].t-Math.PI)item.t+=tau
  }
  const around=points.map(i=>{
   const k=i*8,v=(P[k+1]-62)/11.94
   return {id:i,t:d*Math.atan2(v,(P[k+2]+.83-v*1.95)/8.14)}
  })
  const at=around.reduce((m,o,i)=>Math.abs(o.t-ring[0].t)<Math.abs(around[m].t-ring[0].t)?i:m,0)
  const border=around.slice(at).concat(around.slice(0,at))
  for(let i=1;i<border.length;i++)if(border[i].t<border[i-1].t-Math.PI)border[i].t+=tau
  join(ring,border)
  // The rolled rim and forward folds meet at varying angles. Smooth
  // the small sampling ridges on both surfaces without moving the seam.
  const ends=add.length/8,accum=new Float32Array((ends-begin)*4)
  for(let step=0;step<3;step++){
   accum.fill(0)
   for(let i=0;i<faces.length;i++){
    const a=faces[i]-start,b=faces[i%3===2?i-2:i+1]-start
    if(a<begin||b<begin)continue
    const j=(a-begin)*4
    const w=1/Math.max(.1,Math.hypot(add[8*a]-add[8*b],add[8*a+1]-add[8*b+1],add[8*a+2]-add[8*b+2]))
    for(let k=0;k<3;k++)accum[j+k]+=w*(add[8*b+k]-add[8*a+k])
    accum[j+3]+=w
   }
   for(let i=begin;i<ends;i++){
    const w=slide[i]*(i<faceEnd?.66:.49)
    const j=(i-begin)*4
    for(let k=0;k<3;k++)add[8*i+k]+=w*accum[j+k]/(accum[j+3]||1)
   }
  }
 }
 const n=start+add.length/8,src=new Float32Array(n*8),region=new Uint8Array(n)
 src.set(P);src.set(add,start*8);region.set(scan.region)
 const F=new Uint32Array(T.length+faces.length-ids.length*3)
 F.set(T)
 for(let i=0;i<ids.length;i++){
  const k=ids[i]
  F[k]=faces[i*3];F[k+1]=faces[i*3+1];F[k+2]=faces[i*3+2]
 }
 F.set(faces.slice(ids.length*3),T.length)
 const normals=new Float32Array((n-start)*3),indices=Uint32Array.from(faces)
 for(let k=0;k<indices.length;k+=3){
  const i=indices[k]*8,j=indices[k+1]*8,l=indices[k+2]*8
  const x=src[j]-src[i],y=src[j+1]-src[i+1],z=src[j+2]-src[i+2]
  const a=src[l]-src[i],b=src[l+1]-src[i+1],c=src[l+2]-src[i+2]
  for(let t=k;t<k+3;t++){
   const u=(indices[t]-start)*3
   if(u<0)continue
   normals[u]+=z*b-y*c;normals[u+1]+=x*c-z*a;normals[u+2]+=y*a-x*b
  }
 }
 for(let i=start;i<n;i++){
  const k=(i-start)*3,r=1/(Math.hypot(normals[k],normals[k+1],normals[k+2])||1)
  for(let j=0;j<3;j++)src[i*8+5+j]=normals[k+j]*(j===1?-r:r)
 }
 levelBrowRidge(src,field,start,F)
 return {...scan,n,src,region,tris:F,pinna:{start,end:n,slide:Float32Array.from(slide),shadow:Float32Array.from(shadow),field:Float32Array.from(rows),indices}}
}

// Level the scanned brow ridges against a robust fit of the surrounding
// forehead. All UV copies receive the same position. Keep the bony arch,
// moving brow roots and original lid sockets in the scan.
function levelBrowRidge(src,locks,n,faces){
 // A raised ridge is folded over itself in the original scan. Merely
 // pushing its depth into the forehead creates z-fighting with the
 // reverse side. Untangle its projected faces at welded UV points.
 const welded=new Map(),rows=[],tris=[]
 for(let i=0;i<n;i++){
  const j=i*8,x=src[j],y=src[j+1],z=src[j+2],p=Math.abs(x-.46)
  if(locks[i]>=0||p>29||y<39||y>61||z<14)continue
  const key=x+'/'+y+'/'+z
  let v=welded.get(key)
  if(!v){
   const w=footSoft(1.8,5,p)*footSoft(25.4,23,p)*footSoft(46,50,y)*footSoft(57.86,56.46,y)*footSoft(19,24,z)
   v={x,y,w,ids:[]}
   welded.set(key,v)
  }
  v.ids.push(j);rows[i]=v
 }
 for(let k=0;k<faces.length;k+=3){
  const a=rows[faces[k]],b=rows[faces[k+1]],c=rows[faces[k+2]]
  if(a&&b&&c&&(a.w||b.w||c.w))tris.push(a,b,c)
 }
 for(let pass=0;pass<30;pass++){
  let adjust=false
  for(let j=0;j<tris.length;j+=3){
   const a=tris[j],b=tris[j+1],c=tris[j+2]
   const ax=c.y-b.y,ay=b.x-c.x,bx=a.y-c.y,by=c.x-a.x,cx=b.y-a.y,cy=a.x-b.x
   const aa=ax*ax+ay*ay,bb=bx*bx+by*by,cc=cx*cx+cy*cy
   const area=bx*cy-by*cx
   const excess=area+Math.min(.052,(aa+bb+cc)*.034)
   if(excess<=.000001)continue
   const r=.93*excess/(a.w*aa+b.w*bb+c.w*cc+.0001)
   a.x+=r*a.w*ax;a.y+=r*a.w*ay
   b.x+=r*b.w*bx;b.y+=r*b.w*by
   c.x+=r*c.w*cx;c.y+=r*c.w*cy
   adjust=true
  }
  if(!adjust)break
 }
 for(const v of welded.values())for(const j of v.ids){src[j]=v.x;src[j+1]=v.y}
 for(let i=0;i<n;i++){
  if(locks[i]>=0)continue
  const j=i*8,y=src[j+1],z=src[j+2],x=src[j]-.46,p=Math.abs(x)
  if(p<1||p>27||z<19||y<43||y>58.15)continue
  const f=footSoft(1,5,p)*footSoft(27,23,p)*footSoft(43,48,y)*footSoft(58.15,56.57,y)*footSoft(19,24,z)
  const q=x*x,h=y-52
  const A=38.6887-h*(.2524+.02546*h)
  const B=-.01223+h*(.001841+.000164*h)
  const C=-.000015846-h*(.00000299+.000000236*h)
  const crest=.2*Math.exp(-((h-1.6)*(h-1.6))*.22)
  src[j+2]+=f*(A+q*(B+q*C)+crest-z)
  const nx=-2*x*(B+2*q*C),ny=-.2524-.05092*h+q*(.001841+.000328*h-q*(.00000299+.000000472*h))-.44*crest*(h-1.6)
  const r=f/Math.sqrt(1+nx*nx+ny*ny)
  src[j+5]=src[j+5]*(1-f)+nx*r;src[j+6]=src[j+6]*(1-f)+ny*r;src[j+7]=src[j+7]*(1-f)+r
 }
}

// A small local displacement field fits each auricle before a surface
// pinch. The outer collar stays welded to the cheek. Its soft rim can
// fold against the mattress, floor or the inside of an earcup.
function makeAuricleFit(scan,pos,norm){
 const {start,end,field:R,indices:F,slide}=scan.pinna
 const delta=new Float32Array((end-start)*3)
 let last,phones,changed=false
 function prepare(data,worn){
  changed=false
  for(let k=0,r=0;k<delta.length;k+=3,r+=4){
   const d=R[r],a=data[d>0?1:0],u=R[r+2],v=R[r+3],scale=a.size*.01-1
   // Keep both sides of the cartilage together when the player moves
   // the ear. The temple annulus absorbs the motion, and compression
   // against a headphone acts on actual thickness above the skull.
   const n=r>>2,q=8*(start+n),w=slide[n]
   const h=scan.src[q+1]-62,z=scan.src[q+2],x=Math.abs(scan.src[q]-.46)
   const lobe=footSoft(.36,.88,v)*(1-.22*u*u)
   const dy=w*2.38*Math.tanh((scale*h-a.height*.0112+(a.lobe-100)*.0164*lobe)/2.38)
   const gap=Math.max(0,x-auricleBase(h,z))
   const angle=w*a.angle*.00135
   const dz=w*scale*(z+.72)+Math.sin(angle)*gap
   const shell=1+w*(a.depth*.00255+scale*.54)-angle*(z+.66)*.22
   const dx=auricleBase(h+dy,z+dz)-auricleBase(h,z)+gap*(shell*(worn?1-.298*w:1)-1)
   delta[k]=d*dx;delta[k+1]=dy;delta[k+2]=dz
   if(Math.abs(dx)+Math.abs(dy)+Math.abs(dz)>.0001)changed=true
  }
 }
 function pose(M){
  const data=s.visage?.ears,worn=!!s.headwear?.worn?.includes('headphones')
  if(!data)return
  if(data!==last||worn!==phones){
   last=data;phones=worn
   prepare(data,worn)
  }
  const contact=Math.abs(M[2])>.26&&M[14]<20
  if(!changed&&!contact)return
  let pressed=false
  for(let i=start,k=0;i<end;i++,k+=3){
   const j=i*3
   if(changed){
    const x=delta[k],y=delta[k+1],z=delta[k+2]
    pos[j]+=M[0]*x+M[4]*y+M[8]*z
    pos[j+1]+=M[1]*x+M[5]*y+M[9]*z
    pos[j+2]+=M[2]*x+M[6]*y+M[10]*z
   }
   if(contact&&pos[j+2]<-19){
    const x=pos[j],y=pos[j+1],z=pos[j+2],row=(i-start)*4
    const floor=belowBed(x,y,z)?wardFloorZ:footBed(x,y)
    const pen=floor+.22-z
    if(pen>0&&R[row+1]>.001){
     const force=R[row+1]*2.65*Math.tanh(pen/2.65)
     pos[j]-=M[8]*force*.31;pos[j+1]-=M[9]*force*.31;pos[j+2]+=force
     pressed=true
    }
   }
  }
  if(!changed&&!pressed)return
  // One pass over just the ear triangles, never the whole face.
  norm.fill(0,start*3,end*3)
  for(let k=0;k<F.length;k+=3){
   const i=F[k]*3,j=F[k+1]*3,l=F[k+2]*3
   const x=pos[j]-pos[i],y=pos[j+1]-pos[i+1],z=pos[j+2]-pos[i+2]
   const a=pos[l]-pos[i],b=pos[l+1]-pos[i+1],c=pos[l+2]-pos[i+2]
   const nx=z*b-y*c,ny=x*c-z*a,nz=y*a-x*b
   for(let h=k;h<k+3;h++){
    const u=F[h]*3
    if(u<start*3)continue
    norm[u]+=nx;norm[u+1]+=ny;norm[u+2]+=nz
   }
  }
  for(let k=start*3;k<end*3;k+=3){
   const x=norm[k],y=norm[k+1],z=norm[k+2],r=1/Math.sqrt(x*x+y*y+z*z+1e-18)
   norm[k]=x*r;norm[k+1]=y*r;norm[k+2]=z*r
  }
 }
 return {pose,start,end}
}
