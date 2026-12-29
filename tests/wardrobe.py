"""Actual wardrobe input, display, save migration and preview isolation."""
from pathlib import Path
import argparse, os
from playwright.sync_api import sync_playwright
from browser import ROOT, launch_page, MODES

ITEMS = MODES + ['none']

def activate(page, selector, phone):
    key = page.locator(selector)
    if phone:
        key.tap()
    else:
        key.click()

def style(top, bottom):
    return top if top==bottom else top+'-'+bottom

def active(page, top, bottom, designs="0000"):
    ev=page.evaluate
    values=ev("""() => [s.outfit,designSet(),...['tops','bottoms','innerTops','innerBottoms'].map(id=>{
        const chosen=el(id).querySelectorAll('button[aria-pressed=true]')
        return chosen.length===1?chosen[0].value:null
    })]""")
    key=style(top,bottom)
    outer=lambda k:'none' if k=='underwear' else k
    inner=lambda k:'underwear' if k=='underwear' else 'none'
    assert values==[key,designs,outer(top),outer(bottom),inner(top),inner(bottom)],values
    assert ev("""digits=>{
        const rail=el('dyes'),look=dressFit(s.outfit)
        const i=garmentRows.findIndex(([k])=>k===rail.dataset.layer)
        const id=look[rail.dataset.layer]
        const controls=[...rail.querySelectorAll('button')]
        if(!trial){
            const stored=JSON.parse(localStorage.getItem(key))
            if(stored.outfit!==s.outfit||JSON.stringify(stored.designs)!==JSON.stringify(s.designs))return false
        }
        return controls.length===4&&controls.every((b,j)=>b.value===String(j)&&
            b.disabled===(id==='none')&&b.getAttribute('aria-pressed')===String(id!=='none'&&j===+digits[i]))
    }""",designs),values

def layout(page):
    assert page.evaluate("""()=>{
      const ui=el('dialog'),box=ui.getBoundingClientRect()
      if(ui.scrollWidth>ui.clientWidth+1||ui.scrollHeight>ui.clientHeight+1||box.bottom>innerHeight+1)return false
      const rects=[]
      for(const b of ui.querySelectorAll('button')){
       const r=b.getBoundingClientRect()
       if(!r.width)continue
       const strip=b.closest('.garmentTrack')?.getBoundingClientRect()
       if(strip){
        // The track clips items outside its horizontal window.
        const left=Math.max(r.left,strip.left),right=Math.min(r.right,strip.right)
        if(right-left<2)continue
        r.x=left;r.width=right-left
       }
       if(r.height<22 || !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))return false
       if(b.scrollWidth>b.clientWidth+2||b.scrollHeight>b.clientHeight+2)return false
       for(const s of rects)if(Math.min(r.right,s.right)>Math.max(r.left,s.left)+.5&&
                   Math.min(r.bottom,s.bottom)>Math.max(r.top,s.top)+.5)return false
       rects.push(r)
      }
      return rects.length>=22&&el('dressView').clientHeight>100
    }"""),page.viewport_size

def open_palette(page,phone):
    if phone: page.locator('#wardrobe').tap()
    else:page.keyboard.press('c')
    assert page.evaluate("dialog.open&&!!el('dressView')")

def preview(page,phone):
    ev=page.evaluate
    trigger=lambda q:activate(page,q,phone)
    opened=ev('s.outfit')
    state=ev("JSON.stringify({...s,outfit:null,palette:null,designs:null,lookbook:null})")
    camera=ev("JSON.stringify(avatar.controls.state)")
    open_palette(page,phone)
    assert ev("s.outfit")==opened
    ev('avatar.render(1200)')
    view=page.locator('#dressView')
    box=view.bounding_box()
    x=box['x']+box['width']*.47;y=box['y']+box['height']*.44
    if phone:
        client=page.context.new_cdp_session(page)
        def touch(kind,*pts):
            client.send('Input.dispatchTouchEvent',dict(type='touch'+kind,touchPoints=[
                dict(x=q[0],y=q[1],id=i) for i,q in enumerate(pts)]))
        touch('Start',(x,y))
        touch('Move',(x+48,y+26))
        touch('End')
        assert ev("Math.abs(el('dressView').pose.yaw)>.1")
        touch('Start',(x-28,y),(x+28,y))
        touch('Move',(x-46,y-20),(x+46,y+20))
        touch('End')
        assert ev("Math.abs(el('dressView').pose.roll)>.16&&el('dressView').pose.zoom<.91")
    else:
        page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+65,y+4,steps=3);page.mouse.up()
        assert ev("el('dressView').pose.yaw>.2")
    trigger('.angles button:nth-child(2)')
    pose=ev("el('dressView').pose")
    assert pose['yaw'] < -1.49 and pose['zoom']==1
    trigger('#tops button[value=classic]');trigger('#dyes button[value="1"]')
    active(page,'classic','sailor','1000')
    trigger('#bottoms button[value=gym]');trigger('#dyes button[value="2"]')
    active(page,'classic','gym','1200')
    assert ev("s.designs")=={'outerTop.classic':1,'outerBottom.gym':2}
    assert ev("el('dressView').pose")==pose
    trigger('#saveFit');assert ev("s.lookbook.includes('classic-gym:v1200')")
    trigger('#tops button[value=none]');active(page,'none','gym','0200')
    trigger('#removeFit');active(page,'none','none')
    assert ev("el('removeFit').disabled&&[...el('dyes').children].slice(1).every(b=>b.disabled)")
    trigger('#resetFit')
    assert ev("s.outfit")==opened and ev('s.designs')=={}
    trigger('#useBook')
    trigger('#outfitPins button')
    active(page,'classic','gym','1200')
    assert ev("el('dressView').pose")==pose
    trigger('#useSets');trigger('#dressFrame');assert ev("el('dressView').pose.full")
    assert ev("JSON.stringify(avatar.controls.state)")==camera
    assert state==ev("JSON.stringify({...s,outfit:null,palette:null,designs:null,lookbook:null})")
    ev('avatar.render(1370)')
    print('OK camera, local preview roll and zoom, separate changes, take off, restore and favourite')
    # Fill a second page and make sure replacing/removing a favourite
    # cannot leave the carousel stranded on an empty final page.
    for i in range(4):
        trigger('#tops button[value=gym]')
        trigger('#dyes button[value="'+str(i)+'"]')
        trigger('#saveFit')
    assert ev("s.lookbook")==[f'gym:v{i}200' for i in range(3,-1,-1)]+['classic-gym:v1200']
    trigger('#useBook');trigger('#rightPin')
    trigger('#outfitPins button')
    active(page,'classic','gym','1200')
    trigger('#saveFit')
    assert ev("s.lookbook.length===4&&el('outfitPins').children.length===4&&el('rightPin').disabled")
    trigger('#saveFit');trigger('#useSets')
    print('OK saved combination pagination, recall, delete and pin again')
    prev=page.viewport_size
    sizes=[(320,568),(375,667),(390,844),(430,932),(568,320),(740,360),(844,390),(660,501),
           (536,303),(453,304),(443,468),(680,690),(768,1024),(1024,768),(1360,800)]
    for w,h in sizes:
        page.set_viewport_size(dict(width=w,height=h));layout(page)
        trigger('#useBook');layout(page);trigger('#useSets')
    page.set_viewport_size(prev)
    print('OK desktop and mobile controls without overlap at',len(sizes),'sizes in both tabs')
    trigger('#finishFit')
    assert ev('!dialog.open')
    trigger('#orbit')
    trigger('.views button:nth-child(2)')
    ev('Object.assign(inspector,{zoom:.91,yaw:.49,pitch:-.13,roll:.12})')
    old=ev("JSON.stringify(inspector)")
    trigger('#mixLook')
    assert ev("el('dressView').pose.yaw===.49&&el('dressView').pose.pitch===-.13&&el('dressView').pose.roll===.12")
    trigger('#bottoms button[value=sailor]')
    active(page,'classic','sailor','1000')
    trigger('#finishFit')
    assert ev("dialog.open&&!!el('modelView')&&inspector.mode===1")
    assert ev("JSON.stringify(inspector)")==old
    trigger('#close')
    assert ev('!dialog.open')
    print('OK returning to the upper-body viewer preserves angle, roll and scale')

def matrix(page):
    ev=page.evaluate
    open_palette(page,True)
    ev("for(let i=0;i<35;i++)simulate()")
    def change(outer,inner,key):
        hide,select=(outer,inner) if key=='underwear' else (inner,outer)
        if ev("el('"+hide+"').querySelector('[aria-pressed=true]').value!=='none'"):
            activate(page,'#'+hide+' button[value=none]',True)
        activate(page,'#'+select+' button[value='+key+']',True)
    for i,top in enumerate(ITEMS):
        change('tops','innerTops',top)
        for bottom in (ITEMS if i%2==0 else ITEMS[::-1]):
            change('bottoms','innerBottoms',bottom)
            active(page,top,bottom)
            check=ev("""()=>{
              renderFigure(1820)
              const g=avatar.patient.mesh.geometry
              const v=el('dressView'),ctx=v.getContext('2d')
              const rgba=ctx.getImageData(0,0,v.width,v.height).data
              let visible=0
              for(let i=3;i<rgba.length;i+=32)visible+=rgba[i]>120
              return [g.attributes.position.array.every(Number.isFinite),g.drawRange.count,visible/(rgba.length/32)]
            }""")
            assert check[0] and check[1]>500000 and .04<check[2]<.86,(top,bottom,check)
        print('OK all five lower pieces with',top)
    assert ev("s.outfit==='none'&&designSet()==='0000'")
    activate(page,'#finishFit',True)

def skin(page):
    page.set_viewport_size(dict(width=1400,height=920))
    open_palette(page,False)
    values=page.evaluate((ROOT/'tests'/'skin-tone.js').read_text())
    for look,patches in values.items():
        for area,(count,median,q90,q99,before,after) in patches.items():
            label=(look,area,count,median,q90,q99,before,after)
            assert count>80 and median<=1 and q90<=2, label
            assert max(abs(a-b) for a,b in zip(before,after))<=2, label
    assert len(values)==5 and 'none:0' in values
    print('OK skin across full/partial removal, dye, restore:',len(values)*6,'patch comparisons')
    page.locator('#finishFit').click()

def run(browser,document):
    p,issues=launch_page(browser,document,touch_gl=True)
    ev=p.evaluate
    preview(p,True)
    ev("s.coins=36524;s.total=906;s.taps=97;s.pinned=[1,2];save()")
    p.reload();p.wait_for_function("typeof ready!=='undefined'&&ready",polling=120)
    assert ev("fitToken()==='classic-sailor:v1000'&&s.lookbook[0]==='classic-gym:v1200'")
    assert ev("s.coins===36524&&s.taps===97&&s.total===906&&s.pinned.join(',')==='1,2'")
    open_palette(p,True)
    activate(p,'#removeFit',True);activate(p,'#finishFit',True)
    p.reload();p.wait_for_function("typeof ready!=='undefined'&&ready",polling=120)
    assert ev("s.outfit==='none'&&designSet()==='0000'&&s.lookbook.length===5&&s.designs['outerBottom.gym']===2")
    print('OK mixed and empty outfits, individual designs, favourites and unrelated progress survive reload')
    ev("s.designs={'outerTop.gym':8,'innerBottom.none':2,'outerTop.classic':1};s.outfit='swim';s.lookbook=['classic-gym:3','classic-gym:3','classic-gym:v8200','classic-gym:v2010','none:2',null,'__proto__:4'];s.palette=-1;save()")
    p.reload();p.wait_for_function("typeof ready!=='undefined'&&ready",polling=120)
    assert ev("s.outfit==='underwear'&&s.palette===0&&s.lookbook.join(',')==='classic-gym:3'")
    assert ev("s.designs")=={'outerTop.classic':1}
    # A legacy tint should stay global until a real change. A locked
    # preview can split it in memory without modifying the active pin.
    open_palette(p,True)
    for q in ('#useBook','#outfitPins button','#useSets','#tops button[value=tee]'):
        activate(p,q,True)
    assert ev("el('dressView').designs")=={'outerTop.classic':6,'outerBottom.gym':6,'outerTop.tee':0}
    ev('avatar.render(2350)')
    assert ev("fitToken()==='classic-gym:3'&&s.palette===3&&JSON.parse(localStorage.getItem(key)).palette===3")
    activate(p,'#cancelGarment',True)
    activate(p,'#tops button[value=gym]',True)
    assert ev("s.designs")=={'outerTop.classic':6,'outerBottom.gym':6}
    assert ev("fitToken()==='gym:v0600'&&s.palette===0")
    activate(p,'#saveFit',True)
    activate(p,'#useBook',True)
    assert ev("el('outfitPins').firstChild.dataset.variants==='0600'&&el('outfitPins').firstChild.title.includes(swatches[3][0])")
    print('OK legacy pin preview, independent garment replacement and migrated swatch label')
    assert not issues,issues
    p.close()
    p,issues=launch_page(browser,document,touch_gl=True)
    matrix(p)
    # Applying the current set must also persist its default variants.
    open_palette(p,True)
    activate(p,'.looks button[value=sailor]',True)
    open_palette(p,True)
    activate(p,'#tops button[value=sailor]',True)
    activate(p,'#dyes button[value="3"]',True)
    active(p,'sailor','sailor','3000')
    activate(p,'.looks button[value=sailor]',True)
    assert p.evaluate("!dialog.open&&fitToken()==='sailor:0'")
    assert p.evaluate("JSON.parse(localStorage.getItem(key)).designs")=={}
    assert not issues,issues
    p.close()
    p,issues=launch_page(browser,document)
    preview(p,False)
    skin(p)
    assert not issues,issues
    p.close()
    print('OK migration, rendering, all 25 pairings, mouse and touch; no external requests')

if __name__=='__main__':
    arg=argparse.ArgumentParser(description=__doc__)
    arg.add_argument('file',nargs='?',type=Path,default=ROOT/'dist'/'Undying.html')
    filename=arg.parse_args().file
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--enable-unsafe-swiftshader'])
        run(browser,filename.read_bytes())
        browser.close()
