"""Drag the projected joint controls via real mouse and touch input."""
from session import run


def check(page, phone):
    page.set_default_timeout(150000)
    ev = page.evaluate
    session = page.context.new_cdp_session(page)
    tag = 'touch' if phone else 'mouse'
    ev("""()=>{
      s.footwear=barePair()
      Object.assign(s,{motion:true,detail:true,sound:false,pain:0})
      for(let j=0;j<40;j++)simulate()
      window.testTime=1600
      openModel('hand',{pose:'spread',bones:true})
      window.viewStep=(steps=15)=>{
        for(let j=0;j<steps;j++)simulate()
        avatar.render(testTime+=1150)
        const view=el('modelView'),chart=jointCharts.get(view)
        if(!chart)return null
        const {id,e,targets}=chart,rect=view.getBoundingClientRect()
        const sx=view.clientWidth/view.width,sy=view.clientHeight/view.height
        const positions=targets.map(t=>[t.f,t.j,
          rect.left+view.clientLeft+sx*t.p[0],rect.top+view.clientTop+sy*t.p[1]])
        return {id,yaw:inspector.yaw,roll:inspector.roll,step:[sx,sy],
          positions,grip:e.pincer?.op.f??-1,root:e.arch.controls?.ray??-1,
          hinge:simulation.hinge?.e===e,
          axis:new THREE.Vector3(e.b.x-e.a.x,e.a.y-e.b.y,
             nodeHeight(id,e.b)-nodeHeight(id,e.a)).normalize().toArray(),
          pressure:e.arch.ray.map(t=>[t.flex,t.twist,t.spread]),
          angles:e.digits.map(d=>d.map(r=>r.bend).concat([d.splay])),
          layout:dialog.scrollWidth<=dialog.clientWidth&&dialog.scrollHeight<=dialog.clientHeight,
          panel:el('viewerName').textContent}
      }
    }""")

    def touch(kind, points):
        session.send('Input.dispatchTouchEvent', dict(type='touch'+kind,
                     touchPoints=[dict(x=p[0], y=p[1], id=i+1) for i, p in enumerate(points)]))

    def start(x, y):
        if phone:
            touch('Start', [(x, y)])
        else:
            page.mouse.move(x, y)
            page.mouse.down()

    def move(x, y):
        if phone:
            touch('Move', [(x, y)])
        else:
            page.mouse.move(x, y)

    def finish():
        if phone:
            touch('End', [])
        else:
            page.mouse.up()

    def tap(locator):
        if phone:
            locator.tap()
        else:
            locator.click()

    def get(pos, f, j):
        return next((x, y) for n, k, x, y in pos['positions'] if (n, k)==(f, j))

    for mode, f, j in ((3, 0, 3), (4, 3, 0), (5, 0, 2), (6, 4, 0)):
        if mode != 3:
            tap(page.locator('.views button').nth(mode))
            tap(page.locator('#handPoses button' if mode<5 else '#footPoses button').nth(3))
        pose = ev("viewStep(29)")
        assert pose['layout'] and pose['id'] == (mode if mode>4 else mode-2), pose
        x, y = get(pose, f, j)
        start(x, y)
        initial = ev("viewStep(1)")
        assert initial['root' if j==0 else 'grip']==f, (tag, f, j, x, y, initial)
        assert initial['layout'], initial
        for i in range(1, 6):
            move(x + (1 if mode%2 else -1)*i*4, y-i*9)
        if not phone:
            page.mouse.wheel(0, 72)
        out = ev('viewStep(13)')
        key = 'pressure' if j==0 else 'angles'
        amount = max(abs(a-b) for a,b in zip(pose[key][f], out[key][f]))
        print(tag, mode, out['panel'], 'motion', round(amount,4), 'rad', flush=True)
        assert amount>.012 and abs(pose['yaw']-out['yaw'])<1e-6, (pose, out)
        if phone and mode==3:
            touch('Start', [(x+20, y-45), (x+54, y-11)])
            assert ev("!avatar.patient.precision.current")
        finish()
        released = ev('viewStep(21)')
        assert released['grip']==released['root']==-1, released
        # The large proximal marker is an angular handle. Moving it
        # should bend the joint, while the camera stays where it was.
        x, y = get(released,-1,-1)
        start(x, y)
        assert ev('!!simulation.hinge'), (mode,x,y)
        move(x+48*(1 if mode%2 else -1),y-24)
        tilted=ev('viewStep(18)')
        delta=sum((v-w)**2 for v,w in zip(released['axis'],tilted['axis']))**.5
        assert tilted['hinge'] and delta>.042 and abs(tilted['yaw']-released['yaw'])<1e-6, (mode,delta,tilted['panel'])
        assert tilted['layout']
        print(tag,mode,tilted['panel'],'handle change',round(delta,4))
        if phone and mode==6:
            touch('Start', [(x-48,y-24),(x-25,y-10)])
            assert ev('!simulation.hinge')
        finish()
        assert ev('!simulation.hinge')
        released=ev('viewStep(36)')
    # A miss must still orbit the view, and hiding the skeleton or
    # closing the dialog cannot keep a joint engaged.
    r = page.locator('#modelView').bounding_box()
    x, y = r['x']+15, r['y']+12
    start(x, y)
    move(x+30, y+6)
    finish()
    orbit = ev('viewStep(1)')
    assert abs(orbit['yaw']-released['yaw'])>.12
    x, y = get(orbit, 1, 2)
    start(x, y)
    ev("el('close').click()")
    page.wait_for_function('!dialog.open && !inspector.bones')
    finish()
    assert ev("""!simulation.hinge && !avatar.patient.precision.current && [1,2,5,6].every(id=>{
       const e=rig[id].main.edges.at(-1)
       return !e.arch.controls&&!e.pincer
    })""")
    print('OK', tag, 'drag, wheel or second finger, orbit and joint release')


if __name__ == '__main__':
    run(check)
