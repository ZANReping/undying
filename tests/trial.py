"""Confirm the optional trial link never reads or writes normal game progress."""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

entry = 'http://localhost:3000/Undying.html'
page_source = Path(sys.argv[1]).read_bytes()
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--enable-unsafe-swiftshader'])
    tab = b.new_page()
    tab.set_default_timeout(160000)
    errors = []
    tab.on('pageerror', lambda e: errors.append(str(e)))
    def load(req):
        if req.request.is_navigation_request() and req.request.url.split('?')[0] == entry:
            return req.fulfill(body=page_source, content_type='text/html; charset=utf-8')
        errors.append(req.request.url[:128])
        req.abort()
    tab.route('**/*', load)
    tab.add_init_script("""{
        {const frame=requestAnimationFrame.bind(window);window.requestAnimationFrame=f=>f.name===\x27animate\x27?0:frame(f)}
        window.storageCalls=[]
        for(const name of ['setItem','getItem','clear','removeItem']){
          const old=Storage.prototype[name]
          Storage.prototype[name]=function(...args){
            window.storageCalls.push([name,args[0]])
            return old.call(this,...args)
          }
        }
    }""")
    tab.goto(entry)
    tab.wait_for_function('ready', polling=100)
    old = tab.evaluate("""()=>{
      s.coins=456;s.unlocked=[4];s.sound=false;s.pain=17;s.pinned=[12,3]
      save();return localStorage.getItem(key)
    }""")
    tab.goto(entry+'?trial=21&focus=wardrobe&top=classic&bottom=sailor&palette=3')
    tab.wait_for_function("ready&&dialog.open&&!!el('dressView')", polling=100)
    assert tab.evaluate("trial&&s.outfit==='classic-sailor'&&s.palette===3&&!storageCalls.length")
    tab.locator('#saveFit').click()
    tab.locator('#removeFit').click()
    assert tab.evaluate("s.outfit==='none'&&s.palette===0")
    tab.locator('#finishFit').click()
    tab.locator('#settings').click()
    assert tab.evaluate("!storageCalls.length&&s.lookbook.join()==='classic-sailor:3'")
    assert tab.evaluate('localStorage.getItem(key)') == old
    tab.get_by_text('返回正常游戏').click()
    tab.wait_for_url(entry)
    tab.wait_for_function("ready", polling=100)
    assert tab.evaluate("!trial&&s.coins===456&&s.pain===17&&s.outfit==='sailor'&&!s.lookbook.length")
    tab.goto(entry+'?trial=21&focus=outfit&top=sailor&bottom=gym&palette=1')
    tab.wait_for_function("ready", polling=100)
    assert tab.evaluate("trial&&!dialog.open&&s.outfit==='sailor-gym'&&s.palette===1&&!storageCalls.length")
    print('OK R21 wardrobe and dressed entry, no reads or writes, exact return route')
    tab.goto(entry+'?trial=15&focus=abdomen')
    tab.wait_for_function('ready', polling=100)
    assert tab.evaluate("trial && s.outfit==='underwear' && s.blade===3 && s.selected===0 && !s.marks.length")
    assert tab.evaluate('trial&&s.coins===0&&s.pain===0&&[4,5,6,7].every(unlocked)')
    tab.evaluate("""()=>{
       s.coins=777;s.outfit='classic';s.pain=98;s.marks.push({p:5,cut:false,x:281,y:423,i:2})
       save();settings()
    }""")
    assert tab.evaluate('storageCalls.length===0'), tab.evaluate('storageCalls')
    assert tab.evaluate('localStorage.getItem(key)') == old
    tab.goto(entry+'?trial=16&focus=stack')
    tab.wait_for_function('ready', polling=100)
    assert tab.evaluate("trial && dragMode && !grab && s.outfit==='gym' && !s.marks.length")
    assert tab.evaluate("""()=>{
      const low=rig[1].main,high=rig[2].main
      const step=n=>{for(let i=0;i<n;i++)simulate()}
      step(36)
      if(high.resting?.support!==low)return false
      const top=()=>nodeHeight(2,high.nodes[2])
      const height=top()
      const edge=low.edges[2],n=edge.a
      grab={c:low,edge,n,k:0,x:242,y:279,raise:48,roll:.05,startX:n.x,startY:n.y}
      step(58);grab=null;step(96)
      return !high.resting?.support && height-top()>4 && storageCalls.length===0
    }""")
    tab.goto(entry+'?trial=19&focus=wake')
    tab.wait_for_function('ready && !el("recover").hidden', polling=100)
    assert tab.evaluate("trial && isDown() && !s.marks.length && !storageCalls.length")
    tab.locator('#recover').click()
    assert tab.evaluate("!isDown() && s.health===100 && el('recover').hidden && !storageCalls.length")
    tab.goto(entry+'?trial=19&focus=thighs')
    tab.wait_for_function('ready', polling=100)
    assert tab.evaluate("trial && dragMode && s.outfit==='gym' && !s.marks.length && !storageCalls.length")
    tab.goto(entry+'?trial=19&focus=soft&part=colon')
    tab.wait_for_function('ready&&dialog.open&&!!organFocus?.study',polling=100)
    assert tab.evaluate("trial && organFocus.pick==='colon' && !el('sampleTools').hidden")
    tab.locator('#sampleLift').click()
    tab.locator('#close').click()
    tab.wait_for_function('!organFocus',polling=100)
    assert tab.evaluate("!storageCalls.length && !Object.keys(s.loose).length")
    print('OK manual recovery, thigh drag and sample trials without storage access')
    tab.goto(entry+'?trial=18&focus=drag')
    tab.wait_for_function('ready', polling=100)
    assert tab.evaluate('trial && dragMode && !grab && !s.pinned.length && !s.marks.length')
    assert tab.evaluate('''()=>{
      const c=rig[1].main,e=c.edges[2]
      for(let i=0;i<91;i++)simulate()
      return e.a.x>313&&e.a.y<165&&Math.abs(e.roll)<1.99&&!!c.resting
    }''')
    tab.locator('#allTools').click()
    tab.locator('[data-tool="12"] + .pin').click()
    assert tab.evaluate("s.pinned.join(',')==='12' && storageCalls.length===0")
    tab.locator('#closeTools').click()
    tab.goto(entry+'?trial=18&focus=sole')
    tab.wait_for_function('ready && dialog.open', polling=100)
    assert tab.evaluate("trial && inspector.mode===5 && inspector.plantar && !el('footPoses').hidden")
    tab.locator('#footPoses button').nth(2).click()
    tab.locator('.views button').nth(6).click()
    assert tab.evaluate("inspector.mode===6 && inspector.plantar && rig[6].main.edges.at(-1).foot.pose===2")
    tab.locator('#footPoses button').nth(5).click()
    assert tab.evaluate("!inspector.plantar && !storageCalls.length")
    tab.locator('#footPoses button').nth(6).click()
    assert tab.evaluate("inspector.medial && inspector.mode===6 && !inspector.plantar")
    tab.locator('.views button').nth(5).click()
    assert tab.evaluate("inspector.medial && inspector.mode===5 && !storageCalls.length")
    tab.locator('#close').click()
    tab.wait_for_function('!dialog.open && !inspector.medial')
    print('OK  isolated instep on both sides and close-view cleanup')
    tab.goto(entry+'?trial=16&focus=fit&dress=gym')
    tab.wait_for_function('ready && dialog.open', polling=100)
    assert tab.evaluate("trial && s.outfit==='gym' && inspector.mode===1 && inspector.torso")
    tab.locator('#fitPoses button').nth(3).click()
    assert tab.evaluate("s.outfit==='underwear' && storageCalls.length===0")
    original = tab.evaluate("Object.assign(inspector,{yaw:.37,pitch:-.12,roll:.58,zoom:.72})")
    tab.locator('#inspectOrgans').click()
    assert tab.evaluate("organFocus.yaw===.37&&organFocus.pitch===-.12&&organFocus.roll===.58")
    tab.evaluate("Object.assign(organFocus,{yaw:-1,zoom:1.42})")
    tab.locator('#inspectBody').click()
    assert tab.evaluate("inspector") == original
    assert tab.evaluate("!organFocus && s.outfit==='underwear' && !el('fitPoses').hidden")
    tab.locator('#close').click()
    tab.locator('#settings').click()
    assert tab.evaluate('storageCalls.length===0'), tab.evaluate('storageCalls')
    assert tab.evaluate('localStorage.getItem(key)') == old
    assert not tab.get_by_text('清除存档，重新开始').count()
    tab.get_by_text('返回正常游戏').click()
    tab.wait_for_url(entry)
    tab.wait_for_function('ready', polling=100)
    assert tab.evaluate('!trial&&s.coins===456&&s.pain===17&&unlocked(4)&&!unlocked(5)&&!s.marks.length')
    assert tab.evaluate("s.pinned.join(',')==='12,3' && +el('tools').firstElementChild.querySelector('button').dataset.tool===12")
    assert not errors, errors
    b.close()
    print('OK normal → full trial (zero storage accesses) → normal, same user progress')

