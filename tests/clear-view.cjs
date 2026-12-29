// Exercise the shipped clear-view handlers with deterministic pointer timing.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const read=name=>fs.readFileSync(require('node:path').join(__dirname,'..',name),'utf8')
const nodes={},handlers={},timers=new Set()
let mode=false,drag=false,focus='',clear=false,notify
function el(id){
 return nodes[id]??={id,hidden:id==='showUI',contains:n=>n===el(id),querySelector:()=>el('badge'),
  setPointerCapture(){},setAttribute(k,v){this[k]=v},focus(){focus=id}}
}
const bay={classList:{toggle(name,val){assert.equal(name,'clearView');clear=val}}}
const saved={selected:2,folded:true,speechFolded:true,faceFolded:false,hud:{west:{closed:true,pins:['shop']}}}
const copy=JSON.stringify(saved)
const env={el,bay,ready:true,s:saved,tools:[,,['铁锤']],icon:n=>n,target:el('target'),
 get dragMode(){return drag},toggleDrag(v){drag=v},
 avatar:{controls:{get mode(){return mode},toggle(v){mode=v;if(v)drag=false}}},
 dialog:{open:false},MutationObserver:class{constructor(fn){notify=fn}observe(){}},
 document:{addEventListener:(k,f)=>handlers[k]=f},window:{addEventListener:(k,f)=>handlers[k]=f},
 setTimeout(f){timers.add(f);return f},clearTimeout(f){timers.delete(f)}}
const code=read('hud.js')
const ui=vm.runInNewContext(code.slice(code.indexOf('function makeClearView'),code.indexOf('function makeInterface'))+';makeClearView()',env)
const hide=el('hideUI'),show=el('showUI'),tap={pointerId:5,isPrimary:true,clientX:15,clientY:12,button:0,detail:1}
function key(code,key=code){
 let blocked=false
 handlers.keydown({code,key,target:{},preventDefault(){blocked=true},stopImmediatePropagation(){}})
 return blocked
}
function hold(){
 show.onpointerdown(tap)
 for(const f of timers)f()
 show.onpointerup(tap);show.onclick(tap)
 assert.ok(clear&&ui.active)
}
for(const start of ['tool','drag','camera']){
 mode=start==='camera';drag=start==='drag'
 hide.onclick(tap)
 assert.ok(clear&&ui.active&&!show.hidden)
 assert.equal(focus,'target')
 assert.equal(drag,start==='drag')
 assert.equal(mode,start==='camera')
 assert.equal(key('KeyV'),false)
 show.onpointerdown(tap);show.onpointercancel(tap)
 assert.equal(timers.size,0)
 show.onpointerdown(tap);show.onpointermove({...tap,clientX:48});show.onclick(tap)
 assert.ok(clear&&!timers.size)
 for(let i=0;i<3;i++){
  const before=el('badge').innerHTML
  hold();notify()
  assert.notEqual(el('badge').innerHTML,before)
 }
 show.onpointerdown(tap);show.onpointerup(tap);show.onclick(tap)
 assert.ok(!clear&&!ui.active&&show.hidden)
 assert.equal(JSON.stringify(saved),copy)
}
assert.ok(key('Backquote')&&clear&&focus==='showUI')
assert.ok(key('Escape')&&!clear&&focus==='hideUI')
env.dialog.open=true
assert.ok(!key('Backquote')&&!clear)
console.log('Clear view OK: drag, camera, tool, state, cancelled presses, keyboard and dialog')
