// The four quick presets retain their old IDs and single-tap behaviour.
// One key identifies the four selected layers, independent of the dye.
const looks={
 sailor:{short:'水手',preview:'assets/sailor.webp',label:'水手服'},
 classic:{short:'日常',preview:'assets/classic.webp',label:'日常套装'},
 gym:{short:'体操',preview:'assets/gym.webp',label:'体操服'},
 underwear:{short:'轻织',preview:'assets/underwear.webp',label:'轻织内衣'}
}
const pieces={
 top:{sailor:'水手领',classic:'衬衫',gym:'运动衫',underwear:'轻织',none:'脱下'},
 bottom:{sailor:'百褶裙',classic:'日常裤',gym:'运动裤',underwear:'轻织',none:'脱下'}
}
const swatches=[
 ['原色','#b75750','#e7dccc','#484e6b'],['雾蓝','#567bc0','#d8e9ff','#292f54'],
 ['莓红','#bf546d','#ffe4cf','#592233'],['松绿','#449b90','#ddf5df','#113a42'],
 ['藤紫','#9677bf','#f2deff','#382850']
]
function paletteId(n){return Number.isInteger(n)&&n>=0&&n<swatches.length?n:0}
// A premium id is unique across all four racks. The free ids are the
// original four sets and their component parts.
const garmentCatalog={
 tunic:['云白长衫',480,'长衫'],storm:['暮灰水手衫',620,'灰水手'],ribbon:['杏粉衬衫',560,'杏粉衫'],tee:['蓝边白T',320,'蓝边T'],
 indigo:['靛蓝百褶短裙',420,'靛蓝短裙'],denim:['斜口牛仔热裤',480,'牛仔热裤'],
 tank:['深海连体衣',460,'连体衣'],blush:['樱粉蕾丝',380,'樱粉'],sun:['柠黄三角泳衣',320,'柠黄泳衣'],
 biker:['柔弹安全裤',260,'安全裤'],petal:['粉结短裤',240,'粉结'],lemon:['柠黄泳裤',240,'柠黄泳裤']
}
const garmentRows=[
 ['outerTop','tops','top','外衣','上身'],['outerBottom','bottoms','bottom','外衣','下身'],
 ['innerTop','innerTops','top','内衣','上身'],['innerBottom','innerBottoms','bottom','内衣','下身']
]
// Each rack remembers its own pattern, including a covered underlayer.
// Identical names in two racks (e.g. classic) are different pieces.
// Entries give fabric, binding and contrast yarn in sRGB.
const designRack={
 outerTop:{
  sailor:['水手领 e0d8d9 414262 b3413d','领章款 ece5cc 284c46 b99853','双镶边 455479 dbe8ee eab050','星徽款 704157 f9dec8 332a44'],
  classic:['尖领款 eee1ca 424263 963a43','口袋衫 e7eced 4d6d8d 9c4645','细条纹 86aac2 fff5e9 243651','马甲领 3b3d52 ece5ce b69367'],
  gym:['号码衫 f7eee5 be4048 462d45','双肩线 2c4a6a f4e1ba b36345','拼接衫 d0e0ca 2e5b58 e9984a','撞色袖 f0d69a 61465f fbf0d3'],
  tunic:['长翻领 e1e6f7 fff9ef c78684','工装袋 becdc9 417769 d79f61','竖纹衫 e5dbc4 99675a 474754','围领款 b5c0dd 4d557e f5dda1'],
  storm:['海军领 484854 252831 99193f','徽章款 d6d1ba 654544 ac7339','袖章款 315060 cedbd4 a64e49','舰桥款 242e4c 788ab1 e4c771'],
  ribbon:['收褶袖 f8cabc f6dfcf c27786','贴袋款 c4ded6 f5edde 347973','灯笼袖 d0bfdc faf0df 69477c','荷叶边 f8e1d6 9c4255 c98d62'],
  tee:['蓝边T f5f5f2 335897 c3deea','口袋T e6ad69 783f35 f9ead6','海魂衫 f8efda 263958 b84a42','棒球衫 ccc5bb 42524c 8e382d']
 },
 outerBottom:{
  sailor:['原褶裙 d9cdca 464868 eee4df','单边章 395953 e9d59c be8b47','双滚边 36456a d5e2dd a87145','格纹裙 633e51 f2cfae 333445'],
  classic:['西装裤 444360 d7bc97 292632','斜袋裤 c4ab86 5f493c f6e9c8','细条纹 3c4757 a2acb2 e2c58b','工装裤 58645b 292f32 d59b64'],
  gym:['速干裤 b33945 f3dec7 752939','宽边款 264665 e8d9ad ac5337','侧拼款 29524f ebecd6 e18c42','跑步款 594361 eace8b f9eaca'],
  indigo:['靛蓝褶 515a84 bbbfce 343654','学院款 884452 f6d6ad 4c283a','拼褶款 436471 eee1b9 27495a','格纹款 46405b b99eb6 e4d3b5'],
  denim:['水洗蓝 6585a4 94b5cd cfab77','贴袋款 384966 8191ae dda568','原色布 293449 495e75 c08b56','宽卷边 9ebcc5 f2e0c4 536276']
 },
 innerTop:{
  underwear:['轻织款 275963 e3e4c8 c99d52','拼片款 673e5d f0dad4 954f72','交叉边 334e78 b2b9dc fbf0d3','双扣款 d7baaa 784355 644752'],
  tank:['竞泳款 444971 a3acca d4dcea','泳队章 375e62 f1ce69 e2e6d0','斜拼款 243459 e5ded3 cb503e','赛道款 6f3647 edcdbb 3d2638'],
  blush:['花边款 ecb4c2 ffe8da c67d7f','绣片款 d0d8cf 3f685b ac9255','波纹款 ae99c3 faf1d7 6b456a','缎带款 8b4455 e8c4a0 d18c73'],
  sun:['柠黄款 f7db46 f4cb38 e9af36','浪花款 5fa5a6 f8e7ca 376677','斜拼款 cd694d f0ca8c 814347','双色扣 384d7b e4edee bb505f']
 },
 innerBottom:{
  underwear:['轻织款 275963 e3e4c8 c99d52','拼片款 673e5d f0dad4 954f72','交叉边 334e78 b2b9dc fbf0d3','双扣款 d7baaa 784355 644752'],
  biker:['安全裤 494854 cfc8c5 28262e','侧袋款 394247 c9b9aa a69272','双侧线 42455d e9d1c4 7f91ad','罗纹款 7d5761 f4c7b1 623c52'],
  petal:['粉结款 ecb4c2 ffe8da c67d7f','绣片款 d0d8cf 3f685b ac9255','波纹款 ae99c3 faf1d7 6b456a','缎带款 8b4455 e8c4a0 d18c73'],
  lemon:['柠黄款 f7db46 f4cb38 e9af36','浪花款 5fa5a6 f8e7ca 376677','斜拼款 cd694d f0ca8c 814347','双色扣 384d7b e4edee bb505f']
 }
}
for(const rack of Object.values(designRack))for(const id in rack){
 rack[id]=rack[id].map(line=>{
  const [name,a,b,c]=line.split(' ')
  return [name,'#'+a,'#'+b,'#'+c]
 })
}
function designId(layer,id,book=s.designs){
 if(!id||id==='none')return 0
 const k=book?.[layer+'.'+id]
 return Number.isInteger(k)&&k>=1&&k<=7?k:0
}
function pieceDesign(fit,upper){
 const slot=upper?(fit.outerTop!=='none'?'outerTop':'innerTop'):
  fit.outerBottom!=='none'?'outerBottom':fit.innerTop==='tank'?'innerTop':'innerBottom'
 return designId(slot,fit[slot])
}
function patternTag(fit){
 return pieceDesign(fit,true)+8*pieceDesign(fit,false)
}
function cutNumber(fit,upper){
 const n=pieceDesign(fit,upper)
 return n<4?n:0
}
function designSet(key=s.outfit,book=s.designs){
 const look=dressFit(key)
 return garmentRows.map(([layer])=>designId(layer,look[layer],book)).join('')
}
function selectDesigns(look,code,book){
 for(let j=0;j<garmentRows.length;j++){
  const layer=garmentRows[j][0],id=look[layer]
  if(id==='none')continue
  const key=layer+'.'+id
  if(code[j]>'0')book[key]=+code[j]
  else delete book[key]
 }
}
function designTone(layer,id,k){
 return k>=4?swatches[k-3]:designRack[layer][id][k]
}
function designCaption(fit,code){
 const tags=[]
 for(const [i,[layer]] of garmentRows.entries()){
  const id=fit[layer]
  if(id==='none'||code[i]==='0')continue
  tags.push(designTone(layer,id,+code[i])[0])
 }
 return tags.join(' · ')
}
function designToken(){
 const tag=designSet()
 return (tag==='0000'?String(s.palette||0):'v'+tag)+(s.tights?'t'+s.tights:'')
}
function garmentOwned(id){
 return !Object.hasOwn(garmentCatalog,id)||typeof trial!=='undefined'&&trial||s.ownedGarments?.includes(id)
}
function fitOwned(key){
 return Object.hasOwn(outfitFits,key)&&garmentRows.every(([layer])=>garmentOwned(outfitFits[key][layer]))
}
function fitLabel(key){
 if(looks[key])return looks[key].label
 if(key==='none')return '人偶素体'
 const fit=dressFit(key)
 const names=[]
 for(const [layer,,slot,,part] of garmentRows){
  const id=fit[layer]
  if(id!=='none'){
   const name=garmentCatalog[id]?.[0]||(id==='underwear'?'轻织'+part:pieces[slot][id])
   names.push(layer==='innerBottom'&&fit.innerTop==='tank'?name+'（已覆盖）':name)
  }
 }
 return names.join(' / ')
}
// Ordered by rig id (5 right, 6 left). Each physical sock has its own
// wear map. Reserving a look in the book saves the styles, never wear.
// A single seamless pair is independent of the left/right shoe and sock.
const tightsCuts=[
 ['炭灰细针','#333541','#464451','#262531'],['奶油罗纹','#edddc6','#fff7e9','#ac977c'],
 ['藏蓝菱格','#293458','#647aa6','#b1b6d2'],['栗红绞花','#632c3c','#974d5c','#dc8c80']
]
function tightsLabel(k=s.tights){return k?tightsCuts[k-1][0]+'连裤袜':''}
const shoeNames={loafers:'乐福鞋',sneakers:'运动鞋',boots:'长靴',sandals:'凉鞋',slippers:'拖鞋',maryjanes:'玛丽珍鞋',heels:'高跟鞋',none:'脱下'}
const sockGroups={long:'长袜',short:'短袜',silk:'丝袜',slouch:'泡泡袜',liner:'隐形袜',none:'脱下'}
const silkKinds=['white','black','nude','fishnet']
const sockNames={long:'长袜',short:'短袜',black:'黑丝',white:'白丝',nude:'肉丝',fishnet:'渔网',slouch:'泡泡袜',liner:'隐形袜',none:'脱下'}
const shoePairs=[
 ['loafers','long','学院'],['sneakers','short','轻跑'],
 ['boots','black','夜行'],['sandals','white','晴日']
]
const sockTop={long:401,short:489,black:349,white:349,nude:349,fishnet:349,slouch:436,liner:525}
const laceStyles=['素面','蔷薇','鸢尾','藤叶','几何花']
function sheerSock(key){return silkKinds.includes(key)}
function sockGroup(key){return sheerSock(key)?'silk':key}
function footStyle(piece={}){
 const {shoe,sock}=piece
 const number=(v,min,max,d)=>Number.isFinite(v)?clamp(Math.round(v),min,max):d
 const silk=sheerSock(sock),puff=sock==='slouch',adjustable=silk||sock==='long'
 const shoeTone=shoe==='none'?0:number(piece.shoeTone,0,3,0)
 const sockTone=silk||sock==='none'?0:number(piece.sockTone,0,3,0)
 const start=sock==='short'?[489,494,484,498][sockTone]:sockTop[sock]??401
 return {shoeTone,sockTone,top:puff?number(piece.top,343,463,start):adjustable?number(piece.top,343,500,start):start,
  folds:puff?number(piece.folds,2,9,5):5,stack:puff?number(piece.stack,0,100,50):50,
  lace:silk&&sock!=='fishnet'?number(piece.lace,0,4,0):0,thickness:silk?number(piece.thickness,8,120,40):40,
  tightness:adjustable?number(piece.tightness,0,100,50):50}
}
// Save only differences. Existing wardrobe pins and bare pairs retain their IDs.
const wearFields=['shoeTone','sockTone','top','thickness','tightness','lace','folds','stack']
function setFootStyle(piece,raw){
 const saved=footStyle(raw),base=footStyle({shoe:piece.shoe,sock:piece.sock})
 for(const field of wearFields){
  if(base[field]===saved[field])delete piece[field]
  else piece[field]=saved[field]
 }
}
function styleSuffix(piece){
 const values=footStyle(piece),base=footStyle({shoe:piece.shoe,sock:piece.sock})
 if(!wearFields.some(k=>values[k]!==base[k]))return ''
 return wearFields.slice(0,values.folds!==5||values.stack!==50?8:values.lace?6:5).map(k=>values[k].toString(36)).join('_')
}
function barePair(){return [{shoe:'none',sock:'none',wear:{}},{shoe:'none',sock:'none',wear:{}}]}
function shoeChoice(cat,key){
 return typeof key==='string'&&Object.hasOwn(cat,key)?key:'none'
}
function readPair(data){
 const pair=barePair()
 for(const [i,piece] of pair.entries()){
  const input=data?.[i]
  if(!input)continue
  piece.shoe=shoeChoice(shoeNames,input.shoe)
  piece.sock=shoeChoice(sockNames,input.sock)
  if(Array.isArray(input.bands)&&piece.sock!=='none'){
   const bands=input.bands.slice(-40).filter(r=>Array.isArray(r)&&r.length===4&&
    Object.hasOwn(sockTop,r[0])&&r.slice(1).every(Number.isFinite)&&
    r[1]>=0&&r[1]<r[2]&&r[2]<=610&&Math.abs(r[3])<=1)
   if(bands.length)piece.bands=bands.map(r=>r.slice())
  }
  setFootStyle(piece,{...input,shoe:piece.shoe,sock:piece.sock})
  if(piece.sock!=='none'&&Number.isFinite(input.peel)&&input.peel>0)piece.peel=clamp(input.peel,0,.998)
  for(const key of Object.keys(sockTop)){
   const list=input.wear?.[key]
   if(!Array.isArray(list))continue
   const tears=list.slice(0,24).filter(t=>Array.isArray(t)&&t.length===4&&t.every(Number.isFinite)&&
    t[0]>=(key==='long'||key==='slouch'||sheerSock(key)?343:key==='short'?484:sockTop[key])-520&&t[0]<=79&&Math.abs(t[1])<7&&t[2]>=1&&t[2]<=24&&Math.abs(t[3])<7)
   if(tears.length)piece.wear[key]=tears.map(t=>t.slice())
  }
 }
 return pair
}
function pairCode(pair=s.footwear){
 if(!pair||pair.every(p=>p.shoe==='none'&&p.sock==='none'))return ''
 const settings=pair.map(styleSuffix)
 return ':'+pair.map(p=>p.shoe+'.'+p.sock).join('.')+(settings.some(Boolean)?'~'+settings.join('~'):'')
}
function pairFromToken(token){
 const [names,...codes]=(token||'').split('~')
 const vals=names.split('.'),out=barePair()
 if(vals.length===4)for(let i=0;i<2;i++){
  out[i].shoe=shoeChoice(shoeNames,vals[i*2])
  out[i].sock=shoeChoice(sockNames,vals[i*2+1])
  if(codes[i]){
   const values=codes[i].split('_').map(v=>parseInt(v,36))
   setFootStyle(out[i],{...out[i],...Object.fromEntries(wearFields.map((k,n)=>[k,values[n]]))})
  }
 }
 return out
}
function pairLabel(pair=s.footwear,details=false){
 if(!pairCode(pair))return ''
 const names=pair.map(piece=>{
  const {shoe,sock}=piece,{shoeTone,sockTone,thickness}=footStyle(piece)
  const shoeLabel=shoe==='none'?'':shoe==='slippers'?shoeStyles[shoe][shoeTone][0]:(shoeTone?shoeStyles[shoe][shoeTone][0]:'')+shoeNames[shoe]
  const sockLabel=sock==='none'?'':(sockTone?sockStyles[sock][sockTone][0]:'')+sockNames[sock]+(sheerSock(sock)?' '+thickness+'D'+(piece.lace?' '+laceStyles[piece.lace]:''):'')
  const fit=footStyle(piece)
  const extra=details&&sock==='slouch'?' · '+fit.folds+' 层 · 堆叠位置 '+fit.stack+'%':details&&(sock==='long'||sheerSock(sock))?' · 袜长 '+Math.round((500-fit.top)*100/157)+'% · 勒肉度 '+fit.tightness+'%':''
  return ([shoeLabel,sockLabel].filter(Boolean).join(' · ')||'未穿')+extra
 })
 return names[0]===names[1]?names[0]:'右 '+names[0]+' / 左 '+names[1]
}
function applyPair(pair){
 for(let i=0;i<2;i++){
  s.footwear[i].shoe=pair[i].shoe
  s.footwear[i].sock=pair[i].sock
  setFootStyle(s.footwear[i],pair[i])
  delete s.footwear[i].peel
 }
}
// This slot sits over the four existing fabric layers. Old books keep
// their exact keys. The optional suffix also records the front and hood.
const coatRack={
 knit:{name:'蝴蝶结开衫',front:'纽扣',detail:'绞花针织 · 落肩灯笼袖',tones:[
  ['奶油白','#f6eed9','#ede0ca','#e696a1','#9ac4dc'],
  ['樱桃粉','#db96a4','#f0bdc0','#932e50','#ffefc4'],
  ['月光蓝','#7e97bb','#abbed7','#eddcd2','#e3ae84']]},
 bear:{name:'熊耳绒外套',front:'拉链',detail:'羊羔绒 · 立体熊耳帽',tones:[
  ['香草白','#f6e8d7','#ebd5bc','#cf927d','#9a7356'],
  ['太妃糖','#ad7957','#e4bd90','#603d37','#fad7af'],
  ['雾藕紫','#b0a1be','#ecdced','#896287','#dcdafe']]},
 shell:{name:'拼色冲锋衣',front:'拉链',detail:'防风布 · 插肩袖与斜袋',tones:[
  ['黑白','#eff2ed','#1f2634','#141c27','#9ba8b5'],
  ['松石','#c4ded9','#245051','#132d35','#e8b87c'],
  ['暮橙','#e99966','#333344','#232335','#ffda85']]}
}
const coatStyles=Object.keys(coatRack)
// Sleeve travel is signed. Zero is the old wrist fit, -70 the elbow,
// -100 the upper arm and +100 the fingertips. Only intermediate zip
// positions need an extra field, so existing lookbook keys round-trip.
function coatOpening(item){
 return item?.open?1:(item?.zip||0)*.01
}
function coatSleeveLabel(n){
 return n===100?'盖过指尖':n>0?'加长 '+n+'%':n===0?'及腕':n<=-96?'上臂':n<=-76?'肘上':n<=-65?'手肘':'上推 '+(-n)+'%'
}
function readCoat(data){
 if(!data||!coatStyles.includes(data.style))return null
 const {style,tone}=data
 const cuff=i=>{
  const v=Array.isArray(data.cuffs)?data.cuffs[i]:data.sleeve
  return Number.isFinite(v)?Math.round(clamp(v,-100,100))||0:0
 }
 const zip=style!=='knit'&&Number.isFinite(data.zip)?Math.round(clamp(data.zip,0,100)):0
 const open=data.open===true||zip===100
 return {style,tone:Number.isInteger(tone)&&tone>=0&&tone<3?tone:0,open,...(!open&&zip?{zip}:{}),
  hood:style!=='knit'&&data.hood!==false,cuffs:[cuff(0),cuff(1)]}
}
function coatCode(item=s.coat){
 if(!item)return ''
 const base='@'+coatStyles.indexOf(item.style)+item.tone+Number(item.open)+Number(item.hood)
 // Preserve the four-digit code used by existing outfit saves.
 const [r,l]=item.cuffs||[0,0]
 return base+(r||l?'~'+r+'-'+l:'')+(item.zip?'z'+item.zip:'')
}
function coatRecord(token){
 const parts=token&&/^[0-2][0-2][01][01](?:~(-?\d{1,3})-(-?\d{1,3}))?(?:z([1-9]\d?))?$/.exec(token)
 if(!parts||Math.abs(+parts[1])>100||Math.abs(+parts[2])>100)return null
 return readCoat({style:coatStyles[token[0]],tone:+token[1],open:token[2]==='1',hood:token[3]==='1',
  cuffs:[Number(parts[1]),Number(parts[2])],zip:Number(parts[3])})
}
function coatLabel(item=s.coat,full=false){
 if(!item)return ''
 const rack=coatRack[item.style]
 return rack.tones[item.tone][0]+rack.name+(full?(item.open?' · 敞开':item.zip?' · 拉开 '+item.zip+'%':' · 合拢')+(item.style==='knit'?'':item.hood?' · 戴帽':' · 落帽'):'')
}
function pinValid(value){
 if(typeof value!=='string'||value.length>160)return false
 const [base,coat]=value.split('@'),[look,pattern,pair]=base.split(':')
 if(!/^([0-4]|v[0-7]{4})(t[1-4])?$/.test(pattern))return false
 const [tone,stockings]=pattern.split('t')
 if(!fitOwned(look))return false
 let color=String(look==='none'?0:paletteId(+tone))
 if(/^v[0-7]{4}$/.test(tone)){
  const book={}
  selectDesigns(dressFit(look),tone.slice(1),book)
  const digits=designSet(look,book)
  if(digits==='0000')return false
  color='v'+digits
 }
 return value===look+':'+color+(stockings?'t'+stockings:'')+pairCode(pairFromToken(pair))+coatCode(coatRecord(coat))
}
function fitToken(withCoat=true){return s.outfit+':'+designToken()+pairCode()+(withCoat?coatCode():'')}
function applyPinnedLook(key){
 if(!pinValid(key))return
 const [base,coat]=key.split('@'),[name,pattern,shod]=base.split(':'),[hue,hosiery]=pattern.split('t')
 s.coat=coatRecord(coat)
 applyPair(pairFromToken(shod))
 s.tights=+hosiery||0
 s.designs??={}
 selectDesigns(dressFit(name),hue[0]==='v'?hue.slice(1):'0000',s.designs)
 const dye=hue[0]==='v'?0:+hue
 // A pin can change only the knit, footwear or cut of an existing
 // outfit. That still needs persistence when wearOutfit is a no-op.
 if(s.outfit===name&&s.palette===dye){wardrobeTitle();save()}
 else wearOutfit(name,dye)
}
function readDesigns(raw){
 const book={}
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return book
 for(const [layer,pieces] of Object.entries(designRack))for(const name of Object.keys(pieces)){
  if(!Object.hasOwn(raw,layer+'.'+name))continue
  const number=designId(layer,name,raw)
  if(number)book[layer+'.'+name]=number
 }
 return book
}
function fittingTitle(){
 const detail=designCaption(dressFit(s.outfit),designSet())||(s.palette?swatches[s.palette][0]:'')
 return (s.coat?coatLabel()+' · ':'')+fitLabel(s.outfit)+(detail?' · '+detail:'')
}
function splitPalette(book=s.designs??={}){
 if(s.palette){
  // Only the previously dressed pieces inherit a legacy tint. A new
  // piece may already have an independent cut stored in its own slot.
  selectDesigns(dressFit(s.outfit),String(3+s.palette).repeat(4),book)
  if(book===s.designs)s.palette=0
 }
 return book
}
function wearLayer(key){
 if(key===s.outfit||!fitOwned(key))return
 splitPalette()
 wearOutfit(key)
}
function setDesign(look,layer,number){
 splitPalette()
 const id=layer+'.'+look[layer]
 if(number)s.designs[id]=number
 else delete s.designs[id]
}
function readCloset(){
 s.cup=cupSize()
 const owned=Array.isArray(s.ownedGarments)?s.ownedGarments:[]
 s.ownedGarments=[...new Set(owned.filter(id=>typeof id==='string'&&Object.hasOwn(garmentCatalog,id)))]
 if(s.outfit==='swim')s.outfit='underwear'
 if(typeof s.outfit!=='string'||!fitOwned(s.outfit))s.outfit='sailor'
 s.palette=s.outfit==='none'?0:paletteId(s.palette)
 s.designs=readDesigns(s.designs)
 s.tights=paletteId(s.tights)
 s.footwear=readPair(s.footwear)
 s.coat=readCoat(s.coat)
 const pins=Array.isArray(s.lookbook)?s.lookbook:[]
 const valid=typeof validDressKey==='function'?validDressKey:pinValid
 s.lookbook=[...new Set(pins.filter(valid))]
}
function wardrobeTitle(){
 const title=fittingTitle()+(s.tights?' · '+tightsLabel():'')+(pairCode()?' · '+pairLabel():'')
 el('wardrobe').title='服装 · '+title+' · C'
 el('wardrobe').setAttribute('aria-label','服装，'+title)
}
function wearPreset(key){
 s.designs??={}
 selectDesigns(dressFit(key),'0000',s.designs)
 wearOutfit(key);wardrobeTitle();save()
}
function wearOutfit(name,dye=0){
 if(!fitOwned(name))return
 const tone=name==='none'?0:paletteId(dye)
 if(s.outfit===name&&s.palette===tone)return
 const changed=s.outfit!==name
 s.outfit=name;s.palette=tone
 if(changed)drawWounds()
 wardrobeTitle();save();sfx(-1)
}
// Small inventory illustrations. Only the selector uses SVG, the preview
// below is the same live, shaded and articulated object as the ward.
const pieceIcons={
 top:{
  sailor:'<path fill="#f0e6de" d="M14 6L6 9l3 11 1 13h22l1-13 3-11-8-3z"/><path fill="#667193" d="M14 4l7 13 7-13 11 4-6 7-12 4L9 15 3 8Z"/><path d="M6 9l5 4 10 4 10-4 5-4" stroke="#e2dfde" fill="none"/><path fill="#c74949" d="M9 15l12 3 12-3-10 6 1 9-3 5-3-5 1-9z"/>',
  classic:'<path fill="#efe1c6" d="M14 6L8 8Q3 9 2 18l7 3 2-4v16h20V17l2 4 7-3q-1-9-6-10l-6-2z"/><path fill="#515d7f" d="M10 7l5-3 6 4 6-4 5 3q-2 9-11 5Q12 16 10 7M2 16l8 3-1 3-7-3m38-3-8 3 1 3 7-3"/><path stroke="#c1a994" d="M21 10v22"/><path fill="#aa3b50" d="M16 8l5 2 5-2v6l-5-2-5 2z"/><path stroke="#957856" stroke-width="2.1" d="M21 18v1m0 4v1m0 4v1"/>',
  gym:'<path fill="#f3e7dc" d="M14 6L8 8 3 11 1 20l8 3 2-6v16h20V17l2 6 8-3-2-9-5-3-6-2z"/><path fill="#b6404f" d="M15 6l-6 17-8-3 2-9 5-3zm12 0 6 17 8-3-2-9-5-3z"/><path d="M15 6Q21 14 27 6" fill="none" stroke="#a53644" stroke-width="2.7"/><path d="M2 18l7 2m24 0 7-2" fill="none" stroke="#fff"/><path stroke="#b6404f" fill="#fff7ed" d="M13 14h16v12H13z"/><path stroke="#393141" stroke-width="1.55" fill="none" d="M16 17h4v6h-4zM22 17h4l-3 6"/>',
  underwear:'<path fill="#31727b" d="M10 7h4l2 9 5 2 5-2 2-9h4l1 9 4 5-2 9H7l-2-9 4-5z"/><path fill="none" stroke="#94cfc2" d="M12 7l1 10 8 4 8-4 1-10M6 26h30M7 29h28"/><path fill="#f5c074" d="M21 17l2 3-2 3-2-3z"/>'
 },
 bottom:{
  sailor:'<path fill="#d2c5d5" d="M10 6h22l8 25q-17 4-38 0z"/><path fill="#8183a6" d="M12 7l-7 24 3 1 5-25zm5 0-5 25h3l3-25zm13 0 7 24-3 1-5-25zm-5 0 5 25h-3L24 7zm-5 0h1l2 26h-3z"/><path fill="none" stroke="#58597a" stroke-width="1.65" d="M4 26q17 3 34 0M3 29q18 4 36 0M10 8h22"/>',
  classic:'<path fill="#535879" d="M7 7h28l3 24-15 1-2-12-2 12-15-1z"/><path fill="none" stroke="#e7ceab" stroke-width="1.4" d="M7 9h28M6 19l9-8m21 8-9-8M5 28l14 1m4 0 14-1"/><path stroke="#ecb861" fill="#5b453d" d="M18 7h6v5h-6z"/>',
  gym:'<path fill="#ba3f52" d="M6 8h30l3 21-15 2-3-11-3 11-15-2z"/><path stroke="#ffe8d7" stroke-width="1.45" d="M7 10h28M4 26l14 2m6 0 14-2M9 11 7 26m26-15 2 15M17 13h8m-4 0-3 5m3-5 3 5"/>',
  underwear:'<path fill="#286472" d="M4 12l17 2 17-2-2 9q-7 0-12 8h-6Q13 21 6 21z"/><path fill="none" stroke="#a5d6c4" stroke-width="1.45" d="M4 14l17 2 17-2M6 20q8 0 13 8m4 0q5-8 13-8"/><path fill="#eabc65" d="M21 14l2 2-2 2-2-2z"/>'
 }
}
// Flat-lay illustrations for the racks and lookbook. No image requests
// or SVG ids shared between instances, including repeated favourites.
{
 const bow='<path fill="#f2a7a7" stroke="#ad6c73" stroke-width=".5" d="M21 9q-8-5-5 2l4-1-2 4 3-3 3 3-2-4 4 1q2-7-5-2Z"/><circle cx="21" cy="9.5" r="1.15" fill="#ffddc7"/>'
 const buttons='<path d="M21 14v14" stroke="#ac8887" stroke-width="1.8" stroke-dasharray="1 3" stroke-linecap="round"/>'

 Object.assign(pieceIcons.top,{
  tunic:'<path fill="#e1e5fc" d="M16 3 10 5 1 12 6 19 11 16 12 22 8 34 19 36 21 31 23 36 34 34 30 22 31 16 36 19 41 12 32 5 26 3Q21 7 16 3"/><path fill="#bbc1dc" d="m11 10 1 13-3 10 5-1 1-12Zm20 0-1 13 3 10-5-1-1-12Z"/><path stroke="#aaaec7" fill="none" d="m4 17 6-4m28 4-6-4M21 8v23"/><path fill="white" d="m14 4 3-3 4 6 4-6 3 3-3 5-4-2-4 2Z"/>'+bow+buttons,
  storm:'<path fill="#75747d" d="M15 4 9 8 1 27 6 30 13 17 12 33Q21 35 30 33L29 17 36 30 41 27 33 8 27 4Z"/><path fill="#4e4b55" d="m12 11 5 17h8l5-17v21H12Z"/><path fill="#393944" d="m10 7 5-5h12l5 5-11 10Z"/><path fill="#979399" d="M15 3h12l-6 10Z"/><path stroke="#e1ded7" fill="none" stroke-width=".9" d="m12 6 9 9 9-9M3 23l5 3m-6-1 5 3m32-5-5 3m6-1-5 3"/><path fill="#ad1f40" d="m14 10 7 4 7-4-5 7 2 7-3 2-1-6-1 7-3-3 2-7Z"/><path stroke="#f65367" d="M20 15h2m-1 1-2 7"/>',
  ribbon:'<path fill="#ffcfc5" d="M16 4Q9 3 7 12L1 25l2 5 5 1 5-13 1 5-3 11h9l1-2 1 2h9l-3-11 1-5 5 13 5-1 2-5-6-13Q33 3 26 4Z"/><path fill="#ffe7dc" d="M16 5q-6-1-7 8L3 25l3 2 7-14 4 4-3 14h5l1-22Zm10 0q6-1 7 8l6 12-3 2-7-14-4 4 3 14h-5L22 9Z"/><path fill="#fffaf2" d="m16 2 5 5 5-5 2 5-7 3-7-3ZM2 29l5 2-1 2-5-2Zm38 0-5 2 1 2 5-2Z"/>'+buttons+'<g transform="translate(-9.45 -5) scale(1.45)">'+bow+'</g>',
  tee:'<path fill="#f9f6f5" d="M15 4 9 6 1 14 8 20 12 17 11 34H31L30 17 34 20 41 14 33 6 27 4Z"/><path fill="#d4d7e2" d="M12 12v9l-1 13h20l-1-22-4 17-11 1Z"/><path fill="none" stroke="#5192c8" stroke-width="3" d="M15 4q6 8 12 0M2 13l7 6m24 0 7-6"/>',
  tank:'<path fill="#505b96" stroke="#9aabdc" stroke-width=".7" d="M13 2h4q4 8 8 0h4q0 8 3 10l-2 8 4 7q-8 1-11 9h-4q-3-8-11-9l4-7-2-8q3-2 3-10Z"/><path fill="#323b6d" d="m11 13 4 3 2 11 4 4 4-4 2-11 4-3-2 7 4 6-12 9-12-9 4-6Z"/><path stroke="#8393d5" fill="none" d="M16 4q5 10 10 0M14 20l-3 6m17-6 3 6"/>',
  blush:'<path fill="none" stroke="#fac3d2" stroke-width="1.35" stroke-linecap="round" d="M9 15 11 5m22 10L31 5"/><g fill="none" stroke="#fff0de"><circle cx="9" cy="15" r="1.2"/><circle cx="33" cy="15" r="1.2"/></g><path fill="#f9b6c8" d="M3 27Q4 7 15 18L21 24 27 18Q38 7 39 27Q32 30 21 26 10 30 3 27Z"/><path fill="#ffe1e7" d="M5 23q3-15 15 1-7 4-15-1Zm32 0q-3-15-15 1 7 4 15-1Z"/><path fill="none" d="M4 28Q12 30 21 27T38 28" stroke="#fff1e9" stroke-dasharray="1 2" stroke-linecap="round" stroke-width="1.65"/><g transform="translate(8 18.5) scale(.62)">'+bow+'</g>',
  sun:'<path stroke="#fbdf2f" stroke-width="2.2" fill="none" d="M11 15 14 4m17 11L28 4"/><path fill="#fbdf2f" d="M3 26 11 12Q14 11 21 26Q28 11 31 12L39 26V30H3Z"/><path fill="none" stroke="#dbac1f" d="M3 27H39"/><circle fill="#fbdf2f" stroke="#dbac1f" cx="21" cy="27" r="2"/>'
 })
 Object.assign(pieceIcons.bottom,{
  indigo:'<path fill="#616a9e" stroke="#939cc0" stroke-width=".6" d="M9 11h24l8 15-5 1-3-1-4 2-4-1-4 2-4-2-4 1-4-2-3 1-5-1Z"/><path fill="#343e6a" d="M9 11h24v3.5H9Zm4 3.5L5 27l4-1Zm4 0-4 13.5 4-1Zm4 0-2 13.5 2 1Zm4 0 0 12.5 4 1Zm4 0 4 11.5 4 1Z"/><path stroke="#c0bfde" stroke-width=".8" fill="none" d="M9 12.6h24M3 24q18 4 36 0"/>',
  denim:'<path fill="#638eb6" d="M7 10h28l5 11-17 6-2-5-2 5-17-6Z"/><path fill="#344b70" d="M7 10h28v3.5H7Zm14 3.5 2 8.5-3-2ZM7 14h6l-8 4Zm28 0h-6l8 4Z"/><path fill="#9dc3dd" d="m3 19 16 5v3L1 21Zm36 0-16 5v3l18-6Z"/><path fill="none" stroke="#e8d4a5" stroke-width=".8" d="M7 13.5h28M14 14Q12 17 5 18m23-4q2 3 9 4M16 10v5m10-5v5"/><circle cx="21" cy="11.75" r="1.5" fill="#f6c78a"/>',
  biker:'<path fill="#636479" stroke="#9191ae" stroke-width=".7" d="M8 9H34Q39 17 38 28L23 29 21 23 19 29 4 28Q3 17 8 9Z"/><path fill="#43455a" d="M8 9h26l2 5H6Zm13 13 4 5h13l-15 2Zm0 0-4 5H4l15 2Z"/><path fill="none" stroke="#a3a1ba" stroke-width=".8" d="M8 11H34M4 26l15 1m4 0 15-1"/>',
  petal:'<path fill="#f9b8cb" d="M2 13Q21 16 40 13L39.5 15Q29 18 23 26L21 27 19 26Q13 18 2.5 15Z"/><path fill="#ffe6eb" d="M6 14Q21 16.5 36 14Q27 18 22 25L21 26 20 25Q15 18 6 14Z"/><path fill="none" d="M2 13Q21 16 40 13M11 18Q16 20 20 26m11-8q-5 2-9 8" stroke="#fff5eb" stroke-width=".9"/><g transform="translate(4.2 7.6) scale(.8)">'+bow+'</g>'
 })
 pieceIcons.bottom.lemon='<path fill="#fbdf2f" d="M2 12Q21 16 40 12L39 15Q28 16 24 28H18Q14 16 3 15Z"/><path fill="none" stroke="#dbac1f" d="M3 14q18 4 36 0M10 13h4v3h-4Zm18 0h4v3h-4Z"/>'
 pieceIcons.bottom.tank=pieceIcons.top.tank
}
pieceIcons.shoe={
 slippers:'<path d="M3 25q4-2 13-1l21-1q4 2 1 5l-5 1H4z" fill="#77abaf" stroke="#c0e5e6"/><path d="M16 24q4-12 7-11h7q5 4 5 11z" fill="#dff5f3"/><path d="M23 14q3 2 5 10m-1-10q3 2 5 10" fill="none" stroke="#3f9ca3" stroke-width="2"/>',
 maryjanes:'<path d="M4 27h11v4H5zM3 24q7 1 17 2l18-1q-2 5-19 4L3 26z" fill="#c69966"/><path d="M4 12q-3 4-1 12l15 3q18 2 20-2 1-6-10-7-1 4-6 4Q10 20 9 12z" fill="#91364a" stroke="#db8791"/><path d="m14 13 5 10" stroke="#e67677" stroke-width="3"/><rect x="14" y="15" width="5" height="4" fill="none" stroke="#ffcc7c"/><path d="M28 21h6" stroke="#fee3dc"/>',
 heels:'<path d="m5 13 1 18h2l2-12 12 10 11 1q4 0 6-4l-14-1L9 10z" fill="#d8a778"/><path d="M5 5q-4 6-1 10l9 4q3 2 9 10 9 1 16-2-1-3-11-4L10 5z" fill="#93324a" stroke="#f2b5a8"/><path d="M10 7q6 12 17 16" stroke="#ffdcb3" fill="none" stroke-width="1.6"/>',
 loafers:'<path d="M3 20l2-9 11 2c5-1 7 2 10 4 6 3 13 2 13 8l-4 3-32-2z" fill="#733736"/><path d="M4 12q7 7 15 1" stroke="#321e2a" fill="none" stroke-width="3"/><path d="M25 16l-7 7" stroke="#45232d" stroke-width="5"/><path d="M20 21l4-4" stroke="#ffce87" stroke-width="2"/><path d="M3 23l17 2q11 2 19-1v4l-8 2-14-1-2-2-1 3H3z" fill="#201c22"/><path d="M3 24q30 5 36 1" stroke="#c78961" fill="none"/>',
 sneakers:'<path d="M4 14l4-3c7 5 10 0 11-3 6 1 8 9 14 10l5 2 2 7-8 3-29-2z" fill="#fff2dc"/><path d="M4 14l9 2-3 8-7-2m11 2l6-9 8 6-2 4" fill="#3f5376"/><path d="M25 22l-5-3-4 5M4 11l-1 6" stroke="#ed5448" stroke-width="2.5" fill="none"/><path d="M20 12l4-1m-2 4 4-1m-1 4 4-1" stroke="#716b71" stroke-width="1.6"/><path d="M3 24q29 5 36 0" fill="none" stroke="#b6a799" stroke-width="1.5"/>',
 boots:'<path d="M8 2h15l-2 15c-1 6 8 6 13 9l1 5-27 1-2-4z" fill="#342637" stroke="#9b7b77"/><path d="M8 5h14M7 20l14-1M6 29q19 3 29 1" stroke="#171424" stroke-width="3"/><path d="M12 7l-1 11m1 5 8 3" stroke="#715565" stroke-width="2"/><path d="M10 4h5v3h-5zm0 14h5v3h-5z" stroke="#ffc47d" fill="none"/><path d="M7 32h9M21 32h14" stroke="#16151e" stroke-width="3"/>',
 sandals:'<path d="M4 24l13 1q11 1 22-2l-2 5-4 2H4" fill="#c17f49"/><path d="M4 25q22 3 35 0" stroke="#ffda91" fill="none" stroke-width="2"/><path d="M6 24l1-13h12M12 13l6 11m3-1 8-7m-8 0 8 9" stroke="#bc6338" stroke-width="3" fill="none"/><path d="M11 10h5v4h-5z" fill="none" stroke="#ffdb88" stroke-width="1.4"/>'
}
pieceIcons.sock={liner:'<path d="M5 17q11 6 20 2l7-1q8 4 2 10-8 4-28-2-4-3-1-9z" fill="#f4dac8" stroke="#d39387"/><path d="M6 18q11 5 21 1l-3 4q-11 2-18-5" fill="#b37c79"/><path d="M26 22q0 4 4 7" fill="none" stroke="#ea9caa" stroke-width="2"/>'}
for(const key of ['long','short','black','white']){
 const short=key==='short',long=key==='long',y=short?14:long?5:2
 const tone=long?'#566688':short?'#faf5ec':key==='black'?'#191723':'#ede9ff'
 const rim=long?'#f4e4d0':short?'#536287':key==='black'?'#0f1019':'#fffdfa'
 pieceIcons.sock[key]='<path d="M13 '+y+'H26L24 22l9 4q5 6-3 8l-16-4q-5-1-4-6z" fill="'+tone+'" stroke="#a9a4b5" stroke-width=".7" opacity="'+(long||short?1:.78)+'"/><path d="M13 '+(y+2)+'h13m-13 3h12" stroke="'+rim+'" stroke-width="1.55"/><path d="M10 25l6 1m12 5 4-5" stroke="'+rim+'" stroke-width="3" opacity=".53"/>'
}

pieceIcons.sock.silk='<g transform="translate(-5 2) rotate(-7 20 19) scale(.9)">'+pieceIcons.sock.black+'</g><g transform="translate(10 0) rotate(5 20 19) scale(.91)">'+pieceIcons.sock.white+'</g>'
pieceIcons.sock.nude=pieceIcons.sock.white.replace('#ede9ff','#d6a182').replaceAll('#fffdfa','#f7d6bb')
pieceIcons.sock.fishnet=pieceIcons.sock.black+'<path d="M13 9l11 9M12 14l12 9M14 6l11 8M25 7 12 17m12-5L11 23m13-6-10 9" stroke="#d2bbc9" stroke-width=".95" fill="none"/>'
pieceIcons.sock.slouch='<path d="M11 6Q20 8 29 6l-1 5q4 3 0 5 3 4-1 6l7 4c6 5 1 10-4 9l-16-4q-7-2-4-8-3-3 0-6-3-4 1-6z" fill="#e7d2aa" stroke="#af8c72"/><path d="M11 11q9 3 17 0M9 15q5 4 18 1M10 19q10 4 17 1M10 23q7 2 16 0m3 11q-2-4 5-8" stroke="#ab856b" stroke-width="1.7" fill="none"/><path d="M14 7v4m3-4v4m3-4v4m4-4v4" stroke="#fff4e1" stroke-width="1.7"/>'
pieceIcons.sock.tights='<path d="M9 3h24l-1 13-3 14 4 2q2 3-2 3h-6l-4-22-3 19q0 3-4 3H9q-3-2 3-5L9 14z" fill="#404865" stroke="#929abe" stroke-width=".9"/><path fill="none" stroke="#a1a6ca" stroke-width="1.5" d="M9 7h24M13 14l4 4-3 5-3-5zM26 14l4 4-4 5-3-5z"/>'
function pieceIcon(slot,key){
 const body=pieceIcons[slot][key]||'<g fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="21" cy="19" r="11"/><path d="M13 27 29 11"/></g>'
 return '<svg viewBox="0 0 42 38" aria-hidden="true">'+body+'</svg>'
}
// Native touch scrolling and trackpad gestures. For a mouse, delay
// capture until it actually moves so a click still goes to its button.
function bindGarmentTrack(track){
 const prev=track.previousElementSibling,next=track.nextElementSibling
 const step=()=>track.children[1].offsetLeft-track.children[0].offsetLeft
 function edges(){
  prev.disabled=track.scrollLeft<=1
  next.disabled=track.scrollWidth-track.clientWidth-track.scrollLeft<=1
 }
 function reveal(b){
  const x=b.offsetLeft
  if(x<track.scrollLeft)track.scrollLeft=x
  else if(x+b.offsetWidth>track.scrollLeft+track.clientWidth)track.scrollLeft=x+b.offsetWidth-track.clientWidth
 }
 for(const [b,dir] of [[prev,-1],[next,1]])b.onclick=()=>{
  const dx=step()
  track.scrollLeft=(Math.round(track.scrollLeft/dx)+dir*Math.max(1,Math.floor(track.clientWidth/dx)))*dx
  edges()
 }
 track.onscroll=edges
 track.onkeydown=e=>{
  const i=[...track.children].indexOf(e.target)
  const target={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:track.childElementCount-1}[e.key]
  if(target===undefined)return
  e.preventDefault()
  const b=track.children[target]
  if(b){reveal(b);b.focus({preventScroll:true})}
 }
 track.onwheel=e=>{
  if(e.ctrlKey||e.shiftKey||Math.abs(e.deltaX)>=Math.abs(e.deltaY)||track.scrollWidth<=track.clientWidth)return
  e.preventDefault()
  const dx=step()
  track.scrollLeft+=Math.sign(e.deltaY)*Math.max(dx,e.deltaMode?dx:Math.abs(e.deltaY))
 }
 let origin=null,dragged=false
 track.onpointerdown=e=>{
  dragged=false
  if(e.pointerType==='mouse'&&e.button===0)origin={x:e.clientX,left:track.scrollLeft}
 }
 track.onpointermove=e=>{
  if(!origin||!e.buttons||e.pointerType!=='mouse')return
  const dx=e.clientX-origin.x
  if(!dragged&&Math.abs(dx)>4){track.setPointerCapture(e.pointerId);track.classList.add('dragging');dragged=true}
  if(dragged)track.scrollLeft=origin.left-dx
 }
 track.onpointerleave=e=>{if(!track.hasPointerCapture(e.pointerId))origin=null}
 track.onpointerup=track.onpointercancel=()=>{origin=null;track.classList.remove('dragging')}
 track.addEventListener('click',e=>{if(dragged&&e.detail)e.stopPropagation();dragged=false},true)
 return ()=>{
  const b=track.querySelector('[aria-pressed=true]')
  if(b&&track.clientWidth)reveal(b)
  edges()
 }
}
function dressStage(){
 return `   <div class="dressStage">
    <canvas id="dressView" width="688" height="896" tabindex="0" aria-label="搭配预览。拖动旋转，双指或滚轮缩放，方向键转动，空格回正"></canvas>
    <div class="dressCompass"><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4l3 4-4 2M19 8C14 6 2 7 2 12c0 6 20 6 20 0M9 20h6"/></svg></i>拖动旋转</div>
    <button id="coverFit" hidden></button>
    <button id="focusFeet" hidden title="在场景中操作当前鞋袜"><i>${icon('full')}</i>近景<span>操作</span></button>
    <button id="dressFrame" title="切换全身与衣装视角" aria-pressed="false"></button>
    <div class="angles" role="group" aria-label="预览方向"><button>正面</button><button>侧面</button><button>背面</button></div>
   </div>`
}
function bindDressStage(canvas,current){
 const pose=canvas.pose,frames=panel.querySelectorAll('.angles button')
 const frame=el('dressFrame')
 function setFull(on){
  pose.full=on;pose.zoom=1;pose.pitch=pose.roll=0
  frame.setAttribute('aria-pressed',on)
  frame.innerHTML='<i>'+icon('full')+'</i>'+(on?(pose.macro?'特写':pose.feet?'鞋袜':'衣装'):'全身')
 }
 function face(yaw){
  Object.assign(pose,{yaw,pitch:0,roll:0,zoom:1})
 }
 frame.onclick=()=>setFull(!pose.full)
 frames.forEach((b,i)=>viewerAction(b,()=>face([0,-Math.PI/2,Math.PI][i])))
 inspectionInput(canvas,pose,()=>{},{
  start(e){current()?.start?.(e)},
  adjust(x,y,z){return current()?.adjust?.(x,y,z)},
  cancel(abort){current()?.cancel?.(abort)}
 })
 canvas.onkeydown=e=>{
  const delta=Math.PI/12
  if(e.key==='ArrowLeft'||e.key==='ArrowRight')pose.yaw+=e.key==='ArrowLeft'?-delta:delta
  else if(e.key==='ArrowUp'||e.key==='ArrowDown')pose.pitch=clamp(pose.pitch+(e.key==='ArrowUp'?-delta:delta),-1.48,1.48)
  else if(e.key===' '||e.key==='Home')face(0)
  else return
  e.preventDefault()
 }
 setFull(false)
 return {face,setFull}
}
function openWardrobe(back=null){
 const originalCup=cupSize()
 const originalCoat=readCoat(s.coat)
 const original=s.outfit,colour=s.palette,stockings=s.tights||0,originalPair=readPair(s.footwear),originalDesigns={...s.designs}
 // Commit a removal once, after the clothing panel closes. Trying
 // styles and resetting the preview must not scatter duplicate items.
 const wardrobeOwner=s,originalAccessories=dressExtras(),originalHead=hatSnapshot()
 dialog.addEventListener('close',()=>{
  if(s!==wardrobeOwner)return
  avatar?.patient.footwear?.loose?.fromCloset(originalPair)
  avatar?.patient.jewels?.fromCloset(originalAccessories.jewels)
  avatar?.coats?.returnWorn()
  save()
 },{once:true})
 const returnToFit=back&&typeof back.yaw==='number'
 openPanel('<i>'+icon('shirt')+'</i>服装<span id="closetCurrent" aria-live="polite"></span>',`
  <div id="closet">
   ${dressStage()}
   <div class="dressOptions">
    <div class="quick">
     <div class="closetTabs" role="group" aria-label="选择搭配列表">
      <button id="useSets" aria-pressed="true">套装</button>
      <button id="useCoats" aria-pressed="false">外套</button>
      <button id="useFeet" aria-pressed="false">鞋袜</button>
      <button id="useHead" aria-pressed="false">头饰</button>
      <button id="useJewels" aria-pressed="false">饰品</button>
      <button id="useBook" aria-pressed="false">搭配簿 <small></small></button>
      <button id="saveFit" aria-pressed="false"><i>${icon('star')}</i><span>收藏</span></button>
     </div>
     <div id="garmentOffer" hidden>
      <div aria-live="polite"><b id="offerName"></b><span><i>${icon('coin')}</i>余额 <strong id="garmentBalance"></strong></span></div>
      <button id="cancelGarment">取消</button><button id="buyGarment"></button>
     </div>
     <div class="looks"></div>
     <div id="pairOptions" aria-label="鞋袜搭配" hidden></div>
     <div class="closetPins" hidden>
      <button id="leftPin" aria-label="上一组收藏"><i>${icon('up')}</i></button>
      <div id="outfitPins"></div>
      <button id="rightPin" aria-label="下一组收藏"><i>${icon('up')}</i></button>
     </div>
    </div>
    <div id="coatOptions" role="group" aria-label="外套款式" hidden></div>
    <div class="separate" id="clothesOptions">
     ${garmentRows.map(([layer,host,slot,type,part])=>`
      <div class="pieceRow garmentRow" role="group" aria-label="${part+type}">
       <strong>${type}<small>${part}</small></strong>
       <button aria-controls="${host}" aria-label="上一组${part+type}"><i>${icon('up')}</i></button>
       <div id="${host}" class="garmentTrack"></div>
       <button aria-controls="${host}" aria-label="下一组${part+type}"><i>${icon('up')}</i></button>
      </div>`).join('')}
     <div class="swatchRow" id="dyes" role="group" aria-label="单件款式"><strong id="variantLabel">款式</strong></div>
    </div>
    <div class="separate" id="footOptions" hidden>
     ${[['shoes','鞋子'],['socks','袜子']].map(([host,title])=>`
      <div class="pieceRow garmentRow footRack" role="group" aria-label="${title}">
       <strong>${title}</strong>
       <button aria-controls="${host}" aria-label="上一组${title}"><i>${icon('up')}</i></button>
       <div id="${host}" class="garmentTrack"></div>
       <button aria-controls="${host}" aria-label="下一组${title}"><i>${icon('up')}</i></button>
      </div>`).join('')}
     <div id="footEditor" hidden>
      <div id="footTones" role="group" aria-label="选择款式">
       <button id="showPairs" aria-label="返回鞋袜组合" title="返回鞋袜组合"><svg viewBox="0 0 12 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 4-6 6 6 6"/></svg>组合</button>
      </div>
      <div id="laceOptions" role="group" aria-label="丝袜花纹" hidden>
       <span>花纹</span>${laceStyles.map((x,i)=>`<button value="${i}">${x}</button>`).join('')}
      </div>
      <div id="sockControls" hidden>
       <label><span>袜长</span><input id="sockLength" type="range" min="0" max="157" aria-label="袜长"><output for="sockLength"></output></label>
       <label><span>厚度</span><input id="sockDenier" type="range" min="8" max="120" aria-label="厚度"><output for="sockDenier"></output></label>
       <label><span>堆叠数</span><input id="sockFolds" type="range" min="2" max="9" aria-label="堆叠数量"><output for="sockFolds"></output></label>
       <label><span>位置</span><input id="sockStack" type="range" min="0" max="100" aria-label="堆叠位置"><output for="sockStack"></output></label>
       <label><span>勒肉度</span><input id="sockPressure" type="range" min="0" max="100" aria-label="勒肉度"><output for="sockPressure"></output></label>
      </div>
     </div>
     <div id="pairSide" role="group" aria-label="穿戴范围">
      <strong>范围</strong><button value="-1">双脚</button><button value="0">右脚</button><button value="1">左脚</button>
      <button id="mendSocks" title="更换所选脚上破损的袜子">换新袜</button>
     </div>
    </div>
    <div class="decorStudio" id="headEditor" hidden></div>
    <div class="decorStudio" id="jewelEditor" hidden></div>
    <div class="dressActions">
     <button id="resetFit" title="还原打开衣橱时的搭配">还原</button>
     <label id="cupControl" title="调整罩杯，换装时保留。C 为原版尺寸">
      罩杯 <b id="cupValue"></b>
      <select id="cupSize" aria-label="罩杯">
       ${cupSizes.map(size=>`<option value="${size}">${size}${size==='C'?'（原版）':''}</option>`).join('')}
      </select>
     </label>
     <button id="removeFit" title="移除全部衣装和鞋袜">全部脱下</button>
     <button id="finishFit">${returnToFit?'返回模型':'完成'}<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 10 4 4L17 4"/></svg></button>
    </div>
   </div>
  </div>`)
 const canvas=el('dressView')
 const cup=el('cupSize')
 cup.onchange=()=>{
  s.cup=cupSize(cup.value)
  bodyTissue.resize()
  sync();save();sfx(-1)
 }
 const pose=canvas.pose={yaw:0,pitch:0,roll:0,zoom:1,full:false}
 const preset=panel.querySelector('.looks'),library=panel.querySelector('.closetPins')
 const fav=el('saveFit'),sets=el('useSets'),pins=el('useBook')
 const items=[],dyes=[]
 const shown=el('closetCurrent')
 const coats=el('useCoats'),rack=makeCoatRack(el('coatOptions'),(v,sliding=false)=>{
  s.coat=readCoat(v)
  // A range gesture repaints the garment without rebuilding the rest of
  // the wardrobe or serializing the complete save on every input event.
  if(sliding){canvas.edit=(canvas.edit||0)+1;bookBadge();return}
  wardrobeTitle();save();sync()
 })
 const feet=el('useFeet'),pairs=el('pairOptions'),takeOff=el('removeFit'),mend=el('mendSocks')
 const ranges=el('pairSide').querySelectorAll('button[value]'),footButtons=[]
 let page=0,side=-1,clothesPose=null
 const selectedFeet=()=>side<0?s.footwear:[s.footwear[side]]
 const editor=el('footEditor'),tones=el('footTones'),closet=el('closet'),controls=el('sockControls')
 const sliders=[['sockLength','top'],['sockDenier','thickness'],['sockPressure','tightness'],['sockFolds','folds'],['sockStack','stack']]
 const group=(p,slot)=>slot==='tights'?'tights':slot==='shoe'?p.shoe:sockGroup(p.sock)
 let editPart=back?.edit==='tights'?'tights':back?.edit==='shoe'?'shoe':back?.edit==='sock'?'sock':null,lastPalette=''
 const offer=el('garmentOffer'),buy=el('buyGarment'),cover=el('coverFit')
 let pending=null,solo=false,underCoat=false,activeTab=sets
 let variantLayer=Object.hasOwn(layerSlots,back?.edit)?back.edit:'outerTop'
 const racks=new Map()
 function selectLayer(layer,id){
  variantLayer=layer
  const look={...dressFit(s.outfit),[layer]:id}
  const key=layerKey(look.outerTop,look.outerBottom,look.innerTop,look.innerBottom)
  solo=layer.startsWith('inner')&&id!=='none'&&(look[layer.replace('inner','outer')]!=='none'||
   id==='tank'&&look.outerBottom!=='none')
  underCoat=!!s.coat
  pending=garmentOwned(id)?null:{id,key,layer,design:designId(layer,id)}
  if(!pending)wearLayer(key)
  sync()
  racks.get(layer)()
 }
 function layered(look){
  return look.outerTop!=='none'&&look.innerTop!=='none'||look.outerBottom!=='none'&&(look.innerBottom!=='none'||look.innerTop==='tank')
 }
 function updateFitting(){
  const look=dressFit(pending?.key||s.outfit)
  const hidden=layered(look)
  const covered=!!s.coat&&(look.outerTop!=='none'||look.outerBottom!=='none'||look.innerTop!=='none'||look.innerBottom!=='none')
  cover.hidden=pose.feet||activeTab===coats||!hidden&&!covered
  if(!hidden||cover.hidden)solo=false
  if(!covered||cover.hidden)underCoat=false
  cover.textContent=solo?'查看叠穿':covered&&!underCoat?'暂隐外套':hidden?'单看内衣':'显示外套'
  cover.setAttribute('aria-pressed',String(!!(solo||underCoat)))
  panel.querySelector('.dressCompass').hidden=pose.feet||!cover.hidden
  canvas.noCoat=solo||underCoat
  // Hide only overlaid rows. An empty inner slot leaves its outer
  // piece intact. This temporary key is never saved or bookmarked.
  canvas.fitting=solo?layerKey(look.innerTop==='none'?look.outerTop:'none',
   look.innerBottom==='none'&&look.innerTop!=='tank'?look.outerBottom:'none',
   look.innerTop,look.innerBottom):pending?.key
  canvas.designs=null
  if(pending){
   canvas.designs=splitPalette({...s.designs})
   canvas.designs[pending.layer+'.'+pending.id]=pending.design
  }
  preset.hidden=activeTab!==sets||!!pending
  library.hidden=activeTab!==pins||!!pending
  offer.hidden=!pending
  fav.disabled=!!pending
  if(pending){
   const [name,cost]=garmentCatalog[pending.id]
   el('offerName').textContent=name+' · '+cost
   el('garmentBalance').textContent=money(s.coins)
   buy.disabled=s.coins<cost
   buy.textContent=buy.disabled?'还差 '+money(cost-s.coins):'购买并穿上'
   buy.title='花费 '+cost+' 金币永久解锁'+name
  }
  return look
 }
 function clearFitting(){pending=null;solo=underCoat=false}
 cover.onclick=()=>{
  if(solo)solo=underCoat=false
  else if(s.coat&&!underCoat)underCoat=true
  else{
   solo=layered(dressFit(pending?.key||s.outfit))
   if(!solo)underCoat=false
  }
  sync()
 }
 el('cancelGarment').onclick=()=>{clearFitting();sync();revealRacks()}
 buy.onclick=()=>{
  if(!pending||garmentOwned(pending.id))return
  const {id,key,layer,design}=pending,[name,cost]=garmentCatalog[id]
  if(!(s.coins>=cost))return
  pending=null
  s.coins-=cost
  s.ownedGarments??=[]
  s.ownedGarments.push(id)
  setDesign(dressFit(key),layer,design)
  log('解锁'+name,'−'+cost+' 金币')
  wearLayer(key)
  hud();sync()
 }
 function revealRacks(){for(const update of racks.values())update()}
 function choose(piece,slot,key){
  if(piece[slot]===key)return
  if(slot==='shoe')delete piece.shoeTone
  else if(!sheerSock(key)||!sheerSock(piece.sock)){
   delete piece.sockTone;delete piece.top;delete piece.thickness;delete piece.tightness;delete piece.lace;delete piece.folds;delete piece.stack
  }
  piece[slot]=key
 }
 function updateEditor(selected){
  const kind=editPart&&group(selected[0],editPart)
  if(!pose.feet||!kind||kind==='none'||selected.some(p=>group(p,editPart)!==kind))editPart=null
  editor.hidden=!editPart;pairs.hidden=!pose.feet||!!editPart
  if(!editPart){delete closet.dataset.editing;delete closet.dataset.curves;return}
  closet.dataset.editing=editPart
  const silk=kind==='silk',puff=kind==='slouch',adjustable=silk||puff||kind==='long'
  const section=editPart+'Tone'
  closet.dataset.curves=adjustable?(silk||puff?3:2):0
  if(lastPalette!==kind){
   for(const b of tones.querySelectorAll('[value]'))b.remove()
   const dyes=kind==='tights'?tightsCuts:silk?silkKinds.map(k=>[sockNames[k],'#'+sockYarn(k).toString(16).padStart(6,'0')]):(editPart==='shoe'?shoeStyles:sockStyles)[kind]
   for(const [i,[title,a,b=a,c=a]] of dyes.entries()){
    const btn=document.createElement('button')
    btn.value=silk?silkKinds[i]:i
    btn.title=title
    btn.innerHTML='<i style="--base:'+a+';--weft:'+b+';--trim:'+c+'"></i><span>'+title+'</span>'
    viewerAction(btn,()=>kind==='tights'?wearTights(i+1):changeFeet(p=>{
     if(silk)choose(p,'sock',btn.value)
     else p[section]=i
    }))
    tones.append(btn)
   }
   lastPalette=kind
  }
  for(const b of tones.querySelectorAll('[value]'))setState(b,p=>kind==='tights'?s.tights===1+(+b.value):silk?p.sock===b.value:footStyle(p)[section]===+b.value)
  laceOptions.hidden=!silk||selected.some(p=>p.sock==='fishnet')
  if(!laceOptions.hidden)for(const b of laceOptions.querySelectorAll('button'))setState(b,p=>footStyle(p).lace===+b.value)
  controls.hidden=!adjustable
  if(!adjustable)return
  for(const [id,field] of sliders){
   const slider=el(id),label=slider.parentNode
   label.hidden=field==='thickness'?!silk:field==='tightness'?puff:field==='top'?false:!puff
   if(field==='top')slider.min=puff?37:0
   if(label.hidden)continue
   const values=selected.map(p=>footStyle(p)[field]),mixed=values[0]!==values.at(-1)
   const value=field==='top'?500-values[0]:values[0]
   const val=field==='thickness'?value+' D':field==='folds'?value+' 层':Math.round(value*100/+slider.max)+'%'
   const description=field==='stack'?(value<30?'袜口 ':value>70?'脚踝 ':'中部 '):field==='top'?(value<30?'脚踝':value<74?'小腿':value<106?'及膝':value<138?'过膝':'大腿')+' ':''
   const percent=(value-slider.min)/(slider.max-slider.min)*100
   slider.value=value;slider.style.setProperty('--fill',percent+'%')
   slider.setAttribute('aria-valuetext',mixed?'左右不同':description+val)
   label.querySelector('output').textContent=mixed?'不同':description+val
  }
 }
 for(const [id,field] of sliders){
  const input=el(id)
  input.oninput=()=>{
   if(editPart!=='sock')return
   for(const p of selectedFeet()){
    p[field]=field==='top'?500-input.value:+input.value
    setFootStyle(p,p)
    if(field==='top')delete p.peel
   }
   sync()
  }
  input.onchange=()=>{wardrobeTitle();save()}
 }
 const laceOptions=el('laceOptions')
 for(const b of laceOptions.querySelectorAll('button'))viewerAction(b,()=>changeFeet(p=>{p.lace=+b.value}))
 viewerAction(el('showPairs'),()=>{editPart=null;sync()})
 function wearTights(k){
  s.tights=k;side=-1
  wardrobeTitle();save();sync();sfx(-1)
 }
 function changeFeet(change){
  for(const foot of selectedFeet()){
   const {sock,shoe}=foot
   change(foot);setFootStyle(foot,foot)
   // Opening the current category or changing dye or tension preserves
   // a rolled cuff. A new sock or pulling on a shoe dresses it fully.
   if(foot.shoe!=='none'&&shoe!==foot.shoe||sockGroup(sock)!==sockGroup(foot.sock))delete foot.peel
  }
  wardrobeTitle();save();sync();sfx(-1)
 }
 function setState(b,predicate){
  const active=selectedFeet().map(predicate)
  b.setAttribute('aria-pressed',active.every(Boolean)?'true':active.some(Boolean)?'mixed':'false')
 }
 const finish=()=>{if(returnToFit)openModel('fit',back);else dialog.close()}
 el('close').onclick=el('finishFit').onclick=finish
 viewerAction(el('coatDrop'),()=>{
  if(!s.coat||!avatar?.coats?.drop())return
  wardrobeTitle();save();finish()
  say('外套已放到身旁。开启拖动可以再次抓起。')
 })
 function dress(key,tone){
  clearFitting();wearOutfit(key,tone);sync();revealRacks()
 }
 function sync(){
  canvas.edit=(canvas.edit||0)+1
  const look=updateFitting()
  const isFeet=!!pose.feet,selected=selectedFeet(),isCoat=activeTab===coats
  el('cupControl').hidden=activeTab!==sets&&activeTab!==pins
  el('cupValue').textContent=cup.value=cupSize()
  if(isCoat)rack.sync()
  shown.textContent=isFeet?([tightsLabel(),pairLabel()].filter(Boolean).join(' · ')||'尚未穿戴鞋袜'):fittingTitle()
  if(isCoat)shown.textContent=coatLabel(s.coat,true)||'未穿外套'
  if(pending)shown.textContent='试穿 · '+garmentCatalog[pending.id][0]
  if(solo)shown.textContent='内衣预览 · '+shown.textContent
  else if(underCoat)shown.textContent='外套已暂隐 · '+shown.textContent
  const suit=!isFeet&&look.innerTop==='tank'
  if(suit&&!isCoat)shown.textContent='连体衣覆盖下身内衣 · '+shown.textContent
  shown.title=shown.textContent
  el('resetFit').disabled=coatCode()===coatCode(originalCoat)&&(isCoat||JSON.stringify(originalAccessories)===JSON.stringify(dressExtras())&&cupSize()===originalCup&&!pending&&!solo&&(s.tights||0)===stockings&&s.outfit===original&&s.palette===colour&&JSON.stringify(readDesigns(s.designs))===JSON.stringify(readDesigns(originalDesigns))&&JSON.stringify(s.footwear)===JSON.stringify(originalPair))
  takeOff.disabled=isCoat?!s.coat:isFeet?!pairCode(selected)&&!(s.tights&&side<0):!s.coat&&s.outfit==='none'&&!pairCode()&&!s.tights&&!s.headwear.worn.length&&!Object.keys(s.jewels).length
  takeOff.textContent=isCoat?'收回衣橱':isFeet?'脱下鞋袜':'全部脱下'
  takeOff.title=isCoat?'只收起这一件外套':isFeet?'只脱下所选范围的鞋袜':'移除衣装、鞋袜、头饰和饰品'
  updateEditor(selected)
  const single=editPart==='tights'
  canvas.stockingView=single
  mend.disabled=single?!s.tights:!selected.some(p=>p.wear[p.sock]?.length||p.bands?.some(b=>b[0]===p.sock))
  mend.textContent=single?'脱下连裤袜':'换新袜'
  mend.title=single?'保留其他鞋袜，只脱下连裤袜':'更换所选脚上破损的袜子'
  for(const b of ranges){
   b.disabled=single&&b.value!=='-1'
   b.setAttribute('aria-pressed',+b.value===side)
  }
  for(const b of footButtons){
   setState(b,p=>b.dataset.slot==='tights'?!!s.tights:group(p,b.dataset.slot)===b.value)
   b.classList.toggle('torn',b.dataset.slot==='sock'&&selected.some(p=>group(p,'sock')===b.value&&p.wear[p.sock]?.length))
  }
  for(const [i,b] of [...pairs.children].entries()){
   const [shoe,sock]=shoePairs[i]
   setState(b,p=>p.shoe===shoe&&p.sock===sock&&!styleSuffix(p))
  }
  for(const b of preset.children)b.setAttribute('aria-pressed',b.value===s.outfit&&designToken()==='0')
  for(const b of items){
   b.setAttribute('aria-pressed',look[b.dataset.piece]===b.value)
   b.disabled=suit&&b.dataset.piece==='innerBottom'
   const locked=!garmentOwned(b.value)
   b.classList.toggle('locked',locked)
   b.title=b.dataset.label+(b.disabled?' · 换下连体衣即可选择':locked?' · 试穿 · '+garmentCatalog[b.value][1]+' 金币':'')
   b.setAttribute('aria-label',b.title)
  }
  refreshDesigns(look)
  bookBadge(!!pending)
 }
 function bookBadge(busy=false){
  const key=outfitBookKey(),saved=s.lookbook.includes(key)
  fav.disabled=busy
  fav.setAttribute('aria-label',saved?'取消收藏当前服装搭配':'收藏当前服装搭配')
  fav.setAttribute('aria-pressed',saved)
  fav.title=saved?'从收藏中移除当前搭配':trial?'在本次试用中收藏搭配':'收藏当前搭配和款式'
  fav.querySelector('span').textContent=saved?'已收藏':'收藏'
  pins.querySelector('small').textContent=s.lookbook.length
  for(const b of el('outfitPins').querySelectorAll('button'))b.setAttribute('aria-pressed',b.value===key)
 }
 function renderPins(){
  const host=el('outfitPins'),p=s.lookbook,current=outfitBookKey()
  page=clamp(page,0,Math.max(0,Math.ceil(p.length/4)-1))
  el('leftPin').disabled=page===0;el('rightPin').disabled=4*page+4>=p.length
  library.classList.toggle('paged',p.length>4)
  host.replaceChildren()
  if(!p.length){
   const t=document.createElement('span')
   t.textContent='搭配好服装、鞋袜和饰品后，点 ☆ 收藏'
   host.append(t)
  }
  for(const key of p.slice(4*page,4*page+4)){
   const [outfit,extras]=key.split('|')
   const [base,token]=outfit.split('@'),coat=coatRecord(token)
   const [name,pattern,shod]=base.split(':'),look=dressFit(name),pair=pairFromToken(shod)
   const [hue,hosiery]=pattern.split('t')
   const digits=hue[0]==='v'?hue.slice(1):'0000',desc=designCaption(look,digits)
   const j=digits.search(/[1-7]/),layer=garmentRows[j]?.[0]
   const tone=j<0?swatches[hue]:designTone(layer,look[layer],+digits[j])
   const b=document.createElement('button')
   b.value=key;b.title=(coat?coatLabel(coat,true)+' · ':'')+fitLabel(name)+' · '+(desc||tone[0])+(hosiery?' · '+tightsLabel(+hosiery):'')+(shod?' · '+pairLabel(pair,true):'')
   if(extras)b.title+=' · '+dressExtrasName(extras)
   b.setAttribute('aria-label','穿戴 '+b.title)
   b.setAttribute('aria-pressed',key===current)
   const onePiece=look.visibleTop==='tank'&&look.visibleBottom==='tank'
   const bottom=onePiece?'':pieceIcon('bottom',look.visibleBottom)
   b.innerHTML='<span>'+pieceIcon('top',look.visibleTop)+bottom+'</span><small>'+tone[0]+'</small>'
   if(coat)b.innerHTML='<span class="coatThumbnail">'+coatIcon(coat)+'</span><small>'+coatRack[coat.style].name+'</small>'
   b.style.setProperty('--thread',tone[1])
   // Otherwise two layered looks could have identical thumbnails.
   const layers=document.createElement('div')
   layers.className='pinLayers'
   if(look.innerTop!=='none'&&look.outerTop!=='none')layers.innerHTML=pieceIcon('top',look.innerTop)
   if(look.innerBottom!=='none'&&(look.outerBottom!=='none'||look.innerTop==='tank'))layers.innerHTML+=pieceIcon('bottom',look.innerBottom)
   if(layers.childElementCount)b.append(layers)
   if(hosiery){
    const stripe=document.createElement('i')
    stripe.className='pinnedTights'
    stripe.style.background=tightsCuts[hosiery-1][1]
    stripe.innerHTML=pieceIcon('sock','tights')
    b.append(stripe)
   }
   if(shod){
    const p=pair.find(f=>f.shoe!=='none'||f.sock!=='none')
    const tag=document.createElement('i')
    tag.innerHTML=p.shoe!=='none'?pieceIcon('shoe',p.shoe):pieceIcon('sock',p.sock)
    b.append(tag)
    const strip=document.createElement('span')
    strip.className='pairThread'
    for(const foot of pair){
     const f=footStyle(foot),thread=document.createElement('i')
     const swatch=shoeStyles[foot.shoe]?.[f.shoeTone]
     const yarn=foot.sock==='none'?null:'#'+sockYarn(foot.sock,f.sockTone).toString(16).padStart(6,'0')
     const a=swatch?.[1]||yarn||'transparent',b=swatch?.[3]||a,c=yarn||a
     thread.style.background='linear-gradient(125deg,'+a+' 37%,'+b+' 38% 50%,'+c+' 51%)'
     strip.append(thread)
    }
    b.append(strip)
   }
   if(desc){
    b.dataset.variants=digits
    const chips=document.createElement('span');chips.className='pinStitches'
    for(const [h,[rack]] of garmentRows.entries())if(look[rack]!=='none'){
     const v=designTone(rack,look[rack],+digits[h]),chip=document.createElement('i')
     chip.style.background='linear-gradient(120deg,'+v[1]+' 58%,'+v[2]+' 59%)'
     chips.append(chip)
    }
    b.append(chips)
   }
   if(extras)tagDressPin(b,extras)
   viewerAction(b,()=>{
    clearFitting();applyDressKey(key);sync();revealRacks()
   })
   host.append(b)
  }
 }
 const headgear=el('useHead'),jewelry=el('useJewels'),extras=[headgear,jewelry]
 canvas.bookBadge=bookBadge
 const studios=new Map()
 let macro=null,priorPose=null
 function tab(active){
  if(macro){
   macro.leave?.();macro.host.hidden=true;macro=null
   delete pose.macro;delete closet.dataset.macro
   Object.assign(pose,priorPose);setFull(pose.full);Object.assign(pose,priorPose)
   fav.hidden=false;el('resetFit').title='还原打开衣橱时的搭配'
  }
  activeTab=active;clearFitting()
  const footwear=active===feet,saved=active===pins,jacket=active===coats
  el('coatOptions').hidden=!jacket
  closet.toggleAttribute('data-coats',jacket)
  canvas.coatView=jacket
  el('resetFit').title=jacket?'还原进入衣橱时的外套':'还原打开衣橱时的搭配'
  for(const b of [sets,pins,feet,coats,...extras])b.setAttribute('aria-pressed',b===active)
  pairs.hidden=!footwear
  el('clothesOptions').hidden=footwear||jacket;el('footOptions').hidden=!footwear
  el('focusFeet').hidden=!footwear
  if(footwear&&!pose.feet){
   clothesPose={...pose}
   pose.feet=true;setFull(false);pose.yaw=-.47;pose.pitch=-.15
  }else if(!footwear&&pose.feet){
   delete pose.feet;setFull(clothesPose.full);Object.assign(pose,clothesPose)
  }
  if(saved)renderPins()
  sync();revealRacks()
  if(extras.includes(active)){
   priorPose={...pose}
   const mode=active===headgear?'headwear':'jewelry'
   if(!studios.has(active))studios.set(active,active===headgear?makeMillinery(canvas,originalHead):makeJeweler(canvas,originalAccessories.jewels))
   macro=studios.get(active)
   pose.macro=closet.dataset.macro=mode
   face(0);setFull(false);canvas.stockingView=false
   cover.hidden=el('clothesOptions').hidden=true
   panel.querySelector('.dressCompass').hidden=false
   macro.host.hidden=false;takeOff.disabled=false
   takeOff.title=takeOff.textContent=macro.remove
   el('resetFit').title='还原打开衣橱时的设置'
   macro.sync()
  }
 }
 for(const b of [sets,pins,feet,coats,...extras])viewerAction(b,()=>tab(b))
 el('leftPin').onclick=()=>{page--;renderPins()}
 el('rightPin').onclick=()=>{page++;renderPins()}
 fav.onclick=()=>{
  const key=outfitBookKey(),i=s.lookbook.indexOf(key)
  if(i<0){s.lookbook.unshift(key);page=0}
  else s.lookbook.splice(i,1)
  save();bookBadge()
  if(!library.hidden)renderPins()
 }
 for(const [key,look] of Object.entries(looks)){
  const b=document.createElement('button'),img=new Image()
  b.className='look';b.value=key;b.title='换上'+look.label+'并返回'
  img.alt='';img.src=look.preview;img.width=414;img.height=600
  const txt=document.createElement('span');txt.textContent=look.short
  b.append(img,txt);b.setAttribute('aria-label',b.title)
  b.onclick=()=>{wearPreset(key);finish()}
  preset.append(b)
 }
 for(const [layer,host,slot,type,part] of garmentRows){
  const track=el(host)
  for(const name of layerSlots[layer]){
   const b=document.createElement('button')
   const [title,cost,short]=garmentCatalog[name]||[pieces[slot][name],0,pieces[slot][name]]
   b.dataset.piece=layer;b.value=name
   b.dataset.label=name==='none'?'脱下'+part+type:part+type+' · '+title
   b.innerHTML=pieceIcon(slot,name)+'<span>'+short+'</span>'
   if(cost)b.innerHTML+='<i aria-hidden="true"><svg viewBox="0 0 12 14" fill="currentColor"><path d="M2 6V4a4 4 0 018 0v2H8V4a2 2 0 00-4 0v2Z"/><rect y="5" width="12" height="9" rx="2"/><path d="M6 8v3" stroke="#392718" stroke-width="1.6"/></svg></i>'
   b.onclick=()=>selectLayer(layer,name)
   track.append(b);items.push(b)
  }
  racks.set(layer,bindGarmentTrack(track))
 }
 const reflow=new ResizeObserver(revealRacks)
 reflow.observe(el('clothesOptions'))
 dialog.addEventListener('close',()=>reflow.disconnect(),{once:true})
 function refreshDesigns(look){
  const active=k=>look[k]!=='none'&&!(k==='innerBottom'&&look.innerTop==='tank')
  if(!active(variantLayer))variantLayer=garmentRows.find(([k])=>active(k))?.[0]||'outerTop'
  const id=look[variantLayer],styles=designRack[variantLayer][id]
  const [,host,slot]=garmentRows.find(([name])=>name===variantLayer)
  const index=pending?pending.design:designId(variantLayer,id)
  const item=garmentCatalog[id]?.[2]||pieces[slot][id]
  const label=el('variantLabel')
  label.textContent=styles?item:'款式'
  const rail=el('dyes')
  rail.dataset.layer=variantLayer
  rail.setAttribute('aria-label',styles?item+'款式':'先选择衣物')
  for(const [layer,rack] of garmentRows){
   const row=el(rack).parentElement
   row.classList.toggle('editingDesign',!!styles&&rack===host)
   const n=pending?.layer===layer?pending.design:designId(layer,look[layer])
   const tone=designRack[layer][look[layer]]&&designTone(layer,look[layer],n)
   row.style.setProperty('--pieceTone',n&&tone?tone[1]:'transparent')
  }
  for(const [i,b] of dyes.entries()){
   const [name,main,trim,contrast]=styles?.[i]||['—','#34323a','#403e48','#34323a']
   b.disabled=!styles
   b.firstChild.style.cssText='--main:'+main+';--pale:'+trim+';--deep:'+contrast
   b.lastChild.textContent=name
   b.setAttribute('aria-pressed',!!styles&&index===i)
   b.title=styles?item+' · '+name:'先选择衣物'
   b.setAttribute('aria-label',b.title)
  }
 }
 for(let i=0;i<4;i++){
  const btn=document.createElement('button')
  btn.value=i;btn.innerHTML='<i aria-hidden="true"></i><span></span>'
  viewerAction(btn,()=>{
   if(s.coat)underCoat=true
   if(pending)pending.design=i
   else{
    setDesign(dressFit(s.outfit),variantLayer,i)
    wardrobeTitle();save();sfx(-1)
   }
   sync()
  })
  dyes.push(btn);el('dyes').append(btn)
 }
 for(const [shoe,sock,label] of shoePairs){
  const b=document.createElement('button')
  b.value=shoe;b.title=shoeNames[shoe]+' · '+sockNames[sock]
  b.setAttribute('aria-label',label+' · '+b.title)
  b.innerHTML='<i>'+pieceIcon('sock',sock)+pieceIcon('shoe',shoe)+'</i><span>'+label+'</span>'
  viewerAction(b,()=>changeFeet(p=>{Object.assign(p,{shoe,sock});setFootStyle(p,{shoe,sock})}))
  pairs.append(b)
 }
 for(const [slot,catalog,name] of [['shoe',shoeNames,'鞋子'],['sock',sockGroups,'袜子']]){
  for(const [key,title] of Object.entries(catalog)){
   if(slot==='sock'&&key==='none'){
    const t=document.createElement('button')
    t.dataset.slot='tights';t.value='tights';t.title='连裤袜 · 双腿打底，可叠穿其他袜子'
    t.setAttribute('aria-label','连裤袜')
    t.innerHTML=pieceIcon('sock','tights')+'<span>连裤袜</span>'
    viewerAction(t,()=>{editPart='tights';wearTights(s.tights||1)})
    footButtons.push(t);el('socks').append(t)
   }
   const b=document.createElement('button')
   b.dataset.slot=slot;b.value=key
   b.title=key==='none'?'脱下'+name:name+' · '+title
   b.setAttribute('aria-label',b.title)
   b.innerHTML=pieceIcon(slot,key)+'<span>'+title+'</span>'
   viewerAction(b,()=>{
    editPart=key==='none'?null:slot
    changeFeet(p=>{
     const fresh=key==='silk'&&!sheerSock(p.sock)
     choose(p,slot,key==='silk'?(fresh?'black':p.sock):key)
     if(fresh)p.lace=1
    })
   })
   footButtons.push(b);el(slot+'s').append(b)
  }
  racks.set(slot,bindGarmentTrack(el(slot+'s')))
 }
 for(const b of ranges)viewerAction(b,()=>{side=+b.value;sync()})
 viewerAction(mend,()=>editPart==='tights'?wearTights(0):changeFeet(p=>{delete p.wear[p.sock];delete p.bands}))
 el('resetFit').onclick=()=>{
  if(macro)return macro.reset()
  s.coat=readCoat(originalCoat)
  if(activeTab===coats){wardrobeTitle();sync();save();return}
  restoreHats(originalHead)
  s.jewels=cleanJewels(originalAccessories.jewels)
  s.cup=originalCup;bodyTissue.resize()
  editPart=null;s.tights=stockings;s.footwear=readPair(originalPair);s.designs={...originalDesigns}
  dress(original,colour);wardrobeTitle();save()
 }
 takeOff.onclick=()=>{
  if(macro)return macro.clear()
  if(activeTab===coats){s.coat=null;wardrobeTitle();sync();save();return}
  if(side<0||!pose.feet)s.tights=0
  if(pose.feet){editPart=null;changeFeet(p=>{choose(p,'sock','none');choose(p,'shoe','none')})}
  else{wearExtras({});s.coat=null;applyPair(barePair());dress('none',0);wardrobeTitle();save()}
 }
 el('focusFeet').onclick=()=>{dialog.close();viewFootwear(side)}
 const {face,setFull}=bindDressStage(canvas,()=>macro)
 if(returnToFit)Object.assign(pose,{yaw:back.yaw,pitch:back.pitch,roll:back.roll})
 if(back?.jewelry)tab(jewelry)
 else if(back?.head)tab(headgear)
 else if(back?.coats===true)tab(coats)
 else if(back?.feet===true)tab(feet)
 else{
  solo=back?.edit?.startsWith('inner')
  sync();revealRacks()
 }
}

// Follow the posed ankle and forefoot. Detached feet may no longer be
// near the original bed coordinates, so use the final physical segment.
function footwearFrame(side=-1){
 const pair=[]
 for(const id of [5,6]){
  if(side!==-1&&side!==id-5)continue
  const {a,b}=rig[id].parts.at(-1).edges.at(-1)
  pair.push({x:lerp(a.x,b.x,.28),y:lerp(a.y,b.y,.28),z:lerp(nodeHeight(id,a),nodeHeight(id,b),.28)})
 }
 const f=pair[0],g=pair.at(-1),spread=Math.hypot(f.x-g.x,f.y-g.y,f.z-g.z)
 return {x:(f.x+g.x)*.5,y:(f.y+g.y)*.5,z:(f.z+g.z)*.5,spread}
}
function footwearRise(feet=s.footwear){
 let rise=0
 for(const piece of feet){
  if(piece.shoe==='boots')rise=Math.max(rise,75)
  if(piece.sock!=='none')rise=Math.max(rise,(472-footStyle(piece).top)*(1-(piece.peel||0)))
 }
 return rise
}
function viewFootwear(side=-1,chosen=null){
 if(avatar.controls.mode)avatar.controls.toggle(false)
 const {state,place}=avatar.controls
 const {x,y,z,spread}=footwearFrame(side)
 const feet=side<0?s.footwear:[s.footwear[side]]
 const shod=feet.some(f=>f.shoe!=='none')
 const rise=footwearRise(feet),h=310+rise*1.08
 state.center.set(x,-y+3+rise*.34,z)
 Object.assign(state,{distance:Math.max(h,(spread+96)*2.12),tilt:-.09,turn:.018,roll:0})
 place()
 if(chosen==null&&shod)toggleDrag(true)
 else select(chosen??12,true)
 say(dragMode?'抓住鞋向脚尖或外侧拉，脱下后可继续拖动，松手放下。':s.selected===1?'夹紧后拉动袜面，满格松手即可撕开。':shod?'夹住袜口沿腿上下调整，最低到鞋口，松手可固定。':'短拉可以揪住袜面，夹住袜口向脚尖拉可脱下。')
}
