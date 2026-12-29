# 原生版 30.20.0 验证记录

[安装文件与 SHA-256](https://github.com/ZANReping/undying/tree/build-native-30.20.0) · [源码](https://github.com/ZANReping/undying/tree/native-30.20.0/native) · [重复测量明细](timings.csv)

## 运行情况

| 平台 | 实际检查 |
| --- | --- |
| Android | 已签名的 APK 在 Android 9 x86-64 模拟器上安装、覆盖安装并启动。验证了 17 项加载过程、3D 画面与触摸操作。支持 ARM64 的库已编译并检查 ELF 对齐。 |
| Linux | x86-64 导出包通过 45 项应用检查。在带中文的安装路径重新解压并启动，另以 OpenGL ES 测试触屏布局、清晰度切换与空闲降频，60 项通过。 |
| Windows | 64 位 Windows 发行包在 Wine 中通过 45 项应用检查。 |
| macOS | 检查了 Intel 和 Apple 芯片两套 Mach-O、临时签名与资源文件。未公证。 |
| iOS | 验证 XCFramework 真机切片、Xcode 资源与编译阶段。通过 ARM64 静态链接检查定位 Godot 主程序和游戏扩展入口，Apple 系统库的解析、签名和安装仍需在 Mac 上完成。 |

两种桌面运行检查均使用 Mesa 软件渲染。未在实体手机、原生 Windows 和 Apple 设备上测量帧率、耗电或发热。iOS 禁用 JIT，图像传输方式也与安卓不同。

## 实际截图

| Android 模拟器 | Linux 桌面 |
| --- | --- |
| <img src="android.png" alt="Android 竖屏" width="240"> | <img src="linux.png" alt="Linux 运行画面" width="620"> |

| Android 启用拖动后 | 从公开源码重建的 Linux 触屏布局 |
| --- | --- |
| <img src="drag.png" alt="左上角拖动已高亮，操作栏显示退出拖动" width="240"> | <img src="clean.png" alt="触屏模式 390 × 844" width="230"> |

| Windows 客户端 | 衣柜 |
| --- | --- |
| ![Windows 客户端](windows.png) | ![衣柜](wardrobe.png) |

## 玩法与进度

- 在脚本与图形接口层检查了六个场景、25 个工具的操作、八个视图、衣柜、训练、商店、音效事件、出售电量和双指操作。音效事件验证未测量实际扬声器输出。
- 从 GitHub 标签取回的源码 ZIP 含 911 个文件，逐个与工作目录核对。重新离线编译得到同一份 Linux 可执行文件、原生库和 16 份运行资源。重建的 PCK 里有 85 个条目，仅 Godot 场景的 4 个标识字节不同。从这一份重建包启动，7 项检查通过。
- 在 780 × 1,560 触摸布局检查高分屏、工具条、设置与多指输入，26 项通过。
- 通过应用导入界面读取包含保留模型的网页 JSON。再次加载后核对网格数组、金币、服装、当前工具和捏脸数据，并验证导入前检查点可恢复。
- 轻量包和整包在阻止外部请求的移动浏览器视口完成启动、衣柜交互和工具栏状态重载。

## 仿真一致性与耗时

分别以纯 JS 和 WebAssembly 为参照，各运行 16 组既有动作。每组包含 30 帧预热和 60 帧测量。逐帧对照接触、关节、网格与法线等校验值。两个对照组各有 1,440 帧一致。对照使用相同的数学库。不同系统的浮点函数、输入时序等仍会影响长时间轨迹。完整方法见[内核测试说明](https://github.com/ZANReping/undying/blob/native-30.20.0/native/core/README.md)。

为单独考察速度，另选六种情况各运行四次，顺序为 WebAssembly、C++、C++、WebAssembly。每次运行使用新的进程，预热 30 帧后测 120 帧。使用 Linux x86-64 上同一版 Node 22.22.2 和 V8，按测试线程的 CPU 时间统计仿真与网格更新。计时不含 GPU 绘制、屏幕合成和系统输入。共享机器的调度与编译状态会影响耗时，结果不代表实际手机帧率。

下表单位为毫秒。每列取该算法两次独立测量的平均值。

| 场景 | Wasm 平均 | C++ 平均 | Wasm 中位 | C++ 中位 | Wasm P95 | C++ P95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 多肢体接触 | 53.97 | 44.45 | 39.36 | 36.94 | 146.78 | 84.26 |
| 抬起身体 | 65.47 | 66.06 | 50.91 | 49.34 | 132.21 | 113.06 |
| 手腕位移 | 57.92 | 68.61 | 49.42 | 55.99 | 106.73 | 135.17 |
| 切割后接触 | 65.62 | 57.83 | 47.86 | 46.00 | 143.17 | 117.22 |
| 切换上衣并拖动手臂 | 178.77 | 142.56 | 79.00 | 64.17 | 861.50 | 574.81 |
| 地面接触 | 117.70 | 105.03 | 86.09 | 85.62 | 282.14 | 214.49 |

多肢体接触、切割后接触和切换上衣的平均耗时下降。手腕位移这组的 C++ 平均耗时更长，抬起身体时两者平均值相近。真实设备表现还受 GPU、驱动、温度和帧率设置影响。

场景编号和服装配置见 CSV。共用的碰撞与网格输入由项目内已有的 `tests/frame-cost.js` 提供。

## 后续功能检查

在带 C++ 绑定的 Node 环境运行项目的连续性测试，另在原网页逻辑复核异常。30.20.0 中，手动脱鞋时，若松脱中的鞋子在第一次物理步之前接触支撑面，脚底采样可能读取到尚不存在的外壳。该问题也出现在网页版本 3019.8。相关用例为 `shoe-motion`。请在[最新发行页](https://github.com/ZANReping/undying/releases/latest)查看补丁。

两项测试还需要更新输入条件。`retained-wounds` 中将手从病床下直接拉到床的另一侧时，床架会拦住移动路径。先升高到床架上方再横移，可以独立检查关节受力。`cuff-limit` 还需提供实际游戏中用于拉链选取的触控区域宽度。

## 复测方法

下载 30.20.0 源码、[reproduce.py](reproduce.py) 和 [install.cpp](install.cpp)。将后两个文件放在同一目录。在 x86-64 Linux 安装 GCC、G++ 和 Python 3.11，并解压官方 Node.js 22.22.2 的 Linux x64 归档，保留头文件。把下列两个目录换成实际路径。脚本会在源码目录中重新生成 `native/core/generated.inc`，其余编译文件仅在临时目录中使用。

~~~sh
GAME=/path/to/undying-native-30.20.0
NODE_ROOT=/path/to/node-v22.22.2-linux-x64
python3 reproduce.py "$GAME" "$NODE_ROOT" --list
python3 reproduce.py "$GAME" "$NODE_ROOT" --cases mobile-view coats postures
python3 reproduce.py "$GAME" "$NODE_ROOT" --all
python3 reproduce.py "$GAME" "$NODE_ROOT" --timings local.csv
~~~

`--all` 依次运行功能用例。出现失败时会在原网页逻辑上重复该用例，以区分移植差异和既有问题。`--timings` 输出独立的 CPU 计时文件，请选用尚不存在的文件名。两组测试运行都需要一定时间。完整的逐帧对照步骤见[源码说明](https://github.com/ZANReping/undying/blob/native-30.20.0/native/core/README.md)。
