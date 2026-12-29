"""Optional integration test. Serve the bundle from memory, reject every other request."""
import argparse
import math
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ENTRY = 'http://localhost:3000/offline'
MODES = ['sailor', 'classic', 'gym', 'underwear']


def launch_page(browser, document, touch_gl=False, unsupported=False):
    phone = unsupported or touch_gl
    viewport = dict(width=390, height=844) if phone else dict(width=1320, height=900)
    page = browser.new_page(viewport=viewport, has_touch=phone, is_mobile=touch_gl,
                            service_workers='block')
    page.set_default_timeout(160000)
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))

    def check_console(msg):
        if msg.type != 'error':
            return
        if unsupported and msg.text.startswith(('THREE.WebGLRenderer: Error creating WebGL context',
                                           '3D 初始化失败')):
            return
        errors.append(msg.text[:500])

    def route(req):
        if req.request.url == ENTRY and req.request.is_navigation_request():
            return req.fulfill(content_type='text/html; charset=utf-8', body=document)
        errors.append('External request ' + req.request.url[:150])
        req.abort()

    page.on('console', check_console)
    page.route('**/*', route)
    if unsupported:
        page.add_init_script("""{
          const original = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function(type, ...args){
            if(/webgl/.test(type))return null;
            return original.call(this,type,...args)
          }
        }""")
    # Step the real renderer explicitly to test a large jump in wall time.
    page.add_init_script("{const frame=requestAnimationFrame.bind(window);window.requestAnimationFrame=f=>f.name===\x27animate\x27?0:frame(f)}")
    page.goto(ENTRY)
    page.wait_for_function('wardLoader.failed||ready', polling=100)
    if unsupported:
        assert page.evaluate("wardLoader.failed && !ready && !avatar && el('game').inert && !el('retry').hidden && !localStorage.length")
        return page, errors
    assert page.evaluate("ready && !el('game').inert && el('loading').hidden && !el('base') && avatar.patient.map.image.width"), (errors, page.locator("#loadNote").text_content())
    page.evaluate("""()=>{
      {const frame=requestAnimationFrame.bind(window);window.requestAnimationFrame=f=>f.name===\x27animate\x27?0:frame(f)}
      faceState.next=Infinity;faceState.started=-2000;s.sound=false
      renderFigure(100)
    }""")
    return page, errors


def wardrobe(page, mobile=False):
    if mobile:
        page.locator('#wardrobe').tap()
    else:
        page.keyboard.press('c')
    element = 'img'
    items = page.locator('.look ' + element)
    assert items.count() == len(MODES)
    page.wait_for_function("""[...document.querySelectorAll('.look img')]
            .every(im=>im.complete && im.naturalWidth===414 && im.naturalHeight===600)""", polling=100)
    assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
    for i, name in enumerate(MODES + ['sailor']):
        if i:
            page.locator('#wardrobe').click()
        card = page.locator('.look').nth(i % 4)
        if mobile:
            card.tap()
        else:
            card.click()
        assert page.evaluate("s.outfit") == name
        assert page.evaluate("""()=>{
          renderFigure(110)
          const geo = avatar.patient.mesh.geometry
          return geo.drawRange.count>0 && geo.attributes.position.array.every(Number.isFinite)
        }""")
    print(f'OK  all wardrobe cards in {element} mode')


def split_and_restore(page):
    result = page.evaluate("""()=>{
      s.unlocked.push(7)
      const pick={p:1,c:rig[1].main,x:255,y:210}
      select(7);apply(255,210,pick);renderFigure(performance.now())
      if(!rig[1].detached)throw Error('Missing detached segment')
      select(11);cooldown=0;apply(255,210,{...pick,c:rig[1].main})
      const start=growing[1].start,y=growing[1].endY
      el('wardrobe').click()
      renderFigure(start+560)
      const middle=growing[1].endY
      if(middle<=y||middle>=joints[1][3])throw Error('Wrong length during regrowth')
      avatar.patient.update(start+560,s.outfit==='sailor')
      const pos=avatar.patient.mesh.geometry.attributes.position.array
      if(!pos.every(Number.isFinite))throw Error('Invalid regrowth pose')
      dialog.close()
      renderFigure(start+1200)
      return !rig[1].detached&&!growing[1]&&avatar.patient.sections.stats.used===0
    }""")
    assert result
    print('OK  split, regrowth under a dialog, and restored geometry')


def equipment(page):
    ev = page.evaluate
    ev("""()=>{
      window.projection=(x,y,z)=>{
        const p=new THREE.Vector3(x,-y,z).project(avatar.controls.camera)
        const b=renderArea.getBoundingClientRect()
        return [b.left+(p.x+1)*b.width/2,b.top+(1-p.y)*b.height/2]
      }
      avatar.controls.reset()
      renderFigure(5100)
    }""")

    def drag(key, x, y, z, dx, dy):
        start = ev('projection(' + f'{x},{y},{z})')
        end = ev('projection(' + f'{x+dx},{y+dy},{z})')
        page.mouse.move(*start)
        page.mouse.down()
        assert ev('avatar.controls.carrying?.key') == key, key
        page.mouse.move(*end, steps=4)
        page.mouse.up()
        assert ev('k=>!!s.layout[k]&&el("layoutHome").classList.contains("moved")&&!avatar.controls.carrying', key)

    count = ev('s.taps')
    drag('supply', 103, 332, -26, 27, 87)
    drag('monitor', 520, 161, 53, -28, 66)
    drag('iv', 130, 114, 106, -44, 72)
    drag('chart', 598, 412, -61, 6, -54)
    assert ev('s.taps') == count
    ev('avatar.controls.state.turn=.67;renderFigure(5200)')
    page.keyboard.press('Shift+r')
    assert ev('!Object.keys(s.layout).length&&!el("layoutHome").classList.contains("moved")&&avatar.controls.state.turn===.67')
    ev('avatar.controls.reset();renderFigure(5600)')
    page.set_viewport_size(dict(width=390, height=844))
    # At the new portrait home framing this cart is under the left rail.
    # Exercise the same overview and restore actions as a phone player.
    page.locator('#roomView').click()
    ev('roomFrame.resize();renderFigure(5700)')
    assert ev("avatar.controls.state.distance>2000")
    drag('supply', 103, 332, -26, 24, -43)
    page.locator('#layoutHome').click(timeout=12000)
    assert ev('!Object.keys(s.layout).length&&!el("layoutHome").classList.contains("moved")')
    page.set_viewport_size(dict(width=1320, height=900))
    page.locator('#homeView').click()
    ev('roomFrame.resize();renderFigure(5800)')
    assert ev("avatar.controls.state.distance<2000")
    drag('iv', 130, 114, 106, -27, 66)
    print('OK  four equipment drags, no tool hit, keyboard and narrow-screen reset')


def manual_recovery(page, mobile=False):
    ev = page.evaluate
    ev("""()=>{
      Object.assign(s,{health:0,mind:27,coma:false,revive:Date.now()-50000,
        coins:129,power:252,marks:[],sound:false,detail:false,unlocked:[5,7],
        outfit:'gym',taps:0,cycles:0})
      save()
    }""")
    layout = ev('JSON.stringify(s.layout??{})')
    page.reload()
    page.wait_for_function("ready&&avatar.patient.map.image.width", polling=100)
    if not mobile:
        page.wait_for_function('avatar?.patient?.map.image?.width', polling=100)
        assert ev('JSON.stringify(avatar.ward.fixtures.layout())') == layout
    ev("""()=>{
      window.put=(id,y,i,pick=null)=>{
       select(i);cooldown=0
       apply(120,250,pick||{x:bindX(id,y),y,p:id,c:segmentAt(id,y)})
       for(let j=0;j<12;j++)simulate()
      }
      animate(1000)
      if(!isDown()||el('recover').hidden||'revive' in s)throw Error('Old revival timer survived')
      put(1,178,7);put(1,249,7);put(1,214,7)
      put(1,221,3);put(1,215,2)
      animate(95000)
      if(!s.coma||s.taps!==5||rig[1].parts.length!==4||s.marks.length!==5)
       throw Error('Lost post-coma interactions')
    }""")
    if not mobile:
        ev("""()=>{
          const sec=avatar.patient.sections,mesh=avatar.patient.mesh
          const V=mesh.geometry.attributes.position.array
          const v=i=>new THREE.Vector3().fromArray(V,3*i)
          const targets=[]
          // Both sides of a single plane must address distinct fragments,
          // even if their centres project to nearly the same point.
          for(const free of [false,true]){
           const piece=sec.pieces.find(p=>p.side.id===1&&p.side.y===214&&p.side.free===free)
           const face={a:piece.centre,b:piece.loop[1].rings.at(-1).v,c:piece.loop[2].rings.at(-1).v}
           const pick=mesh.userData.pick({face,point:mesh.localToWorld(v(piece.centre))})
           if(pick.cap?.y!==214||pick.cap.free!==free||pick.c!==rig[1].parts[free?2:1])
            throw Error('Incorrect cap or fragment')
           targets.push(pick)
           const tile=sectionTile(1,1,free)
           const preview=()=>impactMap.getImageData(32+64*tile,672,1,1).data[3]
           select(5);cooldown=0
           const before=s.taps
           actions.begin(120,250,pick)
           actions.tick(actions.active.start+360)
           if(!preview()||s.taps!==before)throw Error('Missing or committed face preview')
           actions.cancel()
           if(preview()||s.taps!==before)throw Error('Cancelled face preview retained')
           put(1,214,5,pick)
           if(!impactMap.getImageData(32+64*tile,672,1,1).data[3])throw Error('Lost cap hit')
          }
          // An intervening surface interaction must not heal either rim.
          put(1,217,9)
          if(s.marks.filter(m=>m.cap).length!==2)throw Error('Cap erased through skin')
          put(1,214,9,targets[0])
          if(s.marks.filter(m=>m.cap).length!==1||!s.marks.find(m=>m.cap).cap.free)
           throw Error('Wrong side treated')
          put(1,214,5,targets[0])
          put(1,224,0,{x:bindX(1,224),p:1,y:224,c:segmentAt(1,224),back:true})
          if(!s.marks.at(-1).back)throw Error('Lost rear hit')
          put(1,226,7)
          if(s.marks.at(-1).cut)throw Error('Overlapping planes')
          animate(120000)
        }""")
    count = ev('s.taps')
    keep = ev('[s.coins,s.power,s.outfit,s.total,s.unlocked]')
    # Save/load the actual damaged character, including detached pieces.
    page.reload()
    page.wait_for_function("ready&&avatar.patient.map.image.width", polling=100)
    if not mobile:
        page.wait_for_function('avatar?.patient?.map.image?.width', polling=100)
    ev('animate(190000)')
    assert ev('isDown()&&s.coma&&!el("recover").hidden&&rig[1].parts.length===4')
    assert ev('s.taps') == count
    button = page.locator('#recover')
    bounds = button.bounding_box()
    bay = page.locator('#bay').bounding_box()
    assert bounds['x'] > bay['x']+.55*bay['width']
    assert bounds['y'] > bay['y']+.55*bay['height']
    if mobile:
        button.tap()
    else:
        button.click()
    ev("animate(192000)")
    assert ev('[s.coins,s.power,s.outfit,s.total,s.unlocked]') == keep
    assert ev("!isDown()&&s.cycles===1&&s.health===100&&s.mind===100&&s.pain===0&&"
              "el('recover').hidden&&s.marks.length===0&&rig[1].parts.length===1")
    ev("""()=>{
       s.mind=2;select(2);cooldown=0;apply(314,150,{p:3,x:314,y:150,c:spine})
       if(!isDown()||s.health<=0||el('recover').hidden)throw Error('Missed mental collapse')
       select(10);cooldown=0;apply(314,150,{p:3,x:314,y:150,c:spine})
       if(!isDown()||s.mind<=0)throw Error('Incidental healing revived character')
       animate(300000)
    }""")
    button.tap() if mobile else button.click()
    assert ev('!isDown()&&s.cycles===2')
    print('OK  expired save, persistent coma, repeated cuts and manual recovery')


def neck_and_pose(page, mobile=False):
    # Use the real scene ray and the true CSS dimensions for entry points.
    ev = page.evaluate
    ev("""()=>{
      avatar.controls.reset()
      s.motion=true;s.detail=false;s.sound=false;s.outfit="sailor"
      if(!s.unlocked.includes(7))s.unlocked.push(7)
      select(7);cooldown=0
      for(let j=0;j<65;j++)simulate()
      renderFigure(301000)
      window.projectTap=(x,y,z)=>{
        const b=renderArea.getBoundingClientRect()
        const p=new THREE.Vector3(x,-y,z).project(avatar.controls.camera)
        return [b.left+(p.x+1)*b.width/2,b.top+(1-p.y)*b.height/2]
      }
    }""")
    if not mobile:
        begin = ev("projectTap(243,263,-13)")
        end = ev("projectTap(313,195,45)")
        page.mouse.move(*begin)
        page.mouse.down(button='right')
        assert ev('grab?.c===rig[1].main')
        page.mouse.move(*end, steps=5)
        ev('for(let i=0;i<75;i++)simulate();renderFigure(301250)')
        page.mouse.up(button='right')
        displacement = ev("""()=>{
          const c=rig[1].main,n=c.nodes[2],u=n.x,v=n.y
          for(let i=0;i<180;i++)simulate()
          if(!c.resting||nodeHeight(1,n)<20)throw Error("Lost support")
          return Math.hypot(u-n.x,v-n.y)
        }""")
        assert displacement < 14, displacement
        print('OK  pointer release over the body, planar shift', round(displacement, 2))
        # Clear previous interactions and start from the neutral view.
        ev("""()=>{
          for(const id of ids)delete rig[id]
          rebuildRig()
          for(let i=0;i<60;i++)simulate()
          renderFigure(301500)
        }""")
        page.mouse.move(*ev("projectTap(314,86,25)"))
        assert '颈部' not in page.locator('#reticle').inner_text()
    point = ev('projectTap(314,105,24)')
    if mobile:
        page.touchscreen.tap(*point)
    else:
        page.mouse.move(*point)
        assert '颈部' in page.locator('#reticle').inner_text()
        page.mouse.click(*point)
    assert ev("""()=>{
      const c=actions.active
      if(!c||c.i!==7||c.duration<1500||neckJoint.mark)return false
      const taps=s.taps
      actions.tick(c.start+c.duration*.65)
      if(neckJoint.mark||s.taps!==taps||el('toolProgress').hidden)return false
      actions.tick(c.start+c.duration+1)
      return neckJoint.mark?.neck&&s.health===0&&isDown()&&!el('recover').hidden&&s.taps===taps+1
    }""")
    ev('for(let i=0;i<90;i++)simulate();renderFigure(302000)')
    if not mobile:
        assert ev('avatar.patient.sections.pieces.filter(p=>p.side.id===0).length===2')
        start = ev('projectTap(spine.head.x,spine.head.y+5,spine.head.z+27)')
        end = ev('projectTap(326,226,96)')
        page.mouse.move(*start)
        page.mouse.down(button='right')
        assert ev('grab?.n===spine.head')
        # The default camera is tilted. A straight screen drag here would
        # push into the shoulder. Lift clear of it before crossing the torso.
        z = ev('spine.head.z')
        page.mouse.wheel(0, -620)
        page.wait_for_function("grab?.raise>60", polling=100)
        ev("for(let i=0;i<35;i++)simulate();renderFigure(302250);showTurns()")
        assert ev('spine.head.z') > z + 50 and page.locator('#turnPad').is_visible()
        page.mouse.move(*end, steps=5)
        ev("for(let i=0;i<62;i++)simulate();renderFigure(302500)")
        page.mouse.up(button='right')
        assert ev("spine.head.y>130&&Math.abs(spine.neck.y-111)<5")
    ev("""()=>{
      const state=()=>JSON.stringify([s.health,s.mind,s.pain,s.coma,hitAt,heal,reaction,spine.neck.px])
      const before=state(),hits=s.taps
      select(2,true);cooldown=0
      apply(314,165,{x:314,y:165,c:spine,n:trunk.upper,p:3})
      cooldown=0
      apply(314,neckLine,{x:314,y:neckLine,c:spine,n:spine.neck,p:0,
                            cap:{y:neckLine,free:true,u:0,v:0}})
      if(state()!==before||s.taps!==hits+2)throw Error('Detached torso changed the patient')
      select(7,true)
      cooldown=0
      const old=neckJoint.mark
      apply(314,106,{x:314,y:106,c:spine,n:spine.neck,p:3})
      if(neckJoint.mark!==old||cutsFor(0).length!==1)throw Error('Duplicate neck split')
      s.outfit='classic';save()
    }""")
    page.reload()
    page.wait_for_function('ready&&avatar.patient.map.image.width', polling=100)
    if not mobile:
        page.wait_for_function('avatar?.patient?.map.image?.width', polling=100)
    ev('s.sound=false;animate(310000)')
    assert ev("isDown()&&s.outfit==='classic'&&neckJoint.mark?.neck")
    ev("""()=>{
      select(11);cooldown=0;apply(314,106,{x:314,y:106,p:3,c:spine,n:spine.neck})
      renderFigure(311000)
      if(neckJoint.mark||!isDown()||Math.abs(spine.head.x-314)>3)throw Error('Incorrect reconnection')
      select(7);cooldown=0;apply(314,106,{p:3,x:314,y:106,c:spine})
      if(!neckJoint.mark)throw Error('Cannot interact again')
    }""")
    button = page.locator('#recover')
    button.tap() if mobile else button.click()
    assert ev('!isDown()&&!neckJoint.mark&&!s.marks.length&&s.health===100')
    print('OK  neck hit, outfit change, persistence, regrowth, manual recovery')


def detached_damage(page, mobile=False):
    ev = page.evaluate
    ev("""()=>{
      s.unlocked=[4,5,6,7];s.motion=true;s.detail=false;s.sound=false
      const hit=(i,q)=>{
        select(i,true);cooldown=0
        const count=s.taps,energy=s.power
        apply(180,220,q)
        if(i<8&&(s.taps!==count+1||s.power<=energy||s.marks.at(-1)?.i!==i))
          throw Error('Lost local feedback')
      }
      const state=()=>JSON.stringify([s.health,s.mind,s.pain,s.coma,hitAt,
          flashPoint,heal,reaction,spine.neck.px,spine.head.px])
      hit(7,{x:262,y:178,p:1,c:rig[1].main})
      if(s.health!==74||s.mind!==83||s.pain!==48)throw Error('Lost initial hit')
      const free=rig[1].detached,before=state(),x0=free.nodes[1].px
      for(let i=0;i<7;i++)hit(i,{p:9,x:241,y:280,c:free,back:!!(i%2)})
      hit(7,{p:1,x:255,y:218,c:free})
      if(free.nodes[1].px===x0||rig[1].parts.length!==3||state()!==before)
        throw Error('Detached impacts or later split changed the patient')
      // Both faces of the second cut and only the far face of the first
      // are loose. Exercise the bind-space fallback without a chain.
      for(const [y,free] of [[218,false],[218,true],[178,true]])
        hit(2,{x:bindX(1,y),y,p:1,cap:{y,free,u:0,v:0}})
      if(state()!==before)throw Error('Wrong owner of detached face')
      hit(0,{x:262,y:178,p:1,cap:{y:178,free:false,u:0,v:0}})
      if(s.health!==70||s.mind!==80||s.pain!==58)throw Error('Attached face immune')
      hit(7,{x:344,y:470,p:6,c:rig[6].main})
      const leg=state()
      hit(5,{p:8,x:345,y:554});hit(7,{p:8,x:344,y:530})
      if(state()!==leg||rig[6].parts.length!==3)throw Error('Free foot affected body')
      s.mind=1;s.health=1;s.pain=17;save()
    }""")
    page.reload()
    page.wait_for_function("ready&&avatar.patient.map.image.width", polling=100)
    if not mobile:
        page.wait_for_function('avatar?.patient?.map.image?.width', polling=100)
    ev("""()=>{
      s.sound=false
      for(let i=0;i<40;i++)simulate()
      renderFigure(510000)
      const part=rig[1].parts[2],a=part.nodes.at(-2),b=part.nodes.at(-1)
      const x=(a.x+b.x)/2,y=(a.y+b.y)/2
      const ctl=avatar.controls,point=new THREE.Vector3(x,-y,(nodeHeight(1,a)+nodeHeight(1,b))/2)
      ctl.reset(true)
      const projected=point.project(ctl.camera)
      let q
      for(let da=0;da<=16&&q?.c!==part;da+=2)for(let i=0;i<16&&q?.c!==part;i++){
       q=ctl.hit((projected.x+1)*313.5+da*Math.sin(i*.393),(1-projected.y)*313.5+da*Math.cos(i*.393))
      }
      if(q?.c!==part)throw Error('Lost posed fragment')
      const count=s.taps
      cooldown=0;select(6,true);apply(x,y,q)
      if(isDown()||s.health!==1||s.mind!==1||s.pain!==17||s.taps!==count+1)
        throw Error('Detached hit after reload')
      cooldown=0;select(11,true);apply(x,y,{x:241,y:282,p:9,c:part})
      if(rig[1].parts.length!==1||s.health!==36)throw Error('Regrowth unavailable')
      cooldown=0;select(1,true);apply(x,y,{x:241,y:282,p:9,c:rig[1].main})
      if(s.health!==30||s.mind!==5)throw Error('Regrown arm remained immune')
    }""")
    print('OK  independent fragment hits, opposing faces, persistence and regrowth')


def presentation(page):
    """Check the page after a compositor frame, including the post-effect route."""
    assert page.evaluate("""()=>{
      const live=avatar.renderer.domElement,overlay=el('figure')
      const visible=canvas=>getComputedStyle(canvas).display!=='none'
      if(!live.getContext || live.hidden || !overlay.hidden || !visible(live) || visible(overlay))return false
      const unit=el('unit').getBoundingClientRect(),view=live.getBoundingClientRect()
      if(Math.abs(unit.left-view.left)>1||Math.abs(unit.bottom-view.bottom)>1||
         view.width<unit.width-.5||view.height<unit.height-.5)return false
      s.pixel=true
      avatar.render(119)
      if(!live.hidden||overlay.hidden||visible(live)||!visible(overlay))return false
      const pixels=overlay.getContext('2d').getImageData(overlay.width/2-13,overlay.height/2-13,26,26).data
      if(!pixels.some((v,i)=>i%4!==3&&v>40))return false
      s.pixel=false
      avatar.render(134)
      return !live.hidden&&overlay.hidden&&visible(live)&&!visible(overlay)
    }""")
    print('OK  direct WebGL crop, pixel post-processing and restoration')


def desktop(browser, document):
    page, errors = launch_page(browser, document)
    ev = page.evaluate
    presentation(page)
    wardrobe(page)
    ev("""()=>{
      el('orbit').click();panel.querySelectorAll('.views button')[2].click()
      inspector.yaw=-.82;renderFigure(143)
    }""")
    assert ev('!!el("modelView")&&inspector.mode===2')
    assert ev("el('wardView').hidden&&!el('figure').hidden&&getComputedStyle(el('wardView')).display==='none'")
    ev("""()=>{
      const row=el('eyePoses'),buttons=row.querySelectorAll('button')
      const original=JSON.stringify(s),blink=faceState.blink
      if(row.hidden||!el('footPoses').hidden)throw Error('Missing eyelid controls')
      const shape=(pose,time=0)=>{
       buttons[pose].click()
       const t=inspector.epoch+time
       avatar.render(t)
       return avatar.patient.mesh.geometry.attributes.position.array.slice()
      }
      const closed=shape(2)
      if(previewLids(0)!==1)throw Error('Closed lid command')
      buttons[4].click()
      if(inspector.zoom>.6||buttons[4].textContent!=='全脸')throw Error('Lid closeup')
      const half=shape(1)
      if(previewLids(0)!==.5||!closed.some((x,j)=>Math.abs(half[j]-x)>.03))
       throw Error('The lid mesh did not move')
      buttons[3].click()
      const t=inspector.epoch
      if(previewLids(t)!==0||previewLids(t+1600)!==1||previewLids(t+4800)!==1||previewLids(t+6730)!==0)
       throw Error('Slow blink cycle')
      if(!!(s.coma)||original!==JSON.stringify(s)||faceState.blink!==blink)
       throw Error('Preview changed game state')
    }""")
    print('OK  held lids and close-up, moving geometry, slow blink, intact live state')
    for index in (3, 4, 5, 6):
        ev("""i=>{
          panel.querySelectorAll('.views button')[i].click()
          renderFigure(149+i)
          const key=avatar.scene.children.find(light=>light.isDirectionalLight&&light.castShadow)
          if(inspector.mode!==i||key.shadow.camera.right>65)
            throw Error('Hand shadow projection did not follow viewer')
          const view=el('modelView'),row=el('footPoses')
          if(!el('eyePoses').hidden||inspector.lids)throw Error('Lid preview leaked')
          if(row.hidden!==(i<5))throw Error('Foot controls did not follow selected area')
          if(i>=5){
            const e=rig[i].parts.at(-1).edges.at(-1),keys=row.querySelectorAll('button')
            for(const q of [2,1,3,0]){
              keys[q].click()
              for(let n=0;n<32;n++)simulate()
              if(e.foot.pose!==q||keys[q].getAttribute('aria-pressed')!=='true')
                throw Error('Foot pose did not engage')
              if(q===2&&e.digits.some(r=>r[1].bend<.28))throw Error('Cannot flex all five toes')
              if(q===1&&e.digits.some(r=>r[0].bend>-.15))throw Error('Cannot extend all five toes')
              if(q===3&&e.digits[4].splay-e.digits[0].splay<.24)throw Error('Cannot spread toes')
            }
            keys[4].click();renderFigure(162+i)
            if(inspector.zoom>.53||keys[4].textContent!=='整足')throw Error('Forefoot zoom')
            keys[4].click()
            if(inspector.zoom!==1)throw Error('Full foot reset')
          }
          view.dispatchEvent(new WheelEvent('wheel',{deltaY:-180,cancelable:true}))
          if(inspector.zoom>=1)throw Error('Viewer zoom failed')
          panel.querySelector('.views .front').click()
          if(inspector.pitch||inspector.yaw||inspector.zoom!==1||inspector.mode!==i)
            throw Error('Front view should retain the selected hand')
        }""", index)
    print('OK  both hand and foot close-ups, lighting, zoom and front view')
    lit, dim = ev("""()=>{
      dialog.close();el('portrait').click();renderFigure(177)
      const key=avatar.scene.children.find(light=>light.isDirectionalLight&&light.castShadow)
      if(key.shadow.camera.right!==480)throw Error('Close-up shadow frustum leaked')
      const ctx=el('faceZoom').getContext('2d')
      function iris(){
        const pixels=ctx.getImageData(610,484,19,24).data
        let light=0
        for(let i=0;i<pixels.length;i+=4)light+=pixels[i]+pixels[i+1]+pixels[i+2]
        return light/(19*24*3)
      }
      const bright=iris(),lights=avatar.scene.children.filter(o=>o.isDirectionalLight&&o.visible)
      for(const light of lights)light.visible=false
      avatar.render(177)
      const dark=iris()
      for(const light of lights)light.visible=true
      dialog.close();renderFigure(211)
      return [bright,dark]
    }""")
    assert lit > dim + 4, (lit, dim)
    print(f'OK  lit and dim iris levels {lit:.1f} and {dim:.1f}')
    bounds = page.locator('#aimFrame').bounding_box()

    def at(x, y):
        return bounds['x'] + bounds['width'] * x / 627, bounds['y'] + bounds['height'] * y / 627

    ev("el('drag').click()")
    x, y = ev("""()=>{
      const p=new THREE.Vector3(243,-263,-18).project(avatar.controls.camera)
      return [(p.x+1)*313.5,(1-p.y)*313.5]
    }""")
    page.mouse.move(*at(x, y))
    page.mouse.down()
    page.mouse.move(*at(x-49, y-51))
    page.keyboard.press('q')
    page.keyboard.press('q')
    page.mouse.wheel(0, -150)
    page.wait_for_function("grab?.raise>10", polling=100)
    ev('for(let i=0;i<41;i++)simulate();renderFigure(400)')
    assert ev('grab?.c.id===1&&grab.c.roll<-.2&&grab.n.lift>10')
    page.mouse.up()
    ev('avatar.controls.reset();for(let i=0;i<110;i++)simulate();renderFigure(780);el("drag").click()')
    assert ev('!grab&&Math.abs(rig[1].main.roll)<.01')
    print('OK  WebGL viewer, face close-up, wrist lift, twist and release')
    split_and_restore(page)
    equipment(page)
    manual_recovery(page)
    neck_and_pose(page)
    detached_damage(page)
    assert not errors, errors
    page.close()


def touch_viewer(browser, document):
    """Pinch and rotate a live hand, then reset immediately after swiping."""
    page, errors = launch_page(browser, document, touch_gl=True)
    client = page.context.new_cdp_session(page)
    ev = page.evaluate
    ev('for(let i=0;i<72;i++)simulate()')
    page.locator('#orbit').tap()
    buttons = page.locator('.views button')

    def touch(event, *points):
        fingers = [dict(id=i, x=x, y=y) for i, (x, y) in enumerate(points)]
        client.send('Input.dispatchTouchEvent', dict(type='touch'+event, touchPoints=fingers))

    for w, h, hand in [(390, 844, 3), (844, 390, 4), (320, 568, 5), (568, 320, 5), (414, 896, 6)]:
        page.set_viewport_size(dict(width=w, height=h))
        buttons.nth(1).tap()
        outfit = page.locator('#fitPoses button')
        outfit.last.tap()
        assert ev("inspector.mode===1 && inspector.torso && !el('fitPoses').hidden")
        previous = ev("s.outfit")
        state = ev("JSON.stringify({...s,outfit:null})")
        viewpoint = ev("Object.assign(inspector,{yaw:.719,pitch:-.13,zoom:.848,roll:.174})")
        for i in [1,2,3,0]:
            outfit.nth(i).tap()
            assert ev("s.outfit") == MODES[i]
            assert ev("JSON.parse(localStorage.getItem(key)).outfit") == MODES[i]
            assert ev("inspector") == viewpoint
            assert ev("JSON.stringify({...s,outfit:null})") == state
            assert ev("dialog.scrollWidth<=dialog.clientWidth && dialog.scrollHeight<=dialog.clientHeight")
            assert ev("[...el('fitPoses').children].every(b=>b.scrollWidth<=b.clientWidth)")
            assert ev("el('viewerName').offsetHeight<=el('close').offsetHeight")
            if w==390 and i==3:
                ev("avatar.render(3290)")
        if w==390:
            page.locator('#inspectOrgans').tap()
            assert ev("organFocus.yaw===.719 && organFocus.pitch===-.13 && organFocus.roll===.174")
            page.locator('#organHome').tap()
            page.locator('#inspectBody').tap()
            assert ev("!organFocus && !el('fitPoses').hidden && inspector.torso")
            assert ev("inspector") == viewpoint
        outfit.nth(MODES.index(previous)).tap()
        buttons.nth(2).tap()
        assert ev("!inspector.torso && el('fitPoses').hidden && !el('eyePoses').hidden")
        poses = page.locator('#eyePoses button')
        poses.nth(2).tap()
        poses.nth(4).tap()
        assert ev("inspector.lids===2 && inspector.zoom<.6 && !el('eyePoses').hidden")
        state = ev('JSON.stringify(s)')
        poses.nth(5).tap()
        controls = page.locator('#globePoses button')
        assert ev("inspector.globe===0 && !el('globePoses').hidden && el('eyePoses').hidden")
        assert ev('dialog.scrollWidth<=dialog.clientWidth && dialog.scrollHeight<=dialog.clientHeight')
        controls.nth(1).tap()
        controls.nth(2).tap()
        assert ev("inspector.globe===1 && inspector.yaw===Math.PI")
        if w==390:
            ev("avatar.render(3490)")
            assert ev("!!el('modelView').eyeStamp")
        page.locator('.views .front').tap()
        assert ev('inspector.globe===1&&!inspector.yaw')
        controls.nth(3).tap()
        assert ev("inspector.lids===2 && inspector.globe===-1 && inspector.zoom<.6 && !el('eyePoses').hidden")
        assert ev('JSON.stringify(s)')==state
        assert ev('dialog.scrollWidth<=dialog.clientWidth && dialog.scrollHeight<=dialog.clientHeight')
        buttons.nth(hand).tap()
        assert ev('inspector.mode') == hand
        ev('renderFigure(1100)')
        assert ev('dialog.scrollWidth <= dialog.clientWidth && dialog.scrollHeight <= dialog.clientHeight')
        if hand >= 5:
            controls = page.locator('#footPoses button')
            controls.nth(2).tap()
            assert ev('rig[inspector.mode].main.edges.at(-1).foot.pose===2')
            controls.nth(4).tap()
            assert ev('inspector.zoom<.5')
            controls.nth(4).tap()
            assert ev('inspector.zoom===1')
        box = page.locator('#modelView').bounding_box()
        x, y = box['x']+box['width']/2, box['y']+box['height']/2
        touch('Start', (x-25, y), (x+25, y))
        touch('Move', (x-38, y), (x+38, y))
        touch('Move', (x-44, y), (x+44, y))
        touch('Move', (x-29, y-31), (x+29, y+31))
        touch('End')
        pinched = ev('inspector')
        assert .65 < pinched['roll'] < .93
        assert .48 < pinched['zoom'] < .76
        touch('Start', (x-40, y))
        touch('Move', (x+20, y+28))
        touch('End')
        rotated = ev('inspector')
        assert rotated['zoom'] == pinched['zoom']
        # A screen drag after rolling the view is expressed in the
        # camera's local basis, even when that reverses the pitch sign.
        c, sn = math.cos(pinched['roll']), math.sin(pinched['roll'])
        yaw = pinched['yaw'] + (60*c+28*sn)*.013
        pitch = max(-1.48,min(1.48,pinched['pitch']+(28*c-60*sn)*.007))
        assert abs(rotated['yaw']-yaw)<.045 and abs(rotated['pitch']-pitch)<.035, (pinched,rotated)
        page.locator('.views .front').tap()
        assert ev('inspector.zoom===1 && !inspector.pitch && !inspector.yaw && !inspector.roll')
        assert ev('inspector.mode') == hand
    page.locator('#close').tap()
    assert ev('!dialog.open')
    page.wait_for_function('[5,6].every(i=>rig[i].main.edges.at(-1).foot.pose===0)', polling=50)
    assert not errors, errors
    page.close()
    print('OK  mobile outfit changes at fixed angle, eye, hand and foot poses, pinch, orbit and reset at five sizes')


def startup_error(browser, document):
    page, errors = launch_page(browser, document, unsupported=True)
    assert page.locator('#loading').is_visible()
    assert 'WebGL' in page.locator('#loadNote').inner_text()
    page.keyboard.press('Space')
    assert page.evaluate('!s.taps && !localStorage.length')
    assert not errors, errors
    page.close()
    print('OK  no gameplay or storage writes without WebGL, retry offered')


def phone_game(browser, document):
    page, errors = launch_page(browser, document, touch_gl=True)
    presentation(page)
    for w, h in [(390, 844), (844, 390)]:
        page.set_viewport_size(dict(width=w, height=h))
        wardrobe(page, mobile=True)
        page.locator('#portrait').tap()
        page.evaluate("renderFigure(186);dialog.close()")
    split_and_restore(page)
    manual_recovery(page, mobile=True)
    neck_and_pose(page, mobile=True)
    detached_damage(page, mobile=True)
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file', nargs='?', type=Path, default=ROOT / 'dist' / 'Undying.html')
    args = parser.parse_args()
    data = args.file.read_bytes()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                             args=['--enable-unsafe-swiftshader'])
        startup_error(browser, data)
        phone_game(browser, data)
        desktop(browser, data)
        touch_viewer(browser, data)
        browser.close()
    print('OK  no external requests or unexpected errors')
