# 不死实验 · 游戏文件备份

**r30-3019.35**　[工程源码](https://github.com/ZANReping/undying/tree/7202ca8b27990a8d42cc993c695619fc172da6a5) · [直接下载单文件离线版](https://github.com/ZANReping/undying/raw/backup-r30-3019.35/play/Undying.html) · [轻量包](https://github.com/ZANReping/undying/raw/backup-r30-3019.35/play/Undying-R30-lite.zip)

本分支保存可还原的全部发布文件。为避免重复保存相同的模型和素材，`blocks` 中的内容由不同版本共用。
如果只需要开发工程，请单独克隆 `main` 分支。只想玩游戏，下载上方 HTML 或轻量包即可。

## 还原

在新目录执行以下命令。需要 Git 及 Python 3.9 或更高版本，无其他依赖。

```sh
git clone --depth=1 --single-branch --branch backup-r30-3019.35 https://github.com/ZANReping/undying.git undying-backup
cd undying-backup
python3 restore.py --only dist --output ../restored
```

去掉 `--only dist` 可还原全部发布历史和原始模型。运行 `python3 restore.py` 只做完整性验证。脚本会核对 SHA-256 并拒绝覆盖不同内容的文件。
主工程可用 `git clone --single-branch --branch main https://github.com/ZANReping/undying.git` 下载。各版的完整备份使用 `backup-版本号` 标签。
个人浏览器进度及临时测试缓存不在公开备份中。
