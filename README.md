# 藏汉对照 · 书架

统一 PWA 内核（`tibetan-reader`）构建的第一批分册，完全离线可用、可安装到桌面/手机。

- 书架入口：`index.html`
- 藏汉句读：`juedu/index.html`（5058 句，萨迦格言·国王规·水树论等）
- 菩提道次第广论：`lamrim/index.html`（12522 句，藏汉多译逐句自测）

每部作品为独立 PWA，各自带 manifest、Service Worker 与按藏文内容 hash 命名的 OPUS 音频池子集，互不影响。
由 `tibetan-reader/pipeline` 统一构建与校验；音频按 `sha1(规范化藏文)[:16]` 命名，补句/重排不会导致音频错位。

## 维护与交接文档

完整的项目文档（需求台账、功能规格、架构、操作手册、作品清单、质量治理、交接指南）位于 [`docs/`](docs/README.md)：

- [项目概览与文档索引](docs/README.md)
- [软件功能需求规格](docs/FEATURES.md)
- [需求台账与增删改历史](docs/REQUIREMENTS.md)
- [变更日志](docs/CHANGELOG.md)
- [项目交接文档](docs/HANDOVER.md)
- [架构与数据流](docs/ARCHITECTURE.md)
- [操作手册](docs/OPERATIONS.md)
- [作品清单与语料来源](docs/WORKS.md)
- [藏文质量治理](docs/QUALITY.md)
