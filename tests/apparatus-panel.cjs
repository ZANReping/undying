// Called from --apparatus with the real ward controller. Only DOM,
// navigation, sound and the save sink are substituted.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path')
const assert=require('node:assert/strict')
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8')
module.exports=function panelTest(machine,s,rig,advance){
 const dom=new Map(),el=id=>dom.get(id)
 class Element{
  constructor(id,hidden=false){
   if(id)dom.set(id,this)
   this.hidden=hidden
   this.children=[];this.dataset={};this.attrs={};this.fields={}
   this.style={setProperty(){}}
   this.classList={toggle(){}}
  }
  setAttribute(key,value){this.attrs[key]=String(value)}
  get firstElementChild(){return this.children[0]}
  append(c){this.children.push(c)}
  querySelector(key){return this.fields[key]??=new Element()}
  click(){
   assert(!this.disabled&&!this.hidden)
   this.onclick({currentTarget:this})
  }
  insertAdjacentHTML(_,src){this.innerHTML=src}
  set innerHTML(src){
   for(const [,id,tail] of src.matchAll(/\bid="([^"]+)"([^>]*)>/g))new Element(id,/\bhidden\b/.test(tail))
  }
 }
 const page=read('index.html')
 new Element().innerHTML=page
 const dialog=el('dialog'),panel=el('panel')
 panel.parentElement={}
 dialog.showModal=()=>{dialog.open=true}
 dialog.close=()=>{dialog.open=false}
 const actions=id=>{
  const parent=el(id)
  const markup=page.split('id="'+id+'"')[1].split('</div>')[0]
  for(const [,tag,action] of markup.matchAll(/<(button|span)\b(?: data-action="([^"]+)")?/g)){
   const child=new Element()
   if(tag==='button')child.dataset.action=action
   parent.append(child)
  }
  return parent.children
 }
 const [reverse,ammo,clear]=actions('apparatusVolley')
 const [belts,axle]=actions('apparatusMount')
 const [wrist,,,,belt]=actions('apparatusBands')
 el('apparatusTrack').append(new Element())
 let saved,framed=0
 const controls={toggle(){},cancel(){},reset(){},state:{center:new (require('../three.min.js').Vector3)()},camera:{fov:40},place(){framed++}}
 const ctx=vm.createContext({s,el,document:{createElement:()=>new Element()},rig,
  avatar:{ward:{machine},controls},webBenchmark:null,overlay:{close(){}},reticle:{style:{}},
  actions:{cancel(){}},money:n=>String(n),log(){},icon:()=>'',sfx(){},hud(){},
  say(){},save(){saved=JSON.parse(JSON.stringify(s.apparatus))},
  dragMode:false,toggleDrag(value){ctx.dragMode=value},clamp:(x,a,b)=>Math.min(b,Math.max(a,x))})
 const game=read('game.js')
 const segment=game.slice(game.indexOf("const dialog=el('dialog')"),game.indexOf('function endPanel()'))
 vm.runInContext([read('apparatus.js'),read('apparatus-ui.js'),segment,'installApparatus()'].join('\n'),ctx)
 // Physics and health are covered in apparatus.js. This isolated UI
 // shares a real stepper but has no renderer or damage atlas.
 const heatLevels=[]
 ctx.THREE=require('../three.min.js')
 ctx.apparatusImpact=(_t,_p,m,type)=>{if(type==='heat')heatLevels.push(m.heat)}
 const press=id=>el('apparatus'+id).click()
 const row=key=>el('apparatusList').children.find(c=>c.dataset.apparatus===key)
 const buy=key=>row(key).querySelector('button')
 const stow=key=>row(key).querySelector('.stow')
 press('Button')
 assert(dialog.open)
 assert.equal(el('apparatusList').children.length,5)
 assert(buy('wheel').disabled)
 s.coins=3660
 el('shopApparatus').click()
 buy('wheel').click()
 assert.equal(s.coins,1380)
 assert.equal(el('shopCoins').textContent,'1380')
 assert.equal(buy('wheel').textContent,'布置')
 assert.deepEqual(saved,{owned:['wheel'],active:''})
 buy('wheel').click()
 assert(framed&&ctx.dragMode&&!dialog.open&&!el('apparatusDock').hidden)
 assert.equal(saved.active,'wheel')
 assert.equal(s.coins,1380)
 press('Occupant')
 assert(machine.loaded)
 assert(el('apparatusMount').hidden)
 assert.equal(el('apparatusOccupant').textContent,'取下角色')
 press('Buckle');wrist.click()
 assert(belt.hidden&&!wrist.hidden&&!machine.current.cuffs[1]&&wrist.attrs['aria-pressed']==='false')
 press('Option')
 assert(machine.current.aiming&&el('apparatusBands').hidden&&clear.disabled)
 assert(ammo.textContent.includes('6'))
 reverse.click()
 assert(machine.current.speed<0)
 press('Hide')
 assert(!machine.current.aiming&&el('apparatusDock').hidden)
 press('Button');press('Shop')
 assert(dialog.open&&!stow('wheel').disabled)
 buy('gallows').click()
 assert(!s.coins&&buy('gallows').disabled)
 assert.equal(machine.current.key,'wheel')
 const placed=machine.current
 stow('wheel').click()
 assert(dialog.open&&!machine.loaded&&!machine.current&&!placed.engaged&&!placed.speed)
 assert(!Object.keys(placed.cuffs).length&&!placed.root.parent)
 assert(!buy('gallows').disabled&&!saved.active&&el('apparatusDock').hidden)
 buy('gallows').click()
 assert.equal(saved.active,'gallows')
 press('Shop');stow('gallows').click()
 assert(!machine.current&&el('apparatusDock').hidden)
 assert.deepEqual(saved,{owned:['wheel','gallows'],active:''})
 el('close').click();s.coins=1680;press('Button')
 buy('guillotine').click();buy('guillotine').click()
 press('Occupant');press('Buckle')
 assert(!belt.hidden&&wrist.hidden&&belt.attrs['aria-pressed']==='true')
 belt.click()
 assert(!machine.current.buckled&&belt.attrs['aria-pressed']==='false')
 belt.click()
 assert(machine.current.buckled&&belt.attrs['aria-pressed']==='true')
 press('Operate');advance(34)
 assert.equal(machine.current.gate,1)
 const closed=machine.current
 press('Shop');stow('guillotine').click()
 assert(!machine.loaded&&!closed.buckled&&!closed.gate&&!closed.release&&!saved.active)
 s.coins=1980
 el('shopApparatus').click()
 buy('spit').click();buy('spit').click()
 const mount=el('apparatusMount'),slider=el('hearthPower')
 assert(!el('hearthControl').hidden&&slider.value==='75')
 slider.value='35';slider.oninput();slider.onchange()
 assert.equal(s.hearthLevel,35)
 assert.equal(el('hearthPercent').textContent,'35%')
 assert(!mount.hidden&&belts.attrs['aria-pressed']==='true'&&!machine.current.axial)
 axle.click()
 assert(machine.current.axial&&belts.attrs['aria-pressed']==='false'&&axle.attrs['aria-pressed']==='true')
 press('Occupant')
 assert(mount.hidden&&!machine.current.buckled&&el('apparatusStatus').textContent==='穿轴固定')
 press('Buckle');assert(belt.hidden&&!wrist.hidden)
 wrist.click();assert(!machine.current.cuffs[1])
 press('Occupant');assert(!mount.hidden&&machine.current.axial)
 belts.click();press('Occupant');press('Buckle')
 assert(!machine.current.axial&&machine.current.buckled&&!belt.hidden)
 press('Option');press('Operate');advance(6)
 const hot=machine.current
 assert(hot.fire&&hot.drive&&hot.heat)
 slider.value='100';slider.oninput();advance(185)
 assert.equal(hot.heat,1)
 assert(heatLevels.includes(1))
 slider.value='20';slider.oninput();advance(50)
 assert.equal(hot.heat,.2)
 press('Shop');stow('spit').click()
 assert(!machine.current&&!hot.heat&&!hot.fire&&!hot.drive&&!hot.buckled&&!hot.engaged)
 assert(!saved.active&&!Object.hasOwn(saved,'axial'))
 el('close').click()
 console.log('PASS shop, wallet, purchase, dock, restraints, close, swap and storage')
}
