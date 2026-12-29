"""Capture the game viewport and its own anatomical viewer for the R29 guide."""
import argparse
from base64 import b64decode
import os
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'tests'))
import browser as fixture


def capture(bundle, out):
    out.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                    args=['--enable-unsafe-swiftshader'])
        fixture.ENTRY += '?trial=29&focus=supply'
        page, errors = fixture.launch_page(browser, bundle.read_bytes())
        ev = page.evaluate
        assert ev('trial&&dragMode')
        ev("""()=>{
          s.pixel=false
          window.time=1800
          window.aim=(x,y,z,distance,tilt=0,turn=0,roll=0)=>{
           const c=avatar.controls
           c.state.center.set(x,-y,z)
           Object.assign(c.state,{distance,tilt,turn,roll})
           c.place();avatar.render(time+=210)
           avatar.scene.updateMatrixWorld(true)
          }
          window.capture=()=>{
           avatar.render(time+=95)
           const v=avatar.renderer.domElement
           // Use the live viewport, excluding unused space above the scissor.
           const res=avatar.renderer.getViewport(new THREE.Vector4()).z
           const c=surface2D(res)
           c.drawImage(v,0,v.height-res,res,res,0,0,res,res)
           return c.canvas.toDataURL('image/webp',.968)
          }
          window.W=avatar.workshop
          window.at=(x,y)=>{
           const h=new THREE.Raycaster(new THREE.Vector3(x,-y,200),new THREE.Vector3(0,0,-1))
             .intersectObject(avatar.patient.mesh,false)[0]
           return h&&{...avatar.patient.mesh.userData.pick(h),world:h.point}
          }
          window.step=n=>{while(n--){simulate();avatar.patient.update(time+=17,true)}}
          for(let j=0;j<96;j++)simulate()
          aim(103,328,5,293,.55,-.19,-.005)
        }""")

        def write(name, script='', viewer=False):
            if script:
                ev('()=>{'+script+'}')
            target = 'neuroView' if viewer is True else viewer
            data = ev(f"el('{target}').toDataURL('image/webp',.97)" if viewer else 'capture()')
            assert data.startswith('data:image/webp;base64,')
            f = out/(name+'.webp')
            f.write_bytes(b64decode(data.split(',', 1)[1]))
            print(f.name, f.stat().st_size)
        # Same pose, toe volume, shader and yaw controls as the wardrobe.
        ev("""()=>{
          openWardrobe({feet:true})
          const v=el("dressView")
          v.style.cssText='width:658px;height:658px'
          window.outfitCard=(shoe,shoeTone,sock,sockTone,yaw,pitch,zoom=1,extra={},second=null)=>{
           s.footwear=readPair([{shoe,shoeTone,sock,sockTone,...extra},second||{shoe,shoeTone,sock,sockTone,...extra}])
           Object.assign(v.pose,{yaw,pitch,roll:0,zoom})
           v.edit=(v.edit||0)+1
           avatar.render(time+=150)
          }
        }""")
        write('frill',"outfitCard('sneakers',2,'short',2,-.74,-.14,1.01)",'dressView')
        write('slouch',"outfitCard('loafers',2,'slouch',0,-.6,-.13,.985)",'dressView')
        write('sport',"outfitCard('sneakers',3,'short',1,-.69,-.09,1.02)",'dressView')
        write('boots',"outfitCard('boots',3,'slouch',1,-.55,-.16,1.08)",'dressView')
        write('long',"outfitCard('loafers',1,'long',1,-.52,-.07,1.02,{top:391,tightness:65})",'dressView')
        write('silk',"""outfitCard('sandals',0,'black',0,-.48,-.09,1.04,{top:394,thickness:32},
                {shoe:'sandals',shoeTone:2,sock:'white',top:394,thickness:76})""",'dressView')
        write('net',"outfitCard('loafers',3,'fishnet',0,-.4,-.1,1.04,{top:406,thickness:51})",'dressView')
        write('mix',"""outfitCard('sandals',3,'short',2,-.39,-.12,1.03,{},
                 {shoe:'sandals',shoeTone:1,sock:'short',sockTone:3})""",'dressView')
        ev("()=>{s.footwear=barePair();dialog.close();avatar.controls.reset(true)}")
        write('hair',"aim(315,68,21,290,.25,-.56,.42)")
        write('shadow',"aim(310,83,12,542,.56,-.77,.69)")
        write('ward',"aim(302,306,-12,1300,.37,-.18,.12)")
        write('station', """
          Object.assign(s.clinic,{rapid:true,shock:true,recycler:true})
          avatar.ward.station.sync()
          const c=avatar.controls;avatar.ward.station.locate('station',c)
          const p=c.state.center
          aim(p.x,-p.y-15,p.z,384,.43,-.18,.05)
        """)
        write('bin',"""
          const c=avatar.controls;avatar.ward.station.locate('recycler',c)
          const p=c.state.center
          aim(p.x,-p.y-14,p.z-42,466,.56,-.41,.41)
        """)
        write('band', """
          select(13,true);aim(247,296,-11,125)
          const qs=[]
          for(let y=313;y>287;y-=.9)for(let x=228;x<257;x+=1){
           const q=at(x,y),d=q&&avatar.patient.precision.digit(q)
           if(d&&d.along>.52&&!qs[d.f])qs[d.f]=q
          }
          for(const i of [0,3])W.bonds.put(13,qs[i],W.choice(13))
          step(24);aim(246,294,-13,107,.5,-.88,.83)
        """)
        write('tape',"""
          W.bonds.clear();s.bonds=[];select(14,true)
          aim(290,440,7,192)
          W.bonds.put(14,at(291,441),W.choice(14))
          const row=W.bonds.pins[0],P=avatar.ward.props,p=P.items.get('vial1')
          const place=(dx,dz)=>{
           p.dock=null;p.pos.copy(row.a.pos)
           p.pos.z+=dz+(p.z1-p.z0)*.5;p.pos.x+=dx
           P.sync(p);p.group.updateWorldMatrix(true,true)
           avatar.render(time+=85)
          }
          place(0,.68);place(10,26)
          if(row.b?.obj!==p)throw Error('vial adhesion')
          aim(296,443,33,159,.92,.57,.05)
        """)
        write('erase',"""
          avatar.ward.fixtures.restore();W.bonds.clear();s.bonds=[]
          select(24,true);step(8);aim(291,441,6,142,.08,.02)
          trialInk()
        """)
        write('liquid',"""
          s.inks=[];select(17,true);aim(291,444,7,152,.59,.55,-.49)
          const cls=avatar.controls,q=cls.hit(313.5,313.5)
          const cfg=W.choice(17)
          cfg.color='#46bedb';cfg.viscosity=46
          if(!W.begin(313.5,313.5,q,{pressure:.76}))throw Error('pour target')
          const now=performance.now()
          for(let j=1;j<12;j++){
           W.bath.pour(W.active,cfg,now+j*40,true)
           W.follow(time+=40,false)
          }
        """)
        write('rope',"""
          W.end(false);s.inks=[];s.outfit='gym';drawWounds()
          W.bonds.clear();s.bonds=[]
          window.attachAt=(id,x,y,z)=>{
           select(id,true)
           const p=new THREE.Vector3(x,-y,z).project(avatar.controls.camera)
           const u=313.5*(1+p.x),v=313.5*(1-p.y)
           const q=avatar.controls.hit(u,v,true)
           const c=avatar.field.accept(u,v,q,{pointerType:'mouse'})
           if(!c)throw Error('assembly hit '+id)
           avatar.field.commit(c,u,v,avatar.controls.hit)
           avatar.patient.update(time+=55,true)
           avatar.scene.updateMatrixWorld(true)
          }
          aim(250,248,2,281)
          attachAt(21,244,254,5)
          step(14)
          aim(237,269,5,246,.23,-.25,.16)
        """)
        write('clip',"""
          aim(254,218,0,207)
          attachAt(23,255,216,10);attachAt(23,249,238,7)
          aim(252,223,6,126,.2,-.45,.32)
        """)
        for i, label in [(7,'saw'),(0,'scalpel'),(12,'forceps'),(19,'blade'),(20,'lash'),(22,'stitch'),(11,'heal')]:
            write(label, f"""
             if(dialog.open)dialog.close()
             select({i},true);openInstrument()
             const c=el('instrumentView').controls
             Object.assign(c,{{yaw:.17,pitch:-.24,roll:-.46,zoom:1.02,clock:600}})
             avatar.render(time+=210)
            """,'instrumentView')
        write('cranial',"""
          if(dialog.open)dialog.close()
          openNeuro(1);el('neuroView').study.zoom=.91
          avatar.render(time+=120)
        """,True)
        assert not errors, errors
        assert ev('!localStorage.length')
        browser.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('bundle',nargs='?',type=Path,default=ROOT/'dist/Undying.html')
    parser.add_argument('--out',type=Path,default=ROOT/'assets/r29')
    args=parser.parse_args()
    capture(args.bundle,args.out)
