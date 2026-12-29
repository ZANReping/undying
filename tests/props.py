"""Free vials, pitch control, collision, sloshing and layout reload."""
from session import run, shot

def check(page, phone):
    ev=page.evaluate
    name='phone' if phone else 'desktop'
    page.set_default_timeout(80000)
    user=page.context.new_cdp_session(page)
    def touch(mode, points, first=1):
        user.send('Input.dispatchTouchEvent',dict(type='touch'+mode,touchPoints=[
            dict(x=x,y=y,id=i+first) for i,(x,y) in enumerate(points)]))
    start=ev("""()=>{
      place(101,333,295)
      const c=avatar.controls
      c.state.tilt=.34;c.place()
      window.P=avatar.ward.props
      window.p=P.items.get('vial0')
      avatar.render(1100)
      return screenAt(p.x,p.y,p.z1)
    }""")
    shot(page,name+'-supply')
    x,y=start
    width=ev('renderArea.getBoundingClientRect().width')
    if phone:
        touch('Start',[start])
    else:
        page.mouse.move(x,y);page.mouse.down()
    assert ev("P.held===p&&avatar.controls.carrying===p"),ev("avatar.controls.carrying?.key")
    if phone:
        touch('Start',[start,(x+50,y)])
        touch('Move',[start,(x+74,y+28)])
        assert ev("Math.abs(p.target.z)>.08")
        touch('End',[(x+74,y+28)],2)
        assert ev('P.held===p')
        touch('Move',[(x-width*.229,y+width*.162)])
        page.wait_for_function('p.goal.x<92',polling=30)
    else:
        page.keyboard.press('w')
        page.mouse.wheel(0,-120)
        page.mouse.move(x-width*.229,y+width*.162)
        assert ev("Math.abs(p.target.x)>.04")
    assert ev("""()=>{
     for(let i=0;i<41;i++)P.tick()
     avatar.render(1430)
     return p.pos.z>26&&p.pos.x<90&&p.fluid.mesh.visible&&p.fluid.mesh.geometry.drawRange.count>80
    }"""),ev("p.pos.toArray()")
    shot(page,name+'-vial')
    if phone:touch('End',[])
    else:page.mouse.up()
    assert ev("!P.held&&s.layout.contents.vial0&&!el('layoutHome').hidden")
    result=ev("""()=>{
      for(let i=0;i<260;i++)P.tick()
      s.layout=avatar.ward.fixtures.layout();save()
      return [p.sleep,p.pos.toArray(),P.active.size,p.support?.v.g?.key,s.layout.contents.vial0,JSON.parse(localStorage.getItem(key))?.layout?.contents?.vial0]
    }""")
    assert result[0],result
    page.reload()
    page.wait_for_function("ready",polling=100)
    assert ev("v=>avatar.ward.props.items.get('vial0').pos.distanceTo(new THREE.Vector3(...v))<.02",result[1]),(result,ev("""()=>{const q=avatar.ward.props.items.get('vial0');return [q.pos.toArray(),q.sleep,q.support?.v.g?.key,s.layout?.contents?.vial0]}"""))
    (page.tap if phone else page.click)('#layoutHome')
    assert ev("!Object.keys(s.layout).length&&avatar.ward.props.items.get('vial0').dock.key==='supply'")
    print('OK',name,'vial, free rotation, drop, save and restore',result[:4])

run(check)
