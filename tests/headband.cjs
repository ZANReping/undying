// Standalone fit regression. node tests/headband.cjs
// Test the actual indexed accessory meshes in skull coordinates. This
// complements the more expensive Three.Raycaster checks on the full rig.
'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const THREE=require('../three.min.js'),V=THREE.Vector3,s={}
const source=['craft','millinery'].map(f=>fs.readFileSync(path.join(__dirname,'..',f+'.js'),'utf8')).join('\n')
const {headPosition,headItems,makeHeadwear,readHeadwear,clipItem,hatSurfaceProbe}=new Function('s','clamp',source+
 '\nreturn {headPosition,headItems,makeHeadwear,readHeadwear,clipItem,hatSurfaceProbe}')(s,(n,a=0,b=100)=>Math.min(b,Math.max(a,n)))
const system=makeHeadwear(THREE,new THREE.Group(),{props:{}})

// Outermost intersection in each direction. Sort triangles by their
// projected angular range to avoid traversing every face for every ray.
// Both the headband and the fabric use double-sided materials.
function cast(root,angles,zs) {
 const world=new THREE.Matrix4(),v=new V(),p0=new V(),p1=new V(),p2=new V(),out=new V()
 const answer=angles.map(()=>zs.map(()=>0))
 const rays=angles.map(a=>zs.map(z=>new THREE.Ray(new V(),new V(Math.sin(a),-Math.cos(a),z).normalize())))
 const neighbors=angles.length-1,s=neighbors/(angles.at(-1)-angles[0])
 const inv=root.parent.matrixWorld.clone().invert()
 root.traverse(o=>{
  if(!o.geometry)return
  const m=world.multiplyMatrices(inv,o.matrixWorld),p=o.geometry.attributes.position,id=o.geometry.index
  const len=p.count,radial=new Float64Array(len),pts=new Float64Array(len*3)
  for(let j=0;j<len;j++){
   v.fromBufferAttribute(p,j).applyMatrix4(m).toArray(pts,3*j)
   radial[j]=(Math.atan2(v.x,-v.y)-angles[0])*s
  }
  const n=id?id.count:len,idx=id?id.array:null
  const clipz=Math.max(Math.abs(zs[0]),Math.abs(zs.at(-1)))*83
  for(let j=0;j<n;j+=3){
   const a=idx?idx[j]:j,b=idx?idx[j+1]:j+1,c=idx?idx[j+2]:j+2
   const x=radial[a],y=radial[b],z=radial[c]
   let lo=Math.min(x,y,z),hi=Math.max(x,y,z)
   if(hi-lo>Math.PI*s){hi=neighbors;lo=0}
   if(lo>neighbors||hi<0)continue
   lo=Math.max(0,Math.ceil(lo-1e-6));hi=Math.min(neighbors,Math.floor(hi+1e-6))
   if(lo>hi)continue
   p0.fromArray(pts,3*a);p1.fromArray(pts,3*b);p2.fromArray(pts,3*c)
   if(Math.min(p0.z,p1.z,p2.z)>clipz||Math.max(p0.z,p1.z,p2.z)<-clipz)continue
   for(let k=lo;k<=hi;k++){
    const values=answer[k],rr=rays[k]
    for(let l=0;l<rr.length;l++)if(rr[l].intersectTriangle(p0,p1,p2,false,out))values[l]=Math.max(values[l],out.length())
   }
  }
 })
 return answer
}
s.headwear={owned:headItems.slice(),worn:['headphones','round']}
readHeadwear();system.sync()
const hp=system.get('headphones'),skull=hp.root.parent
let count=0,clearance=Infinity
const angles=Array.from({length:97},(_,i)=>(-72+i*1.5)*Math.PI/180),zs=[-.24,-.175,-.14,-.10,-.07,-.04,0,.04,.07,.12]
// Each triple is height, roll and horizontal offset. Include both ends
// of the hat sliders, then move both accessories using a fixed seed.
const samples=[
 [0,0,0],[-6,-7,5],[6,9,4],[6,-16,0],[0,18,-3],[-12,0,0],[9,31,12],
 [9,18,6],[9,-20,-8],[0,-12,-6],[9,-31,-12],[9,31,-12],[-12,-31,-12],[0,0,12],
 [0,0,-12],[9,0,0],[9,7,12],[9,-7,-12],[0,31,0],[0,-31,0]
]
let seed=94783
function rnd(t,u){ seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.round(t+(u-t)*seed/4294967296) }
for(let i=0;i<94;i++)samples.push([rnd(-12,9),rnd(-31,31),rnd(-12,12),rnd(-7,9),rnd(-9,9),rnd(-8,8)])
for(const hat of ['beret','beanie','cloud','naval']){
 s.headwear.worn=['headphones','round',hat]
 for (const [y,roll,x,hy=0,hr=0,hx=0] of samples){
  s.headwear.mounts[hat]=headPosition(hat,{x,y,roll})
  s.headwear.mounts.headphones=headPosition('headphones',{x:hx,y:hy,roll:hr})
  system.sync()
  skull.updateWorldMatrix(true,true)
  const cap=system.get(hat).root
  const h=cast(cap,angles,zs),b=cast(hp.root,angles,zs)
  let total=0
  for(let i=0;i<angles.length;i++){
   const t=angles[i]
   for(let j=0;j<zs.length;j++){
    const z=zs[j]
    if(!h[i][j]||!b[i][j])continue
    const pt=new V(Math.sin(t),-Math.cos(t),z).setLength(b[i][j])
    // The forks and rigid earcups below the brim should stay visible.
    if(pt.y>-16)continue
    const gap=h[i][j]-b[i][j]
    assert(gap>0,hat+' outside by '+(-gap)+' at '+[y,roll,x,hy,hr,hx]+' ray '+[i,j])
    clearance=Math.min(clearance,gap)
    total++
   }
  }
  assert(total>125,hat+' insufficient samples: '+total)
  count+=total
 }
}
console.log('OK',samples.length*4,'poses,',count,'intersections, minimum clearance',clearance.toFixed(3))

// Verify the accelerated radial lookup against the ordinary triangle
// picker, including tilted hats. No world-space assumptions about pose.
const pick=new THREE.Raycaster()
let compared=0
for(const hat of ['beret','beanie','cloud','naval']){
 const cap=system.get(hat).root,probe=hatSurfaceProbe(THREE,cap)
 for(const [x,y,roll] of [[0,0,0],[-8,6,13],[9,-7,-26]]){
  s.headwear.mounts[hat]=headPosition(hat,{x,y,roll})
  s.headwear.worn=[hat];system.sync();skull.updateMatrixWorld(true)
  for(let i=0;i<36;i++){
   const a=i*Math.PI*2/36,k=Math.sin(a),c=Math.cos(a),height=-44+((i*17)%51)
   pick.set(new V(k*91,height,c*91),new V(-k,0,-c))
   pick.far=68
   const hit=pick.intersectObject(cap,true)[0]
   const distance=hit?91-hit.distance:0
   assert(Math.abs(distance-probe(k,c,height))<.00001,hat+' radial hit '+i)
   compared++
  }
 }
}
// From the default portrait camera each clip must be reachable through
// its centre without selecting the peak, even with headphones and glasses.
pick.far=Infinity
for(const key of headItems)s.headwear.mounts[key]=headPosition(key)
skull.rotation.x=-.102
const clipIds=headItems.filter(clipItem)
for(const id of clipIds){
 const pin=system.get(id).root,rest=s.headwear.mounts[id]
 s.headwear.worn=['round','headphones',id];system.sync()
 const bare=pin.position.clone()
 s.headwear.worn.push('cloud');system.sync();skull.updateMatrixWorld(true)
 const p=pin.localToWorld(new V(0,0,3))
 pick.set(new V(p.x,p.y,120),new V(0,0,-1))
 const front=pick.intersectObject(skull,true)[0]
 assert.equal(front?.object.userData.millinery,id,'occluded '+id)
 s.headwear.worn.pop();system.sync()
 assert(pin.position.distanceTo(bare)<.00001)
 assert.deepEqual(s.headwear.mounts[id],rest)
}
console.log('OK',compared,'radial probes and',clipIds.length,'clip anchors under the newsboy cap')
