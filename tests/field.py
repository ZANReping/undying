"""R29 in-world controls on a mouse or touch screen, using actual hits."""
from session import run, shot


def check(page, phone):
    ev = page.evaluate
    click = page.touchscreen.tap if phone else page.mouse.click
    ev("""()=>{
      s.outfit='gym';s.detail=true;s.motion=true
      for(let j=0;j<35;j++)simulate()
      window.readyPose=(n=0)=>{
        while(n--)simulate()
        avatar.patient.update(performance.now()+2000,s.outfit==='sailor')
        avatar.remnants.separate();avatar.scene.updateMatrixWorld(true)
        return el('line').textContent
      }
      window.lab=(x,y,z=0)=>{
        const p=new THREE.Vector3(x,-y,z).project(avatar.controls.camera)
        return [(p.x+1)*313.5,(1-p.y)*313.5]
      }
      window.probe=(x,y,z=0)=>{
        const q=avatar.controls.hit(...lab(x,y,z),true)
        return q&&[q.p,q.x,q.y,q.depthZ,q.binding?.data.kind,q.item?.kind]
      }
      window.showTest=(x,y,z=12,d=230)=>{
        place(x,y,d);avatar.controls.state.center.z=z;avatar.controls.place()
        readyPose();renderFigure(performance.now()+2100)
      }
      showTest(254,226,0,300)
    }""")
    assert ev('tools.length===26 && avatar.field && document.querySelectorAll(".tool").length===26')
    def use(i):
        ev('i=>useTool(i)',i)
    def act(x,y,z=0,n=1):
        where=ev('p=>[probe(...p),screenAt(...p)]',[x,y,z])
        print('pick',where[0])
        click(*where[1])
        text=ev('n=>readyPose(n)',n)
        print(' ->',text)
        return text
    for i,key in enumerate('fgjkx',19):
        page.keyboard.press(key)
        assert ev('s.selected')==i
        # The carousel scrolls to a shortcut over several animation frames.
        page.wait_for_function("document.querySelector('#quickTools [aria-pressed=true]')?.offsetWidth>0")
    use(23)
    act(255,216,10)
    act(249,238,7)
    assert ev('avatar.field.live.size===2 && s.pain>0')
    ev('renderFigure(performance.now()+2000)')
    shot(page,'clips')
    pt=ev("()=>{const v=[...avatar.field.live.values()][0].spots[2];return screenAt(v.x,v.y,v.z)}")
    click(*pt);ev('readyPose()')
    assert ev('avatar.field.live.size===1')
    use(21)
    act(244,254,5)
    assert ev('avatar.field.live.size===2')
    ev("""()=>{
      const row=[...avatar.field.live.values()].find(x=>x.end)
      window.tether=row
      window.prior=tether.a.pos.clone()
      renderFigure(performance.now()+1500)
    }""")
    shot(page,'hitch')
    page.locator('#drag').tap() if phone else page.locator('#drag').click()
    xy=ev("()=>{const p=tether.end.pos;return screenAt(p.x,p.y,p.z)}")
    print('tip',xy,ev("p=>[document.elementFromPoint(...p)?.id,probe(...tether.end.pos.toArray()),dragMode,tether.end.pos.toArray()]",xy))
    cdp=page.context.new_cdp_session(page)
    def move(kind,pt=None):
        if phone:
            points=[] if not pt else [dict(id=1,x=pt[0],y=pt[1])]
            cdp.send('Input.dispatchTouchEvent',dict(type='touch'+kind,touchPoints=points))
        elif kind=='Start':
            page.mouse.move(*pt);page.mouse.down()
        elif kind=='Move':
            page.mouse.move(*pt)
        else:
            page.mouse.up()
    move('Start',xy)
    assert ev('tether.end.held')
    box=page.locator('#aimFrame').bounding_box()
    to=[box['x']+box['width']*.065,box['y']+box['height']*.11]
    for k in range(1,6):
        move('Move',[a+(b-a)*k/5 for a,b in zip(xy,to)])
        ev('readyPose(6)')
    move('End')
    print('tether',ev('[tether.tension,prior.distanceTo(tether.a.pos),tether.end.pos.toArray()]'))
    assert ev('prior.distanceTo(tether.a.pos)>4')
    use(21)
    pt=ev("()=>{readyPose();const p=tether.position;return screenAt(p.x,p.y,p.z)}")
    click(*pt);ev('readyPose()')
    assert ev("s.marks.some(m=>m.stripe==='rope')&&!avatar.ward.props.items.has(tether.data.key)")
    ev("showTest(289,341,16,245)")
    use(20);act(290,317,18)
    assert ev("s.marks.at(-1)?.stripe==='lash'&&s.marks.at(-1).trace.length>5")
    use(19);act(291,346,14)
    print('sharp', ev("[avatar.patient.tissue.stats,s.marks.at(-1).trace.length]"))
    assert ev('s.marks.at(-1).cleaver && !rig[5].mark')
    ev('renderFigure(performance.now()+2000)')
    shot(page,'slash')
    use(22);act(291,342.5,13,0);act(291,349.5,14,0)
    assert ev('avatar.field.threads.size===1 && s.marks.at(-1).sutures.length===1')
    ev('renderFigure(performance.now()+2000)')
    shot(page,'sewn')
    use(1)
    pt=ev('()=>{const p=[...avatar.field.threads.values()][0].spots[1];return screenAt(p.x,p.y,p.z)}')
    click(*pt);ev('readyPose()')
    assert ev('!avatar.field.threads.size&&!s.marks.at(-1).sutures')
    ev('showTest(284,518,4,265)')
    for i in range(3):
        use(19)
        target=ev("""()=>{
          const p=rig[5].main.nodes.find(n=>n.by===518)
          for(const d of [0,3,-3,5,-5,7,-7])for(const h of [0,4,-4,7,-7]){
            const point=[p.x+d,p.y+h,nodeHeight(5,p)+8]
            const q=probe(...point)
            if(q&&q[0]===5&&Math.abs(q[2]-518)<10)return point
          }
        }""")
        assert target
        act(*target)
        assert ev('!!rig[5].mark')==(i==2)
    assert ev('rig[5].mark.y===518')
    print('OK 5 tools, real', 'touch' if phone else 'mouse','input and removal')


run(check)
