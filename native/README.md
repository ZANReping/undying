# 不死实验 · 原生工程 30.20.5

[各平台安装与原有进度迁移](INSTALL.md)　·　[下载发行包](https://github.com/ZANReping/undying/releases/tag/native-30.20.5)　·　[网页源码](../README.md)

## 30.20.5 安卓落地与碰撞

触屏端独立于画质设置执行积压时间控制。物理仍按 60 Hz 固定步长积分，每步完整处理关节和碰撞。慢帧只在积压时丢弃预算以外的整步，保留不足一步的时间。极端负载时动作可能变慢。身体稳定后复用姿态，检查接触、输入与支撑变化以唤醒。性能面板的「步/帧」包括休眠时的轻量检查，「丢步」为本次采样窗口舍弃的整步数。

## 30.20.4 渲染更新

共享纹理支持直接绘制时，单采样和支持 EXT_multisampled_render_to_texture 的 OpenGL ES 设备可以跳过中间帧缓冲的颜色拷贝。其他路径仍使用原来的帧缓冲解析。高负载时，小头像和阴影在帧间错开更新，表情变化、灯光和模型变更可提前刷新。界面按控件传输增量，完整快照仍可用于调试。

## 工程边界

程序使用 Godot 4.7.2 和 C++ GDExtension，在本机运行窗口、菜单、手势、声音、文件和游戏循环。安装包内有游戏所需数据，可以断网启动。没有 WebView、系统浏览器依赖、本地 HTTP 服务或远程脚本下载。

| 路径 | 用途 |
|---|---|
| `main.gd`、`loading.gd`、`ui/` | 游戏生命周期、加载进度、界面、手势、键盘和高分屏布局 |
| `host/` | V8 12.4.254.21、PlutoVG 1.3.3、原生 OpenGL 和 OpenGL ES，主画面及预览纹理 |
| [core](core/README.md) | C++ 网格、形变、碰撞与布料计算，包含原版连续性测试 |
| [gameplay](gameplay/README.md) | 复用仓库根目录的 JS 游戏规则和 Three.js 场景，生成只读脚本包 |
| `sound.gd` | 原版音效素材解码后的 PCM 播放、混音与淡出 |
| `progress.gd`、`ui/transfer.gd` | 本机进度落盘、中断恢复、存档检查与导入前备份 |
| `tools/`、`tests/` | 构建、签名、导出、验包和输入回归测试 |

渲染保留原有的相机、材质、动画逻辑和 Three.js 场景组织。Three.js 的图形调用通过 C++ 交给本机驱动。桌面和 Android 共享 GPU 纹理，用 GPU 同步对象协调游戏画面和界面合成。动态画质临时降档时直接显示原纹理的有效区域。接口树用于维持原脚本的事件和选项逻辑，所有可见控件由 Godot 绘制。游戏仍含大量 JS 逻辑，移植后的性能依赖设备和场景。

在允许子窗口的桌面环境中，悬停提示和备用文件选择器使用独立窗口。这可避免 Godot 4.7.2 发行模板关闭嵌入式提示时重复断开信号。移动端、编辑器嵌入运行和指定 `--single-window` 的启动方式保留嵌入式行为。

## 从源码构建

在完整仓库的根目录执行下列命令。统一构建机采用 Linux x86-64。需要 Python 3.11 或更新、GCC 与 G++、GNU binutils、FFmpeg、Godot **4.7.2 stable** 和该版本的导出模板。安装模板时可在 Godot 中选择「编辑器 → 管理导出模板」。请给 SDK、缓存、对象文件和安装包预留空间。

```sh
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install SCons==4.10.1 fonttools==4.60.1
export UNDYING_SDK="$HOME/.cache/undying-sdk"
python3 native/tools/linux_toolchain.py
python3 native/tools/release.py linux -j2
```

Linux 发行包采用 GCC 12。上面的 `linux_toolchain.py` 是可选步骤，适合在编译器较新的 Linux 主机上构建面向 Ubuntu 22.04 和 Debian 12 的安装包。需要 `dpkg-deb` 和可用的 GNU 开发环境。工具按[清单](tools/debian12-gcc.json)下载十个 Debian 12 官方开发包，用 SHA-256 校验后解包到 `$UNDYING_SDK/gcc12`。无需管理员权限，系统编译器和系统库均保留。只对这个 SDK 中的 Linux 原生扩展使用局部工具链，godot-cpp 的编译缓存也会分开。已有合适编译器时可以跳过这一步。此时构建使用系统路径中的 `gcc` 和 `g++`。

准备好缓存后，可在上述两个 Python 命令中都加 `--offline`，或通过 `--cache` 指定同一份本地归档目录。Linux 打包时自动使用 `readelf` 检查程序和扩展需要的运行库版本。可以单独运行以下命令复查已导出的文件。

```sh
python3 native/tests/linux_tools.py
python3 native/tests/linux_abi.py native/out/Linux/Undying.x86_64 native/out/Linux/libundying.linux.x86_64.so
```

如果打包报告 `CXXABI_1.3.15` 等超出目标范围的依赖，请在同一 SDK 下执行 `linux_toolchain.py` 后重新构建。Linux 玩家解压发行包即可使用，无需安装开发工具。

首次构建会下载固定版本的 godot-cpp、PlutoVG、V8 和字体，按 SHA-256 校验。设置 `GODOT` 可指定编辑器可执行文件。构建工具不会安装系统 SDK 或更改系统环境。检查完成后解压 `native/out/Undying-Linux.zip` 即可运行。

在 Linux 构建机上，`release.py` 每次启动无界面编辑器时会分配独立的临时缓存，避免 Godot 4.7.2 在退出时偶发的帮助文档缓存错误。项目的 `.godot` 导入数据、导出模板和原有的编辑器缓存均会保留。构建遇到导入或导出错误仍会停止并报告。

主场景保留了四个平台发行包中一致的根节点编号。Linux 版的诊断信息以相对路径标出 Godot 头文件和原生代码的位置。使用相同版本的工具链和依赖重新构建 Linux 版时，可以分别核对解压后的可执行文件、原生库、PCK 和说明文件。ZIP 内的文件时间可能因构建时间而异。

修改根目录的游戏脚本或资源后，重新打包，再从 Godot 启动工程。修改 C++ 代码后也要重新编译扩展。Godot 不支持在游戏运行中热替换这个扩展。

```sh
python3 native/tools/build.py pack
python3 native/tools/build.py linux -j2
godot --path native
```

`native/host/profile.json` 限定需要的 Godot API。`native/runtime/`、`native/build/`、`native/bin/`、`native/out/` 和 `.godot/` 均为生成目录。更新玩法优先修改仓库根目录对应的实现，再检查 `native/core/bundle.py` 和 `native/gameplay/bundle.py` 的适配区间。新控件还需要在原生界面中检查布局与交互。包内网格、纹理和音效来自同一份游戏资源。

### Android

安装 JDK 17、Android SDK 平台 36、Build Tools 36.0.0、platform-tools 和 NDK r28c。在 Godot 的编辑器设置中填写 Java SDK 与 Android SDK 的路径。设置 `ANDROID_HOME` 以及 `ANDROID_NDK_ROOT`。发行目标为 Android 7.0 及以上，使用 ARM64 或 x86-64 与 OpenGL ES 3.0。

```sh
python3 native/tools/release.py android -j2
```

不提供密钥时只生成未签名的 APK。签名需要自己的 Android 密钥库和本地密码文件。把两者保存在工程目录之外，妥善留存供同签名更新使用。下面的文件名是示例。

```sh
python3 native/tools/release.py android --offline -j2 \
  --keystore "$HOME/keys/undying.p12" --alias undying \
  --password-file "$HOME/keys/undying.pass"
```

签名脚本会检查两套 ABI、资源清单、ZIP 完整性、签名及 16 KiB 对齐。开发密钥和已发版本签名不同时，安装前先手动导出进度。卸载会移除应用数据。

#### 在 Android 和模拟环境中验证

构建完 Android 原生库后，可以通过 ADB 指定测试机。按测试机的 ABI 选择 `arm64` 或 `x86_64`。脚本将测试程序和数据复制到测试机的 `/data/local/tmp/undying-tests` 中，验证 EGL 共享纹理、碰撞形变和无窗口玩法。

```sh
python3 native/tests/android_smoke.py --arch arm64 --device "$ANDROID_SERIAL" --gameplay
```

在 Linux 上也可用 QEMU 用户模式运行 ARM64 计算用例。该路径复用 Android 的 `solver.o` 和 V8 库，使用 NDK 静态链接和标准错误输出记录日志。它跳过 EGL，不能验证系统窗口、GPU、音频设备或实际手机性能。两条命令省略 `--gameplay` 都可跳过较长的玩法集成测试。

```sh
python3 native/tests/android_smoke.py --arch arm64 --qemu qemu-aarch64 --gameplay
```

### Windows

Linux 交叉构建使用 LLVM 19 的 clang 和 lld-link，以及按微软条款安装的 x64 MSVC 和 Windows SDK。设置 `UNDYING_LLVM` 指向 LLVM 的 bin 目录。构建脚本读取 `$UNDYING_SDK/msvc` 下列目录。使用 xwin splat 的目录布局时须保留大小写兼容的头文件和导入库。

```text
msvc/
  crt/include
  crt/lib/x86_64
  sdk/include/{ucrt,um,shared,winrt,cppwinrt}
  sdk/lib/{ucrt,um}/x86_64
```

运行 `python3 native/tools/release.py windows -j2`。发布的 ZIP 内含 EXE、DLL、PCK 和说明。保留它们在同一目录。官方导出模板和 V8 库均使用 x86-64。

### macOS

Linux 交叉构建还需要 LLVM 的 clang、ld64.lld、llvm-nm 和 llvm-ar。用 `UNDYING_LLVM`、`UNDYING_NM` 和 `UNDYING_AR` 指定工具目录及后两个工具的路径。构建器会校验并提取 Zig 0.14.1 的 Darwin 头文件与链接描述文件。已安装 Xcode 的 Mac 也可以运行 `setup.py` 和 `build.py` 单独编译对应扩展，使用本机 SDK。

```sh
python3 native/tools/release.py macos -j2
```

macOS 归档同时包含 Intel 和 Apple 芯片代码。发行前仍需自行完成开发者签名与公证。

## 验证与发布

```sh
python3 native/tools/release.py all --offline -j2 \
  --keystore "$HOME/keys/undying.p12" --password-file "$HOME/keys/undying.pass"
python3 native/tools/distribute.py all --check
(cd native/out && sha256sum -c SHA256SUMS.txt)
native/out/Linux/Undying.x86_64 -- --verify
native/out/Linux/Undying.x86_64 --resolution 400x800 -- --verify --touch --check-idle --check-scale
```

[原生发行文件归档](https://github.com/ZANReping/undying/tree/build-native-30.20.5)与[本版源码](https://github.com/ZANReping/undying/tree/native-30.20.5)使用独立标签。`native-builds` 分支保存发行文件、安装说明、测试记录和校验值。备份新版本时，先核对 `SHA256SUMS.txt`，再把清单列出的四个文件与清单、说明一起归档。通过发布链接重新下载并比对校验值，私钥与密码始终留在签名环境。

`--verify` 使用单独的测试存档，检查窗口、画面、菜单、工具栏、手势、切后台和重新读取存档，截图存放在应用数据目录的 `checks` 子目录。还可按 [核心测试说明](core/README.md) 编译 Linux 运行器，执行下列无窗口测试。

```sh
python3 native/gameplay/check.py /tmp/solver-test
python3 native/core/tests/profile_cost.py /tmp/solver-test --sample --frames 120
python3 native/core/tests/profile_cost.py /tmp/solver-test --jitless --frames 60
python3 native/gameplay/check.py /tmp/solver-test --hud-fixture /tmp/hud.json
godot --headless --path native --script res://tests/hud_input.gd -- /tmp/hud.json
godot --headless --path native --script res://tests/save_roundtrip.gd -- /tmp/save.json
godot --headless --path native --script res://tests/transfer.gd -- /tmp/save.json
```

Android 文件选择器用 `DisplayServer.file_dialog_show` 返回系统授权的原始文档地址。仅在创建文档时建议以 `.json` 结尾的显示名称。不要在返回的 `content://` 地址上追加扩展名、转义或拼接路径。系统授予的写入权限只对应原地址。测试时应选用文档编号没有文件后缀的存储位置，回读导出的存档并对比保留模型数据。

最后两项需要提供用于测试的网页完整存档。完整的窗口导入测试还可以检查进入游戏后是否保留关联模型，以及回退进度后能否再次启动。请给下面这项测试提供一份含有保留模型的网页存档，测试进度会保存在独立文件中。

```sh
godot --path native --resolution 420x820 --script res://tests/live_import.gd -- /tmp/save.json
```

无窗口计时不含 GPU 绘制及系统界面，不能换算为实际游戏帧率。手机发热、功耗以及发行签名后的系统行为需要在目标硬件上另行验证。
