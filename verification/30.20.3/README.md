# 不死实验 30.20.3 原生版验证记录

[下载与安装](https://github.com/ZANReping/undying/releases/tag/native-30.20.3) · [完整工程](https://github.com/ZANReping/undying/tree/native-30.20.3-r1) · [安装包校验清单](https://raw.githubusercontent.com/ZANReping/undying/build-native-30.20.3-r1/SHA256SUMS.txt) · [上版验证](../30.20.2/README.md)

本次更新调整了网格缓冲区的索引检查和衣物拟合计算，并修复了桌面版关闭悬停提示时的重复报错。测试同时检查计算结果、存档迁移和实际打包程序。测试使用独立存档和模拟输入。

## 30.20.3 的 Linux 兼容更新 r1

[发行文件](https://github.com/ZANReping/undying/tree/build-native-30.20.3-r1) · [完整源码 ZIP](https://codeload.github.com/ZANReping/undying/zip/refs/tags/native-30.20.3-r1) · [兼容构建步骤](https://github.com/ZANReping/undying/blob/native-30.20.3-r1/native/README.md)

首批 Linux 版在 Ubuntu 22.04 与 Debian 12 的基础库中都会因找不到 CXXABI_1.3.15 而启动失败。r1 使用独立的 GCC 12 工具链重建原生库，将依赖降至 CXXABI_1.3.9、GLIBCXX_3.4.29 和 GLIBC_2.35。Godot 主程序、安装说明与游戏包内的 85 份资源均与首批版本逐字节一致。已下载首批 Linux 版的玩家请将新版完整解压到新目录。

- [四个安装包与源码的下载校验](r1-downloads.txt)核对了两个标签。Android、Windows 和 macOS 的文件哈希与首批 30.20.3 一致。
- [系统库加载、版本和打包检查](r1-runtime.txt)列出了测试程序、依赖版本及六项构建工具测试。分别使用两套发行版的动态加载器加载整个扩展并查找入口函数。Debian 12 的测试范围到此为止。
- [Ubuntu 22.04 库清单](r1-ubuntu.txt)记录了主进程加载的库和额外准备的图形依赖。使用隔离的发行版运行库和宿主机的 Xvfb 显示服务，未在整套 Ubuntu 操作系统上测试。
- [105 条应用检查结果](r1-application.csv)全部来自 r1 发行 ZIP 解压后的游戏，涵盖启动、渲染、设置、装扮、存档和输入。测试环境采用软件渲染，触摸由测试程序模拟。两个尺寸有重复的检查项。
- [GCC 12 版内核逐帧复测](r1-parity.txt)沿用下文的 16 组输入，与网页 WebAssembly 内核对照，2,400 帧全部一致。下文的耗时表使用初次测试的 GCC 14 模块。

| 运行环境 | 检查通过 | 运行截图 |
| --- | ---: | --- |
| Ubuntu 22.04 运行库，Mesa 22.0.1，OpenGL ES 3.2，400 × 800 | 60 | [竖屏](r1-ubuntu-home.png) · [设置](r1-ubuntu-settings.png) · [装扮](r1-ubuntu-wardrobe.png) |
| Debian 13，Mesa 25.0.7，OpenGL 4.5，1200 × 860 | 45 | [桌面](r1-debian-home.png) · [设置](r1-debian-settings.png) · [装扮](r1-debian-wardrobe.png) |

### 新包的存档导入与撤销

在 Debian 13 解压 r1 后，通过鼠标和游戏文件选择器，先尝试打开空文件，再[确认导入网页进度](r1-desk-confirm.png)，[重新载入](r1-desk-after.png)并导出。随后用同样的方法[导入从安卓导出的进度](r1-desk-android-after.png)。两次导出的 18 组模型数组共 1,452,600 字节，逐字节与原网页测试数据相同。12 个数字经 JSON 转换出现舍入，最大绝对差约为 2.84 × 10⁻¹⁴。

另用 Godot 在刚重建的工程中运行[导入测试](https://github.com/ZANReping/undying/blob/native-30.20.3-r1/native/tests/live_import.gd)。使用的 Linux 原生库与发行版逐字节相同。验证了导入前备份、导入后全量重载和恢复到导入前的状态。[导入、导出与回滚结果](r1-transfer.txt)共记录了两次文件对比和 18 条运行检查。

### 从公开源码重新构建 r1

对 GitHub 下载的 917 个文件逐一验证后，解压至空目录。使用预装 SDK 和本地依赖离线重建四个平台，重新检查安卓签名证书、v2、v3、16 KiB 对齐及 Mac 的代码签名。详见[重建日志摘要](r1-rebuild.txt)和[各平台统计](r1-rebuild-summary.csv)。

[游戏资源比对表](r1-rebuild-pck.csv)列出了每个平台的 85 份资源，340 份都与发行包逐字节相同。[外层文件比对表](r1-rebuild-files.csv)中 224 个文件有 214 个完全相同，其余 10 个文件的差异由[校验脚本](compare-bundles.py)分类。Linux 解压后的 4 个文件全部相同。Windows、Mac 和安卓有资源索引或偏移量变化。Windows 还有链接标记、校验和与两处内部类型编号变化，Mac 和安卓另有相应的签名数据变化。打包时间、归档元数据或签名可能使安装包哈希不同。下载时请使用页首安装包清单。

### 安卓与桌面系统依赖

- [Android 7 原生库检查](android24.txt)对比了 64 位 ARM 和 x86 两套库。用[检查程序](check_android_symbols.py)读取 ELF 的动态依赖和必需符号，在 NDK r28c 的 API 24 接口库和 APK 依赖中逐个查找。两种架构下六个库的必需符号均能找到。清单另列出了允许缺失的弱引用。该检查不覆盖运行时动态查找、Java API 和显卡驱动。
- [桌面依赖检查](desktop-imports.txt)和[检查程序](check_desktop_imports.py)核对了 Windows 与 Mac 的扩展入口。Windows x64 扩展直接引用 5 个系统 DLL，无额外 V8 和 MSVC 运行库 DLL 依赖。Mac 两个架构的最低版本均为 12.0，每个架构引用的 148 个 libc++ 符号都列在 [LLVM 13 的 Darwin ABI 清单](https://github.com/llvm/llvm-project/tree/llvmorg-13.0.0/libcxx/lib/abi)中。这项对照无法确认实际机器的系统库版本或运行结果。

下方保留首批 30.20.3 的平台实测、存档迁移、构建排查和性能对照记录，便于复查升级过程。

## 安卓升级

使用 Android 9 x86-64 隔离模拟器，在保留 30.20.2 应用数据的前提下升级。首次流式安装在传输阶段停滞，已取消那次未提交的安装。随后先传入 APK，核对设备上的 SHA-256 与公开下载一致，再由系统执行 `pm install -r`。升级前后[应用编号及首次安装时间](android-upgrade.txt)相同，版本代码从 302002 升到 302003。

[加载画面](android-loading.png)之后，应用完成 17 个阶段并[回到游戏](android-upgrade.png)。保留了红色运动服、静音及折叠的快捷栏。点击右上角齿轮打开[设置](android-settings.png)，版本号显示为 30.20.3。

在设置里选中[省电 30](android-powersave.png)，按系统主页键，确认启动器在前台后重新打开应用。[系统记录](android-focus.txt)显示进程编号相同，切回时的设置截图与离开前完全一致。之后可以切回[自动帧率](android-auto.png)。按系统返回键[关闭设置](android-back.png)，再点向上箭头[展开工具栏](android-tools.png)。点选[橡皮擦](android-eraser.png)后，选中的工具居中，名称和选项同步更新。最后切回原工具并[收起快捷栏](android-folded.png)。

模拟器使用软件模拟 CPU 和 GPU。冷启动时系统组件出现过延迟提示，Godot 对无法读取的着色器缓存重新编译。进入游戏后没有发现游戏进程无响应或 Godot 脚本错误。本项只验证升级、启动和交互。

[APK 检查](android-package.txt)覆盖包名、版本、两种 CPU 架构和签名。安装包支持 ARM64 和 x86-64，最低 API 24，目标 API 36。已检查原生库与 APK 的 16 KiB 对齐。发行包未申请联网权限。

[ARM64 计算测试](arm64.txt)在 QEMU 下执行，使用本轮安卓构建的求解器目标文件和 V8 库。测试覆盖缓冲区、碰撞、手指、脚部、衣物、头发、接触阴影，以及工具操作和场景切换。该项不包含 ARM64 图形驱动。没有使用实体手机测量帧率、功耗或温度。

安卓与桌面共用存档格式。[上版安卓文件选择器回读记录](../30.20.2/android-transfer.txt)使用 Android 标准选择器及独立测试文档提供器。该模拟器的系统下载存储服务曾报错，测试提供器没有打入游戏包。30.20.3 的存档传输代码与 30.20.2 相同。

## 运行与输入

[399 条应用检查结果](application.csv)包含在不同分辨率和平台重复检查同一功能的记录。桌面图形测试使用 Mesa 软件渲染，触屏操作由测试程序模拟。Windows x64 在 Wine 10 中运行。Windows 版未做发布者签名。macOS 完成交叉构建、通用二进制和本地签名校验，尚未公证或在 Mac 上启动验证。

| 环境 | 通过项 | 截图 |
| --- | ---: | --- |
| Windows x64，1024 × 720 | 45 | [运行画面](win.png) · [设置](win-settings.png) · [装扮](win-wardrobe.png) |
| Linux x86-64，OpenGL 4.5 | 45 | [游戏界面](linux.png) · [设置](linux-settings.png) · [装扮](linux-wardrobe.png) |
| Linux 触屏，OpenGL ES 3.2 | 60 | [竖屏](gles.png) · [设置](gles-settings.png) · [装扮](gles-wardrobe.png) |
| Linux 横向触屏，844 × 390 | 45 | [横屏](land.png) · [设置](land-settings.png) · [装扮](land-wardrobe.png) |
| Linux 窄屏，360 × 640 | 45 | [竖屏](narrow.png) · [设置](narrow-settings.png) · [装扮](narrow-wardrobe.png) |
| Linux 两倍像素密度，390 × 780 界面 | 26 | [高分屏](hidpi.png) |
| 从公开源码另行构建的 Linux 程序 | 45 | [竖屏](rebuilt-home.png) · [设置](rebuilt-settings.png) · [装扮](rebuilt-wardrobe.png) |
| 网页存档在 Linux 的导入、重启、重新导出与回滚 | 18 | 含保留模型和用户选项 |
| Godot 文件与对话框逻辑 | 10 | 含取消选择、过期请求和编码后文档编号 |
| 使用修复版构建工具再次从空目录构建 | 60 | [竖屏](fresh-home.png) · [设置](fresh-settings.png) · [装扮](fresh-wardrobe.png) |

另用新构建的对象文件测试 [V8 与 PlutoVG 图形接口](canvas.txt)，包括图形变换、裁切、透明度、SVG 路径、渐变、文字、本地图像解码与纹理更新。

## 用鼠标操作发行包

旧版嵌入式提示关闭时，Godot 4.7.2 发行模板有时会重复断开父窗口的信号。复现测试中连续五次关闭共记录十条错误。此次在支持子窗口的桌面环境使用独立弹窗。编辑器嵌入模式和显式指定单窗口的启动方式保留原行为。

- Linux 发行包从解压目录启动。用鼠标触发[设置提示](mouse303-hover-857.png)，检查文件列表里中文文件名的提示，尝试[空文件](desk-empty.png)，先[导入网页进度](desk-confirm.png)，再[重新进入](desk-after.png)并[保存](desk-saved.png)。之后用同一应用[导入安卓进度](desk-android-confirm.png)并[再次载入](desk-android-after.png)。共 30 次鼠标点击、3 次游戏载入和 2 次导出，日志未再出现重复断开错误。
- Windows 发行包从含中文的目录启动。用鼠标显示[关闭提示](win-key-close.png)，按 Esc 返回。使用系统文件选择器打开安卓导出的 JSON，[确认导入](win-key-check.png)，[重新载入](win-key-after.png)，然后通过系统选择器[写入新文件](win-key-saved.png)。窗口日志也未出现上述错误。
- [Linux 文件比对](linux-transfer.txt)和 [Windows 文件比对](windows-transfer.txt)使用同一份来自网页 3019.9 的进度。两端均保留了服装、视听设置、工具和模型记录。18 组模型数组合计 1,452,600 字节，逐字节一致。初次规范化 JSON 时有 12 个数字出现舍入差异，最大绝对差约 2.84 × 10⁻¹⁴。模型记录在连续六次校验后保持一致。物体的位置、旋转和速度在游戏继续运行后会改变。

## 计算一致性

- [逐帧核对](parity.csv)在同一 Node.js 22.22.2 版本对照网页的 WebAssembly 内核和原生 C++ 内核。16 组固定输入各 150 帧，合计 2,400 帧。比较骨架、接触、网格顶点、索引、法线和压力等状态的校验值。此项不比较最终屏幕像素。
- [141 个玩法用例](continuity.csv)和 [25 套装扮的 700 组动作](outfits.csv)在本次原生内核上重新运行。表中网页一栏引用 30.20.1 验证时同版网页 3019.9 的[玩法](../30.20.1/continuity.csv)和[装扮](../30.20.1/outfits.csv)结果。该标签至今，网页与测试代码未变。
- [内存边界检查](memory.txt)覆盖五种元素类型以及缺省参数、空区间、对齐、截断和大索引。[复测脚本](check_view.py)直接提取源码里的视图类型，开启 AddressSanitizer 和 UndefinedBehaviorSanitizer，执行 71,916 次边界检查。衣物索引、截断坐标和错误恢复另有[原生单元测试](https://github.com/ZANReping/undying/blob/native-30.20.3/native/core/tests/unit.js)。

## 首批发行文件与源码恢复

从公开链接下载四个文件，与发布时记录的 SHA-256 逐一核对。下载源码 ZIP，对照源码标签的 913 个文件逐一验证 Git 对象内容。见[回读结果](downloads.txt)和[安装包内容对照](payload.csv)。后者列出两版之间对比的运行库与运行时数据，安卓包内游戏脚本的唯一差异是设置页版本号。

将下载的源码解压到带中文和空格的空目录，使用预先准备的本地依赖和 Godot 4.7.2 离线构建 Linux 程序。[第一次构建的文件比对](linux-rebuild.txt)确认可执行文件、原生库、16 个运行时文件逐字节相同。PCK 中 85 个文件有 84 个完全相同，另外一个文件仅主场景单个节点的生成编号有差异。重建的程序通过了上表中的 45 项触屏复测。

首次构建时，原版构建脚本中 Godot 的导入进程偶发退出异常，重试后才完成。干净目录中也复现过，调用栈对应 Godot 的帮助文档生成流程。使用独立缓存连续测试八次，均成功完成导入。构建工具现给每次无界面编辑器进程分配新的临时缓存。没有忽略构建错误或删除用户的缓存。[构建环境测试](test-tool.py)还核对了退出时的清理和子进程失败的处理。

中间验证版 [native-30.20.3-build1](https://github.com/ZANReping/undying/tree/native-30.20.3-build1) 只更新构建工具和说明。[再次验证](linux-build1.txt)覆盖这个源码 ZIP 的 913 个文件、全新目录中的首次离线构建和包内容比对。

**首批发行文件的[复测工程源码](https://codeload.github.com/ZANReping/undying/zip/refs/tags/native-30.20.3-source)。** 这份源码同时保留了四个平台原有的主场景根节点编号。Godot 不再为同一个节点生成不同编号。

从这个源码标签的 ZIP 校验了 913 个文件，在全新目录中离线构建四个平台，全部通过打包检查。[重建记录](final-source.txt)和[按平台统计](rebuild-summary.csv)保留实际结果。可用[比较脚本](compare-bundles.py)复测，依次传入两个均包含校验清单的发行目录和结果目录。

[每个安装包的 85 份资源](rebuild-pck.csv)均与发布版本逐字节一致，包括主场景、脚本和模型。共比对 340 份。安装包本身的 SHA-256 与原包不同。[外层的 224 个文件](rebuild-files.csv)中，213 个完全相同，其他 11 个分别经以下检查。

- 三个桌面 PCK 中资源存放的偏移量不同。安卓的稀疏 PCK 中部分索引顺序不同。各文件的名称、长度、校验字段与实际内容均一致。
- Windows 原生 DLL 的代码段相同。差异限于 PE 校验和、链接标记和两个内部类型名的编译器编号。
- macOS 主程序与动态库中，两个架构的签名区以外完全一致。另有一份资源签名清单更新。两次构建都校验了签名记录与代码页。
- 安卓的签名清单只更改了稀疏 PCK 的摘要，相关的两个签名文件也随之变化。重建版再次通过 v2、v3、发布证书及 16 KiB 对齐检查。

要验证下载是否完整，请对照发行版的校验清单。重建版另有自己的校验值。

## 相同负载下的计算耗时

[编译器与测试模块校验值](compiler.txt) · [原始计时记录](timings.csv) · [复测脚本](measure.py) · [原生测试模块的构建方法](https://github.com/ZANReping/undying/blob/native-30.20.3/native/core/README.md)

在同一台 Linux x86-64 主机，使用 Node.js 22.22.2 分别运行 30.20.2、30.20.3 的原生内核和网页 3019.9 的 WebAssembly 内核。每轮按三种实现的不同顺序各运行一次，每个场景覆盖全部六种顺序。每次用新进程预热 30 帧、测量 120 帧，确认帧数、接触数量、压力与绘制计数一致。共 108 次测量。这里的计时使用主线程 CPU 时间，不含实际 GPU 绘制和垂直同步。

表中给出六次运行的均值，单位为毫秒。P95 取各次运行第 95 百分位的均值。最后一列表示 30.20.3 相对 30.20.2 的平均耗时变化。负数表示用时减少。

| 场景 | 网页 Wasm 平均 | 30.20.2 平均 | 30.20.3 平均 | 30.20.2 P95 | 30.20.3 P95 | 平均变化 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 多体接触 | 34.89 | 37.76 | 37.94 | 60.08 | 57.84 | +0.5% |
| 抬起身体 | 41.24 | 43.37 | 38.06 | 63.02 | 54.52 | -12.2% |
| 落床后拖腕 | 43.45 | 46.18 | 37.27 | 67.00 | 52.77 | -19.3% |
| 双臂分离后拖动 | 41.59 | 36.21 | 32.50 | 52.76 | 47.89 | -10.3% |
| 多体接触中换装 | 67.45 | 70.36 | 63.47 | 268.29 | 258.58 | -9.8% |
| 落地后拖腕 | 36.82 | 36.00 | 35.90 | 52.17 | 54.75 | -0.3% |

与 30.20.2 相比，六组中有 5 组的平均耗时更低。30.20.3 中，单轮均值变化最大的是「多体接触」，六轮范围为 33.37 至 48.26 毫秒。与网页 Wasm 内核相比，30.20.3 有 5 组的平均耗时更低。36 次与上一版的同轮比较中，30.20.3 有 27 次耗时较短。

[分项统计](timing-summary.csv)列出每个场景 30.20.3 的模拟与网格更新耗时、六轮均值的中位数和范围，以及对照网页内核和上版的变化。用 `python3 summarize.py timings.csv` 可[重新计算](summarize.py)并核对运行顺序与输入一致性。每个版本在每个场景各计时 720 帧，总计 12,960 帧，另有 3,240 帧预热。

换装测试在拖动和碰撞期间每十步更换上衣。它的 P95 包含新衣物生成开销。单次运行存在波动，以上结果只描述固定测试输入下的模拟与网格计算。
