// Run both versions on fresh scratch pools of equal size using the exact
// native buffers from a fixed real-game input. Only time the kernel itself.
const fs=require('node:fs'), assert=require('node:assert/strict')
const [a,b,game,...focus]=process.argv.slice(2)
require(a).install()
const baseline=globalThis.__meshPool
require(b).install()
const modified=globalThis.__meshPool
const cpu=require("./clock.node").sample
let frame=-100,measured={}
const samples={}
const begin=i=>{ frame=i }
const repeats=+(process.env.ROUNDS||10)
const top=+(process.env.TOP||4)
const period=+(process.env.PERIOD||5)
function instrument(...params){
 const live=modified(...params)
 const store=Buffer.from(live.memory.buffer)
 let A,B
 function wrap(home,name,full){
  const fn=home[name]
  if(typeof fn!=='function'||!focus.includes(full))return
  home[name]=(...args)=>{
   if(frame>=0 && frame%period===1 && (measured[full]??0)<top && !(measured[full+frame])){
    const pick=p=>full.includes('.')?p.vector[name]:p[name]
    A??=baseline(...params)
    B??=modified(...params)
    const ta=Buffer.from(A.memory.buffer),tb=Buffer.from(B.memory.buffer)
    function initial(){
      ta.set(store);tb.set(store)
    }
    initial()
    const x=pick(A),y=pick(B)
    const left=x(...args),right=y(...args)
    assert(Object.is(left,right))
    assert(ta.equals(tb),full+' output changed')
    // Preserve every span touched by a kernel, including aliased output.
    let start=0,last=store.byteLength
    while(start<last && ta[start]===store[start])start++
    if(start<last){
     while(ta[last-1]===store[last-1])last--
     const source=store.subarray(start,last)
     const list=samples[full]??=[]
     let sumA=0,sumB=0
     function test(fn,dest){
      dest.set(source,start)
      const t=cpu()
      fn(...args)
      return cpu()-t
     }
     for(let n=0;n<repeats;n++){
      let a,b
      if(n%2==0){a=test(x,ta);b=test(y,tb)}
      else{b=test(y,tb);a=test(x,ta)}
      list.push([a,b]);sumA+=a;sumB+=b
     }
     assert(ta.equals(tb),full+' repeated output changed')
     process.stderr.write([full,frame,args[3],last-start,(sumA/repeats).toFixed(1),(sumB/repeats).toFixed(1)].join(' ')+'\n')
    }
    measured[full+frame]=true
    measured[full]=(measured[full]??0)+1
   }
   return fn(...args)
  }
 }
 for(const name of Object.keys(live))wrap(live,name,name)
 if(live.vector)for(const name of Object.keys(live.vector))wrap(live.vector,name,'vector.'+name)
 return live
}
globalThis.checksumBytes=()=>{throw Error("no checksum in paired microbench")};globalThis.startProfile=globalThis.endProfile=()=>{}
const program=fs.readFileSync(game,'utf8').replace('\n   drag(i)\n','\n   begin(i);drag(i)\n')
new Function('print','cpu','__meshPool','begin',program)(console.log,cpu,instrument,begin)
for(const name of focus){
 const v=samples[name]
 if(!v?.length){console.log('No samples for',name);continue}
 const summary=[0,1].map(i=>{
  const xs=v.map(t=>t[i]).sort((x,y)=>x-y),l=Math.floor(xs.length*.1)
  const trimmed=xs.slice(l,xs.length-l)
  return [xs[xs.length>>1],trimmed.reduce((p,q)=>p+q,0)/trimmed.length]
 })
 console.log(name,v.length,summary.map(row=>row.map(z=>z.toFixed(1)).join(' / ')).join(' -> '),((summary[1][1]/summary[0][1]-1)*100).toFixed(1)+'%')
}
