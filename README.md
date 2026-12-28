# 藏汉对照 · 书架

统一 PWA 内核（`tibetan-reader`）构建的第一批分册，完全离线可用、可安装到桌面/手机。

- 书架入口：`index.html`
- 藏汉句读：`juedu/index.html`（5058 句，萨迦格言·国王规·水树论等）
- 菩提道次第广论：`lamrim/index.html`（12522 句，藏汉多译逐句自测）

每部作品为独立 PWA，各自带 manifest、Service Worker 与按藏文内容 hash 命名的 OPUS 音频池子集，互不影响。
由 `tibetan-reader/pipeline` 统一构建与校验；音频按 `sha1(规范化藏文)[:16]` 命名，补句/重排不会导致音频错位。
