"""Real WebGL recycler, physical drop, thickening, two pigments and pause."""
from pathlib import Path
import sys
from session import run


def check(page,phone):
    folder=Path(sys.argv[1]).parent
    mode='touch' if phone else 'desktop'
    ev=page.evaluate
    page.set_default_timeout(150000)
    def shot(name):
        if '--shots' in sys.argv:
            page.locator('#unit').screenshot(path=folder/(mode+'-bath-'+name+'.png'))
    page.add_style_tag(content='#bay>*:not(#unit){visibility:hidden!important}#unit{image-rendering:auto}')
    ev("""()=>{
      useTool(12);toggleDrag(true)
      s.clinic.recycler=true
      window.clockBin=1500
      const A=avatar,st=A.ward.station,P=A.ward.props,W=A.waste
      st.sync()
      const c=A.controls,b=st.position,B=st.bath
      window.bathState=()=>[B.liquid.color.getHexString(),B.liquid.opacity,W.pending.size,s.bathMix]
      window.showBath=(tilt=.61,distance=623,turn=-.38)=>{
       c.reset(true)
       c.state.center.set(b.x,-b.y,-66)
       Object.assign(c.state,{distance,tilt,turn,roll:.22});c.place()
       A.render(clockBin+=16);A.scene.updateMatrixWorld(true)
       return bathState()
      }
      window.bathWait=n=>{for(let j=0;j<n;j++)W.tick(clockBin+=200)}
      window.immerse=(id,x,y,color)=>{
       const p=P.items.get('vial'+id)
       p.fluid.mesh.material.color.set(color)
       p.pos.set(b.x+x,b.y+y,39);P.sync(p);P.wake(p)
       for(let j=0;j<120;j++){P.tick();W.tick(clockBin+=17)}
       if(!(p.z0<b.z+1&&p.z0>b.z-3&&W.pending.get('p-'+p.key)))throw Error('missed receiver')
      }
      window.blobs=()=>Array.from(B.bubbles.instanceMatrix.array.slice(0,16))
      showBath()
    }""")
    fresh=ev('bathState()')
    assert fresh[2]==0 and fresh[1]<.6,fresh
    shot('fresh')
    bubbles=ev('blobs()')
    red=ev("immerse(2,-47,-25,0xc44729);bathWait(23);showBath()")
    assert red[0]!=fresh[0] and red[1]>fresh[1]+.1 and red[2]==1,red
    assert bubbles!=ev('blobs()')
    shot('red')
    blue=ev("immerse(4,43,47,0x2444e3);bathWait(8);showBath()")
    assert blue[0]!=red[0] and blue[1]>red[1] and blue[2]==2,blue
    shot('plumes')
    final=ev("bathWait(65);showBath()")
    assert final[1]>.91 and final[2]==0 and final[3][3]>1.5,final
    shot('mixed')
    stored=ev("save();JSON.parse(localStorage.getItem(key)).bathMix")
    assert final[3]==stored
    print('OK',mode,'bath',fresh,red,blue,final)


run(check)
