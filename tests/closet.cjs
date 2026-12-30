// Fast save and pin migration check. No WebGL context is needed.
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const s={}
const combine=['layers','wardrobe','hosiery','shoe-shapes'].map(id=>fs.readFileSync(path.join(__dirname,'..',id+'.js'),'utf8')).join('\n')
Function('s','assert','"use strict";const el=()=>({setAttribute(){}}),save=()=>{},clamp=(x,a,b)=>Math.max(a,Math.min(b,x));\n'+combine+'\n'+`
{
 for(const invalid of [undefined,null,'D+','',false,1,[],{},'__proto__']){
  s.cup=invalid
  readCloset()
  assert.equal(s.cup,'C')
 }
 s.outfit='gym'
 const token=fitToken()
 for(const size of ['A','B','C','D','E']){
  s.cup=size
  readCloset()
  assert.equal(s.cup,size)
  assert.equal(fitToken(),token)
 }
 const library=[]
 for(const key of Object.keys(outfitFits)){
  for(let i=0;i<(key==='none'?1:swatches.length);i++){
   s.outfit=key;s.palette=i;s.lookbook=library.slice()
   readCloset()
   assert.deepEqual(s.lookbook,library)
   assert.equal(s.outfit,key);assert.equal(s.palette,i)
   const fit=dressFit(key)
   assert.equal(dressKey(fit.top,fit.bottom),key)
   assert(!fitLabel(key).includes('undefined'))
   library.unshift(fitToken())
  }
 }
 assert.equal(library.length,121)
 Object.assign(s,{outfit:'none',palette:3,lookbook:[...library,...library,4,false,{},null,'__proto__:0','constructor:1','swim:4','none:3','none:0:','gym:1.0']})
 readCloset()
 assert.equal(s.palette,0)
 assert.deepEqual(s.lookbook,library)
 for(let look of ['__proto__','toString','sailor-','-underwear','gym-gym','sailor-none-1',null,[],123]){
  s.outfit=look;s.palette=-10;readCloset()
  assert.equal(s.outfit,'sailor')
  assert.equal(s.palette,0)
 }
 s.outfit='swim';readCloset();assert.equal(s.outfit,'underwear')
 assert.deepEqual(s.footwear,barePair())
 const mark=[-67,.36,10.9,.77]
 s.footwear=readPair([{shoe:'loafers',sock:'long',wear:{long:[...Array(30).fill(mark)]}},
                      {shoe:'boots',sock:'white',wear:{white:[[1,2,-3,4],null,['1',2,3,4],[3,5,6,NaN]]}}])
 assert.equal(s.footwear[0].wear.long.length,24)
 assert.notEqual(s.footwear[0].wear.long[0],mark)
 assert.deepEqual(s.footwear[1].wear,{})
 assert.deepEqual(readPair([{sock:'__proto__',shoe:'constructor'},null]),barePair())
 s.outfit='sailor';s.palette=0
 const pin=fitToken()
 assert.equal(pin,'sailor:0:loafers.long.boots.white')
 assert(pinValid(pin))
 assert(!pinValid(pin+':extra')&&!pinValid('sailor:0:boots.long')&&!pinValid('gym:1:boots.black.boots.bogus'))
 s.lookbook=[pin,pin,'classic:2','sailor:0:invalid']
 readCloset()
 assert.deepEqual(s.lookbook,[pin,'classic:2'])
 applyPair(barePair())
 assert.equal(fitToken(),'sailor:0')
 applyPair(pairFromToken(pin.split(':')[2]))
 assert.equal(fitToken(),pin)
 assert.equal(s.footwear[0].wear.long.length,24)
 for(const shoe of Object.keys(shoeNames))for(const sock of Object.keys(sockNames)){
  applyPair([{shoe,sock},barePair()[0]])
  assert(pinValid(fitToken()))
  assert.deepEqual(pairFromToken(fitToken().split(':')[2]),[{shoe,sock,wear:{}},barePair()[0]])
 }
 const codes=new Set()
 for(const shoe of Object.keys(shoeStyles))for(const sock of Object.keys(sockTop)){
  for(let shoeTone=0;shoeTone<4;shoeTone++)for(let sockTone=0;sockTone<(sheerSock(sock)?1:4);sockTone++){
   const pair=readPair([{shoe,sock,shoeTone,sockTone,top:357+sockTone*9,thickness:22,tightness:0},
    {shoe:'boots',sock:'fishnet',shoeTone:2,top:500,thickness:120,tightness:100}])
   applyPair(pair)
   const id=fitToken()
   assert(pinValid(id)&&!codes.has(id),id)
   assert.deepEqual(pairFromToken(id.split(':')[2]),pair)
   assert(!pairLabel(pair).includes('undefined'))
   codes.add(id)
  }
 }
 assert.equal(codes.size,560)
 assert.deepEqual(readPair([{shoe:'sandals',sock:'white',shoeTone:11,sockTone:10,top:105,thickness:1000,tightness:-5}])[0],
  {shoe:'sandals',sock:'white',shoeTone:3,top:343,thickness:120,tightness:0,wear:{}})
 s.lookbook=[...codes,pin,'sailor:0:boots.white.boots.white~f~f','sailor:0:boots.white.boots.white~0_0_0_0_0~1']
 readCloset()
 assert.deepEqual(s.lookbook,[...codes,pin])
 console.log('OK 121 legacy IDs, 560 shoe/sock palette pairings, asymmetric pins and bounded wear')
 const premium=Object.keys(garmentCatalog)
 assert.equal(premium.length,12)
 const layered=layerKey('storm','denim','blush','petal')
 Object.assign(s,{outfit:layered,ownedGarments:['storm',false,'__proto__','storm',[],5,'classic'],lookbook:[layered+':1',pin]})
 readCloset()
 assert.deepEqual(s.ownedGarments,['storm'])
 assert.equal(s.outfit,'sailor')
 assert.deepEqual(s.lookbook,[pin])
 s.ownedGarments=premium
 const combos=new Set()
 for(const a of layerSlots.outerTop)for(const b of layerSlots.outerBottom)
 for(const c of layerSlots.innerTop)for(const d of layerSlots.innerBottom){
  const id=layerKey(a,b,c,d)
  assert(!combos.has(id));combos.add(id)
  assert(fitOwned(id))
  assert.deepEqual(garmentRows.map(([layer])=>dressFit(id)[layer]),[a,b,c,d])
  const fit=dressFit(id)
  assert.equal(fit.visibleBottom,b!=='none'?b:c==='tank'?'tank':d)
  assert.equal(fit.layers[3],garmentCodes[c==='tank'?'none':d])
  assert(!fitLabel(id).includes('undefined'))
  for(const [layer,,slot] of garmentRows){
   const k=dressFit(id)[layer]
   if(k!=='none')assert(pieceIcons[slot][k],slot+' / '+k)
  }
  for(let n=0;n<(id==='none'?1:swatches.length);n++){
   s.outfit=id;s.palette=n
   assert(pinValid(fitToken()))
  }
 }
 assert.equal(combos.size,1200)
 assert.deepEqual(new Set(Object.getOwnPropertyNames(outfitFits)),combos)
 Object.assign(s,{outfit:layered,lookbook:[layered+':1',pin]})
 readCloset()
 assert.equal(s.outfit,layered)
 assert.deepEqual(s.lookbook,[layered+':1',pin])
 const covered=layerKey('none','none','tank','lemon')
 Object.assign(s,{outfit:covered,lookbook:[covered+':0']})
 readCloset()
 assert.equal(s.outfit,covered)
 assert.equal(dressFit(s.outfit).visibleBottom,'tank')
 assert.equal(dressFit(s.outfit).innerBottom,'lemon')
 assert.deepEqual(s.lookbook,[covered+':0'])
 assert.deepEqual(dressFit(covered).layers,dressFit(layerKey('none','none','tank')).layers)
 const fitted=s.outfit
 for(const style of coatStyles)for(let tone=0;tone<3;tone++)for(const open of [true,false])for(const hood of [true,false]){
  s.coat=readCoat({style,tone,open,hood})
  const copy={...s.coat},key=fitToken()
  assert(pinValid(key))
  assert(!pinValid(key+'@0000'))
  s.coat=null
  applyPinnedLook(key)
  assert.deepEqual(s.coat,copy)
  assert.equal(s.outfit,fitted)
  assert.equal(fitToken(),key)
  assert(!key.split('@')[1].includes('~'),'legacy pin changed')
  const long=readCoat({style,tone,open,hood,cuffs:[7,100]})
  s.coat=long
  const sleeves=fitToken()
  assert.equal(sleeves,key+'~7-100')
  assert(pinValid(sleeves)&&!pinValid(key+'~01-2')&&!pinValid(key+'~0-101')&&!pinValid(key+'~0-0'))
  applyPinnedLook(key)
  assert.deepEqual(s.coat.cuffs,[0,0])
  applyPinnedLook(sleeves)
  assert.deepEqual(s.coat,long)
  const partial=readCoat({style,tone,hood,cuffs:[-100,-70],zip:46})
  s.coat=partial
  const tucked=fitToken()
  assert.equal(fitToken(false),key.split('@')[0])
  assert.equal(tucked.split('~').at(-1),'-100--70'+(style==='knit'?'':'z46'))
  assert(pinValid(tucked))
  assert(!pinValid(tucked+'z1'))
  for(const extra of ['~-101-0','~0--102','~-01-0','~0--0','z00','z101','z0','z100','z01','~1-2z45z2']){
   assert(!pinValid(key+extra),'malformed coat '+key+extra)
  }
  s.coat=null;applyPinnedLook(tucked)
  assert.deepEqual(s.coat,partial)
 }
 assert.deepEqual(readCoat({style:'bear',sleeve:100}).cuffs,[100,100])
 assert.deepEqual(readCoat({style:'bear',cuffs:[NaN,120]}).cuffs,[0,100])
 assert.deepEqual(readCoat({style:'shell',zip:100,cuffs:[-105,0]}),readCoat({style:'shell',open:true,cuffs:[-100,0]}))
 assert.equal(coatOpening(readCoat({style:'bear',zip:48})),.48)
 assert.equal(coatOpening(readCoat({style:'knit',zip:48})),0)
 assert.equal(readCoat({style:'__proto__'}),null)
 applyPinnedLook(covered+':0');assert.equal(s.coat,null)
 console.log('OK all 1200 layered IDs, dyes, thumbnails, suit coverage, ownership and mixed old + new pins')

}
`)(s,assert)
