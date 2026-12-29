"""Recompile the general material as a reference in the same GL context.

Run against a rebuilt Undying.html. Compare only the patient so that a
different shadow schedule cannot mask a missing uniform or stale texture.
"""
from pathlib import Path
import argparse
import os
from playwright.sync_api import sync_playwright
from browser import launch_page

TEST = """() => {
 const a=avatar,{renderer:r,scene,controls,patient}=a
 const gl=r.getContext(),cam=controls.camera,{mesh}=patient
 const source=mesh.geometry,mat=mesh.material,reference=mat.clone()
 // Compilers can round floating point operations differently when
 // unused branches are removed. Keep the shader inputs identical.
 // MeshPhongMaterial.clone() omits these game-specific flags. The
 // live garment uses separate buttons, piping and fastenings.
 reference.defines={...mat.defines}
 reference.customProgramCacheKey=()=>'test/full'
 reference.onBeforeCompile=(h,renderer)=>{
  mat.onBeforeCompile(h)
  meltShader(h,null,true)
 }
 const w=392,pixels=()=>new Uint8Array(w*w*4)
 const full=pixels(),actual=pixels(),report=[]
 const draw=r.render
 let time=250
 const check=(name,kind,design={},palette=0,tights=0)=>{
  Object.assign(s,{outfit:name,designs:design,palette,tights,far:true})
  markRevision++;rebuildRig()
  for(let j=0;j<13;j++)simulate()
  r.render=()=>scene.updateMatrixWorld()
  a.render(time+=300)
  r.render=draw
  const key=mat.customProgramCacheKey()
  if(key!=='patient/'+kind)throw Error('wrong material '+key+' for '+name)
  scene.traverse(o=>{if(o.isMesh||o.isPoints||o.isLine)o.visible=o===mesh||o.children.length>0})
  a.ward.room.visible=false
  scene.background=null;r.setClearColor(0,0)
  mesh.visible=true
  controls.place()
  r.setViewport(0,0,w,w);r.setScissor(0,0,w,w);r.setScissorTest(true)
  mesh.geometry=a.distanceView.select(1150,w)
  const paint=(m,out)=>{
   mesh.material=m;r.shadowMap.needsUpdate=false
   draw.call(r,scene,cam)
   gl.readPixels(0,0,w,w,gl.RGBA,gl.UNSIGNED_BYTE,out)
   if(gl.getError()||gl.isContextLost())throw Error('GL error on '+name)
  }
  paint(reference,full);paint(mat,actual)
  mesh.geometry=source
  let changed=0,total=0,peak=0,visible=0
  for(let i=0;i<actual.length;i+=4){
   let error=0
   for(let k=0;k<4;k++)error=Math.max(error,Math.abs(actual[i+k]-full[i+k]))
   if(error>3)changed++
   total+=error;peak=Math.max(peak,error)
   if(full[i+3]>12)visible++
  }
  if(visible<3500)throw Error('empty comparison')
  report.push({name,kind,changed,peak,visible,mean:total/visible})
 }
 check('sailor','scan')
 check('gym','pattern',{},2)
 check('tee.denim.none.none','layers')
 check('sailor','layers',{'outerTop.sailor':2})
 check('classic','pattern',{},0,2)
 check('sailor','scan',{},3)
 reference.dispose()
 return report
}"""


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('game', type=Path)
    args = ap.parse_args()
    with sync_playwright() as pw:
        client = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                    args=['--enable-unsafe-swiftshader'])
        try:
            page, errors = launch_page(client, args.game.read_bytes(), True)
            report = page.evaluate(TEST)
            for row in report:
                print(row)
                assert row['changed'] <= row['visible'] * .001 and row['mean'] < .05
            assert not errors, errors
        finally:
            client.close()

