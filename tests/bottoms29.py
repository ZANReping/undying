"""Exercise the production wardrobe materials, geometry and touch masks."""
from base64 import b64decode
from pathlib import Path
import sys
from session import run


def check(page, phone):
    page.set_default_timeout(120000)
    out = Path(sys.argv[1]).parent
    label = 'touch' if phone else 'mouse'
    page.evaluate("""()=>{
      Object.assign(s,{motion:true,detail:true,pixel:false,marks:[],loose:{},fixings:[],footwear:barePair()})
      rebuildRig()
      window.tryLower=([selection,view])=>{
        s.outfit=layerKey(...selection);markRevision++
        for(let i=0;i<18;i++)simulate()
        const a=avatar,c=a.controls,m=a.patient,g=m.mesh.geometry
        c.state.center.set(314,-256,0)
        Object.assign(c.state,{distance:310,tilt:0,turn:view,roll:0});c.place()
        a.render(2200)
        const can=a.renderer.domElement,res=a.renderer.getViewport(new THREE.Vector4()).z
        const frame=surface2D(res)
        frame.drawImage(can,0,can.height-res,res,res,0,0,res,res)
        const P=g.attributes.position.array,B=g.attributes.bindPoint.array,I=g.index.array,R=m.sections.regionAt
        let hem=0
        for(let j=0;j<Math.min(I.length,g.drawRange.count);j++){
          const i=I[j],k=3*i
          if(!Number.isFinite(P[k]+P[k+1]+P[k+2]))throw Error('Bad surface vertex '+i)
          if(R[i]===3&&B[k+1]>270)hem=Math.max(hem,P[k+1])
        }
        const covered=(x,y,z,id)=>panelEdges(x,y,z,id,s.outfit)>0
        if(!covered(21,248,21,3)||covered(24,342,14,5))throw Error('Wrong picking bounds')
        const fit=dressFit(s.outfit)
        if(fit.visibleBottom==='indigo'&&!(hem>299&&hem<309))throw Error('Unexpected length '+hem)
        if(fit.visibleBottom==='denim'&&(!covered(24,294,17,5)||covered(24,297,17,5)||covered(45,290,17,5)))throw Error('Missing cuff')
        if(fit.visibleBottom==='biker'&&covered(24,301,17,5))throw Error('Overlong binding')
        return [hem,frame.canvas.toDataURL('image/webp',.98).split(',')[1]]
      }
    }""")
    cases = [
        ('indigo', ['sailor','indigo'], .05),
        ('denim', ['gym','denim'], .05),
        ('biker', ['gym','none','none','biker'], .56),
        ('petal', ['gym','none','none','petal'], 0),
        ('tank', ['none','none','tank'], .05),
        ('pleats', ['gym','indigo','none','biker'], .39),
    ]
    for name, selection, angle in (cases[-1:] if '--flip-only' in sys.argv else cases):
        hem, data = page.evaluate('arg=>tryLower(arg)', [selection, angle])
        print(label, name, round(hem, 2))
        if '--shots' in sys.argv:
            (out / (label + '-' + name + '.webp')).write_bytes(b64decode(data))

    result, data = page.evaluate("""()=>{
      const a=avatar,c=a.controls,m=a.patient,d=trunk.upper,g=m.mesh.geometry
      c.reset(true)
      c.beginGrip({n:d,c:spine,world:new THREE.Vector3(314+d.x,-d.frame.cy-d.y,d.z)},313,313,2)
      if(!c.flip(0))throw Error('no turnover')
      const P=g.attributes.position.array,B=g.attributes.bindPoint.array,I=g.index.array,R=m.sections.regionAt
      const results=[]
      for(let n=0;simulation.turnover.running;n++){
       if(n>48)throw Error('flip stuck')
       for(let i=0;i<6;i++)simulate()
       m.update(2600+n*95,false)
       let longest=0
       for(let j=0;j<Math.min(I.length,g.drawRange.count);j++){
        const h=I[j],k=h*3,l=3*I[j%3===2?j-2:j+1]
        if(R[h]!==3||B[k+1]<225)continue
        longest=Math.max(longest,(P[k]-P[l])**2+(P[k+1]-P[l+1])**2+(P[k+2]-P[l+2])**2)
       }
       results.push(Math.round(Math.sqrt(longest)*10)/10)
      }
      for(let i=0;i<25;i++)simulate()
      c.state.center.set(314+d.x,-256-d.y,d.z)
      Object.assign(c.state,{distance:425,tilt:0,turn:.1,roll:0})
      c.place();a.render(6300)
      const can=a.renderer.domElement,res=a.renderer.getViewport(new THREE.Vector4()).z
      const frame=surface2D(res)
      frame.drawImage(can,0,can.height-res,res,res,0,0,res,res)
      return [results,frame.canvas.toDataURL('image/webp',.98).split(',')[1]]
    }""")
    print('flip', result)
    assert 1 < len(result) <= 48 and max(result) < 30, result
    if '--shots' in sys.argv:
        (out / (label + '-reverse.webp')).write_bytes(b64decode(data))


run(check)
