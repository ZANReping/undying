"""No images persisted: compare six independent body regions under the live ward lighting."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse, os
from browser import launch_page, ROOT
from zipfile import ZipFile

def test(pw,bundle):
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--enable-unsafe-swiftshader'])
 p,errors=launch_page(b,bundle,True)
 ev=p.evaluate
 result=ev("""()=>{
  s.sound=false;s.motion=false;s.marks=[];s.detail=true
  for(let i=0;i<54;i++)simulate()
  const ctrl=avatar.controls
  ctrl.reset(true)
  // Both the post pass and the unfiltered WebGL viewport are sampled
  // on the same 627-unit screen as the game's ray-based picker.
  const img=surface2D(627)
  function frame(key,tone=0){
   wearOutfit(key,tone)
   faceState.breath=0
   avatar.render(2800)
   const camera=ctrl.camera
   const viewport=avatar.renderer.getViewport(new THREE.Vector4())
   const surface=s.pixel?el('figure'):avatar.renderer.domElement
   const size=s.pixel?surface.width:viewport.w
   img.drawImage(surface,0,surface.height-size,size,size,0,0,627,627)
   return img.getImageData(0,0,627,627).data
  }
  const summaries=[]
  for(const [distance,tilt,turn,pixel,mode] of [[1120,0,0,false,'overhead / distant'],[746,.38,-.27,false,'angled / close'],[1070,-.22,.4,true,'pixel']]){
   Object.assign(ctrl.state,{distance,tilt,turn});ctrl.place();s.pixel=pixel
   const before=frame('underwear')
   const points=[]
   const screens=(name,x,y,z)=>{
    const cam=ctrl.camera
    const point=new THREE.Vector3(x,-y,z).project(cam)
    const a=Math.round(313.5*(point.x+1)),b=Math.round(313.5*(1-point.y))
    if(a<6||b<6||a>620||b>620)return
    const q=ctrl.hit(a,b)
    if(!q||q.fabric||q.hair)return
    points.push([name,a,b])
   }
   for(const id of [1,2,5,6]){
    const arm=id<3
    for(const edge of rig[id].main.edges){
     const {a,b}=edge
     for(const u of [.2,.45,.7]){
      const x=lerp(a.x,b.x,u),y=lerp(a.y,b.y,u),z=lerp(nodeHeight(id,a),nodeHeight(id,b),u)
      if(arm?y>196&&y<305:y>365&&y<557)screens((arm?'arm':'leg')+id,x,y,z)
     }
    }
   }
   screens('waist',308,199,16);screens('waist',320,199,16)
   screens('face',304,74,26);screens('face',324,74,26)
   for(const [k,tone] of [['none',0],['underwear-none',4],['none-underwear',2],['underwear',1]]){
    const after=frame(k,tone),diff={}
    for(const [name,x,y] of points){
     const q=ctrl.hit(x,y)
     if(!q||q.fabric||q.hair)continue
     const v=diff[name]??=[]
     for(let i=x-2;i<=x+2;i++)for(let j=y-2;j<=y+2;j++){
      const p=(j*627+i)*4
      v.push(Math.max(...[0,1,2].map(c=>Math.abs(before[p+c]-after[p+c]))))
     }
    }
    const stats={}
    for(const [name,v] of Object.entries(diff)){
     v.sort((a,b)=>a-b)
     stats[name]=[v.length,v[Math.floor(v.length*.5)],v[Math.floor(v.length*.90)]]
    }
    summaries.push({mode,k,stats})
   }
  }
  return summaries
 }""")
 assert not errors,errors
 assert len(result)==12
 for row in result:
  assert len(row['stats'])>=4,row
  for k,(size,med,q90) in row['stats'].items():assert med<=2 and q90<=4,(row['mode'],row['k'],k,size,med,q90)
 for mode in dict.fromkeys(item['mode'] for item in result):
  rows=[v for item in result if item['mode']==mode for v in item['stats'].values()]
  print('OK',mode,len(rows),'comparisons, max median',max(v[1] for v in rows),'max p90',max(v[2] for v in rows),flush=True)
 p.close();b.close()
 print('OK ward lighting, near, distant and pixel post; no skin recolor')

if __name__=='__main__':
 parser=argparse.ArgumentParser(description=__doc__)
 parser.add_argument('bundle',nargs='?',type=Path,default=ROOT/'dist'/'Undying.html')
 source=parser.parse_args().bundle
 if source.suffix=='.zip':
  with ZipFile(source) as z:
   data=z.read('Undying.html')
 else:
  data=source.read_bytes()
 with sync_playwright() as pw:
  test(pw,data)
