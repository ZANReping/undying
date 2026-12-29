"""Read the pre-script loading state and retry layout with no network."""
from pathlib import Path
import os, sys
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
out = Path(sys.argv[1]) if len(sys.argv) > 1 else None
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    page = browser.new_page(offline=True, reduced_motion='reduce')
    # Only the static loader and the progress controller are needed.
    markup = (root/'index.html').read_text().split('<main id="game"')[0]
    markup = markup[:markup.index('<link rel="stylesheet"')] + '<style>' + (root/'style.css').read_text()+(root/'hud.css').read_text() + '</style></head><body><section' + markup.split('<section', 1)[1]
    page.set_content(markup+'</body></html>')
    for failed in (False,True):
        if failed:
            page.evaluate('wardLoader.error("资源载入失败。请检查文件是否完整，或刷新重试。")')
        else:
            page.evaluate('wardLoader.progress("assets");wardLoader.resources(2394567,3197456,3,4)')
            assert page.evaluate('document.getElementById("loadDetail").textContent.includes("3 / 4")')
            assert 21 < page.evaluate('document.getElementById("loadBar").value') < 38
        for w,h in ((320,568),(390,844),(568,320),(844,390),(1366,768)):
            page.set_viewport_size(dict(width=w,height=h))
            state=page.evaluate("""()=>{
              const root=document.querySelector('#loading'),m=document.querySelector('#loadCharacter')
              const b=m.getBoundingClientRect()
              return [m.textContent,b.top,b.bottom,root.scrollWidth,root.scrollHeight]
            }""")
            assert '已成年' in state[0] and '18 岁' in state[0] and '动漫画风' in state[0]
            assert 0 < state[1] < state[2] < h and state[3]==w and state[4]==h,state
            if out and w in (390,568,1366):
                page.screenshot(path=out/f'boot-{w}-{int(failed)}.png')
            print('retry' if failed else 'loading',w,h,'OK')
    browser.close()
