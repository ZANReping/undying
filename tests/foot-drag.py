"""Pick the actual foot with browser input and check the transported transverse axis."""
from session import run

def check(page, phone):
    tag = 'touch' if phone else 'mouse'
    ev = page.evaluate
    page.set_default_timeout(120000)
    session = page.context.new_cdp_session(page)
    def touch(kind, points=()):
        session.send('Input.dispatchTouchEvent',dict(type='touch'+kind,
            touchPoints=[dict(x=x,y=y,id=i+1) for i,(x,y) in enumerate(points)]))
    ev("""()=>{
      s.motion=true;s.detail=true;s.sound=false
      useTool(12);toggleDrag(true)
      window.selectFoot=(id,sock)=>{
        s.footwear=barePair()
        s.footwear[id-5].sock=sock
        s.marks=[{p:id,id,i:7,cut:true,...cutSite(id,518)}]
        delete rig[id];markRevision++;rebuildRig();drawWounds()
        const c=rig[id].parts.at(-1),edge=c.edges.at(-1),{a,b}=edge,d=side(id)
        for(const n of c.nodes){n.px=n.x=n.bx+82*d;n.py=n.y=n.by-25;n.lift=n.prevLift=100;n.liftV=0}
        contactBounds()
        const mid=new THREE.Vector3((a.x+b.x)*.5,-(a.y+b.y)*.5,(nodeHeight(id,a)+nodeHeight(id,b))*.5)
        const C=avatar.controls;C.reset(true);C.state.distance=274
        C.state.center.copy(mid);C.place()
        avatar.render(3000+id*2000);avatar.scene.updateMatrixWorld(true)
        const rect=renderArea.getBoundingClientRect()
        for(const k of [.32,.28,.72,.82,.21,.42])for(const w of [6,-6,4,-4,1,0]){
          const x=lerp(a.x,b.x,k)+w,y=lerp(a.y,b.y,k),z=lerp(nodeHeight(id,a),nodeHeight(id,b),k)
          const p=screenAt(x,y,z)
          const pick=C.hit((p[0]-rect.x)*627/rect.width,(p[1]-rect.y)*627/rect.height,true)
          if(pick?.c===c&&pick.edge===edge&&!pick.cap&&document.elementFromPoint(...p)?.id==='target')return [...p,rect.width]
        }
        return null
      }
      window.measureFoot=()=>{
        const {c,edge:e}=grab,{a,b}=e
        const V=THREE.Vector3
        const axis=()=>{
          const slope=nodeHeight(c.id,b)-nodeHeight(c.id,a)
          const dir=new V(b.x-a.x,b.y-a.y,slope).normalize()
          return new V(dir.y,-dir.x,0).normalize().applyAxisAngle(dir,-e.volume.spin)
        }
        let max=0,sum=0,prev=axis()
        for(let i=0;i<270;i++){
          simulate()
          const next=axis()
          if(i>=150){const r=next.angleTo(prev);sum+=r;max=Math.max(max,r)}
          prev=next
        }
        avatar.render(20000+c.id*2000)
        const P=avatar.patient.mesh.geometry.attributes.position.array
        return {sum,max,id:c.id,k:grab.k,pitch:e.volume.pitch,offset:grab.pin.u,finite:P.every(Number.isFinite)}
      }
    }""")
    for id,sock in [(5,'none'),(6,'long')]:
        start=ev('([id,sock])=>selectFoot(id,sock)',[id,sock])
        assert start, (tag,id,'no visible grip')
        x,y,w=start
        if phone:
            touch('Start',[(x,y)])
        else:
            page.mouse.move(x,y)
            page.mouse.down()
        assert ev('!!(grab?.c.free&&grab.edge.foot&&grab.pin)'),(id,start)
        for n in range(1,9):
            dest = (x+n*w*.017,y-n*w*.007)
            if phone:
                touch('Move',[dest])
            else:
                page.mouse.move(*dest)
            ev('for(let i=0;i<4;i++)simulate()')
        r=ev('measureFoot()')
        assert r['id']==id and r['finite'] and r['max']<.017 and r['sum']<.18,r
        if phone:
            touch('End')
        else:
            page.mouse.up()
        assert ev('!grab')
        print('OK',tag,sock,'rotation during last 120 ticks',r)
if __name__=='__main__':run(check)
