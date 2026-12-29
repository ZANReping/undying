const global=globalThis
const console={log:print,warn:()=>{},error:print}
const performance={now:()=>cpu()/1000}
const process={cpuUsage:()=>({user:cpu(),system:0}),argv:[],env:{}}
const fs={writeFileSync:(name,data)=>print(data)}
function atob(encoded) {
 const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
 let word=0,bits=0,result=''
 for(const c of encoded){
  if(c==='=')break
  let n=alphabet.indexOf(c)
  if(n<0)continue
  word=word<<6|n
  bits+=6
  if(bits>=8){bits-=8;result+=String.fromCharCode(word>>bits&255)}
 }
 return result
}
function assert(ok,message='assertion failed'){if(!ok)throw Error(message)}
assert.equal=(a,b,message)=>assert(Object.is(a,b),message||String(a)+' differs from '+String(b))
assert.deepEqual=(a,b)=>{
 assert.equal(a.length,b.length)
 for(let i=0;i<a.length;i++)assert.equal(a[i],b[i])
}
