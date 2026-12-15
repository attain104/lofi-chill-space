# Lo-Fi Chill Space 美术制作规范与全流程准备清单（Nano Banana 3 纯网页端版）

> **状态：现行规范** — 适用于第一套「小屿」与后续新角色/主题包的 2.5D 分层资产制作与验收。文档导航见 [docs/README.md](../README.md)。
>
> **目标路线**：先彻底修复第一套（小屿 v1 → v1.5）的抠图与分层痛点并跑通「网页端出图 + 本地 Python 清洗质检」半自动闭环，再按统一硬规范制作第二套「新风格 / 新角色」，最终在引擎中实现双主题热切换。

---

## 一、无 API 条件下的网页端策略：为什么采用“半自动闭环”？

### 1. 关于“自动化操作网页端”的结论
**不建议**使用 Playwright / 浏览器脚本自动驱动 Gemini App 或 Google Flow 网页端批量生图：
- **风控与不稳定**：消费级网页端存在登录态校验、人机验证（CAPTCHA）与反自动化策略，脚本极易被拦截或因前端 DOM 改版失效。
- **抽卡本质需要人眼挑图**：整个第一套修复只需重做 **9 张必做图（+ 若干可选升级图）**，第二套全量也仅约 **22–28 张核心层**。Nano Banana 3 网页端单次即可出多候选（普通 4 张 / Pro 最高 10 张），人眼直接挑出最贴合的一张，总耗时远低于写和修浏览器自动化脚本。

### 2. 推荐的“纯网页端 + 本地 Python 流水线”分工

| 网页端入口 | 核心优势 | 最适合处理的任务 |
| :--- | :--- | :--- |
| **Google Flow** | 交互式点选对象编辑、图层拆分（Layer Decomposition / Extract）、透明底导出（部分高级拆层视订阅套餐而定） | 主视觉拆分成「空书桌 + 道具 + 人物」、窗外风景拆远/中/近 3 层、单物体透明提取 |
| **Gemini App（网页版）** | 免费可用、支持 `@Style` 风格保存复用、圈画局部编辑、透明背景生成、单次多候选 | 定第二套主视觉画风、生成透明底单件道具（台灯/水杯/配饰/发束）、整脸表情差分 |
| **Google AI Studio（网页版）** | 可直接选 `gemini-nano-banana-3` 模型，手动配置透明背景、分辨率（2K）、思考等级（`HIGH`）与精准 System/User Prompt | 需要严格 0px 坐标锁定、反复复现统一 Prompt 的姿势/发束/光照差分 |

**半自动提效核心**：
1. 网页端只做一件事：**按本规范上传参考图 → 粘贴 Prompt → 挑最好的一张下载**，按标准文件名扔进 `art-workbench/inbox/<pack>/`。
2. 剩下的**全部脏活累活交给 [art_pipeline.py](../../scripts/art_pipeline.py)**：自动 2K→`1344×756` 高质量缩图、清除外围幽灵噪点与碎点、0px 对齐漂移检测、自动差值提取表情贴片、自动提取台灯受光叠加层、转 WebP、一键渲染 3×3 九宫格合图验收板（含发丝 ±12° 旋转压力测试）。

---

## 二、阶段一：第一套（小屿 v1 → v1.5）全量 28 张素材体检与修复清单

以下数据来自对 `public/art/rig/*.webp` 的实测像素审计（逻辑画布 `1344×756`）：

### 1. 逐张体检与处置表

| 优先级 | 文件名 | 核心包围盒 (`a≥24`) | 低透明噪点 (`a≤10`) | 实测视觉/像素问题 | 处置方式 |
| :--- | :--- | :--- | :---: | :--- | :--- |
| **P0 必重制** | `lamp-on.webp` | `(130,364)-(375,716)` | 1,718（半透明 16,809！） | 灯杆后大面积粘连窗台木纹与桌面斜切块，金属细杆镂空锯齿 | 网页端透明底重做纯净台灯 |
| **P0 必重制** | `lamp-off.webp` | `(130,364)-(375,716)` | 1,718（半透明 16,809！） | 同上，且关灯后底部桌面仍残留暖黄光斑 | 基于新 `lamp-on` 对象编辑关灯，保持 0px 对齐 |
| **P0 必重制** | `mug-desk.webp` | `(921,603)-(1048,721)` | 50 | 杯口上方悬空一条黑线，杯底带硬切矩形阴影块 | 网页端透明底重做纯净水杯（仅留柔和底部接触影） |
| **P0 必重制** | `hair-bun-bangs.webp` | `(564,136)-(760,381)` | 471 | 两侧矩形平切羽化断层；`y=381` 下颌处残留碎发丝 | 网页端按自然发束独立重做「仅额前刘海」 |
| **P0 必重制** | `hair-bun-side-l.webp` | `(559,212)-(615,376)` | 270 | 顶部直线横切羽化，弹簧旋转时发根脱节 | 网页端重做「顶部收尖藏于发旋下」的左垂发 |
| **P0 必重制** | `hair-bun-side-r.webp` | `(725,212)-(765,378)` | 221 | 同上（顶部直线横切） | 网页端重做自然收尖的右垂发 |
| **P0 必重制** | `hair-long-bangs.webp` | `(582,133)-(758,404)` | 1,054 | 两侧矩形平切；刘海下方残留眉毛碎块与 `y=404` 脸颊竖线 | 网页端按自然发束独立重做「仅额前长发刘海」 |
| **P0 必重制** | `hair-long-side-l.webp` | `(564,217)-(623,544)` | 1,205 | 顶部直线横切羽化，旋转易露缝 | 网页端重做自然收尖的左侧长垂发 |
| **P0 必重制** | `hair-long-side-r.webp` | `(717,217)-(774,543)` | 1,204 | 同上（顶部直线横切） | 网页端重做自然收尖的右侧长垂发 |
| **P1 轻修** | `patch-eye-closed.webp` | `(595,247)-(748,291)` | 88 | 椭圆贴片最外侧沾带少量灰暗鬓角边 | 先用 Python `trim-eye-patches` 收紧外缘羽化；若仍不满意再网页端整脸重绘后差值提取 |
| **P1 轻修** | `patch-eye-half.webp` | `(595,247)-(748,291)` | 88 | 同上（外角带鬓角暗色） | 同上 |
| **P1 轻修** | `patch-eye-happy.webp` | `(595,247)-(748,291)` | 88 | 同上（外角带鬓角暗色） | 同上 |
| **P1 清噪** | `head-base.webp` / `head-sclera.webp` | `(572,117)-(771,365)` | 各 360 | 主体干净，但全图 `x=30..1086` 散落幽灵像素 | Python 一键清噪（无需网页重画） |
| **P1 清噪** | `body-idle/focus/break/doze.webp` | `(444,272)-(901,702)` | 476–2,304 | 主体清晰，但四周散落高达 2,300+ 幽灵噪点 | Python 一键清噪（`doze`/`focus` 若做 P2 动态升级再拆前景手） |
| **P1 清噪** | `hair-bun-back.webp` / `hair-long-back.webp` | `(491,76)-(851,665)` | 440 / 4,971 | 主体良好，但 `hair-long-back` 散落近 5,000 个低透明噪点 | Python 一键清噪 |
| **🟢 保留** | `room-desk.webp` | `(0,0)-(1343,755)` | 1,630（窗洞极净 `max_a=2`） | 整体干净，窗洞通透 | Python 轻清窗洞残余 15px 即可 |
| **🟢 保留** | `eyes-irises.webp` / `head-eye-rim.webp` / `acc-glasses.webp` | 紧凑精确 | 10–913 | 形态干净，仅少量微噪 | Python 轻清低透明噪点 |
| **🟢 保留** | `patch-mouth-mid/happy/talk/surprised.webp` | `(644,311)-(698,343)` | 8–20 | 干净无杂色 | 保持不动 |

> **工作量结论**：第一套修复的 **P0 必做清单只需在网页端重做 9 张图**（台灯 2 张 + 水杯 1 张 + 丸子头前/左/右 3 张 + 长发前/左/右 3 张），其余 19 张均可先靠本地 Python 脚本一键清噪与裁边修复！

### 2. 第一套 P2 进阶升级项（选做，视觉与交互质感飞跃）

| 升级项 | 新增资产文件 | 对应 Nano Banana 3 特性 | 引擎解锁效果 |
| :--- | :--- | :--- | :--- |
| **真实台灯光影层** | `room-desk-lamp-light.webp` | Scene-Aware Relighting（光影重算） | 开灯时书桌木纹、书本、茶杯与人物左肩出现真实暖光反光与柔和阴影，替代纯径向圆圈 |
| **独立写字握笔手** | `body-focus-base.webp` + `arm-focus-pen.webp` | 对象编辑 + 透明底导出 | 激活 `RigParams.writingMotion`（代码中已预留该参数），专注时钢笔与右前臂轻微书写摆动 |
| **前景托腮手掌** | `body-doze-base.webp` + `hand-doze-front.webp` | 图层拆分 / 透明底导出 | 手掌渲染在头部之后并与头部微幅联动，彻底消除托腮穿帮 |
| **窗景三层真视差** | `scenes/window-rain-{far,mid,near}.webp` | Layer Decomposition（拆 3 层 + 补遮挡） | `AmbienceLayer` 从整图平移升级为远慢近快的真 2.5D 窗外景深 |

---

## 三、第一套修复：纯网页端实操 SOP 与 Prompt 模板

> **准备工作**：在开始网页端出图前，先运行一次引导图生成命令：
> ```powershell
> python scripts/art_pipeline.py make-guides --rig-dir public/art/rig --out art-workbench/guides
> ```
> 该命令会在 `art-workbench/guides/` 下生成 `composite-current.png`、`guide-grid-pivots.png`、`guide-hair-zones.png` 以及参考遮罩图，方便你对照位置和检查对齐。

### 通用网页端铁律（每次生成前默念 3 条）
1. **永远锁定画幅**：明确声明 `16:9 widescreen, keep the exact original 0px pixel coordinates, scale, and framing of the reference image — DO NOT crop, zoom, pan, or re-center`。
2. **优先用透明底**：明确要求 `isolated on a fully transparent RGBA background (alpha=0), NO checkerboard pattern, NO white/colored backdrop`。
3. **一次出多张挑最优**：网页端每次生成 4 张候选，优先挑**边缘最干净、位置最不偏移、线稿粗细最匹配参考图**的那一张，下载后直接重命名存入 `art-workbench/inbox/xiaoyu/`。

---

### 任务 A：重做台灯 `lamp-on` 与 `lamp-off`（2 张）

- **A1. `lamp-on.png`**
  - **上传参考图**：`public/art/rig/room-desk.webp` + `public/art/rig/lamp-on.webp`（或 `art-workbench/guides/composite-current.png`）
  - **操作建议**：在 Google Flow / Gemini App 中使用透明背景输出或对象提取。
  - **英文 Prompt（直接复制）**：
    ```text
    Extract and redraw ONLY the vintage brass desk lamp on the left side of the desk (positioned at the exact same pixel coordinates and scale as the reference image, x=130..375, y=364..716 on a 16:9 canvas; DO NOT crop, zoom, or re-center). Warm glowing bulb switched ON inside the brass shade, crisp continuous anime/Kyoto Animation linework on the thin metallic arm and base with NO broken gaps, and a clean soft contact shadow right under the round base only. Remove ALL wooden desk planks, windowsill, wall, curtains, books, and background completely to pure transparent RGBA alpha=0.
    ```
  - **保存为**：`art-workbench/inbox/xiaoyu/lamp-on.png`

- **A2. `lamp-off.png`**
  - **上传参考图**：刚挑出来的干净 `art-workbench/inbox/xiaoyu/lamp-on.png`
  - **操作建议**：直接在网页端用**对象级局部编辑 / 涂抹灯罩内部灯泡**，只改灯泡状态，锁死灯身不动！
  - **英文 Prompt（直接复制）**：
    ```text
    Keep the exact 16:9 framing, pixel coordinates, brass lamp silhouette, and pure transparent RGBA background (alpha=0) of the reference image with 0px shift. Switch the desk lamp OFF: turn the glowing bulb into an unlit cool-grey matte glass bulb, slightly dim and cool the inner shade reflections and metallic highlights to neutral ambient room light, with zero warm yellow glow. Do not move or reshape any part of the lamp.
    ```
  - **保存为**：`art-workbench/inbox/xiaoyu/lamp-off.png`

---

### 任务 B：重做桌面热茶杯 `mug-desk`（1 张）

- **上传参考图**：`art-workbench/guides/composite-current.png`（或 `public/art/rig/mug-desk.webp`）
- **英文 Prompt（直接复制）**：
  ```text
  Redraw ONLY the handmade cream ceramic tea mug sitting on the right side of the desk at the exact original 16:9 pixel coordinates and scale (x=921..1048, y=603..721; DO NOT crop, zoom, or re-center). Clean warm anime gouache/cel-shaded linework matching the reference, filled with amber tea, NO steam or smoke above the rim, NO stray horizontal lines, and only a tiny soft feathered contact shadow directly beneath the ceramic base (no hard rectangular shadow block). Remove everything else to pure transparent RGBA alpha=0.
  ```
- **保存为**：`art-workbench/inbox/xiaoyu/mug-desk.png`

---

### 任务 C：重做丸子头前发与左右自然鬓发（3 张）

> **核心秘诀**：不要再生成一整张前发再用 Python 硬切！3 张分别以 **`public/art/rig/head-base.webp`** 为底图参考，各自独立生成完整自然发束，且顶部自然收拢在发旋/太阳穴处。

- **C1. `hair-bun-bangs.png`（仅额前刘海，绝对不含两侧垂发与眉毛）**
  - **上传参考图**：`public/art/rig/head-base.webp`（可附 `art-workbench/guides/guide-hair-zones.png` 作为区域说明，或在文字中严格限定）
  - **英文 Prompt（直接复制）**：
    ```text
    Keep the exact 16:9 canvas coordinates, head scale, and 0px alignment of the reference head-base image (DO NOT crop, enlarge, or re-center). Draw ONLY the airy, feathery dark chestnut-brown anime front bangs covering the forehead and top crown (y=128..258), with natural wispy parted tips ending cleanly above the eyebrows. STRICTLY DO NOT draw any side hair locks below the temples (nothing below y=260), DO NOT draw eyebrows, eyes, face, ears, scalp, or back bun. Match the exact Kyoto Animation linework and chestnut-brown hair palette of the reference. Pure transparent RGBA background (alpha=0).
    ```
  - **保存为**：`art-workbench/inbox/xiaoyu/hair-bun-bangs.png`

- **C2. `hair-bun-side-l.png`（左侧独立垂落鬓发，发根自然收尖）**
  - **上传参考图**：`public/art/rig/head-base.webp` + 刚做好的 `hair-bun-bangs.png`
  - **英文 Prompt（直接复制）**：
    ```text
    Keep the exact 16:9 canvas coordinates and 0px alignment of the reference head image (DO NOT crop or re-center). Draw ONLY a single natural face-framing left side hair lock (viewer's left side of the face, x=555..620, y=185..380) in dark chestnut-brown anime style matching the reference bangs. IMPORTANT: Give the top root of this hair strand a complete, naturally tapered organic root curving up into the left temple (around y=185..215) so it tucks cleanly underneath the bangs even when rotated ±12 degrees — NO straight horizontal cut edge at the top! Remove the face, bangs, right hair, back hair, and everything else to pure transparent RGBA alpha=0.
    ```
  - **保存为**：`art-workbench/inbox/xiaoyu/hair-bun-side-l.png`

- **C3. `hair-bun-side-r.png`（右侧独立垂落鬓发，发根自然收尖）**
  - **上传参考图**：`public/art/rig/head-base.webp` + `hair-bun-bangs.png`
  - **英文 Prompt（直接复制）**：
    ```text
    Keep the exact 16:9 canvas coordinates and 0px alignment of the reference head image (DO NOT crop or re-center). Draw ONLY a single natural face-framing right side hair lock (viewer's right side of the face, x=720..780, y=185..380) in dark chestnut-brown anime style matching the reference bangs. IMPORTANT: Give the top root of this hair strand a complete, naturally tapered organic root curving up into the right temple (around y=185..215) so it tucks cleanly underneath the bangs even when rotated ±12 degrees — NO straight horizontal cut edge at the top! Remove the face, bangs, left hair, back hair, and everything else to pure transparent RGBA alpha=0.
    ```
  - **保存为**：`art-workbench/inbox/xiaoyu/hair-bun-side-r.png`

---

### 任务 D：重做披肩长发前发与左右自然长鬓发（3 张）

- **D1. `hair-long-bangs.png`**
  - 同 C1 流程，上传 `head-base.webp` + `hair-long-back.webp`：
    ```text
    Keep the exact 16:9 canvas coordinates and 0px alignment of the reference head-base image (DO NOT crop, enlarge, or re-center). Draw ONLY the soft, silky dark chestnut-brown anime front bangs for a long-hair style covering the forehead and top crown (y=126..260), with delicate wispy tips ending above the eyes. STRICTLY DO NOT draw any hanging side locks below y=262, DO NOT draw eyebrows, eyes, face, ears, or back hair. Match the exact chestnut-brown color and soft highlights of hair-long-back. Pure transparent RGBA background (alpha=0).
    ```
- **D2. `hair-long-side-l.png` & D3. `hair-long-side-r.png`**
  - 上传 `head-base.webp` + `hair-long-bangs.png` + `hair-long-back.webp`：
    ```text
    Keep the exact 16:9 canvas coordinates and 0px alignment of the reference head image (DO NOT crop or re-center). Draw ONLY the viewer's LEFT [or RIGHT for side-r] long graceful face-framing chestnut-brown hair lock draping smoothly past the cheek down past the collarbone (y=185..545), matching hair-long-back linework and highlights. IMPORTANT: Taper the top root naturally into the temple area (y=185..215) so it hides cleanly behind the bangs when swinging ±12 degrees — NO flat horizontal cut line! Pure transparent RGBA background (alpha=0).
    ```

---

### 任务 E（可选 P2）：台灯真实光影层 `room-desk-lamp-light`

1. 上传 `public/art/rig/room-desk.webp` + 新做好的干净 `lamp-on.png`（叠合后的桌面图 `art-workbench/guides/desk-with-lamp.png`）。
2. 在网页端让 Nano Banana 3 执行一次 **Scene-Aware Relighting**：
   ```text
   Keep the exact 16:9 pixel layout, furniture edges, wooden grain, notebook, books, cassette, and plant at 0px shift (DO NOT move or alter any object shape, keep the window opening transparent/unchanged). Relight the indoor room and wooden desk realistically as if ONLY the warm golden brass desk lamp on the left is switched ON in a dim dusk room: cast a soft warm amber light pool across the left and center wooden desktop, gentle warm specular rim light on the open notebook pages and chair edge, and soft realistic shadows extending toward the right.
   ```
3. 下载后存为 `art-workbench/inbox/xiaoyu/room-desk-lit.png`，用我们的 Python 脚本自动提取纯暖光叠加层：
   ```powershell
   python scripts/art_pipeline.py extract-light --unlit public/art/rig/room-desk.webp --lit art-workbench/inbox/xiaoyu/room-desk-lit.png --out public/art/rig/room-desk-lamp-light.webp
   ```

---

### 第一套修复完成后的本地一键处理与验收命令

```powershell
# 1. 先对现有保留层执行一键幽灵噪点清洗 + 眼部贴片外角修边（会先自动备份到 art-workbench/backup/）
python scripts/art_pipeline.py sanitize-existing --rig-dir public/art/rig --backup-dir art-workbench/backup/v1-original --trim-eye-patches

# 2. 将你在网页端下载放到 inbox 的 9 张新 PNG 批量缩图、清噪、查对齐并输出到 public/art/rig/
python scripts/art_pipeline.py clean-batch --in art-workbench/inbox/xiaoyu --out public/art/rig --size 1344x756

# 3. 跑全量体检 + 生成 3×3 九宫格验收板（含发丝 ±12° 旋转压力测试！）
python scripts/art_pipeline.py audit --rig-dir public/art/rig
python scripts/art_pipeline.py preview --rig-dir public/art/rig --out art-workbench/qa/xiaoyu-v1.5-qa.png
```

---

## 四、阶段二：第二套（新风格 / 新角色双主题切换）资产清单与硬性规范

为了在课程答辩中形成强烈视觉反差与技术亮点，第二套建议做到**“画风明显区分 + 同套 2.5D 骨骼引擎无缝驱动”**。

### 1. 第二套双主题方向建议（二选一或自由融合）

- **方案 A · 都市霓虹雨夜水彩风（推荐，反差最强）**
  - **角色**：佩戴微光降噪耳机或圆框眼镜的温柔少年 / 短发女生，穿深藏青针织衫或落肩卫衣，桌边是复古机械键盘/手账本、磨砂玻璃冰美式/温热手冲壶、暖白小建筑师台灯或霓虹小夜灯。
  - **画风**：厚涂水彩 + 细彩色线稿（偏向清透空气透视的现代都市 Lo-Fi 电影插画质感），与第一套温暖日系木质书房形成“日系木屋 vs 城市深夜窗台”的绝佳双主题对比。
- **方案 B · 暖阳咖啡馆 / 复古胶片插画风**
  - **角色**：系亚麻围裙或穿复古学院风马甲的短发伴学伙伴，靠窗木吧台上有手冲咖啡、黑胶唱片机或复古收音机、暖光玻璃吊灯。
  - **画风**：柔和蜡笔肌理 + 暖米色胶片颗粒感，整体风格更偏艺术绘本风。

### 2. 第二套必须严格遵守的 7 条工程硬规范

1. **画布与安全线规范**
   - 网页端一律按 **16:9（2K）** 生成，本地脚本统一落地为 **`1344×756`**（或与第一套同步升级到 `1600×900`）。
   - **桌沿水平线一致**：书桌后沿（人物腰腹与桌面交界线）控制在画布高度的 **`84%–86%` 处**（在 `1344×756` 下约为 `y = 635..650`），确保后发裁剪 `deskBackEdgeY` 与不同屏幕比例下的底边锚定效果完美。
   - **窗洞通透规范**：窗框内部必须留出 **≥ 55% 屏宽、≥ 55% 屏高** 的纯透明区（`alpha = 0`），让底层 6 套窗外风景和粒子特效完整露出。
2. **中性基准光照规范**
   - 角色和桌面基础层使用**柔和无强方向性的自然光**，禁止把强暖黄台灯光或强蓝夜景光直接画死在皮肤和衣服上；真实灯效统一交给 `room-desk-lamp-light.webp` 叠加层处理。
3. **脖颈防漏缝规范**
   - `body-*.webp` 必须为“无头且带圆润向上延伸脖颈桩”，其顶部 `y_min` 必须高于 `head-base.webp` 下巴 `y_max` 至少 **25–35px**，保证歪头 ±10° 和呼吸拉伸时绝不出现白缝。
4. **眼睛三层留白规范**
   - `eyes-irises.webp` 中的左右虹膜需画成完整圆润瞳孔（可比可见眼眶上下略多出 2–3px），配合 `head-sclera`（纯眼白）和 `head-eye-rim`（完整睫毛眼框遮罩），鼠标 360° 视线追踪绝不露白边。
5. **发束自然收尖规范**
   - 严禁一张整前发用脚本矩形切割！必须拆成 `back`、`bangs`、`side-l`、`side-r` 四个完整有机发束，其中 `side-l` / `side-r` 顶部发根自然收尖藏于发旋/刘海之下。
6. **表情整脸生成 + Python 差值提取规范**
   - 网页端只用 `head-base` 生成 3 张整脸眼部变化图（半睁、闭眼、笑眼）和 4 张整脸嘴部变化图（微张、微笑、说话张口、惊讶 O 口），**不让 AI 手动抠贴片**，统一下载后用 `art_pipeline.py extract-patch` 自动算像素差值提取出 0px 锁定、零杂色的贴片！
7. **命名与双主题目录契约（后续代码改造直接对接）**
   ```text
   public/art/packs/
   ├── xiaoyu/                  # 主题一：窗前书房·小屿（v1.5 修复升级版）
   │   ├── room-desk.webp
   │   ├── room-desk-lamp-light.webp   # [可选升级] 真实台灯暖光叠加层
   │   ├── lamp-on.webp / lamp-off.webp
   │   ├── mug-desk.webp
   │   ├── body-{idle,focus,break,doze}.webp
   │   ├── arm-focus-pen.webp          # [可选升级] 独立书写握笔前景层
   │   ├── hand-doze-front.webp        # [可选升级] 独立托腮前景手掌层
   │   ├── head-{base,sclera,eye-rim}.webp & eyes-irises.webp
   │   ├── patch-eye-{half,closed,happy}.webp
   │   ├── patch-mouth-{mid,happy,talk,surprised}.webp
   │   ├── hair-{styleA,styleB}-{back,bangs,side-l,side-r}.webp
   │   └── acc-glasses.webp            # 可扩展为多配饰 Record<string, string>
   └── <pack2-id>/              # 主题二：新风格/新角色（完全同构目录！）
       └── ...（与上面完全一致的文件名结构）
   ```

### 3. 第二套完整资产清单（按优先级分组）

| 组别 | 资产清单 | 数量 | 网页端生产方式 |
| :--- | :--- | :---: | :--- |
| **G1. 场景与道具（必做）** | `room-desk`、`lamp-on`、`lamp-off`、`mug-desk` | 4 | 主视觉 Layer Decomposition 拆出 + 透明提取 + 对象编辑关灯 |
| **G2. 身体姿态（必做）** | `body-idle`、`body-focus`、`body-break`、`body-doze` | 4 | 以 `body-idle` 为底图，局部涂抹双臂区重绘（锁死颈部/双肩） |
| **G3. 头部与眼部基础（必做）** | `head-base`、`head-sclera`、`eyes-irises`、`head-eye-rim` | 4 | `head-base` 去刘海素体 → 局部擦虹膜得眼白 → 透明提取虹膜与眼框 |
| **G4. 表情与口型（必做）** | `patch-eye-{half,closed,happy}`、`patch-mouth-{mid,happy,talk,surprised}` | 7 | 网页端局部改整脸 + `art_pipeline.py extract-patch` 自动差值提取 |
| **G5. 默认发型（必做）** | `hair-default-{back,bangs,side-l,side-r}` | 4 | 以 `head-base` 为底，透明底分别生成 4 缕自然完整发束 |
| **G6. 装扮扩展（推荐）** | 第 2 套发型（4 层）+ 1–2 件头部配饰（如眼镜/耳机/发卡） | 5–6 | 同 G5，全部原生透明 RGBA PNG |
| **G7. 光影与微动（加分项）** | `room-desk-lamp-light`、`arm-focus-pen`、`hand-doze-front` | 3 | Relighting 差值提取 + 前景手透明拆分 |

> **小计**：第二套最小可运行闭环仅需 **23 张核心图（G1–G5）**，完整双发型 + 光影动态版约 **31 张**。配合 `@Style` 和本地 Python 清洗工具，拆成 2–3 个半天即可稳定落地。

### 4. 双主题切换代码扩展契约（第一套修完后实施）

后续代码只需做轻量解耦（不破坏现有任何功能）：
- `src/types/index.ts`：新增 `export type CompanionPackId = 'xiaoyu' | '<pack2-id>';`，在 `SpaceSettings` 中加入 `companionPack: CompanionPackId`。
- `src/engines/companionRigTypes.ts`：在 `RigManifest` 增加 `id`、`label`、`deskBackEdgeY`（不同画风允许不同桌沿高度）以及可选字段 `staticLayers.lampLightOverlay?`、`foregroundArms?.focusPen?`、`foregroundArms?.dozeHand?`。
- `src/engines/rig/manifest.ts`：导出 `RIG_PACKS: Record<CompanionPackId, RigManifest>`，并将 `CompanionRigCanvas` 的点击热区 `hitRegions` 迁入各 Pack 配置中，使两套场景的台灯/茶杯/笔记本可以摆在不同位置！

---

## 五、质量验收标准（DoD）与命令速查

每张新图入库前，必须通过以下 4 条验收标准：
1. **尺寸与对齐**：全部精确 `1344×756`（RGBA WebP），差分图在非编辑区的像素漂移 `drift == 0px`（`art_pipeline.py` 自动检测）。
2. **边缘纯净度**：画布外围 `alpha ≤ 10` 幽灵像素为 `0`，无孤立碎点，道具无背景木纹/硬阴影粘连。
3. **动态压力测试通过**：在 `art-workbench/qa/*-qa.png` 的 9 宫格验收图中，**发丝 ±12° 旋转格**无顶部平切露缝、**闭眼/笑眼格**无眼周色差或鬓角灰边、**全姿态格**颈部与桌面接触严丝合缝。
4. **实机验证**：在应用中按 `Ctrl+Shift+L` 打开 `RigDebugPanel`，拖动 `headX/headY/headZ`、`breeze`、切换 4 种姿态 + 5 种表情 + 开关灯 + 4 套色温，全程无穿帮闪烁。

### `scripts/art_pipeline.py` 常用命令速查

```powershell
# 1. 生成网页端辅助参考图与标准参考遮罩
python scripts/art_pipeline.py make-guides --rig-dir public/art/rig --out art-workbench/guides

# 2. 全量像素体检（检查噪点、包围盒异常、孤立碎片）
python scripts/art_pipeline.py audit --rig-dir public/art/rig

# 3. 一键备份并清洗现有第一套素材（去幽灵噪点 + 修复眼部贴片外角灰边）
python scripts/art_pipeline.py sanitize-existing --rig-dir public/art/rig --backup-dir art-workbench/backup/v1-original --trim-eye-patches

# 4. 批量清洗网页端下载的新 PNG 并转 WebP 入库
python scripts/art_pipeline.py clean-batch --in art-workbench/inbox/xiaoyu --out public/art/rig --size 1344x756

# 5. 从“网页端整脸表情图”自动差值提取纯净眼/嘴贴片（含 0px 漂移校验）
python scripts/art_pipeline.py extract-patch --base public/art/rig/head-base.webp --variant art-workbench/inbox/xiaoyu/expr-eye-closed.png --out public/art/rig/patch-eye-closed.webp --region eyes

# 6. 从“开灯/关灯桌面图”自动提取真实台灯暖光叠加层
python scripts/art_pipeline.py extract-light --unlit public/art/rig/room-desk.webp --lit art-workbench/inbox/xiaoyu/room-desk-lit.png --out public/art/rig/room-desk-lamp-light.webp

# 7. 一键生成 3×3 九宫格综合验收图（含发丝 ±12° 旋转压力测试）
python scripts/art_pipeline.py preview --rig-dir public/art/rig --out art-workbench/qa/xiaoyu-qa.png
```
