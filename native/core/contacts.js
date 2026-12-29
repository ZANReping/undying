// contactBounds recomputes span geometry only for changed groups. Cache
// its contiguous copy until the next refit, including repeated passes.
function capsuleBuffer(group){
 const list=group.spans,n=list.length*17
 let a=group.packedCapsules
 if(!a||a.length!==n)a=group.packedCapsules=new Float64Array(n)
 else if(group.capsulesReady)return a
 for(let i=0,j=0;i<list.length;i++,j+=17){
  const p=list[i]
  a[j]=p.r
  if(!p.r)continue
  a[j+1]=p.a.x;a[j+2]=p.a.y;a[j+3]=p.a.z
  a[j+4]=p.x;a[j+5]=p.y;a[j+6]=p.z;a[j+7]=p.l2
  a[j+8]=p.a.k;a[j+9]=p.b.k
  a[j+10]=p.x0;a[j+11]=p.x1;a[j+12]=p.y0;a[j+13]=p.y1
  a[j+14]=p.z0;a[j+15]=p.z1
  a[j+16]=p.kind==='tie'?1:p.kind==='rib'?2:0
 }
 group.capsulesReady=true
 return a
}
const capsuleResult=new Float64Array(9)
function capsuleLayer(upper,lower,hit,reverse){
 const row=capsuleResult,flags=upper.thigh&&lower.thigh?3:1
 if(!__capsulePair(capsuleBuffer(upper),capsuleBuffer(lower),row,flags,1,hit.depth))return
 const a=upper.spans[row[7]],b=lower.spans[row[8]]
 hit.depth=row[0];hit.x=hit.y=0;hit.z=reverse?-1:1
 hit.k=reverse?row[5]:row[4];hit.h=reverse?row[4]:row[5]
 hit.a=reverse?b:a;hit.b=reverse?a:b;hit.layer=upper
}
function capsuleContact(A,B,hit,top){
 let flags=top&&A.e?16:0
 if(B.tag==='trunk'&&A.i===0&&!A.c.free){
  flags|=4
  if(A.c.id<3&&!dressFit(s.outfit).blouse)flags|=8
 }
 const row=capsuleResult
 if(!__capsulePair(capsuleBuffer(A),capsuleBuffer(B),row,flags,side(A.c?.id),hit.depth))return
 hit.depth=row[0];hit.x=row[1];hit.y=row[2];hit.z=row[3]
 hit.k=row[4];hit.h=row[5];hit.basis=row[6]
 hit.a=A.spans[row[7]];hit.b=B.spans[row[8]];hit.fromSkin=false
}
