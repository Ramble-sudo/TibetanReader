# 项目交接文档（Handover）

面向将来接手维护的本文件，力求让新团队**不看对话历史也能独立运行、修改、发布**。所有操作细节见 [OPERATIONS.md](OPERATIONS.md)，需求与变更见 [REQUIREMENTS.md](REQUIREMENTS.md) / [CHANGELOG.md](CHANGELOG.md)。

## 1. 项目概况

- **项目名称**：TibetanReader · 藏汉对照逐句自测（单本 PWA 书架）
- **目标**：将藏汉对照典籍制作成可离线安装的单本 Web App，先显藏文、点击揭晓汉译，配整句藏语发音与自测学习功能。
- **线上地址**：`https://ramble-sudo.github.io/TibetanReader/`（`index.html` 为书架，各作品在其子目录，如 `b27/index.html`）
- **发布机制**：`gh_publish/` 是 GitHub 仓库 `Ramble-sudo/TibetanReader` 的工作副本，`main` 分支推送后由 GitHub Pages 自动发布。
- **现状（2026-12-31）**：42 部规划书目中 36 部已上线（另有 4 个历史/特殊目录 `juedu`、`lamrim`、`realname`、`collection`）；书架列出 39 个入口。b27、b32 已补齐藏文原文与发音。

## 2. 目录与资产地图

| 路径 | 角色 | 是否纳入 git |
| --- | --- | --- |
| `tibetan-reader/works/<id>/` | 作品源数据（卡片 `data.json` + 配置 `config.json`，多译另存 `data_mt.json` 等） | 否（工作区） |
| `tibetan-reader/shell/` | 统一 PWA 内核与图标、安装说明 | 否（工作区） |
| `tibetan-reader/audio_pool/` | 全局音频池（约 2.7 万 OPUS + `index.json` + `.idx_*.json`） | 否（工作区，体积大） |
| `tibetan-reader/sources/` | 外部抓取得来的藏文原文（ACIP / EWTS / Unicode / DNZ） | 否（工作区） |
| `tibetan-reader/publish/<id>/` | 本地构建产物 | 否（工作区） |
| `tibetan-reader/gh_publish/` | **上线目录，唯一 git 仓库**，含全部作品构建产物与书架 | 是 |
| `tibetan-reader/pipeline/` | 构建/校验/同步/书架/音频池/监督器脚本 | 否（工作区） |
| `tibetan-reader/tools/` | 收尾工具（如 `rebuild_pool_index.py`） | 否（工作区） |
| `tibetan-reader/docs/` + `README.md` | 项目文档 | 否（工作区） |

> 重要：工作区与发布仓库是**两个层次**。改 `works/` 后必须经 `build.py` → `refresh_all.py` 同步到 `gh_publish/`，再在 `gh_publish/` 内提交推送才会上线。仅修改工作区不会改变线上内容。

## 3. 环境与依赖

| 组件 | 说明 |
| --- | --- |
| Python 3 | 构建/校验/同步脚本用系统 `python3`；藏语 TTS 用独立虚拟环境（含 `torch`、`transformers`、`soundfile`） |
| TTS 模型 | `facebook/mms-tts-bod`，离线缓存在本机模型目录；需设置 `HF_HUB_OFFLINE=1`、`TRANSFORMERS_OFFLINE=1`、`HF_HOME=<本地模型缓存>` |
| 外部命令 | `ffmpeg`、`ffprobe`、`opencc`（`-c s2t`）、`git` |
| 推送凭据 | 用户本机 `~/.ssh/config` 中 `github.com` 对应的专用部署密钥。**密钥只保留在本机 SSH 配置中，禁止写入项目文件、文档或提交信息。** |
| 构建源 PDF | 早期从用户本地「藏汉」PDF 目录批量解析；`books_plan.json` 记录了书目与源文件名 |

接手后第一步：确认 `python3 pipeline/validate.py b29` 能 PASS、确认 `gh_publish/` 的 `git remote -v` 指向目标仓库、确认能 `git ls-remote origin HEAD`（必要时按本机 SSH 配置设置 `GIT_SSH_COMMAND`）。

## 4. 不可破坏的关键约束

1. **音频指纹**：`audio_hash(tib)=sha1(norm_tib(tib))[:16]`，`norm_tib` 去掉空白与 `།༎༔༑༖༌་`。藏文正文一字改动即改变指纹，必须重合成对应句、重建索引并重新构建；标点写法不影响指纹。
2. **藏文简繁一致**：`write_app_data` 对繁体数据强制还原 `tib` 为简体版原值，并有断言；禁止绕过。
3. **空藏文卡片**：科判、页码注、附錄、译者按语留 `tib=""`，不要求音频索引；`validate.py:needs_audio()` 仅对含藏文字母的卡片要求索引。
4. **音频池分片索引**：`load_pool()` 内存合并 `index.json` 与 `.idx_*.json`；大批量合成后须运行 `tools/rebuild_pool_index.py` 清理 `null` 条目。
5. **构建门禁**：发布前 `validate.py` 必须全 PASS；`refresh_all.py` 内部使用 `--allow-missing`，不能替代校验。
6. **多译映射**：`refresh_all.py:SPECIAL` 集中维护多译作品的数据/配置文件名；新增多译作品须登记于此。
7. **秘籍与隐私**：学习记录在用户浏览器本地；提交前核对 `git status` 与 diff，禁止泄露密钥、令牌、账号凭证、私人路径。

## 5. 标准作业流程（SOP）

### 5.1 新增一部作品

1. 准备藏汉逐句数据，写 `works/<新id>/data.json` 与 `config.json`（`key` 须唯一）。
2. `python3 pipeline/build.py <id> --prepare --todo .todo_tmp.json` 生成待合成清单。
3. 用 `pool.py synth`（或 `synth_supervisor.py`）按分片合成缺失 OPUS；跑 `tools/rebuild_pool_index.py --todo .todo_tmp.json`。
4. `bash pipeline/run.sh <id>`（build + validate + bookshelf）。
5. `python3 pipeline/refresh_all.py <id>` 同步到 `gh_publish/`；在 `gh_publish/` 提交推送并验证 Pages。
6. 同步更新 `docs/WORKS.md` 书目表、`docs/CHANGELOG.md`、`docs/REQUIREMENTS.md`。

### 5.2 修正藏文/汉译内容

1. 修改 `works/<id>/data.json`；若改了含藏文字母的正文，重跑 `--prepare` 找出新 hash 并合成音频。
2. 走 5.1 第 4–6 步。注意 SW 缓存名随音频 hash 集合变化，改动会自然触发缓存更新。

### 5.3 大批量音频合成

1. 合并待补清单到 `audio_pool/.todo_all.json`（去重、剔除空文本）。
2. `SUP_N=4 SUP_THREADS=2 python3 pipeline/synth_supervisor.py`：分片并行、子进程退出自动重启、以磁盘 opus 判完成；机器重启后直接重跑即可跳过已完成句。
3. 结束后跑 `tools/rebuild_pool_index.py --todo .todo_all.json` 重建干净索引并核对 `.failed.json`。

### 5.4 发布与回滚

- 发布：`refresh_all.py <ids>` → `bookshelf.py` → 在 `gh_publish/` 检查 diff 与敏感信息 → `git add -A && git commit` → 用专用密钥 `git push -u origin main` → 用 `pipeline/push_gh.sh` 思路检查 Pages HTTP 状态与关键文件大小（注意 CDN 生效可能有延迟）。
- 回滚：在 `gh_publish/` 用 `git revert <commit>` 或回退到上一个已知良好提交后推送；切勿在工作区手工改线上产物。

## 6. 已知技术债与后续建议

| 项 | 说明 |
| --- | --- |
| 空藏文卡片占位文案 | 内核对 `tib=""` 显示「藏文原文待补 · 仅汉译逐句版」，对科判/页码注不精确；改文案需同步处理 SW 缓存版本 |
| SW 缓存指纹不含内核文件 | 修改 `shell/index.html` 不会自动更新缓存名，需手动提升版本或提示强制刷新 |
| 学习记录无导入 | 仅支持导出 JSON，暂无导入恢复 |
| `books_summary.json` 过期 | 卡片数与现状不符（如 b32 记 103，实际 190），以 `works/<id>/data.json` 为准 |
| 未上线 6 部 | `b05/b16/b30/b34/b40/b42` 卡片数为 0；如需上线需先完成藏汉解析与校对 |
| 源数据不在版本库 | `works/`、`audio_pool/`、`sources/` 仅在工作区，迁移时需整体拷贝并对齐 `gh_publish/` |

## 7. 文档索引与维护约定

| 文档 | 用途 |
| --- | --- |
| `README.md` | 概览、目录结构、快速上手 |
| `docs/REQUIREMENTS.md` | 需求台账、需求增删改历史、验收清单 |
| `docs/CHANGELOG.md` | 按时间倒序的变更日志与提交号 |
| `docs/FEATURES.md` | 软件功能需求规格（FR-xx）、数据契约、已知限制 |
| `docs/ARCHITECTURE.md` | 架构、数据流、音频 hash、关键设计决策 |
| `docs/OPERATIONS.md` | 操作手册、命令速查、常见故障、发布前检查 |
| `docs/WORKS.md` | 书目清单、语料来源、逐句对齐方法 |
| `docs/QUALITY.md` | 藏文质量治理、校验口径、对齐验收 |
| `docs/HANDOVER.md` | 本文件，项目交接 |

维护约定：需求变化先登记 `REQUIREMENTS.md`；实现落地后补 `CHANGELOG.md`；涉及结构/口径的改动同步 `ARCHITECTURE.md` 与 `OPERATIONS.md`；每次发布后回填提交号并勾选验收清单。
