// Store the exact committed R30 save with one optional archive field.
// The chart and solver have live references into these typed arrays. Freeze
// the bytes at capture time, before a later frame poses the archived mesh.
const records=new Map()
let progress=''
const bufferTypes={Float32Array,Float64Array,Uint8Array,Uint8ClampedArray,Int8Array,Uint16Array,Int16Array,Uint32Array,Int32Array}
function encodeRecord(_,value){
 if(!ArrayBuffer.isView(value))return value
 const bytes=new Uint8Array(value.buffer,value.byteOffset,value.byteLength)
 let data=''
 for(let i=0;i<bytes.length;i+=8192)data+=String.fromCharCode(...bytes.subarray(i,i+8192))
 return {arrayType:value.constructor.name,bytes:btoa(data)}
}
function decodeRecord(_,value){
 if(!value||!Object.hasOwn(bufferTypes,value.arrayType)||typeof value.bytes!=='string')return value
 const data=atob(value.bytes),bytes=new Uint8Array(data.length)
 for(let i=0;i<data.length;i++)bytes[i]=data.charCodeAt(i)
 return new bufferTypes[value.arrayType](bytes.buffer)
}
const wardArchive={
 ok:()=>true,
 async get(id){const record=records.get(id);if(record)return JSON.parse(record,decodeRecord)},
 async put(id,obj){records.set(id,JSON.stringify(obj,encodeRecord))},
 async forget(keys){for(const k of keys)records.delete(k)}
}
function resetProgress(){records.clear();progress=''}
function readProgress(){
 if(!saveJson)return
 const data=JSON.parse(saveJson)
 if(!Array.isArray(data?.marks))return
 for(const [id,record] of Object.entries(data.nativeArchive||{})){
  if(typeof record==='string')records.set(id,record)
 }
 delete data.nativeArchive
 delete data.__proto__
 return data
}
function writeProgress(){
 if(!records.size)return progress
 const data=JSON.parse(progress),keep=new Set()
 for(const row of data.remnants||[]){keep.add(row.id);keep.add(row.shared)}
 data.nativeArchive=Object.fromEntries([...records].filter(([id])=>keep.has(id)))
 return JSON.stringify(data)
}
