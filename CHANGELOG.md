# Changelog

本文件记录 **Lo-Fi Chill Space** 的主要功能演进与修复，格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)。

---

## [Unreleased]

### Added
- **人物模型优化双轨引擎并行落地（经典 2.5D / 方案 A · Canvas 精修 / 方案 B · WebGL2 曲面网格实时热切）**：
  - **方案 A（`canvas-enhanced` · 纯 Canvas 2D 高精骨骼与动态精修）**：新增 `src/engines/rig/canvasEnhancer.ts` 与共享链式发丝动力学 `src/engines/rig/hairWaveChain.ts`，在不增加 WebGL 上下文开销的前提下落地动态颈领下颌柔影、眼睑连续微阴影 + 台灯联动双层虹膜高光、多段重叠条带（Strip Bend）柔顺发梢甩尾与 `doze`/桌沿柔和渐变遮罩、台灯方向性轮廓暖光及 2-Bone 手臂平滑运动学补偿。
  - **方案 B（`webgl-mesh` · 100% MIT 零依赖 WebGL2/WebGL1 曲面网格蒙皮引擎）**：新增 `src/engines/rig/webgl/{meshGrid,shaders,webglRigRenderer}.ts`，自动为角色各层生成紧致 `N×N` 细分三角网格，落地 **Live2D 级 3D 球面透视转头变形（Warp Deformer，全五官严格 0px 同域锁定）**、**连续波浪发丝网格形变**、**胸廓呼吸膨胀形变（肘部/桌沿严格 0px 锚定）**、**逐像素 Alpha 梯度方向性台灯边缘光 Shader**、**柔边遮罩裁切**与**镜片斜角扫光**，支持离屏预乘 Alpha 无黑边合成、WebGL 不可用/上下文丢失无缝自动回退及资源释放。
  - **100% MIT 外部高阶网格模型协议与 A/B/C 实时对比面板**：新增 `src/engines/rig/externalModelProtocol.ts`（Schema v1 严格校验与安全路径白名单，为后续外包/高精度网格模型预留插槽）；在 `SpaceSettings`（向后兼容旧存档与 Backup Schema v2）、设置页「人物引擎」与 `RigDebugPanel` 落地 0ms 无闪烁三态切换及实机后端/网格顶点数/DrawCalls/帧耗时观测。
  - **双角色「去假发感」头发接缝与 3D 锁冠精修**：柔化小屿丸子头/长发 `bangs` 顶缘的“假发帽黑弧线”与侧发顶部硬切口，清除绘里 `hair-short-back` 顶缘 3,790+ 灰雾杂晕像素；在方案 B（WebGL2）中将后发/侧发/刘海与头骨接入同一 3D 球面弯曲并引入 `crownLockV` 顶部发冠 0px 锁死 + 跨 `u` 多发束独立微飘；在方案 A 与方案 B 中同步新增贴合额头的动态刘海落影，彻底消除整顶发帽滑动感。

### Fixed
- **2.5D 双角色穿模、抠图残缺与骨骼枢轴专项修复（7 项全量闭环）**：
  - **绘里推眼镜（`adjust_glasses`）肘部断裂、穿桌与双重鬼影修复**：修补 `public/art/packs/eri/body-idle-base.webp` 肘部 753px 对角透明裂口与残尾；清净 `public/art/packs/eri/arm-adjust-glasses.webp` 腕外 74px 白领丝与指侧 33px 肤色碎块；校准 `adjustGlassesPivot = (484, 602)` 并移除抬手 `liftDy = +14px` 脱节偏移，修正 `arm-idle-right` 交接旋转方向为向上抬起（不再下插数位屏），并拆分 `behaviorController.ts` 放手/抬手过渡时序消除 `u=0.10/0.90` 半透明重影。
  - **双角色专注态写字/打字袖口穿帮与重影修复**：重制 `public/art/rig/body-focus-base.webp` 消除握笔手外侧褐色模糊方块与前景臂双轮廓光晕，重制 `public/art/packs/eri/body-focus-base.webp` 消除黑马甲后残留的双层白袖口条并补齐干净马甲边缘。
  - **双角色托腮小憩（`doze`）手腕脱节、拇指残尖与发丝穿腕修复**：清除 `public/art/packs/eri/body-doze.webp` 腕上 58px 三角拇指残尖；将小屿与绘里 `dozeHandHeadFollowX/Y` 锁定为 `0`（配合精确腕心枢轴 `(595, 353)` / `(603, 330)` 与小幅腕倾限位）杜绝转头断腕；收紧小屿 `dozeSideHairClipY` 至 `350` 消除棕色长发透过半透明手腕羽化边缘渗色。
  - **小屿侧发发根枢轴校准**：将丸子头与长发左右侧发枢轴上移至真实发根（`bun: y=190`、`long: y=154`），消除摆动时太阳穴外侧脱节。
  - **小屿 3 件书桌道具与角色/热区零重叠**：调整 `calendar`、`candle`、`polaroid` 的 `drawRect` 与 `hitRect`，在全量 4 姿态下实现 0px 人物像素重叠且与 `lamp`/`mug`/`companion`/`notebook` 核心热区互不干扰。
  - **睡态张嘴与调参半睁眼门控修复**：`rigRenderer.ts` 在自动 `doze` 姿态严格抑制 `mouthHappy` / `mouthSurprised` 贴片防睡中张嘴；调参手动模式下 `eyeHappy` 仅在 `avgEyeOpen >= 0.72` 生效，使拖动 `eyeOpen` 滑块在 `happy` 表情下可正常呈现半睁眼。
  - **自动化回归守卫**：在 `src/engines/companionRigEngine.test.ts` 新增 5 维度穿模/动作回归测试，并通过全量 67 图层 `RIG_LAYER_BOUNDS` 零溢出审计及 **31 套件 174 项前端单测**（含 20,736 组合矩阵与 10,000 帧长跑）。

---

## [0.7.3] - 2026-12-20

### Performance & Power Saving
- **Rust 桌面端二进制与依赖瘦身**：在 `src-tauri/Cargo.toml` 启用 Release 优化配置（`lto = true`、`codegen-units = 1`、`opt-level = "s"`、`strip = true`、`panic = "abort"`）并关闭 `tokio`/`chrono`/`uuid`/`base64` 冗余默认特性；Windows x64 独立 `.exe` 由 `44.89 MiB` 降至 **`37.53 MiB`**（净减 **7.36 MiB / -16.4%**，扣除内置 35.5 MiB 离线音画后纯 Rust/Tauri 代码段瘦身约 **80%**），MSI 由 `37.40 MiB` 降至 `35.71 MiB`，NSIS 由 `36.35 MiB` 降至 `35.31 MiB`。
- **`Insights` 统计增量聚合缓存与单遍成就扫描**：新增 `FocusAnalyticsCache`（`src/engines/analyticsEngine.ts`）与 `SessionTracker` 持久化变更日志（`mutationSeq` / `getMutationsSince`），在 `useInsightsSync.ts` 消除每 30 秒心跳落盘及打开统计页时的全表 IndexedDB 扫描与 `O(N log N)` 全排序，改为 `O(1)` 增量更新、非破坏性活跃会话叠加与引用稳定快照缓存；`achievementEngine.ts` 将 13 次全表重复遍历合并为单遍零中间数组扫描；`handleDataRestored` 复用已读会话避免备份恢复双扫库。
- **低功耗 / 电池省电模式联动（主窗 + Q 版桌宠）**：新增 `src/utils/powerMode.ts` 与持久化配置 `powerSaveMode`（`auto` 智能 / `on` 省电 / `off` 全效，默认 `auto` 在拔电且电量 ≤40% 或开启系统减动时自动激活），同步设置页「节能续航」切换与实时电池状态提示（`ClockIdleSection.tsx`）；省电态自动下调 2.5D 画布至 30/15fps（持续流畅不停帧）、减半台灯浮尘与背景粒子并降粒子 DPR 至 1.0、停用视差 rAF、压低和纸模糊半径至 `6px` 并暂停装饰性 CSS 无限动画（含 `pet.html` 桌宠同步）。
- **调参面板实机 FPS 与内存基线观测**：为 `CompanionRigCanvas`、`CompanionStage` 与 `RigDebugPanel` 接入零常驻开销（仅打开调参面板时采样）的实机观测卡片，实时展示 FPS / 目标帧率、帧绘制 `avg/P95` 耗时、`ImageBitmap` 与回退图层解码显存估算（`estimateRigAssetsMemory`）及 Chromium/WebView2 JS 堆内存占用，并支持随参数 JSON 一键导出基线。

### Fixed & Upgraded
- **绘里「推眼镜（`adjust_glasses`）」真抬手动作完整修复**：拆分新增 `body-idle-base.webp` 与 `arm-idle-right.webp` 并清净 `arm-adjust-glasses.webp` 边缘黑边，在 `rigRenderer.ts` 与 `behaviorController.ts` 中落地归属躯干骨骼的肘部抬手交接、鼻梁动态追踪、镜框轻推上移（`glassesLiftY`）、严格单调斜角镜片高光扫光，以及覆盖自动/手动模式的姿态与摘镜中断门控（杜绝“第三只手”与反光倒放）。
- **2.5D 骨骼资产精修与全量 P0/P1/P2 修复**：
  - 将小屿与绘里 5 张眼部表情贴片（`half` / `cool` / `think`）改造为透明眼裂镂空并参数化眼眶裁剪偏移（`clipOffsetY`），恢复全表情 360° 实时视线追踪，消除小屿下缘漏瞳、绘里顶切虹膜及 `cool` 0.32 半透明鬼影。
  - 修补绘里 `body-focus-base.webp` 矩形挖空与 `arm-focus-pen.webp` 残留马甲色块；柔化绘里全套躯干颈部预烤 V 形下颌线并增加组合下颌位移约束；清理双人 `body-doze.webp` 重复掌指，并在 Body 骨骼空间统一裁剪小屿丸子头/长发托腮侧发防止穿腕。
  - 修复切包加载失败停帧、切包串状态、首动作丢失、旧 `whisperEvent` 重复触发、`doze` 态张嘴说话、绘里点击/调参仍微脸红、高刷屏（75/90/144Hz）帧率量化掉帧、音频 RMS 采样时机、浮尘帧率依赖、`hairPhysics=0` 残余惯性与沙漏周期跳变；新增自然微扫视、视线先行及调参面板实时参数导出与画布辅助线（31 套件 168 项单测全绿）。

---

## [0.7.2] - 2026-12-15

### Changed
- **开源合规与语音代理精简**：彻底移除依赖非官方逆向协议及 LGPL 移植算法的 Edge TTS 模块（`src-tauri/src/tts.rs`、`scripts/viteTtsMiddleware.mjs`、`src/engines/voiceEngine.ts` 与设置 UI），移除不再需要的 Rust 依赖 `tokio-tungstenite` 与 `futures-util`，保持全栈 100% MIT 开源合规；保留并强化内置 223 条 CosyVoice2 离线包、云端 OpenAI/自定义 HTTP TTS、本地开源克隆模板与系统内置语音，旧版本地配置或备份中的历史 `edge` 选项自动无痛迁移至 `offline-pack`。
- **代码与素材授权分离及文档去敏**：在 `README.md` 补充开源协议（源代码 MIT）与 `public/art/`、`public/audio/` 非商业学习素材边界及独立项目免责声明，并柔化代码注释与美术文档中的第三方作品及创作者点名表述。

---

## [0.7.1] - 2026-12-15

### Fixed
- **备份恢复跨域凭据安全隔离与磁盘同步如实反馈**：`useSpaceStore.ts` 与 `saveService.ts` 在导入脱敏备份时严格比对新旧 AI / 自定义 TTS 端点 `origin`，跨域自动清空旧本地 API Key 防密钥误发并明确提示用户重填；`save.rs`、`desktopWindow.ts` 与 `BackupRestoreSection.tsx` 完整透传磁盘快照与 `latest.json` 镜像状态，消除切换目录或磁盘写失败时的假成功提示；备份显式无选中待办（`activeTodoId: null`）时恢复后严格同步清空旧活动待办。
- **日程 Snooze 防漂移、桌面端改时/延后不漏发与跨午夜补发**：`ScheduleItem` 新增临时字段 `snoozedUntilEpochMs`（列表展示「延后至 HH:MM」），不再永久篡改每日/工作日重复日程时间；`src-tauri/src/scheduler.rs` 与 `useTimerOrchestrator.ts` 统一按完整本地时间戳评估、去重键细化至 `HH:MM` 与独立 `snooze:` 键，并补齐 2 分钟休眠宽限窗与 `23:59 → 00:00` 跨午夜补发。
- **番茄轮次待办归属更精准**：`useProductivityStore.ts` 按本轮各待办累计专注秒数结算，将完成的番茄归属本轮投入最长的任务而非最后一秒切换的任务。
- **独立 `/pet.html` 桌宠计时、角色同步与无障碍修复**：非桌面 Web 入口统一启用墙钟 1Hz 本地倒计时（消除点击开始后冻结在 `25:00`）；冷启动与 `storage` 事件自动同步主窗角色（小屿 / 绘里）；悬浮操作栏拆为 `role="button"` 同级兄弟节点消除 ARIA 嵌套；右键菜单支持窗口缩放重夹紧，普通 Web 模式隐藏无效果的「退出应用」并将「回到主空间」改为真实返回主页。
- **译词插件、AI 对话与在线语音报错治理**：云端端点缺 Key 前置拦截（仍放行免 Key 本机 Ollama/localhost），新增静态站 HTML 200 回退检测与 `401/403/404/429/超时` 错误分类；修复 `QuickTranslateModal` 长报错文本横向溢出卡片并补齐「前往配置 AI」与「重试」入口；AI 聊天离线回落同步附简洁原因与设置直达。
- **2.5D 舞台 16:10 边缘安全区、切角防空帧、绘里实时翻页钟与剧情朗读修复**：将小屿手冲壶/地球仪及绘里 DV 摄像机/黑胶唱机全部收进 16:10 可见安全区 `[78, 1266]`；`CompanionStage` 成对原子提交 `{ manifest, assets }` 消除首次切角短暂空帧；绘里桌面翻页钟新增按分钟缓存的 `flip-clock` 实时 `HH:MM` 透视数字绘制；小屿丸子头托腮态裁净压到手腕的发尾像素；`StoryModal` 离线模式跳过 48 条旁白行无意义 MP3 请求并改用 state 驱动自动续播防竞态停滞。
- **顶栏一键直切、对话气泡避让、月历对齐与易用性打磨**：`SpaceHudBar` 提升至 `z-[35]` 支持展开任意弹窗时一键直切其他面板，且故事丝带仅在有未读章节时显现；`CompanionBubble` 在右侧面板展开时自动左移避让至 `left-6` 零遮挡；`InsightsModal` 月历补齐 `日–六` 表头与月初真实星期对齐；设置面板放宽至 `w-[22.5rem]`、台灯模式补齐「自动/常亮/关闭」文字、提高暗色分段滑块对比度、统一待办文案并补充首次轻提示与首条待办自动绑定提示。

### Tests
- 新增 `src/__tests__/blindTestFixes.test.ts`（7 项前后端跨层盲测回归单测）及 `src-tauri/src/scheduler.rs` 2 项 Snooze/改时与跨午夜补发单测，总计 **167 项前端单测 + 29 项 Rust 单测**全绿通过。

---

## [0.7.0] - 2026-12-15

### Added
- **路线 D 全量离线静态语音包（223 条硅基流动 CosyVoice2-0.5B MP3，0ms 秒播）**：新增可复用静态语音生成脚本（`scripts/generate-voice-pack.mjs`，密钥严格从环境变量读取），预生成并内置全 24 话双线及隐藏剧情全部角色主线+分支回复（107 条）、全部日常书桌气泡/小憩回复（58 条）、全部 16 件书桌道具互动台词（32 条）以及专注开场/25 分钟完成/共同记忆回响/离返问候（26 条），断网免 Key 即可享受高表现力双角色离线配音；`voiceEngine.ts`、`StoryModal.tsx`、`CompanionStage.tsx` 与 `useCompanionDialogue.ts` 全线接通。
- **AI 中转站预设、角色扮演推荐模型、角色卡风格与气泡自由聊**：新增「中转站网关」厂商预设与角色扮演推荐模型快选（Claude Sonnet 4.6 / Claude 3.7 Sonnet / DeepSeek-V3 / Gemini 2.5 Flash / GPT-4.1 Mini / Qwen2.5-7B）；新增小屿/绘里各 3 套一键人设风格预设并兼容导入 SillyTavern CharaCard V2 JSON；新增 `ai.speakReplies` 独立开关（默认关闭，AI 动态对话仅文字零延迟零 TTS 消耗，支持按需点击气泡小喇叭单句朗读）；开启 AI 对话时书桌气泡底部提供轻量自由聊天输入栏。
- **首个实用专注插件「窗边译词卡片」（基于 `PluginHost`）**：新增 `builtin.quick-translate` 插件（`src/engines/plugins/quickTranslatePlugin.ts` + 懒加载 `QuickTranslateModal.tsx`，支持顶栏入口与 `Alt+D` 快捷键及设置开关），复用已配置 AI 接口提供中/英/日自动语境翻译、读音/要点/例句拆解，并支持一键复制、存入「便签」生词本或加入「待办」复习。
- **窗景三层真视差纵深**：`AmbienceLayer.tsx` 升级为远景天光（`0.4×`）、中景窗外画布（`1.0×`）与近景光束/粒子/玻璃微反光（`1.85×`）三速视差，兼顾 `interactiveBackground` 与 `prefers-reduced-motion`。
- **精简设置面板与统一「高级与调试选项」收纳**：将日常角色外观（发型 / 眼镜）前置至伙伴设置，默认隐藏顶部栏与角色悬停 2.5D 调参入口，并将 2.5D 骨骼调参器、ABCD 高级语音路线/模板、AI 高级调参/角色卡编辑器、防剧透/无数字沉浸与快捷键速查统一收纳进默认折叠的「高级与调试选项」抽屉（含 `developerMode` 开关）。
- **重构本地存档、滚动快照、自定义存档路径与桌面端原子写盘**：升级至 Schema v2（带强制完整性校验和、兼容 v1 旧存档、覆盖声景偏好与 `activeTodoId` 并严格脱敏私密 API Key 与本地 Blob 指针）；新增 Dexie v5 增量快照表 `saveSnapshots`（启动/专注完成自动滚动存档、恢复前自动留存「回滚点」与一键撤销恢复）；桌面端新增 Rust 原子磁盘持久化与自定义目录支持（`src-tauri/src/save.rs`，临时文件 `fsync` + 安全互换写入、原生 Windows 资源管理器文件夹选择框 `IFileOpenDialog` + 手填路径权限探测 + 一键恢复默认目录、仅轮转应用管理前缀、空库一键恢复与打开目录）；Web 导出优先调用 `showSaveFilePicker` 自由选路径。
- **绘里书桌沙漏道具动态化与右侧面板互斥防重叠**：为 `hourglass` 道具新增实时流沙柱、下落微粒、动态沙堆起伏、玻璃掠光与点击 180° 翻转重计动画（专注计时期间自动联动番茄进度）；`usePanelNavigation.ts` 修复先点右上角待办抽屉再点设置/声景/译词弹窗导致的右侧窗口重叠问题。

### Performance
- **2.5D 骨骼渲染与显存大幅瘦身**：新增 `src/engines/rig/layerBounds.ts` 精确裁剪 61 个透明区超 10% 的角色图层并在后台线程生成紧致 `ImageBitmap`（经逐像素校验零裁切，单包未压缩 RGBA 内存减少约 **89.5%**，切包与卸载主动 `.close()` 释放）；引入静态桌面/台灯/杯子离屏缓存画布与预烘焙径向精灵图（`src/utils/canvasSprites.ts`），消除每帧新建径向渐变与冗余全画布混合；`CompanionRigCanvas` 支持 60/30fps 自适应帧率、隐藏态 0fps 停摆与点击矩形缓存。
- **窗景视差、粒子画布与 CSS 合成降耗**：`AmbienceLayer` 鼠标视差改为收敛即停的按需 rAF，全屏鼠标光晕由 `radial-gradient` 重绘改为预绘制合成层 GPU `translate3d` 位移；`AmbientParticlesCanvas` 改用真实帧间隔 `dt`、DPR 封顶 `1.25`、自适应 30/45fps 与预烘焙精灵图，并在隐藏态自动停摆；`index.css` 与 `pet.css` 增加 `[data-page-hidden='true']` 隐藏态 CSS 动画全暂停。
- **消除每秒 React 重渲染与无谓磁盘写盘**：为四个 Zustand `persist` 仓库接入 `src/store/dedupedStorage.ts` 去重存储层（键名与 JSON 格式完全不变），消除每秒 `tick()` / `creditFocus()` 引发的同步 `localStorage.setItem`；`CompanionStage` 移除 `remainingSec` 订阅、`ReminderOverlay` 仅在激活时按需挂载、`CornerClock` 隐藏态暂停 1s 轮询、`MiniMusicPlayer` 按整秒量化更新、`useIdleState` 对活跃鼠标事件做 250ms 节流。
- **音频线程挂起、噪声缓冲缓存与语音 LRU**：`AudioEngine` 在全部音轨淡出空闲 1.2s 后自动 `AudioContext.suspend()` 释放系统音频线程（含 `speechPending` 异步解码期防误挂起保护）；`proceduralAmbience` 与 `lofiSynth` 按 `AudioContext` 维度 `WeakMap` 缓存 6s 环境噪声与黑胶底噪缓冲并及时断开已结束节点；`voiceEngine` 为路线 D 离线音频增加有界 LRU 内存缓存（12 条 / 4 MiB）与分层负缓存（404 永久缓存、5xx/瞬断 30s 短 TTL、播放权限拦截不污染缓存）。
- **首屏主包瘦身 17%+ 与冷启动并行化**：拆出轻量 `src/config/bondLevels.ts` 与 `src/utils/jsonExtract.ts`，将 24 话剧情文本、AI 引擎/角色卡、`TimerPopover` 与 `ReminderOverlay` 移出首屏，`main` 主包降至 `332.1 kB`（gzip `110.0 kB`，`-17.2%` 且零打包警告）；启动阶段并行预热 2.5D 图层并一次性复用首屏会话查询避免二次扫库。
- **桌面端双窗可见性休眠与 IPC 降噪**：`src-tauri/src/pet.rs` 在主窗/桌宠窗真正 `hide()`/`show()` 后广播可见性事件并结合前端焦点自愈，使隐藏在后台的主窗与桌宠窗彻底停摆画布、动画与定时器；消除主窗常态下每 500ms 无效 `broadcastPetSnapshot` IPC 广播，并在桌宠侧按 `syncedAtEpochMs` 丢弃乱序旧快照。

### Fixed
- **小屿与绘里弯眼笑/闭眼贴片抠图修复**：修复 `public/art/rig/patch-eye-{happy,closed}.webp` 遮罩偏小导致的下眼眶白边、下睫毛重影与眼尾残点，并同步清除绘里 `public/art/packs/eri/patch-eye-{happy,closed}.webp` 眼尾细微残点；渲染层绘制闭眼/弯眼笑贴片时同步抑制底层虹膜与眼眶。
- **2.5D 骨骼动作与眨眼体验全量修复**：根治 60Hz 眨眼平滑滤波过慢从未真正闭眼与半透明叠影重影、弯眼笑期间眨眼闪现半睁鬼影眼、绘里 `adjust_glasses` 叠加长出“第三只手”且未判断 `glassesOn`（改为仅戴镜触发镜片反光掠影）、小屿 `DEFAULT_RIG_MOTION_ENVELOPE` 过宽导致仰头拉脖/`hop` 浮空/点头反翘、眼镜随转头滑离鼻梁、前后发根分离、切姿呼吸相位跳变、说话收尾残影口型与 `hairPhysics` 在 `dt<=0` 时的 `NaN` 风险。
- **加固退化桌宠生命周期与修复右键菜单被截断**：桌面端桌宠右键改用 Tauri 原生弹出菜单（`show_pet_context_menu`，突破小尺寸透明窗边界永不截断「退出 Chill Space」），Web 预览回退菜单改为动态实测尺寸自适应夹紧；消除 Windows `WM_CLOSE` / 托盘回调线程内同步创建 WebView2 的竞态并改为先确认桌宠就绪再隐藏主窗、补充切换防重入锁、多屏/缩放出界自动回位、桌宠异常销毁自动唤回主窗、隐藏主窗期间基于墙钟时间戳的 1Hz 本地倒计时与窗口失焦拖拽清理。
- **默认语音彻底切为硅基流动 CosyVoice2 离线包，不再默认播机械 Edge/系统音**：默认语音引擎升级为 `offline-pack`（内置 223 条硅基流动预录 MP3，无离线片源的自定义动态台词自动优雅静默字幕+口型动画，老版本默认 Edge 配置自动无痛迁移）；主语音设置页前置「内置离线语音（免 Key）」与「硅基流动实时语音（本机填 Key，不进源码不进备份）」两档快切，微软 Edge 降为高级区可选兜底。

---

## [0.6.0] - 2026-12-15

### Added
- **剧情阅读器与陪伴连续性升级**：`StoryModal` 补齐绘里非 CG 立绘与路线 D 静态语音联动，新增自动续播、对话回看抽屉与防剧透模式；基于 `storyChoices` 上线本地「共同记忆回响」彩蛋、已读里程碑章书桌留痕徽章及无愧疚感离返重逢问候。
- **音频与语音设置重构**：语音面板新增「分角色独立声线 / 统一全局声线」切换与当前生效来源标识、三情绪对比试听（温柔 / 冷静 / 轻语）、Ducking 保留比例滑块与「说话时保持自然环境声（仅压低音乐）」开关；自然声景升级为 6 秒立体声无缝交叉淡化（含雨滴 / 炉火微颗粒），支持按窗景保存/恢复声场记忆并展示本地音频占用体积。
- **11 阶统一进度、第 6 首内置曲与日程增强**：`BOND_LEVELS` 扩展至 Lv.1–Lv.11 对齐 0h→100h 阶梯（保守兼容老存档已解锁/已读记录，消除 20h/70h 过早剧透）；新增 85h 解锁曲目《秋暮余韵》与 100h 后每 +25h 推进的「百时余韵 · 第 N 程」；番茄完成弹窗新增可解释结算账单；设置面板新增「温和无数字沉浸模式」、解锁提示时机（即时 / 本轮结束后 / 静默）与快捷键速查（`Space` / `M` / `T` / `Esc`）；日程面板支持单次日期选择、行内编辑及提醒气泡内一键完成 / 5 分钟 Snooze；备份导入前增加本地与备份数据对比确认。
- **跨层压力回归测试**：新增 `src/__tests__/regressionStress.test.ts` 7 项端到端回归测试（4 轮番茄+小憩账务、正计时 90 分钟挂机回滚、100 次亚秒暂停/恢复、`LofiSynth` 60 分钟休眠风暴、语音拒播 Ducking 与防 `volume²`、畸形备份拦截、插件 100× 热重载与成就并发单飞）。

### Fixed
- **专注时长、待办与跨日账务一致性**：修复番茄小憩误计入专注、跨午夜切片重复计入与并发竞态、连续番茄合并成单条记录、暂停/恢复亚秒余数丢失与待入账秒数遗漏、挂机弹窗等待时长污染与 `resumeTimer` 绕过、重命名待办触发双倍入账、正计时目标误获番茄加权以及桌面端 Rust 定时器结算丢 To-Do 秒数。
- **音频、语音与代理可靠性**：修复 `lofiSynth` 休眠唤醒振荡器风暴、`SpeechTrackController` `play()` 被拒后的永久 Ducking 死锁与 Blob URL 泄漏、`volume²` 二次衰减、取消朗读误报 `ok: true` 及语音缓存键漏哈希模板/参考文本；对齐 Vite 开发代理与 Rust 代理的 30s 超时与 2MB 请求体限制。
- **桌面端 Q 版桌宠与后台调度器**：修复日程 `completedDate` 跨日未重置、主窗运行时旧闹钟积压桌宠队列、`pet-ready` 异步监听竞态、桌宠「记一句」直达主窗小结及角色名错别字（「小雨」→「小屿」）；接通 `remindWithVoice`、`autoTriggerOnFocusComplete`、`unlockedTracks`、真实今日番茄数与 3 套夜间新窗景自动开灯。

---

## [0.5.0] - 2026-12-15

### Added
- **Q 版桌宠番茄钟与后台日程定时提醒**：桌面端新增关窗行为配置（默认缩成透明无边框置顶 Q 版桌宠，可选最小化到托盘或退出），配备小屿与绘里各 6 态 Q 版透明精灵（`public/art/pet/`）、环形番茄进度、快捷启停/切休息/换角/呼回主窗及右键退出；新增 Rust 后台防休眠节流调度器（`src-tauri/src/scheduler.rs`），支持一次性 / 每日 / 工作日日程定时提醒与番茄到点广播。
- **数据驱动 0h → 100h+ 阶梯专注激励体系**：新增可配置里程碑引擎（`src/config/milestones.ts`），明晰番茄钟 `1.5×` 成长权重与「下一解锁预告」进度反馈，随累计有效专注与隐藏条件逐步解锁 5 套全新限定窗景（夏夜花火、初秋枫雨、蓝调港湾、午夜影院、黎明云海）、16 件双人可互动书桌道具、新表情差分与剧情章节。
- **双线 24 话润色剧情与 7 张里程碑 CG**：小屿线扩写润色至 10 话，新增绘里高冷/理性独立主线 10 话与 4 篇条件隐藏短篇（含双人同屏彩蛋《深夜守灯人》），配备 7 张 10h / 35h / 100h 与隐藏章 CG 插画（`public/art/cg/`）及分支选项持久化。
- **日程表与专注速记记录重构**：右侧抽屉升级为「日程 / 待办 / 便签 / 记录」四栏，新增定点提醒日程面板（`SchedulePanel`）、番茄完成弹窗一句话速记自动归档（`focusLogs`，Dexie v4 增量加表 100% 兼容 v3 老数据）及今日专注流水与 100h 里程碑总览。
- **双人书桌 16 件可互动道具与新表情/动作差分**：小屿与绘里书桌各新增 8 件可解锁可点击互动道具（含香薰蜡烛开关、磁带机亮灯运转、35mm 相机红灯就绪、黑猫坐/睡切换等双态差分）；为绘里补齐 `cool` / `think` / `smirk` 0px 表情贴片与 `arm-adjust-glasses` 轻推眼镜前景手层，为小屿补齐 `think` / `flat` 专注表情贴片。
- **AI 角色卡动态情景对话与 ABCD 四路线语音升级**：新增 OpenAI 兼容角色卡对话引擎（`aiDialogueEngine.ts` + Rust/Vite 双代理 + JSON 备份双 Key 脱敏 + 角色卡导入导出），注入时段/天气/窗景/任务/专注上下文并返回 `{ text, expression, motion, voiceEmotion }`，断网或畸形返回无感回退本地对话库；AI 语音全面升级为路线 A（Edge SSML 情绪/音高 + 角色独立声线）、路线 B（CosyVoice2 / 豆包 / MiniMax / Fish Audio 一键预设）、路线 C（GPT-SoVITS / CosyVoice / IndexTTS 本地模板 + 分句预加载流式）与路线 D（剧情静态语音包 0ms 槽位）。
- **轻量插件扩展接口预留**：新增 `PluginHost` 事件总线与受控动作桥接（`src/engines/pluginHost.ts` + `window.__CHILLSPACE_PLUGINS__`），支持异常隔离与扩展槽注册，为后续翻译插件与 Agent 联动预留标准接口。
- **全量极限与边界压力测试套件**：新增 `rigStress.test.ts`（20,736 组合矩阵扫测 + 20,000 帧长跑 + 实图像素 3×3 九宫格审计）与 `stressSuite.test.ts`（12h/24h/72h 连续计时、跨午夜跨年、系统休眠与时钟倒拨、5,000 会话 / 10,000h 大数值、老存档迁移、AI 故障注入与 50 插件并发隔离）。

### Fixed
- **根治绘里下巴摆动穿模与人设隔离**：精确校准 `ERI_RIG_MANIFEST.pivots.neck = (671, 334)`，引入按角色独立的 `motionEnvelope`（抑制仰头下颌脱节与大倾角露缝，托腮前景手 `hand-doze-front` 联动跟随头部）与 `behaviorProfile`（绘里待机/对话腮红归零、禁用蹦跳与大角度卖萌歪头，改为克制轻颔首/冷淡半睁眼/微扬淡笑）。
- **修复压测发现的 3 项计时与边界缺陷**：修复系统时钟倒拨导致 `SessionTracker` 已计专注时长归零及 `useTimerStore` 挂机守卫滞后问题；修复休眠恢复后绕过 `SESSION_SLEEP_GUARD_MS` 的边界隐患；修复 `PetApp` 与 `formatCompactTimer` 在非有限值或 100 分钟以上超长计时时的格式化边界。

---

## [0.4.0] - 2026-12-14

### Added
- **绘里 4 套现代都市电影感窗外风景与动态氛围**：新增 `urban-neon-rain`（霓虹雨夜）、`cinema-dusk-rooftop`（天台暮幕）、`dawn-metro-bay`（海湾晨轨）、`midnight-snow-tower`（雪夜都会）四套原生 `1344×756` WebP 窗景，并配套专属光影叠层、Canvas 粒子（雨夜水珠、海湾水波薄雾、雪夜电波塔红灯脉冲）、场景面板都市分组、角色切换窗景联动及按角色区分的天气自动推荐。
- **绘里专属对话彩蛋与气泡人设适配**：为绘里补充专属中场休息话题、按当前都市窗景动态过滤的电影/码字/旧摄像机/蘑菇灯闲聊气泡以及专注开机/待办完成提示，对话气泡抬头与语音提示动态显示当前伙伴名称。
- **双主题 2.5D 陪伴伙伴系统**：上线第二套都市主题角色「绘里（Eri）」全套 26 层 2.5D 骨骼与表情资产（`public/art/packs/eri/`），支持与「小屿」热切换，并自动联动角色文案、独立点击热区、单发型隐藏与推荐 Edge 声线（`6906b04`）。
- **小屿 v1.5 资产与 P2 质感升级**：重制 9 张关键透明分层资产并清理全套幽灵像素；新增 `room-desk-lit.webp` 实景开灯重打光、`body-focus-base` + `arm-focus-pen` 专注手势微动及 `hand-doze-front` 前景托腮手防穿帮层（`6906b04`）。
- **本地美术自动化流水线与文档体系**：新增 `scripts/art_pipeline.py` 清洗/像素审计/九宫格验收脚本，整理 `docs/README.md` 文档导航与历史归档，补充 GitHub Actions CI 工作流。

### Fixed
- 修复双角色头发转头与微风时显得错位/诡异的 4 项根因：补齐后发（Layer C1）缺失的头部 2.5D 透视切变矩阵；将前后发改为发根锚定剪变（Root-Anchored Shear）并收敛头顶刚体平移消除“漂浮假发感”；修正 `HairPhysicsSimulator` 在 Canvas `+y` 向下坐标系中转头惯性与微风旋转符号反转问题；清洗绘里 `hair-short-back.webp` 重复头顶外轮廓并移除带直切边的冗余前景鬓角层。
- 修复 `DeskAtmosphereRenderer` 右侧台灯径向光晕朝向，使绘里蘑菇台灯暖光自然朝书桌内侧投射。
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
