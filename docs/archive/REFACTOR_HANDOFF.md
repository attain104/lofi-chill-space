# Lo-Fi Chill Space · 架构重构交接文档（Handoff for Refactor Planning）

> **状态：已完成归档（2026-12-13）** — 本文档记录的重构目标已在提交 `5e3f2c4..e39b22a` 中全量落地，现保留作为架构演进历史与持久化/骨骼不变量红线参考。最新文档入口请见 [docs/README.md](../README.md)。
>
> **原始用途说明**：本文档面向架构评审 / 重构规划阶段（**仅产出重构方案，不直接改代码**）。请在通读本文档并按需抽查相关源码后，输出一份可执行、低风险、分阶段的行为等价重构方案。

---

## 1. 项目基线与当前状态

- **项目名称**：Lo-Fi Chill Space（放松时光陪伴空间）
- **当前版本**：`v0.3.0`（`master` 已同步至 `origin/master`，最新提交 `83fe7d8`）
- **技术栈**：
  - 前端：Vite 6 + React 18 + TypeScript 5.7（Strict）+ Tailwind CSS 3 + Zustand 5 + Dexie 4（IndexedDB）
  - 桌面端：Tauri v2（Windows `.exe` / NSIS / MSI，含系统托盘、置顶、小窗模式及 Rust 原生 TTS 代理）
  - 测试：Vitest 5（jsdom）+ Cargo Test
- **当前质量基线**：
  - 严格 TypeScript，源码零 `any`、零遗留 `TODO`/`FIXME`
  - `npm run lint`（`tsc --noEmit`）：通过
  - `npm test`（Vitest）：**11 个测试文件 / 42 项测试全部通过**
  - `cd src-tauri && cargo test`：2 项通过（1 项联网 live 测试默认 ignored）
  - `npm run build`：通过，但 Vite 提示主 chunk 过大（`dist/assets/index-*.js` 约 **565 KB**，gzip ~171 KB）

---

## 2. 架构现状与代码体量热点

整体架构已做到较清晰的分层：`src/config/`（静态配置与剧情）、`src/db/`（Dexie 仓储与备份）、`src/engines/`（纯 TS 核心引擎，与 React 解耦）、`src/store/`（Zustand 持久化状态）、`src/components/`（UI 舞台与面板）。

主要维护痛点集中在**部分单文件体量膨胀、顶层高频重渲染与首屏未分包**。当前体量靠前的核心文件如下（精确行数）：

| 行数 | 文件路径 | 当前职责与主要问题 |
| ---: | --- | --- |
| 1183 | `src/engines/companionRigEngine.ts` | 混合了 28 层资产清单、弹簧与阵风物理、眨眼/口型/注意力状态机、2.5D 分层渲染、桌面光影/茶气粒子 |
| 896 | `src/components/AmbiencePopover.tsx` | 自然声景、Lo-Fi 歌单队列、窗外风景三个完整 Tab 及自定义音频/壁纸上传逻辑全部堆在一个文件 |
| 893 | `src/components/SpaceSettingsPopover.tsx` | 主题与实时天气、AI 语音全套配置/试听/缓存管理、伙伴/台灯/时钟开关、JSON 备份导入导出混在一起 |
| 892 | `src/App.tsx` | 充当全局胶水层（6+ 项副作用编排），且**直接订阅每秒跳动的计时器秒数**，引发整棵 React 树每秒重渲染 |
| 852 | `src/components/ProductivityDrawer.tsx` | 待办清单（含绑定专注与归零修正）、便签、按日索引的窗前日记三个 Tab 写在一起 |
| 845 | `src/engines/audioEngine.ts` | Web Audio 三轨混音器、程序化自然白噪音合成、内置/本地音乐切换进度调度、语音轨 + AnalyserNode + Ducking |
| 771 | `src-tauri/src/tts.rs` | Rust 原生 Edge Neural（`Sec-MS-GEC v2`）与通用 HTTP TTS 代理（**建议列为只读，不参与本次重构**） |
| 689 | `src/components/CompanionStage.tsx` | 舞台状态机、AI 语音朗读编排、对话气泡与分支回复 UI、换装（发型/眼镜）本地存储、`RigDebugPanel` 接入 |
| 618 | `src/components/AmbientParticlesCanvas.tsx` | 60fps 窗外粒子（雨滴/落叶/樱花/飘雪/星轨/点击涟漪） |
| 598 | `scripts/viteTtsMiddleware.mjs` | 开发态 Node Edge/HTTP TTS 代理中间件（**建议列为只读，不参与本次重构**） |
| 594 | `src/components/StoryModal.tsx` | 羁绊等级总览 + 5 话 ADV 故事阅读器 + AI 语音朗读 |
| 541 | `src/components/RigDebugPanel.tsx` | 开发者 2.5D 骨骼调参器（`Ctrl+Shift+L` / `?rigDebug=1` 才打开，但目前被首屏静态打包） |

---

## 3. 候选重构方向（供方案评估与取舍）

以下为当前盘点出的高价值候选议题，欢迎 Carbon 基于源码实际情况做补充、合并或重新定级：

### P0 · 解耦 `src/App.tsx` 并消除每秒全树重渲染
- **核心问题**：`App.tsx` 第 73–74 行订阅了 `timerElapsedSec` 和 `timerRemainingSec`，导致番茄钟/正计时运行期间每秒触发 `App` 及 `AmbienceLayer`、`CompanionStage`、`SpaceHudBar` 等子组件重渲染。
- **建议方向**：
  1. 将 `App.tsx` 中的副作用编排拆分为职责单一的自定义 Hooks（如 `useAppBootstrap`、`useAudioSync`、`useWeatherThemeSync`、`useTimerOrchestrator`、`useDesktopWindowSync`、`usePanelNavigation`）；
  2. 将秒级变化的倒计时/正计时读数下沉到 `CornerClock`、`TimerPopover` 等消费组件内部按需订阅，让 `App.tsx` 仅订阅低频状态（`status` / `phase` / `mode`）。

### P1 · 拆分超大 UI 组件与统一状态收口
- **`AmbiencePopover.tsx`** → 拆为独立 Tab 子组件（自然声景 / Lo-Fi 歌单 / 窗外风景）+ 公共上传工具；
- **`SpaceSettingsPopover.tsx`** → 拆为外观与天气、AI 语音设置（含试听与缓存）、伙伴与时钟、备份恢复等分区子组件；
- **`ProductivityDrawer.tsx`** → 拆为待办、便签、日记三个独立子组件；
- **`CompanionStage.tsx`** → 抽离对话气泡组件（含语音播报控件与分支选择）；
- **状态收口评估**：目前角色发型与眼镜开关保存在组件本地 `localStorage`（`lofi-space-xiaoyu-hair` / `lofi-space-xiaoyu-glasses`），评估是否收口进 `useSpaceStore`（需无缝兼容读取旧 key，并同步纳入 `src/db/backup.ts` 的备份导出/恢复）。

### P1 · 拆分核心纯 TS 引擎内部子模块（保持对外 API 不变）
- **`src/engines/companionRigEngine.ts`** → 可考虑拆分为 `src/engines/rig/` 目录（例如 `manifest.ts`、`hairPhysics.ts`、`behavior.ts`、`atmosphere.ts`、`engine.ts`），原路径保留 re-export 或兼容导入；
- **`src/engines/audioEngine.ts`** → 可将程序化环境白噪音节点生成、音乐轨播放控制、语音轨与 Ducking 解耦为内部协作模块，对外继续暴露统一的 `audioEngine` 单例与类型。

### P2 · 首屏懒加载、构建分包与遗留清理
- **按需懒加载**：`StoryModal`、`InsightsModal`、`RigDebugPanel`、`SpaceSettingsPopover`、`AmbiencePopover`、`ProductivityDrawer` 均为非首屏打开的重型组件，评估采用 `React.lazy` + `Suspense`；
- **Vite 分包**：在 `vite.config.ts` 中评估 `build.rollupOptions.output.manualChunks`（如拆出 React / Dexie / Lucide 等 vendor chunk），消除 500 KB 单包告警；
- **样式清理**：排查 `src/index.css` 中早期立绘时代遗留但已无引用的动画类（如 `.cs-companion-sway` 等）。

---

## 4. 重构红线与不可破坏的不变量（必须严格遵守）

1. **严格行为等价（Behavior-Preserving）**：
   - 本次定位为结构与性能重构，**不得暗改业务逻辑、视觉外观、交互文案或调优参数**。
2. **2.5D Live2D 骨骼刚性约束（近期已精调并通过测试锁定）**：
   - 保持 `XIAOYU_RIG_MANIFEST` 中全部坐标锚点与 `eyeSocketRadii`（`rx: 20, ry: 15, maxGazeX: 5.2, maxGazeY: 2.6`）不变，且面部特征层相对 `head-sclera` 严格 0px 锁定；
   - 保持 `focus`（专注写字）态**绝无躯干写字高频抖动、绝无音乐节拍摇头/晃身**，手肘 0px 贴桌、头部逆缩放防止呼吸形变；
   - 保持 `idle`/`break` 态的 2.5D 视差、有机注意力状态机、间歇窗风阵风包络与发丝弹簧耦合不变；
   - 保持 `CompanionRigCanvas.tsx` 在 `prefers-reduced-motion: reduce` 下**持续渲染且柔和降幅，不得定格在第 1 帧**。
3. **本地持久化与兼容性红线**：
   - **IndexedDB（`ChillSpaceDB`，Dexie v3）不可破坏**：表名与索引必须保持完全兼容：
     - `sessions: 'sessionId, date, startTime, endTime, trackingMode'`
     - `ambienceAssets: 'id, kind, track, createdAt'`
     - `achievements: 'id, unlockedAt'`
     - `todos: 'id, completed, createdAt'`
     - `memos: 'id, pinned, updatedAt'`
     - `companion: 'id'`
     - `diaries: 'date, mood, updatedAt'`
     - `voiceCache: 'key, createdAt'`
   - **Zustand persist 键名不可改名**：
     - `chillspace-space-settings`
     - `chillspace-ambience-settings`
     - `chillspace-timer-settings`
     - `chillspace-productivity`
   - **JSON 备份导出脱敏规则不可破坏**：`src/db/backup.ts` 中对自定义 TTS `customApiKey` 的自动脱敏逻辑必须保留。
4. **桌面端安全与发布红线**：
   - 不改 `src-tauri/tauri.conf.json` 中的 `identifier`（`com.lofichillspace.app`，改动会导致老用户数据/升级路径断裂）；
   - 不放宽生产环境 `csp` 策略；
   - `src-tauri/src/tts.rs` 与 `scripts/viteTtsMiddleware.mjs` 属于强协议耦合层（Edge `Sec-MS-GEC v2`），本次重构列为**只读不碰**。

---

## 5. 验收门禁（供方案中定义每一步的完成标准）

后续执行重构时，每一个阶段（Phase / Commit）完成后必须全部通过：
1. `npm run lint`（`tsc --noEmit` 零错误）
2. `npm test`（现有 11 个测试文件 / 42 项测试全部通过，**不得删减或弱化已有断言**；且针对新拆出的 Hook / 子模块补齐必要的单测）
3. `npm run build`（Web 生产构建零错误，验证 chunk 体积改善）
4. 如涉及桌面端接口或构建配置，额外执行 `cd src-tauri && cargo test` 与 `npm run build:desktop`

---

## 6. 期望本次输出的重构方案结构

请仅做只读代码审阅并输出方案（**不要修改任何文件，不要执行命令修改工作区**），方案请包含：
1. **现状复核与补充发现**：核对本文档判断是否准确，指出你可能额外发现的隐性耦合、内存泄漏风险、事件监听重复或状态同步漏洞；
2. **目标目录结构与模块边界**：明确拆完后的新文件树、各模块单一职责与依赖方向（避免循环依赖）；
3. **分阶段实施路线（Phase 1 → Phase N）**：每个 Phase 控制在可独立 review / 独立回滚的 Commit 粒度，写明涉及文件、核心改动点与对应验收标准；
4. **重点难点与风险应对**：尤其是 `App.tsx` 去秒级重渲染、`CompanionStage` 状态迁移兼容、`companionRigEngine` 拆分后的测试兼容、以及 `React.lazy` 在 Tauri 离线加载下的 fallback 体验；
5. **明确列出“本次不建议动的部分”及理由**，避免过度设计。
