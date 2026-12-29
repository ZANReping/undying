"""Test the pose panel on the bundled desktop and touch versions."""
from pathlib import Path
import argparse
import os
from playwright.sync_api import sync_playwright
from browser import launch_page, ROOT


def check(page, mobile, destination=None):
    def hit(selector):
        button=page.locator(selector)
        button.tap() if mobile else button.click()
        page.evaluate("showTurns()")

    def snapshot(name):
        if destination:
            destination.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(destination/(name+'.png')))

    ev=page.evaluate
    ev("""()=>{
       s.sound=false
       window.assist=avatar.controls.postures
       window.stanceTime=2560
       // Test the projected skin as well as the skeleton. In portrait mode the
       // toes can be inside the canvas, but behind a corner panel.
       window.checkFrame=()=>{
        const g=avatar.patient.mesh.geometry,ids=avatar.patient.sections.regionAt
        const {bindPoint:B,position:P}=g.attributes,v=new THREE.Vector3()
        const rect=id=>el(id).getBoundingClientRect()
        const panels=['portrait','speech','drag','west','east','camera','toolBar','rack','charge','signals'].map(rect)
        const r=rect('aimFrame'),bay=rect('bay'),seen=new Set(),counts=[0,0,0]
        const start=g.drawRange.start,end=Math.min(g.index.count,start+g.drawRange.count)
        for(let j=start;j<end;j++){
         const i=g.index.array[j],id=ids[i],y=B.getY(i)
         if(seen.has(i))continue
         if(id!==0&&((id!==5&&id!==6)||y<368||(y>418&&y<507)))continue
         seen.add(i)
         const part=id===0?0:y<507?1:2
         counts[part]++
         v.set(P.getX(i),-P.getY(i),P.getZ(i)).project(avatar.controls.camera)
         const x=r.left+.5*(1+v.x)*r.width,b=r.top+.5*(1-v.y)*r.height
         if(x<bay.left||x>bay.right||b<bay.top||b>bay.bottom||
            panels.some(q=>x>=q.left&&x<=q.right&&b>=q.top&&b<=q.bottom))
          throw Error(assist.kind+' clipped '+['head','knee','foot'][part]+' at '+x+','+b)
        }
        if(counts.some(x=>x<100))throw Error('missing rendered head, knee or foot samples '+counts)
       }
       window.finishStance=()=>{
        const h=assist.active, c=avatar.controls
        for(let j=0;j<h.steps+42;j++)simulate()
        renderFigure(stanceTime+=2000)
        const points=[]
        for(const id of [5,6])for(const n of rig[id].main.nodes)
         points.push(new THREE.Vector3(n.x,-n.y,nodeHeight(id,n)))
        const head=headPose()
        points.push(new THREE.Vector3(head.x,-head.y,head.z))
        const visible=points.map(p=>p.project(c.camera)).every(v=>Math.abs(v.x)<1.08&&Math.abs(v.y)<1.08)
        if(['seiza','duck','kneel'].includes(h.kind))checkFrame()
        return [h.kind,h.mirror,h.progress,visible]
       }
    }""")
    hit('#drag')
    assert ev("dragMode && el('poseButton').offsetWidth>0")
    hit('#poseButton')
    assert ev("document.getElementById('poseRelease').disabled")
    assert ev("""()=>{
     const a=bay.getBoundingClientRect()
     const b=document.getElementById('poseList').getBoundingClientRect()
     return b.x>=a.x&&b.y>=a.y&&b.right<=a.right&&b.bottom<=a.bottom
    }"""), 'pose panel spills outside the view'
    snapshot('panel')
    hit('#poseClose')
    for pose in ['kneel','seiza','duck','cross','swap','stand']:
        hit('#poseButton')
        hit('#poseSwap' if pose=='swap' else f'#poseChoices [data-stance="{pose}"]')
        kind='cross' if pose=='swap' else pose
        data=ev("finishStance()")
        print('Pose',pose,data,flush=True)
        assert data[0]==kind and data[2:]==[1,True],data
        if kind=='cross':
            assert data[1]==(pose=='swap')
        assert ev("document.getElementById('poseButton').getAttribute('aria-expanded')==='false'")
        assert ev("document.querySelector('#poseChoices [aria-pressed=true]').dataset.stance")==kind
        snapshot(pose)
        assert ev("""()=>{
          const c=avatar.controls,q=c.state
          const reading=()=>[q.distance,q.tilt,q.turn,q.roll,...q.center.toArray(),
                            roomFrame.left,roomFrame.top,roomFrame.span]
          const base=reading()
          for(const folded of [true,false]){
            toolbox.fold(folded)
            roomFrame.resize()
            if(reading().some((v,i)=>Math.abs(v-base[i])>1e-7))return false
          }
          return true
        }"""), (pose,'tool shelf changed pose framing')
        if pose=='seiza':
            assert ev('''()=>{
              const c=avatar.controls,q=c.state,m=s.mobility,h=assist.active,z=h.height
              s.mobility=75
              for(let i=0;i<55;i++)simulate()
              renderFigure(stanceTime+=2000)
              checkFrame()
              if(h.height<z+20)return false
              q.turn+=.27
              q.distance=718
              c.place()
              const x=q.turn,r=q.center.clone()
              s.mobility=m
              for(let i=0;i<55;i++)simulate()
              return h.height===z&&x===q.turn&&q.distance===718&&q.center.equals(r)
            }'''),'changing mobility reset a manual view or failed to refit the legs'
    hit('#poseButton')
    hit('#poseRelease')
    assert ev("!assist.active&&ids.every(i=>!rig[i].main.guide)")
    hit('#drag')
    assert ev("!dragMode&&el('poseButton').offsetWidth>0&&el('poseList').hidden")
    print('OK  pose selection, framing, mirror, release', 'touch' if mobile else 'desktop')


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('document',type=Path,nargs='?',default=ROOT/'dist'/'Undying.html')
    cli.add_argument('--desktop',action='store_true')
    cli.add_argument('--screens',type=Path)
    args=cli.parse_args()
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),headless=True,
                             args=['--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
        page,errors=launch_page(b,args.document.read_bytes(),touch_gl=not args.desktop)
        check(page,not args.desktop,args.screens)
        assert not errors,errors
        b.close()
