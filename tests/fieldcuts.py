"""Ray-pick exposed surfaces and run the same action path as a pointer."""
from session import run


def check(page, phone):
    ev = page.evaluate
    label = 'phone' if phone else 'desktop'
    page.set_default_timeout(120000)
    ev("""touch=>{
      const a=avatar,c=a.controls,m=a.patient,mesh=m.mesh,V=THREE.Vector3
      const event={pointerType:touch?'touch':'mouse'}
      const ok=(value,message)=>{if(!value)throw Error(message)}
      let t=1500
      function pose(steps=0,render=false){
       for(let i=0;i<steps;i++)simulate()
       if(render)a.render(t+=43)
       else{
        a.remnants.refresh();m.update(t+=43,s.outfit==='sailor')
        a.remnants.separate();a.loose.update(t,false)
       }
       a.scene.updateMatrixWorld(true)
      }
      function reset(tool){
       s.motion=false;recover('monitor');s.outfit='gym';s.footwear=barePair()
       c.reset(true);a.loose.hydrate()
       s.motion=true;pose(36);s.motion=false
       useTool(tool)
      }
      function view(x,y,z,d,tilt=0,turn=0){
       Object.assign(c.state,{distance:d,tilt,turn,roll:0})
       c.state.center.set(x,-y,z);c.place()
       pose(0,true)
      }
      const hit=(x,y)=>c.hit(x,y,true)
      // Only accept an unoccluded, visible triangle returned by the
      // live camera. Check the projection and the actual UI hit target.
      function seek(name,predicate,step=12,rings=12){
       const r=el('unit').getBoundingClientRect(),seen=new Set()
       for(let k=0;k<=rings;k++)for(let j=0;j<(k?14:1);j++){
        const x=313.5+k*step*Math.sin(Math.PI*j/7),y=313.5+k*step*Math.cos(Math.PI*j/7)
        if(document.elementFromPoint(r.x+r.width*x/627,r.y+r.height*y/627)!==el('target'))continue
        const q=hit(x,y)
        if(!q?.world||!q.owner||(!q.anchor&&!q.triangle&&!q.loose))continue
        seen.add(q.cranial||q.organ?.key||q.loose?.key||q.region)
        if(!predicate(q))continue
        for(let o=q.owner;o;o=o.parent)ok(o.visible,name+' invisible target')
        const p=q.world.clone().project(c.camera)
        ok(Math.hypot((1+p.x)*313.5-x,(1-p.y)*313.5-y)<.01&&Math.abs(p.z)<1,name+' invalid projection')
        return {x,y,q}
       }
       throw Error(name+' no exposed triangle among '+[...seen].join(','))
      }
      function applyAt(p,tool,site){
       const {x,y,q}=p
       cooldown=0
       actions.begin(x,y,q,event)
       const op=actions.active
       ok(op?.i===tool,tool+' failed to acquire '+q.p)
       if(tool===7)ok(op.site?.[site],'saw planned '+op.sawLabel+' instead of '+site)
       else ok(op.field,'cleaver did not capture pointer')
       actions.end(x,y,hit,event)
       if(tool===7){
        const half=op.start+op.duration*.5
        actions.tick(half);a.instruments.update(half)
        ok(op.progress>=.49&&op.progress<.52&&op.cutFrame,'incorrect saw progress')
        actions.tick(op.start+op.duration+2)
       }
       pose()
       return el('line').textContent
      }
      function fragment(key){
       const f=localCuts().find(p=>p.key===key),part=f&&a.remnants.fragments.get(f.uid)?.p
       ok(f&&part?.group.visible&&a.ward.props.items.get(part.key)===part,'missing fragment '+key)
       const group=m.fragments.groups.find(v=>v.f.uid===f.uid)
       ok(group?.inside.length>30&&group.holes.some(h=>h.nodes.length>5),key+' missing contour')
       return f
      }
      function digit(id,f){
       reset(19)
       const P=mesh.geometry.attributes.position,region=m.sections.regionAt,box=new THREE.Box3(),p=new V()
       // The extremity is positioned by the current ragdoll. Locate the
       // view from these vertices, never substitute them for a camera hit.
       for(let j=0;j<m.vertexCount;j++)if(region[j]===id&&m.precision.digitAt(id,j)===f){
        box.expandByPoint(p.fromBufferAttribute(P,j))
       }
       ok(!box.isEmpty(),'no digit')
       const mid=box.getCenter(p)
       view(mid.x,mid.y,mid.z,128,id<3?.15:.65)
       const target=seek('digit '+id+'/'+f,q=>{
        const d=m.precision.digit(q)
        return q.region===id&&d?.f===f&&d.along>.47
       },5,24)
       // Bind the target before the cut. The other end must still
       // track the live digit after the selected surface is transferred.
       const bonds=a.workshop.bonds,cfg={strength:60,color:'#dd8822'}
       let band
       if(id===1||id===5){
        const other=seek('other digit',q=>{
         const d=m.precision.digit(q)
         return q.region===id&&d&&d.f!==f&&d.along>.46
        },9,31)
        a.workshop.bonds.put(13,target.q,cfg)
        a.workshop.bonds.put(13,other.q,cfg)
        band=bonds.pins.at(-1)
        ok(!!band?.b,'second point missing')
       }
       const line=applyAt(target,19)
       const part=fragment('digit'+id+'-'+f)
       if(band){
        pose(1,true)
        const prop=a.ward.props.items.get(part.uid)
        const row=bonds.pins.find(row=>row.data===band.data)
        ok(prop.digit&&row?.a.obj===prop&&row.active&&row.b.pin,'connection lost after separation')
        const local=new V().fromArray(row.data.a.local)
        ok(local.applyQuaternion(prop.q).add(prop.pos).distanceTo(row.a.pos)<.04,'anchor drift')
        ok(prop.samples.length>1&&prop.velocity.toArray().every(Number.isFinite),'missing digit physics')
       }
       ok(part.digit&&rig[id].limits[f]>0&&!rig[id].mark&&!s.marks.length,'wrong digit ownership')
       return line
      }
      function shoulder(id){
       reset(7)
       view(314+41*side(id),125,8,297)
       const p=seek('shoulder '+id,q=>{
        const site=sawSite(q)
        return site?.rootJoint&&site.id===id
       })
       const line=applyAt(p,7,'rootJoint')
       const r=rig[id]
       ok(r.main.socket&&r.detached&&r.mark?.rootJoint&&r.mark.y===131,'shoulder failed')
       ok(m.fragments.groups.some(v=>v.shoulder&&v.f.id===id&&v.inside.length>300),'no root contour')
       ok(!trunk.cuts.length&&!localCuts().length,'unexpected adjacent cut')
       actions.cancel()
       const arm=r.parts[1],node=arm.nodes[0]
       view(node.x,node.y+9,nodeHeight(id,node),218)
       const joint=seek('shoulder to arm '+id,q=>q.c===arm&&q.region===id&&q.y<149&&
        !q.cap&&sawSite(q)?.armJoint,9,16)
       const before=[s.pain,s.health,s.mind].join('/')
       const next=applyAt(joint,7,'armJoint')
       const parts=rig[id].parts
       ok(parts.length===3&&parts[1].free&&parts[2].free&&parts[1].after.armJoint&&
          parts[1].start===131&&parts[1].end===149,'secondary shoulder cut failed')
       ok(before===[s.pain,s.health,s.mind].join('/'),'detached arm affected body')
       ok(!trunk.cuts.length&&!localCuts().length,'secondary cut affected torso')
       return [line,next]
      }
      function lateral(dir){
       reset(7)
       view(314+dir*20,152,24,238,.95,dir*Math.PI/2)
       const p=seek('lateral '+dir,q=>q.approach&&sawSite(q)?.lateral&&q.x*dir>314*dir)
       ok(-dir*p.q.approach.x>.52,'invalid incidence')
       const line=applyAt(p,7,'lateral')
       const f=fragment('panel'+dir)
       ok(f.lateral&&f.dir===dir&&!trunk.cuts.length&&!s.marks.length,'unexpected whole split')
       return line
      }
      function divide(p,key,root){
       const before=Object.keys(s.loose||{}).length
       const line=applyAt(p,19)
       const pieces=Object.entries(s.loose||{}).filter(([,o])=>o.slice?.origin===key)
       ok(pieces.length===2&&Object.keys(s.loose).length===before+2,key+' split failed: '+line)
       const signs=[]
       for(const [k,o] of pieces){
        const child=a.loose.pieces.get(k)
        ok(child.mesh.visible&&o.slice.root===root&&child.mesh.geometry.index.count>6,'empty '+k)
        ok(child.mesh.geometry.attributes.position.array.every(Number.isFinite),'bad geometry '+k)
        signs.push(o.slice.path.at(-1)[2])
       }
       ok(signs[0]*signs[1]===-1&&outsideBody(key),'bad slice ownership')
       return line
      }
      function crown(){
       reset(7)
       view(314,35,12,310,-.91,.08)
       applyAt(seek('cap',crownSite,8,18),7,'crown')
       ok(s.marks.some(m=>m.crown),'closed vault')
       for(let j=0;j<186;j++)a.loose.update(t+=17,false)
       useTool(19)
       view(314,35,12,310,-.91,.08)
       const p=seek('cortex',q=>q.cranial?.endsWith('Brain')&&m.cranial.pick(q),6,20)
       const key=p.q.cranial,line=divide(p,key,key)
       ok(!m.cranial.fitted.layers[key].visible,'duplicated lobe')
       return line
      }
      function trunkOrgan(chest){
       reset(7)
       const y=chest?162:214
       view(307,y,22,363)
       applyAt(seek('trunk',q=>sawSite(q)?.torso),7,'torso')
       const lower=trunk.parts.at(-1)
       ok(lower&&trunk.cuts.length===1,'no lower carrier')
       // Use the normal drag solver to open a clear view into the cut.
       grab={n:lower,c:spine,x:101,y:60,zero:0,height:61,spatial:true,startX:0,startY:lower.y}
       for(let k=0;k<55;k++)simulate()
       grab=null;pose(64)
       useTool(19)
       view(314+lower.x,lower.mark.y+lower.y,4,187,-1.25)
       const area=chest?'胸腔':'腹腔'
       const p=seek(area,q=>q.organ&&organLibrary[q.organ.index]?.[2]===area,15,13)
       const part=p.q.organ,line=divide(p,part.key,part.slice.root)
       ok(!part.mesh.visible,'duplicated torso part')
       return line
      }
      window.fieldChecks={digit,shoulder,lateral,crown,trunkOrgan}
    }""", phone)
    failures = []
    cases = ['shoulder(1)', 'shoulder(2)', 'lateral(-1)', 'lateral(1)',
             'digit(1,0)', 'digit(2,4)', 'digit(5,0)', 'digit(6,2)',
             'crown()', 'trunkOrgan(true)', 'trunkOrgan(false)']
    import sys
    if '--digits' in sys.argv:
        cases=[x for x in cases if x.startswith('digit(')]
    if '--shoulders' in sys.argv:
        cases=[x for x in cases if x.startswith('shoulder(')]
    for case in cases:
        try:
            print('OK', label, case, ev('fieldChecks.' + case))
        except Exception as exc:
            failures.append(case)
            print('FAIL', label, case, exc)
    assert not failures, failures


run(check)
