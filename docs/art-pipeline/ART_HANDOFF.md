# 美术升级、双主题系统与 v0.7.3 2.5D 精修及性能瘦身交付总结（2026-12-20）

> **状态：🟢 v0.7.3 验收通过** — 文档导航见 [docs/README.md](../README.md)。
> **用途**：供查阅 v0.4.0–v0.7.3 全部交付成果、2.5D 骨骼精修、深度性能/二进制瘦身与桌面端发布基线。

---

## 零-0、v0.7.3 2.5D 骨骼精修、第二轮性能瘦身与穿模清查（2026-12-20）

- **v0.7.3 后续 2.5D 穿模清查、双轨渲染引擎与「去假发感」首轮精修（Unreleased，全量门禁全绿）**：
  - **5 张异常 WebP 穿模图层重修 + 7 张发丝 WebP 去假发接缝**：封堵绘里 [body-idle-base.webp](../../public/art/packs/eri/body-idle-base.webp) 肘部 753px 裂口、清除 [arm-adjust-glasses.webp](../../public/art/packs/eri/arm-adjust-glasses.webp) 杂边、剔除 [body-doze.webp](../../public/art/packs/eri/body-doze.webp) 腕上拇指残尖、重制双角色 `body-focus-base.webp` 消除袖口重影；柔化小屿丸子头/长发 `bangs` 顶缘黑弧线与 4 张侧发顶部硬切口，清除绘里 [hair-short-back.webp](../../public/art/packs/eri/hair-short-back.webp) 顶部 3,790+ 灰雾像素（67 张 WebP 全量 `RIG_LAYER_BOUNDS` 0 溢出）。
  - **骨骼枢轴、交接动画、道具防重叠与渲染门控**：锁定双角色 `doze` 腕部 0px 平移防断腕、上移小屿侧发发根枢轴、收紧 `dozeSideHairClipY: 350` 防长发透腕渗色、校准绘里推眼镜肘轴 `(484, 602)` 并消除 `+14px` 下掉与双臂重影、重排小屿 `calendar`/`candle`/`polaroid` 实现 0px 人物与热区重叠、补齐自动睡态闭嘴及手动 `happy + eyeOpen` 门控。
  - **方案 A / 方案 B 双轨渲染引擎与 3D 锁冠额头落影**：并行落地方案 A（[canvasEnhancer.ts](../../src/engines/rig/canvasEnhancer.ts) + [hairWaveChain.ts](../../src/engines/rig/hairWaveChain.ts)）与方案 B（[meshGrid.ts](../../src/engines/rig/webgl/meshGrid.ts) + [shaders.ts](../../src/engines/rig/webgl/shaders.ts) + [webglRigRenderer.ts](../../src/engines/rig/webgl/webglRigRenderer.ts) + [externalModelProtocol.ts](../../src/engines/rig/externalModelProtocol.ts)），接入 0ms 三态切换（`classic` / `canvas-enhanced` / `webgl-mesh`）、3D 球面锁冠 + 多发束独立微飘与实时额头刘海落影，前端 **35 套件 218 项单测**与生产构建全绿。
- **2.5D 骨骼全面升级与绘里推眼镜真抬手修复**：拆出绘里 [body-idle-base.webp](../../public/art/packs/eri/body-idle-base.webp) 与 [arm-idle-right.webp](../../public/art/packs/eri/arm-idle-right.webp) 落地归属躯干骨骼的肘部抬手推眼镜演出与单向斜角反光；将 5 张眼部表情贴片改造为透明眼裂镂空并参数化 `clipOffsetY` 恢复全表情 360° 视线追踪；闭环切包原子回滚、双发型托腮防穿腕裁剪、绘里零腮红隔离、高刷屏帧率量化、微扫视与调参面板参数导出/辅助线。
- **Rust 二进制与依赖深度瘦身**：[Cargo.toml](../../src-tauri/Cargo.toml) 启用 Release `lto = true` / `codegen-units = 1` / `opt-level = "s"` / `strip = true` / `panic = "abort"` 并裁剪 `tokio`/`chrono`/`uuid`/`base64` 冗余特性，Windows x64 独立 `.exe` 由 `44.89 MiB` 降至 **`37.53 MiB`**（净减 `7.36 MiB`，纯 Rust/Tauri 代码段瘦身约 80%），MSI / NSIS 同步降至 `35.71 MiB` / `35.31 MiB`。
- **`Insights` 增量聚合缓存、智能省电模式与实机观测**：新增 [analyticsEngine.ts](../../src/engines/analyticsEngine.ts) `FocusAnalyticsCache`、[sessionTracker.ts](../../src/engines/sessionTracker.ts) 变更序号日志与 [achievementEngine.ts](../../src/engines/achievementEngine.ts) 单遍扫描消除高频全表扫库；新增 [powerMode.ts](../../src/utils/powerMode.ts) 与 `powerSaveMode`（`auto`/`on`/`off`）联动主窗画布/粒子/视差/毛玻璃与 Q 版桌宠续航降负；在 [RigDebugPanel.tsx](../../src/components/RigDebugPanel.tsx) 接入零常驻开销的实时 FPS、帧耗时 P95、图层显存与 JS 堆内存观测基线。

---

## 零-A、v0.7.2 开源公开前合规与协议清理（2026-12-15）

- **彻底移除 Edge TTS 逆向/LGPL 代码**：从 [tts.rs](../../src-tauri/src/tts.rs)、[lib.rs](../../src-tauri/src/lib.rs)、[viteTtsMiddleware.mjs](../../scripts/viteTtsMiddleware.mjs)、[voiceEngine.ts](../../src/engines/voiceEngine.ts) 与 [VoiceSettingsSection.tsx](../../src/components/settings/VoiceSettingsSection.tsx) 完整移除非官方 Edge WebSocket/DRM 逻辑，同步在 [Cargo.toml](../../src-tauri/Cargo.toml) 精简 `tokio-tungstenite` / `futures-util` 依赖；[useSpaceStore.ts](../../src/store/useSpaceStore.ts) 与 [voiceEngine.ts](../../src/engines/voiceEngine.ts) 保持旧存档 `edge` 选项自动无痛迁移至内置 `offline-pack`。
- **代码/素材授权分离与文档去敏**：在 [README.md](../../README.md) 明确源代码 MIT 授权、AI 辅助生成美术/语音素材的非商业学习边界与独立项目免责声明，并柔化代码注释、角色卡与美术文档中的第三方作品及创作者点名表述。

---

## 零、v0.7.1 双视角盲测闭环与可靠性加固（2026-12-15）

基于 Antigravity 真机浏览器/源码核验 × 本机 Codex（`gpt-6.3-astra`）独立只读盲测的交叉审计结果，一次性闭环全部 **5 项 P1、11 项 P2 与主要 UX 打磨**：

- **存档安全、磁盘同步反馈与待办一致性**：[useSpaceStore.ts](../../src/store/useSpaceStore.ts) 与 [saveService.ts](../../src/hooks/saveService.ts) 恢复脱敏备份时校验新旧 AI/TTS 端点 `origin`，跨域自动清空旧本地 API Key 并提示重填；[save.rs](../../src-tauri/src/save.rs) 与 [BackupRestoreSection.tsx](../../src/components/settings/BackupRestoreSection.tsx) 透传磁盘快照与 `latest.json` 真实写盘状态；备份显式无活动待办时严格清空 `activeTodoId`。
- **日程 Snooze/跨午夜补发与番茄归属**：[scheduler.rs](../../src-tauri/src/scheduler.rs) 与 [useTimerOrchestrator.ts](../../src/hooks/useTimerOrchestrator.ts) 统一按完整本地时间戳与 `snoozedUntilEpochMs` 临时延后字段调度，去重键纳入 `HH:MM` 与独立 `snooze:` 键，补齐 2 分钟休眠与 `23:59 → 00:00` 跨午夜补发且不漂移重复日程时间；[useProductivityStore.ts](../../src/store/useProductivityStore.ts) 按本轮累计专注最长的待办结算番茄。
- **桌宠 `/pet.html` 与译词/AI/语音报错治理**：[PetApp.tsx](../../src/pet/PetApp.tsx) 统一非桌面墙钟 1Hz 倒计时、同步主窗角色包、消除 `role="button"` 嵌套 `<button>`、右键菜单缩放重夹紧并精简普通 Web 菜单；[aiDialogueEngine.ts](../../src/engines/aiDialogueEngine.ts)、[voiceEngine.ts](../../src/engines/voiceEngine.ts)、[quickTranslatePlugin.ts](../../src/engines/plugins/quickTranslatePlugin.ts) 与 [QuickTranslateModal.tsx](../../src/components/QuickTranslateModal.tsx) 增加非本地端点缺 Key 前置拦截、静态站 HTML 回退识别、错误分类与防溢出换行。
- **2.5D 16:10 安全区、绘里实时翻页钟、剧情与交互精修**：[manifest.ts](../../src/engines/rig/manifest.ts) 将 16 件书桌道具全部收拢进 16:10 安全区 `[78, 1266]`；[rigRenderer.ts](../../src/engines/rig/rigRenderer.ts) 为绘里翻页钟新增按分钟缓存的 `flip-clock` 实时 `HH:MM` 透视数字绘制并裁净小屿丸子头托腮手腕 67px 发尾；[CompanionStage.tsx](../../src/components/companion/CompanionStage.tsx) 成对原子提交 `{ manifest, assets }` 消除切角空帧；[StoryModal.tsx](../../src/components/StoryModal.tsx) 离线模式跳过 48 条旁白行请求并将 `narrationSettled` 状态化；[SpaceHudBar.tsx](../../src/components/SpaceHudBar.tsx) 升至 `z-[35]` 实现全顶栏一键直切且按未读显隐丝带，[CompanionBubble.tsx](../../src/components/companion/CompanionBubble.tsx) 右侧开面板时自动左移避让，[InsightsModal.tsx](../../src/components/InsightsModal.tsx) 月历补齐星期表头与首日偏移，设置面板放宽至 `w-[22.5rem]` 并补齐台灯短标、暗色滑块对比度与首次轻提示。
- **v0.7.1 最终验证与打包基线**：`npm run lint` ✅ · `npm run lint:ui` ✅（54 文件 0 回退）· `npm test` ✅（31 套件 **167/167** 通过，含 [blindTestFixes.test.ts](../../src/__tests__/blindTestFixes.test.ts) 7 项专项回归）· `npm run build` ✅（1,720 modules，0 警告）· `cargo test` ✅（**29 通过 / 0 失败**）· `cargo clippy --all-targets -- -D warnings` ✅；Windows x64 产物已重新构建至 `lofi-chill-space.exe`（`45.31 MiB`）、NSIS（`36.46 MiB`）与 MSI（`37.56 MiB`）。

---

## 零-B、v0.7.0 交付版核心总结（2026-12-15）

### 1. 小屿/绘里眼部抠图与 2.5D 异常动作精修
- **眼部贴片无痕修复**：修复 [patch-eye-happy.webp](../../public/art/rig/patch-eye-happy.webp)、[patch-eye-closed.webp](../../public/art/rig/patch-eye-closed.webp) 下眼眶漏白与眼尾残点，并清除绘里 [eri/patch-eye-happy.webp](../../public/art/packs/eri/patch-eye-happy.webp) / [eri/patch-eye-closed.webp](../../public/art/packs/eri/patch-eye-closed.webp) 眼尾残点；渲染层 [rigRenderer.ts](../../src/engines/rig/rigRenderer.ts) 绘制闭眼/弯眼笑时同步抑制底层虹膜与眼眶。
- **2.5D 动作全量根治**：修复 60Hz 眨眼平滑过慢从未闭眼与半透明鬼影、弯眼笑期间眨眼闪半睁眼、绘里 `adjust_glasses` 叠加长出“第三只手”（改为仅戴镜时镜片反光掠影）、小屿 `DEFAULT_RIG_MOTION_ENVELOPE` 过宽与 `hop` 浮空/点头反翘、眼镜鼻梁滑移、前后发根分离、切姿呼吸跳变、说话残影口型及 `hairPhysics` `dt<=0` 保护。

### 2. 223 条 CosyVoice2 离线语音包、零机械音默认策略、AI 中转站与角色卡升级
- **路线 D 全量静态离线语音包（223 条，`29.67 MB`，0 损坏）**：新增 [generate-voice-pack.mjs](../../scripts/generate-voice-pack.mjs)（密钥仅从环境变量读取，校验 MP3 头完整性），预生成并内置全 24 话剧情（107 条）、全部日常书桌闲聊/小憩回复（58 条）、全部 16 件书桌道具互动（32 条）及专注开场/25 分钟完成/共同记忆回响/离返问候（26 条）；默认语音引擎升级为 `offline-pack`（不再默认播机械 Edge/系统音，老版本自动无痛迁移），主语音设置页前置「内置离线语音（免 Key）」与「硅基流动实时语音（仅本机填 Key，不进源码/备份）」。
- **AI 中转站、角色扮演模型与角色卡**：[characterCards.ts](../../src/config/characterCards.ts) 与 [AiSettingsSection.tsx](../../src/components/settings/AiSettingsSection.tsx) 新增中转站预设、角色扮演推荐模型快选（Claude Sonnet 4.6 / DeepSeek-V3 / Gemini 2.5 Flash / GPT-4.1 Mini 等）、双角色各 3 套一键风格预设（兼容导入 SillyTavern CharaCard V2）、跨域名切换自动清空旧 API Key 防泄露、以及默认关闭的 `ai.speakReplies` 开关；[CompanionBubble.tsx](../../src/components/companion/CompanionBubble.tsx) 支持开启 AI 后的轻量自由聊天输入栏。

### 3. 退化桌宠加固、精简设置面板、存档重构与动态沙漏
- **退化桌宠加固 & 原生右键菜单**：[pet.rs](../../src-tauri/src/pet.rs)、[lib.rs](../../src-tauri/src/lib.rs)、[PetApp.tsx](../../src/pet/PetApp.tsx) — 桌面端右键改用 Tauri 原生弹出菜单突破透明小窗边界（永不裁切「退出 Chill Space」），Web 回退菜单动态夹紧；修复 `WM_CLOSE` / 托盘同步建窗竞态、先确认桌宠显示再隐藏主窗、异常销毁自动唤回主窗、多屏出界回位与隐藏主窗期间基于墙钟的 1Hz 本地倒计时。
- **设置选项精简与调试收纳（Codex Astra 6.3 重构）**：默认隐藏顶栏与悬停 2.5D 调参入口，将日常发型/眼镜装扮前置至 [CompanionLampSection.tsx](../../src/components/settings/CompanionLampSection.tsx)，全部调试与进阶项统一收纳进默认折叠的 [AdvancedDeveloperSection.tsx](../../src/components/settings/AdvancedDeveloperSection.tsx)；[usePanelNavigation.ts](../../src/hooks/usePanelNavigation.ts) 修复待办抽屉与设置/声景/译词右侧弹窗重叠。
- **本地存档、滚动快照、一键回滚与自定义目录**：[backup.ts](../../src/db/backup.ts) 升级 Schema v2（强制校验和、兼容 v1、双 Key 脱敏与声景指针清洗），[database.ts](../../src/db/database.ts) 增量新增 Dexie v5 `saveSnapshots` 表，[saveService.ts](../../src/hooks/saveService.ts) 支持自动快照与恢复前自动保护点；[save.rs](../../src-tauri/src/save.rs) 与 [BackupRestoreSection.tsx](../../src/components/settings/BackupRestoreSection.tsx) 支持 Windows 原生 `IFileOpenDialog` 选目录、手填路径权限探测、恢复默认目录与安全 `.bak` 互换原子写盘。
- **首个实用专注插件、三层真视差与动态沙漏**：落地 `builtin.quick-translate` 译词插件（[quickTranslatePlugin.ts](../../src/engines/plugins/quickTranslatePlugin.ts) + [QuickTranslateModal.tsx](../../src/components/QuickTranslateModal.tsx)，`Alt+D`）；[AmbienceLayer.tsx](../../src/components/AmbienceLayer.tsx) 升级三层视差；绘里沙漏道具 `hourglass` 新增实时流沙/番茄联动/点击 180° 翻转动画。

### 4. 全链路性能优化与第三轮 Codex 对抗审阅闭环
- **2.5D 骨骼渲染与显存大幅瘦身**：新增 [layerBounds.ts](../../src/engines/rig/layerBounds.ts) 精确裁剪 61 层透明区超 10% 的角色图层，并在 [manifest.ts](../../src/engines/rig/manifest.ts) 后台线程生成紧致 `ImageBitmap`（逐像素校验对磁盘 65 张 WebP 零裁切，单包未压缩 RGBA 内存由 ~138 MB / ~126 MB 降至 ~14.5 MB / ~13.5 MB，降幅约 **89.5%**），切包/卸载主动 `.close()` 释放并给预热缓存加 30s 自动过期；[rigRenderer.ts](../../src/engines/rig/rigRenderer.ts)、[atmosphereRenderer.ts](../../src/engines/rig/atmosphereRenderer.ts) 与 [canvasSprites.ts](../../src/utils/canvasSprites.ts) 落地静态房间/台灯/杯子离屏缓存与预烘焙径向精灵图；[CompanionRigCanvas.tsx](../../src/components/CompanionRigCanvas.tsx) 接入 60/30fps 自适应帧率、隐藏态 0fps 停摆与点击矩形缓存。
- **窗景视差、粒子画布与 CSS 隐藏暂停**：[AmbienceLayer.tsx](../../src/components/AmbienceLayer.tsx) 改为按需 rAF（静止 0% CPU）与预绘制 GPU `translate3d` 光晕平移；[AmbientParticlesCanvas.tsx](../../src/components/AmbientParticlesCanvas.tsx) 改为真实 `dt`、DPR 封顶 `1.25`、30/45fps 自适应、预烘焙精灵图与隐藏态停摆；[index.css](../../src/index.css) 与 [pet.css](../../src/pet/pet.css) 接入 `[data-page-hidden='true']` 隐藏态动画全暂停。
- **消除每秒重渲染与无谓磁盘写盘**：新增 [dedupedStorage.ts](../../src/store/dedupedStorage.ts) 接入全部 4 个持久化 Store（键名与格式不变），消除每秒 `tick()` / `creditFocus()` 的同步 `localStorage.setItem`；移除 [CompanionStage.tsx](../../src/components/companion/CompanionStage.tsx) 的每秒计时订阅，[ReminderOverlay.tsx](../../src/components/ReminderOverlay.tsx) 按需懒加载挂载，[CornerClock.tsx](../../src/components/CornerClock.tsx)、[MiniMusicPlayer.tsx](../../src/components/MiniMusicPlayer.tsx) 与 [useIdleState.ts](../../src/hooks/useIdleState.ts) 均消除高频冗余更新。
- **音频空闲挂起、噪声缓存与首屏分包**：[audioEngine.ts](../../src/engines/audioEngine.ts) 与 [speechTrackController.ts](../../src/engines/audio/speechTrackController.ts) 在全音轨空闲 1.2s 后自动 `AudioContext.suspend()`（含异步解码期 `speechPending` 保护）；[proceduralAmbience.ts](../../src/engines/audio/proceduralAmbience.ts) 与 [lofiSynth.ts](../../src/engines/lofiSynth.ts) 缓存程序化噪声缓冲并及时断开短生命周期节点；[voiceEngine.ts](../../src/engines/voiceEngine.ts) 新增离线语音 12 条 / 4 MiB 有界 LRU 与分层负缓存；拆出 [bondLevels.ts](../../src/config/bondLevels.ts) 与 [jsonExtract.ts](../../src/utils/jsonExtract.ts) 将剧情脚本、AI 引擎/角色卡、`TimerPopover`、`ReminderOverlay` 移出首屏（`main` 主包从 `391.8 KiB` 降至 `332.12 kB` / gzip `109.99 kB`，`-17.2%` 且 0 打包警告），启动阶段并行预热 2.5D 图层并一次性消费首屏会话列表。
- **桌面端双窗休眠与 IPC 降噪**：[pet.rs](../../src-tauri/src/pet.rs)、[visibility.ts](../../src/utils/visibility.ts)、[useDesktopWindowSync.ts](../../src/hooks/useDesktopWindowSync.ts) 与 [PetApp.tsx](../../src/pet/PetApp.tsx) 打通主窗与桌宠窗双向可见性事件及焦点自愈，隐藏窗彻底停摆渲染与定时器；[useTimerOrchestrator.ts](../../src/hooks/useTimerOrchestrator.ts) 消除主窗常态每 500ms 无效 IPC 广播，桌宠端按 `syncedAtEpochMs` 丢弃乱序旧快照。

### 5. 最终验证基线与发布状态
- **自动化门禁全绿**：`npm run lint` ✅ · `npm run lint:ui` ✅（54 文件 0 回退）· `npm test` ✅（30 套件 160 项测试，含 [performanceOptimizations.test.ts](../../src/__tests__/performanceOptimizations.test.ts) 6 项专项性能不变量测试）· `npm run build` ✅（1,720 modules，0 警告，`main` `332.12 kB` / gzip `109.99 kB`）· `cargo test` ✅（27 通过 0 失败）· `cargo clippy --all-targets -- -D warnings` ✅。
- **已通过三轮 Codex 独立只读对抗审计**（含本轮性能优化专审 0 P0 / 3 P1 / 7 P2 全部闭环）；Windows x64 产物已重新打包至 `src-tauri/target/release/lofi-chill-space.exe`（`45.26 MiB`）、NSIS（`36.44 MiB`）与 MSI（`37.54 MiB`）。
- **版本发布**：`v0.7.0` 全量改动与文档同步已完成并纳入 `master` 正式提交，已具备打 `v0.7.0` Tag 与发布桌面端安装包条件。

---

## 历史基线：v0.6.0 核心交付总结（2026-12-15）

### 1. 全链路稳定性与账务修复（Codex Astra 6.3 协作审阅闭环）
- **专注时长与待办账务**：[sessionTracker.ts](../../src/engines/sessionTracker.ts)、[useTimerStore.ts](../../src/store/useTimerStore.ts)、[useTimerOrchestrator.ts](../../src/hooks/useTimerOrchestrator.ts)、[todosRepo.ts](../../src/db/todosRepo.ts) — 隔离番茄小憩不计入专注、跨午夜精确切片并避免并发竞态、每轮结束独立封存、暂停/恢复亚秒进位与待入账秒数同步、挂机回滚按冻结时长精确扣减（禁止 `resumeTimer` 绕过 `awayCheck`）、重命名待办防双倍入账、正计时目标取消番茄加权误计、桌面端 Rust 定时器结算复用 `runTimerTick` 零丢失秒数。
- **音频、语音与代理可靠性**：[lofiSynth.ts](../../src/engines/lofiSynth.ts) 消除休眠唤醒振荡器风暴；[speechTrackController.ts](../../src/engines/audio/speechTrackController.ts) 根治 `play()` 被拒后的永久 Ducking 死锁、Blob URL 泄漏与 `volume²` 二次衰减；[voiceEngine.ts](../../src/engines/voiceEngine.ts) 补全缓存键哈希并修复取消态误报；对齐 [viteTtsMiddleware.mjs](../../scripts/viteTtsMiddleware.mjs)、[viteAiMiddleware.mjs](../../scripts/viteAiMiddleware.mjs) 与 Rust 代理 30s 超时与 2MB 上限。
- **备份、并发与 Rust 桌宠同步**：[backup.ts](../../src/db/backup.ts) 严格校验表结构/主键并兼容旧存档；[achievementEngine.ts](../../src/engines/achievementEngine.ts) 串行单飞评估；[pluginHost.ts](../../src/engines/pluginHost.ts) 按 `instanceToken` 隔离热重载；[scheduler.rs](../../src-tauri/src/scheduler.rs)、[pet.rs](../../src-tauri/src/pet.rs)、[desktopWindow.ts](../../src/utils/desktopWindow.ts) 引入 `completedDate` 跨日自动重置与 `pet_window_ready` 异步监听握手。

### 2. 四大核心体验升级与方案 A 进度统一
- **剧情与陪伴**：[StoryModal.tsx](../../src/components/StoryModal.tsx) 补齐绘里立绘与路线 D 静态语音，新增自动续播、对话回看抽屉与防剧透开关；[companionDialogues.ts](../../src/config/companionDialogues.ts) 与 [CompanionStage.tsx](../../src/components/companion/CompanionStage.tsx) 上线共同记忆回响、已读里程碑书桌留痕徽章、离返重逢问候、3 套夜间窗景自动开灯与 `autoTriggerOnFocusComplete` / `remindWithVoice` 全接线。
- **音频与语音设置**：[VoiceSettingsSection.tsx](../../src/components/settings/VoiceSettingsSection.tsx) 明确「分角色独立 / 统一全局」声线模型与生效来源显示，支持三情绪试听、Ducking 滑块与「仅压低音乐、保留自然环境声」（[audioEngine.ts](../../src/engines/audioEngine.ts)）；[proceduralAmbience.ts](../../src/engines/audio/proceduralAmbience.ts) 升级 6s 立体声交叉淡化白噪音；[AmbientSoundTab.tsx](../../src/components/ambience/AmbientSoundTab.tsx) 新增窗景声场记忆与本地音频体积显示。
- **11 阶进度、日程与微交互**：[companionStory.ts](../../src/config/companionStory.ts) 与 [useBondStore.ts](../../src/store/useBondStore.ts) 统一 Lv.1–Lv.11 对齐 0h→100h（保守兼容老存档已解锁/已读章节，去除 20h/70h 过早剧透）；[lofiTracks.ts](../../src/config/lofiTracks.ts) 与 [milestones.ts](../../src/config/milestones.ts) 新增 85h 第 6 首内置曲《秋暮余韵》与 100h 后「百时余韵 · 第 N 程」；[ReminderOverlay.tsx](../../src/components/ReminderOverlay.tsx) 展示本轮可解释结算账单；[ClockIdleSection.tsx](../../src/components/settings/ClockIdleSection.tsx) 新增温和无数字沉浸模式、解锁提示时机与快捷键速查（`Space`/`M`/`T`/`Esc`）；[SchedulePanel.tsx](../../src/components/productivity/SchedulePanel.tsx) 新增单次日期选择、行内编辑与提醒气泡 5 分钟 Snooze；[BackupRestoreSection.tsx](../../src/components/settings/BackupRestoreSection.tsx) 新增覆盖前数据对比确认；[PetApp.tsx](../../src/pet/PetApp.tsx) 展示里程碑进度并支持「记一句」直达主窗小结。

### 3. v0.6.0 压测与全量门禁基线
- `npm run lint`：✅ 通过（0 错误）
- `npm run lint:ui`：✅ 通过（52 files, 0 UI token regressions）
- `npm test`（Vitest）：✅ **27/27 套件、143/143 测试全部通过**（含新增 [regressionStress.test.ts](../../src/__tests__/regressionStress.test.ts) 7 项跨层回归压力测试、20,736 组合 2.5D 扫测与 20,000 帧长跑）
- `npm run build`：✅ 通过（1,709 modules，`dist/index.html` + `dist/pet.html`）
- `cargo test` & `cargo clippy --all-targets -- -D warnings`：✅ **22/22 Rust 单测通过（1 ignored live test）、0 警告**
- `npm run build:desktop`：✅ Windows x64 `v0.6.0` NSIS (`8.64 MiB`)、MSI (`10.00 MiB`) 与绿色 `.exe` 全部编译打包成功

---

## 一、历史基线：v0.5.0 核心交付总结（2026-12-15）

### 1. 绘里穿模根治、高冷人设隔离与 51 个新生产 WebP 资产（共 3.11 MB）
自动化批处理与像素审计脚本：[scripts/process_v050_assets.py](../../scripts/process_v050_assets.py)、[scripts/qa_eri_chin_stress.py](../../scripts/qa_eri_chin_stress.py)

- **绘里下巴穿模修复 & 人设独立**：校准 `ERI_RIG_MANIFEST.pivots.neck = (671, 334)`，引入按角色隔离的 `motionEnvelope`（限制仰头下颌脱节与大幅切变，托腮手 `hand-doze-front` 联动跟随头部）与 `behaviorProfile`（绘里待机/对话腮红严格 `0`、禁用蹦跳与大角度歪头，切换为 `cool`/`think`/`smirk` 与轻颔首/推眼镜微动）。9 项极值实图像素九宫格全部实测 `gaps=0px`。
- **双人 Q 版桌宠 12 态精灵**（`public/art/pet/{xiaoyu,eri}/*.webp`，512×512 RGBA，0 绿边底线对齐）：小屿 6 态（`idle/focus/break/alert/sleep/cheer`）+ 绘里 6 态（`idle/focus/break/alert/sleep/glasses`）。
- **双人书桌 16 件可互动道具 / 20 态**（`public/art/props/{xiaoyu,eri}/*.webp`，开关对 IoU `0.993–0.998`，全量 0px 人物/键鼠/台灯重叠）：
  - 小屿：台历、睡橘猫、开关香薰蜡烛、开关磁带卡座、拍立得相框、铜嘴手冲壶、陶瓶干花、黄铜地球仪；
  - 绘里：包豪斯翻页钟、坐/睡黑猫、金属牛顿摆、红灯就绪 35mm 相机、35mm 胶片铁盒、复古掌机、六角沙漏、迷你黑胶转盘。
- **7 张 0px 表情与前景手差分**（实测全部 `shift=(0, 0)`）：绘里 `patch-eye-{cool,think}`、`patch-mouth-{smirk,flat}`、`arm-adjust-glasses`；小屿 `patch-eye-think`、`patch-mouth-flat`。
- **5 套高阶里程碑/隐藏窗景**（`public/art/scenes/*.webp`，1344×756）：`summer-fireworks-town`、`autumn-maple-rain`、`blue-hour-harbor`、`midnight-film-skyline`、`dawn-cloud-sea`，均配备专属光影与 Canvas 粒子。
- **7 张主线与隐藏里程碑 CG**（`public/art/cg/*.webp`，1280×720）：小屿 10h / 35h / 100h、绘里 10h / 35h / 100h、隐藏章《深夜守灯人》。

### 2. 核心工程功能落地（已全量接线）
- **Q 版桌宠番茄钟 & Rust 后台日程调度**：[pet.rs](../../src-tauri/src/pet.rs)、[scheduler.rs](../../src-tauri/src/scheduler.rs)、[PetApp.tsx](../../src/pet/PetApp.tsx)、[desktopWindow.ts](../../src/utils/desktopWindow.ts) — 支持关窗缩成透明置顶桌宠（可配 `pet/tray/exit` 及 `sm/md/lg` 尺寸）、双向番茄控制与后台防节流日程定时提醒。
- **配置化 0h→100h+ 激励、24 话双线剧情与日程/记录重构**：[milestones.ts](../../src/config/milestones.ts)（不写死、单文件可调）、[companionStory.ts](../../src/config/companionStory.ts)（小屿 10 话）、[companionStoryEri.ts](../../src/config/companionStoryEri.ts)（绘里 10 话）、[companionStoryHidden.ts](../../src/config/companionStoryHidden.ts)（4 篇隐藏短篇）、[SchedulePanel.tsx](../../src/components/productivity/SchedulePanel.tsx)、[ReminderOverlay.tsx](../../src/components/ReminderOverlay.tsx)（番茄收尾一句话速记，Dexie v4 增量加表 `schedules` + `focusLogs`）。
- **AI 角色卡动态对话、ABCD 四路线语音与插件契约**：[characterCards.ts](../../src/config/characterCards.ts)、[aiDialogueEngine.ts](../../src/engines/aiDialogueEngine.ts)、[ai.rs](../../src-tauri/src/ai.rs)、[viteAiMiddleware.mjs](../../scripts/viteAiMiddleware.mjs)、[voiceEngine.ts](../../src/engines/voiceEngine.ts)（A Edge SSML / B 云端预设 / C 本地流式模板 / D 剧情静态包槽位）、[pluginHost.ts](../../src/engines/pluginHost.ts)。

### 3. v0.5.0 压测与全量门禁结果
- `npm run lint`：✅ 通过（0 错误）
- `npm run lint:ui`：✅ 通过（52 files, 0 UI token regressions）
- `npm test`（Vitest）：✅ **26/26 套件、136/136 测试全部通过**（含 [rigStress.test.ts](../../src/engines/rig/rigStress.test.ts) 20,736 组合扫描 + 20,000 帧长跑，以及 [stressSuite.test.ts](../../src/engines/stressSuite.test.ts) 12h/24h/72h/10,000h 大数值、时钟倒拨/休眠、v0.4.0 迁移、双 Key 脱敏、AI 故障注入与 50 插件隔离）
- `npm run build`：✅ 通过（`dist/index.html` + `dist/pet.html` 双入口产物）
- `cargo test` & `cargo clippy --all-targets -- -D warnings`：✅ **21/21 Rust 单测通过、0 警告**
- `npm run build:desktop`：✅ Windows x64 `v0.5.0` NSIS (`8.63 MiB`)、MSI (`9.99 MiB`) 与绿色 `.exe` 全部编译打包成功

---

## 二、历史基线：v0.4.0 已完成成果

### 1. 第一套「窗前书房 · 小屿（`xiaoyu` v1.5）」全量修复与 P2 升级
资源目录：`public/art/rig/`（原始 v1 备份于本地忽略目录 `art-workbench/backup/v1-original/`）

- **P0 全部 9 张痛点资产重制（Nano Banana 3 原生 `1344×756` 真透明 RGBA）**：
  - `lamp-on.webp` / `lamp-off.webp`：彻底消除窗台木纹粘连与金属杆锯齿，开关轮廓重合率 **99.83%**。
  - `mug-desk.webp`：消除杯口黑线、杯柄白边与底部硬阴影块。
  - `hair-bun-{bangs,side-l,side-r}.webp` & `hair-long-{bangs,side-l,side-r}.webp`：改为自然收尖有机发束，±12° 弹簧旋转零断层、零脸颊/眉毛残丝。
  - 其余 19 张保留层已清除 22,400+ 外围幽灵像素，并修净 3 张眼部贴片外角灰边。
- **P2 全部 3 项质感升级落地**：
  - `room-desk-lit.webp`：真实台灯暖光重打光桌面（本地替换杯底木纹，休息捧杯态无残影）。
  - `body-focus-base.webp` + `arm-focus-pen.webp`：独立书写握笔右手，激活专注态自然运笔微动。
  - `hand-doze-front.webp`：前景托腮手掌，彻底解决托腮时下巴遮手穿帮。

### 2. 第二套「都市窗台 · 绘里（`eri`）」全套 26 层 2.5D 资产制作与上线
资源目录：`public/art/packs/eri/`

- **美术风格与人设**：独立胶片电影感现代化都市程序员 OL「绘里」——日式手绘漫画 G 笔线稿 + 细排线 + 低饱和水彩平涂；凌乱黑碎狼尾短发 + 浅冷灰蓝半睁眼眸 + 白衬衫/黑领结/方领黑背心 + 银表 + 复古细框眼镜。
- **都市全景场景与道具（与小屿错位布局）**：
  - `room-desk.webp`：极窄哑光黑全景无竖框落地窗（纯透明窗洞）+ 现代深灰工学椅背 + 左侧几何多肉/复古便携摄像机彩蛋/低倾角发光数位屏 + 中央 65% 撞色机械键盘 + 右侧极简音箱。
  - `room-desk-lit.webp` + `lamp-on.webp` / `lamp-off.webp`（右侧磨砂玻璃包豪斯蘑菇暖灯，轮廓重合率 **99.86%**）+ `mug-desk.webp`（暖拿铁杯）。
- **骨骼与表情层（全部 0px 对齐）**：
  - 4 种姿态 + 2 个前景微动层：`body-idle`、`body-focus`、`body-focus-base` + `arm-focus-pen`（65% 机械键盘敲键微动）、`body-break`、`body-doze` + `hand-doze-front`。
  - 头部、眼部与配饰：`head-base`、`head-sclera`、`eyes-irises`、`head-eye-rim`、`acc-glasses`（细框钛金属知性眼镜）。
  - 漫画碎短发双层净切：`hair-short-back.webp`（仅保留耳后与颈侧狼尾，上部收敛至发顶内侧彻底消除双头套重影）+ `hair-short-bangs.webp`（单发型，`swayScale: 0.72`，配发根锚定剪变微动）。
  - 全部 7 张表情与口型贴片：`patch-eye-{half,closed,happy}.webp`、`patch-mouth-{mid,talk,happy,surprised}.webp`（实测全部 `shift=(+0, +0)` 零偏移）。

### 3. 2.5D 引擎升级与双主题热切换（已全量生效）
- **核心引擎**：
  - [companionRigTypes.ts](../../src/engines/companionRigTypes.ts)、[manifest.ts](../../src/engines/rig/manifest.ts)：新增多皮肤包注册表 `RIG_PACKS`（`xiaoyu` + `eri`）、每包独立 `deskBackEdgeY` / `hitRegions` / 角色文案 / 推荐声线，新增 `roomDeskLit`、`bodies.focusBase`、`foregroundArms.{focusPen,dozeHand}` 可选升级层。
  - [rigRenderer.ts](../../src/engines/rig/rigRenderer.ts)、[companionRigEngine.ts](../../src/engines/companionRigEngine.ts)：实现开灯实景平滑淡入淡出（`lampFade`）、专注态前景手微动节律、托腮前景手防穿帮绘制。
  - [atmosphereRenderer.ts](../../src/engines/rig/atmosphereRenderer.ts)：台灯光柱金色浮尘改为自动跟随当前皮肤的 `pivots.lampBulb`（左黄铜灯 / 右蘑菇灯均精准匹配），有实景开灯底图时自动柔化合成径向光晕。
- **状态持久化与 UI 入口**：
  - [index.ts](../../src/types/index.ts)、[useSpaceStore.ts](../../src/store/useSpaceStore.ts)：新增持久化字段 `companionPack`（默认 `'xiaoyu'`）。
  - [CompanionStage.tsx](../../src/components/companion/CompanionStage.tsx)、[CompanionRigCanvas.tsx](../../src/components/CompanionRigCanvas.tsx)、[RigDebugPanel.tsx](../../src/components/RigDebugPanel.tsx)、[CompanionLampSection.tsx](../../src/components/settings/CompanionLampSection.tsx)、[SpaceHudBar.tsx](../../src/components/SpaceHudBar.tsx)：支持在**设置面板**和**装扮面板（`Ctrl+Shift+L`）**一键切换「小屿 ↔ 绘里」，自动适配单发型隐藏、专属文案（`绘里 在线` / `专注码字` / `蘑菇台灯` / `细框眼镜`）、独立点击热区以及 Edge 默认声线联动（`XiaoyiNeural` ↔ `XiaoxiaoNeural`）。

### 4. 绘里 4 套现代都市电影感窗外风景与专属对话上线
资源目录：`public/art/scenes/`（原图归档于忽略目录 `art-workbench/inbox/pack2-scenes/`）

- **4 套原生 `1344×756` 现代都市 WebP 窗景（96–176 KB）**：
  - `urban-neon-rain.webp`（霓虹雨夜 · 高架电车光轨 + 屋顶独立影院灯牌与胶片光束）
  - `cinema-dusk-rooftop.webp`（天台暮幕 · 落日天台露天白银幕、复古放映机与暖灯串）
  - `dawn-metro-bay.webp`（海湾晨轨 · 清晨跨海悬索桥轻轨与飞机拉烟）
  - `midnight-snow-tower.webp`（雪夜都会 · 飘雪都会与红白电波塔微红航空灯）
- **光影、粒子与智能联动**：
  - [AmbienceLayer.tsx](../../src/components/AmbienceLayer.tsx) 与 [AmbientParticlesCanvas.tsx](../../src/components/AmbientParticlesCanvas.tsx)：为 4 套都市窗景定制专属环境光晕与粒子（雨夜霓虹雨丝+窗面水珠、天台晚霞浮尘、清晨海湾薄雾+水波闪光、深夜都会飘雪+电波塔红灯脉冲）。
  - [WindowSceneTab.tsx](../../src/components/ambience/WindowSceneTab.tsx)：将窗外风景清晰分为「田园书房 · 水粉窗景」与「现代都市 · 电影窗景（绘里推荐）」两组。
  - [manifest.ts](../../src/engines/rig/manifest.ts)、[weatherThemeEngine.ts](../../src/engines/weatherThemeEngine.ts)、[CompanionStage.tsx](../../src/components/companion/CompanionStage.tsx)、[CompanionLampSection.tsx](../../src/components/settings/CompanionLampSection.tsx)：切换「小屿 ↔ 绘里」时按情绪自动推荐对应田园/都市窗景，天气自动联动亦区分角色窗景池，并自动在 `urban-neon-rain` / `midnight-snow-tower` 下点亮台灯；修复 [atmosphereRenderer.ts](../../src/engines/rig/atmosphereRenderer.ts) 右侧蘑菇灯光晕朝向书桌内侧投射。
- **绘里专属对话气泡与人设文案**：
  - [companionDialogues.ts](../../src/config/companionDialogues.ts)、[CompanionBubble.tsx](../../src/components/companion/CompanionBubble.tsx)、[useCompanionDialogue.ts](../../src/components/companion/useCompanionDialogue.ts)、[useTimerOrchestrator.ts](../../src/hooks/useTimerOrchestrator.ts)：新增绘里专属中场休息对话、按当前都市窗景动态匹配的电影/码字/旧摄像机/蘑菇灯话题、专注开机与待办完成提示，气泡抬头/语音提示/调试图层名均按当前角色动态切换。

### 5. 本地自动化工具与规范文档
- [scripts/art_pipeline.py](../../scripts/art_pipeline.py)：本地 Python 清洗、像素审计、引导图/遮罩生成、0px 表情差值提取、开灯光影提取与 3×3 九宫格验收板工具。
- [ART_PRODUCTION_SPEC.md](./ART_PRODUCTION_SPEC.md)：全流程美术制作规范与命令速查。
- [PACK2_ERI_SCENES_PROMPTS.md](./PACK2_ERI_SCENES_PROMPTS.md)：4 套现代都市电影感窗外风景 Prompt 手册（已完成入库）。
- `.gitignore` 已忽略临时工作台 `art-workbench/`。

### 6. 验证状态
- `npm run lint`（`tsc -p tsconfig.app.json --noEmit && tsc -p tsconfig.node.json --noEmit`）：✅ 通过
- `npm run lint:ui`：✅ 通过（50 files, 0 regressions）
- `npm test`（Vitest）：✅ 20/20 套件、80/80 测试全部通过（含绘里对话、都市天气联动、角色窗景映射、统计标签与发根锁定/符号一致性测试）
- `npm run build`（`tsc -b && vite build`）：✅ 通过
- 16:9 宽屏实机浏览器联调（`?rigDebug=1`）：✅ 通过（小屿 ↔ 绘里切换、专注码字/托腮打盹/细框眼镜/蘑菇台灯/口型测试、绘里对话气泡与 4 套都市窗景均 0 控制台报错、全量 HTTP 200）
- `cargo test` & `cargo clippy --all-targets -- -D warnings`：✅ 通过（未改动 Rust 后端）

---

## 三、下个阶段待办清单（v0.8+ 后续开发展望）

### 🔥 下一阶段进展与后续精进（人物模型优化）

1. **🟡 人物模型优化 — 第一阶段双轨引擎与去假发感首轮精修已落地（2026-12-20）**
   - **✅ 方案 A（`canvas-enhanced` · 纯 Canvas 2D 精修）**：新增 [canvasEnhancer.ts](../../src/engines/rig/canvasEnhancer.ts) 与 [hairWaveChain.ts](../../src/engines/rig/hairWaveChain.ts)，落地动态下颌颈影、眼睑连续微影与台灯双层虹膜高光、多段条带柔顺发梢弯折（带 `crownLockRatio` 锁冠）与柔和渐变遮罩、额头动态刘海落影、台灯轮廓暖光及 2-Bone 抬手运动学（实机 `74 FPS`、`0.3/0.4ms`）。
   - **✅ 方案 B（`webgl-mesh` · 100% MIT WebGL2 曲面网格蒙皮引擎）**：新增 [meshGrid.ts](../../src/engines/rig/webgl/meshGrid.ts)、[shaders.ts](../../src/engines/rig/webgl/shaders.ts)、[webglRigRenderer.ts](../../src/engines/rig/webgl/webglRigRenderer.ts) 与 [externalModelProtocol.ts](../../src/engines/rig/externalModelProtocol.ts)，落地 3D 球面透视转头网格 + 发冠与头骨共球面锁死（`crownLockV` + 跨 `u` 多发束微飘）、额头刘海落影、胸廓呼吸膨胀（肘部 0px 锚定）、逐像素台灯边缘光 Shader 与柔边遮罩（实机 `WebGL2` `74–75 FPS`、`0.2/0.3ms`、`1,359–1,626` 顶点、`9–10 dc`、0 报错）。
   - **✅ 零闪烁三态 A/B/C 对比入口与去假发修缝**：[CompanionLampSection.tsx](../../src/components/settings/CompanionLampSection.tsx) 与 [RigDebugPanel.tsx](../../src/components/RigDebugPanel.tsx) 已接入「经典 / 方案 A / 方案 B」即时热切与实时观测；已清净 7 张发丝 WebP 顶缘黑弧线/灰雾杂晕（全量 **35 套件 218 项前端单测**通过）。
   - **🔜 下次优先推进（第二阶段 · 头发与人物模型深度重修）**：
     - **头发彻底重构（根除假发感）**：将当前整片式前刘海重拆/重绘为**头顶发缝一体层 + 3–5 缕独立垂落前发束（中刘海 / 左右过渡碎发 / 独立呆毛）**，消除“顶盖式”拆层结构，配合 WebGL2 独立发束物理链实现自然分叉飘动。
     - **高精度骨骼分件与表情精修**：拆分独立**上臂 / 前臂 / 手腕**贴图彻底消除推眼镜交叉淡入，升级上下眼睑/眉弓独立曲面形变与精细 `a/i/u/e/o` 唇形；视需求评估直接基于 `ExternalMeshModelSpec` 接入专业 Live2D 级重绘模型包，并将 WebGL2 渲染器做按需异步分包进一步压缩首屏体积。

### 📋 后续远期规划（Backlog）

2. **更多实用专注插件生态（基于 `PluginHost`）**
   - 在 `builtin.quick-translate` 基础上，继续扩展查公式、速记灵感、本地 MCP / AI Agent 联动或浏览器网页专注提醒等轻量插件。
3. **双人联机陪伴番茄钟（远期规划）**
   - 支持好友跨设备同步番茄钟起止与窗前陪伴状态，增强共同学习参与感。

### ✅ 近期已完成里程碑

- **✅ 2.5D 双角色穿模、抠图与道具重叠深度清查修复（2026-12-20）**：修补 5 张 WebP 裂口/杂边/重影图层，锁定双人 `doze` 0px 腕部防脱节与小屿侧发发根枢轴、消除绘里推眼镜肘部下掉与双臂重影、重排小屿 3 件书桌道具零重叠并补齐回归单测（174/174 通过）。
- **✅ GitHub Release 发布与桌面端安装包分发（v0.7.3，2026-12-20）**：推送 `master` 与 `v0.7.3` Tag 并发布瘦身后的 Windows x64 NSIS / MSI 与绿色单文件 `.exe` 产物。
- **✅ 第二轮深度性能与续航优化（v0.7.3，2026-12-20）**：Rust Release LTO/strip 二进制瘦身（`.exe` `-7.36 MiB`）、`Insights` 增量聚合缓存、主窗+桌宠智能省电模式及调参面板实机 FPS/显存观测。
- **✅ 2.5D 骨骼系统初轮升级与绘里推眼镜真抬手落地（2026-12-18）**：5 张眼部表情贴片透明镂空、全表情 360° 视线追踪、微扫视/视线先行与推眼镜拆分架构。
