"""Touch two digits and physically bring a vial into contact with a patch."""
from session import run, shot
from interactions import setup


def check(page, phone):
    ev=page.evaluate
    tap=page.touchscreen.tap if phone else page.mouse.click
    press=page.tap if phone else page.click
    mode='phone' if phone else 'desktop'
    page.set_default_timeout(90000)
    ev("""()=>{
      useTool(13)
      window.t=2013;window.B=avatar.workshop.bonds
      window.advance=(n=1)=>{
        for(let j=0;j<n;j++){
         simulate()
         if(j<n-1)avatar.patient.update(t+=16.7,true)
        }
        avatar.render(t+=16.7);avatar.scene.updateMatrixWorld(true)
      }
      window.aim=(x,y,z,d)=>{
       place(x,y,d);avatar.controls.state.center.z=z;avatar.controls.place();advance(1)
      }
      window.locate=(digit,toe=false)=>{
       const r=renderArea.getBoundingClientRect()
       let best,cost=1e6
       for(let j=0;j<1350;j++){
        const u=Math.sqrt(j)*5.6,x=313.5+u*Math.cos(2.4*j),y=313.5+u*Math.sin(2.4*j)
        const px=r.x+x*r.width/627,py=r.y+y*r.height/627
        if(document.elementFromPoint(px,py)!==target)continue
        const q=avatar.controls.hit(x,y,true),op=q&&avatar.patient.precision.digit(q)
        if(op?.f!==digit||op.zone!==(toe?'toe':'finger'))continue
        const m=Math.abs(op.along-.76)
        if(m<cost){cost=m;best=[px,py]}
        if(m<.028)break
       }
       return best
      }
      aim(246,300,-14,138)
    }""")
    assert ev("el('workOptions').hidden")
    for toe in (False,True):
        if toe:
            ev("aim(286,563,19,152)")
        pts=[ev("v=>locate(...v)",[d,toe]) for d in [0,3]]
        assert all(pts),pts
        tap(*pts[0])
        assert ev("B.first?.a.pin&&B.pins.length===1"), ev("el('line').textContent")
        tap(*pts[1])
        before=ev("advance();window.rigTie=B.pins[0];[rigTie.a.pos.distanceTo(rigTie.b.pos),rigTie.a.data.name,rigTie.b.data.name]")
        after=ev("advance(20);rigTie.a.pos.distanceTo(rigTie.b.pos)")
        assert ev("rigTie.active&&rigTie.mesh.geometry.attributes.position.array.every(Number.isFinite)&&s.bonds.length===1")
        assert ev("rigTie.a.pin.op.chain!==rigTie.b.pin.op.chain")
        # Visible loops alone do not guarantee a working two-ended force.
        assert 0 < after < before[0] - .25, (mode,toe,before,after)
        print('OK',mode,before,after)
        shot(page,mode+('-toe-tie' if toe else '-tie'))
        press('#workUndo')
        assert ev("!B.pins.length&&!s.bonds.length")
    ev("useTool(14);aim(292,440,0,214)")
    tap(*ev('screenAt(292,440)'))
    assert ev("advance();window.glued=B.pins[0];glued.mesh.visible&&!glued.b&&s.bonds.length===1")
    # Move the real prop to the contact point; no call to an attach function.
    assert ev("""()=>{
      const P=avatar.ward.props,p=P.items.get('vial0')
      const v=glued.a.pos
      p.dock=null;p.changed=true;p.pos.set(v.x,v.y,v.z+(p.z1-p.z0)/2+1)
      P.sync(p);p.group.updateWorldMatrix(true,true)
      avatar.render(t+=17)
      if(glued.b?.obj!==p)return false
      const h=glued.a.pos.z
      p.pos.z+=35;P.sync(p);p.group.updateWorldMatrix(true,true)
      avatar.render(t+=17);s.layout=avatar.ward.fixtures.layout();save()
      return glued.stretch>25&&glued.a.pos.z>h+1&&glued.tension>.4
    }"""),ev("s.bonds")
    ev('avatar.controls.state.tilt=.71;avatar.controls.place();avatar.render(t+=17)')
    shot(page,mode+'-tape')
    page.reload()
    page.wait_for_function('ready',polling=70)
    setup(page)
    assert ev("avatar.render(1900);avatar.workshop.bonds.pins[0].active&&s.bonds[0].b.item==='vial0'")
    print('OK',mode,'tape waits, binds, stretches, reloads')


run(check)
