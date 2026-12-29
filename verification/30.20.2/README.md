# 《不死实验》30.20.2 验证记录

[版本与下载](https://github.com/ZANReping/undying/releases/tag/native-30.20.2) · [对应源码](https://github.com/ZANReping/undying/tree/native-30.20.2/native) · [安装与存档说明](https://github.com/ZANReping/undying/blob/native-30.20.2/native/INSTALL.md) · [公开下载核对结果](downloads.txt)

## 安卓存档实测

本次重点验证**覆盖安装、进度迁移和系统文件选择器**。Android 系统返回的文档编号可以不带扩展名。30.20.1 在这种文档地址末尾自动添加了 `.json`，系统会拒绝写入。30.20.2 只在建议的文件名里使用扩展名，按系统原样返回的地址读写文件。

1. 在隔离的 Chromium 触屏环境中，载入带保留模型的测试进度。点按静音和折叠工具栏后，用网页 3019.9 的设置面板下载完整存档，共 1,944,622 字节。测试进度和签名私钥均未公开。
2. Android 9 x86-64 模拟器从 30.20.0 依次覆盖安装 30.20.1 和 30.20.2。30.20.1 已用系统文件选择器[导入完整网页进度](../30.20.1/android-imported.png)。升级前后应用 UID 与首次安装时间相同。[新版启动画面](upgrade.png)及[设置](settings.png)显示版本和保留的状态。
3. 打开[导出面板](pending.png)，在系统选择器中打开[测试文档位置](target.png)，创建一个内部编号没有扩展名的文件。[游戏保存结果](saved.png)和[文件内容校验](android-transfer.txt)分别检查交互与写入结果。
4. 再用系统选择器[打开已导出的文件](open.png)，查看[覆盖确认](confirm.png)。

**范围限制**　这台 Android 9 模拟器的系统下载存储服务在创建文件时出现异常。保存与回读测试用单独安装的本地文档提供器，走 Android 标准选择器和系统授权。测试提供器没有打进游戏包。若旧版生成 0 字节文件，应保留原应用，在更新后重新导出。若某一存储位置不可写，请试另一个位置。

APK 包含 ARM64 和 x86-64。已检查最低 API 24、目标 API 36、v2 与 v3 签名、16 KiB 对齐和网络权限。应用未申请联网权限。还在 QEMU 下用 [ARM64 测试程序](arm64.txt)检查计算代码和游戏逻辑。ARM64 指令测试没有运行安卓图形界面。

## 桌面与触屏

[应用检查明细](application.csv)包含多套环境下的重复检查。触屏用模拟输入，图形测试用 Mesa 软件渲染。以下各次实际运行均通过内置检查，包括运行时异常检查。Windows 版从下载包结构解压到中文路径，使用 Wine 10 运行。

| 环境 | 通过项 | 截图 |
| --- | ---: | --- |
| Windows x64，1024 × 720 | 45 | [游戏界面](win.png) |
| Linux x86-64，OpenGL 4.5 | 45 | [游戏界面](linux.png) · [设置](linux-settings.png) · [装扮](linux-wardrobe.png) |
| Linux 触屏，OpenGL ES 3.2 | 60 | [竖屏](gles.png) · [设置](gles-settings.png) · [装扮](gles-wardrobe.png) |
| Linux 横向触屏，844 × 390 | 45 | [横屏](land.png) · [设置](land-settings.png) · [装扮](land-wardrobe.png) |
| Linux 窄屏，360 × 640 | 45 | [竖屏](narrow.png) · [设置](narrow-settings.png) · [装扮](narrow-wardrobe.png) |
| Linux 两倍像素密度，390 × 780 界面 | 26 | [高分屏](hidpi.png) |
| 网页存档在 Linux 的导入、重启、重新导出与回滚 | 18 | 含保留模型和用户选项 |
| Godot 文件与对话框逻辑 | 10 | 含取消选择、过期请求和编码后文档编号 |

macOS 包已校验 Apple 芯片和 Intel 两种架构的主程序、扩展库、依赖、签名页和压缩包结构，未在 Mac 上运行。使用临时签名，未经公证。Windows 未做发布者签名，也未在实体 Windows 设备上测试。

## 通过 Linux 发行界面转存

在独立应用数据目录启动 Linux 程序。用鼠标打开设置和文件选择器，选取一个中文文件名的空文件，程序[拒绝读取](desk-empty.png)。选取有效的网页存档后，核对[确认面板](desk-confirm.png)，执行覆盖。检查[重新载入的画面](desk-after.png)和导入前的自动备份，再[保存 JSON 文件](desk-saved.png)。

[读回导出的文件](linux-transfer.txt)后确认，保留模型的 18 个类型化数组共 1,452,600 字节，与网页原档逐字节相同。首次经过 Godot 的 JSON 解析与规范化后，模型记录有 12 个浮点数出现末位舍入，最大绝对差约为 2.84 × 10⁻¹⁴。连续六次规范化后没有继续变化。导出的整个模型记录和首次规范化的副本逐字节相同。

再将 Android 导出的 1,944,732 字节文件交给同一 Linux 程序。[核对覆盖信息](desk-android-confirm.png)后[重新进入游戏](desk-android-after.png)，又[导出一份](desk-android-saved.png)并[比对模型和存档字段](android-to-linux.txt)。两次导出的文件大小可能不同，保留模型在运行期间的位置、速度和旋转随模拟更新。

该次手动操作共完成三次加载，程序退出码为 0。第二次加载后 Godot 记录了两条窗口清理消息，表示重复断开 `focus_entered` 和 `tree_exited` 信号。后续载入、文件选择和保存均正常。单独执行六轮文件对话框创建、选择、取消和释放检查时未复现。

## 代码与发行文件

从公开下载地址重新取回四个安装包及 SHA-256 清单，并将源码归档中的 913 个文件与 Git 标签逐一核对。

[与上一版逐项比较](unchanged.csv)显示，安卓包的 16 份运行数据中有 15 份字节相同，玩法脚本只改了版本显示。安卓原生库未变，存档修复位于 Godot 界面脚本。桌面版同步更新版本信息。

上一版原生计算代码和网页 3019.9 各通过 [141 组交互与物理用例](../30.20.1/continuity.csv)。[16 条固定输入轨迹](../30.20.1/parity.txt)每条对比 150 帧，所检查的状态相同。[25 套穿搭](../30.20.1/outfits.csv)每套检查 28 个姿态。30.20.2 沿用这部分代码。上述对照检查运行游戏逻辑和网格计算，未比较逐像素画面。
