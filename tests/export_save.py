"""Run the R30 settings export against Chromium's IndexedDB and the native codec.

Optional arguments: a native JSON fixture with models, then a path for the
resulting web download. The fixture is only read, never modified.
"""
import json
from pathlib import Path
import shutil
import sys

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def source(name):
    return (ROOT / name).read_text(encoding='utf-8')


def check(page):
    page.route('**/*', lambda route: route.fulfill(body='<dialog><div id="panel"></div></dialog>',
                                                   content_type='text/html; charset=utf-8'))
    page.goto('http://localhost/export')
    game = source('game.js')
    settings = game[game.index('function settings(){'):game.index(' displaySettings()', game.index('function settings(){'))]
    page.add_script_tag(content=source('archive.js') + """
const trial=false,canSave=false,reticle={style:{}},actions={earned:0,cancel(){}},dialog=document.querySelector('dialog')
const el=id=>document.getElementById(id),panel=el('panel'),icon=()=>'',overlay={close(){}}
let s={marks:[],coins:7},avatar=null
const original=s
localStorage.setItem('undying-v2','immutable')
""" + game[game.index('function openPanel('):game.index('function shop(')] + settings + """
}
settings()
""")
    # Decode the web output using exactly the native script, then save again.
    page.add_script_tag(content='window.nativeReader=async function(saveJson){\n' +
                        source('native/gameplay/archive.js') + """
const data=readProgress()
progress=JSON.stringify(data)
for(const id of records.keys())await wardArchive.put(id,await wardArchive.get(id))
return JSON.parse(writeProgress())
}
""")

    def export():
        page.evaluate('settings()')
        page.get_by_text('导出完整存档', exact=True).click()
        page.get_by_text('下载 JSON 文件', exact=True).wait_for()
        return page.get_by_role('status').inner_text()

    assert '全部关联' in export()
    page.evaluate("Object.defineProperty(navigator,'clipboard',{value:null,configurable:true})")
    page.get_by_text('复制存档').click()
    assert page.locator('textarea').evaluate('e=>e.readOnly')
    assert json.loads(page.locator('textarea').input_value()) == {'marks': [], 'coins': 7}
    page.evaluate("""async()=>{
      s.remnants=[{id:'one',shared:'ink'},{id:'absent',shared:'ink'}]
      await wardArchive.put('one',{mesh:new Uint16Array([4,5,6]).subarray(1)})
      await wardArchive.put('ink',{ink:new Uint8ClampedArray([255])})
      actions.earned=3;s.power=5;s.total=6
      window.before=JSON.stringify(s)
      window.reads=[]
      const get=wardArchive.get
      wardArchive.get=id=>{reads.push(id);return get(id)}
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async v=>window.copy=v},configurable:true})
    }""")
    assert '1 条' in export()
    page.get_by_text('复制存档').click()
    assert page.evaluate("JSON.stringify(s)===before && s===original && localStorage.getItem('undying-v2')==='immutable'")
    assert page.evaluate('reads') == ['one', 'ink', 'absent']
    result = page.evaluate('nativeReader(copy)')
    assert (result['power'], result['total']) == (2, 3)
    assert json.loads(result['nativeArchive']['one'])['mesh'] == {'arrayType':'Uint16Array','bytes':'BQAGAA=='}
    assert json.loads(result['nativeArchive']['ink'])['ink']['bytes'] == '/w=='
    page.evaluate("s={marks:[],label:'中'.repeat(12*1024*1024)};actions.earned=0")
    assert '超过原生版' in export()
    assert page.get_by_text('复制存档').is_disabled()
    if len(sys.argv) > 1:
        fixture = json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))
        page.evaluate("""async data=>{
          for(const [id,record] of Object.entries(data.nativeArchive)){
            await wardArchive.put(id,JSON.parse(record,(_,v)=>v?.arrayType ?
              new window[v.arrayType](Uint8Array.from(atob(v.bytes),c=>c.charCodeAt(0)).buffer):v))
          }
          delete data.nativeArchive;s=data
        }""", fixture)
        assert '全部关联' in export()
        with page.expect_download() as download:
            page.get_by_text('下载 JSON 文件', exact=True).click()
        path = download.value.path()
        raw = path.read_text(encoding='utf-8')
        assert page.evaluate('text=>nativeReader(text)', raw) == fixture
        if len(sys.argv) > 2:
            with open(sys.argv[2], 'xb') as dest:
                dest.write(path.read_bytes())


if __name__ == '__main__':
    with sync_playwright() as engine:
        browser = engine.chromium.launch(executable_path=shutil.which('chromium'))
        check(browser.new_page(is_mobile=True, has_touch=True))
        browser.close()
    print('Web export and native archive checks passed')
