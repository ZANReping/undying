// Exercise the actual HUD events without requiring a window or a GPU.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const assert=require('node:assert/strict')
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
const html=read('index.html'),ui=read('game.js')
const group=html.slice(html.indexOf('<div id="turnPad"'),html.indexOf('<section id="toolBoxPanel"'))
const ids=Array.from(group.matchAll(/<button id="(\w+)"/g),m=>m[1])
assert.deepEqual(ids,['turnAcross','turnOver','fixGrab','unclasp'])
const buttons=ids.map(id=>({id,hidden:false,classList:{add(){},remove(){}}}))
const turnPad={children:buttons,hidden:true}
const keys=[],events={},flips=[]
let opened=0,fixed=0
const ctx=vm.createContext({
 ready:true,grab:null,turnPad,
 say(){},avatar:{controls:{canFlip:()=>!!ctx.grab?.bodyTurn,flip:i=>flips.push(i),
  canPin:()=>!!ctx.grab,pinDrag(){if(!ctx.grab)return false;fixed++;ctx.grab=null;return true}}},
 installPostures(){},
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
vm.runInContext(part(ui,'function showTurns()','function point(')+'\ninstallTurns()\n'+
 part(ui.slice(ui.indexOf('dialog.onclick=')),"document.addEventListener('keydown',e=>{",'const overlay=makeInterface()'),ctx)
function key(code,shiftKey=true){
 const e={code,key:code.slice(-1),shiftKey,target:{},preventDefault(){}}
 for(const fn of keys)fn(e)
}
const press={button:0,preventDefault(){},stopPropagation(){}}
const grip={bodyTurn:{},pad:{y:139},x:15,y:2,height:6}
ctx.grab=grip
events.pointerdown()
assert(!turnPad.hidden)
for(const b of buttons.slice(0,2)){
 b.onpointerdown(press)
 b.onclick({...press,detail:1})
}
key('Space',false)
key('Space',true)
assert.deepEqual(flips,[0,1,0,1])
assert.deepEqual([grip.x,grip.y,grip.height],[15,2,6])
key('KeyF',false)
assert.equal(fixed,1)
assert(turnPad.hidden)
ctx.grab={};events.pointerdown()
assert(!turnPad.hidden&&buttons[0].hidden&&buttons[1].hidden&&!buttons[2].hidden)
buttons[2].onpointerdown(press)
buttons[2].onclick({...press,detail:1})
events.pointerup()
assert.equal(fixed,2)
assert(turnPad.hidden)
const ctrl=ctx.avatar.controls
let removed=0
ctrl.unclasp=()=>{removed++;ctrl.carrying=null;return true}
for(const keyboard of [false,true]){
 ctrl.carrying={jewel:true}
 events.pointerdown()
 assert(!turnPad.hidden&&!buttons[3].hidden)
 if(keyboard)key('KeyG',false)
 else {buttons[3].onpointerdown(press);buttons[3].onclick({...press,detail:1})}
 assert(turnPad.hidden&&buttons[3].hidden)
}
assert.equal(removed,2)
key('KeyB',false)
assert.equal(opened,1)
console.log('OK combined flip and pin controls, pin only, pointer handoff, keyboard and organ view')
