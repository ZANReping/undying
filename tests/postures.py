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
        return [h.kind,h.mirror,h.progress,visible]
       }
    }""")
    hit('#drag')
    assert ev("dragMode && !poseDock.hidden")
    hit('#poseButton')
    assert ev("document.getElementById('poseRelease').disabled")
    assert ev("""()=>{
     const a=poseDock.parentNode.getBoundingClientRect()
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
    hit('#poseButton')
    hit('#poseRelease')
    assert ev("!assist.active&&ids.every(i=>!rig[i].main.guide)")
    hit('#drag')
    assert ev("!dragMode&&poseDock.hidden")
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
