"""Exercise the deployed film shader and the in-game point and drag modes."""
from session import run, shot


def check(page, phone):
    page.set_default_timeout(160000)
    ev = page.evaluate
    tap = page.touchscreen.tap if phone else page.mouse.click
    suffix = 'mobile' if phone else 'desktop'
    x, y = ev("""()=>{
      window.group=avatar.workshop.bonds
      useTool(14);place(292,440,124)
      avatar.render(1800)
      return screenAt(292,440)
    }""")
    tap(x, y)
    assert ev("""()=>{
      avatar.render(1820)
      window.film=group.pins[0]
      return film?.mesh?.visible&&!film.b&&film.mesh.material.opacity<.09&&film.a.film.points.length===117
    }""")
    shot(page,'surface-'+suffix)
    print('OK', suffix, 'transparent contact patch')
    assert ev("""()=>{
      const P=avatar.ward.props,p=P.items.get('vial0'),v=film.a.pos
      p.dock=null;p.changed=true;p.pos.set(v.x,v.y,v.z+(p.z1-p.z0)/2+1)
      P.sync(p);p.group.updateWorldMatrix(true,true);avatar.render(1850)
      if(film.b?.obj!==p)return false
      const anchor=film.a.pos.z
      p.pos.z+=29;P.sync(p);p.group.updateWorldMatrix(true,true)
      const {controls:c}=avatar
      c.state.center.set(v.x,-v.y,v.z+13);c.state.tilt=.96;c.state.turn=.74
      c.place();avatar.render(1880)
      const g=film.mesh.geometry
      return film.active&&film.a.pos.z>anchor+.85&&film.stretch>21&&g.drawRange.count===g.index.count
        &&g.attributes.normal.array.every(Number.isFinite)
    }""")
    shot(page,'tension-'+suffix)
    print('OK', suffix, 'adhesive joined to moving prop and stretched')


run(check)
