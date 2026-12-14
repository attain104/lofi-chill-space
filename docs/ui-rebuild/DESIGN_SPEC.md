# lofi-chill-space · UI 与按钮系统重建方案

> **状态：现行规范（已落地）** — 已于 `c2bc4ef` 落地至 `src/index.css`、`tailwind.config.js` 与 `src/components/ui/`，并由 `npm run lint:ui` 持续防回退。历史执行任务书已归档至 [UI_REBUILD_HANDOFF.md](../archive/UI_REBUILD_HANDOFF.md)。
>
> 方向：**和纸文具 × 雕塑黄铜**，按编辑部版式的纪律落地。
> 核心原则只有三条：**材质分明暗、强调色有预算、圆角有法度**。

---

## 0. 三条设计法则（后面所有参数都从这里推出）

| 法则 | 内容 | 违规示例（现状） |
|---|---|---|
| **材质法则** | 浅色主题 = 和纸：偏不透明、暖色投影、纤维颗粒、顶部白色"折痕"高光。深色主题 = 漆木/夜灯：更通透、黑色硬边、灯光照在边缘的暖/冷色高光、投影更深更紧。 | 四套主题共用 `rgba(8,6,4,.45)` 阴影 |
| **强调色预算** | 主屏静置时，accent 只能出现在 **≤ 3 处**：①当前打开面板的键位指示 ②计时进度 ③播放中的黑胶标签。其余图标一律用墨色分级。 | HUD 里所有图标都是 `palette.accent` |
| **方圆律** | 器物（表盘/黑胶/印章/开关钮）= 正圆；临时浮签（Toast/轻提醒/胶囊入口）= 胶囊形；控件 = `10px`；容器 = `18px`；**嵌套内圆角 = 外圆角 − 内边距**。全站只用这 5 种。 | `md/lg/xl/2xl/full` 混用 |

---

## 1. 视觉定调：材质 Token 表

### 1.1 设计思路

- **所有颜色以 RGB 通道变量存储**（`--cs-ink: 43 41 35`），这样 Tailwind 的 `<alpha-value>` 和 CSS 的 `rgb(var(--x) / .06)` 都能用。
- **hover 用墨色叠加，不再用黑色叠加**：`hover = rgb(var(--cs-ink) / .055)`。浅色主题里 ink 是深色，叠加后变暗；深色主题里 ink 是浅色，叠加后提亮。一个 token 自动适配四套主题，`hover:bg-black/5` 的问题从根上消失。
- **内高光同样借用 ink**：深色主题的边缘高光是 `rgb(var(--cs-ink) / .07)`。dusk 的 ink 偏暖，night 的 ink 偏冷，于是高光自然带上"台灯暖光 / 月光冷光"的色温，不用单独调。
- **投影按主题着色**：浅色主题的阴影是带色相的暖棕（paper）或墨绿（sage），所以不会发灰发脏；深色主题用接近纯黑的阴影，并加 1px 硬底边，表现木器厚度。

### 1.2 主题色板（新增衍生色已算好对比度）

| Token | paper | sage | dusk | night | 用途 |
|---|---|---|---|---|---|
| `--cs-accent-hi` | `166 132 90` | `95 138 107` | `216 180 136` | `165 189 214` | 黄铜渐变受光面 |
| `--cs-accent-lo` | `110 82 50` | `59 91 69` | `165 126 82` | `111 139 171` | 黄铜渐变背光面 / 描边 |
| `--cs-accent-ink` | `110 82 50` | `59 91 69` | `216 180 136` | `165 189 214` | **小字号 accent 文字**（对比度 ≥ 6:1） |
| `--cs-on-accent` | `251 246 236` | `244 248 243` | `30 26 22` | `18 21 25` | 主按钮上的文字。**深色主题用深字**（`#C69C6D` 上放白字对比度只有约 2.3:1，深字约 7:1） |
| `--cs-shadow-rgb` | `74 58 36` | `38 56 44` | `8 6 4` | `2 4 8` | 投影色相 |
| `--cs-danger` | `164 73 58` 朱砂 | `156 74 62` | `217 132 113` | `216 138 138` | 危险操作，不用纯红 |
| `--cs-ok` | `92 122 74` | `76 115 88` | `154 176 120` | `132 178 150` | 连线状态 |
| `--cs-warn` | `176 128 52` | `168 128 60` | `214 170 98` | `206 176 120` | 重连中 |

### 1.3 材质层（浅色两套共享一份，深色两套共享一份）

| Token | 浅色·和纸 | 深色·漆木/夜灯 | 说明 |
|---|---|---|---|
| `--cs-surface-a` | `.80` | `.74` | 常驻浮层透明度 |
| `--cs-surface-a-strong` | `.94` | `.90` | 弹窗/菜单（需要阅读） |
| `--cs-blur` / `--cs-sat` | `14px` / `1.2` | `18px` / `1.05` | 深色更多模糊、更少饱和，避免插画透出脏色 |
| `--cs-edge` | `ink / .09` | `0 0 0 / .45` | 外描边：纸的切边 vs 木的暗边 |
| `--cs-edge-strong` | `ink / .16` | `ink / .14` | outline 按钮、输入框 |
| `--cs-rim` | `255 255 255 / .75` | `ink / .07` | 顶部 1px 内高光（"折痕"/"灯光掠过边缘"） |
| `--cs-hover` | `ink / .055` | `ink / .07` | **替代 `hover:bg-black/5`** |
| `--cs-press` | `ink / .09` | `ink / .11` | active 状态 |
| `--cs-selected` | `accent / .12` | `accent / .18` | 选中项底色 |
| `--cs-groove` | `ink / .05` | `0 0 0 / .22` | 分段控制器/开关的底槽 |
| `--cs-knob` | `surface` | `ink / .92` | 开关钮（深色主题里钮必须是亮的） |
| `--cs-grain-opacity` / blend | `.05` / `multiply` | `.07` / `soft-light` | 纸纤维 / 木纹噪点 |
| `--cs-glow` | `none` | dusk: `0 0 22px -6px accent/.35`；night: `…/.22` | 只给主按钮和印章用的"灯下"辉光 |

阴影分三级（浅色带暖色相，深色带 1px 硬底边）：

```
浅色 shadow-1  0 1px 1px  sh/.06, 0 2px 6px  -2px sh/.12          ← Dock、按钮
浅色 shadow-2  0 1px 2px  sh/.06, 0 8px 24px -10px sh/.28         ← 卡片、器物底座
浅色 shadow-3  0 2px 4px  sh/.06, 0 24px 56px -18px sh/.35        ← 弹窗
深色 shadow-1  0 1px 0 #000/.35,  0 2px 8px  -2px #000/.40
深色 shadow-2  0 1px 0 #000/.40,  0 12px 32px -12px #000/.60
深色 shadow-3  0 2px 0 #000/.40,  0 28px 64px -20px #000/.70
```

---

## 2. 基础组件体系 `src/components/ui/`

```
src/components/ui/
├─ cn.ts               # 10 行的 className 合并函数，不引入依赖
├─ Surface.tsx         # <Surface level="dock|card|dialog|capsule">
├─ Button.tsx          # Button + IconButton
├─ Seal.tsx            # 印章按钮（仪式性动作）
├─ SegmentedControl.tsx
├─ TactileSwitch.tsx
├─ AnalogSlider.tsx
├─ Stepper.tsx
├─ Select.tsx
├─ Toast.tsx           # 统一 Achievement / BondLevel / 升级 Toast
└─ index.ts
```

### 2.1 尺寸与圆角

| size | 高度（标准 / 小窗） | 水平内边距 | 圆角 | 字号 | 图标 |
|---|---|---|---|---|---|
| `xs` | 24 / 22 | 8 | 7 | 11.5 | 14 |
| `sm` | 28 / 26 | 10 | 8 | 12.5 | 15 |
| `md`（默认） | 32 / 28 | 12 | 10 | 13 | 16 |
| `lg` | 40 / 34 | 16 | 12 | 14 | 18 |

图标统一 `strokeWidth={1.75}`。Lucide 默认的 2 在半透明浮层上会显得粗笨，1.5 在深色背景上又容易发虚，1.75 两边都合适。

### 2.2 按钮变体

| 变体 | 视觉 | 何时用 | 规则 |
|---|---|---|---|
| `primary`（黄铜） | 三段竖向渐变 `hi → accent → lo`，顶部内高光 `white/.28`，底部内阴影 `black/.12`，`1px accent-lo` 描边，深色主题叠加 `--cs-glow` | 弹窗主确认、计时"继续"、轻提醒"知道了" | **每个浮层最多 1 个** |
| `tonal` | `accent/.12` 底色 + `accent-ink` 文字，无描边 | 次要但带品牌色的操作："稍后""查看故事" | 可多个 |
| `ghost` | 透明，`ink/.78` 文字，hover 用 `--cs-hover` | 取消、工具栏文字按钮 | 默认选择 |
| `outline` | `--cs-edge-strong` 描边 + `surface/.5` 底 + 顶部 rim 高光 | 和 primary 并排的"取消"、表单二级操作 | — |
| `danger` | 外观同 ghost，文字用 `--cs-danger`，hover 底色 `danger/.10` | 删除、重置 | 不可逆操作需要二次确认，确认按钮用 `danger` + `solid` |
| `icon` | 正方形，`--cs-icon` 墨色，选中时用 `selected` 底色、`accent-ink` 图标、底部 10×2 黄铜键位刻痕 | Dock、卡片右上角 | **必须传 `label`**（同时用作 aria-label 和 tooltip） |
| `seal`（印章） | 正圆，`-3deg` 倾斜，双层内框（`on-accent/.35` 细线加 `accent-lo` 粗线），中间一个衬线字（"始 / 续 / 成"） | 开始专注、完成番茄钟、领取成就 | **全屏同时最多 1 个**，用于仪式性动作 |

### 2.3 物理微交互（所有变体共用）

| 状态 | 参数 |
|---|---|
| hover | 背景/颜色过渡 `160ms cubic-bezier(.2,.8,.2,1)`；primary 用 `filter: brightness(1.06)`；icon 的图标从 `--cs-icon` 变为 `ink` |
| active | `translateY(.5px) scale(.98)`，`80ms`；primary 改为内凹阴影 `inset 0 1px 2px black/.22`，像黄铜被按下去 |
| focus-visible | `outline: 2px solid accent/.6; outline-offset: 2px`（outline 会跟随圆角，WebView2 和 WKWebView 都支持），只在键盘操作时出现 |
| disabled | `opacity .42`，去掉阴影，`cursor: not-allowed` |
| reduced-motion | 去掉所有 transform，只保留颜色过渡 |

### 2.4 组件 API

```ts
// Button
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'tonal' | 'ghost' | 'outline' | 'danger';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  solid?: boolean;            // 只对 danger 生效：二次确认时的实心按钮
  leading?: LucideIcon; trailing?: LucideIcon;
  loading?: boolean; block?: boolean;
};

// IconButton
type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: LucideIcon;
  label: string;              // 必填：aria-label + title
  size?: 'sm' | 'md';
  active?: boolean;           // 对应面板已打开 → 黄铜刻痕
  badge?: boolean | number;   // 小红点 → accent 圆点（不用红色）
  ribbon?: boolean;           // 书签丝带（羁绊入口专用）
};

// Seal
type SealProps = { glyph: string; label: string; size?: 36 | 44 | 56; onClick(): void };

// SegmentedControl —— 替代 5 种 Tab 写法
type SegmentedControlProps<T extends string> = {
  value: T; onChange(v: T): void;
  options: { value: T; label?: string; icon?: LucideIcon; hint?: string }[];
  variant?: 'groove' | 'tabs';    // groove: 底槽滑块（默认）；tabs: 下划线（大面板分区）
  size?: 'xs' | 'sm' | 'md'; block?: boolean; 'aria-label': string;
};

// TactileSwitch —— 替代原生 checkbox
type TactileSwitchProps = { checked: boolean; onChange(v: boolean): void; label: string; description?: string; size?: 'sm' | 'md' };

// AnalogSlider —— 升级 .cs-range
type AnalogSliderProps = { value: number; min?: number; max?: number; step?: number;
  onChange(v: number): void; label: string; ticks?: number;   // 刻度数，默认 4 段
  format?(v: number): string; showValue?: boolean };

// Stepper —— 替代 input[type=number]；长按 400ms 后每 80ms 连续加减
type StepperProps = { value: number; min: number; max: number; step?: number; unit?: string; onChange(v: number): void };

// Select
type SelectProps<T> = { value: T; options: { value: T; label: string }[]; onChange(v: T): void; label: string };
```

### 2.5 五种 Tab → 两种变体，对应关系

| 现状 | 新写法 |
|---|---|
| 声景弹窗 · 底槽胶囊 | `groove`, `md` |
| 待办抽屉 · inline 胶囊 | `groove`, `sm`, `block` |
| 计时弹窗 / 设置项 · 独立方格 | `groove`, `md`（时长预设用这个；自定义时长改用 `Stepper`） |
| 日历成就 · 双大圆角按钮 | `tabs`（衬线 14px，下划线 16×2 黄铜） |
| 台灯/时钟位置 · 迷你方框 | `groove`, `xs`，只放图标（四个角落图标 `ArrowUpLeft` 等） |

**groove 视觉**：底槽 `--cs-groove` 加内阴影，内边距 2px，槽圆角 10，滑块圆角 8。滑块浅色用 `surface` 实色加 shadow-1 和 rim；深色用 `ink/.10` 加 rim。选中项文字 `ink` 600 字重，未选中 `muted`。滑块位移 `260ms`。**位置用纯 CSS 计算，不需要测量 DOM**（见 §4.4）。

**TactileSwitch**：34×20（小窗 30×18），钮 16。关闭时：`ink/.14` 底槽加内凹阴影。打开时：accent 底色，钮中心出现一个 2px 的 accent 点，像铆钉。钮的位移用 `220ms cubic-bezier(.3,1.35,.5,1)`，带一点回弹。用 `role="switch"` 和 `aria-checked`。

**AnalogSlider**：4px 轨道，已填充部分为 accent。黄铜钮 14px，用径向渐变从 35%/30% 处受光。轨道下方有 5 根 1×4 的刻度细线，刻度容器左右各留 7px（钮的半径），保证刻度对准钮的中心轨迹。数值用 JetBrains Mono 11px `tabular-nums`。hover 时钮放大到 1.1，拖动时放大到 1.15，并加一圈 6px 的 `accent/.16` 光晕。

**Select（分两期）**：第一期继续用原生 `<select>`，加 `appearance:none`、自定义 chevron 和 outline 按钮外观。改动为零风险，也保留了原生可访问性。第二期再改为按钮加 `listbox` 弹层（和纸卡片，每项 32px，选中项显示 `✓` 和左侧 2px 黄铜刻痕）。

---

## 3. 主屏"四大门面"重设计

### 3.1 屏幕分区（解决所有空间冲突）

```
┌──────────────────────────────────────────────────────────────┐
│ [铭牌 Dock]            ①通知通道 ↓              [琴键 Dock]  │  ← y = 16（小窗 10）
│                     (成就/羁绊/升级)                         │
│                                                              │
│                       插画 + 小屿                            │
│                   (悬停角色 → "装扮"标签)                    │
│                                                              │
│                         ②提醒通道 ↑                          │
│ [黑胶 plate]          (轻提醒 / 计时继续)       [表盘 plate] │  ← bottom = 16
└──────────────────────────────────────────────────────────────┘
```

- **四个角固定给常驻器物**，Toast 不再出现在角落。
- **①通知通道（顶部正中，位于 Dock 下方 y = 64）**：`AchievementToast`、`BondLevelToast`、升级 Toast 统一放进 `<ToastHost lane="notice">`。最多叠 2 条，新的从上方推入。
- **②提醒通道（底部正中）**：只给 `ReminderOverlay` 和计时"继续"提示使用。
- **"2.5D 调参 · 装扮"移出底部正中**，分两处放：
  1. 常规入口：右侧琴键 Dock 的"设置"组里加一个 `Palette` 键；
  2. 情境入口：鼠标悬停小屿 600ms 后，书桌边出现一个小的 tonal 标签"✎ 装扮"。

  如果你坚持保留底部胶囊：用同一个 `bottomSlot` 状态做互斥，优先级为 提醒 > 调参。提醒出现时，胶囊 `opacity:0` 并下移 8px，提醒消失 400ms 后再回来。

**统一 Toast 规格**：胶囊形，高 44（小窗 36），最大宽 360。左侧 28px 图标位（成就用迷你 Seal，羁绊用左侧 3px 丝带，升级用 tonal 圆）。标题衬线 13px，说明 `muted` 11px。进入动画 `translateY(-6px)` 加淡入 220ms，退出 160ms。4.5s 后自动关闭，悬停时暂停计时。用 `role="status"`。

### 3.2 SpaceHudBar：左铭牌 + 右琴键

**左侧 · 书桌铭牌**（`Surface level="dock"`，高 40 / 小窗 34，圆角 14）

```
[● 小屿 在线] │ [🔊] │ 小雨 · 18°
```
- 连线状态：6px 圆点，颜色用 `--cs-ok / --cs-warn / muted`。重连时圆点做 1.6s 呼吸动画。文字用衬线 12.5px `ink/.86`。这里不用 accent，状态色本身已经足够。
- 声音开关：普通 `IconButton`。静音时图标换成 `VolumeX`，颜色变为 `muted`。
- 天气：去掉徽章底色，改成纯排版：衬线"小雨" + 竖分隔 + mono "18°"，读起来像铭牌上刻的字。

**右侧 · 琴键**

```
[声景][待办] ┆ [羁绊🎀][日历] ┆ [设置][装扮] ┆ [📌][⇲]
```
- 键：32×32（小窗 28），默认颜色 `--cs-icon = ink/.62`，hover 时变为 `ink` 并加 `--cs-hover` 底色。按下时 `translateY(1px)`，加顶部内阴影 `inset 0 1px 2px sh/.12`，模仿琴键下沉。
- 分组之间用 1×14 的分隔线 `ink/.08`，键之间留 2px 间距。
- **accent 只给"当前打开面板"的键**：`selected` 底色，`accent-ink` 图标，底部中心 10×2 黄铜刻痕。
- **羁绊书签**：去掉特殊边框，改为从 Dock 顶边垂下的一条 3×10 accent 丝带，贴在键的右上角。辨识度够，又不喧宾夺主。
- **窗口控制（置顶/小窗）**：28px，颜色 `ink/.5`，左边多留 6px 间距，和内容功能拉开距离。

**小窗模式**：左右两个 Dock 合并成右侧一条：`[声景][待办][计时] ┆ [⋯]`，其余功能收进 `⋯` 菜单（和纸卡片）。铭牌只保留状态圆点，悬停时展开文字。

### 3.3 CornerClock × MiniMusicPlayer：一对对称器物

两者共用 `<DeskObjectPlate side="left|right" orb={…}>`：

| 参数 | 标准窗 | 小窗 |
|---|---|---|
| plate 高 | 56 | 44（只显示圆形器物，不显示文字） |
| 圆形器物直径 | 40 | 32（plate 变为 44px 正圆） |
| plate 圆角 | 16（= 器物半径 20 + 内边距 8 − 12 的视觉修正） | 50% |
| 内边距 | 8 | 6 |
| 最大宽 | 224 | 44 |
| 离屏幕边 | 16 | 10 |

- **"器物朝外、文字朝内"**：黑胶在左下 plate 的左端，表盘在右下 plate 的右端。两个圆形器物占据屏幕两角，文字往画面中心方向排，形成对称的框景。
- **文字两行，规格完全一致**：第 1 行衬线 13px `ink`，内容是曲名或绑定的任务名（任务丝带并入这里，不再单独悬挂）。第 2 行 mono 11px `muted`，内容是 `01:23 / 3:41` 或 `剩余 24:59`。
- **共享进度刻线**：plate 底边内侧都有一条 2px 进度线，左右各内缩 12px，accent 色，分别表示播放进度和番茄钟进度。两件器物因此在同一个视觉语法下呼应。
- 黑胶：每圈 6s（不要真实的 33⅓ 转速，太快会抢注意力）。暂停用 `animation-play-state: paused`，原地停住。标签中心是 accent 圆点，这是 accent 预算里的一处。
- 表盘：12 根刻度细线 `ink/.25`，指针 `ink`，秒针用 0.75px accent。计时模式下外圈显示 accent 弧形进度。
- 小窗：悬停 plate 时，从器物内侧滑出一枚 tooltip 胶囊显示两行文字。

### 3.4 静默淡出（Idle Fade）分层

| 层 | 6s 无操作后（小窗 3.5s） | 唤醒 |
|---|---|---|
| Dock（铭牌/琴键） | `opacity:0`，向外移 4px，`pointer-events:none` | 鼠标移动后 160ms 淡入 |
| 器物 plate | `opacity:.55`，底板透明度降到 `.35`（用 `@property` 让透明度变化可以平滑过渡），看起来像"印在画上" | 同上 |
| Toast / 打开中的面板 | **不淡出** | — |
| 任何带 `:focus-within` 的区域，或有弹层打开时 | **不淡出** | — |

淡出用 700ms `ease-out`，淡入用 160ms：出去要慢，回来要快。

---

## 4. 可直接落地的代码

### 4.1 `src/index.css` —— Token 层（替换原有的表面/按钮/滑块段落）

```css
/* ================= TOKENS ================= */
@property --cs-surface-a { syntax: '<number>'; inherits: true; initial-value: .8; }

@layer base {
  :root {
    --cs-ease: cubic-bezier(.2,.8,.2,1);
    --cs-ease-spring: cubic-bezier(.3,1.35,.5,1);
    --cs-r-ctl: 10px; --cs-r-dock: 14px; --cs-r-card: 18px; --cs-r-dialog: 20px;
    --cs-ctl-h: 32px; --cs-key: 32px; --cs-plate-h: 56px; --cs-orb: 40px; --cs-gap-edge: 16px;
    --cs-font-serif: 'Newsreader','Shippori Mincho','Noto Serif SC',serif;
    --cs-font-sans: 'Inter','Noto Sans SC',system-ui,sans-serif;
    --cs-font-mono: 'JetBrains Mono',ui-monospace,monospace;
    --cs-grain: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 .9 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
  }
  [data-compact="true"] {
    --cs-ctl-h: 28px; --cs-key: 28px; --cs-plate-h: 44px; --cs-orb: 32px; --cs-gap-edge: 10px;
    --cs-r-dock: 12px; --cs-r-card: 14px;
  }

  /* ---- 主题色（RGB 通道） ---- */
  :root, [data-theme="paper"] {
    --cs-bg: 247 244 236; --cs-surface: 251 249 244; --cs-ink: 43 41 35; --cs-muted: 122 114 101;
    --cs-line: 230 223 209; --cs-accent: 139 106 67; --cs-accent-hi: 166 132 90; --cs-accent-lo: 110 82 50;
    --cs-accent-ink: 110 82 50; --cs-on-accent: 251 246 236; --cs-shadow-rgb: 74 58 36;
    --cs-danger: 164 73 58; --cs-ok: 92 122 74; --cs-warn: 176 128 52;
  }
  [data-theme="sage"] {
    --cs-bg: 237 242 236; --cs-surface: 244 248 243; --cs-ink: 36 48 39; --cs-muted: 100 116 103;
    --cs-line: 213 224 212; --cs-accent: 76 115 88; --cs-accent-hi: 95 138 107; --cs-accent-lo: 59 91 69;
    --cs-accent-ink: 59 91 69; --cs-on-accent: 244 248 243; --cs-shadow-rgb: 38 56 44;
    --cs-danger: 156 74 62; --cs-ok: 76 115 88; --cs-warn: 168 128 60;
  }
  [data-theme="dusk"] {
    --cs-bg: 35 32 29; --cs-surface: 44 40 36; --cs-ink: 223 215 203; --cs-muted: 150 141 128;
    --cs-line: 62 56 51; --cs-accent: 198 156 109; --cs-accent-hi: 216 180 136; --cs-accent-lo: 165 126 82;
    --cs-accent-ink: 216 180 136; --cs-on-accent: 30 26 22; --cs-shadow-rgb: 8 6 4;
    --cs-danger: 217 132 113; --cs-ok: 154 176 120; --cs-warn: 214 170 98;
    --cs-glow: 0 0 22px -6px rgb(var(--cs-accent) / .35);
  }
  [data-theme="night"] {
    --cs-bg: 19 21 24; --cs-surface: 26 29 33; --cs-ink: 207 214 222; --cs-muted: 122 131 142;
    --cs-line: 40 45 52; --cs-accent: 139 166 196; --cs-accent-hi: 165 189 214; --cs-accent-lo: 111 139 171;
    --cs-accent-ink: 165 189 214; --cs-on-accent: 18 21 25; --cs-shadow-rgb: 2 4 8;
    --cs-danger: 216 138 138; --cs-ok: 132 178 150; --cs-warn: 206 176 120;
    --cs-glow: 0 0 20px -6px rgb(var(--cs-accent) / .22);
  }

  /* ---- 材质：浅色和纸 ---- */
  :root, [data-theme="paper"], [data-theme="sage"] {
    --cs-surface-a: .80; --cs-surface-a-strong: .94; --cs-blur: 14px; --cs-sat: 1.2;
    --cs-edge: rgb(var(--cs-ink) / .09); --cs-edge-strong: rgb(var(--cs-ink) / .16);
    --cs-rim: rgb(255 255 255 / .75);
    --cs-hover: rgb(var(--cs-ink) / .055); --cs-press: rgb(var(--cs-ink) / .09);
    --cs-selected: rgb(var(--cs-accent) / .12);
    --cs-groove: rgb(var(--cs-ink) / .05); --cs-groove-inset: inset 0 1px 2px rgb(var(--cs-shadow-rgb) / .10);
    --cs-knob: rgb(var(--cs-surface)); --cs-seg-thumb: rgb(var(--cs-surface));
    --cs-icon: rgb(var(--cs-ink) / .62);
    --cs-grain-opacity: .05; --cs-grain-blend: multiply;
    --cs-shadow-1: 0 1px 1px rgb(var(--cs-shadow-rgb) / .06), 0 2px 6px -2px rgb(var(--cs-shadow-rgb) / .12);
    --cs-shadow-2: 0 1px 2px rgb(var(--cs-shadow-rgb) / .06), 0 8px 24px -10px rgb(var(--cs-shadow-rgb) / .28);
    --cs-shadow-3: 0 2px 4px rgb(var(--cs-shadow-rgb) / .06), 0 24px 56px -18px rgb(var(--cs-shadow-rgb) / .35);
    --cs-on-accent-ts: 0 -1px 0 rgb(0 0 0 / .14);
  }
  /* ---- 材质：深色漆木 / 夜灯 ---- */
  [data-theme="dusk"], [data-theme="night"] {
    --cs-surface-a: .74; --cs-surface-a-strong: .90; --cs-blur: 18px; --cs-sat: 1.05;
    --cs-edge: rgb(0 0 0 / .45); --cs-edge-strong: rgb(var(--cs-ink) / .14);
    --cs-rim: rgb(var(--cs-ink) / .07);
    --cs-hover: rgb(var(--cs-ink) / .07); --cs-press: rgb(var(--cs-ink) / .11);
    --cs-selected: rgb(var(--cs-accent) / .18);
    --cs-groove: rgb(0 0 0 / .22); --cs-groove-inset: inset 0 1px 2px rgb(0 0 0 / .35);
    --cs-knob: rgb(var(--cs-ink) / .92); --cs-seg-thumb: rgb(var(--cs-ink) / .10);
    --cs-icon: rgb(var(--cs-ink) / .60);
    --cs-grain-opacity: .07; --cs-grain-blend: soft-light;
    --cs-shadow-1: 0 1px 0 rgb(0 0 0 / .35), 0 2px 8px -2px rgb(0 0 0 / .40);
    --cs-shadow-2: 0 1px 0 rgb(0 0 0 / .40), 0 12px 32px -12px rgb(0 0 0 / .60);
    --cs-shadow-3: 0 2px 0 rgb(0 0 0 / .40), 0 28px 64px -20px rgb(0 0 0 / .70);
    --cs-on-accent-ts: none;
  }

  :focus-visible { outline: 2px solid rgb(var(--cs-accent) / .6); outline-offset: 2px; }
}
```

### 4.2 表面（旧类名保留为别名，JSX 不用改）

```css
@layer components {
  .cs-surface, .cs-washi-card, .cs-craft-dock {
    position: relative; isolation: isolate;
    background: rgb(var(--cs-surface) / var(--cs-surface-a));
    -webkit-backdrop-filter: blur(var(--cs-blur)) saturate(var(--cs-sat));
            backdrop-filter: blur(var(--cs-blur)) saturate(var(--cs-sat));
    border: 1px solid var(--cs-edge);
    box-shadow: inset 0 1px 0 var(--cs-rim), var(--cs-shadow-2);
    border-radius: var(--cs-r-card);
    color: rgb(var(--cs-ink));
    transition: --cs-surface-a .7s var(--cs-ease), opacity .7s var(--cs-ease), transform .7s var(--cs-ease);
  }
  .cs-surface::before, .cs-washi-card::before, .cs-craft-dock::before {
    content: ""; position: absolute; inset: 0; z-index: -1; border-radius: inherit; pointer-events: none;
    background-image: var(--cs-grain); background-size: 160px;
    opacity: var(--cs-grain-opacity); mix-blend-mode: var(--cs-grain-blend);
  }
  .cs-craft-dock, .cs-surface--dock { border-radius: var(--cs-r-dock); box-shadow: inset 0 1px 0 var(--cs-rim), var(--cs-shadow-1); }
  .cs-surface--dialog { --cs-surface-a: var(--cs-surface-a-strong); border-radius: var(--cs-r-dialog); box-shadow: inset 0 1px 0 var(--cs-rim), var(--cs-shadow-3); }
  .cs-surface--capsule { border-radius: 999px; }

  @supports not (backdrop-filter: blur(1px)) {
    .cs-surface, .cs-washi-card, .cs-craft-dock { --cs-surface-a: var(--cs-surface-a-strong); }
  }

  /* 静默淡出 */
  [data-idle="true"] .cs-idle-hide:not(:focus-within) { opacity: 0; transform: translateY(var(--cs-idle-shift, -4px)); pointer-events: none; }
  [data-idle="true"] .cs-idle-dim:not(:focus-within) { opacity: .55; --cs-surface-a: .35; }
  :not([data-idle="true"]) .cs-idle-hide, :not([data-idle="true"]) .cs-idle-dim { transition-duration: .16s; }
}
```

### 4.3 按钮

```css
@layer components {
  .cs-btn {
    --_h: var(--cs-ctl-h); --_px: 12px; --_r: var(--cs-r-ctl);
    position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    height: var(--_h); padding: 0 var(--_px); border-radius: var(--_r);
    font: 500 13px/1 var(--cs-font-sans); letter-spacing: .01em; white-space: nowrap; user-select: none;
    color: rgb(var(--cs-ink) / .82); background: transparent; border: 1px solid transparent;
    transition: background-color .16s var(--cs-ease), color .16s var(--cs-ease),
                box-shadow .16s var(--cs-ease), filter .16s var(--cs-ease), transform .08s var(--cs-ease);
  }
  .cs-btn svg { width: 16px; height: 16px; stroke-width: 1.75; flex: none; }
  .cs-btn[data-size="xs"] { --_h: 24px; --_px: 8px;  --_r: 7px;  font-size: 11.5px; }
  .cs-btn[data-size="sm"] { --_h: 28px; --_px: 10px; --_r: 8px;  font-size: 12.5px; }
  .cs-btn[data-size="lg"] { --_h: 40px; --_px: 16px; --_r: 12px; font-size: 14px; }
  [data-compact="true"] .cs-btn[data-size="lg"] { --_h: 34px; }
  .cs-btn:active:not(:disabled) { transform: translateY(.5px) scale(.98); }
  .cs-btn:disabled { opacity: .42; cursor: not-allowed; box-shadow: none; filter: none; }

  /* ghost（默认） */
  .cs-btn--ghost:hover:not(:disabled)  { background: var(--cs-hover); color: rgb(var(--cs-ink)); }
  .cs-btn--ghost:active:not(:disabled) { background: var(--cs-press); }

  /* primary · 黄铜（旧 .cs-brass-btn 作为别名） */
  .cs-btn--primary, .cs-brass-btn {
    color: rgb(var(--cs-on-accent)); text-shadow: var(--cs-on-accent-ts);
    background: linear-gradient(180deg, rgb(var(--cs-accent-hi)) 0%, rgb(var(--cs-accent)) 55%, rgb(var(--cs-accent-lo)) 100%);
    border-color: rgb(var(--cs-accent-lo));
    box-shadow: inset 0 1px 0 rgb(255 255 255 / .28), inset 0 -1px 0 rgb(0 0 0 / .12),
                0 1px 2px rgb(var(--cs-accent-lo) / .35), var(--cs-glow, 0 0 #0000);
  }
  .cs-btn--primary:hover:not(:disabled), .cs-brass-btn:hover:not(:disabled) { filter: brightness(1.06) saturate(1.04); }
  .cs-btn--primary:active:not(:disabled), .cs-brass-btn:active:not(:disabled) {
    filter: brightness(.97); box-shadow: inset 0 1px 2px rgb(0 0 0 / .22), inset 0 0 0 1px rgb(var(--cs-accent-lo));
  }

  /* tonal */
  .cs-btn--tonal { color: rgb(var(--cs-accent-ink)); background: rgb(var(--cs-accent) / .12); }
  .cs-btn--tonal:hover:not(:disabled)  { background: rgb(var(--cs-accent) / .18); }
  .cs-btn--tonal:active:not(:disabled) { background: rgb(var(--cs-accent) / .24); }

  /* outline */
  .cs-btn--outline { border-color: var(--cs-edge-strong); background: rgb(var(--cs-surface) / .5); box-shadow: inset 0 1px 0 var(--cs-rim); }
  .cs-btn--outline:hover:not(:disabled) { background: var(--cs-hover); color: rgb(var(--cs-ink)); }

  /* danger */
  .cs-btn--danger { color: rgb(var(--cs-danger)); }
  .cs-btn--danger:hover:not(:disabled) { background: rgb(var(--cs-danger) / .10); }
  .cs-btn--danger[data-solid="true"] { color: rgb(var(--cs-surface)); background: rgb(var(--cs-danger)); box-shadow: inset 0 1px 0 rgb(255 255 255 / .2); }

  /* icon */
  .cs-icon-btn { --_h: var(--cs-key); width: var(--_h); padding: 0; color: var(--cs-icon); }
  .cs-icon-btn[data-size="sm"] { --_h: 28px; }
  .cs-icon-btn:hover:not(:disabled)  { background: var(--cs-hover); color: rgb(var(--cs-ink)); }
  .cs-icon-btn:active:not(:disabled) { background: var(--cs-press); transform: translateY(1px); box-shadow: inset 0 1px 2px rgb(var(--cs-shadow-rgb) / .14); }
  .cs-icon-btn[data-active="true"] { color: rgb(var(--cs-accent-ink)); background: var(--cs-selected); }
  .cs-icon-btn[data-active="true"]::after {
    content: ""; position: absolute; left: 50%; bottom: 3px; width: 10px; height: 2px; border-radius: 1px;
    background: rgb(var(--cs-accent)); transform: translateX(-50%);
  }
  .cs-icon-btn[data-ribbon="true"]::before {
    content: ""; position: absolute; top: -5px; right: 6px; width: 3px; height: 11px;
    background: rgb(var(--cs-accent)); clip-path: polygon(0 0,100% 0,100% 100%,50% 78%,0 100%);
  }
  .cs-icon-btn [data-badge] { position: absolute; top: 6px; right: 6px; width: 6px; height: 6px; border-radius: 50%;
    background: rgb(var(--cs-accent)); box-shadow: 0 0 0 2px rgb(var(--cs-surface)); }

  /* seal · 印章 */
  .cs-seal {
    --_s: 44px; width: var(--_s); height: var(--_s); border-radius: 50%; display: grid; place-items: center;
    font: 600 calc(var(--_s) * .4)/1 var(--cs-font-serif); color: rgb(var(--cs-on-accent));
    background: radial-gradient(circle at 50% 38%, rgb(var(--cs-accent-hi)), rgb(var(--cs-accent)) 58%, rgb(var(--cs-accent-lo)));
    box-shadow: inset 0 0 0 2px rgb(var(--cs-accent)), inset 0 0 0 3px rgb(var(--cs-on-accent) / .38),
                0 3px 8px -3px rgb(var(--cs-accent-lo) / .55), var(--cs-glow, 0 0 #0000);
    transform: rotate(-3deg); transition: transform .2s var(--cs-ease-spring), box-shadow .16s var(--cs-ease);
  }
  .cs-seal:hover  { transform: rotate(0) scale(1.03); }
  .cs-seal:active { transform: rotate(0) scale(.94); box-shadow: inset 0 0 0 2px rgb(var(--cs-accent)), inset 0 0 0 3px rgb(var(--cs-on-accent) / .38), inset 0 2px 5px rgb(0 0 0 / .28); }

  /* 旧按压类 */
  .cs-tactile-press { transition: transform .08s var(--cs-ease); }
  .cs-tactile-press:active { transform: translateY(.5px) scale(.98); }

  @media (prefers-reduced-motion: reduce) {
    .cs-btn, .cs-seal, .cs-tactile-press { transition-property: background-color, color, box-shadow; }
    .cs-btn:active, .cs-seal, .cs-seal:hover, .cs-seal:active, .cs-tactile-press:active { transform: none; }
  }
}
```

### 4.4 分段控制器 / 开关 / 滑块 / 步进器

```css
@layer components {
  /* SegmentedControl · groove —— 滑块位置纯 CSS 计算 */
  .cs-seg { --n: 2; --i: 0; position: relative; display: inline-grid; grid-auto-flow: column; grid-auto-columns: 1fr;
    gap: 2px; padding: 2px; border-radius: var(--cs-r-ctl); background: var(--cs-groove); box-shadow: var(--cs-groove-inset); }
  .cs-seg[data-block="true"] { display: grid; }
  .cs-seg__thumb { position: absolute; top: 2px; bottom: 2px; left: 2px; border-radius: 8px;
    width: calc((100% - 4px - (var(--n) - 1) * 2px) / var(--n));
    transform: translateX(calc(var(--i) * (100% + 2px)));          /* translateX 的百分比以元素自身宽度为基准 */
    background: var(--cs-seg-thumb); box-shadow: inset 0 1px 0 var(--cs-rim), var(--cs-shadow-1);
    transition: transform .26s var(--cs-ease); }
  .cs-seg__item { position: relative; z-index: 1; height: calc(var(--cs-ctl-h) - 4px); padding: 0 12px;
    display: inline-flex; align-items: center; justify-content: center; gap: 6px; border-radius: 8px;
    font: 500 12.5px/1 var(--cs-font-sans); color: rgb(var(--cs-muted)); transition: color .16s; }
  .cs-seg__item:hover { color: rgb(var(--cs-ink) / .88); }
  .cs-seg__item[aria-checked="true"] { color: rgb(var(--cs-ink)); font-weight: 600; }
  .cs-seg[data-size="xs"] .cs-seg__item { height: 20px; padding: 0 6px; }

  /* SegmentedControl · tabs */
  .cs-tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--cs-edge); }
  .cs-tabs__item { position: relative; height: 36px; padding: 0 12px; font: 500 14px/1 var(--cs-font-serif);
    color: rgb(var(--cs-muted)); border-radius: 8px 8px 0 0; }
  .cs-tabs__item:hover { background: var(--cs-hover); color: rgb(var(--cs-ink)); }
  .cs-tabs__item[aria-selected="true"] { color: rgb(var(--cs-ink)); }
  .cs-tabs__item[aria-selected="true"]::after { content: ""; position: absolute; left: 50%; bottom: -1px;
    width: 16px; height: 2px; border-radius: 1px; background: rgb(var(--cs-accent)); transform: translateX(-50%); }

  /* TactileSwitch */
  .cs-switch { --w: 34px; --h: 20px; --k: 16px; position: relative; flex: none; width: var(--w); height: var(--h);
    border-radius: 999px; background: rgb(var(--cs-ink) / .14); box-shadow: var(--cs-groove-inset);
    transition: background-color .2s var(--cs-ease); }
  [data-compact="true"] .cs-switch, .cs-switch[data-size="sm"] { --w: 30px; --h: 18px; --k: 14px; }
  .cs-switch::after { content: ""; position: absolute; top: 2px; left: 2px; width: var(--k); height: var(--k); border-radius: 50%;
    background: var(--cs-knob); box-shadow: 0 1px 2px rgb(var(--cs-shadow-rgb) / .3), inset 0 -1px 0 rgb(var(--cs-ink) / .06);
    transition: transform .22s var(--cs-ease-spring), background .2s; }
  .cs-switch[aria-checked="true"] { background: rgb(var(--cs-accent)); box-shadow: inset 0 1px 2px rgb(var(--cs-accent-lo) / .6); }
  .cs-switch[aria-checked="true"]::after { transform: translateX(calc(var(--w) - var(--k) - 4px));
    background: radial-gradient(circle, rgb(var(--cs-accent)) 0 2px, transparent 2.5px), var(--cs-knob); }

  /* AnalogSlider（旧 .cs-range 直接升级）—— 组件里通过 style 传 --val: 'xx%' */
  .cs-range { --val: 50%; -webkit-appearance: none; appearance: none; width: 100%; height: 20px; background: transparent; cursor: pointer; }
  .cs-range::-webkit-slider-runnable-track { height: 4px; border-radius: 2px;
    background: linear-gradient(90deg, rgb(var(--cs-accent)) var(--val), rgb(var(--cs-ink) / .12) var(--val));
    box-shadow: inset 0 1px 1px rgb(var(--cs-shadow-rgb) / .15); }
  .cs-range::-moz-range-track { height: 4px; border-radius: 2px; background: rgb(var(--cs-ink) / .12); }
  .cs-range::-moz-range-progress { height: 4px; border-radius: 2px; background: rgb(var(--cs-accent)); }
  .cs-range::-webkit-slider-thumb { -webkit-appearance: none; width: 14px; height: 14px; margin-top: -5px; border-radius: 50%;
    background: radial-gradient(circle at 35% 30%, rgb(var(--cs-accent-hi)), rgb(var(--cs-accent)) 55%, rgb(var(--cs-accent-lo)));
    border: 1px solid rgb(var(--cs-accent-lo));
    box-shadow: inset 0 1px 0 rgb(255 255 255 / .35), 0 1px 3px rgb(var(--cs-shadow-rgb) / .35);
    transition: transform .14s var(--cs-ease), box-shadow .14s var(--cs-ease); }
  .cs-range::-moz-range-thumb { width: 12px; height: 12px; border-radius: 50%; border: 1px solid rgb(var(--cs-accent-lo));
    background: radial-gradient(circle at 35% 30%, rgb(var(--cs-accent-hi)), rgb(var(--cs-accent)) 55%, rgb(var(--cs-accent-lo))); }
  .cs-range:hover::-webkit-slider-thumb  { transform: scale(1.1); }
  .cs-range:active::-webkit-slider-thumb { transform: scale(1.15);
    box-shadow: inset 0 1px 0 rgb(255 255 255 / .35), 0 1px 3px rgb(var(--cs-shadow-rgb) / .35), 0 0 0 6px rgb(var(--cs-accent) / .16); }
  .cs-range:focus-visible { outline: none; }
  .cs-range:focus-visible::-webkit-slider-thumb { box-shadow: 0 0 0 3px rgb(var(--cs-surface)), 0 0 0 5px rgb(var(--cs-accent) / .6); }
  .cs-range-ticks { height: 4px; margin: 2px 7px 0;          /* 左右 7px = 钮半径，刻度对准钮心 */
    background: linear-gradient(90deg, rgb(var(--cs-ink) / .22) 1px, transparent 1px) 0 0 / calc((100% - 1px) / var(--ticks, 4)) 100% repeat-x; }
  .cs-range-value { font: 500 11px/1 var(--cs-font-mono); font-variant-numeric: tabular-nums; color: rgb(var(--cs-muted)); }

  /* Stepper */
  .cs-stepper { display: inline-flex; align-items: center; height: var(--cs-ctl-h); border-radius: var(--cs-r-ctl);
    border: 1px solid var(--cs-edge-strong); background: rgb(var(--cs-surface) / .5); box-shadow: inset 0 1px 0 var(--cs-rim); }
  .cs-stepper button { width: calc(var(--cs-ctl-h) - 6px); height: calc(var(--cs-ctl-h) - 6px); margin: 2px; border-radius: 7px; color: var(--cs-icon); }
  .cs-stepper button:hover { background: var(--cs-hover); color: rgb(var(--cs-ink)); }
  .cs-stepper output { min-width: 3.5ch; text-align: center; font: 500 13px/1 var(--cs-font-mono); font-variant-numeric: tabular-nums; }

  /* Select（第一期：原生 select 换皮） */
  .cs-select { -webkit-appearance: none; appearance: none; height: var(--cs-ctl-h); padding: 0 30px 0 12px; border-radius: var(--cs-r-ctl);
    border: 1px solid var(--cs-edge-strong); box-shadow: inset 0 1px 0 var(--cs-rim); color: rgb(var(--cs-ink));
    font: 500 13px/1 var(--cs-font-serif); cursor: pointer;
    background: rgb(var(--cs-surface) / .5) no-repeat right 10px center / 12px
      url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12' fill='none' stroke='%23888' stroke-width='1.5' stroke-linecap='round'%3E%3Cpath d='M3 4.5 6 7.5 9 4.5'/%3E%3C/svg%3E"); }
  .cs-select:hover { background-color: var(--cs-hover); }
  .cs-select option { background: rgb(var(--cs-surface)); color: rgb(var(--cs-ink)); }
}
```

### 4.5 `tailwind.config.js`（extend）

```js
const c = (v) => `rgb(var(--cs-${v}) / <alpha-value>)`;
module.exports = {
  theme: { extend: {
    colors: { ink: c('ink'), muted: c('muted'), surface: c('surface'), line: c('line'),
      accent: { DEFAULT: c('accent'), hi: c('accent-hi'), lo: c('accent-lo'), ink: c('accent-ink'), on: c('on-accent') },
      danger: c('danger'), ok: c('ok'), warn: c('warn') },
    backgroundColor: { hover: 'var(--cs-hover)', press: 'var(--cs-press)', selected: 'var(--cs-selected)', groove: 'var(--cs-groove)' },
    borderColor: { edge: 'var(--cs-edge)', 'edge-strong': 'var(--cs-edge-strong)' },
    borderRadius: { ctl: 'var(--cs-r-ctl)', dock: 'var(--cs-r-dock)', card: 'var(--cs-r-card)', dialog: 'var(--cs-r-dialog)' },
    boxShadow: { 'cs-1': 'var(--cs-shadow-1)', 'cs-2': 'var(--cs-shadow-2)', 'cs-3': 'var(--cs-shadow-3)' },
    fontFamily: { serif: 'var(--cs-font-serif)', sans: 'var(--cs-font-sans)', mono: 'var(--cs-font-mono)' },
  } },
};
```
之后全局替换：`hover:bg-black/5` → `hover:bg-hover`；`hover:bg-black/10`、`active:bg-black/10` → `active:bg-press`；`text-[${accent}]` 形式的图标颜色 → 删除（IconButton 默认就是墨色）。

### 4.6 主题桥接（让旧的 `palette` 内联样式和新变量共存）

```ts
// 放在已有的主题 Provider / App 根部
useEffect(() => {
  const root = document.documentElement;
  root.dataset.theme = themeKey;                    // 'paper' | 'sage' | 'dusk' | 'night'
  root.dataset.compact = String(isCompact);
}, [themeKey, isCompact]);

// 静默淡出：只切换一个属性，不触发 React 重渲染
useEffect(() => {
  let t: number; const root = document.documentElement;
  const wake = () => { root.dataset.idle = 'false'; clearTimeout(t);
    t = window.setTimeout(() => (root.dataset.idle = 'true'), isCompact ? 3500 : 6000); };
  wake(); const ev = ['pointermove', 'keydown', 'wheel', 'pointerdown'] as const;
  ev.forEach((e) => window.addEventListener(e, wake, { passive: true }));
  return () => { clearTimeout(t); ev.forEach((e) => window.removeEventListener(e, wake)); };
}, [isCompact]);
```

### 4.7 示例组件：`src/components/ui/Button.tsx`

```tsx
import { forwardRef, type ButtonHTMLAttributes } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Loader2 } from 'lucide-react';

export const cn = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');

type Variant = 'primary' | 'tonal' | 'ghost' | 'outline' | 'danger';
type Size = 'xs' | 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant; size?: Size; solid?: boolean;
  leading?: LucideIcon; trailing?: LucideIcon; loading?: boolean; block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'ghost', size = 'md', solid, leading: L, trailing: T, loading, block, className, children, disabled, type = 'button', ...rest }, ref,
) {
  return (
    <button
      ref={ref} type={type} disabled={disabled || loading} aria-busy={loading || undefined}
      data-size={size === 'md' ? undefined : size} data-solid={solid || undefined}
      className={cn('cs-btn', `cs-btn--${variant}`, block && 'w-full', className)}
      {...rest}
    >
      {loading ? <Loader2 className="animate-spin" aria-hidden /> : L && <L aria-hidden />}
      {children && <span>{children}</span>}
      {T && !loading && <T aria-hidden />}
    </button>
  );
});

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: LucideIcon; label: string; size?: 'sm' | 'md';
  active?: boolean; badge?: boolean; ribbon?: boolean;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon: Icon, label, size = 'md', active, badge, ribbon, className, type = 'button', ...rest }, ref,
) {
  return (
    <button
      ref={ref} type={type} aria-label={label} title={label}
      aria-pressed={active ?? undefined}
      data-size={size === 'md' ? undefined : size} data-active={active || undefined} data-ribbon={ribbon || undefined}
      className={cn('cs-btn cs-icon-btn', className)} {...rest}
    >
      <Icon aria-hidden />
      {badge && <span data-badge aria-hidden />}
    </button>
  );
});
```

### 4.8 示例：`SpaceHudBar` 右侧琴键（结构示范）

```tsx
const Divider = () => <span aria-hidden className="mx-1 h-3.5 w-px bg-ink/[0.08]" />;

<nav aria-label="空间工具"
     className="cs-surface cs-surface--dock cs-idle-hide flex items-center gap-0.5 p-1"
     style={{ ['--cs-idle-shift' as string]: '-4px' }}>
  <IconButton icon={Waves}         label="声景"   active={panel === 'sound'} onClick={() => toggle('sound')} />
  <IconButton icon={ListTodo}      label="待办"   active={panel === 'todo'}  badge={hasDue} onClick={() => toggle('todo')} />
  <Divider />
  <IconButton icon={BookMarked}    label="羁绊"   ribbon active={panel === 'bond'} onClick={() => toggle('bond')} />
  <IconButton icon={CalendarDays}  label="日历"   active={panel === 'calendar'} onClick={() => toggle('calendar')} />
  <Divider />
  <IconButton icon={Settings2}     label="设置"   active={panel === 'settings'} onClick={() => toggle('settings')} />
  <IconButton icon={Palette}       label="2.5D 调参 · 装扮" active={panel === 'tune'} onClick={() => toggle('tune')} />
  <span className="w-1.5" aria-hidden />
  <IconButton icon={Pin}           label={pinned ? '取消置顶' : '置顶'} size="sm" active={pinned}
              className="opacity-80" onClick={togglePin} />
  <IconButton icon={Minimize2}     label="小窗模式" size="sm" className="opacity-80" onClick={toCompact} />
</nav>
```

---

## 5. 按 ROI 排序的三步改造路线

### 第一步 · Token 落地（改动约 3 个文件，肉眼提升最大）
1. **`src/index.css`**：粘贴 §4.1–4.4。旧的 `.cs-washi-card / .cs-craft-dock / .cs-brass-btn / .cs-range / .cs-tactile-press` 已在新 CSS 里作为别名重新定义，**组件 JSX 一行都不用改**，四套主题的脏灰、生硬边框和阴影问题会立刻消失。
2. **`tailwind.config.js`**：加入 §4.5。
3. **主题 Provider / `App.tsx`**：加入 §4.6 的 `data-theme / data-compact / data-idle` 三个 effect。
4. 全局查找替换 `hover:bg-black/5` → `hover:bg-hover`（预计涉及约 20 个文件，但都是机械替换）。

> 验收：4 个主题 × 标准窗/小窗，共 8 张截图。重点看浅色卡片是否干净、深色 hover 是否可见、focus 环是否只在键盘操作时出现。

### 第二步 · 基础组件 + 高频替换（新建 `ui/`，逐个替换）
按"出现次数 × 违和程度"排序：
1. `Button` / `IconButton`：先替换 4 处扁平的 `backgroundColor: palette.accent`（计时继续、轻提醒、升级 Toast、故事集），改为 `variant="primary"`，主按钮立刻统一。
2. `TactileSwitch` + `.cs-select` 换皮 + `Stepper`：处理设置面板和窗景面板（原生控件最出戏的两处）。
3. `SegmentedControl`：按 §2.5 的对应表替换 5 处 Tab。
4. 删除所有组件里的 `` `${palette.surface}e0` `` 内联背景，改为 `cs-surface` 类。

### 第三步 · 门面重排（价值高，但改布局的风险也最大）
1. `SpaceHudBar`：按 §3.2 和 §4.8 做墨色分级、分组和键位刻痕，执行 accent 预算。
2. 新建 `DeskObjectPlate`，让 `MiniMusicPlayer` 和 `CornerClock` 共用（统一高度、器物朝外、共享进度刻线）。
3. 新建 `ToastHost`（通知通道 + 提醒通道），合并三种 Toast，同时把 2.5D 入口迁到 Dock 和角色悬停标签。
4. 给 Dock 加 `cs-idle-hide`，给 plate 加 `cs-idle-dim`。

> 防回退：在 ESLint 里加 `no-restricted-syntax`，或在 CI 里跑 grep，禁止新代码出现 `bg-black/`、`bg-white/`、`` `${palette.`` 这类拼接写法，以及 `style={{ backgroundColor: palette.accent }}`。
