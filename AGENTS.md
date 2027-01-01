# 不死实验网页版的发布约定

本项目每次完成网页版更新并验证通过后，直接更新[原站点](https://undying-zan.zanreping.chatgpt.site)，同时在 [ZANReping/undying](https://github.com/ZANReping/undying) 备份源码与发布包。保留原网址、访问范围、存档及历次标签。原生客户端的更新仍暂停。若用户本次要求仅本地修改、暂不发布或指定其他范围，遵照当次要求。

1. 检查源码、站点和远端分支的起点。递增 `index.html` 的 `data-version` 以及本次修改的脚本、样式的缓存版本号。记录变更、执行对应的回归测试，提交本次源码。后续两份产物均以这个提交为准。
2. 按 [README 的验证和备份步骤](README.md#验证和备份) 构建、测试离线包并校验本地还原。使用 `python3 tools/site_bundle.py <新建的空目录>/dist --ref HEAD` 另行生成站点静态文件。用 `--check` 核对站点副本。站点只含原有 `.openai/hosting.json` 和线上 `dist/`，不包含离线包、源码压缩包或签名文件。
3. 在 GitHub 核对远端后，将源码和新标签 `r30-<版本>` 一起快进推送。执行 `python3 tools/backup/release.py r30-<版本> dist`，核对还原结果和 `backup-r30-<版本>` 标签。沿用已有的 `main` 与 `backups`，不覆盖旧标签。
4. 使用 Sites 技能核对原项目、线上网址和访问范围。沿用该项目现有的源仓库、托管配置和主分支。用本次临时授权快进同步，回读确认远端提交，再将同一提交的归档交给 `save_site_version` 和 `deploy_site_version`。如标准同步工具缺失，本工作区的 `undying-release` 目录记录了 3019.30 起验证过的同步办法。凭据只在当次会话中使用，不存入项目、文档、命令参数或日志。
5. 核对 Sites 的发布成功结果、网址与版本，以及 GitHub 两组分支和标签。若部分成功，保留已完成的提交或版本，从缺失步骤继续，分开报告实际状态。
