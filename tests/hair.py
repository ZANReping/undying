"""Test hair material selection and every tool, with no network or saved state."""
import argparse
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser import launch_page, ROOT
from interactions import setup

def check(browser, data, device):
    mobile = device=='touch'
    page, errors=launch_page(browser,data,touch_gl=mobile)
    setup(page)
    ev=page.evaluate
    ev("""()=>{
      place(314,60,277)
      window.headPick=(x,y,z=58)=>{
       const [u,v]=screenAt(x,y,z),r=renderArea.getBoundingClientRect()
       const p=[(u-r.x)*627/r.width,(v-r.y)*627/r.height]
       return [p,avatar.controls.hit(...p)]
      }
      window.chooseLock=()=>headPick(337,41)
      window.clearLocks=()=>{
       s.pain=0;s.mind=s.health=100;s.marks=[];s.coma=false;s.motion=false;s.detail=true
       s.combo=0;actions.cancel();drawWounds();refresh()
      }
      window.checkTool=(i,start=true)=>{
       if(start)clearLocks()
       useTool(i)
       const [p,q]=chooseLock()
       if(!contactHair(q)||q.fabric||neckTarget(q))throw Error('Bad contact '+[q?.p,q?.x,q?.y,q?.hair])
       if(i===1){
        actions.begin(...p,q)
        const c=actions.active
        actions.tick(c.start+360)
        actions.move(p[0]+c.threshold*1.4,p[1]-7,()=>q)
        if(!s.marks.at(-1)?.tear)throw Error('Pluck never reached threshold')
       }else if(i===5){
        actions.begin(...p,q)
        actions.tick(actions.active.start+110)
        actions.end(...p,()=>q)
       }else{
        if(i===0)actions.tap(...p,q)
        actions.tap(...p,q)
        if(i===7){
         if(actions.active.cut||actions.active.site)throw Error('Saw treated a lock as a neck')
         actions.tick(actions.active.start+962)
         if(!actions.preview[0]?.hair)throw Error('Hair saw lost material')
         actions.tick(actions.active.start+2051)
        }
       }
       const stats=refresh()
       if(i<8){
        if(stats.cortex||stats.windows||!stats.hair||stats.depth>=2.01||stats.cloth)throw Error('Cross-material leak '+i)
        const tissue=avatar.patient.tissue,g=tissue.patch.geometry.attributes
        for(let j=0;j<stats.vertices;j++){
         if(g.lesion.getX(j)>.001&&g.trim.getX(j)!==-1)throw Error('Wrong hair layer')
        }
        if(i!==2&&!tissue.flyaways?.count)throw Error('No strands on tool '+i)
        if(!tissue.flyaways.tuft.geometry.attributes.position.array.every(Number.isFinite))throw Error('Invalid ribbons')
       }
       if(i<8&&(!s.marks.length||s.marks.some(m=>!m.hair||m.cut||m.cloth)))throw Error('Invalid hair history '+i)
       return [s.marks.length,s.health,s.pain,s.mind]
      }
    }""")
    for i in range(8):
        result=ev('i=>checkTool(i)',i)
        assert result[0]>=1
        if i in [0,1,5,7]:
            assert result[1:]==[100,0,100],(i,result)
        if i in [2,4,6]:
            assert 0<result[1]<100
    for damage,care in [(3,10),(5,9),(0,8),(7,11)]:
        last=ev('i=>checkTool(i)',damage)
        current=ev('i=>checkTool(i,false)',care)
        assert current[0]==0 and current[1:]==last[1:]
    print('OK ',device,'all 12 tools, lock transfer, release, local hair care')
    assert not errors,errors
    ev("""()=>{
      clearLocks()
      const face=headPick(314,83,49)[1],eye=headPick(329,70,48)[1]
      if(face?.p!==0||eye?.p!==0||contactHair(face)||contactHair(eye))throw Error('Facial skin misclassified')
      const [p,q]=chooseLock()
      useTool(0)
      actions.tap(...p,q)
      actions.begin(...p,q)
      const [dst,chin]=headPick(314,83,49)
      actions.move(...dst,avatar.controls.hit)
      actions.end(...dst,avatar.controls.hit)
      if(!s.marks.some(m=>m.hair)||!s.marks.some(m=>!m.hair))throw Error('Mixed stroke not split')
      const skin=JSON.stringify(s.marks.filter(m=>!m.hair))
      const old={...s.marks[0],trace:s.marks.flatMap(m=>m.trace)}
      for(const k of ['hair','cloth','outfit'])delete old[k]
      s.marks=JSON.parse(JSON.stringify(s.marks));s.outfit='classic';drawWounds();refresh()
      if(!avatar.patient.tissue.stats.hair)throw Error('Lost hairstyle on outfit change')
      checkTool(11,false)
      if(JSON.stringify(s.marks)!==skin||avatar.patient.tissue.stats.hair)throw Error('Hair care deleted a skin mark')
      // Older saves did not distinguish hair and face. Verify both
      // orders of recovery, and another full reload after masking.
      const path=JSON.stringify(old.trace)
      for(const recoverLocks of [true,false]){
       clearLocks()
       s.marks=[JSON.parse(JSON.stringify(old))];drawWounds();refresh()
       if(headLayers(s.marks[0])!==3)throw Error('Legacy layers not detected')
       if(recoverLocks)checkTool(11,false)
       else{useTool(8);actions.tap(...dst,chin)}
       s.marks=JSON.parse(JSON.stringify(s.marks));drawWounds();const r=refresh()
       if(s.marks.length!==1||s.marks[0].hair===recoverLocks||
          JSON.stringify(s.marks[0].trace)!==path||!!r.hair===recoverLocks||!r.vertices)
         throw Error('Lost old mixed mark '+JSON.stringify([recoverLocks,r]))
      }
      checkTool(3)
      s.detail=false;drawWounds();refresh()
      if(!avatar.patient.tissue.stats.hair)throw Error('Non-graphic hair switch')
      clearLocks()
    }""")
    print('OK ',device,'jaw, eye, mixed stroke, clothing, isolated care, legacy recovery in both orders')
    ev("useTool(1);s.motion=true")
    xy=ev("screenAt(337,41,58)")
    cdp=page.context.new_cdp_session(page)
    if mobile:
        def touch(kind, x=0, y=0):
            cdp.send('Input.dispatchTouchEvent',{'type':'touch'+kind,'touchPoints':[] if kind=='End' else [{'x':x,'y':y,'id':1}]})
        touch('Start',*xy)
    else:
        page.mouse.move(*xy)
        page.mouse.down()
    scale=ev("""()=>{
      const c=actions.active
      if(!c?.hair||c.origin!==c.q)throw Error('Pointer failed to acquire hair')
      c.start-=362;actions.tick(performance.now());refresh()
      return c.threshold*renderArea.getBoundingClientRect().width/627
    }""")
    for factor in [.75,1.49]:
        qx=xy[0]+scale*factor
        if mobile:touch('Move',qx,xy[1])
        else:page.mouse.move(qx,xy[1])
        if factor<1:
            page.wait_for_function('actions.active?.progress>.4',polling=25,timeout=3600)
            assert ev('refresh().stretch>4 && !s.marks.length && avatar.patient.tissue.flyaways.count>0')
        else:
            page.wait_for_function('!actions.active',polling=25,timeout=3600)
    if mobile:touch('End')
    else:page.mouse.up()
    assert ev("""()=>{
      const t=actions.current(performance.now())
      refresh()
      if(t?.phase==='release')avatar.instruments.update(t.end+168)
      avatar.render(performance.now())
      return s.health===100&&s.marks.length===1&&s.marks[0].tear&&s.marks[0].hair
    }""")
    assert not errors,errors
    print('OK ',device,'real drag, reversible tuft, lifted strands and one clean release')
    page.close()

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('html',type=Path,nargs='?',default=ROOT.parent/'Undying.html')
    p.add_argument('--only',choices=['mouse','touch'])
    args=p.parse_args()
    data=args.html.read_bytes()
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--enable-unsafe-swiftshader'])
        for device in [args.only] if args.only else ['mouse','touch']:
            check(b,data,device)
        b.close()

