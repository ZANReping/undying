"""Mobile / desktop WebGL test of trim switching, displacement and remote drag."""
from session import run

def check(page, phone):
    page.set_default_timeout(100000)
    ev=page.evaluate
    stats=ev("""()=>{
      const p=avatar.patient,rows=[]
      for (const key of ['classic','ribbon.denim.sun.lemon','storm.gym.none.none','sailor']){
        s.outfit=key;markRevision++;rebuildRig()
        avatar.render(1000+rows.length*100)
        const t=p.trims
        rows.push([key,t.stats.triangles,t.stats.missing,t.mesh.visible,p.mesh.material.defines.WARD_TRIMS])
      }
      return rows
    }""")
    assert all(tri>0 and bad==0 and vis and enabled for _,tri,bad,vis,enabled in stats),stats
    print('mobile' if phone else 'desktop',stats)
    x,y=ev("""()=>{
      const d=trunk.upper
      s.motion=true
      for(let i=0;i<24;i++)simulate()
      d.frame.released=true;d.x=335;d.y=66;d.z=12;refreshFrame(d)
      for(let i=0;i<195;i++){
        simulate()
        if(i%24===0)avatar.patient.update(1490+17*i,true)
      }
      place(101,333,295)
      const c=avatar.controls
      c.state.tilt=.34;c.place()
      window.P=avatar.ward.props;window.testVial=P.items.get('vial0')
      avatar.render(5000)
      return screenAt(testVial.x,testVial.y,testVial.z1)
    }""")
    if phone:
        c=page.context.new_cdp_session(page)
        def touch(kind,points):
            c.send('Input.dispatchTouchEvent',dict(type='touch'+kind,touchPoints=points))
        touch('Start',[dict(x=x,y=y,id=1)])
        touch('Move',[dict(x=x-35,y=y+15,id=1)])
    else:
        page.mouse.move(x,y)
        page.mouse.down()
        page.mouse.move(x-35,y+15)
    assert ev('P.held===testVial')
    result=ev("""()=>{
      const start=testVial.pos.clone(),k=restIsland.steps
      for(let i=0;i<45;i++){
        simulate()
        updateExpression(5100+i*17,17)
        if(i%9===0)avatar.render(5100+i*17)
      }
      return [trunk.upper.z,testVial.pos.distanceTo(start),restIsland.steps-k,
              avatar.renderer.getContext().getError(),testVial.fluid.mesh.visible]
    }""")
    if phone:touch('End',[])
    else:page.mouse.up()
    assert ev('!P.held')
    print('height, travel, independent steps, GL error, fluid visible',result)
    z,travel,steps,error,fluid=result
    assert z<-120 and travel>1 and steps>0 and not error and fluid,result

if __name__=='__main__':
    run(check)
