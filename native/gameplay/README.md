# R30 原生玩法脚本

这一层让 Godot 的 C++ 扩展在内嵌 V8 中执行 R30 的玩法脚本。修改工具规则、商品、服装、训练或动作时，仍然改项目根目录的对应脚本。修改平台接口时，改本目录的适配器。打包产物 `native/runtime/gameplay.js.bin` 每次都由源文件生成。

## 构建和加载

在项目根目录设置好 `UNDYING_SDK` 后，执行 `python3 native/tools/build.py pack` 可单独刷新资源和脚本。正式编译也包含此步骤。游戏运行时无需 Node、Python、浏览器、WebView 或网络连接。

1. `bundle.py` 的 `build(root)` 读取 `index.html` 的版本、脚本顺序及主界面控件定义。构建阶段先用 [原生内核](../core/README.md) 的 `transform` 处理原脚本，再替换平台相关代码。独立打包 Three.js 和 C++ 内核绑定，跳过旧版 `kernels.js`。升级 R30 源文件时，若替换区间的起止标记变了，请核对 `adapt` 和测试。
2. `native/host/runtime.cpp` 安装 C++ 接口，依次加载 bootstrap 和 GL 常量、Canvas 和 Three.js、GL 绑定和 core，最后加载 gameplay。每次启动用新的 `nativeBoot` 函数作用域隔离模型、事件、定时器和进度。
3. `nativeBoot(width,height,touch,saveJson)` 同步准备第一帧。新游戏传空字符串。函数返回后查询 `nativeReady()`。每帧先提交输入，再以和 `performance.now()` 相同时间原点的单调**绝对毫秒**调用 `nativeTick(ms)`。按需调用 `nativeState()` 得到 JSON 字符串。宿主须执行 V8 微任务，供异步操作的后续步骤运行。

## 原版能力与平台分工

| 内容 | 运行方式 |
| --- | --- |
| 模拟 | 沿用游戏循环、25 个工具、角色与衣物规则、场景、相机、射线拾取、训练、经济和物品进度。网格、接触等计算通过 core 绑定进入 C++。 |
| 渲染 | Three.js 场景和材质交给 `createNativeRenderer` 的原生 GL 接口。每次绘制在恢复临时相机与模型状态前调用 `__present`，传实际视口、控件 ID 和像素模式。主画面、头像、面板预览分别为 world、portrait、studio。取色使用 `__readPixel(u,v)` 读取已完成的 world 图像，坐标原点在左上，原版笔迹覆盖规则保留。 |
| 资源 | `stream.js` 通过 `__readFile` 读取同一发行版的 mesh.bin 和 motion.bin，按表校验长度。Image 同步读取贴图。Canvas 2D 和 Path2D 通过 PlutoVG 绘制程序纹理、标记和文字。两张 4096 像素的 JPG 由原生图形接口在上传时逐张解码，完成后立即释放像素缓冲。仅在 GPU 最大纹理边长小于 4096 时降至 2048。 |
| 控件 | `widgets.js` 仅实现原版逻辑用到的控件树、局部模板、属性、选择器、事件分派和计时。Godot 控件负责布局、滚动、图标、骨架辅助线和心电图。宿主不加载网页和样式表。浏览器专用的试用、对比页及网页载入流程已移除。 |
| 声音 | 保留 cues.js 的片段选择、音量、变调、延迟与循环控制。`audio.js` 通过 `__audio` 发送 play、update、stop 消息，由宿主播放原版音效库。原先合成的两个界面音使用库内 click、pop 片段。 |
| 系统 | `__platform` 请求 save、export、import、fullscreen 和 quit。文件位置、系统对话框、重启与实际写入由宿主决定。 |

## 输入和状态

`nativeEvent` 接收单个 JSON 字符串，`__eventBatch` 可按序提交一组事件。示例中的坐标与启动或最近一次 resize 使用相同的逻辑单位。

```js
nativeEvent(JSON.stringify({type:"resize", width:1280, height:720, insets:[0,54,0,72]}))
nativeEvent(JSON.stringify({type:"tool", index:0}))
nativeEvent(JSON.stringify({type:"pointerdown", pointerId:1, pointerType:"touch", x:640, y:310}))
nativeEvent(JSON.stringify({type:"pointerup", pointerId:1, pointerType:"touch", x:640, y:310}))
nativeEvent(JSON.stringify({type:"click", id:"settings"}))
const panel = JSON.parse(nativeState()).panel
```

- `insets` 顺序为左、上、右、下。多点输入逐指保持同一 pointerId，结束时发送 pointerup 或 pointercancel。面板预览用目标 id 和 `rect:[left,top,width,height]` 映射坐标。也可发送 wheel、keydown、keyup。
- click、input、change 用固定 id 或本次控件树中的 uid。动态面板重建后重新取 uid。滑杆发送 value，复选框可发送 checked。tool、pin 使用从零开始的工具编号，显示顺序取 order。close 关闭当前对话框。
- 状态包含当前指标、货币、工具、frame、ui、dialog 和打开时的 panel。骨架可见时 guide 携带线段和关节的预览坐标。隐藏节点可以省略 children。宿主应在失焦和恢复时发送 blur、focus 或 visibility，切换全屏后发送 fullscreen 和 value。

## 进度兼容

`nativeSave()` 返回最近一次由游戏提交的进度 JSON，保留原版扣除未结算电量的规则。原本存于 localStorage 的 `undying-v2` 对象可直接作为启动参数，至少应有数组字段 `marks`。导入时用整份 JSON 重新启动，避免把两个游戏的进度拼接起来。写入结果可通过 `{type:"saveStatus",value:true}` 或 false 回报。

原版将场内保留模型的引用放在 `remnants`，几何数据另存于 IndexedDB。旧版只导出 `undying-v2` 时缺少这些独立数据，无法从引用还原对应模型。原生版由 `archive.js` 将仍被 id 或 shared 引用的记录放入可选字段 `nativeArchive`。键是记录 ID，值是 JSON 字符串，类型数组按 `arrayType` 和 Base64 编码的 `bytes` 保存。导出、备份时请保留这个字段。确认清档会同时清除记录，取消清档会保留进度。

## 回归检查

从项目根目录执行。第一条命令使用 [core 的 Linux 测试步骤](../core/README.md) 编译出的 V8 runner。第二组命令构建 Linux 对象文件并额外启用真实的 Canvas、字体和 PNG/JPEG 贴图。

```sh
python3 native/gameplay/check.py /tmp/solver-test

python3 native/tools/build.py linux --objects-only
python3 native/host/canvas_tests/check.py --game
```

两条测试路径都运行打包脚本和原生求解器。检查内容包括商店、训练、设备、六处场景、八个视图、四肢关节拖动、衣橱页签、25 个工具的输入路径、收藏、售电、重载、双指相机、旋转尺寸变化与清档确认。默认路径用替身接收绘图和声音命令。带 Canvas 的测试仍然只检查提交给 3D 渲染器的场景和相机。实际 GPU 画面、声音、平台文件对话框和真机触控需在导出版本上另行验证。
