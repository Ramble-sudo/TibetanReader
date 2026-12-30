# TibetanReader · 藏汉逐句自测

把藏汉对照典籍做成**可离线安装的单本 PWA**：先显藏文，点击揭晓汉译，配整句藏语发音；支持收藏、自评、字号调节、句号跳转、藏汉双向搜索。

线上书架由 `gh_publish/` 作为 GitHub Pages 源仓库发布；本目录是**构建与数据工作区**，本身不是 git 仓库。

## 目录结构

| 路径 | 作用 |
| --- | --- |
| `works/<id>/` | 作品源数据：`data.json`（卡片）+ `config.json`（标题/副标题/描述/主题色/key）；部分作品另有多译版本 `data_mt.json`、`config_mt.json` 等 |
| `shell/` | 统一 PWA 静态壳：`index.html`、图标、安装说明 |
| `publish/<id>/` | 构建产物（本地预览版）：简繁两份 `app_data_*.js`、`config.js`、`manifest.json`、`sw.js`、`audio/` |
| `gh_publish/` | 上线目录（git 仓库）：由 `refresh_all.py` 从 `publish/` 同步，另含书架 `index.html` |
| `audio_pool/` | 全局音频池：按规范化藏文 hash 命名的 `.opus` + `index.json` 与分片索引 `.idx_*.json`，跨作品复用 |
| `pipeline/` | 构建、校验、同步、书架、音频池、监督器等脚本 |
| `sources/` | 外部抓取的藏文原文语料（含 ACIP/EWTS/Unicode 版本） |
| `docs/` | 项目文档（本目录） |
| `books_plan.json` / `books_summary.json` | 早期书目规划与卡片数汇总 |

## 快速上手

```bash
# 单本：构建 + 校验 + 刷新书架
bash pipeline/run.sh b29

# 查看某本还缺多少发音
python3 pipeline/build.py b29 --prepare

# 上线前门禁
python3 pipeline/validate.py b29

# 刷新指定作品并同步到 gh_publish/
python3 pipeline/refresh_all.py b29
python3 pipeline/bookshelf.py
```

完整操作说明见 [docs/OPERATIONS.md](docs/OPERATIONS.md)。

## 文档索引

| 文档 | 内容 |
| --- | --- |
| [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) | 需求台账：需求增删改历史、状态与验收标准 |
| [docs/CHANGELOG.md](docs/CHANGELOG.md) | 变更日志：按时间倒序的实际变更与对应提交 |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 架构与数据流、音频 hash 规则、关键设计决策 |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | 操作手册：合成、构建、校验、同步、发布、常见故障 |
| [docs/WORKS.md](docs/WORKS.md) | 作品清单、语料来源与藏汉逐句对齐方法 |
| [docs/QUALITY.md](docs/QUALITY.md) | 藏文质量治理与校验口径 |
| [docs/FEATURES.md](docs/FEATURES.md) | 软件功能需求规格（FR-xx）、数据契约与已知限制 |
| [docs/HANDOVER.md](docs/HANDOVER.md) | 项目交接文档：资产地图、环境、关键约束、SOP、技术债 |

## 约定速记

- `audio_hash(tib) = sha1(norm_tib(tib))[:16]`，`norm_tib` 去掉空白与 `།༎༔༑༖༌་`；**藏文标点写法一旦定稿不得再改**，否则音频指纹变化。
- 音频索引 `audio/index.json` 只对「`tib` 非空且 hash 在池中」的卡片按 `id` 建项。
- 无藏文卡片（科判、页码注、附錄、译者按语）留空 `tib=""`，不出音频索引。
- 发布前必须 `validate.py` 全 PASS；发布内容与提交信息不得含密钥、凭证等敏感信息。
