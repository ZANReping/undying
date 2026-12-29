"""Real offline touch chords, hand-off and keyboard rotations of the live mesh."""
from pathlib import Path
import argparse
import math
import os

from playwright.sync_api import sync_playwright
from interactions import setup
import browser as fixture


def check(browser, data, phone):
    previous = fixture.ENTRY
    try:
        fixture.ENTRY += '?trial=25&focus=trunk'
        page, errors = fixture.launch_page(browser, data, touch_gl=phone)
    finally:
        fixture.ENTRY = previous
    setup(page)
    ev = page.evaluate
    assert not errors, errors
    x, y = ev("""()=>{
      s.detail=true;s.outfit='gym';s.marks=[156,220].map(y=>({...trunkSite({region:3,y}),p:3,i:7,cut:true}))
      markRevision++;rebuildRig()
      for(let i=0;i<45;i++)simulate()
      const d=trunk.parts[0],cam=avatar.controls
      place(314+d.x,d.frame.cy+d.y,458)
      toggleDrag(true)
      avatar.render(1200)
      window.turnEventCount=0
      document.addEventListener('pointermove',()=>turnEventCount++,true)
      window.measureTurn=(steps)=>{
        for(let i=0;i<steps;i++)simulate()
        refresh()
        const f=d.frame
        const t=grab?.bodyTurn
        if(t&&grab.n!==d)throw Error('switched carrier')
        if(!avatar.patient.mesh.geometry.attributes.position.array.every(Number.isFinite))throw Error('non-finite mesh')
        const q=f.q,point=t?.local.clone().applyQuaternion(q)
        const goal=t?.local.clone().applyQuaternion(t.goal)
        const pin=t&&Math.hypot(d.x+point.x-grab.x-goal.x,d.y+point.y-grab.y-goal.y,d.z+point.z-grab.height-goal.z)
        return {held:!!t,rx:q.x,ry:q.y,rz:q.z,turn:2*Math.acos(Math.min(1,Math.abs(q.w))),z:d.z,
          err:t?q.angleTo(t.goal):0,pin,velocity:f.omega.length(),ground:f.grounded,
          slices:avatar.patient.organs.wall.slices.filter(s=>s.mesh.visible).length}
      }
      const hit=cam.hit(313.5,313.5,true)
      if(hit?.n!==d)throw Error('centre point missed middle segment')
      return screenAt(314+d.x,d.frame.cy+d.y,0)
    }""")
    if phone:
        cdp = page.context.new_cdp_session(page)
        page.set_default_timeout(10000)

        def touch(kind, *points, first=1):
            before = ev("turnEventCount")
            cdp.send('Input.dispatchTouchEvent', dict(type='touch'+kind,
                     touchPoints=[dict(id=i+first, x=a, y=b) for i, (a, b) in enumerate(points)]))
            if kind == 'Move':
                page.wait_for_function('n=>turnEventCount>n', arg=before, polling=16, timeout=5500)

        touch('Start', (x, y))
        assert ev("grab?.n===trunk.parts[0]&&!!grab.bodyTurn")
        touch('Start', (x, y), (x+38, y))
        for i in range(1, 17):
            angle = max(0, i-5)*.151
            radius = min(103, 38+i*13)
            second = x+math.cos(angle)*radius, y+math.sin(angle)*radius
            touch('Move', (x, y), second)
            ev('measureTurn(4)')
        status = ev('measureTurn(55)')
        print('Touch', status)
        assert status['held'] and status['turn'] > 1.45 and status['z'] > 49 and status['slices'] == 8
        assert status['err'] < .001 and status['pin'] < .2
        touch('End', second, first=2)
        after = ev('measureTurn(6)')
        assert after['held'] and abs(after['turn']-status['turn']) < .001
        touch('End')
    else:
        page.mouse.move(x, y)
        page.mouse.down()
        assert ev("grab?.n===trunk.parts[0]&&!!grab.bodyTurn")
        for _ in range(12):
            page.keyboard.press('ArrowUp')
        for key in ['e']*6+['w']*5+['d']*4:
            page.keyboard.press(key)
        page.keyboard.down('Shift')
        page.mouse.move(x+23, y-14, steps=4)
        page.keyboard.up('Shift')
        status = ev('measureTurn(60)')
        print('Mouse', status)
        assert all(abs(status[k])>.04 for k in ('rx', 'ry', 'rz'))
        assert status['held'] and status['err']<.001 and status['pin']<.2
        page.mouse.up()
    released = ev('measureTurn(120)')
    assert not released['held'] and released['velocity'] < .0001 and released['turn'] > .6, released
    assert released['ground'] and released['z'] < status['z']-6, released
    ev('avatar.render(2300)')
    # Re-pick the released part from its own front. This includes an
    # off-axis camera, a real surface hit and the live tool transform.
    result = ev("""()=>{
      const a=avatar, d=trunk.parts[0],c=a.controls,cam=c.camera
      const V=THREE.Vector3, expected=d.frame.q.clone()
      const f=a.patient.cuttingFrame(3,d.frame.cy)
      useTool(7)
      cam.position.copy(f.o).addScaledVector(f.n,254)
      cam.up.crossVectors(f.n,f.u).normalize()
      cam.lookAt(f.o);cam.updateMatrixWorld()
      const q=c.hit(313.5,313.5,true)
      if(q?.n!==d||!sawSite(q)?.torso)throw Error('rotated pick '+q?.region+' at '+q?.y)
      actions.tap(313.5,313.5,q)
      const op=actions.active
      if(!op?.contour)throw Error('no contour on rotated surface')
      let error=0,depth=Infinity
      for(const k of [.24,.45,.62,.76]){
        const t=op.start+op.duration*k
        actions.tick(t);refresh()
        a.instruments.update(t)
        const frame=op.cutFrame
        const rel=a.instruments.contact.clone().sub(frame.o)
        const expected=sawFront(op.edgeFraction)*op.site.r*op.dir
        error=Math.max(error,Math.abs(rel.dot(frame.u)-expected),
          Math.abs(rel.dot(new V().crossVectors(frame.n,frame.u))))
        depth=Math.min(depth,rel.dot(frame.n)*(q.back?-1:1))
      }
      actions.tick(op.start+op.duration+10)
      refresh()
      const parts=trunk.parts.slice(0,2)
      return [trunk.cuts.length,error,depth,Math.max(...parts.map(p=>p.frame.q.angleTo(expected))),
        a.patient.sections.stats.boundaries]
    }""")
    cuts, error, depth, spin, gaps = result
    assert cuts==3 and error<.001 and depth>3 and spin<.001 and gaps==0, result
    print('OK re-pick and resection with a rotated frame', result)

    assert ev("!grab&&!localStorage.length")
    assert not errors, errors
    print('OK release, fall, stop, no errors, no saved game')
    page.close()


def lift(browser, data, phone):
    """A pick near the lower pelvis should lift the carrier, keeping the legs attached."""
    previous = fixture.ENTRY
    try:
        fixture.ENTRY += '?trial=25&focus=pelvis&dress=gym'
        page, errors = fixture.launch_page(browser, data, touch_gl=phone)
    finally:
        fixture.ENTRY = previous
    ev = page.evaluate
    assert ev("s.outfit==='gym'&&dragMode&&!s.marks.length")
    x, y = ev("""()=>{
      const cam=avatar.controls,mesh=avatar.patient.mesh,attr=mesh.geometry.attributes
      window.moves=0
      document.addEventListener('pointermove',()=>moves++,true)
      const pads=[]
      for(let i=avatar.patient.scanned;i<avatar.patient.vertexCount;i++){
        if(avatar.patient.sections.regionAt[i]!==3)continue
        const b=attr.bindPoint
        if(Math.abs(b.getY(i)-261)<1.5&&Math.abs(Math.abs(b.getX(i)-314)-20)<3&&b.getZ(i)<-15)pads.push(i)
      }
      if(!pads.length)throw Error('missing posterior samples')
      window.measureLift=n=>{
        for(let i=0;i<n;i++)simulate()
        avatar.patient.update(900,false)
        avatar.scene.updateMatrixWorld(true)
        const z=trunk.upper.z
        return [z,Math.min(...pads.map(i=>attr.position.getZ(i)-z))]
      }
      measureLift(25)
      const r=renderArea.getBoundingClientRect(), v=new THREE.Vector3()
      for(const x of [321,326,330,315,335,340])for(const y of [263,268,258,272]){
        v.set(x,-y,20).project(cam.camera)
        const u=(v.x+1)*313.5,w=(1-v.y)*313.5
        const q=cam.hit(u,w,true)
        if(q?.region===3&&q.n===trunk.upper&&q.y>256&&q.y<276){
          return [r.x+u*r.width/627,r.y+w*r.height/627]
        }
      }
      throw Error('pelvic chart not reachable at the trial viewpoint')
    }""")
    low, rest = ev("measureLift(5)")
    if phone:
        client = page.context.new_cdp_session(page)
        def touch(event, *points):
            count = ev('moves')
            client.send('Input.dispatchTouchEvent', dict(type='touch'+event, touchPoints=[
                dict(id=i+1, x=p[0], y=p[1]) for i, p in enumerate(points)]))
            if event == 'Move':
                page.wait_for_function('n=>moves>n', arg=count, polling=16, timeout=5500)
        touch('Start', (x, y))
        touch('Start', (x, y), (x-29, y))
        for i in range(1, 10):
            touch('Move', (x, y), (x-29-i*9, y))
            ev('measureLift(4)')
    else:
        page.mouse.move(x, y)
        page.mouse.down()
        for _ in range(9):
            page.keyboard.press('ArrowUp')
    assert ev("grab?.n===trunk.upper&&!grab.bodyTurn")
    high, raised = ev("measureLift(60)")
    if phone:
        touch('End')
    else:
        page.mouse.up()
    floor, depth = ev("measureLift(135)")
    assert high>low+28 and raised<rest-4, [low, rest, high, raised]
    assert abs(floor-low)<.05 and abs(depth-rest)<.25, [floor, depth]
    assert ev("!grab&&!localStorage.length")
    assert not errors, errors
    print('OK', 'phone' if phone else 'desktop', 'lift and return', round(high,2),
          'relative depth', [round(i,2) for i in (rest,raised,depth)])
    page.close()



if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file', nargs='?', type=Path, default=fixture.ROOT / 'dist' / 'Undying.html')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                     args=['--enable-unsafe-swiftshader'])
        for touch in (True, False):
            lift(browser, args.file.read_bytes(), touch)
            check(browser, args.file.read_bytes(), touch)
        browser.close()
