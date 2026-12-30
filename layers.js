// Each visible shell still uses one of the five welded patterns. Save
// the four actual selections too, including the layers hidden underneath.
// Legacy two-piece identifiers, presets, marks and pins remain valid.
const patternID=Object.freeze({sailor:0,classic:1,gym:2,underwear:3,none:4})
// Relative pattern sizes for one unchanged rib cage. The original
// fitted block is the middle size. Keep this out of garment pin tokens.
const cupSizes=Object.freeze(['A','B','C','D','E'])
function cupSize(value=s.cup){return cupSizes.includes(value)?value:'C'}
function cupGrade(){return cupSizes.indexOf(cupSize())-2}
const garmentCodes=Object.freeze({...patternID,tunic:5,storm:6,ribbon:7,tee:8,tank:9,blush:10,sun:11,indigo:12,denim:13,biker:14,petal:15,lemon:16})
const layerSlots=Object.freeze({
 outerTop:Object.freeze(['sailor','classic','gym','tunic','storm','ribbon','tee','none']),
 outerBottom:Object.freeze(['sailor','classic','gym','indigo','denim','none']),
 innerTop:Object.freeze(['underwear','tank','blush','sun','none']),
 innerBottom:Object.freeze(['underwear','biker','petal','lemon','none'])
})
const outfitFits=Object.create(null)
function dressKey(top,bottom){
 return top===bottom?top:top+'-'+bottom
}
function layerKey(outerTop='none',outerBottom='none',innerTop='none',innerBottom='none'){
 if((outerTop==='none'||innerTop==='none')&&(outerBottom==='none'||innerBottom==='none')){
  const a=outerTop==='none'?innerTop:outerTop,b=outerBottom==='none'?innerBottom:outerBottom
  if(Object.hasOwn(patternID,a)&&Object.hasOwn(patternID,b))return dressKey(a,b)
 }
 return outerTop+'.'+outerBottom+'.'+innerTop+'.'+innerBottom
}
{
 // Keep the 25 original, enumerable block patterns for topology tests
 // and exporters. Additional names address variations of those blocks.
 const block={tunic:'classic',storm:'classic',ribbon:'classic',tee:'gym',tank:'none',blush:'none',sun:'none',
  indigo:'sailor',denim:'classic',biker:'gym',petal:'none',lemon:'none'}
 for(const outerTop of layerSlots.outerTop)for(const outerBottom of layerSlots.outerBottom)
 for(const innerTop of layerSlots.innerTop)for(const innerBottom of layerSlots.innerBottom){
  const key=layerKey(outerTop,outerBottom,innerTop,innerBottom)
  const visibleTop=outerTop==='none'?innerTop:outerTop
  // The saved selection remains intact beneath the suit. Keep the
  // hidden layer out of the leg cut, shader, picking and retained meshes.
  const lining=innerTop==='tank'?'none':innerBottom
  const visibleBottom=outerBottom!=='none'?outerBottom:innerTop==='tank'?'tank':lining
  const top=block[visibleTop]||visibleTop,bottom=block[visibleBottom]||visibleBottom
  const blouse=top==='sailor',skirt=bottom==='sailor'
  const layers=Object.freeze([outerTop,outerBottom,innerTop,lining].map(name=>garmentCodes[name]))
  // The mesh seam stays fixed to the scan. The visible indigo band
  // begins lower, so its neighbouring fabric belongs to the upper layer.
  const waist=skirt&&!blouse?192.84:blouse?193.55:218.5
  const value=Object.freeze({key,outerTop,outerBottom,innerTop,innerBottom,lining,visibleTop,visibleBottom,layers,
   top,bottom,blouse,skirt,native:blouse&&skirt,hybrid:blouse!==skirt,
   up:patternID[top],down:patternID[bottom],waist,band:outerBottom==='indigo'?211.5:waist})
  Object.defineProperty(outfitFits,key,{value,enumerable:!key.includes('.')})
 }
}
Object.freeze(outfitFits)
function dressFit(key){return outfitFits[key]||outfitFits.sailor}
function lowerPiece(fit,id,y,z){
 if(id!==3)return id>=5
 // The end of the scanned cravat hangs in front of the belt.
 return y>=fit.band&&!(fit.blouse&&y<211&&z>32)
}
// Resolve the article on top of a material point. At the waist a long
// shirt crosses both lower blocks. The one-piece underlayer can also
// appear in the gap between the original sailor top and fitted shorts.
function wornArticle(fit,id,x,y,z){
 if(id===3&&fit.outerTop==='tunic'&&y>=fit.waist&&y<256&&
    blouseEdge(x-314,y,z??0,id,fit,0,y)!=null)return 'tunic'
 if(id===3&&fit.blouse&&!fit.skirt&&fit.innerTop==='tank'&&y>=198.5&&y<218.5&&z<=32)return 'tank'
 if(!lowerPiece(fit,id,y,z))return fit.visibleTop
 return fit.visibleBottom==='tank'?'tank':garmentCodes[fit.visibleBottom]
}
function retainedPiece(key,id,y,z,x=314,tights=0){
 if(tights)return tights===s.tights&&onTights(x-314,y,z,id)
 if(!key||key===s.outfit||!id)return true
 const was=outfitFits[key],now=dressFit(s.outfit)
 if(!was)return false
 return wornArticle(was,id,x,y,z)===wornArticle(now,id,x,y,z)
}
function retainsMark(m){
 const p=m.trace?.[0]
 return retainedPiece(m.outfit,m.region??(m.p===4?3:root(m.p)),p?.[1]??m.y,p?.[2]??m.depthZ,p?.[0]??m.x,m.tights)
}
// Contact types are evaluated in material coordinates, before the
// animation moves the limbs. A sleeve and an arm can share one mesh.
function underBand(w,front){
 const q=(w-15.8)/12.6
 return 168.74+1.56*Math.exp(-q*q)*front-.39*footSoft(24,34,w)
}
// The narrow end of each leg binding curves around the thigh and
// continues below the shared saddle. Keep this in step with knit.js.
function briefOpening(w,z,front){
 const inner=1-footSoft(5.5,19,w),turn=1-footSoft(5,23,Math.abs(z+2.4))
 return 280.1-22.3*footSoft(7.6,47,w)+4.16*(1-front)+inner*front*(.42+2.45*turn)
}
// The knitted layer lives below the other garments. Keep their original
// cutting patterns independent of it, even during a wardrobe refit.
function tightsCover(x,y,z,id){
 if(id===5||id===6)return true
 return id===3&&y>=226.3+1.7*Math.cos(.062*x)*footSoft(-11,8,z||0)
}
function onTights(x,y,z,id){
 return tightsCover(x,y,z,id)&&(y>340||panelEdges(x,y,z||0,id,s.outfit)<0)
}
function panelEdges(x,y,z,id,style,shift=0,by){
 // Picking and effects provide a bind height. Pattern generation passes
 // only the cutting-chart coordinates and needs the actual hem distance.
 if(by===undefined)by=y
 else if(s.tights&&tightsCover(x,by,z,id))return 99
 // A hybrid seam is evaluated in bind coordinates. The scanned source
 // and the fitted cloth have different material-space y coordinates.
 if(id===0)return -99
 const fit=dressFit(style)
 if(fit.layers[0]>4||fit.layers[2]>4){
  const edge=blouseEdge(x,y,z,id,fit,shift,by)
  if(edge!=null)return edge
 }
 if(fit.layers[1]>4||fit.layers[3]>4||fit.visibleBottom==='tank'){
  const edge=bottomEdge(x,y,z,id,fit,shift,by)
  if(edge!=null)return edge
 }
 if(fit.outerBottom==='indigo'&&id===3&&by>=187.75&&by<fit.band){
  if(fit.outerTop==='none'&&fit.innerTop!=='tank')return -99
  return fit.band-by
 }
 if(fit.hybrid&&id===3&&by>=187.75&&by<198.5)return Math.min(by-187.75,198.5-by)+.01
 const lower=lowerPiece(fit,id,by,z)
 style=lower?fit.bottom:fit.top
 if(style==='none')return -99
 if(fit.blouse&&!fit.skirt&&id===3&&by>=198.5&&z<=32&&by<218.5)return -99
 const abs=Math.abs,w=abs(x),bell=x=>Math.exp(-x*x)
 const smooth=footSoft
 const light=style==='underwear',gym=style==='gym'
 const front=light?smooth(-1,14,z):smooth(-.73,6,z)
 if(style==='sailor'){
  if(id===3){
   const neckline=113.8+front*Math.max(0,18.1-w*1.73)
   // The folded insert sits above the skin inside the V of the collar.
   // Use the same material-space boundary as the woven facing.
   const insert=Math.min(y-117.5,143-y,15.6-w,z-18.25-.365*(y-118)+.012*w*w)
   return Math.max(y-neckline,insert)
  }
  if(id===5||id===6)return 311-y
  return -99
 }
 if(!lower){
  if(id<3&&y>132)return light?-99:(gym?159.5:154.6)-y
  if(light){
   const strap=lerp(20.5-11.2*smooth(112,143,y),20.6+.038*(y-120),front)
   // Follow a single armhole curve from the strap to the side.
   // A rounded join keeps the trim continuous through the strap.
   const inner=133.9+6.3*bell(w/9.5)-8.4*bell((w-20)/7.2)+.12*w
   const outer=127.88+18.42*smooth(20.35,36.7,w)
   const neck=lerp(146.3-2.46*bell((w-10.5)/5.4),lerp(inner,outer,smooth(19.6,23.5,w)),smooth(-2,8,z))
   const a=y-neck,b=2.13-abs(w-strap),h=Math.max(0,3.36-abs(a-b))
   return Math.min(Math.max(a,b)+h*h/13.44,y-108.5,underBand(w,front)-y)
  }
  const neckY=(gym?114.8:114.55)+front*(gym?8.6:7.8)-.0337*x*x
  const line=y-neckY,collar=Math.hypot(x*.825,(y-110)*.001+z-3.9)-13.4
  return Math.min(lerp(Math.max(line,collar),line,front),y-109.3)
 }
 if(id<3)return -99
 if(!light)return (gym?306.74-2.25*clamp(shift,-1,1):311.37)-y
 const waist=229.8+5.16*bell(w/19)*front-2.44*smooth(31,49,w)
 const arc=briefOpening(w,z,front)
 return Math.min(y-waist,arc-y)
}
function contactFabric(q){
 if(!q||q.cap||q.p===0)return false
 if(q.fabric!=null)return q.fabric
 const id=q.region??(q.p===4||q.y<313&&q.p>=5&&q.p<=6?3:root(q.p))
 return panelEdges(q.x-314,q.y,q.depthZ??(q.back?-17:21),id,s.outfit,0,q.y)>=0
}
function surfaceLayer(q){
 const layer={cloth:contactFabric(q),hair:contactHair(q),outfit:s.outfit,cranial:q.cranial,globe:q.globe}
 if(q.tuft&&layer.hair)layer.tuft={...q.tuft}
 if(layer.cloth&&s.tights&&onTights(q.x-314,q.y,q.depthZ,q.region??root(q.p)))layer.tights=s.tights
 return layer
}
// Independent thresholds for heating, cutting and tearing. The garment
// retains its own wear if the player changes outfits and comes back.
function throughPower(i,amount,cloth){
 if(!cloth)return amount
 if(i===1||i===2||i===3)return 0
 const resist=i===17?.63:i===5?.71:i===7?.34:i===0?.41:.16
 return clamp((amount-resist)/(1-resist),0,1)
}
function markOnLayer(m,q){
 if(m.p===0&&!(headLayers(m)&(contactHair(q)?1:2)))return false
 const cloth=contactFabric(q)
 if(!m.outfit)return true
 if(cloth)return m.cloth&&retainedPiece(m.outfit,q.region??(q.p===4?3:root(q.p)),q.y,q.depthZ,q.x,m.tights)
 return !m.cloth||m.trace?.some(p=>throughPower(m.i,p[3],true)>.01)
}
// Distances along the actual sampled curve rather than the number of
// pointer events. The ends converge to a point even with irregular input.
function strokeArc(mark,original=mark.trace){
 const a=mark.trace,t=new Float32Array(a.length)
 for(let i=1;i<a.length;i++){
  // A refit can hide either endpoint under a different garment.
  // Keep its arc length but emit no surface across the hidden span.
  const visible=a[i]&&a[i-1]
  const p=visible?a[i]:original[i],q=visible?a[i-1]:original[i-1]
  t[i]=t[i-1]+Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])
 }
 return t
}
// Beyond this distance a new sample cannot change the previous lip.
// Use the same falloff during input, at rest and after a reload.
const lipReach=18
function slitProfile(i,amount,length,along,x,y,z,small=false){
 const saw=i===7
 // An elastic slit opens most between its ends, with slowly varying
 // tension along the cut. Saw teeth make a finer, uneven edge.
 const local=Math.min(along,length-along)
 const f=length>.001?clamp(local/Math.min(length*.5,lipReach),0,1):1
 const envelope=Math.sqrt(f*(2-f))
 const tip=length>.001?footSoft(0,Math.min(4.8,length*.28),local):1
 const phase=.54*x+.193*y-.36*z
 const gather=.88+.112*Math.sin(phase)+.063*Math.sin(.36*x-.752*y+.7*z)
 const chatter=saw?1+.114*Math.sin(2.07*x+2.36*y+z):1
 const span=(saw?.65+.98*amount:.136+1.46*amount**1.77)
 const width=span*(.21+.83*envelope)*gather*chatter*(.23+.77*Math.sqrt(tip))
 return [.055+width*(small?.66:1),tip]
}
// Ephemeral timing lives outside localStorage. A saved slit is at rest.
const incisionClock=new WeakMap()
function openStroke(mark,at){
 if(mark.i!==0&&mark.i!==7)return
 const start=new Float64Array(mark.trace.length)
 start.fill(at)
 incisionClock.set(mark.trace,start)
 return start
}
