# Changelog

本文件记录 **Lo-Fi Chill Space** 的主要功能演进与修复，格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)。

---

## [Unreleased]

### Added
- **双主题 2.5D 陪伴伙伴系统**：上线第二套都市主题角色「绘里（Eri）」全套 26 层 2.5D 骨骼与表情资产（`public/art/packs/eri/`），支持与「小屿」热切换，并自动联动角色文案、独立点击热区、单发型隐藏与推荐 Edge 声线（`6906b04`）。
- **小屿 v1.5 资产与 P2 质感升级**：重制 9 张关键透明分层资产并清理全套幽灵像素；新增 `room-desk-lit.webp` 实景开灯重打光、`body-focus-base` + `arm-focus-pen` 专注手势微动及 `hand-doze-front` 前景托腮手防穿帮层（`6906b04`）。
- **本地美术自动化流水线与文档体系**：新增 `scripts/art_pipeline.py` 清洗/像素审计/九宫格验收脚本，整理 `docs/README.md` 文档导航与历史归档，补充 GitHub Actions CI 工作流。

### Fixed
- 修复 `npm run lint` 因根 `tsconfig.json` 配置 `"files": []` 导致实际空跑的问题，改为显式校验 `tsconfig.app.json` 与 `tsconfig.node.json`。
- 对齐 Rust 后端（`src-tauri/src/tts.rs`）与开发态代理（`scripts/viteTtsMiddleware.mjs`）的 OpenAI 路径补全、默认请求体及 SSML 属性转义，并在 Rust 端通过 `OnceLock` 复用 `reqwest::Client`。
- 清理 `src/index.css` 遗留类名别名及 3 个未引用的历史立绘文件，并将本地 `suggestion/` 加入 `.gitignore`。

---

## [0.3.0] - 2026-12-14

### Added
- **UI 与按钮系统重建（「和纸文具 × 雕塑黄铜」）**：重写 `src/index.css` 材质与语义 Token，新增 `src/components/ui/` 基础组件库（`Surface`、`Button`、`Seal`、`SegmentedControl`、`TactileSwitch`、`AnalogSlider`、`Stepper`、`Select`、`DeskObjectPlate`、`Toast`），重排主屏四角 HUD 与空间防冲突通道，并引入 `npm run lint:ui` 防回退守卫（`c2bc4ef`、`bcd5b62`）。
- **混合 AI 语音与声波口型同步**：新增开箱即用的微软 Edge 神经音（Rust 原生 + Vite 开发态 `Sec-MS-GEC v2` 代理）、OpenAI 兼容 / 本地 REST TTS、IndexedDB 本地语音缓存、背景音自动压低（Audio Ducking）与实时声波口型驱动（`28c137a`）。

### Changed
- **全量架构重构与性能优化**：
  - 将 `App.tsx` 拆解出 7 个单一职责编排 Hooks，并将秒级计时订阅下沉至 `CornerClock` 消除顶层高频重渲染（`3d5d5d4`、`a6c7a39`）。
  - 拆分 `companionRigEngine`（`src/engines/rig/`）、`audioEngine`（`src/engines/audio/`）及四大重型业务面板，统一装扮偏好进 `useSpaceStore`（`dd3e68d..eb7e189`）。
  - 对非首屏重型弹窗/抽屉实施 `React.lazy` 懒加载并配置 Vite `manualChunks` 分包（`e39b22a`）。
- 精简 `README.md` 面向公开仓库展示（`2b30b3b`）。

### Fixed
- 修复 Windows 最大化/还原与紧凑布局状态的双向同步，并按桌沿边界裁剪后发避免穿帮（`d4a3eb8`）。
- 消除专注态不自然躯干抖动、下眼睑虹膜残留与双唇重影，修复 `prefers-reduced-motion` 下定格问题（`1fce0a1`、`9038590`、`83fe7d8`）。

---

## [0.2.0] - 2026-12-09

### Added
- 升级小屿为 2.5D 类 Live2D 模块化分层骨骼系统，支持丸子头 / 披肩长发、眼镜切换与发丝物理（`541c902`）。
- 新增上海默认实时天气联动、本地 JSON 备份导出/恢复（自动脱敏 TTS API Key）（`8702930`）。
- 新增 `480×360` 角落小窗模式、独立音轨控制、休眠/挂机核验（Away Guard）、窗前日记、自动色温与水彩番茄图标（`64ee0d2`）。

---

## [0.1.0] - 2026-12-07

### Added
- 初始化 Lo-Fi Chill Space 核心引擎与基础架构（`06bce60`）。
- 完成 Milestone 1–5：待办与便签抽屉（`e766b6a`）、内置 Lo-Fi 合成曲目与播放列表（`38edbfe`）、窗前陪伴舞台与小憩对话（`438e75e`）、羁绊等级与 5 话 ADV 故事阅读器（`b63854c`）、手绘窗景与微动效（`f133c7d`、`3636a70`）以及 Tauri v2 Windows 桌面端封装与托盘置顶（`d3a0160`）。
