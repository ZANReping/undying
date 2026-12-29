// node tests/continuity.cjs --designs
// Run the production selector and pin loader. Stub only game/DOM hooks.
{
 let saves=0
 Object.assign(globalThis,{drawWounds(){},save(){saves++},sfx(){}})
 wardrobeTitle=()=>{}
 const copy=o=>JSON.parse(JSON.stringify(o))
 const owned=Object.keys(garmentCatalog)
 Object.assign(s,{ownedGarments:owned,outfit:'sailor',palette:0})
 readCloset()
 let count=0
 for(const [slot,ids] of Object.entries(layerSlots)){
  assert.deepEqual(Object.keys(designRack[slot]),ids.filter(id=>id!=='none'))
  for(const id of ids){
   if(id==='none')continue
   count++
   const key=layerKey(...garmentRows.map(([k])=>k===slot?id:'none'))
   wearLayer(key)
   const fit=dressFit(key),upper=slot.endsWith('Top'),token=slot+'.'+id
   const tones=designRack[slot][id]
   assert.equal(tones.length,4)
   assert.equal(new Set(tones.map(t=>t[0])).size,4)
   for(const n of [1,2,3,0,2]){
    const expected={...s.designs}
    if(n)expected[token]=n
    else delete expected[token]
    setDesign(fit,slot,n)
    assert.deepEqual(s.designs,expected)
    assert.equal(cutNumber(fit,upper),n)
    assert.equal(cutNumber(fit,!upper),id==='tank'?n:0)
    assert.equal(designCaption(fit,designSet()),n?tones[n][0]:'')
    assert(tones[n].slice(1).every(c=>/^#[a-f0-9]{6}$/.test(c)))
    assert(pinValid(fitToken()))
   }
  }
 }
 assert.equal(count,20)
 assert.equal(Object.keys(s.designs).length,count)
 assert.deepEqual(readDesigns(copy(s.designs)),s.designs)
 // Every combination also includes the many non-enumerable premium fits.
 const fits=Object.getOwnPropertyNames(outfitFits)
 for(const key of fits){
  wearLayer(key)
  const fit=dressFit(key)
  const digits=garmentRows.map(([layer])=>fit[layer]==='none'?0:2).join('')
  assert.equal(designSet(),digits)
  assert(pinValid(fitToken()))
  assert.equal(patternTag(fit),(fit.visibleTop==='none'?0:2)+(fit.visibleBottom==='none'?0:16))
 }
 assert.equal(fits.length,1200)
 // A legacy save/pin remains byte compatible until the first edit.
 // Editing an incoming garment must not re-colour its remembered cut.
 for(let dye=1;dye<=4;dye++){
  const tint=3+dye
  Object.assign(s,{palette:dye,outfit:'classic-gym',designs:{'outerTop.gym':2}})
  readCloset()
  assert.equal(fitToken(),'classic-gym:'+dye)
  const preview=splitPalette({...s.designs})
  assert.equal(designSet('gym',preview),'2'+tint+'00')
  assert.equal(fitToken(),'classic-gym:'+dye)
  assert.equal(s.palette,dye)
  setDesign(dressFit(s.outfit),'outerTop',3)
  assert.equal(s.palette,0)
  assert.equal(designSet(),'3'+tint+'00')
  assert.equal(designTone('outerBottom','gym',tint),swatches[dye])
  assert.equal(cutNumber(dressFit(s.outfit),false),0)
  assert.equal(designId('outerTop','gym'),2)
  const mixed=fitToken()
  applyPinnedLook('classic-gym:'+dye)
  assert.equal(fitToken(),'classic-gym:'+dye)
  wearLayer('gym')
  assert.equal(designSet(),'2'+tint+'00')
  assert.equal(designId('outerTop','classic'),tint)
  assert.equal(designId('outerTop','gym'),2)
  applyPinnedLook(mixed)
  assert.equal(fitToken(),mixed)
 }
 // An obscured garment stays in the pin, but cannot change visible geometry.
 const full='tee.denim.tank.petal'
 wearLayer(full)
 selectDesigns(dressFit(full),'1231',s.designs)
 assert.equal(patternTag(dressFit(full)),17)
 assert.equal(patternTag(dressFit('none.none.tank.petal')),27)
 setDesign(dressFit(full),'innerBottom',2)
 assert.equal(designSet(),'1232')
 assert.equal(patternTag(dressFit('none.none.tank.petal')),27)
 assert.equal(patternTag(dressFit('none.none.none.petal')),16)
 const other=designId('outerTop','gym')
 // Pin style, not transient wear or the position of a rolled sock.
 const shoes=Object.keys(shoeNames),socks=Object.keys(sockNames)
 const pins=[]
 for(let i=0;i<shoes.length*socks.length;i++){
  const shoe=shoes[i%shoes.length],sock=socks[Math.floor(i/shoes.length)]
  s.footwear=readPair([
   {shoe,sock,shoeTone:3,sockTone:1,top:429,thickness:69,tightness:0,lace:3,stack:85,folds:8},
   {shoe:'maryjanes',shoeTone:1,sock:'slouch',sockTone:3,top:460,folds:9,stack:16}
  ])
  s.tights=i%5
  const key=fitToken(),styles=copy(s.footwear),before=saves
  assert(pinValid(key),key)
  pins.push(key)
  s.footwear=barePair()
  s.footwear[0].peel=.23
  const wear=s.footwear[1].wear={slouch:[[-32,1,22,0]]}
  s.tights=0
  setDesign(dressFit(full),'outerBottom',0)
  applyPinnedLook(key)
  assert.equal(saves,before+1)
  assert.equal(fitToken(),key)
  assert.equal(s.tights,i%5)
  assert.equal(s.footwear[1].wear,wear)
  assert.equal(s.footwear[0].peel,undefined)
  assert.deepEqual(s.footwear.map(footStyle),styles.map(footStyle))
  assert.equal(designId('outerTop','gym'),other)
 }
 // Legacy presets, malformed records and duplicate save entries.
 const legacy=['gym:3','none:0','classic:1:boots.black.sneakers.long','sailor:0t4']
 const invalid=['','sailor','sailor:v0000','sailor:v0010','sailor:v1008','gym:5','sailor:2t0','gym:3t5',
  'none:2','none:v2222','constructor:1','gym:2:__proto__.none.none.none','gym:1:','gym:3:x:y',
  'x'.repeat(161),['gym:3'],{name:'gym'},null,15]
 for(const token of invalid)assert(!pinValid(token),String(token))
 Object.assign(s,{outfit:'swim',palette:50,tights:'1',designs:{'outerTop.classic':3,'outerTop.gym':.5,
  'outerBottom.gym':'3','outerTop.sailor':8,'innerTop.none':1,'wrong.tank':2},
  ownedGarments:[...owned,...owned,'unknown',[],{}],lookbook:copy([...pins,...legacy,...pins,...invalid])})
 readCloset()
 assert.deepEqual(s.ownedGarments,owned)
 assert.deepEqual(s.designs,{'outerTop.classic':3})
 assert.equal(s.outfit,'underwear')
 assert.equal(s.palette,0)
 assert.equal(s.tights,0)
 assert.deepEqual(s.lookbook,[...pins,...legacy])
 for(const key of s.lookbook){
  applyPinnedLook(key)
  assert.equal(fitToken(),key)
 }
 s.ownedGarments=null;s.outfit=full
 readCloset()
 assert.deepEqual(s.lookbook,legacy)
 assert.equal(s.outfit,'sailor')
 const previous=fitToken()
 applyPinnedLook(pins[0])
 assert.equal(fitToken(),previous)
 const inherited=Object.create({'outerTop.classic':3})
 const array=Object.assign([1,2,3],{'outerTop.classic':1})
 for(const book of [null,undefined,1,true,'old',array,inherited])assert.deepEqual(readDesigns(book),{})
 console.log('OK',count,'individual garments, 4 cuts each,',fits.length,'fits,',pins.length,'footwear pins, tights, legacy dyes and malformed saves')
}
