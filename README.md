# Lo-Fi Chill Space · 放松时光陪伴空间

一款将**「实用工作/学习辅助工具（番茄钟 / 待办 / 便签）」**与**「Lo-Fi 声景陪伴 + 渐进式故事叙事」**深度融合的沉浸式桌面/Web 陪伴应用。

> **核心设计参考**：《放松时光：与你共享Lo-Fi故事》（*Chill with You: Lo-Fi Story*）  
> **设计哲学**：告别冰冷工具与高压内卷，用「远程协作通话」般的温暖陪伴感、柔和的窗外风景与 Lo-Fi 旋律，让现实中的每一次专注都自然沉淀为羁绊与故事。

---

## 一、项目背景与产品定位

本项目从早期原型（`D:\clocktrial`）演进而来，在立项上明确选择了**「纯粹的陪伴式专注空间 + 轻叙事」路线**：

- **彻底剥离无关包袱**：移除了原项目中占中心画面的白底长文电子书卡片、外语划词查词典、生词高亮切分及双语段落对齐编辑器。
- **反转视觉主次关系**：屏幕中央不再被文档遮挡，而是完整让位给**「窗外动态风景 + 书桌前陪伴角色演出舞台」**；所有效率工具均收敛为四周边缘半透明、无操作自动淡出的轻量 HUD 挂件，既适合全屏沉浸，也适合缩小窗口挂在屏幕一角当“自习连线伴侣”。

---

## 二、核心功能需求规划

### 1. 「协作通话」式陪伴主舞台
- **全屏动态窗外风景**：支持切换雨窗、薄雾远山、竹院、深夜星野等多层视差场景（及后续随剧情解锁的新窗景），具备柔和光影、粒子动效与无操作界面自动隐退（Idle Fade）。
- **陪伴角色与 2.5D 类 Live2D 骨骼演出（v0.2.0 全新升级）**：第一人称沉浸式窗前书房前景——实木书桌、木窗框、纱帘与桌景静物稳稳落底纹丝不动，透过 55% 原生透明开窗无缝呈现 6 套窗外风景；书桌前伙伴「小屿」由 **28 层 0px 像素对齐原生透明 RGBA WebP（全套仅 581.2 KB）+ 纯前端 2.5D 骨骼物理引擎**实时驱动，支持：
  - **4 套动作姿态差分**：放松待机、专注执笔写字、休息双手捧茶（桌面茶杯自动隐藏，活水汽无缝切至手心杯沿升起）、托腮打盹；
  - **5 套表情与 60fps 生命微动**：温柔 / 弯眼笑 / 害羞腮红 / 困倦 / 微惊，配合鼠标瞳孔视线追踪、快闭慢开自然眨眼、对话气泡开口微动、非对称呼吸与前发/左右鬓角/后发独立二阶阻尼弹簧物理；
  - **模块化换装与交互**：支持 **经典丸子头 ↔ 温柔披肩长发** 发型热切换、**金丝圆眼镜** 佩戴开关、点击黄铜台灯切换真实亮/灭灯态与暖光浮尘，以及内置 **`Live2D-Style Rig Viewer`** 可视化调参面板（顶栏右侧画板键 / 悬停小屿 600ms 浮现「✎ 装扮」标签 / `Ctrl+Shift+L` / `?rigDebug=1`）。
- **小窗角落挂机友好**：响应式 HUD 布局，方便缩小浏览器窗口或后续通过 Tauri / Electron 打包为置顶桌面小窗。

### 2. 四角模块化生产力工具箱
- **番茄钟与正计时器（已就绪）**：支持番茄工作法（专注 ↔ 小憩循环）、自由正计时与静默陪伴三种节律；支持非阻塞边缘呼吸光晕提醒或弹窗提醒。
- **待办事项清单 To-Do List（已就绪）**：右侧玻璃态抽屉，回车快速添加、双击重命名、勾选完成与「已完成」折叠区；点击准星即可将任务设为「当前专注任务」，番茄钟专注阶段 / 正计时期间每秒累计专注时长并记入该任务，完成一轮番茄额外记 🍅；角落时钟同步显示当前任务。
- **随手便签 / 备忘录 Memo（已就绪）**：快速记录灵感、草稿或琐事，支持置顶、自动增高输入框与 450ms 防抖本地实时保存（切后台 / 关闭页面时强制落盘）。
- **打卡日历与类 Steam 成就陈列馆（已就绪）**：左侧/弹窗查看每日共度时长、近 14 日趋势、当月打卡日历热力点阵，以及常规里程碑与深夜/心流隐藏彩蛋成就。

### 3. 高自由度 Lo-Fi 音乐与自然环境混音
- **多音轨独立混音（已就绪）**：
  - **环境音轨**：内置纯 Web Audio 实时合成的自然白噪音（细雨、林风、壁炉、夜风），支持导入自定义环境音。
  - **Lo-Fi 音乐轨（已就绪）**：独立音量控制与内置 4 首纯 Web Audio 合成 Lo-Fi 轻律动（黄昏电钢、雨窗爵士、深夜磁带、晨雾清茶），支持批量导入本地音频组成统一歌单队列，提供播放/暂停、上一首/下一首、列表循环/单曲循环/随机播放、进度拖拽与曲目名跑马灯滚动显示。
  - **AI 语音叙事轨、本地缓存与声波口型同步（已就绪）**：默认开箱即用免 API Key 的**微软 Edge 中文神经音**（晓伊 / 晓晓 / 晓臻 / 云希），并支持在设置中一键切换 **OpenAI 兼容接口**（硅基流动 CosyVoice2 / OpenAI / 中转）、**本地 REST 语音服务**（GPT-SoVITS / CosyVoice / IndexTTS）或系统语音兜底；所有合成音频自动写入 IndexedDB 本地 LRU 缓存（上限 150 条，重复台词 0ms 离线秒播），播报时自动触发 **Audio Ducking** 柔和压低背景伴奏，并通过 Web Audio `AnalyserNode` 实时声波幅度驱动小屿 2.5D 口型同步。

### 4. 「现实专注 → 羁绊成长与故事解锁」闭环（核心玩法，已就绪）
- **机制即叙事**：不设惩罚机制；每次完成番茄钟/目标（+15~38 EXP）、累计陪伴时长（+1 EXP/分）、完成待办（+8 EXP）或小憩闲聊（+5 EXP），都会沉淀为羁绊经验（Bond EXP）。
- **休息间隙轻互动**：在番茄钟休息时段可与小屿闲聊，听取日常心事、创作灵感或温暖鼓励并回应话题。
- **渐进式内容解锁**：Lv.1~Lv.5 逐步解锁 5 话 ADV 轻视觉小说故事章节（支持逐字打字机、分支回应与 AI 神经音轻声朗读 + Audio Ducking 压低伴奏）、2 套新窗景（Lv.2「樱吹暮色」、Lv.4「冬夜暖炉」）与 Lv.3 限定 Lo-Fi 乐曲「星夜慢板」。

---

## 三、当前工程底座（已完成核心引擎搬运与解耦）

项目采用现代、极简、零冗余依赖的本地优先（Local-First）技术栈：**Vite 6 + React 18 + TypeScript 5.7 (Strict) + Tailwind CSS 3 + Zustand 5 + Dexie 4 (IndexedDB)**。

### 目录结构与已就绪模块

```text
D:\lofi-chill-space
├── docs/
│   └── ui-rebuild/                  # 「和纸文具 × 雕塑黄铜」UI 重建设计规范（DESIGN_SPEC.md）与分阶段任务书（HANDOFF.md）
├── public/
│   └── art/
│       ├── scenes/                  # 6 套吉卜力手绘水粉窗外风景 WebP（雨巷/远山/竹院/星湖/樱暮/雪林）
│       ├── rig/                     # v0.2.0 28 层 0px 对齐 2.5D 类 Live2D 原生透明 WebP 资产（窗房/亮灭台灯/4 姿态/3 层眼眶遮罩/7 表情贴片/双发型/眼镜，总计 581.2 KB）
│       └── companion/               # 故事阅读器立绘与旧版书桌姿态 WebP
├── scripts/
│   ├── generate-rig-variants.mjs    # Nano Banana 3 官方 API 0px 坐标锁定差分扩展脚本（发型/姿态/穿搭）
│   ├── lint-ui.mjs                  # 零依赖 UI Token 防回退守卫（拦截硬编码 bg-black/white、palette 拼接与旧别名）
│   └── viteTtsMiddleware.mjs        # Vite 开发态零依赖 Edge Neural (Sec-MS-GEC v2) 与 HTTP TTS 本地代理中间件
├── src-tauri/                       # Tauri v2 桌面端外壳（系统托盘、窗口置顶、小窗伴学、Rust 原生 Edge/HTTP AI 语音合成 tts.rs）
├── src/
│   ├── config/
│   │   ├── themes.ts                # 四套室内色温主题（黄昏暖灯 / 深夜星窗 / 晴昼暖纸 / 雨后雾竹）
│   │   ├── lofiTracks.ts            # 内置 5 首 Lo-Fi 轻律动曲目配置（含 Lv.3 解锁曲）与歌单构建器
│   │   ├── companionDialogues.ts    # 伙伴「小屿」小憩对话树、日常话题与情景鼓励语库
│   │   └── companionStory.ts        # 羁绊等级 Lv.1~5 成长曲线、解锁奖励与 5 话 ADV 故事脚本
│   ├── types/
│   │   └── index.ts                 # 纯净领域模型（FocusSession / Ambience / Timer / Todo / Memo / CompanionProgress / VoiceSettings）
│   ├── db/
│   │   ├── database.ts              # ChillSpaceDB (Dexie v3)：含 sessions, ambienceAssets, achievements, todos, memos, diaries, companion, voiceCache 表
│   │   ├── sessionsRepo.ts          # 专注陪伴会话持久化读写
│   │   ├── ambienceRepo.ts          # 自定义音频与壁纸 Blob 本地存储
│   │   ├── achievementsRepo.ts      # 成就进度持久化
│   │   ├── todosRepo.ts             # 待办增删改 + 专注时长 / 番茄数原子累加与归零修正
│   │   ├── memosRepo.ts             # 便签持久化
│   │   ├── diariesRepo.ts           # 按日期索引的窗前日记持久化
│   │   ├── voiceCacheRepo.ts        # AI 语音 MP3 本地缓存仓库（IndexedDB LRU 150 条）
│   │   ├── backup.ts                # 本地 JSON 备份导出/导入（自动脱敏私有 TTS API Key）
│   │   └── companionRepo.ts         # 羁绊等级、经验与章节阅读进度持久化
│   ├── engines/                     # 与 React 完全解耦的纯 TypeScript 核心引擎
│   │   ├── audioEngine.ts           # Web Audio 三轨独立混音器（自然白噪音 + Lo-Fi 音乐 + AI 语音轨、Audio Ducking 与实时声波 RMS 采样）
│   │   ├── voiceEngine.ts           # 统一 AI 语音编排引擎（Edge 神经音 / OpenAI 兼容 / 本地 REST / 系统兜底、缓存与并发取消控制）
│   │   ├── lofiSynth.ts             # 纯 Web Audio 前瞻调度 Lo-Fi 电钢/磁带和弦合成器
│   │   ├── chime.ts                 # 零外部音频资源的泛音颂钵轻提示音合成器
│   │   ├── sessionTracker.ts        # 陪伴会话追踪器（30s 心跳存档、专注保活与休眠超长跨度保护）
│   │   ├── weatherThemeEngine.ts    # 本地时段 / Open-Meteo 实时天气自动色温与窗景匹配引擎
│   │   ├── analyticsEngine.ts       # 陪伴统计引擎（今日/累计时长、月度打卡日历、14 日趋势、各窗景时长分布）
│   │   ├── achievementEngine.ts     # 类 Steam 成就评估与解锁引擎（含隐藏彩蛋成就）
│   │   ├── companionRigTypes.ts     # 2.5D 骨骼参数、图层清单与模块化差分（动作/表情/发型/配饰）类型定义
│   │   └── companionRigEngine.ts    # 纯 TypeScript 2.5D 类 Live2D 骨骼渲染引擎（视差转头、瞳孔追踪、二阶弹簧物理、声波口型同步与桌面光雾）
│   ├── store/
│   │   ├── useSpaceStore.ts         # 空间外观、时间/天气自动主题、角落时钟位置与空闲淡出设置
│   │   ├── useAmbienceStore.ts      # 独立双音轨播放状态、声景预设与窗景持久化
│   │   ├── useTimerStore.ts         # 基于真实时间戳的防漂移番茄钟/正计时状态机 + 休眠/挂机保护
│   │   ├── useProductivityStore.ts  # 待办 / 便签 / 日记状态、专注任务绑定与防抖批量落盘
│   │   └── useBondStore.ts          # 羁绊等级、EXP 累加（含历史回填）、解锁项与升级提示队列
│   ├── hooks/
│   │   ├── useIdleState.ts          # 键鼠静默检测，驱动四角 HUD 自动呼吸隐退
│   │   └── useCompactViewport.ts    # 小窗 / 窄屏自动检测，驱动角落伴学紧凑布局
│   └── components/
│       ├── ui/                      # 零依赖「和纸文具 × 雕塑黄铜」基础组件库（Surface / Button / IconButton / Seal / SegmentedControl / TactileSwitch / AnalogSlider / Stepper / Select / Toast / ToastHost / DeskObjectPlate）
│       ├── AmbienceLayer.tsx        # 全屏吉卜力窗景视差舞台 + 主题氛围光影
│       ├── companion/               # CompanionStage 沉浸式书桌舞台、悬停「装扮」标签与 CompanionBubble 对话气泡
│       ├── CompanionRigCanvas.tsx   # 16:9 贴底落稳高帧率 2.5D 骨骼画布、实时语音声波口型输入与像素级精准点击热区（台灯/角色/笔记/茶杯）
│       ├── RigDebugPanel.tsx        # 内置 Live2D-Style Rig Viewer（全参数滑块、差分热切换、动作触发、图层检视与 JSON 导出）
│       ├── AmbientParticlesCanvas.tsx # 60fps Canvas 雨滴/落叶/樱花/飘雪/星轨与点击涟漪粒子
│       ├── SpaceHudBar.tsx          # 左书桌铭牌 + 右纯图标琴键 Dock（小窗合并为左侧迷你状态点 + 右侧 [声景][待办][计时] ┆ [⋯] 菜单）
│       ├── settings/                # SpaceSettingsPopover 及 5 个设置分区（色温天气 / 伙伴台灯 / AI 语音 / 时钟淡出 / 本地备份）
│       ├── CornerClock.tsx          # 基于 DeskObjectPlate 的 12 刻度模拟表盘器物底座（支持左右镜像与小窗 44px 正圆态）
│       ├── TomatoIcons.tsx          # 手绘水彩风番茄 SVG 图标与收获队列组件
│       ├── ambience/                # AmbiencePopover 及「自然声景 / Lo-Fi 音乐 / 窗外风景」三分页混音面板
│       ├── TimerPopover.tsx         # 番茄钟/正计时参数（SegmentedControl + Stepper + Select）、今日番茄收获与提醒方式面板
│       ├── ReminderOverlay.tsx      # 底部正中 reminder 通道轻提醒胶囊、番茄收获弹窗与正计时休眠/挂机核验弹窗
│       ├── InsightsModal.tsx        # 陪伴打卡日历（可点击联动日记）、番茄收获篮与成就陈列馆（tabs 下划线切换）
│       ├── productivity/            # ProductivityDrawer 右侧「待办清单 + 随手便签 + 窗前日记」和纸抽屉
│       ├── MiniMusicPlayer.tsx      # 基于 DeskObjectPlate 的 6s 慢转黑胶器物底座（原地暂停 + 底部 2px 进度线 + 小窗悬停胶囊提示）
│       ├── MarqueeText.tsx          # 溢出自动平缓滚动曲目名组件
│       ├── StoryModal.tsx           # 羁绊等级总览与 5 话 ADV 轻视觉小说故事阅读器（集成 AI 语音轻声朗读与 Audio Ducking）
│       ├── BondLevelToast.tsx       # 顶部正中 notice 通道羁绊升级胶囊通知（带左侧丝带、4.5s 自动关闭与悬停暂停）
│       └── AchievementToast.tsx     # 顶部正中 notice 通道成就解锁胶囊通知（带迷你印章图标、4.5s 自动关闭与悬停暂停）
└── package.json
```

---

## 四、后续迭代路线图（Roadmap）

1. **Milestone 1：右侧生产力挂件（To-Do & Memo）✅ 已完成**
   - `todosRepo.ts` / `memosRepo.ts` + `useProductivityStore`；右侧可折叠「待办清单 + 随手便签」玻璃态抽屉。
   - 番茄钟 / 正计时可绑定当前专注的 To-Do 项（抽屉准星或计时面板「专注于」下拉），会话记录同步写入 `linkedTodoId`。
2. **Milestone 2：内置 Lo-Fi 音乐播放器升级 ✅ 已完成**
   - `lofiTracks.ts` + `lofiSynth.ts` 提供 4 首内置合成 Lo-Fi 曲目，并与本地导入音频合并为统一歌单队列。
   - `audioEngine.ts` 与 `useAmbienceStore.ts` 支持独立音乐播放/暂停、上一首/下一首、列表循环/单曲循环/随机播放与进度拖拽。
   - 新增边缘 `MiniMusicPlayer` 胶囊与 `AmbiencePopover` 内嵌歌单控制面板，支持曲目名溢出跑马灯滚动显示。
3. **Milestone 3：陪伴角色演出层与休息互动 ✅ 已完成**
   - `CompanionStage.tsx`：中央书桌伙伴「小屿」分层 WebP 姿态舞台（专注伏案、小憩捧杯喝茶、空闲打盹、随机眨眼差分）叠加 Canvas 茶气蒸腾与台灯浮尘特效，支持点击开关黄铜台灯暖光及顶栏一键收起/恢复伙伴。
   - `companionDialogues.ts`：番茄钟进入 `break` 小憩阶段自动弹出日常话题气泡与可交互回复选项，同时支持点击闲聊、开启专注与完成待办时的轻量鼓励气泡。
4. **Milestone 4：羁绊等级与 Lo-Fi 故事章节系统 ✅ 已完成**
   - `companionRepo.ts` + `useBondStore.ts` + `companionStory.ts`：实现 Lv.1~5 羁绊成长（支持历史会话 EXP 自动回填）、完成番茄/待办/小憩互动/时长积累经验与升级通知。
   - 新增 `StoryModal.tsx`（5 话分支交互 ADV 故事阅读器，支持可选语音朗读与 Audio Ducking）与 `BondLevelToast.tsx`。
   - 新增可解锁内容：Lv.2 窗景「樱吹暮色」、Lv.3 曲目「星夜慢板」、Lv.4 窗景「冬夜暖炉」与 Lv.5 终章里程碑。
5. **Milestone 5：桌面端封装 ✅ 已完成**
   - 接入 Tauri v2 打包为超轻量 Windows 桌面应用（独立免安装 `.exe`、NSIS 与 MSI 安装包），并配置严格生产 CSP。
   - 支持系统托盘菜单（显示主窗口 / 窗口置顶 / 退出）与桌面端专属顶栏按钮（窗口置顶与托盘状态双向实时同步、一键切换 `480×360` 角落小窗伴学模式）。
6. **Milestone 6：Nano Banana 3 分层拆件与 2.5D 类 Live2D 骨骼演出引擎（v0.2.0）✅ 已完成**
   - 基于 **Nano Banana 3** 原生 4 通道 RGBA 透明生成与 0px 坐标锁定拆件，将主舞台重构为「固定窗房书桌底座 + 28 层模块化 2.5D 骨骼角色（仅 581.2 KB）」，彻底根治整图漂浮感与静态水汽穿帮。
   - 新增纯前端 2.5D 骨骼渲染器（`companionRigEngine.ts` + `CompanionRigCanvas.tsx`）：支持分层 2.5D 深度视差、前发/左右鬓角/后发二阶阻尼弹簧物理、60fps 3 层眼眶遮罩瞳孔视线追随、三帧平滑眨眼、5 档无重影多音节自然口型动画、台灯真实明暗切换与手捧杯活水汽联动。
   - 完整解锁 **4 套动作姿态**（待机 / 专注执笔 / 休息捧茶 / 托腮打盹）、**5 套表情 + 6 枚 0px 贴片**、**双发型切换**（经典丸子头 ↔ 披肩长发）与 **金丝圆眼镜** 配饰开关，并内置 `RigDebugPanel.tsx`（`Ctrl+Shift+L` 或 `?rigDebug=1`）可视化调参面板与 `scripts/generate-rig-variants.mjs` 扩展拆层脚本。
7. **Milestone 7：小屿 AI 语音与实时声波口型同步（v0.3.0）✅ 已完成**
   - **原生双端合成代理**：Rust Tauri 后端（`src-tauri/src/tts.rs`）与 Vite 开发代理中间件（`scripts/viteTtsMiddleware.mjs`）均实现 `Sec-MS-GEC v2` 微软 Edge 神经音合成与通用 HTTP TTS 代理，在不放宽生产 CSP 的前提下零 CORS 稳定运行。
   - **混合多引擎 + 本地缓存**：新增 `voiceEngine.ts` 与 Dexie v3 `voiceCacheRepo.ts`（150 条 LRU 离线缓存），默认免 Key 使用 Edge 神经音（晓伊 / 晓晓 / 晓臻 / 云希），并支持在设置面板切换 OpenAI 兼容接口（一键填入硅基流动 CosyVoice2 / OpenAI）、本地 REST（GPT-SoVITS / CosyVoice / IndexTTS）及浏览器系统语音，支持试听、语速/音量调节与一键清缓存（备份导出自动脱敏 API Key）。
   - **全场景接入与声波口型联动**：全面接入 `CompanionStage.tsx` 日常/专注/休息/待办气泡（支持自动朗读与单句重播/停止）及 `StoryModal.tsx` 5 话故事章节；`audioEngine.ts` 新增语音轨 `AnalyserNode` 实时 RMS 采样与自动 Audio Ducking，驱动 `companionRigEngine.ts` 随真实语音波形自然开合口型。
8. **Milestone 8：「和纸文具 × 雕塑黄铜」UI 与按钮系统重建 ✅ 已完成**
   - **明暗双材质 Token 层**：`src/index.css` 与 `tailwind.config.js` 全面重构为 RGB 通道语义令牌（`data-theme` / `data-compact` / `data-idle` 桥接与单帧防反色闪烁切换），分离浅色和纸（暖棕/墨绿着色投影、纤维颗粒、白色顶部高光）与深色漆木/夜灯（通透模糊、黑硬边、暖冷墨色内高光）两套材质，以 `--cs-hover` 墨色叠加根治深色悬停不可见问题。
   - **零依赖基础组件库（`src/components/ui/`）**：落地 `Surface`、`Button`（三段黄铜渐变 `primary` / `tonal` / `outline` / `ghost` / `danger`）、`IconButton`、`Seal`、`SegmentedControl`（纯 CSS 滑块 `groove` + 下划线 `tabs`，统一全站 5 种杂乱 Tab 并支持方向键无障碍切换）、`TactileSwitch`、`AnalogSlider`、`Stepper`（长按连发与方向键）、`Select`、`Toast`、`ToastHost` 与 `DeskObjectPlate`，全库清零原生 `checkbox`/`number` 及内联 `palette.*` 拼接。
   - **主屏门面重排与防回退守卫**：`SpaceHudBar` 降噪为左铭牌 + 右纯图标琴键并执行静置 accent ≤ 3 处预算（小窗合并为 `[声景][待办][计时] ┆ [⋯]`）；`MiniMusicPlayer` 与 `CornerClock` 统一接入对称 `DeskObjectPlate`（标准 56px / 小窗 44px 圆器）；`ToastHost` 划定顶部通知与底部提醒双通道并迁移 2.5D 调参入口至右侧琴键与小屿 600ms 悬停「装扮」标签；新增 `npm run lint:ui`（`scripts/lint-ui.mjs`）防回退检查。

---

## 五、本地开发与构建

```bash
# 进入新项目目录
cd D:\lofi-chill-space

# 安装依赖（已安装可直接跳过）
npm install

# 启动开发服务器（自带本地 AI 语音代理；访问 http://localhost:5173/?rigDebug=1 或按 Ctrl+Shift+L 打开 2.5D 骨骼调参面板）
npm run dev

# 类型检查与 UI Token 防回退检查
npm run lint
npm run lint:ui

# 运行前端单元测试（Vitest）与 Rust 后端单元测试（Cargo）
npm test
cd src-tauri; cargo test; cd ..

# 生产环境构建（Web）
npm run build

# 打包为 Windows 桌面应用（输出在 src-tauri/target/release/）
npm run build:desktop

# 可选：使用 Nano Banana 3 官方 API 生成更多 0px 对齐差分图层（姿态 / 发型）
# $env:GEMINI_API_KEY="你的Key"
# node scripts/generate-rig-variants.mjs body-focus
```
