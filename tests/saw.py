"""Check the real guide-bar transform against the posed cutting front."""
from pathlib import Path
import argparse
import os

from playwright.sync_api import sync_playwright
import browser as fixture


def check(browser, data):
    page, errors = fixture.launch_page(browser, data)
    stats = page.evaluate("""()=>{
      const a=avatar,c=a.controls,kit=a.instruments,V=THREE.Vector3
      const root=kit.kit.get(7).root,pos=kit.contact
      s.unlocked=[4,5,6,7];s.sound=false;select(7,true)
      const stats={labels:[],calls:0,worstTip:0,front:0,alignment:1,drift:0,coplanar:0,tracks:0}
      const axis=(x,y,z)=>new V(x,y,z).transformDirection(root.matrixWorld)
      const check=(test,n)=>{if(!test)throw Error(n)}
      const test=(label,x,y,z,site)=>{
        actions.cancel();cooldown=0;c.reset(true)
        c.state.center.set(x,-y,z);c.state.distance=391;c.place()
        a.patient.update(1200,true);a.scene.updateMatrixWorld(true)
        const q=c.hit(313.5,313.5)
        check(q,label+' miss')
        actions.begin(313.5,313.5,q)
        const st=actions.active
        check(st?.i===7&&!!st.site===site,label+' planning '+q.p+'/'+q.region)
        stats.labels.push(label)
        for(const f of [.065,.23,.462,.674,.844,.946]){
          const t=st.start+st.duration*f
          actions.tick(t);a.patient.update(t,true);a.scene.updateMatrixWorld(true)
          let prev
          for(const [turn,tilt,roll] of [[0,0,0],[.77,.49,-.58],[-1.1,-.51,.86]]){
            Object.assign(c.state,{turn,tilt,roll});c.place();kit.update(t);a.scene.updateMatrixWorld(true)
            check(kit.rack.visible&&st.bar,label+' no bar')
            const p=root.localToWorld(new V(root.userData.nose,0,0))
            const u=axis(1,0,0),v=axis(0,0,1)
            let goal,expected
            if(site){
              const F=a.patient.cuttingFrame(st.region,st.site.y)
              goal=F.u.clone().multiplyScalar(st.dir)
              expected=Math.abs(pos.clone().sub(F.o).dot(goal)/st.site.r-sawFront(st.edgeFraction))
              stats.coplanar=Math.max(stats.coplanar,Math.abs(v.dot(F.n)),Math.abs(v.dot(F.u)))
            }else{
              const path=st.track,top=path.length-1
              check(top>2,label+' missing track')
              const w=top*st.edgeFraction,j=Math.min(top-1,Math.floor(w))
              const at=k=>a.patient.surfaceIndex.anchor(path[k],new V())
              const from=at(j),to=at(j+1)
              expected=pos.distanceTo(from.clone().lerp(to,w-j))
              goal=from.sub(to).normalize()
              stats.tracks++
            }
            stats.worstTip=Math.max(stats.worstTip,p.distanceTo(pos))
            stats.front=Math.max(stats.front,expected)
            stats.alignment=Math.min(stats.alignment,u.dot(goal))
            if(prev)stats.drift=Math.max(stats.drift,u.distanceTo(prev.u),p.distanceTo(prev.p),v.distanceTo(prev.v))
            prev={u,v,p};stats.calls++
          }
        }
        actions.cancel()
      }
      for(let k=0;k<29;k++)simulate()
      a.render(950)
      test('right',287,437,0,true);test('left',341,438,7,true)
      test('collar',314,111,10,true);test('cloth',314,203,26,true);test('shoulder',294,136,22,false);test('collar fold',314,131,26,false);test('hair',311,36,44,false)
      const part=rig[5].main,e=part.edges[1]
      grab={c:part,edge:e,k:.56,n:e.b,x:210,y:375,raise:102,roll:.41,
       startX:lerp(e.a.x,e.b.x,.56),startY:lerp(e.a.y,e.b.y,.56)}
      for(let k=0;k<38;k++)simulate()
      s.motion=false
      test('raised',lerp(e.a.x,e.b.x,.55),lerp(e.a.y,e.b.y,.55),nodeHeight(5,e.a),true)
      grab=null
      // Use the live selection and completion path, including a second
      // cut on a previously separated band and the bed recovery control.
      c.reset(true)
      for(const [i,y] of [166,218].entries()){
        actions.cancel();cooldown=0
        c.state.center.set(301,-y,24);c.state.distance=391;c.place()
        for(let j=0;j<40;j++)simulate()
        a.patient.update(3500,true);a.scene.updateMatrixWorld(true)
        const q=c.hit(313.5,313.5)
        check(q?.region===3,'missed torso')
        actions.tap(313.5,313.5,q)
        const st=actions.active
        check(st?.site?.torso,'wrong site '+q.y)
        const prev=s.pain
        actions.tick(st.start+st.duration+20)
        a.patient.update(3800,true)
        check(trunk.cuts.length===i+1&&s.coma,'split did not commit')
        check(!i||s.pain===prev,'detached impact propagated')
        check(!a.patient.sections.stats.boundaries,'open contour')
        check(!sawSite(q),'duplicate split')
      }
      const lower=trunk.parts.at(-1)
      grab={n:lower,c:spine,x:101,y:60,zero:0,height:61,spatial:true,startX:0,startY:lower.y}
      for(let k=0;k<55;k++)simulate()
      grab=null
      check(lower.z>50,'could not lift the lower carrier')
      for(let k=0;k<64;k++)simulate()
      check(!lower.z&&lower.x>98&&lower.y>57,'carrier spring or gravity')
      actions.cancel();cooldown=0
      const y=lower.mark.y+lower.y
      c.state.center.set(314+lower.x,-y,4)
      Object.assign(c.state,{distance:187,tilt:-1.25,turn:0,roll:0});c.place()
      a.render(4200);a.scene.updateMatrixWorld(true)
      let picked=null
      for(const i of [0,20,-20,44,-44,65,-65])for(const j of [0,20,-20,44,-44,65,-65]){
        const x=313.5+i,z=313.5+j,q=c.hit(x,z)
        if(q?.organ&&!organBone(q.organ.index)){picked={x,z,q};break}
      }
      check(picked,'missing pick through exposed section')
      const {x,z,q}=picked
      stats.picked=q.organ.key
      const size=()=>Object.keys(s.loose).length
      actions.tap(x,z,q)
      let op=actions.active
      check(op?.site?.organ,'organ did not get saw ownership')
      actions.tick(op.start+op.duration*.53);kit.update(op.start+op.duration*.53)
      actions.cancel();check(!size(),'cancel changed the organ')
      actions.tap(x,z,q);op=actions.active
      actions.tick(op.start+op.duration+1)
      check(size()===2,'organ split did not commit')
      a.render(4600)
      const half=[...a.loose.pieces.values()].find(p=>p.mesh.visible)
      check(half,'missing loose piece')
      const h={...half.mesh.userData.pick(),world:half.mesh.localToWorld(new V())}
      actions.cancel();cooldown=0
      actions.tap(x,z,h);op=actions.active
      check(op?.site?.organ,'loose tool selected drag')
      actions.tick(op.start+op.duration+1)
      check(size()===3,'second organ cut failed')
      recover();a.patient.update(5000,true)
      check(!trunk.parts.length&&!s.coma&&!a.patient.sections.stats.used,'stale sections')
      // Complete a real shoulder pick with motion enabled. Capture both
      // ends relative to the moving torso, through release and settling.
      actions.cancel();cooldown=0;s.motion=true;select(7,true);c.reset(true)
      c.state.center.set(273,-125,8);c.state.distance=330;c.place()
      for(let k=0;k<38;k++)simulate()
      a.render(5400);a.scene.updateMatrixWorld(true)
      const shoulder=c.hit(313.5,313.5)
      check(shoulder&&sawSite(shoulder)?.y===131,'shoulder selection')
      actions.tap(313.5,313.5,shoulder)
      const cut=actions.active
      actions.tick(cut.start+cut.duration+1)
      check(rig[1].main.socket&&legReflex.hold>0,'shoulder completion or reflex')
      const t=trunk.upper
      grab={n:t,c:spine,x:61,y:26,zero:0,height:66,spatial:true,startX:0,startY:0}
      let peak=0
      for(let k=0;k<115;k++){
        if(k===45)grab=null
        simulate()
        const [a,b]=rig[1].main.nodes
        peak=Math.max(peak,Math.abs(b.lift-t.z),Math.abs(b.x-a.x+.33318),Math.abs(b.y-a.y-3.00787))
      }
      check(peak<.01&&!t.z,'unstable shoulder')
      stats.shoulderDrift=peak
      return stats
    }""")
    assert not errors, errors
    print('Guide bar', stats)
    assert stats['calls']==144 and stats['tracks']==54
    assert stats['worstTip']<.0001 and stats['front']<.001
    assert stats['alignment']>.99999 and stats['drift']<.001 and stats['coplanar']<.00001
    page.close()
    print('OK  both sides, raised leg, neck, fabric, hair, rolled cameras, motion off, continuous torso splits and recovery')


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file',nargs='?',type=Path,default=fixture.ROOT/'dist'/'Undying.html')
    args=parser.parse_args()
    with sync_playwright() as pw:
        chromium=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                    args=['--enable-unsafe-swiftshader'])
        check(chromium,args.file.read_bytes())
        chromium.close()
