// The active liquid lives on a moving material point, separate from
// the permanent loss of material. Integrate dose by elapsed simulation
// time and batch changed patches; no per-drop mesh or full atlas bake.
function makeEtching(touch){
 const sites=[],limit=32
 let cohort=s.marks,elapsed=0,unsaved=0,changed=false,tiles=false
 function clear(){
  sites.length=0;elapsed=unsaved=0;changed=tiles=false;cohort=s.marks
 }
 function neutralize(site,radius){
  if(!sites.length)return
  for(const row of sites){
   if(touch.read(row.site)&&row.site.pos.distanceToSquared(site.pos)<(radius+row.r*.55)**2)row.wet=0
  }
 }
 // Shell vertices, the two cut faces and exposed internal tissue
 // can be almost coincident. Never blend a dose across those charts.
 function material(site){
  const d=site.data
  if(d.bind)return d
  const part=site.part||site.obj?.part,local=d.inside||d.local
  if(!local)return
  if(d.cranial||part?.brain){
   const center=part?.brain?part.center:null
   const x=local[0]+(center?.x||0),y=local[1]+(center?.y||0),z=local[2]+(center?.z||0)
   const name=d.cranial||part.key
   return {p:0,region:0,cranial:name==='brain'?(x<0?'rightBrain':'leftBrain'):name,
    bind:[314+x/.956,60+y,z/.935],hair:false,fabric:false}
  }
  if(!part?.samples||organBone(part.index))return
  const c=part.center
  return {p:c.y<174?3:4,region:3,etchPart:part.key,local,hair:false,fabric:false,
   bind:[314+c.x+local[0],c.y+local[1],c.z+local[2]]}
 }
 // Stockings retain their own, bounded list of tears. Keep the
 // exposure on the selected course even while the foot rotates. The
 // saved opening then transfers to the cloth if it is removed.
 function feed(row,mass,r,direct){
  if(direct)row.direct=true
  row.wet=Math.min(1,row.wet+mass*6.8)
  row.r=Math.max(r,row.r)
 }
 function wetKnit(site,mass,r,direct){
  const {d,angle}=site.data
  const dist=(q,a)=>Math.hypot(q-d,wrap(a-angle)*12)
  for(const row of sites)if(row.site.knit===site.knit&&
     dist(row.site.data.d,row.site.data.angle)<Math.max(r,row.r)*.93){
   feed(row,mass,r,direct);return
  }
  if(sites.length>=limit)return
  const sock=site.knit,holes=s.footwear[sock.id-5]?.wear?.[sock.key]
  const tear=holes?.find(p=>dist(p[0],p[1])<Math.max(r*.64,p[2]*.69))
  const row={site,r,wet:0,dose:0,depth:0,tear}
  sites.push(row);feed(row,mass,r,direct)
 }
 function corrodeKnit(row,dose){
  const {site,r}=row,item=site.knit,wear=s.footwear[item.id-5].wear
  const holes=wear[item.key]||[]
  const radius=(.7+1.12*r)*Math.sqrt(dose)
  row.depth=dose
  if(radius<1)return
  if(!row.tear||!holes.includes(row.tear)){
   // Saturated fabric must preserve existing plier damage.
   if(holes.length>=24)return
   const {d,angle}=site.data
   row.tear=[d,angle,radius,wrap(angle*.23+d*.6)]
   holes.push(row.tear)
  }else if(row.tear[2]>=radius)return
  row.tear[2]=radius
  wear[item.key]=holes.slice()
  changed=true
 }
 function wet(site,mass,radius,direct=false){
  if(!s.solvent||!site?.data||!mass||site.data.item)return
  if(s.marks!==cohort)clear()
  if(site.knit)return wetKnit(site,mass,clamp(radius,1.86,9.7),direct)
  const d=material(site)
  if(!d)return
  const [x,y,z]=d.bind
  if(!Number.isFinite(x+y+z)||d.p==null||d.p<0||d.region==null)return
  const r=clamp(radius,1.86,9.7)
  function distance(p){
   if(p.cranial!==d.cranial||p.etchPart!==d.etchPart||!!p.cap!==!!d.cap)return Infinity
   if(d.cap){
    const a=p.cap,b=d.cap
    if(a.y!==b.y||a.free!==b.free||root(p.p)!==root(d.p))return Infinity
    return 26**2*((a.u-b.u)**2+(a.v-b.v)**2)
   }
   return (p.x-x)**2+(p.y-y)**2+(p.trace[0][2]-z)**2
  }
  let best=null,d2=Infinity
  for(const row of sites){
   const p=row.mark
   if(!p||p.region!==d.region||p.cloth!==!!d.fabric&&d.fabric!=null||p.hair!==!!d.hair&&d.hair!=null||
      p.cloth&&p.outfit!==s.outfit||p.tuft?.id!==d.tuft?.id)continue
   const dd=distance(p)
   if(dd<(Math.max(r,row.r)*.86)**2&&dd<d2){best=row;d2=dd}
  }
  if(!best){
   const q=d===site.data?touch.asHit(site):{...d,x,y,depthZ:z}
   if(!q||q.c?.gone)return
   const layer=d.cap?{cloth:false,hair:false,cap:{...d.cap}}:
    d.etchPart?{cloth:false,hair:false,etchPart:d.etchPart,etchLocal:d.local.slice()}:surfaceLayer(q)
   let mark
   for(let i=s.marks.length-1;i>=0;i--){
    const p=s.marks[i]
    if(!p.etch||p.region!==d.region||p.cloth!==layer.cloth||p.hair!==layer.hair||
       p.outfit!==layer.outfit&&p.cloth||p.tuft?.id!==layer.tuft?.id)continue
    if(distance(p)<(.64*r)**2){mark=p;break}
   }
   if(!mark)mark={...layer,i:17,etch:true,p:d.p,region:d.region,spatial:!d.cap,x,y,back:d.back,
    trace:[[x,y,z,0]],reach:r,limits:traceLimits(q),time:Date.now(),seed:(x*829+y*131)%9999}
   if(mark.trace[0][3]>=1)return
   if(sites.length>=limit){
    let k=0
    for(let i=1;i<limit;i++)if(sites[i].wet<sites[k].wet)k=i
    if(!direct&&sites[k].wet>mass*6.8)return
    sites.splice(k,1)
   }
   best={mark,site,r,wet:0,dose:mark.trace[0][3]}
   sites.push(best)
  }
  feed(best,mass,r,direct)
 }
 function commit(row,dose){
  const m=row.mark
  if(!s.marks.includes(m)){
   // Spreading liquid must never evict a cut, suture or another tool.
   // Reuse the least affected dry patch when the layer fills. Only
   // a new direct hit may displace a stronger mark. A trickle at the
   // edge of the sheet must not continually rebuild the same area.
   let count=0,index=-1,weak=Infinity
   for(let i=0;i<s.marks.length;i++){
    const p=s.marks[i]
    if(!p.etch)continue
    count++
    const power=p.trace[0][3]
    if(power>=weak||sites.some(v=>v.mark===p&&v.wet))continue
    weak=power;index=i
   }
   if(s.marks.length>=96||count>=48){
    if(index<0||weak>=dose&&(!row.direct||dose<.1))return false
    if(s.marks[index].cap)tiles=true
    s.marks.splice(index,1)
   }
   s.marks.push(m)
  }
  const last=m.trace[0][3]
  m.reach=Math.max(row.r,m.reach)
  m.trace=[[m.x,m.y,m.trace[0][2],dose]]
  if(m.cap)tiles=true
  if(!m.hair&&!row.site.data.loose&&typeof chargeHealth==='function'&&!isDown()&&
    !isolatedSite(m.p,m.y,row.site.chain,m.cap)){
   const cost=Math.floor(throughPower(17,dose,m.cloth)*6)-Math.floor(throughPower(17,last,m.cloth)*6)
   if(cost>0){
    s.pain=clamp(s.pain+cost,0,vitalCap('pain'))
    chargeHealth(cost);hud()
   }
  }
  changed=true
  return true
 }
 function update(dt){
  if(cohort!==s.marks||!s.solvent){if(sites.length||changed)clear();return}
  if(!sites.length&&!changed)return
  elapsed+=dt;unsaved+=dt
  const step=elapsed>=(s.economy?360:216)
  let n=0,dirty=false
  for(const row of sites){
   const m=row.mark
   if(!row.wet||!touch.read(row.site)||row.site.chain?.gone||m?.cloth&&m.outfit!==s.outfit||
      m?.tuft&&m.tuft.style!==s.visage?.hair?.[m.tuft.zone]?.cut)continue
   const current=Math.min(1,row.wet*2)
   const rate=row.site.knit?.00046:m.hair?.00059:m.cloth?.00038:.000285
   row.dose=Math.min(1,row.dose+dt*rate*current)
   row.wet=Math.max(0,row.wet-dt*.00054)
   const dose=Math.round(row.dose*20)/20
   if(row.site.knit){
    if((step||!row.wet||dose===1)&&dose>row.depth)corrodeKnit(row,dose)
    if(row.wet&&row.depth<1)sites[n++]=row
    continue
   }
   if((step||!row.wet||dose===1)&&dose>m.trace[0][3]){
    if(commit(row,dose))dirty=true
   }
   if(row.wet&&m.trace[0][3]<1)sites[n++]=row
  }
  sites.length=n
  if(step)elapsed=0
  if(tiles&&typeof drawWounds==='function')drawWounds()
  else if(dirty)markRevision++
  tiles=false
  if(changed&&(!n||unsaved>=870)){
   if(typeof save==='function')save()
   unsaved=0;changed=false
  }
 }
 return {wet,neutralize,clear,update,get active(){return sites.length}}
}
