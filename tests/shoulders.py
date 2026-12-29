"""Exercise the across-chest hand grip with a real two-contact Chromium sequence."""
from pathlib import Path
import argparse
import math
import os

from playwright.sync_api import sync_playwright
import browser as fixture


def check(browser, data):
    previous = fixture.ENTRY
    try:
        fixture.ENTRY += '?trial=18&focus=drag'
        page, errors = fixture.launch_page(browser, data, touch_gl=True)
    finally:
        fixture.ENTRY = previous
    ev = page.evaluate
    cdp = page.context.new_cdp_session(page)
    page.set_default_timeout(12000)

    def dispatch(kind, *touches, pointer=1):
        before = ev("palmQA.moves")
        points = [dict(id=index+pointer, x=x, y=y) for index, (x,y) in enumerate(touches)]
        cdp.send('Input.dispatchTouchEvent', dict(type='touch'+kind, touchPoints=points))
        if kind == 'Move':
            page.wait_for_function("n=>palmQA.moves>n",arg=before,polling=16,timeout=4500)

    # All measurements use the actual game camera, skinned mesh and solver.
    # Advance the 60 Hz solver independently of software rasterisation speed.
    point = ev("""()=>{
      if (!trial||!dragMode)throw Error('drag trial was not selected')
      const ctrl=avatar.controls,c=rig[1].main,[upper,lower,hand]=c.edges
      const V=THREE.Vector3,dir=e=>new V(e.b.x-e.a.x,e.b.y-e.a.y,nodeHeight(c.id,e.b)-nodeHeight(c.id,e.a))
      const qa=window.palmQA={moves:0,turn:0,step:0,elbow:0,wrist:0,inward:0,travel:0,checks:0,
       rollMin:Infinity,rollMax:-Infinity,heights:[]}
      const canvas=renderArea.getBoundingClientRect()
      const {position,normal,bindPoint}=avatar.patient.mesh.geometry.attributes
      const rows=avatar.patient.sections.regionAt
      const selected=[]
      for(let i=0;i<rows.length;i++){
        if(rows[i]===1&&bindPoint.getY(i)>205&&bindPoint.getY(i)<254)selected.push(i)
      }
      if(selected.length<50)throw Error('no forearm sample')
      for(const name of ['pointermove','pointercancel'])document.addEventListener(name,e=>{
        if(name==='pointermove')qa.moves++
        else qa.cancelled=true
      },true)
      let t=1200
      window.stepPalm=(steps,mesh=false)=>{
        for(let i=0;i<steps;i++){
          const turn=hand.roll
          simulate();t+=1000/60
          if(!Number.isFinite(hand.roll))throw Error('non-finite hand')
          qa.turn=Math.max(qa.turn,Math.abs(hand.roll))
          qa.step=Math.max(qa.step,Math.abs(turn-hand.roll))
          qa.elbow=Math.max(qa.elbow,dir(upper).angleTo(dir(lower)))
          qa.wrist=Math.max(qa.wrist,dir(lower).angleTo(dir(hand)))
          qa.inward=Math.max(qa.inward,-wrap(downAngle(upper.a,upper.b)-upper.rest))
        }
        if(grab){
          if(grab.edge!==hand||grab.c!==c||actions.active)throw Error('grip switched targets')
          qa.rollMin=Math.min(qa.rollMin,grab.roll)
          qa.rollMax=Math.max(qa.rollMax,grab.roll)
          qa.heights.push(grab.height)
          qa.travel=Math.max(qa.travel,grab.travel)
        }
        if(mesh){
          avatar.patient.update(t,true)
          for(const i of selected){
            if(!Number.isFinite(position.getX(i)+position.getY(i)+position.getZ(i)+normal.getX(i)+normal.getY(i)+normal.getZ(i)))
              throw Error('invalid skin or normal')
          }
          qa.checks++
        }
        return !!grab
      }
      avatar.scene.updateMatrixWorld(true)
      for(const w of [.28,.38,.22,.48,.55,.17]){
        const pt=new V(lerp(hand.a.x,hand.b.x,w),-lerp(hand.a.y,hand.b.y,w),lerp(nodeHeight(c.id,hand.a),nodeHeight(c.id,hand.b),w))
        pt.project(ctrl.camera)
        const u=313.5*(1+pt.x),v=313.5*(1-pt.y)
        if(ctrl.hit(u,v,true)?.edge===hand)return [canvas.x+u*canvas.width/627,canvas.y+v*canvas.height/627]
      }
      throw Error('could not pick the upper hand')
    }""")
    x,y = point
    dispatch('Start',point)
    page.wait_for_function("grab?.c===rig[1].main&&grab.edge===rig[1].main.edges[2]",polling=24)
    assert ev('stepPalm(3,true)')
    # At each pass the two contacts cross atan2's signed angle boundary.
    # Check projected orientation, with no accumulating axial roll.
    radius = 32
    center = (x-radius,y)
    dispatch('Start',point,(x-radius*2,y))
    for i in range(1,129):
        phase=i*math.tau/16
        theta=phase if i<=64 else -phase
        r=radius + 8*math.sin(phase*.5)
        cx,cy=center[0]+17*math.sin(phase*.25),center[1]+13*math.sin(phase*.5)
        first=(cx+r*math.cos(theta),cy+r*math.sin(theta))
        second=(cx-r*math.cos(theta),cy-r*math.sin(theta))
        dispatch('Move',first,second)
        assert ev("mesh=>stepPalm(3,mesh)",i % 8==0)
        if i%4==0:
            goal,axial,shown=ev("[grab.line.turn,grab.roll-grab.baseRoll,!el('gripLine').hidden]")
            assert abs(math.remainder(goal-theta,math.tau))<.065,(i,goal,theta)
            assert shown and abs(axial)<.001,(goal,axial)
    print('OK  tracked the two screen contacts, both directions',flush=True)
    # Release one contact. Carry the hand across the torso and let go.
    old=ev("[grab.x,grab.y,grab.height,grab.roll]")
    dispatch('End',first)
    assert ev("!!grab")
    new=ev("[grab.x,grab.y,grab.height,grab.roll]")
    assert math.dist(old,new)<.02,(old,new)
    assert ev("el('gripLine').hidden")
    # CDP ends the listed contact. Carry on using the other pointer ID.
    for i in range(1,8):
        u=i/7
        dispatch('Move',(second[0]-70*u,second[1]+66*math.sin(math.pi*u)),pointer=2)
        assert ev("mesh=>stepPalm(6,mesh)",i%2==0)
    dispatch('End')
    assert not ev('stepPalm(95,true)')
    stats=ev("""()=>{
      const {heights,...p}=palmQA
      return {...p,normalStorage:localStorage.length,height:Math.max(...heights)-Math.min(...heights)}
    }""")
    print("Touch rotation",stats,flush=True)
    assert not errors, errors
    assert not stats.get('cancelled') and stats['normalStorage']==0
    assert stats['turn']<1.981 and stats['step']<.36
    assert stats['elbow']<2.56 and stats['wrist']<1.46 and stats['inward']<1.45
    assert stats['rollMax']<=1.411 and stats['rollMin']>=-1.411
    assert stats['height']>17 and stats['travel']>72 and stats['checks']>20
    assert page.locator('#resumeTool').is_visible()
    assert page.locator('#info p.dragHelp').is_visible() and not page.locator('#pinchMode').is_visible()
    page.locator('#resumeTool').tap()
    assert ev('!dragMode && !avatar.controls.mode && s.selected===12')
    assert page.locator('#pinchMode').is_visible()
    page.locator('#pinchMode button').last.tap()
    assert ev('!pinchCamera')
    page.locator('#camera').tap()
    assert page.locator('#info p.viewHelp').is_visible()
    assert not page.locator('#pinchMode').is_visible()
    pose=ev('JSON.stringify(avatar.controls.state)')
    page.locator('#resumeTool').tap()
    assert ev('!dragMode && !avatar.controls.mode && s.selected===12 && !pinchCamera')
    assert ev('JSON.stringify(avatar.controls.state)')==pose
    assert page.locator('#pinchMode').is_visible()
    assert not page.locator('#resumeTool').is_visible()
    assert not errors, errors
    print('OK  correct mode hints, return to tweezers without changing mode or view')
    page.close()
    print("OK  four turns each way, live reversal, single-contact handoff and release")


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file',nargs='?',type=Path,default=fixture.ROOT/'dist'/'Undying.html')
    args=parser.parse_args()
    with sync_playwright() as pw:
        chromium=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                    args=['--enable-unsafe-swiftshader'])
        check(chromium,args.file.read_bytes())
        chromium.close()

