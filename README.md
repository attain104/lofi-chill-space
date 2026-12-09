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
- **陪伴角色与状态演出（已就绪）**：第一人称“远程共作连线”视角——书桌前伙伴「小屿」随状态自然切换**专注伏案写字**、**定时轻声翻页**、**小憩捧杯喝茶**与**空闲闭目打盹**四种姿态；支持点击书桌黄铜台灯开关暖光、随 Lo-Fi 音乐轻晃节拍，在番茄钟小憩、开启专注或完成待办时弹出轻对话气泡与可交互日常话题。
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
  - **语音叙事轨与自动闪避（Audio Ducking，底层已就绪）**：当陪伴角色开口对话或播放有声故事时，自动平滑压低背景 Lo-Fi 与环境白噪音，对话结束后柔和恢复。

### 4. 「现实专注 → 羁绊成长与故事解锁」闭环（核心玩法，已就绪）
- **机制即叙事**：不设惩罚机制；每次完成番茄钟/目标（+15~38 EXP）、累计陪伴时长（+1 EXP/分）、完成待办（+8 EXP）或小憩闲聊（+5 EXP），都会沉淀为羁绊经验（Bond EXP）。
- **休息间隙轻互动**：在番茄钟休息时段可与小屿闲聊，听取日常心事、创作灵感或温暖鼓励并回应话题。
- **渐进式内容解锁**：Lv.1~Lv.5 逐步解锁 5 话 ADV 轻视觉小说故事章节（支持逐字打字机、分支回应与可选系统语音朗读 + Audio Ducking 压低伴奏）、2 套新窗景（Lv.2「樱吹暮色」、Lv.4「冬夜暖炉」）与 Lv.3 限定 Lo-Fi 乐曲「星夜慢板」。

---

## 三、当前工程底座（已完成核心引擎搬运与解耦）

项目采用现代、极简、零冗余依赖的本地优先（Local-First）技术栈：**Vite 6 + React 18 + TypeScript 5.7 (Strict) + Tailwind CSS 3 + Zustand 5 + Dexie 4 (IndexedDB)**。

### 目录结构与已就绪模块

```text
D:\lofi-chill-space
├── public/
│   └── art/
│       ├── scenes/                  # 6 套吉卜力手绘水粉窗外风景 WebP（雨巷/远山/竹院/星湖/樱暮/雪林）
│       └── companion/               # 书桌伙伴「小屿」3 套透明分层姿态 + 眨眼差分 WebP（伏案/捧杯/打盹）
├── src-tauri/                       # Tauri v2 桌面端外壳（系统托盘、窗口置顶、小窗伴学与图标资源）
├── src/
│   ├── config/
│   │   ├── themes.ts                # 四套室内色温主题（黄昏暖灯 / 深夜星窗 / 晴昼暖纸 / 雨后雾竹）
│   │   ├── lofiTracks.ts            # 内置 5 首 Lo-Fi 轻律动曲目配置（含 Lv.3 解锁曲）与歌单构建器
│   │   ├── companionDialogues.ts    # 伙伴「小屿」小憩对话树、日常话题与情景鼓励语库
│   │   └── companionStory.ts        # 羁绊等级 Lv.1~5 成长曲线、解锁奖励与 5 话 ADV 故事脚本
│   ├── types/
│   │   └── index.ts                 # 纯净领域模型（FocusSession / Ambience / Timer / Todo / Memo / CompanionProgress）
│   ├── db/
│   │   ├── database.ts              # ChillSpaceDB (Dexie v2)：含 sessions, ambienceAssets, achievements, todos, memos, diaries, companion 表
│   │   ├── sessionsRepo.ts          # 专注陪伴会话持久化读写
│   │   ├── ambienceRepo.ts          # 自定义音频与壁纸 Blob 本地存储
│   │   ├── achievementsRepo.ts      # 成就进度持久化
│   │   ├── todosRepo.ts             # 待办增删改 + 专注时长 / 番茄数原子累加与归零修正
│   │   ├── memosRepo.ts             # 便签持久化
│   │   ├── diariesRepo.ts           # 按日期索引的窗前日记持久化
│   │   └── companionRepo.ts         # 羁绊等级、经验与章节阅读进度持久化
│   ├── engines/                     # 与 React 完全解耦的纯 TypeScript 核心引擎
│   │   ├── audioEngine.ts           # Web Audio 三轨独立混音器（自然白噪音轨 + Lo-Fi 音乐轨独立启停 + 语音轨 Audio Ducking）
│   │   ├── lofiSynth.ts             # 纯 Web Audio 前瞻调度 Lo-Fi 电钢/磁带和弦合成器
│   │   ├── chime.ts                 # 零外部音频资源的泛音颂钵轻提示音合成器
│   │   ├── sessionTracker.ts        # 陪伴会话追踪器（30s 心跳存档、专注保活与休眠超长跨度保护）
│   │   ├── weatherThemeEngine.ts    # 本地时段 / Open-Meteo 实时天气自动色温与窗景匹配引擎
│   │   ├── analyticsEngine.ts       # 陪伴统计引擎（今日/累计时长、月度打卡日历、14 日趋势、各窗景时长分布）
│   │   └── achievementEngine.ts     # 类 Steam 成就评估与解锁引擎（含隐藏彩蛋成就）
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
│       ├── AmbienceLayer.tsx        # 全屏吉卜力窗景视差舞台 + 主题氛围光影
│       ├── CompanionStage.tsx       # 中央吉卜力书桌陪伴舞台、姿态差分切换、台灯暖光与小憩对话气泡
│       ├── AmbientParticlesCanvas.tsx # 60fps Canvas 雨滴/落叶/樱花/飘雪/星轨与点击涟漪粒子
│       ├── SpaceHudBar.tsx          # 精简顶部协作状态栏（小窗模式下自动收束为极简悬浮角标）
│       ├── SpaceSettingsPopover.tsx # 空间设置面板（手/时/天气主题联动、伙伴与台灯、时钟偏好）
│       ├── CornerClock.tsx          # 角落手绘番茄进度卡片与磨砂时钟（支持小窗防重叠紧凑态）
│       ├── TomatoIcons.tsx          # 手绘水彩风番茄 SVG 图标与收获队列组件
│       ├── AmbiencePopover.tsx      # 「自然声景 / Lo-Fi 音乐 / 窗外风景」三分页独立混音控制面板
│       ├── TimerPopover.tsx         # 番茄钟/正计时参数、今日番茄收获与提醒强度面板
│       ├── ReminderOverlay.tsx      # 柔和边缘光晕、番茄收获弹窗与正计时休眠/挂机核验弹窗
│       ├── InsightsModal.tsx        # 陪伴打卡日历（可点击联动日记）、番茄收获篮与成就陈列馆
│       ├── ProductivityDrawer.tsx   # 右侧「待办清单 + 随手便签 + 窗前日记」玻璃态抽屉
│       ├── MiniMusicPlayer.tsx      # 边缘轻量 Lo-Fi 音乐播放器胶囊（支持小窗紧凑态与跑马灯）
│       ├── MarqueeText.tsx          # 溢出自动平缓滚动曲目名组件
│       ├── StoryModal.tsx           # 羁绊等级总览与 5 话 ADV 轻视觉小说故事阅读器
│       ├── BondLevelToast.tsx       # 羁绊升级与新内容解锁通知卡片
│       └── AchievementToast.tsx     # 右下/左下角成就解锁通知卡片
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
   - 接入 Tauri v2 打包为超轻量 Windows 桌面应用（独立免安装 `.exe` 仅 `10.76 MB`，NSIS 安装包 `3.48 MB`，MSI 安装包 `4.65 MB`），并配置严格生产 CSP。
   - 支持系统托盘菜单（显示主窗口 / 窗口置顶 / 退出）与桌面端专属顶栏按钮（窗口置顶与托盘状态双向实时同步、一键切换 `480×360` 角落小窗伴学模式）。

---

## 五、本地开发与构建

```bash
# 进入新项目目录
cd D:\lofi-chill-space

# 安装依赖（已安装可直接跳过）
npm install

# 启动开发服务器
npm run dev

# 类型检查
npm run lint

# 运行单元测试（Vitest）
npm test

# 生产环境构建（Web）
npm run build

# 打包为 Windows 桌面应用（输出在 src-tauri/target/release/）
npm run build:desktop
```
