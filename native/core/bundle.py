"""Replace the web kernel bootstraps in the native source bundle only."""
from pathlib import Path


def build(root: Path) -> str:
    return """// The native solver owns the functions and V8 owns their backing stores.
function openAvatarSolver(bed, rail, sheet, chart) {
 return __meshPool(false, Math.tanh, Math.sin, Math.cos, Math.atan2, bed, rail, sheet, chart)
}
function openCoatSolver() { return __meshPool(true) }
"""


def transform(name: str, source: str) -> str:
    if Path(name).name == "post.js":
        before = source.index(" n.fill(0)", source.index("function updateSurfaceNormals("))
        source = source[:before] + """ if(index.length>=96&&typeof __surfaceNormals==='function'&&__surfaceNormals(p,n,index)){
  normal.needsUpdate=true
  return
 }
""" + source[before:]
        begin = source.index(" let ops=null", source.index("function makeMeshPool("))
        end = source.index(" function take(", begin)
        source = source[:begin] + """ const rail=(x,y)=>simulation.fixtures?.railHeight?.(x,y,1.3)??-Infinity
 const sheet=(x,y)=>simulation.fixtures?.sheetHeight?.(x,y)??mattressZ
 const chart=()=>bed===footBed&&bedPresent()?simulation.fixtures?.sheetHeight?.surfaceChart:null
 let ops=openAvatarSolver(bed,rail,sheet,chart)
 const memory=ops.memory.buffer,vector=ops.vector
 let used=ops.__heap_base.value
""" + source[end:]
    elif Path(name).name == "coat-pattern.js":
        begin = source.index("function makeCoatSpace(){")
        end = source.index("\n}", begin)
        source = source[:begin] + """function makeCoatSpace(){
 const ops=openCoatSolver()
 return {ops,bytes:new Uint8Array(ops.memory.buffer,ops.__heap_base.value)}""" + source[end:]
    elif Path(name).name == "ward.js":
        end = source.index("\n }", source.index(" fixtures.sheetHeight=(x,y,unloaded=false)=>{")) + 3
        source = source[:end] + """
 fixtures.sheetHeight.surfaceChart=[pos.array,mattressTop,sheetZ]""" + source[end:]
    elif Path(name).name == "support.js":
        # The head chart has no envelope stride. WebAssembly converted
        # its unused undefined i32 to 0, while the native ABI checks types.
        source = source.replace("0,chart.stride,cache?.sweep?", "0,chart.stride??0,cache?.sweep?")
    elif Path(name).name == "patient.js":
        digit = source.index(" function poseDigits(")
        source = source[:digit] + Path(__file__).with_name("hands.js").read_text() + source[digit:]
        call = "     poseDigits(ranges[run+1],end,frames[parts[parts.length-1].row][283])"
        source = source.replace(call, """     const table=frames[parts[parts.length-1].row],first=ranges[run+1]
     if(pool.ops?.poseDigits){
      nativeRows.pack(table,283,283,null)
      pool.ops.poseDigits(pos.byteOffset+12*first,hands.placed.byteOffset+12*(first-hands.start),
       nativeRows.buffer.byteOffset,end-first)
     }else poseDigits(first,end,table[283])""")
        begin = source.index("   for(let i=start;i<end;i++){",source.index("  let batched=0"))
        source = source[:begin] + """   if(start<end&&(type===2||type===6)&&start>=hands.start){
    const id=type===2?1:2
    if(!rig[id].mark&&batchPalm(start,end,id,frames[id]))continue
   }
""" + source[begin:]
        start = source.index(" function foldLeg(")
        source = source[:start] + " const foldFrame=new Float64Array(14)\n" + source[start:]
        loop = source.index("  for(let t=0;t<a.length;t++){", start)
        source = source[:loop] + """  if(typeof __foldKnee==='function'){
   const f=foldFrame
   f[0]=o.x;f[1]=o.y;f[2]=o.z
   f[3]=o.xx;f[4]=o.xy;f[5]=o.xz
   f[6]=o.yx;f[7]=o.yy;f[8]=o.yz
   f[9]=o.zx;f[10]=o.zy;f[11]=o.zz
   f[12]=o.compact;f[13]=q.span
   return __foldKnee(pos,norm,bind,a,f,o.loads)
  }
""" + source[loop:]
    elif Path(name).name == "collision.js":
        return contacts(source)
    return source


def contacts(source: str) -> str:
    source = source.replace("hiddenSocket:false,off:false,candidates:[]",
                            "hiddenSocket:false,off:false,packedCapsules:null,capsulesReady:false,candidates:[]")
    refit = source.index("  for(const v of g.spans){", source.index("function contactBounds("))
    source = source[:refit] + "  g.capsulesReady=false\n" + source[refit:]
    layer = source.index(" for(const a of upper.spans){", source.index("function layerContact("))
    source = source[:layer] + """ if(typeof __capsulePair==='function'&&upper.spans.length*lower.spans.length>=64)
  return capsuleLayer(upper,lower,hit,reverse)
""" + source[layer:]
    start = source.index(" const bs=B.spans", source.index("function narrowPair("))
    end = source.index(" if(!top)return", start)
    source = source[:start] + """ if(typeof __capsulePair==='function'&&A.spans.length*B.spans.length>=128&&
    !(A.e&&skin?.interior?.active&&(B.tag==='head'||B.tag==='trunk'))){
  capsuleContact(A,B,out,top)
 }else{
""" + source[start:end] + " }\n" + source[end:]
    return source + "\n" + Path(__file__).with_name("contacts.js").read_text()
