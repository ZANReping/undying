// Compare directly against the original JS pair routines, including both
// ordering directions, point capsules, ties and upper arm seam constraints.
{
 let seed=291
 function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 function group(id,trunk,thigh){
  const g={c:{id,free:false},i:0,e:trunk?null:{},tag:trunk?'trunk':'arm',thigh,spans:[],z1:-Infinity}
  for(let j=0;j<7;j++){
   const point=()=>({x:random()*60,y:random()*60,z:random()*60,k:random()})
   const a=point(),b=j===0?a:point(),r=j===2?0:random()*12
   const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z
   const v={g,a,b,r,x,y,z,l2:x*x+y*y+z*z,kind:j===3?'tie':j===4?'rib':'',
    x0:Math.min(a.x,b.x)-r,x1:Math.max(a.x,b.x)+r,
    y0:Math.min(a.y,b.y)-r,y1:Math.max(a.y,b.y)+r,
    z0:Math.min(a.z,b.z)-r,z1:Math.max(a.z,b.z)+r}
   g.spans.push(v);g.z1=Math.max(g.z1,v.z1)
  }
  g.spans.push(g.spans[4])
  return g
 }
 function check(a,b){
  for(const name of ['depth','x','y','z','k','h','basis','a','b','layer','fromSkin'])
   assert(Object.is(a[name],b[name]),name+' differs')
 }
 for(let i=0;i<4096;i++){
  let trunk=!!(i&1),hips=!!(i&2),reverse=!!(i&4),top=!!(i&8)
  s.outfit=!!(i&16)
  const A=group(hips?5:1,false,hips),B=group(hips?6:2,trunk,hips)
  if(i%5===0){B.spans[0].a=A.spans[0].a;B.spans[0].b=A.spans[0].a}
  const depth=random()*6,expected={depth},actual={depth}
  layerContact(A,B,expected,reverse)
  capsuleLayer(A,B,actual,reverse)
  check(expected,actual)
  const near={depth},pair={depth}
  for(const a of A.spans)for(const b of B.spans){
   if(!a.r||!b.r||top&&b.kind==='tie'||a.x0>b.x1||a.x1<b.x0||a.y0>b.y1||a.y1<b.y0||
       a.z0>b.z1||a.z1<b.z0)continue
   closestContact(a,b,near)
  }
  capsuleContact(A,B,pair,top)
  check(near,pair)
 }
 print('OK 8192 capsule pair and layer comparisons')
}
