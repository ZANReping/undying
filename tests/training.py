"""Purchase, downgrade, migration, drawer, HUD caps and fatal tolerance."""
from session import run, shot


def check(page, phone):
    ev = page.evaluate
    label = 'mobile' if phone else 'desktop'
    click = page.tap if phone else page.click
    click('#allTools')
    page.keyboard.press('PageDown')
    pos = ev('el("tools").scrollTop')
    assert pos > 0
    click('#closeTools')
    click('#toolFold')
    assert ev('s.folded && el("quickTools").hidden && el("toolFold").ariaExpanded==="false"')
    shot(page, label+'-fold')
    if phone:
        assert ev("""()=>{
          const r=bay.getBoundingClientRect(),u=renderArea.getBoundingClientRect()
          return r.height>r.width*1.26 && Math.abs(r.bottom-innerHeight)<1 &&
            Math.abs(u.width-u.height)<1 && Math.abs(u.x+u.width/2-innerWidth/2)<1
        }""")
    ev("place(294,423,284);avatar.render(1145)")
    xy = ev("screenAt(287,411,6)")
    (page.touchscreen.tap if phone else page.mouse.click)(*xy)
    assert ev("""pt=>{
       const pending=actions.pending,r=el('bladePin').getBoundingClientRect()
       return pending&&Math.hypot(r.x+r.width/2-pt[0],r.y+r.height/2-pt[1])<3&&
        Math.abs(pending.q.x-287)<3&&Math.abs(pending.q.y-411)<4&&!s.marks.length
    }""",xy),ev("[actions.pending?.q.x,actions.pending?.q.y]")
    shot(page,label+'-fold-pin')
    click('#bladeCancel')
    ev("avatar.controls.reset();avatar.render(1150)")
    click('#toolFold')
    assert ev('!s.folded && !el("quickTools").hidden && el("toolBoxPanel").hidden')
    # The drawer reveals the active tool independently of the strip.
    click('#allTools')
    assert ev("el('tools').scrollTop<1 && document.querySelector('.tool.selected').dataset.tool==='0'")
    click('#closeTools')
    page.keyboard.press('h')
    page.keyboard.press('0')
    page.keyboard.press('h')
    assert ev("""()=>{
      const rect=el('quickTools').getBoundingClientRect(),b=$('[data-quick="9"]').getBoundingClientRect()
      return s.selected===9 && b.width>0 && Math.abs(b.left+b.width*.5-rect.left-rect.width*.5)<1
    }""")
    ev('s.coins=20000;hud()')
    click('#shop')
    click('#shopTraining')
    click('#course-health .tierBuy')
    assert ev('vitalCap("health")===140&&s.health===140&&s.coins===19810')
    shot(page, label+'-shop')
    assert ev("""()=>{
      for(const k in courses){
        const a=el('course-'+k),price=el('shopCoins')
        while(!a.querySelector('.tierBuy').disabled)a.querySelector('.tierBuy').click()
        if(price.textContent!==money(s.coins))return false
      }
      return s.coins===20000-Object.values(courses).flatMap(c=>c.prices).reduce((a,b)=>a+b,0)
        &&s.health===300&&s.mind===200&&vitalCap('pain')===200&&s.training.fatal.active===5&&s.level===3
    }""")
    assert ev('el("course-fatal").querySelector("output").textContent.includes("大脑")')
    click('#course-fatal .tierDown')
    assert ev('s.training.fatal.active===4 && !el("course-fatal").querySelector("output").textContent.includes("大脑") && el("course-fatal").querySelector("output").textContent.includes("心脏")')
    click('#course-fatal .tierUp')
    assert ev('s.training.fatal.active===5')
    balance = ev('s.coins')
    ev('s.health=282;s.pain=174;hud()')
    click('#course-health .tierDown')
    assert ev('s.health===260&&s.training.health.held===22')
    click('#course-health .tierUp')
    assert ev('s.health===282')
    ev("""()=>{
      for(const k in courses){
        const input=el('course-'+k).querySelector('input')
        input.value=0;input.dispatchEvent(new Event('input'))
      }
    }""")
    assert ev('s.health===100&&s.pain===100&&s.mind===100&&!s.training.fatal.active&&!s.level')
    click('#close')
    click('#toolFold')
    page.reload()
    page.wait_for_function("ready", polling=100, timeout=100000)
    assert ev('s.folded&&el("quickTools").hidden&&s.training.health.held===182')
    assert ev("""()=>{
      for(const k in courses)setTraining(k,s.training[k].bought)
      hud()
      return s.health===282&&s.mind===200&&s.pain===174&&el('health').ariaValueMax==='300'&&s.level===3
    }""")
    assert ev('s.coins') == balance
    shot(page, label+'-full')
    sizes = [(320, 620), (390,844)] if phone else [(1320,900),(844,390)]
    for width, height in sizes:
        page.set_viewport_size(dict(width=width, height=height))
        for folded in (True, False):
            fit = ev("""f=>{
              toolbox.fold(f)
              const ids=['power','shop','toolFold','info','sell','pain','health','mind','income']
              return ids.filter(k=>{
                const b=el(k),r=b.getBoundingClientRect()
                return b.scrollWidth>b.clientWidth+2||r.right>innerWidth+2||r.left<0
              })
            }""", folded)
            assert not fit, (width, folded, fit)
    assert ev("""()=>{
      s.sound=false
      for(const [y,minimum] of [[192,1],[155,2],[105,3]]){
        for(const level of [minimum,minimum-1]){
          s.marks=[];s.health=300;s.mind=200;s.pain=0;s.coma=false;markRevision++;rebuildRig()
          setTraining('fatal',level)
          s.unlocked=[7];s.selected=7;cooldown=0
          const p=minimum===3?0:3
          apply(314,y,{p,x:314,y,region:p})
          if(s.marks.length!==1||!s.marks[0].cut||isDown()!==(level<minimum)||s.health!==(level<minimum?0:274))return false
          if(level===minimum){
            if(minimum===3){
             const oldMotion=s.motion
             s.motion=true
             const n=spine.head
             const vitals=()=>JSON.stringify([s.health,s.mind,s.pain,s.coma,hitAt,heal,reaction,faceState.biteAge,faceState.biteForce,
               n.x,n.y,n.px,n.py,n.spin,n.vz,legReflex])
             const before=vitals(),toward=n.vz
             s.selected=2
             for(const [p,y] of [[3,133],[1,230],[8,550],[0,neckLine]]){
              cooldown=0
              apply(314,y,{p,y,x:314,region:root(p),cap:p===0?{free:true,y}:undefined})
             }
             if(applyOrganLoss({key:'heart',center:{y:142}})||vitals()!==before)return false
             cooldown=0;apply(314,72,{p:0,x:314,y:72,region:0})
             if(s.health!==263||isDown()||!(n.vz>toward))return false
             s.motion=oldMotion
            }
            const hp=s.health
            setTraining('fatal',minimum-1);hud()
            if(!isDown()||el('recover').hidden||s.fatalReserve!==hp)return false
            setTraining('fatal',minimum);hud()
            if(isDown()||!el('recover').hidden||s.health!==hp)return false
          }
        }
      }
      setTraining('retain',0);recover()
      s.marks=[{cut:true,torso:true,y:162}];s.loose={section:{slice:{root:'heart',lo:100,hi:162,path:[]}}}
      setTraining('fatal',4)
      if(isDown()||currentFatalLevel()!==4)return false
      setTraining('fatal',3)
      if(!s.coma||s.fatalReserve!==300)return false
      setTraining('health',1)
      if(s.health!==0||s.fatalReserve!==140||s.training.health.held!==160)return false
      setTraining('health',5);setTraining('fatal',4)
      if(s.health!==300||isDown())return false
      s.marks.push({cut:true,neck:true})
      setTraining('fatal',3)
      if(isDown()||currentFatalLevel()!==3)return false
      s.loose.rightBrain={region:0};setTraining('fatal',4)
      if(!s.coma||currentFatalLevel()!==5)return false
      setTraining('fatal',5)
      if(isDown())return false
      s.health=0;s.coma=true
      setTraining('fatal',2);setTraining('fatal',5)
      if(!isDown()||s.fatalReserve)return false
      recover()
      return s.health===300&&s.mind===200&&s.pain===0&&!s.coma
    }""")
    ev("localStorage.setItem(key,JSON.stringify({marks:[],coins:39,level:2,health:74}))")
    page.reload()
    page.wait_for_function("ready", polling=100, timeout=100000)
    assert ev("s.level===2&&s.training.amp.bought===2&&s.coins===39&&s.health===74&&!s.folded")
    ev("localStorage.setItem(key,JSON.stringify({marks:[],coins:1024,training:{fatal:{active:2,bought:3}}}))")
    page.reload()
    page.wait_for_function("ready", polling=100, timeout=100000)
    assert ev("s.training.fatal.bought===3&&s.training.fatal.active===2&&s.coins===1024")
    print('OK', label, 'drawer, full upgrade matrix, reversible levels, legacy save and fatal thresholds')


if __name__ == '__main__':
    run(check)

