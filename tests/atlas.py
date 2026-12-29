"""Pixel checks for sparse ink pages, replay, seams and cross-chart clipping."""
from session import run, shot


def check(page, phone):
    ev = page.evaluate
    page.set_default_timeout(110000)
    label = 'phone' if phone else 'desktop'
    data = ev("""()=>{
      useTool(16)
      place(291,448,160)
      s.pixel=false
      const r=avatar.renderer,ink=avatar.patient.ink
      const snapshot=()=>{
        avatar.render(2060)
        const c=surface2D(5),view=r.getViewport(new THREE.Vector4()),v=r.domElement
        c.drawImage(v,view.z/2-2,v.height-view.z/2-2,5,5,0,0,5,5)
        return [...c.getImageData(2,2,1,1).data]
      }
      const before=snapshot(),q=avatar.controls.hit(313.5,313.5)
      if(!q.anchor)throw Error('shin at centre')
      const stamp=(hit,size,color,link=false)=>{ink.begin(16,{color,opacity:100});ink.strokeAt(hit,size,link);ink.end(true)}
      // Visible hand-drawn dot crosses the y=448 virtual tile boundary.
      stamp(q,3,'#0231fd')
      const blue=snapshot(),memory=ink.stats
      stamp({...q,y:q.y+12},5,'#fb3e01')
      stamp(q,2.5,'#04fc1a')
      const green=snapshot(),uniforms=ink.uniforms
      window.inksQA={q,ink,stamp,snapshot}
      return [before,blue,green,memory,ink.read(q),ink.uv(q),uniforms.inkBox.value.toArray()]
    }""")
    before,blue,green,stats,sample,uv,box=data
    assert blue[2]>blue[0]+80 and green[1]>green[2]+80 and before!=blue, data
    assert stats['texels']<360000 and stats['density']==4 and sample[1]>233,data
    print('OK',label,'sparse GPU initial and partial uploads',data)
    shot(page,label+'-atlas')
    detail = ev("""()=>{
      const {q,ink,stamp,snapshot}=inksQA
      const cap=(tile,u=0)=>({...q,tile,cap:{u,v:0}})
      stamp(cap(0,.99),18,'#ff8855')
      ink.flush(avatar.renderer)
      const near=ink.read(cap(0,.99)),across=ink.read(cap(1,-.99))
      for(let i=1;i<92;i++)stamp(cap(i),3,'#ff8855')
      const after=snapshot(),packed=ink.stats
      const check=()=>Array.from({length:92},(_,tile)=>ink.read(cap(tile,tile===0?.99:0))[3]).filter(a=>a<215).length
      const first=check(),batch=ink.snapshot(),clean=[]
      const frozen=ink.freeze(batch,clean)
      const sheet=frozen.inkMap.value?.image
      const size=sheet&&[sheet.width,sheet.height]
      for(const m of clean)m.dispose()
      s.inks=JSON.parse(JSON.stringify(batch))
      const again=snapshot(),missing=check()
      s.inks=[];const empty=snapshot()
      return [near,across,after,packed,first,again,missing,empty,ink.stats,size]
    }""")
    near,across,after,packed,first,again,missing,empty,vacant,dims=detail
    assert near[3]>220 and across[3]==0,detail
    assert packed['blocks']>=92 and packed['density']==2 and first==0 and missing==0,detail
    assert after[1]>after[2]+80 and after==again and empty==before,detail
    assert not vacant['texels'] and not vacant['blocks'] and dims[0]*dims[1]<=packed['texels'],detail
    print('OK',label,'chart isolation, density fallback, replay, archive and release',packed,dims)


run(check)
