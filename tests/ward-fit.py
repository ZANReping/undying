"""Exercise production WebGL materials, moving attachments and sleeve continuity."""
from session import run


def check(page, phone):
    page.set_default_timeout(120000)
    result = page.evaluate("""()=>{
      const A=avatar,p=A.patient,g=p.mesh.geometry,gl=A.renderer.getContext()
      const P=g.attributes.position.array,N=g.attributes.normal.array
      let t=2500
      function draw(){
        for(let i=0;i<8;i++)simulate()
        A.render(t+=150)
        if(gl.getError()||!P.every(Number.isFinite)||!N.every(Number.isFinite))
          throw Error('WebGL or mesh failure '+s.outfit)
        if(p.trims.stats.missing)throw Error('missing trim '+s.outfit)
      }
      s.marks=[];s.motion=true;s.footwear=barePair()
      const looks=['none.none.sun.lemon','tee.indigo.sun.biker','tee.denim.sun.lemon','tee.none.none.biker','sailor']
      const counts=[]
      for(const key of looks){
        s.outfit=key;markRevision++;rebuildRig();draw()
        counts.push([key,g.drawRange.count,p.trims.stats.triangles])
      }
      s.marks=[{p:1,cut:true,i:7,...sawSite({region:1,x:270,y:123,p:1})}]
      markRevision++;rebuildRig();draw()
      const c=rig[1].parts[1],edge=c.edges[0],n=edge.a
      const part=p.fragments.groups.find(r=>r.shoulder)
      if(!part||!part.mounted.length)throw Error('shoulder bridge not active')
      grab={c,edge,n,k:.03,x:n.x,y:n.y,startX:n.x,startY:n.y,height:93,roll:.72,spatial:true}
      let worst=0
      for(let j=0;j<3;j++){
        grab.x-=23;grab.y+=16;draw()
        for(let k=0;k<part.mounted.length;k+=2){
          const i=part.mounted[k],b=part.mounted[k+1]
          worst=Math.max(worst,Math.hypot(P[i]-P[b],P[i+1]-P[b+1],P[i+2]-P[b+2]))
        }
      }
      grab=null
      return {counts,worst}
    }""")
    print('mobile' if phone else 'desktop',result)
    assert result['worst'] < .002
    assert all(n > 0 for _,n,_ in result['counts'])


if __name__ == '__main__':
    run(check)
