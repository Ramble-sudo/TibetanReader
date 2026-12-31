# 架构与数据流

## 1. 分层

```
sources/            外部藏文原文（ACIP / EWTS / Unicode / DNZ）
   ↓ 逐句对齐（人工 + DP），一次性写入
works/<id>/         data.json（卡片） + config.json（元信息）
   ↓ build.py
audio_pool/   ←→   全局 OPUS 池（按藏文内容 hash，跨作品复用）
   ↓ 硬链接
publish/<id>/       本地构建产物（简繁数据、config.js、manifest、sw.js、audio/）
   ↓ refresh_all.py 同步（硬链接 / 拷贝 + 清理旧音频）
gh_publish/<id>/    GitHub Pages 源仓库 + 书架 index.html
```

## 2. 数据模型

`works/<id>/data.json`：

```json
{"cards": [{"id": 1, "tib": "ན་མོ་གུ་རུ་...", "zh": "敬礼上师妙音...", "pid": 0, "v": "all", "page": 0}],
 "refs": {}, "works": [{"id": "all", "name": "全册"}]}
```

- `id`：卡片序号，决定音频索引的键；`pid`/`v` 供句号跳转与多译分组；`page` 供页码引用。
- `tib` 允许为空：科判、页码注、附錄、译者按语等无对应藏文的卡片留 `""`，**不建音频索引**。
- 多译作品另有 `data_mt.json` / `config_mt.json` 等，`refresh_all.py` 的 `SPECIAL` 表负责把作品映射到实际数据/配置文件。

`works/<id>/config.json` 关键字段：`key`（缓存名前缀）、`title`/`subtitle`/`desc`、`theme`、`sharecode`。

## 3. 音频指纹与池

```python
norm_tib(s) = re.sub(r"[\s།༎༔༑༖༌་]", "", s)
audio_hash(tib) = sha1(norm_tib(tib).encode()).hexdigest()[:16]
```

- 池内文件：`audio_pool/<hash>.opus`；全局索引 `audio_pool/index.json` 记录 `file/dur_ms/chars/tib`。
- 分片索引 `.idx_*.json` 由 `pool.py synth` 写出（默认每 50 条落盘一次），`build.py:load_pool()` 在**内存中合并** `index.json` 与所有 `.idx_*.json`，不改写受保护的 `index.json`。
- `load_pool()` 对分片里 `ent=null` 的条目按磁盘文件补登，但 `chars/tib` 取自 `.todo_v24.json`，因此大批量合成后必须用 `tools/rebuild_pool_index.py` 重建一份干净索引（见 [OPERATIONS.md](OPERATIONS.md)）。
- **标点写法即指纹的一部分**：不同 shad（`།` / `། །` / `༎`）写法会被 `norm_tib` 统一去掉，但藏文字母序列一变 hash 就变。逐句对齐定稿后不得再改藏文正文。

## 4. 构建管线

| 脚本 | 职责 |
| --- | --- |
| `pipeline/common.py` | `audio_hash` / `norm_tib` / `to_opus` / `dur_ms`；写简繁 `app_data_*.js`（opencc s2t，藏文字段强制还原简体版原值）；生成 `config.js`、`manifest.json`、`sw.js` |
| `pipeline/build.py` | `--prepare` 生成待合成清单；正式构建时拷静态壳、写数据/配置/manifest/sw、按卡片 `id` 生成 `audio/index.json`、硬链接所需 OPUS、清理旧音频；无 `--allow-missing` 时池内缺句直接退出 |
| `pipeline/pool.py` | `import` / `synth`（按 `int(h,16)%n` 分片，单进程内 MMS 藏语 TTS）/ `merge` / `stats` |
| `pipeline/synth_supervisor.py` | 长任务监督器：分片子进程异常退出自动重启，以磁盘 opus 判完成 |
| `pipeline/validate.py` | 上线门禁（见 [QUALITY.md](QUALITY.md)） |
| `pipeline/refresh_all.py` | 检测哪些作品有新音频 → `build.py --allow-missing` → 同步到 `gh_publish/` 并清理旧 OPUS |
| `pipeline/bookshelf.py` | 遍历 `works/*/config.json` 生成 `publish/index.html` 书架 |
| `pipeline/run.sh` | 单本 build + validate + bookshelf 的一键入口 |
| `tools/rebuild_pool_index.py` | 合成收尾：按清单扫描磁盘 OPUS，重建干净分片索引并报告缺失/失败 |

`sw.js` 缓存名 = `key` 的 slug + 内容指纹（`cards` 数、所需 hash 集合、key 的 sha1 前 10 位、`shell/index.html` 的 sha1 前 12 位），数据或内核变化即触发新缓存，避免离线缓存串号并保障前端升级生效。

## 4b. 软件内核

前端功能全部在 `shell/index.html`（纯前端、无后端），以 `config.js` + 简繁 `app_data_*.js` + `audio/index.json` 驱动；加载时 `buildUnits()` 把相邻同藏文卡片归并为段落单元（FR-17），`S.order` 按单元导航，逐句自评/收藏/搜索仍按原卡片 `id`。功能需求规格（FR-01～FR-17）、数据契约与已知限制见 [FEATURES.md](FEATURES.md)。

## 5. 关键设计决策（ADR 摘要）

| 决策 | 理由 | 影响/注意 |
| --- | --- | --- |
| OPUS 按**藏文内容 hash** 命名，而非卡片 id | 跨作品、跨版本复用同一句发音，池容量不随卡片数膨胀 | 改藏文正文必须重合成；`audio/index.json` 用 `id → hash文件名` 解耦 |
| 简繁转换只作用于汉译，藏文强制还原 | opencc 会动藏文里的汉字标注，且藏文无简繁 | `write_app_data` 有断言保证简繁藏文一致 |
| 允许 `tib=""` 的卡片存在 | b27/b32 存在科判、页码注、附錄、译者按语等纯汉译卡片 | `validate.py` 用 `needs_audio()`（含藏文字母/数字/元音附标，排除 `༄༅།།` 装饰符）判定是否要求索引；`prepare_todo` 显式跳过空 `tib`（空串 hash 非空，否则会混入待合成清单） |
| 长句按呈现层聚合而非改写 `tib` | b27 原典有 146 个 200+ 字无 `།` 长段，自动规则切分不可靠 | `shell/index.html` `buildUnits()`/`renderGroup()` 归并相邻同藏文卡片；不动 `tib` 与音频 hash，零重合成 |
| 分片索引内存合并、不写 `index.json` | 多进程并发写全局索引会相互覆盖 | 收尾需重建干净索引；`pool.py merge` 可合并并清理分片 |
| `--allow-missing` 仅用于 `refresh_all.py` | 全站刷新时个别作品可能仍有缺句，不应阻塞其它作品 | 发布前仍须 `validate.py` 全 PASS |
| 多译版本用独立文件而非字段开关 | 卡片结构与逐句 UI 对齐，避免主流程分叉 | `SPECIAL` 表集中维护映射 |
| b32 去掉 `SPECIAL` 特殊路径（本轮） | 藏文补齐后不再有「仅汉译版」 | 默认走 `data.json` / `config.json`；`data_zh.json`/`config_zh.json` 作为同内容副本保留 |
| 大批量合成用监督器 + 磁盘判完成 | 2026-12-30 主机重启导致后台任务与 `/tmp` 丢失，单进程 2000+ 条易中断 | 监督器可重复运行，不重复合成 |

## 6. 发布与安全约定

- `gh_publish/` 是唯一上线目录；同步由 `refresh_all.py` 完成，禁止手工改动线上产物后直接推送。
- 推送使用专用部署密钥（配置在用户 SSH 配置中），**文档、提交信息、产物中不得出现密钥、令牌、账号凭证**。
- 上线前用 `pipeline/push_gh.sh` 的思路验证 Pages 上 `index.html`、数据、`audio/index.json`、`sw.js` 的 HTTP 状态。
