"""Record a complete half-turn via the real two-finger grab and screen button."""
from base64 import b64decode
import os
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))
import browser as fixture


def record(browser, source, out, outfit):
    fixture.ENTRY = 'http://localhost:3000/offline?trial=29&focus=turnover&dress=' + outfit
    page, errors = fixture.launch_page(browser, source.read_bytes(), touch_gl=True)
    ev = page.evaluate
    assert not errors, errors
    assert ev('s.outfit') == outfit and ev('!!trial && dragMode && !s.marks.length')
    client = page.context.new_cdp_session(page)

    def touch(kind, *points, first=1):
        client.send('Input.dispatchTouchEvent', dict(type='touch'+kind, touchPoints=[
            dict(x=x, y=y, id=j+first) for j, (x, y) in enumerate(points)]))

    pos = ev("""()=>{
      s.pixel=false;s.motion=true
      let now=3500
      const d=trunk.upper,c=avatar.controls,V=THREE.Vector3
      window.angle=()=>2*Math.acos(Math.min(1,Math.abs(d.frame.q.w)))*180/Math.PI
      window.recordPose=(goal=0,rest=0)=>{
        let n=0
        while(simulation.turnover.running&&(goal===180||angle()<goal)||rest>0){
          if(++n>220)throw Error('turn duration')
          if(rest>0)rest--
          simulate()
          now+=1000/60
          if(n%3===0)avatar.patient.update(now,s.outfit==='sailor')
        }
        // Freeze only the output resolution during a capture. Motion,
        // timer and grip handling still use the actual input sequence.
        const desc=Object.getOwnPropertyDescriptor(c,'moving')
        try{
          Object.defineProperty(c,'moving',{configurable:true,get:()=>false})
          avatar.render(now)
        }finally{
          if(desc)Object.defineProperty(c,'moving',desc)
          else delete c.moving
        }
        avatar.scene.updateMatrixWorld(true)
        const can=avatar.renderer.domElement,res=avatar.renderer.getViewport(new THREE.Vector4()).z
        const ctx=surface2D(res)
        ctx.drawImage(can,0,can.height-res,res,res,0,0,res,res)
        return [n,angle(),d.x,d.y,d.z,ctx.canvas.toDataURL('image/webp',.967).split(',')[1]]
      }
      for(let j=0;j<46;j++)simulate()
      avatar.render(now)
      avatar.scene.updateMatrixWorld(true)
      const v=new V(314,-205,17).project(c.camera)
      const r=el('unit').getBoundingClientRect()
      return [r.x+r.width*(1+v.x)/2,r.y+r.height*(1-v.y)/2]
    }""")
    out.mkdir(exist_ok=True, parents=True)
    def write(index, goal, delay=0):
        *motion, data = ev('args=>recordPose(...args)', [goal,delay])
        print(outfit, index, [round(x,2) for x in motion],flush=True)
        assert abs(motion[1]-goal) < 11, motion
        (out/f'turn{index}.webp').write_bytes(b64decode(data))

    write(0, 0)
    touch('Start', pos)
    assert ev('!!grab?.bodyTurn && grab.n===trunk.upper && !turnPad.hidden')
    control = ev("""()=>{const b=turnPad.children[0],r=b.getBoundingClientRect()
      const x=r.x+r.width/2,y=r.y+r.height/2
      if(!b.contains(document.elementFromPoint(x,y)))throw Error('unreachable button')
      return [x,y]
    }""")
    touch('Start',pos,control)
    touch('End',control,first=2)
    assert ev('simulation.turnover.running && !!grab?.bodyTurn')
    for i in range(1, 8):
        write(i, 22.5*i-2)
    ev('recordPose(180,26)')
    touch('End')
    write(8,180,37)
    assert ev('!grab&&!simulation.turnover.running&&turnPad.hidden&&!s.marks.length&&!localStorage.length')
    assert not errors,errors
    page.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--enable-unsafe-swiftshader'])
        record(b, Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3] if len(sys.argv)>3 else 'gym')
        b.close()
