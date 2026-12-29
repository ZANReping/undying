# 不死实验 · 原生版 30.20.0

[获取各平台文件](https://github.com/ZANReping/undying/releases/tag/native-30.20.0) · [移植源码和构建方法](https://github.com/ZANReping/undying/tree/native-30.20.0/native)

首次进入会加载角色、场景、衣物和图形管线。安装完成后游戏可离线运行。游戏不需要浏览器、Node.js 或单独安装 Godot。

## 选择设备

| 设备 | 文件 | 打开方式 |
| --- | --- | --- |
| 安卓手机或平板 | [Undying-Android.apk](https://raw.githubusercontent.com/ZANReping/undying/build-native-30.20.0/Undying-Android.apk) | 64 位 Android 7.0 及以上，ARM64 或 x86-64，支持 OpenGL ES 3.0。在系统文件管理器打开下载的 APK。 |
| Windows | [Undying-Windows.zip](https://raw.githubusercontent.com/ZANReping/undying/build-native-30.20.0/Undying-Windows.zip) | 64 位 Windows，建议 Windows 10 或更新。解压到同一文件夹，双击 `Undying.exe`。保留旁边的 PCK 和 DLL。 |
| Linux | [Undying-Linux.zip](https://raw.githubusercontent.com/ZANReping/undying/build-native-30.20.0/Undying-Linux.zip) | 64 位 x86 Linux，建议 Ubuntu 22.04 或更新。解压后执行 `./Undying.x86_64`。如果解压器丢失执行权限，先执行 `chmod +x Undying.x86_64`。 |
| Mac | [Undying-macOS.zip](https://raw.githubusercontent.com/ZANReping/undying/build-native-30.20.0/Undying-macOS.zip) | macOS 12 或更新，支持 Apple 芯片和 Intel。用系统归档实用工具解压，将「不死实验」放进「应用程序」。 |
| iPhone、iPad | [Undying-iOS-Xcode.zip](https://raw.githubusercontent.com/ZANReping/undying/build-native-30.20.0/Undying-iOS-Xcode.zip) | iOS 15 或更新的 ARM64 真机。下载的是可供开发签名的 Xcode 工程。安装步骤见下文。 |

PC 版需要支持 OpenGL 3.3 的图形驱动。Windows 版尚未做发布者签名。Mac 版使用本地临时签名，尚未公证。系统可能提示来源未知。可先核对下载文件的 SHA-256，Mac 上可以到「系统设置 → 隐私与安全性」查看该应用的打开选项。

同一签名、同一包名的安卓更新可以覆盖安装。先导出备份，卸载应用会清除本机数据。文件对应的 SHA-256 见[校验清单](SHA256SUMS.txt)。

## iPhone 和 iPad 的安装

1. 在 Mac 上解压整个目录，用当前稳定版 Xcode 打开 `Undying.xcodeproj`，保留旁边的 PCK、XCFramework 和 `Undying/bin`。
2. 选中 Undying 应用目标，在 Signing & Capabilities 中开启自动签名，选择自己的开发团队。如果团队无法注册默认标识符，将 Bundle Identifier 改成自己的唯一标识符。之后更新请沿用相同的标识符和团队。
3. 选择已连接并允许开发的真机，按 Run。项目使用 ARM64 设备库，无法在 iOS 模拟器上运行。开发签名有效期取决于所用账户。
4. 分发需要自己的 Apple 签名与授权。在 Product → Archive 归档后，由 Xcode Organizer 选择分发方式。

## 迁移原有进度

1. 在原先游玩的浏览器和地址中打开更新至 3019.8 的网页版，进入「设置 → 导出完整存档 → 下载 JSON 文件」。等页面提示所有关联记录都已打包。如有缺失提示，请保留原始网页数据。
2. 在原生应用中打开「设置 → 导入存档」，选择 JSON 文件。小型存档也可用剪贴板转移。确认预览中的金币、电量与记录，再选择「确认覆盖并重新载入」。
3. 确认进度无误后，可用「导出存档」保存新的本地副本。应用会在覆盖前保留上一份进度，若导入后加载失败，启动页提供回退。
4. iPhone 和 iPad 先打开游戏一次，再用系统「文件」应用，在「我的 iPhone」或「我的 iPad」下找到游戏目录中的「存档交换」。把 JSON 复制进去即可导入，导出的副本也在同一目录。卸载前先把副本另存到其他位置。
5. 导入支持最大 32 MiB 的单个文件。大于 480 KiB 的文件建议走系统文件选择器。网页与原生应用各自保存数据，切换设备时需要手动转移。

## 画面和操作

- 手指或鼠标都能操作。用双指控制缩放和角度，电脑上 F11 切换全屏，Esc 关闭面板。安卓返回键优先关闭弹窗或取消拖动。
- 在「设置 → 画面与性能」选择画质与帧率。想延长续航时选择轻量和省电 30，高分屏优先选择高清。实际帧率取决于图形硬件和场景负载。
- 游戏内的「设置 → 开源许可与素材」包含引擎、脚本运行库、字体、模型参考和音效的授权信息。

## 本次构建

[原生项目源码](https://github.com/ZANReping/undying/tree/ed5b84c15343352a20b0ec5722b909786c0f064c/native)与[网页存档说明](https://github.com/ZANReping/undying/blob/r30-3019.8/README.md)均可随版本查阅。五份文件供离线使用。目前已用 Linux、Wine 和 Android x86-64 模拟器运行验证。Apple 平台已检查归档和工程文件，尚未在实机上运行。
