// Exercise the actual HUD events without requiring a window or a GPU.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const assert=require('node:assert/strict')
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
const html=read('index.html'),ui=read('game.js'),rig=read('segments.js')
const group=html.slice(html.indexOf('<div id="turnPad"'),html.indexOf('<section id="toolBoxPanel"'))
const ids=Array.from(group.matchAll(/<button id="(\w+)"/g),m=>m[1])
assert.deepEqual(ids,['turnAcross','turnOver','bendTrunk'])
const buttons=ids.map(id=>({id,hidden:group.split('id="'+id+'"')[1].split('>')[0].includes(' hidden'),classList:{add(){},remove(){}},
 getAttribute(k){return this[k]},setAttribute(k,v){this[k]=v}}))
const turnPad={children:buttons,hidden:true},bendTrunk=buttons[2]
const spine={},d={frame:{lo:111,hi:278}},keys=[],events={},flips=[]
let opened=0
const ctx=vm.createContext({
 ready:true,grab:null,turnPad,bendTrunk,spine,trunk:{upper:d},
 avatar:{controls:{canFlip:()=>!!ctx.grab?.bodyTurn,flip:i=>flips.push(i)}},
 clamp:(n,a,b)=>Math.max(a,Math.min(b,n)),trackGrip(){},installPostures(){},
 target:{addEventListener(k,cb){events[k]=cb}},dialog:{open:false},
 overlay:{clearView:{active:false}},openOrgans(){opened++},
 document:{addEventListener(k,cb){if(k==='keydown')keys.push(cb)}},
 setTimeout(){},clearTimeout(){}
})
function part(code,start,end){
 const i=code.indexOf(start),j=code.indexOf(end,i)
 assert(i>=0&&j>i)
 return code.slice(i,j)
}
vm.runInContext(part(rig,'function holdsBody(','// Sample a support field')+
 part(ui,'function showTurns()','function point(')+'\ninstallTurns()\n'+
 part(ui.slice(ui.indexOf('dialog.onclick=')),"document.addEventListener('keydown',e=>{",'const overlay=makeInterface()'),ctx)
function key(code,shiftKey=true){
 const e={code,key:code.slice(-1),shiftKey,target:{},preventDefault(){}}
 for(const fn of keys)fn(e)
}
const press={button:0,preventDefault(){},stopPropagation(){}}
const g=ctx.grab={c:spine,n:d,bodyTurn:{},pad:{y:139},x:15,y:2,height:6}
assert(bendTrunk.hidden)
events.pointerdown()
assert(!turnPad.hidden&&!bendTrunk.hidden)
bendTrunk.onpointerdown(press)
bendTrunk.onclick({...press,detail:1})
assert(g.brace&&g.brace.rest>200)
assert.equal(bendTrunk['aria-pressed'],'true')
g.x+=100;g.height+=50
key('KeyB')
assert(!g.brace)
assert.deepEqual([g.x,g.height],[27,12])
assert.equal(bendTrunk['aria-pressed'],'false')
key('KeyB')
assert(g.brace)
key('Space',false)
assert(!g.brace)
assert.deepEqual(flips,[0])
ctx.grab={c:spine,n:{mark:{},frame:{lo:140,hi:170}},bodyTurn:{}}
events.pointerdown()
assert(bendTrunk.hidden&&!turnPad.hidden)
key('KeyB')
assert.equal(opened,0)
ctx.grab=null;events.pointerup()
assert(turnPad.hidden)
key('KeyB',false)
assert.equal(opened,1)
console.log('OK brace button, pointer handoff, Shift+B, flip and short segments')
