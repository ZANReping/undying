"""Capture the game viewport and its own anatomical viewer for the R28 guide."""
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
        fixture.ENTRY += '?trial=28&focus=supply'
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
        write('supply')
        write('vial', """
          const P=avatar.ward.props,p=P.items.get('vial1')
          P.begin(p,p.pos)
          P.move(97,333,58);P.turn(new THREE.Vector3(0,1,0),-.85)
          for(let j=0;j<42;j++)P.tick()
          P.shake(p,-8,2);P.tick()
          aim(97,333,48,143,1.075,.37)
        """)
        write('pillow', """
          avatar.ward.props.release();avatar.ward.fixtures.restore()
          aim(314,72,17,358,.59,-.76,.62)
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
        write('ink',"""
          avatar.ward.fixtures.restore()
          W.bonds.clear();s.bonds=[];select(15,true);step(9)
          aim(292,440,9,112,.15,-.24,.26)
          const ink=avatar.patient.ink
          function path(tool,color,xy,opacity=95){
           ink.begin(tool,{color,opacity})
           for(const [x,y,r] of xy){
            const pt=at(x,y)
            if(pt)ink.strokeAt(pt,r)
           }
           ink.end(true)
          }
          for(let i=0;i<7;i++){
           const a=i*.8976,r=7+.5*Math.sin(i)
           const cx=291+r*Math.cos(a),cy=434+r*Math.sin(a)
           path(15,i%2?'#318898':'#4289b9',[[291,434,1.7],[cx,cy,3.04]],84)
          }
          path(15,'#ffbd4a',[[291,434,3.3]])
          path(15,'#ffefe3',[[290,433,.93]])
          path(15,'#1b7f66',[[294,450,.4],[299,446,1.78],[301,443,.48]])
          path(15,'#30a594',[[293,454,.46],[288,451,1.65],[285,447,.5]])
          path(16,'#282947',[[291,443,.45],[294,449,.89],[291,459,.44]])
          for(const [x,y] of [[283,420],[300,448],[301,425],[282,444]]){
           path(16,'#222943',[[x-1.8,y,.34],[x+1.8,y,.34]])
           path(16,'#222943',[[x,y-2.4,.34],[x,y+2.4,.34]])
          }
        """)
        write('liquid',"""
          select(17,true);aim(291,444,7,152,.59,.55,-.49)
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
        write('rod',"""
          W.end(true);select(18,true);s.inks=[]
          aim(290,440,8,201,.46,.22)
          const q=at(287,439),cfg=W.choice(18)
          Object.assign(cfg,{length:61,diameter:10,pitch:8,yaw:54})
          W.probes.place(313,313,q,cfg)
          aim(285,439,11,159,.55,.49,.18)
        """)
        write('cuff',"""
          W.probes.remove();select(12,true)
          s.footwear=barePair()
          for(const p of s.footwear)p.sock='long'
          s.footwear[1].peel=.328
          aim(320,459,2,230,.31,-.12,.05)
        """)
        write('fray',"""
          s.footwear=barePair();select(1,true)
          s.footwear[0].sock='black'
          s.footwear[0].wear.black=[[-68,.12,9.6,-.14],[-65,.06,10.4,.15]]
          aim(290,449,8,101,.33,.07,.15)
        """)
        write('ward',"s.footwear=barePair();select(11,true);aim(307,284,-24,1334,.54,-.24,.17)")
        write('inkpen',"""
          select(16,true);s.inks=[]
          aim(291,446,10,107,.07,.03,-.07)
          const ink=avatar.patient.ink
          function pen(pts,c='#272249'){
           ink.begin(16,{color:c,opacity:96})
           for(const [x,y,r] of pts){
            const q=at(x,y)
            if(q)ink.strokeAt(q,r)
           }
           ink.end(true)
          }
          // An ECG line and the ward number in continuous pen strokes.
          pen([[278,440,.3],[284,440,.53],[286,437,.34],[288,440,.53],
            [290,440,.44],[293,425,.69],[295,447,.36],[297,440,.52],[304,440,.25]])
          pen([[288,450,.34],[286,450,.43],[285,451,.49],[284,456,.62],[284,459,.56],
            [285,460,.46],[287,460,.34],[289,458,.7],[290,452,.68],[288,450,.46]])
          pen([[292,450,.46],[299,450,.7],[295.5,455,.55],[293,460,.8]])
          pen([[292,455,.28],[298,455,.3]])
          pen([[282,432,.23],[285,432,.41],[287,430,.25],[287,434,.42],[287,432,.4],
            [289,432,.25]],'#b8404a')
        """)
        write('needle',"""
          select(11,true);openInstrument()
          const c=el('instrumentView').controls
          Object.assign(c,{yaw:.21,pitch:-.22,roll:-.46,zoom:1.08})
          avatar.render(time+=250)
        """,'instrumentView')
        for i, name in [(1,'brain'),(4,'jaw'),(5,'airway'),(3,'optic')]:
            write(name, f"""
              if(dialog.open)dialog.close()
              openNeuro({i})
              el('neuroView').study.zoom={'.92' if i!=5 else '.86'}
              avatar.render(time+=120)
            """,True)
        assert not errors, errors
        assert ev('!localStorage.length')
        browser.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('bundle',nargs='?',type=Path,default=ROOT/'dist/Undying.html')
    parser.add_argument('--out',type=Path,default=ROOT/'assets/r28')
    args=parser.parse_args()
    capture(args.bundle,args.out)
