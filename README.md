# 不死实验 · 原生版 30.20.5

[获取各平台文件](https://github.com/ZANReping/undying/releases/tag/native-30.20.5) · [移植源码和构建方法](https://github.com/ZANReping/undying/tree/native-30.20.5/native)

首次进入会加载角色、场景、衣物和图形管线。安装完成后游戏可离线运行。游戏不需要浏览器、Node.js 或单独安装 Godot。

安卓松手落地时会限制积压的物理补算，落稳后允许复用姿态。性能面板新增「步/帧」。过载时可能暂时放慢动作。建议安装前导出存档备份。

安卓可从旧版直接覆盖安装。建议从「设置 → 画面与性能 → 均衡」开始测试。绘制持续过载时会暂时关闭多重采样，轮廓可能出现轻微锯齿。持续流畅后再开启。高清保留原采样设置。

## 选择设备

| 设备 | 文件 | 打开方式 |
| --- | --- | --- |
| 安卓手机或平板 | [Undying-Android.apk](https://raw.githubusercontent.com/ZANReping/undying/build-native-30.20.5/Undying-Android.apk) | 64 位 Android 7.0 及以上，ARM64 或 x86-64，支持 OpenGL ES 3.0。在系统文件管理器打开下载的 APK。 |
| Windows | [Undying-Windows.zip](https://raw.githubusercontent.com/ZANReping/undying/build-native-30.20.5/Undying-Windows.zip) | 64 位 Windows，建议 Windows 10 或更新。解压到同一文件夹，双击 `Undying.exe`。保留旁边的 PCK 和 DLL。 |
| Linux | [Undying-Linux.zip](https://raw.githubusercontent.com/ZANReping/undying/build-native-30.20.5/Undying-Linux.zip) | 64 位 x86 Linux，建议 Ubuntu 22.04 或更新。解压后执行 `./Undying.x86_64`。如果解压器丢失执行权限，先执行 `chmod +x Undying.x86_64`。 |
| Mac | [Undying-macOS.zip](https://raw.githubusercontent.com/ZANReping/undying/build-native-30.20.5/Undying-macOS.zip) | macOS 12 或更新，支持 Apple 芯片和 Intel。用系统归档实用工具解压，将「不死实验」放进「应用程序」。 |

PC 版需要支持 OpenGL 3.3 的图形驱动。Windows 版尚未做发布者签名。Mac 版使用本地临时签名，尚未公证。系统可能提示来源未知。可先核对下载文件的 SHA-256，Mac 上可以到「系统设置 → 隐私与安全性」查看该应用的打开选项。

同一签名、同一包名的安卓更新可以覆盖安装。先导出备份，卸载应用会清除本机数据。文件对应的 SHA-256 见发布页的 `SHA256SUMS.txt`。

## 迁移原有进度

1. 用原先游玩的浏览器打开原网址，确认网页版本为 3019.8 或更高，进入「设置 → 导出完整存档 → 下载 JSON 文件」。等页面提示所有关联记录都已打包。如有缺失提示，请保留原始网页数据。
2. 在原生应用中打开「设置 → 导入存档」，选择 JSON 文件。小型存档也可用剪贴板转移。确认预览中的金币、电量与记录，再选择「确认覆盖并重新载入」。
3. 确认进度无误后，可用「导出存档」保存新的本地副本。应用会在覆盖前保留上一份进度，若导入后加载失败，启动页提供回退。
4. 导入支持最大 32 MiB 的单个文件。大于 480 KiB 的文件建议走系统文件选择器。网页与原生应用各自保存数据，切换设备时需要手动转移。

## 画面和操作

- 手指或鼠标都能操作。用双指控制缩放和角度，电脑上 F11 切换全屏，Esc 关闭面板。安卓返回键优先关闭弹窗或取消拖动。
- 在「设置 → 画面与性能」选择画质与帧率。想延长续航时选择轻量和省电 30，高分屏优先选择高清。实际帧率取决于图形硬件和场景负载。
- 游戏内的「设置 → 开源许可与素材」包含引擎、脚本运行库、字体、模型参考和音效的授权信息。

## 构建与记录

[核对文件 SHA-256](https://raw.githubusercontent.com/ZANReping/undying/build-native-30.20.5/SHA256SUMS.txt) · [源码 ZIP](https://codeload.github.com/ZANReping/undying/zip/refs/tags/native-30.20.5) · [验证记录](https://github.com/ZANReping/undying/tree/native-builds/verification/30.20.5)
