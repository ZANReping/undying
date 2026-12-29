"""Use the real disposal tray and camera. Check the offline materials and save file."""
from pathlib import Path
import sys
from session import run

def check(page,phone):
    ev=page.evaluate
    d=Path(sys.argv[1]).parent
    mode='touch' if phone else 'desktop'
    page.set_default_timeout(95000)
    def shot(name):
        if '--shots' in sys.argv:
            page.locator('#unit').screenshot(path=d/(mode+'-'+name+'.png'))
    ev("""()=>{
     Object.assign(s,{clinic:{recycler:true},outfit:'sailor',power:463,coins:283})
     useTool(12);toggleDrag(true)
     window.P=avatar.ward.props;window.W=avatar.waste;window.f=avatar.ward.station
     f.sync();f.locate('recycler',avatar.controls)
     window.bin=f.position;window.t=1217
     window.waitBin=(ms)=>{for(let j=0;j<ms;j+=200)W.tick(t+=200)}
     window.drawBin=()=>{avatar.render(t+=17);avatar.scene.updateMatrixWorld(true)}
     window.putVial=()=>{
      const v=P.items.get('vial0');v.pos.set(bin.x+52,bin.y+9,16);P.sync(v)
      P.wake(v)
      for(let i=0;i<105;i++)P.tick()
      drawBin()
      return v.pos.toArray()
     }
     drawBin()
    }""")
    xyz=ev("putVial()")
    assert ev("W.pending.size===1"),xyz
    ev("waitBin(5100);drawBin()")
    shot('processing')
    print('first release',mode,xyz,ev('[s.dissolving,W.pending.size]'))
    # Grab and lift in the live viewport before the timer expires.
    pick=ev("""()=>{
      const p=P.items.get('vial0'),v=p.pos.clone();v.y*=-1
      const r=v.project(avatar.controls.camera)
      return [avatar.controls.hit(313.5*(1+r.x),313.5*(1-r.y),true)?.item?.key,screenAt(...p.pos.toArray())]
    }""")
    assert pick[0]=='vial0',pick
    x,y=pick[1]
    if phone:
        touch=page.context.new_cdp_session(page)
        dispatch=lambda mode,rows: touch.send('Input.dispatchTouchEvent',{'type':mode,'touchPoints':rows})
        dispatch('touchStart',[dict(x=x,y=y,id=1)])
    else:
        page.mouse.move(x,y);page.mouse.down()
    assert ev("waitBin(200);!W.pending.size&&P.held.key==='vial0'")
    if phone:
        dispatch('touchMove',[dict(x=x+89,y=y+22,id=1)])
    else:
        page.mouse.move(x+160,y+50)
    page.wait_for_function('P.held?.goal.distanceTo(P.held.initial)>28')
    print('retrieval',ev("""()=>{const v=P.held;for(let i=0;i<31;i++)P.tick()
      return [v.pos.toArray(),v.goal.toArray(),v.z0]}"""))
    if phone:
        dispatch('touchEnd',[])
    else:
        page.mouse.up()
    assert ev("waitBin(12900);!W.pending.size&&P.items.has('vial0')"),ev("P.items.get('vial0')?.pos")
    print('OK',mode,'interrupted by live grab')
    assert ev("""()=>{
      putVial()
      const cut={p:1,id:1,i:7,cut:true,...cutSite(1,217)}
      s.marks=[cut];rebuildRig();drawWounds()
      const c=rig[1].parts.at(-1)
      for(const n of c.nodes){
       n.x=n.px=bin.x-41;n.y=n.py=bin.y+n.by-267
       n.lift=(n.lift||0)-55-nodeHeight(c.id,n)
      }
      contactBounds();drawBin();waitBin(5600);drawBin()
      return W.pending.size===2
    }"""),ev('s.dissolving')
    shot('halfway')
    ev("waitBin(7000);drawBin()")
    assert ev("!W.pending.size&&rig[1].parts.at(-1).gone&&!P.items.has('vial0')&&s.power===463")
    shot('clear')
    page.reload()
    page.wait_for_function('ready',polling=70)
    assert ev("!avatar.ward.props.items.has('vial0')&&rig[1].detached.gone&&avatar.ward.station.bin.visible")
    print('OK',mode,'individual shaders, independent timers, persistent removals')
run(check)
