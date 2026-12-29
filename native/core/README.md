# 原生网格与接触求解器

`native/tools/build.py` 在编译前执行 `python3 native/core/generate.py`。生成器读取 `tools/mesh-kernels.c`、`tools/mesh-coat.c` 和 `tools/mesh-simd.c`，生成仅供本地编译的 `generated.inc`。每个内核在 C++ 中直接调用。部署包无需 C 编译器、浏览器或 Wasm 模块。

- 宿主在创建 V8 上下文后调用 `install_solver(isolate, context)`。先加载 `bundle.build(root)`，再加载经 `bundle.transform(name, source)` 处理的游戏代码。
- 每个角色拥有独立的 38 MiB 缓冲区。外套按需申请 2 MiB。沿用源程序的字节偏移和超限降级行为。V8 管理内存生命周期，回调期间保留底层存储。
- `View<T>` 创建时检查缓冲区起点和对齐，并记录完整元素的剩余个数。偏移零代表缺省参数。移动视图前先检查元素个数，读取间接索引时仍逐次检查边界。
- `linear.py` 将连续范围检查放到循环入口。衣片拟合会单独验证间接访问的三个坐标是否全部在范围内。拾取包围盒在 ARM64 使用 NEON，在 x86-64 使用 SSE2。布料和接触约束保留更新顺序。
- `contacts.inc` 处理批量胶囊体接触。内壁采样、特殊腿部反射及小批次保留原程序路径。`surfaces.inc` 处理膝部褶皱和辅助网格法线。`mattress.inc` 在每批首次查询时获取床单顶点。移除床铺或替换采样器时使用原回调。
- `fabric.inc` 处理衣片插值、承托和扫描衣物受力。`shoulders.inc` 处理近端上臂与躯干之间的过渡，切口和弯曲关节沿用逐点路径。`hair.inc` 批量更新发束、法线和头皮遮蔽。
- `shadow.inc` 将角色的支撑点投到床单上，合并其他物品的阴影后，在 C++ 中做横纵两次滤波。遮挡没有变化时跳过滤波与贴图上传。
- 固定版本的 V8 12.4.254.21 静态库提供与 JS Math 相同的 fdlibm 函数。其他发行包若缺少这些符号，可定义 `SOLVER_MATH_CALLBACKS` 改用宿主 Math。禁止启用 fast-math 或浮点乘加收缩。求解器使用 C++ 异常处理边界错误，所有异常在 V8 入口内捕获。

## Linux 对照测试

在游戏根目录运行以下命令。`V8_ROOT` 指向包含 `include` 和 `linux.x86_64.release` 的 SDK 目录。

```sh
python3 native/core/generate.py
g++ -std=c++17 -O3 -DV8_COMPRESS_POINTERS -fno-rtti -fexceptions \
  -fno-strict-aliasing -fwrapv -ffp-contract=off -fno-math-errno \
  -I"$V8_ROOT/include" native/core/solver.cpp native/core/tests/runner.cpp \
  "$V8_ROOT/linux.x86_64.release/libv8_monolith.a" -ldl -pthread -o /tmp/solver-test
python3 native/core/tests/compare.py /tmp/solver-test
python3 native/core/tests/compare.py /tmp/solver-test --case mesh-safety
python3 native/core/tests/compare.py /tmp/solver-test --case all --frames 60
```

`compare.py` 提取原 `tests/continuity.cjs` 的角色初始化和 `tests/frame-cost.js` 的固定输入。默认在同一版 V8 上分别运行纯 JS 和原生内核。每个场景比较 30 帧预热和指定数量的测量帧，包括接触、骨架、顶点、法线、三角形索引、足部压力、枕头及指甲网格。测试外壳用 64 位 FNV-1a 记录逐帧校验值。测试替代图形设备并跳过绘制，因此输出耗时只反映模拟与网格更新，不代表设备帧率。

### 和网页的 WebAssembly 加速版对照

发行用的 V8 静态库没有启用 WebAssembly。要做逐帧对照，可以在 Linux 上用 Node.js 22.22.2 的官方 x64 二进制包和配套头文件构建以下测试模块。`NODE_ROOT` 是含 `bin/node` 和 `include/node` 的解压目录。游戏安装包不需要 Node.js。

```sh
export NODE="$NODE_ROOT/bin/node"
python3 native/core/generate.py
g++ -std=c++17 -O3 -fPIC -shared -DUNDYING_NODE_TEST -fno-rtti -fexceptions \
  -fno-strict-aliasing -fwrapv -ffp-contract=off -fno-math-errno \
  -I"$NODE_ROOT/include/node" native/core/solver.cpp native/core/tests/runner.cpp \
  -o /tmp/undying-compare.node
python3 native/core/tests/compare.py /tmp/undying-compare.node --reference wasm --case all --frames 60
```

两次运行分别在同一个 Node 版本上载入原有的 WebAssembly 内核和移植后的 C++ 内核。这个测试不依赖浏览器，也不改写游戏的三角函数。即便 V8 的版本号相同，不同发行版的正弦和余弦实现仍可能不同。碰撞迭代会累积微小差异，因此只在相同的运行环境内做逐位比较。每帧校验完成后再记录对照结果。时间取自测试线程的 CPU 时钟，采样区间不含顶点校验、画面绘制和显示等待。

### 交互回归

用上面生成的 Node 模块跑仓库的操作用例。每个用例都会启动独立进程，原生路径在导出时使用的同一套源码转换后加载 C++ 绑定，校验确实创建了原生网格池。浏览器和渲染接口由用例模拟。实际窗口和触摸另用导出包检查。

```sh
python3 native/core/tests/continuity.py --list
python3 native/core/tests/continuity.py /tmp/undying-compare.node --pair \
  --case shoe-motion --case lid-tape --output /tmp/undying-interaction-results
```

省略 `--case` 会跑全部功能用例，不包含独立的成本和性能用例。去掉 `--pair` 只检查原生计算路径。输出目录应为新目录，其中保存各用例的日志和 `results.csv`。运行全套需要较长时间，建议和模拟器、并行编译错开。

## 已执行的验证

原始网格代码提供 28 个导出入口，含同名的标量和 SIMD 包围盒入口。手部另有 `poseDigits` 和 `posePalm` 两个批处理。掌心共用接触探针的插值、压力和掌骨矩阵。暂存区复用已有的三角形传输缓冲区。手部出现切口时保留原有掌心逐点路径。

Linux x86-64 的 V8 12.4.254.21 运行了以下测试。所列数量来自独立测试输入。

| 对照项目 | 覆盖范围 | 结果 |
|---|---|---|
| 内存与回调 | 不同角色、脏标记、负零、偏移溢出、重入、JS 异常传递 | 通过 |
| 胶囊体 | 4,096 组，每组检查最近点和分层接触，包括退化段和并列结果 | 8,192 次逐字段相同 |
| 膝部及辅助法线 | 8,192 个测试点，16 位与 32 位三角形索引 | 坐标、法线逐项相同 |
| 床单投影 | 两批各 4,096 个点，批间修改网格 | 8,192 个点一致，每批一次 JS 查询 |
| 手部 | 左右掌心各 4,096 个点，指骨 4,096 个点 | 坐标逐项相同 |
| 衣片位移 | 两种支撑状态，包含被恢复的衣片 | 16,384 个点一致 |
| 扫描衣物 | 两种裙摆状态、左右压力、四种朝向 | 32,768 个点的位置与法线一致 |
| 肩膀与上臂 | 两侧共 4,096 个点、六组旋转和衣袖偏移、切口降级 | 24,576 个点的位置与法线一致 |
| 发束 | 跟随旋转、发束法线和遮蔽 | 4,096 个样本一致 |
| 接触阴影 | 床面、枕头压缩、移动道具、遮挡消失和重复帧 | 12 张图共 408,576 个像素一致 |
| 换装压力测试 | 原 `mesh-safety.js` 检查几何、法线、拾取范围、换装及超出池容量时的降级 | 通过，池峰值 39,683,464 字节 |

不同阶段运行了独立的无图形轨迹对照。每条轨迹的匹配帧数包含 30 帧预热。

| 测试阶段 | CASE | LOOK | 校验结果 |
|---|---|---|---|
| 原始 28 个入口完成移植后 | stack、split、lift、wrist、ties、pinch、floor | sailor | 各 90 帧相同 |
| 同上 | stack、split、lift | gym | 各 90 帧相同 |
| 同上 | lift | classic | 90 帧相同 |
| 同上 | stack、wrist | tee.denim.none.none | 各 90 帧相同 |
| 同上 | sleeves | storm.gym.none.none | 90 帧相同 |
| 增加胶囊体批处理后 | stack | sailor、gym、tee.denim.none.none | 各 54 帧相同 |
| 增加床单采样后 | ties | sailor | 90 帧相同 |
| 增加手部批处理后 | wrist | sailor、tee.denim.none.none | 各 60 帧相同 |
| 头部图表步长补零后 | crown | sailor、gym | 各 90 帧相同 |

头部图表没有单独的包围网格。原 WebAssembly 对省略的步长执行整数转换，结果为零。原生脚本在调用接触内核时显式传入零。

在 30.20.0 的发布源码上，全量重跑了 `tests/mesh-equivalence.py` 列出的 16 种场景与服装组合。C++ 与纯 JS、C++ 与 WebAssembly 各做一次独立对照。每组 30 帧预热和 60 帧正式测量均纳入逐帧比对。两次对照分别通过了 1,440 帧。测试采用模拟渲染接口，未测量真机帧率。六组另外计时的动作中，手腕位移的平均耗时比 WebAssembly 高，抬起身体时两者接近。各项数据与复测脚本收录在[原生版验证记录](https://github.com/ZANReping/undying/tree/native-builds/verification/30.20.0)。

以下五项使用相同的单线程 CPU 时钟，表中记录各阶段与纯 JS 的单次测量。平均耗时不含预热、渲染器和校验值计算。

| 测试阶段与轨迹 | 计时帧 | 接触次数（双方相同） | 纯 JS 平均 ms | 原生平均 ms | 纯 JS 中位 ms | 原生中位 ms |
|---|---:|---:|---:|---:|---:|---:|
| 床单采样，ties / sailor | 60 | 2,397 | 199.99 | 106.39 | 149.33 | 85.19 |
| 手部批处理，wrist / sailor | 30 | 925 | 104.23 | 178.77 | 91.48 | 98.30 |
| 手部批处理，wrist / tee.denim.none.none | 30 | 2,543 | 124.75 | 104.28 | 88.67 | 85.57 |
| 头部接触，crown / sailor | 60 | 968 | 76.78 | 50.63 | 62.71 | 38.19 |
| 头部接触，crown / gym | 60 | 1,523 | 87.60 | 88.32 | 66.53 | 63.83 |

在这个共享 Linux 环境中，sailor 服装的腕部场景原生平均耗时和中位数都较高。腕部第二组和头部测试调低了任务优先级并限制了 CPU 亲和性。不同运行的 JIT 编译和并发负载会影响耗时，不能据此声称所有场景均有提速。Android NDK arm64 已通过 C++17 严格语法检查。移动设备上的帧率、热量和长期内存表现仍需实机测量。
