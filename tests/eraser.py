"""Check R29 local, selective and room-wide cleanup using the real input stack."""
import sys
from pathlib import Path
from session import run
from interactions import setup


def check(page, phone):
    ev = page.evaluate
    mode = 'mobile' if phone else 'desktop'
    page.on('pageerror',lambda e: print('page error',e))
    page.set_default_timeout(118000)
    touch = page.context.new_cdp_session(page) if phone else None
    tap = page.touchscreen.tap if phone else page.mouse.click
    press = page.tap if phone else page.click

    def button(selector):
        if not page.locator(selector).is_visible():
            press('#workFold')
        press(selector)
        if selector.startswith('[data-layer=') or selector == '#workClear' and '确认' not in ev("el('workClear').textContent"):
            press('#workFold')

    def frame():
        ev("""()=>{
          window.t=3140
          window.F=avatar.field;window.B=avatar.workshop.bonds;window.W=avatar.workshop
          window.ink=avatar.patient.ink
          window.advance=(n=0)=>{
            while(n-->0)simulate()
            avatar.patient.update(t+=21,s.outfit==='sailor')
            avatar.scene.updateMatrixWorld(true)
          }
          window.aim=(x=291,y=442,z=0,d=201)=>{
            place(x,y,d);avatar.controls.state.center.z=z;avatar.controls.place();advance()
          }
          window.rgb=(q=mid)=>{ink.flush();return ink.read(q)}
          window.A=(x,y)=>avatar.controls.hit(x,y,true)
          window.press=(v)=>screenAt(v.x,v.y,v.z)
          window.toScreen=(x,y=313.5)=>{
           const p=renderArea.getBoundingClientRect()
           return [p.x+p.width*x/627,p.y+p.height*y/627]
          }
          window.snap=()=>[s.power,s.pain,s.health,s.marks.length,s.fixings?.length||0,s.bonds?.length||0,F.threads.size]
          aim();window.mid=A(313.5,313.5)
          window.edge=A(313.5,360)
        }""")

    def stroke(x0,y0,x1,y1):
        a,b=ev('([x,y,u,v])=>[toScreen(x,y),toScreen(u,v)]',[x0,y0,x1,y1])
        if phone:
            def move(action, pt=None):
                rows=[] if not pt else [dict(x=pt[0],y=pt[1],id=1)]
                touch.send('Input.dispatchTouchEvent',{'type':action,'touchPoints':rows})
            move('touchStart',a)
            move('touchMove',[(a[0]+b[0])*.5,(a[1]+b[1])*.5])
            move('touchMove',b)
            move('touchEnd')
        else:
            page.mouse.move(*a);page.mouse.down();page.mouse.move(*b);page.mouse.up()

    def room():
        ev("advance()")
        return ev("snap()")

    def clean():
        button('#workClear');button('#workClear')
        return room()

    frame()
    assert ev('!!mid.anchor && !!edge.anchor && tools.length===25')
    ev("""()=>{
     const config=(i,color)=>Object.assign(W.choice(i),{color,opacity:100,size:6})
     config(16,'#252341');config(15,'#fb7566')
     Object.assign(W.choice(24),{layer:'all',size:9})
     useTool(16)
    }""")
    stroke(313.5,276,313.5,366)
    assert ev("rgb()[3]>240 && rgb()[0]<65"),ev('rgb()')
    ev('useTool(15)')
    stroke(313.5,276,313.5,366)
    assert ev("rgb()[0]>220 && rgb(edge)[0]>220"),ev('[rgb(),rgb(edge)]')
    # The side action works with another tool in use and preserves its selection.
    press('#clean')
    press('#cleanAll')
    assert ev("rgb()[3]===0 && rgb(edge)[3]===0 && s.selected===15")
    press('#clean')
    press('#cleanUndo')
    assert ev("rgb()[0]>220 && rgb(edge)[0]>220 && s.selected===15")
    page.keyboard.press('z')
    press('#workFold')
    assert ev("s.selected===24&&el('workOptions').offsetWidth>0")
    if '--shots' in sys.argv:
        ev("avatar.render(t+=18)")
        page.locator('#unit').screenshot(path=Path(sys.argv[1]).parent/(mode+'-eraser.png'))
    button('[data-layer="brush"]')
    before=room()
    tap(*ev('toScreen(313.5)'))
    print('localized paint erase',mode,ev('[rgb(),rgb(edge),s.inks.at(-1)]'))
    assert ev("rgb()[0]<65&&rgb()[3]>240&&rgb(edge)[0]>220")
    button('[data-layer="tattoo"]')
    tap(*ev("toScreen(313.5)"))
    assert ev("rgb()[3]===0 && rgb(edge)[0]>220"),ev('rgb()')
    button('#workUndo')
    assert ev("rgb()[0]<65&&rgb()[3]>240")
    button('[data-layer="all"]')
    stroke(304,310,326,318)
    assert ev('rgb()[3]===0&&rgb(edge)[0]>220')
    assert before==room()
    page.reload()
    page.wait_for_function('ready',polling=75)
    setup(page);frame()
    assert ev('rgb()[3]===0&&rgb(edge)[0]>220')
    print('OK',mode,'brush and tattoo with local undo, saved continuous stroke and unchanged vitals')
    ev("""()=>{
      s.outfit='gym';advance(35);aim(254,226,0,300);useTool(23)
    }""")
    def use(i,*xyz):
        ev('i=>{if(s.selected!==i)useTool(i)}',i);tap(*ev('p=>screenAt(...p)',list(xyz)));room()
    use(23,255,216,10)
    use(23,249,238,7)
    assert ev('F.live.size===2')
    use(21,244,254,5)
    assert ev('F.live.size===3 && [...F.live.values()].some(r=>r.end)')
    ev("useTool(24)")
    button('[data-layer="items"]')
    before=room()
    tap(*ev('press([...F.live.values()][0].spots[2])'))
    after=room()
    assert after[4]==2 and after[:4]==before[:4],(after,before)
    button('#workUndo')
    assert room()==before
    use(14,255,203,4)
    use(13,253,212,8)
    use(13,248,235,3)
    assert ev('B.pins.length===2&&s.bonds.length===2'),ev("[el('line').textContent,s.bonds]")
    ev('useTool(24);advance()')
    tap(*ev("press(B.pins[0].a.pos)"))
    assert room()[5]==1 and ev("B.pins[0].tie"),ev('snap()')
    button('#workUndo')
    assert room()[5]==2
    pos=ev("""()=>{
     const row=B.pins.find(r=>r.tie)
     // Pick a visible, unobstructed length of the hoop, leaving
     // one screen pixel of headroom for native touch rounding.
     for(const p of row.cable.points){
       const q=new THREE.Vector3(p.x,-p.y,p.z).project(avatar.controls.camera)
       const xy=press(p).map(Math.round),box=renderArea.getBoundingClientRect()
       const x=(xy[0]-box.x)*627/box.width,y=(xy[1]-box.y)*627/box.height
       if(document.elementFromPoint(...xy)!==target)continue
       if([[0,0],[0,1],[1,0],[-1,0],[0,-1]].every(([u,v])=>A(x+u,y+v)?.erasable===row))return xy
     }
    }""")
    assert pos
    ev("""()=>target.addEventListener('pointerdown',e=>{
      const q=A(...point(e))
      window.lastHit=[point(e),q?.erasable?.data,document.elementFromPoint(e.clientX,e.clientY).id]
     },{once:true,capture:true})""")
    tap(*pos)
    assert room()[5]==1 and ev("!B.pins[0].tie"),(pos,ev('[snap(),lastHit,el("line").textContent]'))
    button('#workUndo')
    ev("aim(289,341,16,245)")
    use(19,291,346,14)
    use(22,291,342.5,13)
    use(22,291,349.5,14)
    assert ev('F.threads.size===1'),ev('[el("line").textContent,s.marks.at(-1)?.cleaver,F.draft!=null,s.selected]')
    ev('useTool(24)')
    before=room()
    tap(*ev('press([...F.threads.values()][0].spots[1])'))
    assert room()[6]==0 and ev('s.marks.at(-1).cleaver')
    button('#workUndo')
    assert room()==before
    assert clean()==before[:4]+[0,0,0]
    assert ev('rgb(edge)[0]>220')
    button('#workUndo')
    assert room()==before
    button('[data-layer="all"]')
    assert clean()==before[:4]+[0,0,0]
    assert ev('rgb(edge)[3]===0 && !avatar.ward.props.list.some(p=>p.kind==="tether")')
    button('#workUndo')
    assert room()==before and ev('rgb(edge)[0]>220')
    print('OK',mode,'band, adhesive, clip, suture, rope, free tip, room clear, exact group undo')

run(check)
