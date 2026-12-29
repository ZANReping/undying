// Larger immutable mesh snapshots are kept separately from the small
// synchronous save. The database is opened only after opting into a tool
// or a training level that stores an asset. Trial sessions never open it.
const wardArchive=(()=>{
 let cache
 const ok=()=>typeof indexedDB!=='undefined'&&!(typeof trial!=='undefined'&&trial)
 function open(){
  return cache??=new Promise((resolve,reject)=>{
   const req=indexedDB.open('undying-scene',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('objects')
   req.onsuccess=()=>resolve(req.result)
   req.onerror=()=>reject(req.error)
  })
 }
 async function request(mode,fn){
  if(!ok())return
  const db=await open()
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('objects',mode),q=fn(tx.objectStore('objects'))
   tx.oncomplete=()=>resolve(q?.result)
   tx.onabort=tx.onerror=()=>reject(tx.error||q?.error)
  })
 }
 return {get:id=>request('readonly',t=>t.get(id)),put:(id,data)=>request('readwrite',t=>t.put(data,id)),
  forget:keys=>request('readwrite',t=>{for(const id of keys)t.delete(id)}),ok}
})()
