# Lo-Fi Chill Space · 重构执行指导手册（Execution Guide）

> **状态：已完成归档（2026-12-13）** — 本手册定义的 Phase 0–7 架构重构已在提交 `5e3f2c4..e39b22a` 中全量落地，其中的 **6 层单向依赖契约（Strict 6-Layer DAG）与红线清单** 仍具长期参考价值。最新文档入口请见 [docs/README.md](../README.md)。
>
> **关联文档**：开工前请同时参阅同目录下的交接基线文档 [REFACTOR_HANDOFF.md](./REFACTOR_HANDOFF.md)。  
> **适用对象**：负责落地代码重构的工程师或 Coding Agent。  
> **核心目标**：在 **100% 严格行为等价（Behavior-Preserving）** 的前提下，彻底消除顶层与抽屉的秒级重渲染链路、解耦 800+ 行超大文件、收口分散的本地状态，并通过按需懒加载与构建分包消除首屏 565 KB 单包体积告警。

---

## 一、执行总则与绝对红线（Execution Charter）

### 1.1 执行纪律
1. **严格按阶段串行推进**：必须按 `Phase 0 → Phase 1 → ... → Phase 7` 顺序执行，**严禁跨 Phase 混合提交**。
2. **原子化可回滚 Commit**：每个 Phase（或标注的子阶段如 `5a`~`5d`、`6a`~`6b`）完成后，必须完整跑通对应验收门禁，确认全绿后再进入下一阶段；任一步骤导致既有测试失败，必须立即在当前阶段修复或回退，**绝不允许修改或弱化既有 42 项测试断言来迁就新代码**。
3. **严禁夹带需求变更**：本次重构**不得改变任何业务逻辑、UI 布局像素、配色透明度、文案字句、动画阻尼参数或音频增益曲线**。

### 1.2 绝对不可触碰的红线清单
| 类别 | 红线约束 | 对应文件 / 键名 |
| --- | --- | --- |
| **只读禁区** | 强协议耦合层，**严禁任何修改、格式化或重命名** | `src-tauri/src/tts.rs`<br>`scripts/viteTtsMiddleware.mjs` |
| **桌面端身份与安全** | `identifier` 保持 `com.lofichillspace.app` 不变；生产环境 `csp`（尤其 `script-src 'self'`）绝不放宽 | `src-tauri/tauri.conf.json` |
| **IndexedDB 兼容** | `ChillSpaceDB` 保持 **Dexie v3**，不升 v4；8 张表名与索引字符串一字不改 | `src/db/database.ts` |
| **Zustand 持久化键** | 4 个 `persist` 存储 `name` 严禁改名：`chillspace-space-settings`、`chillspace-ambience-settings`、`chillspace-timer-settings`、`chillspace-productivity` | `src/store/use*.ts` |
| **备份脱敏规则** | 导出备份 JSON 时 `preferences.spaceSettings.voice.customApiKey` 必须强制置空 `''`；导入脱敏备份时不得覆盖清空本地已有 `customApiKey` | `src/db/backup.ts`<br>`src/store/useSpaceStore.ts` |
| **2.5D 骨骼不变量** | 1) `XIAOYU_RIG_MANIFEST` 全部坐标锚点与 `eyeSocketRadii`（`rx: 20, ry: 15, maxGazeX: 5.2, maxGazeY: 2.6`）不变；<br>2) 面部特征层相对 `head-sclera` 严格 0px 锁定；<br>3) `focus` 态零躯干高频抖动、零音乐节拍摇头晃身、桌沿锚点 0px 贴桌、头部逆缩放防呼吸形变；<br>4) `prefers-reduced-motion: reduce` 下以 `0.45` 降幅持续渲染，绝不定格第 1 帧 | `src/engines/companionRigEngine.ts`<br>`src/components/CompanionRigCanvas.tsx` |

---

## 二、目标分层与单向依赖契约（Strict 6-Layer DAG）

为彻底杜绝模块拆分后的循环依赖，全仓库严格执行以下**自上而下单向引用规则**（上层仅允许 `import` 下层，严禁反向导入，且 Layer 5 大型业务面板之间严禁互导）：

```text
Layer 5: src/App.tsx & src/components/**        （UI 视图层：禁止 Popover / Modal / Drawer 横向互导）
   ↓
Layer 4: src/hooks/**                           （应用编排与交互 Hooks：严禁导入 src/components/**）
   ↓
Layer 3: src/store/**                           （Zustand 状态层：严禁导入 hooks/ 与 components/；内部仅允许 useAmbienceStore → useBondStore 单向读取）
   ↓
Layer 2: src/engines/**                         （纯 TS 核心引擎：零 React 依赖，严禁导入 store/、hooks/、components/）
   ↓
Layer 1: src/db/**                              （Dexie v3 仓储与备份：仅允许依赖 types/ 与 dexie）
   ↓
Layer 0: src/types/**, src/utils/**, src/config/** （基础类型、纯函数工具、静态字典与剧本配置：零上层业务依赖）
```

### 2.1 目标目录结构全景

```text
src/
├── types/
│   ├── index.ts                     # 核心领域模型（含 RigHairstyleId，SpaceSettings 扩展发型与眼镜字段）
│   └── ui.ts                        # [新增] AmbienceTab / ProductivityTab 等跨层 UI 面板导航类型
├── utils/
│   ├── date.ts                      # [新增] toLocalDateKey / shiftDateKey / formatFocusDuration / formatRelativeTime / formatCompactTimer
│   ├── date.test.ts                 # [新增] 日期与时长纯函数单测
│   ├── desktopWindow.ts             # [不变]
│   └── desktopWindow.test.ts        # [不变]
├── config/
│   ├── themes.ts                    # [不变]
│   ├── lofiTracks.ts                # [不变]
│   ├── companionDialogues.ts        # [不变]
│   ├── companionStory.ts            # [不变]
│   └── diaryMeta.ts                 # [新增] DIARY_MOOD_META 与 SCENE_NAME_MAP 静态映射
├── db/                              # [不变] database.ts (Dexie v3) / *Repo.ts / backup.ts / backup.test.ts
├── engines/
│   ├── companionRigTypes.ts         # [保留路径] re-export RigHairstyleId，保持全部骨骼类型与默认参数常量不变
│   ├── companionRigEngine.ts        # [保留门面] 组装或完整 re-export CompanionRigEngine / XIAOYU_RIG_MANIFEST 等全部公开符号
│   ├── companionRigEngine.test.ts   # [一字不改] 既有 6 大核心几何与稳态断言测试
│   ├── rig/                         # [新增内部子模块]
│   │   ├── manifest.ts              # XIAOYU_RIG_MANIFEST、collectManifestUrls、preloadRigAssets、LoadedRigAssets
│   │   ├── mathAndSpring.ts         # clamp、lerp、smoothstep、naturalBreathWave、Spring1D
│   │   ├── hairPhysics.ts           # 发丝二阶阻尼弹簧求解器 + 间歇窗风阵风包络
│   │   ├── hairPhysics.test.ts      # [新增] 发丝弹簧物理与阵风单测
│   │   ├── behaviorController.ts    # 眨眼、声波/多音节口型、专注低头/抬头、闲置注意力与一次性动作脉冲
│   │   ├── behaviorController.test.ts # [新增] 眨眼与口型状态机单测
│   │   ├── atmosphereRenderer.ts    # 黄铜台灯光锥、16 颗浮尘粒子与桌面/捧杯双锚点热茶水汽
│   │   └── rigRenderer.ts           # 1344×756 骨骼层级仿射变换与 0px 面部特征绘制
│   ├── audioEngine.ts               # [保留门面] AudioEngine 主总线路由与 audioEngine 单例及对外类型
│   ├── audio/                       # [新增内部子模块]
│   │   ├── proceduralAmbience.ts    # createNoiseBuffer、startProceduralPreset、ProceduralHandle
│   │   ├── ambientTrackController.ts# 环境音轨（合成预设 ↔ 自定义音频 Blob）切换与淡入淡出
│   │   ├── musicTrackController.ts  # 音乐轨（lofiSynth ↔ 本地音频 Blob）、350ms 进度广播、Seek 与循环
│   │   └── speechTrackController.ts # 语音轨解码/降级播放、序列号防抖、AnalyserNode RMS 采样与 Ducking 触发
│   └── (voiceEngine / lofiSynth / chime / sessionTracker / weatherThemeEngine / analyticsEngine / achievementEngine 及其测试保持不变)
├── store/
│   ├── useSpaceStore.ts             # [扩展] 收口 companionHairstyle / companionGlasses + 旧 localStorage 幂等迁移
│   ├── useSpaceStore.test.ts        # [新增] 装扮迁移与 API Key 保留单测
│   ├── useProductivityStore.ts      # [加固] 新增 cancelPendingBuffers() 防止备份恢复时旧内存态回写
│   └── (useAmbienceStore / useTimerStore / useBondStore 及其既有测试保持不变)
├── hooks/
│   ├── useIdleState.ts              # [不变]
│   ├── useCompactViewport.ts        # [不变]
│   ├── useCornerTimerReadout.ts     # [新增] 秒级计时文本与进度比计算（仅供 CornerClock 叶子节点订阅）
│   ├── useCornerTimerReadout.test.ts# [新增] 计时读数与进度比单测
│   ├── useAppBootstrap.ts           # [新增] DB 初始化、并发数据预热与首个会话启动
│   ├── useWeatherThemeSync.ts       # [新增] 手动/时间/实时天气色温窗景联动与根 CSS 变量同步
│   ├── useAudioSync.ts              # [新增] useAmbienceStore → audioEngine & sessionTracker 场景同步
│   ├── useTimerOrchestrator.ts      # [新增] 500ms 防漂移 tick、活跃探测、番茄/待办羁绊结算、页面隐藏落盘
│   ├── useTimerOrchestrator.test.ts # [新增] 计时结算编排单测
│   ├── useInsightsSync.ts           # [新增] 心跳触发统计重算、成就持久化与累计分钟 EXP 同步
│   ├── useDesktopWindowSync.ts      # [新增] Tauri 置顶双向同步与角落小窗切换
│   ├── usePanelNavigation.ts        # [新增] 面板互斥路由、小窗自动收起与全局 Escape 处理
│   └── usePanelNavigation.test.ts   # [新增] 面板导航与键盘栈单测
└── components/
    ├── ambience/                    # [拆分自 AmbiencePopover.tsx]
    │   ├── AmbiencePopover.tsx      # 弹窗外壳与 3-Tab 栏（同时提供具名与 default 导出）
    │   ├── useAmbienceAssets.ts     # 自定义环境音/音乐/壁纸上传、删除与元数据刷新
    │   ├── AmbientSoundTab.tsx      # 自然声景 Tab
    │   ├── LofiPlaylistTab.tsx      # Lo-Fi 唱机与歌单队列 Tab
    │   └── WindowSceneTab.tsx       # 窗外风景与亮度/柔焦/视差设置 Tab
    ├── settings/                    # [拆分自 SpaceSettingsPopover.tsx]
    │   ├── SpaceSettingsPopover.tsx # 设置弹窗外壳（同时提供具名与 default 导出）
    │   ├── ThemeWeatherSection.tsx  # 室内光影色温与城市天气联动区
    │   ├── CompanionLampSection.tsx # 小屿在席与黄铜台灯区
    │   ├── VoiceSettingsSection.tsx # AI 语音配置、试听与本地缓存清理区
    │   ├── ClockIdleSection.tsx     # 时钟位置与静默淡出区
    │   └── BackupRestoreSection.tsx # 本地 JSON 备份导出与导入恢复区
    ├── productivity/                # [拆分自 ProductivityDrawer.tsx]
    │   ├── ProductivityDrawer.tsx   # 抽屉外壳（仅订阅标量计数，同时提供具名与 default 导出）
    │   ├── TodoPanel.tsx            # 待办列表与当前专注任务卡
    │   ├── TodoRow.tsx              # 单条待办行
    │   ├── MemoPanel.tsx            # 便签列表
    │   ├── MemoCard.tsx             # 单张自适应高度便签卡
    │   └── DiaryPanel.tsx           # 按日窗前日记编辑器与近 14 篇归档
    ├── companion/                   # [拆分自 CompanionStage.tsx]
    │   ├── CompanionStage.tsx       # 舞台容器、姿态/表情推导、按需懒加载 RigDebugPanel
    │   ├── useCompanionDialogue.ts  # 气泡状态机、AI 朗读编排及 visible=false 自动停播清理
    │   └── CompanionBubble.tsx      # 手写信纸对话气泡与分支回复选项
    └── (CornerClock / MiniMusicPlayer / SpaceHudBar / AmbienceLayer / AmbientParticlesCanvas / StoryModal / InsightsModal / TimerPopover / RigDebugPanel / ReminderOverlay / ErrorBoundary / *Toast / MarqueeText / TomatoIcons)
```

---

## 三、Phase 0 · 开工前基线核验（Pre-flight Check）

在修改任何一行代码前，先在终端执行以下命令确认工作区干净且基线全绿，并记录构建产物初始体积：

```powershell
git status
npm run lint
npm test
npm run build
Push-Location src-tauri; cargo test; Pop-Location
```

**预期基线结果**：
- `git status`：无未提交源码改动（除本指导文档外）；
- `npm run lint`：0 错误；
- `npm test`：**11 个测试文件 / 42 项测试全部通过**；
- `npm run build`：成功，记录当前 `dist/assets/index-*.js` 初始大小（约 `565 kB` / gzip `~171 kB`，带 `> 500 kB` 告警）；
- `cargo test`：2 项通过，1 项 live 测试 `ignored`。

---

## 四、分阶段逐步执行手册（Phase 1 → Phase 7）

---

### Phase 1 · 公共纯工具/静态字典下沉与遗留样式清理

#### 1. 目标与边界
斩断 `App.tsx`、`SpaceSettingsPopover.tsx`、`InsightsModal.tsx` 对 `ProductivityDrawer.tsx` 的跨组件静态值依赖（否则后续 `React.lazy` 无法将 `ProductivityDrawer` 拆出主包），并清理 `src/index.css` 中 3 组零引用的历史遗留动画。**零运行时行为变更**。

#### 2. 文件改动清单
- `[NEW]` `src/types/ui.ts`
- `[NEW]` `src/utils/date.ts`
- `[NEW]` `src/utils/date.test.ts`
- `[NEW]` `src/config/diaryMeta.ts`
- `[MOD]` `src/App.tsx`
- `[MOD]` `src/components/ProductivityDrawer.tsx`
- `[MOD]` `src/components/SpaceSettingsPopover.tsx`
- `[MOD]` `src/components/InsightsModal.tsx`
- `[MOD]` `src/components/AmbiencePopover.tsx`
- `[MOD]` `src/index.css`

#### 3. 代码级实施规范
1. **`src/types/ui.ts`**：
   ```ts
   export type AmbienceTab = 'ambient' | 'music' | 'scene';
   export type ProductivityTab = 'todos' | 'memos' | 'diary';
   ```
2. **`src/utils/date.ts`**：
   - 完整迁入原 `ProductivityDrawer.tsx`（第 62–94 行）中的 `toLocalDateKey`、`shiftDateKey`、`formatFocusDuration`、`formatRelativeTime`；
   - 完整迁入原 `App.tsx`（第 59–63 行）中的 `formatCompactTimer(sec: number, prefix = ''): string`。
3. **`src/config/diaryMeta.ts`**：
   - 完整迁入原 `ProductivityDrawer.tsx`（第 44–60 行）中的 `DIARY_MOOD_META` 与 `SCENE_NAME_MAP`。
4. **更新导入方向**：
   - `App.tsx`、`SpaceSettingsPopover.tsx`、`InsightsModal.tsx` 改从 `./utils/date`（或 `../utils/date`）、`../config/diaryMeta`、`./types/ui` 导入上述符号，**不再从 `ProductivityDrawer` 导入任何运行时函数或常量**；
   - `ProductivityDrawer.tsx` 与 `AmbiencePopover.tsx` 内部改从 `../utils/date`、`../config/diaryMeta`、`../types/ui` 导入，同时保留 `export { toLocalDateKey, formatFocusDuration }` 与 `export type { ProductivityTab }` / `export type { AmbienceTab }` 过渡兼容。
5. **精确清理 `src/index.css`**：
   - 仅删除已核实全库 **0 引用** 的 3 组规则（原第 230–283 行）：
     - `@keyframes csLampFlicker` 与 `.cs-lamp-flicker`
     - `@keyframes csBreathe` 与 `.cs-breathe`
     - `@keyframes csCompanionSway` 与 `.cs-companion-sway`
   - 同步移除底部 `@media (prefers-reduced-motion: reduce)` 选择器列表中的 `.cs-lamp-flicker,`、`.cs-breathe,`、`.cs-companion-sway,` 三行。**其余所有 CSS 类（如 `.cs-craft-dock`、`.cs-cinema-drift` 等）均有活跃引用，严禁误删**。

#### 4. 验收标准与建议 Commit
- 新增 `src/utils/date.test.ts` 验证 `toLocalDateKey`、`shiftDateKey`（跨月/闰年边界）、`formatFocusDuration`（`0`、`<60`、`3660`）、`formatCompactTimer`；
- 执行 `npm run lint`、`npm test`、`npm run build` 全部通过；
- Commit 建议：`refactor(core): extract date/ui utilities and remove unused legacy css animations`

---

### Phase 2 · 彻底消除 `App.tsx` 及子组件秒级高频重渲染

#### 1. 目标与边界
在不搬迁文件目录的前提下，单独用一个极易 Review 的 Commit 斩断 **4 条高频重渲染链路**，使计时器跑秒期间全树仅 `CornerClock` 叶子节点每秒渲染 1 次。

#### 2. 文件改动清单
- `[NEW]` `src/hooks/useCornerTimerReadout.ts`
- `[NEW]` `src/hooks/useCornerTimerReadout.test.ts`
- `[MOD]` `src/App.tsx`
- `[MOD]` `src/components/CornerClock.tsx`
- `[MOD]` `src/components/ProductivityDrawer.tsx`
- `[MOD]` `src/components/MiniMusicPlayer.tsx`
- `[MOD]` `src/components/AmbienceLayer.tsx`
- `[MOD]` `src/components/CompanionStage.tsx`
- `[MOD]` `src/components/SpaceHudBar.tsx`

#### 3. 代码级实施规范
1. **新建 `src/hooks/useCornerTimerReadout.ts`**：
   - 直接订阅 `useTimerStore` 的 `settings`、`status`、`phase`、`elapsedSec`、`remainingSec`；
   - 计算并返回 `{ timerMode, timerStatus, timerPhase, standbyLabel, activeTimerLabel, timerProgressRatio }`；
   - **严格等价公式核对**（必须与原 `App.tsx` 第 569–603 行及 676–680 行完全一致）：
     - `standbyLabel`：`timerMode === 'pomodoro' ? formatCompactTimer(pomodoroMinutes * 60) : '00:00'`
     - `activeTimerLabel`：`timerMode !== 'passive' && (status === 'running' || status === 'paused') ? (timerMode === 'pomodoro' ? formatCompactTimer(remainingSec) : formatCompactTimer(elapsedSec, '+')) : null`
     - `timerProgressRatio`：
       - `pomodoro`：`totalSec = (phase === 'focus' ? pomodoroMinutes : breakMinutes) * 60`；`totalSec <= 0 || status === 'idle' ? 0 : clamp(1 - remainingSec / totalSec, 0, 1)`
       - `stopwatch` 且 `stopwatchGoalMinutes > 0`：`clamp(elapsedSec / (stopwatchGoalMinutes * 60), 0, 1)`
       - 其余（无目标 `stopwatch` 或 `passive`）：`status === 'running' ? (elapsedSec % 60) / 60 : 0`
2. **改造 `CornerClock.tsx` 并修复 10s 定时器每秒自毁 Bug**：
   - `CornerClock` 内部调用 `useCornerTimerReadout()` 获取计时读数，从 `CornerClockProps` 中移除 `timerProgressRatio`、`standbyLabel`、`activeTimerLabel`（以及可由 Hook 直接提供的 `timerMode`/`timerStatus`/`timerPhase`）；
   - **关键修复**：原第 76–84 行时钟刷新 `useEffect` 依赖了 `[visible, activeTimerLabel]`，导致每秒重建 `setInterval` 并立刻二次 `setState`！必须改为布尔依赖 + 值相等短路：
     ```ts
     const hasActiveTimer = activeTimerLabel !== null;
     useEffect(() => {
       if (!visible && !hasActiveTimer) return;
       const update = () => {
         const next = formatClockInfo(new Date());
         setClockInfo((prev) =>
           prev.hhmm === next.hhmm && prev.period === next.period ? prev : next,
         );
       };
       update();
       const intervalId = window.setInterval(update, 10_000);
       return () => window.clearInterval(intervalId);
     }, [visible, hasActiveTimer]);
     ```
3. **清理 `App.tsx` 高频订阅并稳定回调引用**：
   - 删除 `App.tsx` 中的 `useTimerStore((s) => s.elapsedSec)` 与 `useTimerStore((s) => s.remainingSec)`，删除 `activeTimerLabel` 与 `timerProgressRatio`；
   - 在 `App.tsx` 的 `useProductivityStore.subscribe`（原第 494 行）开头增加快筛：
     ```ts
     if (!prev.loaded || !state.loaded || state.todos === prev.todos) return;
     ```
   - 将传给 `CompanionStage`、`SpaceHudBar`、`CornerClock`、`MiniMusicPlayer` 的所有内联函数（`onToggleLamp`、`onBreakReply`、`onToggleAmbience`、`onToggleSettings`、`onOpenInsights`、`onToggleProductivity`、`onOpenStory`、`onToggleWindowPin`、`onToggleWindowCompact`、`onOpenTimerPanel`、`onOpenFocusTask`、`onOpenPlaylist`）全部提取为稳定的 `useCallback`。
4. **阻断 `ProductivityDrawer.tsx` 顶层数组订阅**：
   - 将原第 108–112 行的 `s.todos` / `s.memos` / `s.diaries` 替换为 3 个原始数值 selector：
     ```ts
     const openCount = useProductivityStore((s) =>
       s.todos.reduce((n, t) => n + (t.completed ? 0 : 1), 0),
     );
     const memoCount = useProductivityStore((s) => s.memos.length);
     const diaryCount = useProductivityStore((s) => s.diaries.length);
     ```
   - 效果：`creditFocus(1)` 每秒更新 `focusSec` 时，`ProductivityDrawer` 外壳、`MemoPanel`、`DiaryPanel` 触发 **0 次重渲染**。
5. **下沉 `MiniMusicPlayer.tsx` 350ms 进度条订阅**：
   - 将 `audioEngine.subscribeMusicProgress` 从 `MiniMusicPlayer` 主体移入同文件内的轻量叶子子组件 `MusicProgressBar({ accent, border, compact, isMusicPlaying })`，使音乐播放期间每 350ms 仅更新底部 2px 进度条宽度。
6. **常驻组件 `React.memo` 包裹**：
   - 使用 `memo(...)` 包裹 `AmbienceLayer`、`CompanionStage`、`SpaceHudBar`、`CornerClock`、`MiniMusicPlayer`。

#### 4. 验收标准与建议 Commit
- 新增 `useCornerTimerReadout.test.ts` 覆盖全部 5 种计时分支与边界；
- 执行 `npm run lint`、`npm test`、`npm run build` 全绿；
- Commit 建议：`perf(ui): push timer tick subscription down to CornerClock and memoize stage HUD`

---

### Phase 3 · 解耦 `App.tsx` 副作用编排为 7 个单一职责 Hooks

#### 1. 目标与边界
将 `App.tsx` 中混合的 6+ 类副作用编排拆入 `src/hooks/`，使 `App.tsx` 从 ~860 行瘦身为 ~210 行纯声明式舞台装配层，同时补齐 `timerMode` → `sessionTracker.setTrackingMode` 的响应式同步缺口。

> **防回归禁令**：新拆出的 7 个 Hook 中**严禁订阅 `useTimerStore` 的 `elapsedSec` 或 `remainingSec`**，否则会把秒级重渲染重新带回 `App.tsx`！

#### 2. 文件改动清单
- `[NEW]` `src/hooks/useAppBootstrap.ts`
- `[NEW]` `src/hooks/useWeatherThemeSync.ts`
- `[NEW]` `src/hooks/useAudioSync.ts`
- `[NEW]` `src/hooks/useTimerOrchestrator.ts`
- `[NEW]` `src/hooks/useTimerOrchestrator.test.ts`
- `[NEW]` `src/hooks/useInsightsSync.ts`
- `[NEW]` `src/hooks/useDesktopWindowSync.ts`
- `[NEW]` `src/hooks/usePanelNavigation.ts`
- `[NEW]` `src/hooks/usePanelNavigation.test.ts`
- `[MOD]` `src/App.tsx`

#### 3. 7 个编排 Hooks 的职责与边界映射表

| Hook 文件 | 迁入的原 `App.tsx` 逻辑 | 对外返回值契约 |
| --- | --- | --- |
| `useAppBootstrap.ts` | 打开 `db.open()` → 读取 `listAllSessions()` → 并发 `loadProductivity()` / `refreshMusicTracks()` / `loadBond(sessions)` → `sessionTracker.startSession(...)` | `{ loading: boolean; error: string \| null }` |
| `useWeatherThemeSync.ts` | CSS 根变量同步（`--cs-selection-bg` 等）、`syncWeatherAtmosphere`、`manual / time (60s) / weather (30min)` 轮询切换 | `{ palette, weather, weatherLoading, weatherError, weatherBadge, syncWeatherAtmosphere }` |
| `useAudioSync.ts` | `ambienceSettings` → `audioEngine`（预设、4 项音量/Ducking、双轨播放状态、自定义环境音/音乐 Blob 加载、单曲循环、`onMusicEnded` 自动下一首）及 `sessionTracker.setSceneId` | `void`（纯单向副作用同步） |
| `useTimerOrchestrator.ts` | 1) **新增补齐**：`useEffect(() => sessionTracker.setTrackingMode(timerMode), [timerMode])`；<br>2) 500ms 防漂移 `tickTimer` + `visibilitychange` 补帧 + `creditFocus`；<br>3) 4s 节流键鼠活跃上报（`sessionTracker.recordInteraction` + `recordTimerActivity`）；<br>4) `useTimerStore.subscribe`（开启专注轻语、番茄完成记 🍅 + `grantBondExp`、正计时达标 +25 EXP、停表 `flushFocus`）；<br>5) `useProductivityStore.subscribe`（勾选完成待办轻语 +8 EXP）；<br>6) `beforeunload` / `visibilitychange` 三合一落盘（`flushFocus` / `flushMemos` / `flushDiaries`） | `{ companionWhisper, handleQuickToggleTimer, handleResolveAwayCheck }` |
| `useInsightsSync.ts` | `refreshInsights`（合并 `activeSession`、计算 `computeFocusAnalytics`、`evaluateAndPersistAchievements`、`syncFocusMinutes`）、监听 `sessionTracker` 心跳落盘自动刷新、成就解锁 `toastQueue` | `{ analytics, achievements, todayPomodoros, toastQueue, dismissAchievementToast, refreshInsights }` |
| `useDesktopWindowSync.ts` | `isDesktopRuntime()` 检测、`getWindowAlwaysOnTop` + `subscribeWindowAlwaysOnTop` 托盘双向同步、`setWindowAlwaysOnTop` 失败回滚、`setCompactWindowMode` | `{ isDesktop, isCompactLayout, windowPinned, windowCompact, handleToggleWindowPin, handleToggleWindowCompact }` |
| `usePanelNavigation.ts` | `insightsOpen` / `storyOpen` / `storyChapterId` / `timerOpen` / `ambienceOpen` / `ambienceTab` / `settingsOpen` / `productivityOpen` / `productivityTab` / `diaryDate` 状态；`isCompactLayout` 自动收起抽屉/弹窗；全局 `Escape`（输入框 `blur` → 关浮层 → 关抽屉） | 面板状态字段 + 全部稳定 `useCallback` 开关处理器 |

#### 4. 验收标准与建议 Commit
- 新增 `usePanelNavigation.test.ts` 与 `useTimerOrchestrator.test.ts`；
- 确认 `src/hooks/` 下所有文件 **0 处导入 `src/components/`**；
- 执行 `npm run lint`、`npm test`、`npm run build` 全绿；
- Commit 建议：`refactor(app): extract 7 single-responsibility orchestration hooks from App.tsx`

---

### Phase 4 · 角色换装状态收口进 `useSpaceStore` 与备份恢复竞态加固

#### 1. 目标与边界
将散落在 `CompanionStage.tsx` 原生 `localStorage` 中的角色发型与眼镜开关统一收口进 `useSpaceStore`（自动纳入 JSON 备份导出/恢复闭环），无缝兼容老用户既有本地键值；同时修复导入备份时 `useProductivityStore` 内存未落盘缓冲可能延迟覆盖恢复数据的竞态。

#### 2. 文件改动清单
- `[MOD]` `src/types/index.ts`
- `[MOD]` `src/engines/companionRigTypes.ts`
- `[MOD]` `src/store/useSpaceStore.ts`
- `[NEW]` `src/store/useSpaceStore.test.ts`
- `[MOD]` `src/store/useProductivityStore.ts`
- `[MOD]` `src/components/CompanionStage.tsx`
- `[MOD]` `src/components/SpaceSettingsPopover.tsx`
- `[MOD]` `src/db/backup.test.ts`

#### 3. 代码级实施规范
1. **类型层零环路设计**：
   - 在 `src/types/index.ts` 中定义 `export type RigHairstyleId = 'bun' | 'long';`，并在 `SpaceSettings` 接口新增：
     ```ts
     companionHairstyle: RigHairstyleId;
     companionGlasses: boolean;
     ```
   - `src/engines/companionRigTypes.ts` 改为 `import type { RigHairstyleId } from '../types'; export type { RigHairstyleId };`，保持所有下游导入 `companionRigTypes` 的文件 100% 兼容且 `types/` 不依赖 `engines/`。
2. **`useSpaceStore.ts` 无损热迁移与回滚双写保护**：
   - 常量定义：
     ```ts
     export const LEGACY_HAIR_STORAGE_KEY = 'lofi-space-xiaoyu-hair';
     export const LEGACY_GLASSES_STORAGE_KEY = 'lofi-space-xiaoyu-glasses';
     ```
   - `DEFAULT_SPACE_SETTINGS` 增加 `companionHairstyle: 'bun'`、`companionGlasses: false`。
   - 在 `persist.merge(persisted, current)` 中，当 `persistedSettings.companionHairstyle === undefined` 时，安全读取 `window.localStorage.getItem(LEGACY_HAIR_STORAGE_KEY)`（`'long'` → `'long'`，否则 `'bun'`）；当 `persistedSettings.companionGlasses === undefined` 时，读取 `window.localStorage.getItem(LEGACY_GLASSES_STORAGE_KEY) === '1'`。
   - 在 `updateSettings` 中，若 `partial.companionHairstyle !== undefined` 或 `partial.companionGlasses !== undefined`，同步 `try { localStorage.setItem(...) } catch {}` 镜像写入旧键（保留旧键不删，确保万一回滚旧版本用户装扮也不丢失）。
3. **`CompanionStage.tsx` 接入 Store**：
   - 移除本地 `useState` 与 `localStorage` 读写 effect，改为订阅 `useSpaceStore((s) => s.settings.companionHairstyle)`、`useSpaceStore((s) => s.settings.companionGlasses)` 并通过 `updateSpaceSettings` 更新。
4. **修复备份恢复内存竞态**：
   - 在 `useProductivityStore.ts` 新增方法 `cancelPendingBuffers: () => void`：遍历清理 `memoSaveTimers` 与 `diarySaveTimers` 中的全部 `clearTimeout` 并清空 Map，同时执行 `set({ pendingFocusSec: 0, pendingTodoId: null })`；
   - 在 `SpaceSettingsPopover.tsx` 的 `handleImportBackup` 中，调用 `importLocalBackup(payload)` **之前**先调用 `useProductivityStore.getState().cancelPendingBuffers()`。

#### 4. 验收标准与建议 Commit
- 新增 `src/store/useSpaceStore.test.ts`：测试 ① 仅有旧 `localStorage` 两个键时首次加载自动迁移；② `chillspace-space-settings` 已有新字段时以新字段为准；③ 导入 `customApiKey: ''` 的脱敏备份时不会抹掉本地已有 `customApiKey`；
- 在 `src/db/backup.test.ts` 增加断言：导出含 `spaceSettings`（带 `companionHairstyle: 'long'`, `companionGlasses: true`, `voice.customApiKey: 'sk-secret'`）时，导出载荷完整保留装扮字段且 `voice.customApiKey === ''`；
- 执行 `npm run lint`、`npm test`、`npm run build` 全绿；
- Commit 建议：`refactor(store): unify companion outfit prefs into useSpaceStore with legacy migration`

---

### Phase 5 · 拆分 4 个超大型 UI 组件（建议分 4 个独立子 Commit 提交）

#### 1. 通用拆分铁律
- **像素级与文案级等价**：不得改动任何 DOM 层级语义、Tailwind class、`palette` 颜色插值、`role` / `aria-*` 无障碍属性或中文提示文案。
- **双导出约定**：4 个面板主入口组件（`ProductivityDrawer`、`AmbiencePopover`、`SpaceSettingsPopover`、`RigDebugPanel` 及后续 Phase 7 涉及的 `StoryModal`、`InsightsModal`）均同时提供**具名导出**与 **`export default`**，方便 Phase 7 直接接入 `React.lazy`。
- **规模控制**：拆分后每个子文件控制在 **100 ~ 280 行** 之间。

#### 2. 四个子 Commit 拆分细则

- **Commit 5a · 拆分 `ProductivityDrawer`（856 行 → 6 个文件）**
  - 目录：`src/components/productivity/`
  - 文件：`ProductivityDrawer.tsx`（外壳与 3-Tab 栏，保持 Phase 2 的标量计数 selector）、`TodoPanel.tsx`、`TodoRow.tsx`、`MemoPanel.tsx`、`MemoCard.tsx`、`DiaryPanel.tsx`。
  - 原 `src/components/ProductivityDrawer.tsx` 可直接删除并更新 `App.tsx` 导入路径（或改为 2 行 re-export 转发）。

- **Commit 5b · 拆分 `AmbiencePopover`（905 行 → 5 个文件）**
  - 目录：`src/components/ambience/`
  - 文件：
    - `useAmbienceAssets.ts`：封装 `assets` 状态、`refreshAssets`、`handleUploadImage`、`handleUploadAudio`、`handleDeleteAsset`；
    - `AmbientSoundTab.tsx`：环境白噪音开关、音量滑块、5 个自然预设网格、自定义环境音列表；
    - `LofiPlaylistTab.tsx`：独立唱机控制卡（进度条、循环切换、上下曲、音量）与歌单队列；
    - `WindowSceneTab.tsx`：7 套内置窗景（含羁绊等级锁）、自定义壁纸列表、亮度/柔焦/视差开关；
    - `AmbiencePopover.tsx`：弹窗遮罩、3-Tab 切换头、3 个隐藏 `<input type="file" />` 与 Tab 分发。

- **Commit 5c · 拆分 `SpaceSettingsPopover`（896 行 → 6 个文件）**
  - 目录：`src/components/settings/`
  - 文件：`SpaceSettingsPopover.tsx`（外壳）、`ThemeWeatherSection.tsx`、`CompanionLampSection.tsx`、`VoiceSettingsSection.tsx`（内聚 `voiceEngine` 试听与 `voiceCache` 计数/清理）、`ClockIdleSection.tsx`、`BackupRestoreSection.tsx`（内聚全量 flush + JSON 导出 + `cancelPendingBuffers` + 导入恢复）。

- **Commit 5d · 拆分 `CompanionStage`（692 行 → 3 个文件）并修复隐藏态清理漏洞**
  - 目录：`src/components/companion/`
  - 文件：
    - `useCompanionDialogue.ts`：封装 `activeBubble`、`replyText`、`bubbleSticky`、`speaking`、`voiceRuntime`、小憩自动搭话、`whisperEvent` 触发、`speakBubbleLine`、`handleOpenChat`、`handleChooseReply`。**补齐隐藏态清理**：当 `visible` 为 `false` 时，立即清理 `bubbleAutoHideRef` / `speakTimerRef`、调用 `voiceEngine.stop()` 并重置 `speaking = false` / `activeBubble = null`；
    - `CompanionBubble.tsx`：纯展示与交互气泡组件（引号装饰、标签头、AI 朗读/停止按钮、换话题、关闭、分支选项与响应式气泡尖角）；
    - `CompanionStage.tsx`：资源预加载、姿态/表情/滤镜推导、`Ctrl+Shift+L` 快捷键（`!visible` 时忽略）、组合 `CompanionRigCanvas` + 音符飘动层 + `CompanionBubble` + 底部调参胶囊 + `RigDebugPanel`。

#### 3. 验收标准与建议 Commit
- 每个子 Commit（`5a`、`5b`、`5c`、`5d`）完成后分别运行 `npm run lint`、`npm test`、`npm run build` 确保全绿；
- Commit 建议：
  - `refactor(productivity): split ProductivityDrawer into focused tab panels`
  - `refactor(ambience): split AmbiencePopover into tab components and asset hook`
  - `refactor(settings): split SpaceSettingsPopover into domain setting sections`
  - `refactor(companion): extract CompanionBubble and dialogue hook with visibility cleanup`

---

### Phase 6 · 核心纯 TS 引擎内部模块化拆分（建议分 6a / 6b 两个子 Commit）

#### Commit 6a · 拆分 `companionRigEngine.ts`（1183 行 → `src/engines/rig/*` + 兼容门面）

1. **文件规划**：
   - `[NEW]` `src/engines/rig/manifest.ts`：`XIAOYU_RIG_MANIFEST`、`LoadedRigAssets`、`collectManifestUrls`、`preloadRigAssets`
   - `[NEW]` `src/engines/rig/mathAndSpring.ts`：`clamp`、`lerp`、`smoothstep`、`naturalBreathWave`、`Spring1D`
   - `[NEW]` `src/engines/rig/hairPhysics.ts`：`HairPhysicsSimulator`（封装 6 个 `Spring1D`、头/躯干速度计算与间歇窗风阵风 `breezeCooldown` / `breezeGust*` 状态）
   - `[NEW]` `src/engines/rig/behaviorController.ts`：`RigBehaviorController`（封装 `stepBlink`、`stepAudioDrivenLipSync`、`stepLipSync`、鼠标空闲衰减、专注模式低头/偶尔抬头、放松态有机注意力状态机、一次性动作脉冲 `triggerMotion` 与参数平滑插值）
   - `[NEW]` `src/engines/rig/atmosphereRenderer.ts`：`DeskAtmosphereRenderer`（封装构造函数初始化的 16 颗 `dustMotes`、`steamPuffs` 队列及 `renderDeskAtmosphere`）
   - `[NEW]` `src/engines/rig/rigRenderer.ts`：`renderRigHierarchy`（封装 1344×756 Canvas 骨骼层级变换与图层绘制）
   - `[MOD]` `src/engines/companionRigEngine.ts`：组合上述子模块实现 `CompanionRigEngine` 类，并**原样导出** `XIAOYU_RIG_MANIFEST`、`CompanionRigEngine`、`collectManifestUrls`、`preloadRigAssets`、`type CompanionRuntimeState`、`type LoadedRigAssets`。
   - `[NEW]` `src/engines/rig/hairPhysics.test.ts`、`src/engines/rig/behaviorController.test.ts`

2. **高危陷阱防呆（必读！）**：
   > **陷阱警告：`Math.random()` 调用序列不变量**  
   > 既有测试 `src/engines/companionRigEngine.test.ts`（第 293–355 行）使用 `vi.spyOn(Math, 'random')` 注入了固定长度的确定性数组 `[0.1, 0.2, 0.6, ...]` 来验证无鼠标输入下的自主凝视与阵风摆幅！  
   > 拆分时**必须 100% 保持以下调用次序与次数不变**：
   > 1. `new CompanionRigEngine()` 构造期间：恰好初始化 16 颗 `dustMotes`（每颗按 `nx, ny, vx, vy, r, phase` 顺序调用 6 次 `Math.random()`），其他子控制器构造期间不得新增 `Math.random()` 调用；
   > 2. `stepAndRender()` 单帧内调用顺序严格保持：`stepBlink` → `focusGlance / focusGaze` → `idleAction` → `stepAudioDrivenLipSync / stepLipSync` → `breezeGust` → `renderDeskAtmosphere`（浮尘重置与水汽生成）。严禁调换子控制器执行顺序！

#### Commit 6b · 拆分 `audioEngine.ts`（845 行 → `src/engines/audio/*` + 兼容门面）

1. **文件规划**：
   - `[NEW]` `src/engines/audio/proceduralAmbience.ts`：`ProceduralHandle`、`createNoiseBuffer`、`startProceduralPreset`
   - `[NEW]` `src/engines/audio/ambientTrackController.ts`：管理程序化预设与自定义环境音 `HTMLAudioElement` / `ObjectURL` 切换、淡出定时器；释放元素时补齐 `el.src = ''`
   - `[NEW]` `src/engines/audio/musicTrackController.ts`：管理 `lofiSynth` 与自定义音乐 `HTMLAudioElement` 切换、Seek、单曲循环、350ms 进度广播及 `ended` 通知；释放元素时补齐 `el.src = ''`
   - `[NEW]` `src/engines/audio/speechTrackController.ts`：管理 `playSpeechBlob`（Web Audio `decodeAudioData` 优先、`HTMLAudioElement` 降级）、`speechPlaySeq` 并发取消、`stopSpeech`、`getSpeechLevel`（`AnalyserNode` RMS × 4.2 归一化）
   - `[MOD]` `src/engines/audioEngine.ts`：维护延迟创建的 `AudioContext` 与主混音图（`ambientGain` + `musicGain` → `duckingGain` → `masterGain`；`speechGain` → `speechAnalyser` → `masterGain` → `destination`），保留 `AudioEngine` 类全部公开方法签名与 `export const audioEngine = new AudioEngine()` 单例。
   - **行为等价提醒**：保持 `pulseGentleCue` 与 `playSpeechBlob` 降级分支的现有音量赋值逻辑不变，不暗改增益曲线。

#### 验收标准与建议 Commit
- **既有 `src/engines/companionRigEngine.test.ts` 在零修改前提下 6 项几何与稳态测试 100% 通过**；
- 新增 `hairPhysics.test.ts` 与 `behaviorController.test.ts` 全部通过；
- 执行 `npm run lint`、`npm test`、`npm run build` 全绿；
- Commit 建议：
  - `refactor(rig): modularize companionRigEngine internals behind compatible facade`
  - `refactor(audio): decompose audioEngine into track controllers behind singleton facade`

---

### Phase 7 · 非首屏重型组件 `React.lazy` 懒加载与 Vite 构建分包

#### 1. 目标与边界
将 6 个非首屏打开的重型面板转为按需异步加载，配合 Vite `manualChunks` 拆分第三方依赖包，彻底消除 `> 500 kB` 构建告警，同时确保在 Tauri 离线窗口与严格生产 CSP 下零闪烁、零报错运行。

#### 2. 文件改动清单
- `[MOD]` `src/App.tsx`
- `[MOD]` `src/components/companion/CompanionStage.tsx`
- `[MOD]` `src/components/StoryModal.tsx`（补齐 `export default StoryModal`）
- `[MOD]` `src/components/InsightsModal.tsx`（补齐 `export default InsightsModal`）
- `[MOD]` `src/components/RigDebugPanel.tsx`（补齐 `export default RigDebugPanel`）
- `[MOD]` `vite.config.ts`

#### 3. 代码级实施规范
1. **6 个异步懒加载组件接入**：
   - 在 `CompanionStage.tsx` 中：`const LazyRigDebugPanel = lazy(() => import('../RigDebugPanel'));`（仅当 `debugOpen === true` 时挂载）；
   - 在 `App.tsx` 中：对 `ProductivityDrawer`、`AmbiencePopover`、`SpaceSettingsPopover`、`InsightsModal`、`StoryModal` 使用 `React.lazy` 动态导入（`TimerPopover` 体量较小且与角落时钟高频联动，可保留静态或一并懒加载）。
2. **Tauri 离线零闪烁 `Suspense` 范式**：
   - 采用**条件判断在外、`Suspense` 在内、`fallback={null}`** 模式：
     ```tsx
     {storyOpen && (
       <Suspense fallback={null}>
         <LazyStoryModal ... />
       </Suspense>
     )}
     ```
   - 原理：Tauri 本地自定义协议与同源缓存加载 chunk 仅需数毫秒，`fallback={null}` 避免插入 1 帧突兀的 Loading 遮罩闪烁；组件挂载瞬间直接触发根节点自带的 `.cs-panel-enter`（210ms 柔和上浮淡入），视觉质感与静态打包 100% 一致。
3. **首屏后空闲静默预热（Idle Prefetch）**：
   - 在 `App.tsx` 中，当 `!loading && !error` 后延迟 2000ms（优先使用 `requestIdleCallback`，降级 `window.setTimeout`），后台静默预热常用面板：`void import('./components/productivity/ProductivityDrawer')` 与 `void import('./components/ambience/AmbiencePopover')`。**注意：绝不预热开发者专用的 `RigDebugPanel`**。
4. **`vite.config.ts` 配置 `manualChunks`**：
   ```ts
   import { defineConfig } from 'vite';
   import react from '@vitejs/plugin-react';
   // @ts-expect-error Dev-only pure-Node middleware script
   import { lofiTtsDevPlugin } from './scripts/viteTtsMiddleware.mjs';

   export default defineConfig({
     plugins: [react(), lofiTtsDevPlugin()],
     build: {
       rollupOptions: {
         output: {
           manualChunks(id) {
             if (!id.includes('node_modules')) return undefined;
             if (
               id.includes('/react/') ||
               id.includes('/react-dom/') ||
               id.includes('/scheduler/') ||
               id.includes('\\react\\') ||
               id.includes('\\react-dom\\') ||
               id.includes('\\scheduler\\')
             ) {
               return 'vendor-react';
             }
             if (id.includes('dexie') || id.includes('zustand')) {
               return 'vendor-storage';
             }
             if (id.includes('lucide-react') || id.includes('@tauri-apps')) {
               return 'vendor-ui';
             }
             return undefined;
           },
         },
       },
     },
   });
   ```
   *(注：Windows 下 Rollup 模块 `id` 可能为正斜杠或反斜杠，匹配条件需兼容或统一 `id.replace(/\\/g, '/')` 处理。)*

#### 4. 验收标准与建议 Commit
- `npm run build` 输出中**不再出现 `Some chunks are larger than 500 kB` 告警**，记录重构后 `index-*.js` 与各异步 chunk 体积对比；
- 执行 `npm run lint`、`npm test`、`Push-Location src-tauri; cargo test; Pop-Location` 全部通过；
- 若具备桌面构建环境，执行 `npm run build:desktop` 并在打包产物中逐一点开「声景与窗外」「待办与日记」「羁绊故事」「日历与成就」「设置」及 `Ctrl+Shift+L` 骨骼调参面板，确认生产 CSP 下零报错；
- Commit 建议：`perf(build): lazy-load heavy panels and split vendor chunks in Vite`

---

## 五、明确不做清单（Out of Scope Guardrails）

执行重构过程中遇到以下内容请**保持原样，切勿超范围改动**：

1. **不碰双端 TTS 代理**：`src-tauri/src/tts.rs` 与 `scripts/viteTtsMiddleware.mjs` 完全只读。
2. **不拆 `AmbientParticlesCanvas.tsx`（618 行）**：该组件为高内聚的单画布 60fps 粒子渲染循环，无外部业务耦合，强行拆分为多文件粒子子类收益极低。
3. **不升 Dexie v4、不拆分或合并现有 5 个 Zustand Store**：不改变任何 IndexedDB 表结构与 localStorage 顶层持久化结构。
4. **不引入任何新 npm 依赖**：不引入外部状态机、路由、UI 组件库或动画库。
5. **不改骨骼渲染管线与任何剧本/对话配置**：不迁移 WebGL / Worker，不改动 `src/config/companionStory.ts`、`src/config/companionDialogues.ts`、`public/art/**` 与 `scripts/generate-rig-variants.mjs`。
6. **不夹带音频增益微调**：`audioEngine.ts` 中 `playSpeechBlob` 降级分支的 `el.volume` 与 `pulseGentleCue` 主总线包络保持现状，遵守严格行为等价红线。

---

## 六、总验收核对表（Definition of Done Checklist）

全部阶段执行完毕后，逐项勾选核验：

- [ ] **类型检查**：`npm run lint`（`tsc --noEmit`）零错误，全库零新增 `any`、零遗留 `TODO`/`FIXME`
- [ ] **前端单测**：`npm test` 全部通过（既有 11 文件 / 42 项测试断言零删减，且新增 `date`、`useCornerTimerReadout`、`usePanelNavigation`、`useTimerOrchestrator`、`useSpaceStore`、`hairPhysics`、`behaviorController` 单测全绿）
- [ ] **Rust 单测**：`cd src-tauri && cargo test` 通过
- [ ] **构建分包**：`npm run build` 零错误、零 `> 500 kB` chunk 告警，`RigDebugPanel`、`StoryModal`、`InsightsModal`、`SpaceSettingsPopover`、`AmbiencePopover`、`ProductivityDrawer` 均已拆为独立异步 chunk
- [ ] **重渲染消除**：番茄钟/正计时运行期间，`App`、`AmbienceLayer`、`CompanionStage`、`SpaceHudBar`、`MiniMusicPlayer` 及非待办 Tab 下的 `ProductivityDrawer` 均无秒级重渲染；`CornerClock` 的 10s 时钟定时器不再每秒销毁重建
- [ ] **红线复核**：
  - [ ] `git diff src-tauri/src/tts.rs scripts/viteTtsMiddleware.mjs` 输出为空（零改动）
  - [ ] `src-tauri/tauri.conf.json` 中 `identifier` 仍为 `com.lofichillspace.app`，生产 `csp` 未放宽
  - [ ] `src/db/database.ts` 仍为 Dexie `version(3)` 且表索引一字未改
  - [ ] 4 个 Zustand `persist` `name` 一字未改，老用户 `lofi-space-xiaoyu-hair` / `lofi-space-xiaoyu-glasses` 可无损自动迁移，备份导出 `customApiKey` 仍严格置空脱敏
