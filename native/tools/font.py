"""Build a static OFL font for the HUD and the texture painter."""
import sys
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
import hashlib
from io import BytesIO
root = Path(__file__).resolve().parents[2]

def build(work, target):
    src = work/'noto.ttf'
    assert hashlib.sha256(src.read_bytes()).hexdigest() == 'a3041811a78c361b1de50f953c805e0244951c21c5bd412f7232ef0d899af0da'
    glyphs = set(chr(n) for n in range(32, 256))
    for path in [root/'index.html', *root.glob('*.js'), *root.glob('native/*.gd'),
                 *root.glob('native/ui/**/*.gd'), *root.glob('native/gameplay/*.js'),
                 *root.glob('native/gameplay/*.py'), *root.glob('native/host/*.js'), *root.glob('native/licenses/*.txt'),
                 *root.glob('*-*.txt')]:
        glyphs.update(path.read_text(encoding='utf-8'))
    glyphs.update("不死实验游戏正在准备载入错误导入导出存档覆盖继续退出失败验证重试恢复当前设置取消提示启动界面模型引擎皮肤着色器骨骼图形图像物理服装声音音效同步完成选择文件处理移动手机复制粘贴剪贴板确认数据版本读写权限释放存储空间不足默认备份损坏找不到保存进度切换回到主菜单初始化场景装备角色状态连接本机安装建立×℃…♥✓✕↔↕➜·★☆●○←→↑↓＋－「」：，。？！（）％")
    sig = hashlib.sha256(''.join(sorted(glyphs)).encode()).hexdigest()
    stamp = work/'font.sig'
    if target.is_file() and stamp.is_file() and stamp.read_text()==sig:
        return
    font = TTFont(src, recalcTimestamp=False)
    options = subset.Options()
    options.name_IDs = [0,1,2,3,4,5,6,13,14]
    options.layout_features = ['kern','liga','locl','mark','mkmk','ccmp']
    part = subset.Subsetter(options)
    part.populate(text=''.join(sorted(glyphs)))
    part.subset(font)
    instantiateVariableFont(font, {'wght':500}, inplace=True)
    target.parent.mkdir(exist_ok=True,parents=True)
    font.save(target)
    stamp.write_text(sig)
    print('Noto Sans SC', len(font.getBestCmap()), 'glyphs')
if __name__=='__main__':
    build(Path(sys.argv[1]), root/'native/runtime/font.ttf.bin')
