"""Check the mobile and desktop tweezer paths against a real projected face."""
import math
from session import run, shot


def check(page, phone):
    ev = page.evaluate
    client = page.context.new_cdp_session(page)
    label = 'touch' if phone else 'mouse'

    def touch(kind, point=None):
        touches = [dict(id=8,x=point[0],y=point[1])] if point else []
        client.send('Input.dispatchTouchEvent', dict(type='touch'+kind, touchPoints=touches))

    ev("""()=>{
      for(let i=0;i<60;i++)simulate()
      useTool(12)
      Object.assign(faceState,{blink:0,flinch:0,stress:0,jaw:0,clench:0})
      const c=avatar.controls,p=avatar.patient
      c.reset(true)
      window.refreshPull=()=>{
        avatar.patient.update(1500,true)
        avatar.scene.updateMatrixWorld(true)
        avatar.instruments.update(performance.now()+210)
        avatar.instruments.hide()
      }
      window.lookAtPull=(eye,angle,draw=true)=>{
        const pivot=new THREE.Vector3(eye?-13.7:.54,eye?12.9:31,eye?27:29)
        pivot.applyMatrix4(p.dentition.mesh.parent.matrixWorld)
        c.state.center.copy(pivot)
        Object.assign(c.state,{distance:eye?83:64,tilt:angle,turn:-Math.PI/2,roll:Math.PI/2})
        c.place()
        if(draw)avatar.render(performance.now())
        else refreshPull()
        avatar.scene.updateMatrixWorld(true)
      }
      window.findMargin=(name,eye,upper,touch)=>{
        const r=el('unit').getBoundingClientRect()
        const x0=313.5,y0=313.5+(upper?-1:1)*(eye?47:15)
        for(let i=0;i<340;i++){
          const radius=3.3*Math.sqrt(i),x=x0+radius*Math.cos(i*2.4),y=y0+radius*Math.sin(i*2.4)
          const q=c.hit(x,y,true),h=q&&actions.handles.find(q,false,touch)
          if(h?.label?.includes(name)&&h.zone===(eye?'lid':'mouth'))
             return [r.left+x*r.width/627,r.top+y*r.height/627]
        }
        throw Error('Missing visible margin '+name)
      }
      window.pullState=()=>{
        const f=p.face,t=avatar.instruments.contact
        return [actions.active?.op?.label,f.eyes[0],f.open,f.bias,t.x,t.y,t.z]
      }
      window.verifyRim=()=>{
        const f=p.face,op=f.pincer,b={}
        if(op.zone==='lid'){
          if(!p.eyes.lining.mesh.visible||outsideBody('rightEye'))return false
          lidSection(b,op.x,f)
        }else{
          const {gum,lip}=p.dentition.lining
          if(!gum.mesh.visible||!lip.mesh.visible||f.jaw>=f.open*.4)return false
          lipSection(b,op.x,f.open,f.tension,f.lip,f.bite,f.bias,f.blank,f.lipPin)
        }
        const edge=new THREE.Vector3()
        if(!f.margin(edge,op.x,op.upper?b.upper-.15:b.lower+.15))return false
        edge.applyMatrix4(p.dentition.mesh.parent.matrixWorld)
        return edge.distanceTo(avatar.instruments.contact)<.22
      }
      refreshPull()
    }""")
    for eye, upper, name, key in [(False,True,'上唇','lip-up'),(False,False,'下唇','lip-down'),
                                  (True,False,'下眼睑','lid-down'),(True,True,'上眼睑','lid-up')]:
        ev("e=>lookAtPull(e,0,false)",eye)
        x,y = ev("a=>findMargin(...a)",[name,eye,upper,phone])
        if phone:
            touch('Start',(x,y))
        else:
            page.mouse.move(x,y)
            page.mouse.down()
        assert name in (ev('pullState()[0]') or ''), ev('pullState()')
        ev("actions.tick(actions.active.start+310);refreshPull()")
        before = ev('pullState()')
        target = [x+(10 if phone else 19),y+(-1 if upper else 1)*(78 if phone else 143)]
        if phone:
            touch('Move',target)
        else:
            page.mouse.move(*target)
        page.wait_for_function("Math.abs(avatar.patient.precision.current.local.y)>2",polling=25)
        ev("e=>lookAtPull(e,0)",eye)
        moved = ev('pullState()')
        assert ev('verifyRim()'), (key,moved)
        if eye and upper:
            assert ev("""()=>{
              const g=avatar.instruments.kit.get(12).root.parent
              const dir=new THREE.Vector3().setFromMatrixColumn(g.matrixWorld,0).normalize()
              return dir.x<-.42&&dir.y<-.06&&dir.z>.42
            }"""), 'Forceps handle pointing into fringe'
        assert math.dist(moved[4:],before[4:])>.5, (moved,before)
        if eye:
            assert ev("!outsideBody('rightEye')&&avatar.patient.face.eyes[1]<.05")
        else:
            assert moved[2]>.2 and abs(moved[3])>.25, moved
        shot(page, label+'-'+key)
        ev("e=>lookAtPull(e,.974)",eye)
        assert ev('verifyRim()'), (key,ev('pullState()'))
        assert math.dist(moved[4:],ev('pullState()')[4:])<.07
        shot(page, label+'-'+key+'-profile')
        if phone:
            touch('End')
        else:
            page.mouse.up()
        ev("refreshPull()")
        assert ev("!actions.active&&!avatar.patient.face.pincer&&!s.marks.length&&!s.taps&&!s.power")
        assert ev("!avatar.patient.dentition.lining.lip.mesh.visible&&!avatar.patient.eyes.lining.mesh.visible")
        print('OK',label,key,'front & profile',round(math.dist(moved[4:],before[4:]),2),flush=True)


if __name__ == '__main__':
    run(check)
