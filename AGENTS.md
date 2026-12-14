# AGENTS.md — Lo-Fi Chill Space 开发与协作指南

> 本文件位于仓库根目录，供 Antigravity 等 AI Coding Agent 每次新对话自动加载。内容保持精炼，仅约定**项目基线、不可破坏红线、按任务查阅路由与验证门禁**。

---

## 1. 项目概览

- **定位**：Local-First 沉浸式窗前陪伴与专注应用（Web + Windows Tauri v2 桌面端）。
- **技术栈**：Vite 6 · React 18 · TypeScript 5.7 (Strict) · Tailwind CSS 3 · Zustand 5 · Dexie 4 (IndexedDB) · Tauri v2 / Rust。
- **核心架构（Strict 6-Layer DAG，严禁反向导入）**：
  - `src/App.tsx` & `src/components/**`（视图层；大型 Popover/Modal/Drawer 间禁止互导）
  - `src/hooks/**`（副作用与交互编排；禁止导入 `components/`）
  - `src/store/**`（Zustand 持久化状态；禁止导入 `hooks/`、`components/`）
  - `src/engines/**`（纯 TS 核心引擎：音频、AI 语音、2.5D 骨骼、统计、天气；零 React 依赖）
  - `src/db/**`（Dexie v3 仓储与 JSON 备份；仅依赖 `types/` 与 `dexie`）
  - `src/types/**`、`src/utils/**`、`src/config/**`（基础类型、纯函数、静态配置）
- **桌面端后端**：`src-tauri/src/`（系统托盘、置顶同步、原生 Edge / HTTP TTS 代理）；`scripts/viteTtsMiddleware.mjs` 为对应的 Web 开发态 TTS 代理。

---

## 2. 不可破坏的红线（Invariants）

1. **持久化兼容性**：
   - `ChillSpaceDB`（`src/db/database.ts`）保持 **Dexie v3** 既有 8 张表与索引兼容，不得破坏老用户本地数据。
   - Zustand `persist` 键名不可改名：`chillspace-space-settings`、`chillspace-ambience-settings`、`chillspace-timer-settings`、`chillspace-productivity`。
   - 备份脱敏（`src/db/backup.ts`）：导出 JSON 时必须清空 `customApiKey`；导入脱敏备份时不得覆盖清空本地已有 Key。
2. **UI 视觉规范**：
   - 必须使用语义 Token（`bg-surface`、`bg-hover`、`bg-press`、`text-ink`、`text-muted`、`border-edge` 等）与 `src/components/ui/` 基础组件。
   - 禁止在 UI 控件上写 `bg-black/*`、`bg-white/*`、`${palette.*` 拼接或 `backgroundColor: palette.accent`（由 `npm run lint:ui` 强制校验；如确需动态插画/遮罩色须标注 `// keep: dynamic` 或 `// keep: mask`）。
3. **2.5D 骨骼不变量**：
   - 逻辑画布固定 `1344×756`；面部特征层相对 `head-sclera` 严格 **0px 锁定**；后发须按 `deskBackEdgeY` 桌沿裁剪。
   - `focus` 态禁止对整个躯干施加写字抖动或音乐摇头，只驱动独立前景手层；`prefers-reduced-motion: reduce` 下应降幅持续渲染，不得定格第 1 帧。
4. **桌面端安全与发布**：
   - `src-tauri/tauri.conf.json` 的 `identifier`（`com.lofichillspace.app`）不可修改；不得放宽生产 `csp`（尤其 `script-src 'self'`）。
   - 修改 TTS 代理逻辑时，须同步保持 `src-tauri/src/tts.rs` 与 `scripts/viteTtsMiddleware.mjs` 行为一致。
5. **仓库卫生与文档链接**：
   - 本地临时文件放在 `.gitignore` 忽略目录（`art-workbench/`、`suggestion/`），禁止把原始 2K PNG 或个人文档提交到 Git。
   - 仓库内所有 Markdown 文件一律使用**相对路径链接**，禁止写入本机绝对路径（`file:///...`）。

---

## 3. 按任务查阅文档路由（On-Demand Reading）

> 请按需阅读对应文档，**不要默认全量读取 `docs/archive/`**（该目录为已完成阶段的历史归档，仅在查历史上下文时参考）。

| 任务类型 | 优先阅读 |
| :--- | :--- |
| **了解最新进度与下一阶段待办** | [docs/README.md](./docs/README.md) → [docs/art-pipeline/ART_HANDOFF.md](./docs/art-pipeline/ART_HANDOFF.md) |
| **接入绘里（Eri）都市窗外风景** | [docs/art-pipeline/PACK2_ERI_SCENES_PROMPTS.md](./docs/art-pipeline/PACK2_ERI_SCENES_PROMPTS.md)、[src/components/AmbienceLayer.tsx](./src/components/AmbienceLayer.tsx)、[src/components/ambience/WindowSceneTab.tsx](./src/components/ambience/WindowSceneTab.tsx) |
| **制作 / 清洗 2.5D 角色资产或调骨骼** | [docs/art-pipeline/ART_PRODUCTION_SPEC.md](./docs/art-pipeline/ART_PRODUCTION_SPEC.md)、[src/engines/rig/manifest.ts](./src/engines/rig/manifest.ts)、[src/engines/rig/rigRenderer.ts](./src/engines/rig/rigRenderer.ts) |
| **修改 UI 样式或新增面板 / 控件** | [docs/ui-rebuild/DESIGN_SPEC.md](./docs/ui-rebuild/DESIGN_SPEC.md)、[src/components/ui/index.ts](./src/components/ui/index.ts)、[scripts/lint-ui.mjs](./scripts/lint-ui.mjs) |
| **扩展伴学对话或故事剧情** | [src/config/companionDialogues.ts](./src/config/companionDialogues.ts)、[src/config/companionStory.ts](./src/config/companionStory.ts)、[src/components/companion/useCompanionDialogue.ts](./src/components/companion/useCompanionDialogue.ts) |
| **版本发布与桌面端打包** | [CHANGELOG.md](./CHANGELOG.md)、[package.json](./package.json)、[src-tauri/Cargo.toml](./src-tauri/Cargo.toml)、[src-tauri/tauri.conf.json](./src-tauri/tauri.conf.json)（三处版本号须保持一致） |

---

## 4. 变更完成前必跑验收门禁

- **前端 / 通用改动**：
  ```bash
  npm run lint      # 校验 tsconfig.app.json + tsconfig.node.json
  npm run lint:ui   # 校验 UI 语义 Token 无回退
  npm test          # Vitest 单元测试
  npm run build     # tsc -b && vite build
  ```
- **涉及 `src-tauri/` 改动时额外运行**：
  ```bash
  cargo test --manifest-path src-tauri/Cargo.toml
  cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
  ```
- **代码质量要求**：保持 TypeScript strict（零 `any`、零无故 `@ts-ignore`）；提交遵循 Conventional Commits（`feat/fix/refactor/perf/docs/chore(scope): ...`）。
