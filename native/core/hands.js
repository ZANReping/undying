 // The same transient staging area is used by the contact solver before
 // this render pass. No additional space is reserved in the mesh pool.
 const palmRuns=new Map()
 function batchPalm(first,end,id,table){
  if(!pool.ops?.posePalm||first<hands.start||end>hands.start+hands.count||rig[id].mark)return false
  let run=palmRuns.get(first)
  if(!run){
   const data=new Float64Array(8*(end-first))
   let lo=580,hi=0
   for(let i=first,k=0;i<end;i++){
    const j=3*i,by=bind[j+1],h=Math.floor(by),ray=raySlot[i]-1
    if(region[i]!==id||by<269||h>579)return false
    lo=Math.min(lo,h);hi=Math.max(hi,h+1)
    data[k++]=by;data[k++]=local[j];data[k++]=local[j+2]
    data[k++]=3*(i-hands.start);data[k++]=0
    data[k++]=ray<0?0:12*rayField[ray];data[k++]=ray<0?0:rayField[ray+1];data[k++]=ray<0?0:rayField[ray+2]
   }
   const batch=pool.transfer
   if(!pool.ops||data.byteLength>batch.byteLength)return false
   const stage=new Float64Array(batch.buffer,batch.byteOffset,data.length)
   run={lo,hi,data,stage}
   palmRuns.set(first,run)
  }
  if(!table[run.lo]||!table[run.hi])return false
  const matrix=nativeRows.pack(table,run.lo,run.hi,null)
  run.stage.set(run.data)
  pool.ops.posePalm(pos.byteOffset+12*first,hands.placed.byteOffset,nativeRows.buffer.byteOffset,
   matrix,run.stage.byteOffset,end-first,side(id))
  return true
 }
