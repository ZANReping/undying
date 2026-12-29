"""Live wardrobe variants, bilateral saves, accessible ranges and narrow touch screens."""
from session import run, shot
from wardrobe import layout

sizes = [(320,568),(360,640),(375,667),(390,844),(430,932),(512,740),
         (568,320),(740,360),(844,390),(660,501),(536,303),(453,304),
         (443,468),(680,690),(768,1024),(1024,768),(1360,800)]
def inspect_layout(page):
    return page.evaluate("""()=>{
     const ui=el('dialog'),box=ui.getBoundingClientRect(),canvas=el('dressView')
     const bad=[]
     for(const b of ui.querySelectorAll('button, #sockControls input, #sockControls output')){
      const r=b.getBoundingClientRect()
      if(!r.width||!r.height)continue
      const center=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
      if(!b.contains(center)||b.scrollWidth>b.clientWidth+2||b.scrollHeight>b.clientHeight+2||
         (b.nodeName==='BUTTON'&&r.height<22))bad.push([b.id||b.value||b.innerText,b.scrollWidth-b.clientWidth,b.scrollHeight-b.clientHeight,center?.id])
     }
     if(bad.length||ui.scrollWidth>ui.clientWidth+1||ui.scrollHeight>ui.clientHeight+1||
         box.bottom>innerHeight+1||canvas.clientHeight<=100)
      return [innerWidth,innerHeight,ui.scrollWidth-ui.clientWidth,ui.scrollHeight-ui.clientHeight,canvas.clientHeight,bad]
    }""")

def check(page,phone):
    tag='phone' if phone else 'desktop'
    ev=page.evaluate
    click=page.tap if phone else page.click
    saved=page.viewport_size
    page.set_default_timeout(30000)
    def draw(name):
        ev("avatar.render(performance.now())")
        shot(page,tag+'-'+name)
    problems=[]
    def sweep(name):
        for w,h in sizes:
            page.set_viewport_size(dict(width=w,height=h))
            bad=inspect_layout(page)
            if bad:
                problems.append([name,bad])
        page.set_viewport_size(saved)
    click('#wardrobe')
    click('#useFeet')
    assert ev("[...el('socks').querySelectorAll('button')].map(b=>b.value)")==['long','short','silk','slouch','none']
    click('#socks [value=silk]')
    assert ev("[...el('footTones').querySelectorAll('[value]')].map(b=>b.value)")==['white','black','nude','fishnet']
    draw('silk')
    sweep('silk')
    click('#footTones [value=fishnet]')
    # Real touch / mouse adjusts the length. Programmatic steps test endpoints too.
    r=page.locator('#sockLength').bounding_box()
    x,y=r['x']+r['width']*.55,r['y']+r['height']*.5
    if phone: page.touchscreen.tap(x,y)
    else: page.mouse.click(x,y)
    assert ev("s.footwear.every(p=>p.top>=407&&p.top<=422)"),ev("s.footwear")
    def set_range(name,v):
        page.locator('#'+name).fill(str(v))
    set_range('sockLength',157)
    set_range('sockPressure',0)
    set_range('sockDenier',120)
    draw('net')
    click('#footTones [value=nude]')
    assert ev("s.footwear.every(p=>p.sock==='nude'&&p.thickness===120&&p.top===343&&p.tightness===0)")
    click('#pairSide [value="1"]')
    click('#footTones [value=white]')
    set_range('sockLength',0)
    set_range('sockPressure',100)
    set_range('sockDenier',8)
    assert ev("s.footwear[1].top===500&&s.footwear[1].thickness===8&&s.footwear[1].tightness===100&&s.footwear[0].top===343")
    click('#shoes [value=loafers]')
    click('#footTones [value="2"]')
    click('#pairSide [value="-1"]')
    assert ev("s.footwear[1].shoeTone===2&&s.footwear[0].shoe==='none'")
    click('#socks [value=silk]')
    assert ev("el('sockLength').getAttribute('aria-valuetext')==='左右不同'")
    click('#saveFit')
    token=ev('fitToken()')
    assert ev("pinValid(fitToken())&&pinValid('sailor:0:boots.black.boots.black')&&!pinValid('sailor:0:boots.silk.boots.black')&&!pinValid(fitToken()+'~b')")
    assert ev("fitToken()===JSON.parse(localStorage.getItem(key)).lookbook[0]")
    click('#showPairs')
    click('#pairOptions [value=sneakers]')
    click('#socks [value=short]')
    click('#footTones [value="2"]')
    draw('frill')
    assert ev("s.footwear.every(p=>p.sockTone===2&&footStyle(p).top===484&&!p.thickness&&!p.tightness)")
    assert not page.is_visible('#sockControls')
    click('#shoes [value=sneakers]')
    click('#footTones [value="2"]')
    draw('trainers')
    sweep('trainers')
    click('#socks [value=slouch]')
    click('#footTones [value="2"]')
    draw('slouch')
    assert ev("s.footwear.every(p=>p.sock==='slouch'&&p.sockTone===2&&p.shoeTone===2)")
    click('#socks [value=long]')
    click('#footTones [value="3"]')
    assert not page.is_visible('#sockDenier')
    set_range('sockLength',128)
    set_range('sockPressure',75)
    draw('long')
    sweep('long')
    click('#useBook')
    click('#outfitPins button')
    assert ev('fitToken()')==token
    click('#finishFit')
    page.reload()
    page.wait_for_function('ready',polling=100,timeout=140000)
    assert ev("fitToken()") == token
    assert ev("s.footwear[0].sock==='nude'&&s.footwear[1].shoeTone===2&&s.footwear[1].sock==='white'&&s.footwear[0].tightness===0")
    ev("s.footwear[0].peel=.415;wardrobeTitle();save()")
    click('#wardrobe')
    click('#useFeet')
    click('#pairSide [value="0"]')
    click('#socks [value=silk]')
    click('#footTones [value=black]')
    set_range('sockDenier',62)
    assert ev("s.footwear[0].peel===.415&&s.footwear[0].thickness===62&&s.footwear[1].sock==='white'")
    click('#shoes [value=loafers]')
    assert ev("!s.footwear[0].peel")
    click('#resetFit')
    assert ev("s.footwear[0].peel===.415&&s.footwear[0].sock==='nude'")
    click('#useBook')
    assert ev("el('outfitPins').firstElementChild.title.includes('勒肉度')&&el('outfitPins').querySelectorAll('.pairThread i').length===2")
    click('#finishFit')
    print('OK',tag,'4 sock groups, 4 hosiery materials, 2 independent shoes and socks, save and pin reload',token)
    for problem in problems: print(problem)
    assert not problems,len(problems)
    print('OK',tag,len(sizes),'viewports and all three adjustment layouts')

if __name__=='__main__':run(check)
