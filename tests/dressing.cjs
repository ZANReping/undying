// node tests/dressing.cjs
// Save boundaries, including old asymmetric footwear and rolled sleeves.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const code=['layers','wardrobe','hosiery','shoe-shapes','salon','lacquer','millinery','jewelry','dressing']
 .map(name=>fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8')).join('\n')
function check(){
 assert.equal(characterLook({lacquer:{1:{color:['#482938']}}}).lacquer[1].color,nailColors[0])
 const init=()=>{readHeadwear();readCloset();readSalon();readLacquer();readDressing()}
 s.visage=salonLook()
 s.visage.eyes[1].shape='star'
 s.styleBook=[null,s.visage,s.visage]
 s.skinTone='#F88DB4'
 s.outfit='sailor'
 s.headwear={owned:['cloud','headphones'],worn:['cloud','headphones'],mounts:{cloud:{x:2.1,y:3,roll:5}},cloudTone:2}
 s.health=187;s.coins=901;s.marks=[{i:1}]
 s.nailLoss=[1,2,7]
 init()
 assert.equal(s.characterBook.length,1)
 assert.equal(s.characterBook[0].skinTone,'#f88db4')
 assert.equal(s.characterBook[0].lipstick,null)
 assert.equal(s.lipstick,null)
 assert.equal(cleanLipstick({color:'#a53c9f',amount:0,gloss:90}),null)
 assert.equal(cleanLipstick({color:'#a53c9f',amount:-2}),null)
 for(const color of [null,['#a53c9f'],'url(a)','red','#ff0','#abcdef23'])
  assert.equal(cleanLipstick({color}),null)
 assert.deepEqual(cleanLipstick({color:'#000000',gloss:5.8,amount:110}),{color:'#000000',gloss:6,amount:100})
 assert.deepEqual(cleanLipstick({color:'#20477A',gloss:null}),{color:'#20477a',gloss:42,amount:68})
 const natural=cleanLipstick(lipstickBase)
 assert.deepEqual(cleanLipstick({...natural,shape:'natural'}),natural)
 for(const shape of ['toString','unknown',13,['full'],null])assert.deepEqual(cleanLipstick({...natural,shape}),natural)
 const cards=new Set(),keys=new Set()
 for(const shape of lipShapes){
  const look=characterLook({lipstick:{...natural,shape:shape.id}})
  assert.equal(lipProfile(look.lipstick),shape)
  assert.deepEqual(characterLook(JSON.parse(JSON.stringify(look))),look)
  assert(!lipSilhouette(shape).includes('NaN'))
  cards.add(lipSilhouette(shape));keys.add(JSON.stringify(look))
 }
 assert.equal(cards.size,8);assert.equal(keys.size,8)
 assert.equal(s.styleBook[1].eyes[1].shape,'star')
 for(const k of ['coins','marks','health','nailLoss','outfit','headwear'])assert(!Object.hasOwn(s.characterBook[0],k))
 s.footwear[0].sock='long';s.footwear[0].top=389;s.footwear[0].tightness=18
 s.footwear[1].shoe='boots'
 s.coat=readCoat({style:coatStyles[1],tone:1,cuffs:[46,23]})
 const legacy=fitToken()
 assert(legacy.includes('~')&&legacy.includes('@')&&pinValid(legacy))
 assert.deepEqual(jewelValue('bangle',{turn:360}),jewelValue('bangle'))
 assert.equal(jewelValue('haloRing',{turn:299}).turn,-61)
 for(const [name,slot] of Object.entries(jewelSlots)){
  for(const [key,d] of Object.entries(jewelStyles))if(d.kind===slot.kind){
   const v=jewelValue(key,{tone:'#4e7854',pressure:66,height:73,turn:-62})
   assert.deepEqual(cleanJewels({[name]:v})[name],v)
   s.jewels[name]=v
  }
 }
 const dressed=outfitBookKey(),copy=JSON.stringify(dressExtras())
 assert(dressed.startsWith(legacy+'|')&&validDressKey(dressed))
 s.lookbook=[legacy,dressed,legacy,'none:0|{}',dressed+'|','constructor:0',null]
 s.characterBook.push(characterLook(),null,{},{visage:null})
 init()
 assert.deepEqual(s.lookbook,[legacy,dressed])
 assert.equal(s.characterBook.length,1)
 assert.equal(outfitBookKey(),dressed)
 assert.equal(JSON.stringify(dressExtras()),copy)
 s.visage.hair[2].cut='curl'
 s.lacquer[2].finish=4
 s.skinTone='#714d31'
 s.lipstick={color:'#A53C9F',amount:41,gloss:0}
 const custom=characterLook()
 assert.deepEqual(custom.lipstick,{color:'#a53c9f',amount:41,gloss:0})
 s.characterBook.unshift(custom)
 s.lipstick.amount=2
 assert.equal(custom.lipstick.amount,41)
 s.lipstick=characterLook(custom).lipstick
 s.characterBook=JSON.parse(JSON.stringify([custom,...s.characterBook]))
 init()
 assert.equal(s.characterBook.length,2)
 assert.deepEqual(s.characterBook[0],custom)
 assert.notEqual(s.characterBook[0].lipstick,s.lipstick)
 s.coat=null;s.outfit='gym';s.footwear=barePair()
 assert(applyDressKey(legacy))
 assert.equal(fitToken(),legacy)
 assert.equal(outfitBookKey(),legacy)
 assert.deepEqual(s.headwear.worn,[])
 assert.deepEqual(s.jewels,{})
 s.headwear.dropped.cloud=[0,1,2,0,0,0,1]
 assert(applyDressKey(dressed))
 assert(!s.headwear.dropped.cloud)
 assert.equal(outfitBookKey(),dressed)
 assert.equal(JSON.stringify(dressExtras()),copy)
 assert.deepEqual(characterLook(),custom)
 Object.assign(s,characterLook(s.characterBook[1]))
 assert.equal(s.lipstick,null)
 assert.equal(outfitBookKey(),dressed)
 assert.equal(s.skinTone,'#f88db4')
 assert.equal(s.visage.hair[2].cut,'scan')
 assert.equal(s.lacquer[2].finish,0)
 assert.equal(s.coins,901);assert.equal(s.health,187);assert.deepEqual(s.nailLoss,[1,2,7])
 s.visage.eyes[0].shape='heart'
 assert.notEqual(s.characterBook[1].visage.eyes[0].shape,'heart')
 s.headwear.owned=[]
 assert(!validDressKey(dressed)&&!applyDressKey(dressed))
 s.skinTone='hsl(90 100% 10%)'
 s.jewels={thigh6:{style:'plainRing'},ring10:{style:'constructor'},ring21:{style:'haloRing',tone:'#0',pressure:85,height:112}}
 const pose=[1,2,3,0,0,0,1]
 s.floorJewels={'wrist1-cuff':{slot:'wrist1',value:{style:'cuff'},pose}}
 s.binLoads={'jewel-ring21-haloRing':pose,'jewel-wrist1-cuff':pose,hat:pose}
 s.dissolving={'p-jewel-ring21-haloRing':390,'p-jewel-wrist1-cuff':7,other:18}
 s.characterBook=[]
 init()
 assert.deepEqual(s.lookbook,[legacy])
 assert.equal(s.characterBook.length,0)
 assert.deepEqual(s.jewels,{ring21:jewelValue('haloRing',{height:100})})
 assert.deepEqual(s.binLoads,{'jewel-wrist1-cuff':pose,hat:pose})
 assert.deepEqual(s.dissolving,{'p-jewel-wrist1-cuff':7,other:18})
 assert.equal(s.skinTone,'')
 console.log('PASS independent dress books, legacy pins, ownership, 17 positions, 20 styles and character migration')
}
Function('s','assert','"use strict";const avatar=null,el=()=>({setAttribute(){}}),save=()=>{},sfx=()=>{},drawWounds=()=>{},clamp=(x,a,b)=>Math.max(a,Math.min(b,x));\n'+code+'\n('+check.toString()+')()')({},assert)
