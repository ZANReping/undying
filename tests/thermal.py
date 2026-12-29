"""Exercise thermal traces using the actual WebGL renderer and section texture."""
import os
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright
from browser import launch_page
from interactions import setup

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                          args=['--enable-unsafe-swiftshader'])
    tab,errors=launch_page(b,Path(sys.argv[1]).read_bytes())
    setup(tab)
    ev=tab.evaluate
    ev("""()=>{
      useTool(5)
      window.prime=(x=287,y=437)=>{
        actions.cancel();s.marks=[];s.loose={};s.health=s.mind=100;s.pain=0;s.coma=false
        s.outfit='sailor';s.motion=true;drawWounds();rebuildRig()
        place(x,y,322)
        cooldown=0;useTool(5)
        return avatar.controls.hit(313.5,313.5)
      }
      window.flame=(q,mobile=false)=>{
        actions.begin(313.5,313.5,q,{pointerType:mobile?'touch':'mouse'})
        window.startQA=actions.active.start
      }
      window.hot=()=>{
        let n=0
        for(const k of avatar.patient.mesh.geometry.attributes.warmth.array)if(k)n++
        return n
      }
      window.pageQA=(id,free=false)=>{
        const tile=sectionTile(id,0,free)
        const data=impactMap.getImageData(64*(tile%24),640+64*Math.floor(tile/24),64,64).data
        let h=0
        for(const x of data)h=Math.imul(h^x,16777619)
        return h
      }
    }""")
    assert ev("""()=>{
      const q=prime()
      for(const mobile of [true,false])for(const n of [2,7,24,30,60,90,120,144,240]){
        flame(q,mobile)
        for(let j=1;j<=n;j++)actions.tick(startQA+j*1000/n)
        if(Math.abs(actions.active.progress-.797)>.0001)throw Error([mobile,n,actions.active.progress])
        actions.cancel()
      }
      refresh()
      return !actions.preview.length&&!hot()&&!s.marks.length
    }""")
    print('OK  equal hold time on mouse and touch at nine update rates')
    for label,x,y in [('skin',287,437),('cloth',314,203),('hair',311,36)]:
        flags=ev("""([x,y])=>{
          const q=prime(x,y);flame(q)
          actions.tick(startQA+620)
          const st=refresh()
          window.holdN=hot()
          avatar.render(startQA+620)
          const m=actions.preview[0]
          return [m.hair?'hair':m.cloth?'cloth':'skin',holdN,st.heat,st.vertices]
        }""",[x,y])
        assert flags[0]==label and flags[1]>12 and flags[2]>.6 and flags[3]==0,flags
        values=ev("""()=>{
          for(let i=1;i<=5;i++){
            actions.move(313.5+i*2,313.5+i*13,avatar.controls.hit)
            actions.tick(startQA+620+110*i)
            refresh()
          }
          const n=hot()
          actions.cancel()
          const idle=refresh()
          return [n>holdN,hot(),idle.heat,actions.preview.length,s.marks.length]
        }""")
        assert values==[True,0,0,0,0],(label,values)
        assert ev("""([x,y])=>{
          const q=prime(x,y);s.motion=false
          flame(q)
          actions.tick(startQA+1000)
          const active=refresh(),n=hot()
          actions.end(313.5,313.5,avatar.controls.hit)
          const idle=refresh()
          return n>0 && !hot() && active.vertices===0 && idle.heat>.77 && idle.vertices>0 &&
            s.marks.some(m=>m.i===5&&m.trace.length)
        }""",[x,y])
        print('OK ',label,'hold, sweep, WebGL display, cancellation and commit with effects off')

    assert ev("""()=>{
      const src=prime()
      const plane={p:5,id:5,i:7,cut:true,seed:817,...cutSite(5,437)}
      const q={...src,x:plane.x,y:437,p:5,region:5,cap:{y:437,free:false,u:.13,v:-.12}}
      const existing={i:5,p:5,x:plane.x,y:437,seed:31,region:5,cap:{...q.cap,u:-.5},
        trace:[[-13,-3,0,.36]],spatial:false}
      s.marks=[plane,existing];drawWounds();rebuildRig();refresh()
      q.c=rig[5].main
      const old=pageQA(5),other=pageQA(5,true),rev=markRevision,change=heatRevision
      flame(q)
      actions.tick(startQA+1000)
      refresh()
      if(!hotTiles.size||old===pageQA(5)||heatRevision===change||hot())throw Error('No heat tile')
      if(markRevision!==rev||other!==pageQA(5,true))throw Error('Unrelated face changed')
      actions.cancel();refresh()
      if(old!==pageQA(5)||other!==pageQA(5,true)||hotTiles.size||markRevision!==rev)throw Error('Cap rollback')
      flame(q)
      actions.tick(startQA+1600)
      refresh()
      const painted=pageQA(5)
      actions.end(313.5,313.5,()=>q)
      refresh()
      if(painted!==pageQA(5)||other!==pageQA(5,true)||s.marks.length!==3)throw Error('Cap commit')
      drawWounds()
      return painted===pageQA(5) && !hotTiles.size
    }""")
    print('OK  warm section on top of a previous mark, opposite face untouched, exact replay')
    assert not errors,errors
    b.close()
