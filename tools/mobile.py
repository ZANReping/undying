"""Small-request static web edition. Retain streaming, texture LOD and script boundaries."""
from pathlib import Path
from html.parser import HTMLParser
import re, shutil, sys
from web_assets import build

root = Path(__file__).resolve().parents[1]
out = Path(sys.argv[1]).resolve() if len(sys.argv)>1 else root/'mobile'
if out in (root,*root.parents):
    raise ValueError('Choose a dedicated static output folder')
build(verify=True)
source = (root/'index.html').read_text()
def inline(m):
    filename=m[1]
    tag='style' if filename.endswith('.css') else 'script'
    text=(root/filename).read_text()
    if '</'+tag in text.lower():
        raise ValueError('Cannot safely inline '+filename)
    return f'<{tag}>{text}</{tag}>'
html=re.sub(r'<script src="([\w./-]+\.js)(?:\?v=\d+)?"></script>',inline,source)
html=re.sub(r'<link rel="stylesheet" href="(\w+\.css)(?:\?v=\d+)?">',inline,html)
class Check(HTMLParser):
    def handle_starttag(self,tag,attrs):
        if tag=='script' and 'src' in dict(attrs):
            raise ValueError('Unbundled script')
Check().feed(html)
assets=set(re.findall(r'assets/[\w./-]+\.(?:webp|mp3|png|jpg)\b',html))
assets.update(p.relative_to(root).as_posix() for p in (root/'assets/scan').iterdir() if p.suffix!='.js')
for f in sorted(assets|{'THREE-LICENSE.txt','HUMANOIT-NOTICE.txt','ACTION-SOUNDS.txt'}):
    dest=out/f
    dest.parent.mkdir(exist_ok=True,parents=True)
    shutil.copyfile(root/f,dest)
page=out/'index.html'
temp=out/'index.new'
temp.write_text(html)
temp.replace(page)
print(f'{page} ({page.stat().st_size:,} bytes), {len(assets)} media assets, {source.count("<script src=")} inline scripts')
