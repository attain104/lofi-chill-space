# 美术升级与双主题系统开发交接文档（2026-12-14）

> **用途**：供新对话窗口快速接手上下文，直接继续下一阶段工作（导入都市窗外风景、实机微调与后续扩展）。

---

## 一、本轮已完成的核心成果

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

- **美术风格与人设**：以《再见绘梨》为气质灵感现代化改造的都市程序员 OL「绘里」——日式手绘漫画 G 笔线稿 + 细排线 + 低饱和水彩平涂；凌乱黑碎狼尾短发 + 浅冷灰蓝半睁眼眸 + 白衬衫/黑领结/方领黑背心 + 银表 + 原作彩蛋细框眼镜。
- **都市全景场景与道具（与小屿错位布局）**：
  - `room-desk.webp`：极窄哑光黑全景无竖框落地窗（纯透明窗洞）+ 现代深灰工学椅背 + 左侧几何多肉/复古便携摄像机彩蛋/低倾角发光数位屏 + 中央 65% 撞色机械键盘 + 右侧极简音箱。
  - `room-desk-lit.webp` + `lamp-on.webp` / `lamp-off.webp`（右侧磨砂玻璃包豪斯蘑菇暖灯，轮廓重合率 **99.86%**）+ `mug-desk.webp`（暖拿铁杯）。
- **完整骨骼与表情层（全部 0px 对齐）**：
  - 4 种姿态 + 2 个前景微动层：`body-idle`、`body-focus`、`body-focus-base` + `arm-focus-pen`（65% 机械键盘敲键微动）、`body-break`、`body-doze` + `hand-doze-front`。
  - 头部、眼部与配饰：`head-base`、`head-sclera`、`eyes-irises`、`head-eye-rim`、`acc-glasses`（细框钛金属知性眼镜）。
  - 漫画碎短发 4 束：`hair-short-{back,bangs,side-l,side-r}.webp`（单发型，`swayScale: 0.68`）。
  - 全部 7 张表情与口型贴片：`patch-eye-{half,closed,happy}.webp`、`patch-mouth-{mid,talk,happy,surprised}.webp`（实测全部 `shift=(+0, +0)` 零偏移）。

### 3. 2.5D 引擎升级与双主题热切换（已全量生效）
- **核心引擎**：
  - [companionRigTypes.ts](file:///d:/lofi-chill-space/src/engines/companionRigTypes.ts)、[manifest.ts](file:///d:/lofi-chill-space/src/engines/rig/manifest.ts)：新增多皮肤包注册表 `RIG_PACKS`（`xiaoyu` + `eri`）、每包独立 `deskBackEdgeY` / `hitRegions` / 角色文案 / 推荐声线，新增 `roomDeskLit`、`bodies.focusBase`、`foregroundArms.{focusPen,dozeHand}` 可选升级层。
  - [rigRenderer.ts](file:///d:/lofi-chill-space/src/engines/rig/rigRenderer.ts)、[companionRigEngine.ts](file:///d:/lofi-chill-space/src/engines/companionRigEngine.ts)：实现开灯实景平滑淡入淡出（`lampFade`）、专注态前景手微动节律、托腮前景手防穿帮绘制。
  - [atmosphereRenderer.ts](file:///d:/lofi-chill-space/src/engines/rig/atmosphereRenderer.ts)：台灯光柱金色浮尘改为自动跟随当前皮肤的 `pivots.lampBulb`（左黄铜灯 / 右蘑菇灯均精准匹配），有实景开灯底图时自动柔化合成径向光晕。
- **状态持久化与 UI 入口**：
  - [index.ts](file:///d:/lofi-chill-space/src/types/index.ts)、[useSpaceStore.ts](file:///d:/lofi-chill-space/src/store/useSpaceStore.ts)：新增持久化字段 `companionPack`（默认 `'xiaoyu'`）。
  - [CompanionStage.tsx](file:///d:/lofi-chill-space/src/components/companion/CompanionStage.tsx)、[CompanionRigCanvas.tsx](file:///d:/lofi-chill-space/src/components/CompanionRigCanvas.tsx)、[RigDebugPanel.tsx](file:///d:/lofi-chill-space/src/components/RigDebugPanel.tsx)、[CompanionLampSection.tsx](file:///d:/lofi-chill-space/src/components/settings/CompanionLampSection.tsx)、[SpaceHudBar.tsx](file:///d:/lofi-chill-space/src/components/SpaceHudBar.tsx)：支持在**设置面板**和**装扮面板（`Ctrl+Shift+L`）**一键切换「小屿 ↔ 绘里」，自动适配单发型隐藏、专属文案（`绘里 在线` / `专注码字` / `蘑菇台灯` / `细框眼镜`）、独立点击热区以及 Edge 默认声线联动（`XiaoyiNeural` ↔ `XiaoxiaoNeural`）。

### 4. 本地自动化工具与规范文档
- [scripts/art_pipeline.py](file:///d:/lofi-chill-space/scripts/art_pipeline.py)：本地 Python 清洗、像素审计、引导图/遮罩生成、0px 表情差值提取、开灯光影提取与 3×3 九宫格验收板工具。
- [ART_PRODUCTION_SPEC.md](file:///d:/lofi-chill-space/docs/art-pipeline/ART_PRODUCTION_SPEC.md)：全流程美术制作规范与命令速查。
- [PACK2_ERI_SCENES_PROMPTS.md](file:///d:/lofi-chill-space/docs/art-pipeline/PACK2_ERI_SCENES_PROMPTS.md)：4 套全新都市电影感窗外风景的网页端 Nano Banana 3 Prompt（含小巧思）。
- `.gitignore` 已忽略临时工作台 `art-workbench/`。

### 5. 验证状态
- `npm run lint`（`tsc --noEmit`）：✅ 通过
- `npm run lint:ui`：✅ 通过（50 files, 0 regressions）
- `npm test`（Vitest）：✅ 19/19 套件、73/73 测试全部通过（含新增 P2 渲染与多皮肤包测试）
- `npm run build`（`tsc -b && vite build`）：✅ 通过

---

## 二、下个窗口待办清单（按优先级）

1. **实机体验与微调双主题切换（立即可做）**
   - 启动 `npm run dev` 打开 `http://localhost:5173/?rigDebug=1`，在装扮面板或设置面板切换 **「小屿 ↔ 绘里」**；
   - 重点在 16:9 宽屏下检查：绘里敲机械键盘右手微动幅度（`rigRenderer.ts` 中 `penDx/penDy`）、托腮手与下巴贴合、眨眼/说话口型、细框眼镜位置与蘑菇灯开关平滑过渡。
2. **接入用户网页端生成的 4 套都市窗外风景（高优先级）**
   - 用户按 [PACK2_ERI_SCENES_PROMPTS.md](file:///d:/lofi-chill-space/docs/art-pipeline/PACK2_ERI_SCENES_PROMPTS.md) 在网页端生成后放入 `art-workbench/inbox/pack2-scenes/`：
     - `urban-neon-rain`（都市霓虹雨夜高架）
     - `cinema-dusk-rooftop`（落日天台与露天放映幕）
     - `dawn-metro-bay`（清晨海湾都市与薄雾轻轨）
     - `midnight-snow-tower`（深夜雪夜都会与便利店微光）
   - 下个窗口直接帮用户：批量压缩转 `1344×756` WebP 入库 `public/art/scenes/` → 扩展 `BuiltinBackgroundId`、`AmbienceLayer.tsx`（含专属都市光效/粒子，若在 Google Flow 拆了远/中/近 3 层则一并升级真 3 层视差！）与场景选择器 → 可选支持切到绘里时自动推荐都市窗景。
3. **绘里专属对话彩蛋与桌面端打包（可选加分）**
   - 在 `src/config/companionDialogues.ts` 中为绘里增加几句克制、带电影与写代码梗的专属对话气泡（按 `companionPack` 区分小屿 / 绘里文案）；
   - 所有美术与交互打磨完毕后运行 `npm run build:desktop` 重新打一版 Windows Tauri 桌面安装包供课程展示。
