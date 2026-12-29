"""Restoration preserves one prop per separated connected component."""
from session import run, shot
from interactions import setup


def check(page, phone):
    ev = page.evaluate
    name = 'phone' if phone else 'desktop'
    page.set_default_timeout(100000)
    tap = page.touchscreen.tap if phone else page.mouse.click
    ev("s.coins=1420;shop('training')")
    (page.tap if phone else page.click)('#course-retain .tierBuy')
    shot(page,name+'-retain')
    assert ev("s.coins===320&&avatar.remnants.enabled()")
    p=ev("""()=>{
      dialog.close()
      window.out=(x,y,z,region)=>({point:[x,y,z],rotation:[0,0,0,1],region,rest:true,scale:[1,1,1]})
      s.loose={heart:out(399,216,23,3),leftEye:out(391,131,16,0)}
      avatar.loose.hydrate();place(399,216,326);useTool(11);avatar.render(1000)
      avatar.scene.updateMatrixWorld(true)
      return screenAt(399,216,23)
    }""")
    tap(*p)
    assert ev("""()=>{
      avatar.render(1017)
      return !s.loose.heart&&!!s.loose.leftEye&&s.remnants.length===1&&avatar.remnants.items.size===1
    }"""),ev('[s.remnants,s.loose]')
    assert ev("""()=>{
      s.footwear=barePair();s.footwear[0].sock='long';s.footwear[0].shoe='loafers'
      const m=(p,site)=>({p,i:7,x:314,y:site.y,cut:true,...site})
      s.marks=[m(4,trunkSite({region:3,y:192})),m(1,cutSite(1,204)),m(0,{id:0,neck:true,y:neckLine})]
      markRevision++;rebuildRig();drawWounds()
      const ink=avatar.patient.ink
      ink.begin(15,{color:'#3468dd',opacity:78})
      ink.strokeAt({anchor:[],region:1,x:248,y:231,depthZ:9},4)
      ink.end(true)
      avatar.render(1100)
      Object.assign(s,{health:0,coma:true});hud()
      return isDown()
    }""")
    (page.tap if phone else page.click)('#recover')
    result=ev("""async()=>{
      avatar.render(1300)
      const r=avatar.remnants
      const saved=await r.flush()
      if(saved.some(d=>d.status==='rejected'))throw Error('archive '+saved.map(d=>d.reason))
      if(r.warning)throw Error('Archive storage failed')
      if(isDown()||neckJoint.mark||s.marks.length||Object.keys(s.loose).length)throw Error('Regeneration failed')
      const p=[...r.items.values()]
      if(p.length!==5)throw Error(p.map(a=>a.label).join(','))
      const [f]=r.finishes.values(),atlas=f.inks.inkMap.value.image
      window.keptInk=()=>{
        const [batch]=avatar.remnants.finishes.values(),u=batch.inks
        const atlas=u.inkMap.value.image,box=u.inkBox.value
        const q=avatar.patient.ink.uv({anchor:[],region:1,x:248,y:231,depthZ:9})
        const page=atlas.getContext('2d'),i=Math.floor(q.u/64),j=Math.floor(q.v/64)
        const slot=page.getImageData(i,j,1,1).data
        const x=1+slot[0]*box.w+Math.floor((q.u%64)*box.z/64)
        const y=17+slot[1]*box.w+Math.floor((q.v%64)*box.z/64)
        const [r,g,b,a]=page.getImageData(x,y,1,1).data
        return slot[3]===255&&b>200&&g>93&&r<60&&Math.abs(a-199)<=1
      }
      if(r.finishes.size!==1||f.uses!==3||atlas.width!==258||atlas.height!==274||!keptInk())
       throw Error('expected a single 4x pigment tile and a 16-row index shared by the three pieces')
      for(let j=0;j<8;j++)avatar.ward.props.tick()
      for(const a of p)if(!a.group.children.every(o=>o.geometry.attributes.position.array.every(Number.isFinite)))throw Error(a.label)
      setTraining('retain',0);save()
      return p.map(a=>[a.label,a.group.children.length])
    }""")
    print('OK',name,'distinct pieces',result)
    saved_check=ev("keptInk.toString()")
    page.reload()
    page.wait_for_function('ready',polling=100)
    setup(page)
    received=ev("""async()=>{
      const r=avatar.remnants
      await r.ready
      if(r.warning||r.enabled())throw Error('Disabled upgrade on reload')
      const [f]=r.finishes.values()
      if(r.finishes.size!==1||f.uses!==3||f.inks.hasInk.value!==1)throw Error('missing shared pigment')
      place(314,297,1340);avatar.render(3000)
      const p=[...r.items.values()]
      if(r.capture())throw Error('disabled training')
      return p.map(a=>[a.label,a.group.children.length])
    }""")
    assert received==result,received
    assert ev("("+saved_check+")()")
    shot(page,name+'-kept')
    assert ev("""()=>{
      const p=avatar.ward.props,r=avatar.remnants,a=[...r.items.values()][0],x=a.pos.x
      p.begin(a,a.pos);p.move(x+148,a.pos.y,80);p.turn(new THREE.Vector3(1,0,0),.93)
      for(let i=0;i<20;i++)p.tick()
      if(a.pos.x<x+95||Math.abs(a.q.x)<.24)return false
      p.release();r.clear();save()
      return !r.items.size&&!r.finishes.size&&!s.remnants.length&&p.list.length===18
    }""")
    print('OK',name,'IndexedDB reload, off/on state, rotation, removal')


run(check)
