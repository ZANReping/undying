"""Verify that the portable side-by-side review also works offline."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse
import os
from urllib.parse import urlparse,parse_qs

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('file', nargs='?', type=Path, default=Path(__file__).resolve().parents[1] / 'changes-r25.html')
parser.add_argument('--out', type=Path)
args = parser.parse_args()
target = 'index.html' if args.file.name == 'changes-r25.html' else 'Undying.html'

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    for w, h in [(1366, 822), (390, 844), (320, 640)]:
        page = browser.new_page(viewport=dict(width=w, height=h), has_touch=w<500, offline=True)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        entry='http://localhost:3000/'+args.file.name
        def route(request):
            if request.request.url==entry:
                return request.fulfill(content_type='text/html; charset=utf-8',body=args.file.read_bytes())
            errors.append('Unexpected network request '+request.request.url[:120])
            request.abort()
        page.route('**/*',route)
        page.goto(entry)
        ev = page.evaluate
        for i in range(1, 5):
            pose = page.locator('#poses button:nth-child('+str(i)+')')
            (pose.tap if w<500 else pose.click)()
            ev('Promise.all(Array.from(document.images,img=>img.decode())).then(()=>true)')
            assert ev('document.documentElement.scrollWidth<=innerWidth')
            assert ev('Array.from(document.images).every(im=>im.naturalWidth>660&&im.naturalHeight>660)')
            assert ev('document.images[0].src!==document.images[1].src')
            if args.out and i == 1:
                args.out.mkdir(parents=True, exist_ok=True)
                page.screenshot(path=args.out / ('view-'+str(w)+'.png'),full_page=True)
        targets = [urlparse(href) for href in ev('Array.from(document.links,l=>l.href)')]
        assert all(t.path.endswith('/'+target) and parse_qs(t.query)['trial']==['25'] for t in targets)
        assert {parse_qs(t.query)['focus'][0] for t in targets}=={'neck','trunk','pelvis','wall'}
        assert parse_qs(targets[0].query)['dress']==['sailor']
        page.locator('#alpha').click()
        page.locator('[data-value="0"]').click()
        assert ev("getComputedStyle($('left')).opacity==='0'&&slider.value==='0'")
        page.locator('#split').click()
        page.locator('#slider').press('ArrowRight')
        assert ev("slider.value==='51'&&!pad.classList.contains('mix')")
        box=page.locator('#slider').bounding_box()
        x,y=box['x']+box['width']*.5,box['y']+box['height']*.52
        if w<500:
            client=page.context.new_cdp_session(page)
            for k in range(6):
                client.send('Input.dispatchTouchEvent',dict(type='touch'+('Start' if k==0 else 'Move' if k<5 else 'End'),
                    touchPoints=[] if k==5 else [dict(id=1,x=x-.088*k*box['width'],y=y)]))
        else:
            page.mouse.move(x,y)
            page.mouse.down()
            page.mouse.move(x-.34*box['width'],y,steps=4)
            page.mouse.up()
        page.wait_for_function('Number(slider.value)<22',timeout=5000)
        assert not errors,errors
        print('OK review',w,h,'direct drag',ev('slider.value'))
        page.close()
    browser.close()
