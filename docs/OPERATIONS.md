# 操作手册（Operations）

## 0. 环境

| 依赖 | 说明 |
| --- | --- |
| Python | 工作区 python3（构建/校验/同步）；TTS 用独立虚拟环境的 python |
| TTS | `facebook/mms-tts-bod`（VITS，16 kHz 藏语），离线加载；环境变量 `HF_HUB_OFFLINE=1`、`TRANSFORMERS_OFFLINE=1`、`HF_HOME` 指向本地模型缓存 |
| 外部命令 | `ffmpeg` / `ffprobe`（OPUS 编码与时长）、`opencc`（`-c s2t` 简繁）、`git` + 专用部署密钥（推送） |

> 推送凭据只放在用户本机 SSH 配置中，**不写入本项目任何文件、文档或提交信息**。

## 1. 标准流程（改数据后上线）

```bash
cd <项目根>

# ① 生成待合成清单（默认写 audio_pool/.todo.json，可用 --todo 改名）
python3 pipeline/build.py b27 --prepare --todo .todo_new.json

# ② 合成（分片并行；n 由 CPU 与内存决定）
HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 HF_HOME=<本地模型缓存> \
OMP_NUM_THREADS=2 MKL_NUM_THREADS=2 \
  <TTS venv>/bin/python pipeline/pool.py synth --todo .todo_new.json --shard 0/4
# … 其余 1/4、2/4、3/4 同理

# ③ 收尾：重建干净索引分片（同时报告缺失与失败条目）
python3 tools/rebuild_pool_index.py --todo .todo_new.json

# ④ 构建 + 门禁校验
python3 pipeline/build.py b27
python3 pipeline/validate.py b27
# 或一键：bash pipeline/run.sh b27

# ⑤ 同步到 gh_publish/ 并刷新书架
python3 pipeline/refresh_all.py b27
python3 pipeline/bookshelf.py

# ⑥ 提交推送（在 gh_publish/ 仓库内），随后验证 Pages HTTP 状态
```

`refresh_all.py` 默认只刷新「有新音频可补」的作品；`--all` 全量；也可列出多个作品 ID。它内部用 `build.py --allow-missing`，因此**发布前必须单独跑 `validate.py`**。

## 2. 大批量合成（千条以上）

```bash
# 监督器：分片子进程异常退出自动重启；以磁盘 opus 判完成，可反复重跑
SUP_N=4 SUP_THREADS=2 python3 pipeline/synth_supervisor.py > /tmp/synth_sup.log 2>&1 &
```

- `SUP_N` 分片数、`SUP_THREADS` 每进程线程数、`SUP_TODO` 清单文件名（默认 `.todo_all.json`）。
- 分片规则 `int(hash,16) % n == i`；各片写独立 `.idx_<tag><i>of<n>.json`，`load_pool()` 自动合并。
- 日志在 `/tmp/synth_sup_<i>.log`，监督器日志在 `/tmp/synth_sup.log`；`pool.py synth` 每 50 条落盘一次索引，因此**中途被杀会丢最近 <50 条登记**（OPUS 文件本身仍在），靠收尾脚本重建。
- 经验值：4 分片 × 2 线程、机器空闲时约 7 条/分钟；共享主机高负载时会降到 4–5 条/分钟，属正常。
- **主机重启后**：`/tmp` 与后台任务会丢失，但 `audio_pool/`、`.todo_all.json`、`works/` 都在磁盘上。直接重跑监督器即可，已合成的会自动跳过。

收尾脚本作用见 [ARCHITECTURE.md](ARCHITECTURE.md#3-音频指纹与池)：清掉本批 `.idx_todo_all_*.json`，写一份条目完整的 `.idx_rebuilt_0of1.json`（含 `dur_ms/chars/tib`），并列出缺失与 `.failed.json` 中属于本批的失败项。

- **重要教训（2026-12-31）**：`load_pool()` 只从 `index.json` 与 `.idx_*.json` 补登，**不扫描磁盘 `*.opus`**；若历史分批清理了旧分片，磁盘上仍有大量已合成 OPUS 但无索引，会导致 `build.py` 误报缺音频、把已上线作品的 `audio/index.json` 写小（如 b27 从 2065 掉到 117）。因此每次 `refresh_all.py --all` 前建议先校验：扫描 `audio_pool/*.opus` 与 `load_pool()` 的差集，若有未登记 OPUS，写一份全盘补登分片 `.idx_full_0of1.json`（`{file,h,dur_ms,chars,tib}`，缺字段可留 0/空）即可恢复。补登只增索引条目、不改 OPUS 文件，安全幂等。

## 3. 常用命令速查

| 目的 | 命令 |
| --- | --- |
| 看某本缺多少发音 | `python3 pipeline/build.py <id> --prepare --todo .todo_tmp.json` |
| 音频池统计 | `python3 pipeline/pool.py stats` |
| 合并分片进全局索引并清理 | `python3 pipeline/pool.py merge` |
| 全量门禁 | `python3 pipeline/validate.py`（无参数遍历 `works/` 全部目录） |
| 生成书架 | `python3 pipeline/bookshelf.py [--base-url ...] [--sharecode id=CODE]` |
| 单本一键 | `bash pipeline/run.sh <id>` |
| 推送并验证 Pages | `bash pipeline/push_gh.sh` |

## 4. 常见故障

| 现象 | 原因 / 处理 |
| --- | --- |
| `PermissionError: audio_pool/.todo.json` | 该文件受保护，不能直接覆盖；改用 `--todo .todo_new.json`，或先删除再让 `--prepare` 重建（先备份） |
| `build.py` 报「音频池缺 N 条唯一藏文」 | 先 `prepare` → `synth` → `rebuild_pool_index.py`；确认 `load_pool()` 能读到新分片；确需临时构建才加 `--allow-missing` |
| `validate.py` 报「音频索引 != 卡片」 | 检查是否有无藏文卡片：`needs_audio()` 只对含藏文字母的卡片要求索引；若旧逻辑曾要求全量，需用本仓库当前版本 |
| 分片索引出现 `null` 条目 | 合成进程中断重启所致；跑 `tools/rebuild_pool_index.py` |
| 改了藏文标点写法后大量音频缺失 | `audio_hash` 依赖去标点后的字母序列，字母序列不变则安全；若改的是正文内容，必须重合成并重新构建 |
| 后台合成任务消失 | 会话中断或主机重启；重跑监督器，磁盘上已有 opus 自动跳过 |
| 简繁藏文不一致断言 | `write_app_data` 会强制把繁体版 `tib` 还原为简体版原值；若仍出现，检查数据里是否混入汉字标注 |
| 推送后线上仍是旧内容 | 检查 `sw.js` 缓存名是否随内容指纹变化、Pages 部署是否完成、`refresh_all.py` 是否真的同步了该作品 |

## 5. 发布前检查清单

1. `python3 pipeline/validate.py b27 b32`（或全量）全 PASS。
2. `publish/` 与 `gh_publish/` 对应作品的 `audio/index.json` 条目数一致、OPUS 无缺。
3. `config.js` / `manifest.json` / 书架 `index.html` 不含「藏文待补」等过期文案。
4. `git diff --stat` 复核改动范围；**确认无密钥、令牌、账号凭证、私人路径等敏感信息**。
5. 推送后用 HTTP 状态检查 `index.html`、数据文件、`audio/index.json`、`sw.js`。
