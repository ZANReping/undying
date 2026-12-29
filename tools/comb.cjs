// node tools/comb.cjs. Trace guide curves on the original bob once. The
// game loads only compact triangle addresses, never a second head mesh.
'use strict'
const fs=require('fs'),path=require('path'),dir=path.join(__dirname,'..')
const files=['rigdata','refinements','scan','hair-map','hair']
const source=files.map(n=>fs.readFileSync(path.join(dir,n+'.js'),'utf8')).join('\n')
const {scan,field}=new Function(source+'\nconst scan=unpackScan();return {scan,field:makeHairField(scan,scan.n).field}')()
const {src:p,region,tris:F}=scan
let seed=1453221
function rnd(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
const bins=Array.from({length:101},()=>[])
for(let j=0;j<F.length;j+=3){
 const a=F[j],b=F[j+1],c=F[j+2]
 if(region[a]||region[b]||region[c]||Math.min(field[a],field[b],field[c])<=.09)continue
 const y=p[a*8+1],v=p[b*8+1],w=p[c*8+1]
 for(let i=Math.floor(Math.min(y,v,w));i<=Math.max(y,v,w);i++)bins[i]?.push(j)
}
// Intersect a horizontal ray with the surface in bind space. Barycentric
// coordinates are affine in the height and the ray's transverse offset.
function at(y,t,prev){
 let best=-Infinity,point=null
 const dx=Math.sin(t),dz=Math.cos(t)
 for(const j of bins[Math.floor(y)]||[]){
  const a=8*F[j],b=8*F[j+1],c=8*F[j+2]
  const ax=p[a]*dz-p[a+2]*dx,bx=p[b]*dz-p[b+2]*dx,cx=p[c]*dz-p[c+2]*dx
  const ay=p[a+1],by=p[b+1],cy=p[c+1]
  const det=(ax-cx)*(by-cy)-(ay-cy)*(bx-cx)
  if(Math.abs(det)<1e-8)continue
  const u=(-cx*(by-cy)-(y-cy)*(bx-cx))/det
  if(u<0||u>1)continue
  const v=((ax-cx)*(y-cy)+(ay-cy)*cx)/det
  if(v<0||v+u>1)continue
  const x=p[c]+u*(p[a]-p[c])+v*(p[b]-p[c])
  const z=p[c+2]+u*(p[a+2]-p[c+2])+v*(p[b+2]-p[c+2])
  const r=dx*x+dz*z
  if(r<4)continue
  const d=prev?Math.hypot(x-prev.x,y-prev.y,z-prev.z):0
  if(d>(y<23?9.8:dz>.53&&y>46?4.21:6.8))continue
  const score=r-.56*d
  if(score>best){point={x,y,z,j,u,v,t,r};best=score}
 }
 return point
}
const rows=[],commands=[]
for(let layer=0;layer<3;layer++){
 const n=[78,105,89][layer]
 for(let i=0;i<n;i++){
  const angle=2*Math.PI*((i+.06+rnd()*.86)/n-.5)
  const front=Math.cos(angle)>.74
  const y0=layer===0?1.6+rnd()*10:layer===1?16+rnd()*34:43+rnd()*20
  const stop=layer===0?68+rnd()*29:95+rnd()*4.4
  const side=Math.sign(angle),phase=rnd()*6.28,variant=rnd()
  const locks=[]
  for(let y=y0;y<stop;y+=layer===2?2.04:3.12){
   const q=Math.min(1,y/36),arc=Math.max(0,(y-50)/48)
   const focus=.35*(1-q)**2
   const flow=angle-focus*Math.sin(2*angle)-side*arc*arc*(.06+.081*variant)
   const t=flow+Math.sin(phase+y*.068)*(.012+.016*variant)+.014*Math.sin(y*.106+2.46*angle)
   let point=at(y,t,locks.at(-1))
   if(!point&&locks.length){
    let offset=0
    for(const m of [1,-1,2,-2]){
     point=at(y,t+m*.021,locks.at(-1))
     if(point)break
    }
   }
   if(point)locks.push(point)
   else if(locks.length)break
  }
  if(locks.length<5)continue
  const span=layer===0?.69+rnd()*.91:layer===1?.16+rnd()*.44:.066+rnd()*.19
  const rise=layer===0?.29+rnd()*.53:layer===1?.68+rnd()*1.45:1.1+rnd()*1.97
  const trail=front?.34+rnd():1.42+4.9*rnd()
  const tone=rnd()
  commands.push(locks.length,Math.round(span*100),Math.round(rise*100),Math.round(trail*100),Math.round(tone*255),layer)
  for(const p of locks){
   const j=p.j/3,u=Math.round(255*p.u),v=Math.min(255-u,Math.round(255*p.v))
   rows.push(j&65535,j>>>16|u<<3|((v>>3)<<11))
   // Low bits of the two residuals share a third word with the angle.
   rows.push((v&7)|((Math.round((p.t+4)*1000)&8191)<<3))
  }
 }
}
// The material mask on the scan is deliberately sharp, with UV splits
// along the temple. Compute a second, metric feather for the flexible
// end weights. A fixed number of triangle rings would depend on LOD.
function feather(){
 const links=new Map(),root=new Int32Array(scan.n),w=new Float64Array(scan.n)
 for(let i=0;i<scan.n;i++)if(region[i]===0){
  const j=i*8,key=[p[j],p[j+1],p[j+2]].join()
  if(!links.has(key)){links.set(key,i);w[i]=1}
  const a=root[i]=links.get(key)
  w[a]=Math.min(w[a],Math.max(0,field[i]*2))
 }
 const L=[],A=[],B=[]
 for(let j=0;j<F.length;j++){
  const i=F[j],k=F[j%3===2?j-2:j+1]
  if(region[i]||region[k]||root[i]===root[k])continue
  const a=i*8,b=k*8
  A.push(root[i]);B.push(root[k])
  L.push(Math.hypot(p[a]-p[b],p[a+1]-p[b+1],p[a+2]-p[b+2])*.103)
 }
 for(let j=0;j<140;j++){
  let changed=false
  for(let i=0;i<L.length;i++){
   const a=A[i],b=B[i]
   if(w[a]>w[b]+L[i]){w[a]=w[b]+L[i];changed=true}
   else if(w[b]>w[a]+L[i]){w[b]=w[a]+L[i];changed=true}
  }
  if(!changed)break
 }
 const bytes=[]
 for(let i=0;i<scan.n;i++)if(!region[i]&&field[i]>0)bytes.push(Math.round(255*w[root[i]]))
 return Buffer.from(bytes).toString('base64')
}
const enc=data=>Buffer.from(Uint16Array.from(data).buffer).toString('base64')
const body='// Original-scan strand anchors. Regenerate with node tools/comb.cjs.\nconst strandMap='+JSON.stringify({data:enc(rows),commands:enc(commands),feather:feather()})+'\n'
fs.writeFileSync(path.join(dir,'strand-map.js'),body)
console.log(commands.length/6,'curves /',rows.length/3,'stations /',body.length,'bytes')
