"""Exact reproducible camera angles for checking seams on the posed scan."""
from pathlib import Path
import sys
from session import run


def check(page, phone):
    destination=Path(sys.argv[1]).parent
    ev=page.evaluate
    page.set_default_timeout(85000)
    page.add_style_tag(content='#bay>*:not(#unit){visibility:hidden!important}#unit{image-rendering:auto}')
    ev("""()=>{
      s.motion=false;s.detail=true;s.outfit='underwear';s.marks=[];drawWounds()
      for(let i=0;i<46;i++)simulate()
      window.look=(x,y,z,d,tilt=0,turn=0,roll=-turn)=>{
        const c=avatar.controls;c.reset(true);c.state.center.set(x,-y,z)
        Object.assign(c.state,{distance:d,tilt,turn,roll});c.place()
        const t=performance.now()+300
        for(let j=0;j<3;j++)avatar.patient.update(t+120*j,s.outfit==='sailor')
        renderFigure(t+370)
      }
      window.chestAt=(y)=>{
        s.marks=[{...trunkSite({y,region:3}),p:3,i:7,seed:47,cut:true}]
        rebuildRig();drawWounds()
      }
      window.liftArm=(x=395,y=98,z=9)=>{
        const c=rig[2].main,edge=c.edges[0],n=edge.b
        grab={c,edge,n,x,y,raise:z,k:1,roll:0,startX:n.x,startY:n.y}
        for(let i=0;i<68;i++)simulate()
        return c.nodes.map(n=>[n.x,n.y,nodeHeight(2,n)])
      }
    }""")
    def shot(name,script):
        ev(script)
        page.locator('#unit').screenshot(path=destination/(name+'.png'))
        print(name)
    if '--neck' in sys.argv:
        ev("s.outfit='gym';s.pain=0;s.motion=false;gaze.x=gaze.y=gaze.tx=gaze.ty=0")
        shot('chin','look(314,89,8,324,1.505,Math.PI/2,0)')
        shot('chin2','look(314,87,6,297,1.28,Math.PI/2,0)')
        shot('chin3','look(314,87,6,342,1.28,-Math.PI/2,0)')
    if '--gravity' in sys.argv:
        ev("""()=>{
          s.outfit='gym';s.pain=0;s.training.fatal={active:5};s.footwear=barePair()
          window.edgePose=side=>{
            s.marks=[{id:0,p:0,neck:true,i:7,cut:true,y:neckLine,x:314}];markRevision++;rebuildRig();resetCarrier()
            const d=trunk.upper
            if(side){
              Object.assign(d,{x:126,y:110,z:0})
              d.frame.q.setFromAxisAngle(new THREE.Vector3(0,0,1),Math.PI/2)
            }else Object.assign(d,{x:0,y:-177,z:0})
            refreshFrame(d);d.frame.grounded=true;drawWounds()
            for(let i=0;i<86;i++)simulate()
            const p=new THREE.Vector3()
            return [110,156,204,245,278].map(y=>{bodyPoint(p,d,314,y,0);return p.toArray()})
          }
        }""")
        print('overhang R',ev('edgePose(true)'))
        shot('edge-r','look(431,304,-38,481,1.31)')
        shot('edge-ra','look(431,304,-38,537,.76,.23)')
        print('overhang N',ev('edgePose(false)'))
        shot('edge-n','look(314,29,-32,517,1.22,Math.PI/2,0)')
        shot('edge-na','look(314,29,-32,555,.79,Math.PI/2,0)')
    if '--hair' in sys.argv:
        shot('bob',"s.outfit='sailor';look(314,58,16,254)")
        shot('profile',"look(314,58,16,259,1.11,Math.PI/2)")
        shot('temple',"look(314,58,16,246,.64,-Math.PI/2)")
    if '--fit' in sys.argv:
        ev("s.outfit='underwear'")
        shot('chest','chestAt(157);look(314,154,14,266)')
        shot('slice','look(314,157,3,281,.55,.5)')
        if '--open' in sys.argv:
            shot('exposed','trunk.parts[0].y=81;look(314,148,6,219,1.07,.083)')
            shot('neckface',"""s.marks=[{cut:true,id:0,p:0,i:7,y:neckLine,neck:true}];
              rebuildRig();drawWounds();trunk.upper.y=49;spine.head.x=120;spine.head.y=22;look(314,140,2,194,-1.05)""")
        ev('s.marks=[];drawWounds();rebuildRig();resetCarrier()')
        print('arm',ev('liftArm()'))
        shot('shoulder','look(365,126,10,234)')
        shot('upper','look(365,126,10,225,.74,1.23)')


run(check)
