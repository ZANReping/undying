"""Read-only study, rendered layers and real return paths on both form factors."""
from session import run, shot


def check(page, phone):
    ev = page.evaluate
    label = 'phone' if phone else 'desktop'
    click = page.tap if phone else page.click
    before = ev("JSON.stringify(s)")
    page.keyboard.press('n')
    assert ev("dialog.open&&!!el('neuroView')")
    for index, title in enumerate(['vault','brain','orbit','optic','jaw','airway']):
        click('#headTabs button:nth-child('+str(index+1)+')')
        data = ev("""()=>{
          avatar.render(1123)
          const c=el('neuroView'),f=c.study,ctx=c.getContext('2d')
          let area=0,inside=0
          const px=ctx.getImageData(0,0,c.width,c.height).data
          for(let i=3;i<px.length;i+=4)if(px[i]>12)area++
          for(const p of Object.values(f.assets.layers)){
            if(p.visible!==f.shown.has(p.userData.region||Object.keys(f.assets.layers).find(k=>f.assets.layers[k]===p)))throw Error(p.name)
            if(!p.visible)continue
            if(!p.geometry.attributes.position.array.every(Number.isFinite)||!p.geometry.attributes.normal.array.every(Number.isFinite))throw Error('geometry')
            inside+=p.geometry.index.count/3
          }
          return [area/c.width/c.height,inside,c.width,c.height,f.shown.size]
        }""")
        print(title, label, data)
        assert .06 < data[0] < .93 and data[1] > 1000
        shot(page, label+'-'+title)
        if index>=4:
            pose=ev("(()=>{const f=el('neuroView').study;return [f.yaw,f.pitch,f.spread]})()")
            click('#headSplit')
            assert ev("""()=>{
              avatar.render(1130)
              const f=el('neuroView').study
              const cap=f.assets.layers.oral.crossSection
              const wind=f.assets.layers.trachea.crossSection
              return f.section&&f.spread===0&&f.yaw>1.36&&!avatar.renderer.clippingPlanes.length&&
                cap?.visible&&cap.userData.loops>0&&(f.mode!==5||wind?.visible&&wind.userData.loops>=20)
            }""")
            shot(page,label+'-'+title+'-sagittal')
            click('#headSplit')
            ev("avatar.render(1134)")
            assert ev("!el('neuroView').study.assets.layers.oral.crossSection.visible")
            assert pose==ev("(()=>{const f=el('neuroView').study;return [f.yaw,f.pitch,f.spread]})()")
        click('#headLayers button:nth-child(2)')
        assert ev("el('neuroView').study.shown.size") == data[-1]-1
        click('#headAll')
        assert ev("el('neuroView').study.shown.size===el('headLayers').children.length")
        ev("""()=>{
         const d=el('headSpread');d.value=86;d.dispatchEvent(new Event('input'))
         avatar.render(1180)
        }""")
        assert ev("el('neuroView').study.spread===.86")
        click('#headReset')
    click('#headBack')
    assert ev("!!el('organView') && !el('neuroView')")
    for part in ['rightEye','leftEye','leftBrain','pharynx','trachea','cervicalEsophagus','jaw','maxilla','oral']:
        page.select_option('#organList',part)
        result=ev("""()=>{
          avatar.render(1280)
          const c=el('organView'),f=organFocus
          return [f.extra,f.mode,f.single,f.shown.size,c.width,c.height,
                  el('organStatus').querySelector('span').textContent]
        }""")
        assert result[0]==part and result[2] and result[3] and 'NaN' not in result[-1],result
        if part in ['rightEye','trachea']:shot(page,label+'-organ-'+part)
    click('#isolatePart')
    assert ev('!organFocus.single&&organFocus.shown.size>4')
    click('#tryTissue')
    assert ev("el('neuroView').study.mode===4")
    click('#headBack')
    assert ev("organFocus.extra==='oral'")
    page.select_option('#organList','heart')
    assert ev("!organFocus.extra&&organFocus.pick==='heart'")
    click('#inspectHead')
    assert ev("!!el('neuroView') && !organFocus")
    ev("openModel('globe',{side:'left'})")
    click('#opticalTab')
    assert ev("el('neuroView').study.mode===3")
    click('#headBack')
    assert ev("inspector.globe===1")
    click('#close')
    assert before == ev("JSON.stringify(s)")
    print('OK', label, '6 studies, visibility and camera-state isolation')


if __name__ == '__main__':
    run(check)

