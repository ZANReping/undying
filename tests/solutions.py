"""Cavity selection, viscosity, direction and physical prop persistence."""
from session import run, shot
from interactions import setup


def check(page,phone):
    name='phone' if phone else 'desktop'
    ev=page.evaluate
    tap=page.touchscreen.tap if phone else page.mouse.click
    press=page.tap if phone else page.click
    client=page.context.new_cdp_session(page)
    page.set_default_timeout(120000)
    def hold(pt):
        if phone:client.send("Input.dispatchTouchEvent",dict(type='touchStart',touchPoints=[dict(x=pt[0],y=pt[1],id=1)]))
        else:page.mouse.move(*pt);page.mouse.down()
    def release():
        if phone:client.send("Input.dispatchTouchEvent",dict(type='touchEnd',touchPoints=[]))
        else:page.mouse.up()
    ev("""()=>{
      window.time=1200
      window.w=avatar.workshop
      window.viewpoint=(x,y,z,d,tilt=0,turn=0)=>{
        place(x,y,d)
        const c=avatar.controls
        c.state.center.z=z;Object.assign(c.state,{tilt,turn});c.place()
        avatar.render(time+=90);avatar.scene.updateMatrixWorld(true)
        return screenAt(x,y,z)
      }
      // Camera targets follow the solved head pose, including on a
      // compressed pillow. Pointer events still use real ray picking.
      window.lipTarget=()=>{
        const a=avatar.patient,b=new THREE.Vector3()
        if(!a.face.margin(b,.57,84.55))throw Error('missing mouth margin')
        return b.applyMatrix4(a.skull.matrix).toArray()
      }
      window.slide=(key,value)=>{
        const input=document.querySelector('[data-setting='+key+']')
        input.value=value;input.dispatchEvent(new Event('input'));input.dispatchEvent(new Event('change'))
      }
      window.fill=(n=12)=>{
       let op=w.active
       for(let k=0;k<n;k++)w.bath.pour(op,w.choice(17),op.lastPour+50,true)
       avatar.render(time+=42)
       return [w.bath.volume,w.bath.tube.visible,w.bath.drops.count,op.channel?.key,op.hit.pos.toArray()]
      }
      useTool(17);slide('size',5);slide('viscosity',10)
    }""")
    pt=ev('viewpoint(...lipTarget(),152)')
    assert ev("document.elementFromPoint(...screenAt(...lipTarget())).id==='target'")
    hold(pt)
    f=ev('fill()')
    assert f[0]>.69 and f[1] and f[2]>0 and f[3]=='mouth',f
    assert ev('avatar.patient.face.open>.56')
    release()
    assert ev("s.inks[0].pools[0].key==='mouth'")
    pt=ev("""()=>{
     s.loose={rightEye:{point:[394,465,-13],rotation:[0,0,0,1],rest:true,region:0}}
     avatar.loose.hydrate();markRevision++;rebuildRig()
     slide('viscosity',94)
     avatar.render(time+=90)
     const p=avatar.patient.interior.find('rightEye')
     return viewpoint(...p.o.toArray(),155,.07)
    }""")
    hold(pt)
    b=ev('fill()')
    assert b[3]=='rightEye' and b[0]<f[0]*.7,(f,b)
    release()
    print('OK',name,'oral and orbital selection, flow at 10 / 94%',f,b)
    pt=ev("slide('viscosity',60);viewpoint(293,445,8,215)")
    hold(pt);ev('fill()')
    shot(page,name+'-stream')
    release()
    pt=ev("useTool(18);viewpoint(291,445,8,396)")
    tap(*pt)
    assert ev("window.R=w.probes;window.p=R.selected;p&&p.fixed&&!p.socket")
    ev("slide('length',84);slide('diameter',12);slide('pitch',41);slide('yaw',-22);avatar.render(time+=18)")
    assert ev("p.samples.length>=8&&p.recorded.length===84&&p.volumes[0].r===6&&Math.abs(new THREE.Vector3(0,0,1).applyQuaternion(p.q).z-Math.sin(41*Math.PI/180))<.0001")
    shot(page,name+'-probe')
    pt=ev('screenAt(...p.pos.toArray())')
    tap(*pt)
    assert ev("p===R.selected&&p.fixed&&p.sleep&&!p.held")
    gaps=ev("""()=>{
      const plane=p.recorded.plane
      const n=new THREE.Vector3(...plane.n),at=new THREE.Vector3(...plane.at)
      return [90,-31,0,41].map(angle=>{
       slide('pitch',angle)
       return Math.min(...p.samples.map(s=>n.dot(s.at.clone().sub(at))-s.r))
      })
    }""")
    assert all(abs(v-.42)<.0001 for v in gaps),gaps
    press('#workFold')
    press('#workLock')
    assert ev("""()=>{
     if(p.fixed)return false
     for(let j=0;j<320;j++)avatar.ward.props.tick()
     avatar.render(time+=30)
     return p.sleep&&p.pos.z<42&&p.z0>wardFloorZ-2
    }"""),ev('[p.pos.toArray(),p.z0,p.velocity.toArray(),p.sleep,p.spin.toArray()]')
    press('#workNew')
    press('#workFold')
    pt=ev('viewpoint(...lipTarget(),186)')
    tap(*pt)
    assert ev("window.second=R.selected;second.socket?.key==='mouth'&&second.recorded.diameter<5&&second.depth>3")
    pt=ev('screenAt(...second.pos.toArray())')
    tap(*pt)
    assert ev("R.selected===second&&second.socket?.key==='mouth'&&second.fixed&&!second.held")
    result=ev("""()=>{
     const a=second.depth
     slide('depth',87);const b=second.depth
     // Stay on the inward-facing hemisphere, even when the exact posed
     // lip normal changes between desktop and touch ray samples.
     const pitch=second.recorded.pitch
     slide('pitch',pitch>0?pitch-52:pitch+52);const c=second.depth
     if(!second.socket||c<=0)throw Error('oblique tip left the inlet')
     if(!second.mesh.geometry.attributes.position.array.every(Number.isFinite))throw Error('geometry')
     avatar.render(time+=40);save()
     const hint=document.getElementById('workHint').textContent
     if(!second.blocked||second.reach>=87||!hint.includes('已抵内壁')||!hint.includes(second.reach+'%'))throw Error('actual insertion depth: '+hint)
     return [a,b,c,hint]
    }""")
    assert result[1]>result[0] and result[2]<result[1],result
    print('OK',name,'oriented capsule, gravity, free placement and constrained depth',result)
    page.reload()
    page.wait_for_function('ready',polling=80)
    setup(page)
    assert ev("""()=>{
      useTool(18);avatar.render(1320)
      const w=avatar.workshop
      return w.probes.ids.size===2&&w.probes.selected?.socket?.key==='mouth'&&w.bath.channels.has('rightEye')
    }""")
    assert ev("""()=>{
      const R=avatar.workshop.probes,p=R.selected,axis=new THREE.Vector3().fromArray(p.socket.out)
      const cfg=R.selected.recorded
      const out={...cfg,pitch:-Math.asin(axis.z)*180/Math.PI,yaw:Math.atan2(-axis.y,-axis.x)*180/Math.PI}
      R.adjust(out,'yaw');avatar.render(1556);save()
      return p.fixed&&!p.socket&&!!p.recorded.plane&&p.depth===0
    }""")
    page.reload()
    page.wait_for_function('ready',polling=80)
    setup(page)
    assert ev("useTool(18);avatar.render(1690);window.q=avatar.workshop.probes.selected;q.fixed&&!q.socket&&!!q.recorded.plane")
    if ev("el('workOptions').hidden"):
        press('#workFold')
    press('#workRemove')
    assert ev("avatar.workshop.probes.ids.size===1&&s.rods.length===1")
    print('OK',name,'independent reload and removal')


run(check)
