# UI 与按钮系统重建 · 执行任务书（已归档）

> **状态：已完成归档（2026-12-14）** — 本任务书涵盖的 Token 层、基础 UI 组件库与主屏门面重排已在提交 `c2bc4ef..d4a3eb8` 中落地，并由 `npm run lint:ui` 持续守护防回退；遗留 CSS 别名随后也已清理完毕。现行视觉规范请见 [DESIGN_SPEC.md](../ui-rebuild/DESIGN_SPEC.md)，文档总览见 [docs/README.md](../README.md)。
>
> **原任务角色**：资深前端工程师，负责把 [DESIGN_SPEC.md](../ui-rebuild/DESIGN_SPEC.md) 里的设计方案落地到本仓库。
> **技术栈**：React 18 + TypeScript + Tailwind CSS 3.4 + Lucide Icons + Tauri 2。
> **设计规范**：[DESIGN_SPEC.md](../ui-rebuild/DESIGN_SPEC.md)（下文写作 **SPEC §x.x**）。所有视觉参数、CSS 代码、组件 API 都以 SPEC 为准，本文件只规定**做什么、按什么顺序做、怎样算完成**。

---

## 0. 开工前必读

### 0.1 SPEC 是在没读过本仓库代码的情况下写的，下面几项必须你自己先确认
SPEC 里提到的文件名和组件名来自需求简报，**实际路径可能不同**。开工前请先搜索并记录：

| 需要确认 | 怎么找 |
|---|---|
| 主题定义与 `palette` 对象在哪 | 搜索 `paper`、`sage`、`dusk`、`night`、`palette.accent` |
| 主题 Provider / 根组件（切换主题的地方） | 搜索主题 key 的 setState，或者 `ThemeContext` |
| 小窗（compact）状态从哪来 | 搜索 `compact`、`Compact`、`mini` |
| Tailwind 配置文件名 | `tailwind.config.js / .cjs / .ts` |
| `src/index.css` 里现有的 `.cs-*` 类 | 搜索 `.cs-washi-card`、`.cs-craft-dock`、`.cs-brass-btn`、`.cs-range`、`.cs-tactile-press` |
| 各业务组件的实际文件 | `SpaceHudBar`、`MiniMusicPlayer`、`CornerClock`、`ReminderOverlay`、`AchievementToast`、`BondLevelToast`，以及声景、待办、计时、日历成就、设置、窗景面板 |
| 现有 idle fade 逻辑 | 搜索 `idle`、`opacity`、`mousemove` |

如果实际情况和 SPEC 的假设冲突（比如主题 key 不叫 `paper`，或已有 `data-theme`），**以仓库现状为准，调整选择器**，并在最后的报告里说明。

### 0.2 硬性约束
1. **不改业务逻辑**：状态管理、数据流、Tauri 命令、计时与音频逻辑都不动。只改样式层和展示组件的结构。
2. **不引入新依赖**：不加 clsx、Radix、shadcn、framer-motion 之类。
3. **四套主题 × 两种窗口**都必须正常：`paper / sage / dusk / night` × 标准窗 / 小窗。
4. **禁止**：紫蓝霓虹渐变、玻璃拟态高光条、重拟物；新代码不得出现 `bg-black/*`、`bg-white/*` 作为 hover 或表面色。
5. 每完成一个阶段，必须保证 `npm run build`（或项目实际的构建/类型检查命令）通过，再进入下一阶段。
6. 保留旧类名（`.cs-washi-card` 等）作为别名，直到第二阶段把所有用法替换完。

---

## 阶段一 · Token 层落地（目标：组件 JSX 零改动，四套主题质感立刻修正）

### T1.1 重写 `src/index.css` 的样式段
- 加入 SPEC §4.1（tokens、主题色、浅色/深色材质、`@property`、`:focus-visible`）。
- 用 SPEC §4.2 / §4.3 / §4.4 **替换**原有的 `.cs-washi-card`、`.cs-craft-dock`、`.cs-brass-btn`、`.cs-range`、`.cs-tactile-press` 定义。旧类名在新 CSS 中已作为别名存在。
- 如果旧的 `.cs-range` 依赖某个 JS 写入的变量（比如 `--progress`）表示填充比例，**把 SPEC 里的 `--val` 改成那个变量名**，或在组件里同时写入 `--val`。
- 原有 CSS 里其他与本次无关的规则（动画、天气粒子、角色等）**不要动**。
- 如果原文件里出现 `rgba(8,6,4,0.45)` 之类硬编码阴影或 `rgba(255,255,255,…)` 硬编码白边，并且属于表面/按钮类，改用 token（`--cs-shadow-*`、`--cs-rim`、`--cs-edge`）。

### T1.2 扩展 Tailwind 配置
- 按 SPEC §4.5 合并进 `theme.extend`，**不要覆盖**已有的 extend 项。如果已有同名 key（比如 `colors.accent`），先检查用法，再决定改名还是合并，并在报告中说明。

### T1.3 主题桥接
- 在主题 Provider 或根组件中加入 SPEC §4.6 的三个 effect：
  - `document.documentElement.dataset.theme = <主题 key>`
  - `dataset.compact = 'true' | 'false'`
  - `dataset.idle`：6s 无操作（小窗 3.5s）后设为 `'true'`
- 如果项目已有 idle 逻辑，**复用它的状态**来写入 `data-idle`，不要再起第二套计时器。
- 主题 key 与 CSS 选择器名必须一致（参见 0.1）。

### T1.4 全局替换 hover 色
| 查找 | 替换为 |
|---|---|
| `hover:bg-black/5` | `hover:bg-hover` |
| `hover:bg-black/10` | `hover:bg-press` |
| `active:bg-black/5`、`active:bg-black/10` | `active:bg-press` |
| `hover:bg-white/5`、`hover:bg-white/10`（如果有） | `hover:bg-hover` |

替换后搜索 `bg-black/`、`bg-white/`，剩余的逐个判断：属于遮罩或插画层的保留，属于控件的一律换成 token。

### 阶段一验收
- [ ] 构建与类型检查通过。
- [ ] `paper`、`sage` 下卡片和 Dock 不再发灰发脏，投影带暖棕或墨绿色相。
- [ ] `dusk`、`night` 下所有按钮 hover 都能看到明显提亮。
- [ ] 键盘 Tab 聚焦时出现 accent 色 focus 环，鼠标点击时不出现。
- [ ] 旧的 `.cs-brass-btn` 按钮外观变为三段黄铜渐变；深色主题下按钮文字是深色。
- [ ] 截图 8 张（4 主题 × 2 窗口），附在报告中，或说明截图路径。

---

## 阶段二 · 基础组件库 + 高频替换

### T2.1 新建 `src/components/ui/`
按 SPEC §2 的目录与 API 实现（类名全部使用 SPEC §4.3 / §4.4 中已定义的 CSS 类，组件只负责结构和 aria）：

| 文件 | 要点 |
|---|---|
| `cn.ts` | 即 SPEC §4.7 里的 `cn`，单独导出 |
| `Button.tsx` | 照抄 SPEC §4.7（Button + IconButton） |
| `Seal.tsx` | `.cs-seal`，`--_s` 由 `size` 设置，需要 `aria-label` |
| `Surface.tsx` | `<Surface as? level="dock\|card\|dialog\|capsule">` → `cs-surface cs-surface--{level}` |
| `SegmentedControl.tsx` | `variant="groove"`：外层 `.cs-seg`，通过 style 设置 `--n`（选项数）和 `--i`（选中序号），内部放 `.cs-seg__thumb` 和若干 `.cs-seg__item`。用 `role="radiogroup"`，每项 `role="radio"` 加 `aria-checked`，支持方向键切换（roving tabindex）。`variant="tabs"`：用 `.cs-tabs`，`role="tablist"`/`tab`，加 `aria-selected` |
| `TactileSwitch.tsx` | `<button role="switch" aria-checked>`，类名 `.cs-switch`；带 `label`/`description` 时整行可点击 |
| `AnalogSlider.tsx` | `<input type="range" class="cs-range">`，style 里设置 `--val: ${pct}%`；下方 `.cs-range-ticks` 用 `--ticks` 控制刻度数；`showValue` 时用 `.cs-range-value` 显示 `format(value)` |
| `Stepper.tsx` | `.cs-stepper`，两侧按钮用 Lucide `Minus`/`Plus`，中间 `<output>`；长按 400ms 后每 80ms 重复；遵守 min/max；支持方向键上下 |
| `Select.tsx` | **第一期**：原生 `<select className="cs-select">`，外面包一层 label |
| `Toast.tsx` | SPEC §3.1 的 Toast 规格（胶囊形，高 44/36，最大宽 360，左侧图标位，`role="status"`） |
| `index.ts` | 统一导出 |

所有图标按钮的 Lucide 图标统一 `strokeWidth={1.75}`（CSS 已强制，组件里不要再传别的值）。

### T2.2 替换主按钮（优先级最高）
- 搜索 `backgroundColor: palette.accent`、`` `${palette.accent}` `` 作为按钮背景的写法，至少包括：**计时继续、轻提醒、升级 Toast、故事集**。全部改成 `<Button variant="primary">`。
- 遵守规则：**每个浮层最多 1 个 primary**，其余改成 `tonal` / `outline` / `ghost`（参见 SPEC §2.2 的变体表）。
- 危险操作（删除、重置、清空）改成 `variant="danger"`；二次确认按钮用 `solid`。

### T2.3 替换原生表单控件
- 设置面板、窗景面板：
  - `<input type="checkbox">` → `TactileSwitch`
  - `<select>` → `Select`（第一期换皮版）
  - `<input type="number">` → `Stepper`
  - 现有 `.cs-range` 滑块 → `AnalogSlider`

### T2.4 统一 5 种 Tab（对应关系见 SPEC §2.5）
| 位置 | 改为 |
|---|---|
| 声景弹窗 | `SegmentedControl variant="groove" size="md"` |
| 待办抽屉 | `groove size="sm" block` |
| 计时弹窗 / 设置项方格 | `groove size="md"` |
| 日历成就弹窗 | `variant="tabs"` |
| 台灯 / 时钟位置 | `groove size="xs"`，只放图标 |

### T2.5 清理内联表面样式
- 搜索 `` `${palette.surface} `` 加 alpha 后缀（如 `e0`、`cc`、`f0`）、`palette.border` 作为边框的内联 style，改用 `cs-surface` 类 / `<Surface>` 或 Tailwind token（`border-edge`、`bg-surface/80`）。
- 文本颜色：`palette.ink` → `text-ink`，`palette.muted` → `text-muted`，`palette.accent` 作文字时改用 `text-accent-ink`。
- 如果某处必须保留 JS 动态颜色（比如插画相关），保留并加注释 `// keep: dynamic`。

### 阶段二验收
- [ ] 构建与类型检查通过。
- [ ] 全仓库搜索 `type="checkbox"`、`type="number"`：设置面板和窗景面板中已无残留。
- [ ] 全仓库搜索 `backgroundColor: palette.accent`：按钮类用法已为 0。
- [ ] 5 处 Tab 视觉一致；groove 滑块切换时平滑位移，没有跳动。
- [ ] 键盘能完整操作：Tab 聚焦、方向键切分段、空格切开关、方向键调步进器。
- [ ] 四套主题下开关的钮、滑块的钮、分段的滑块都清晰可辨（尤其注意深色主题）。

---

## 阶段三 · 主屏门面重排

### T3.1 SpaceHudBar（SPEC §3.2、§4.8）
- **左侧铭牌**：连线状态改成 6px 状态点（`bg-ok` / `bg-warn` / `bg-muted`，重连中做呼吸动画）加衬线文字；声音开关改用 `IconButton`；天气去掉徽章底色，改为纯排版"衬线天气名 │ mono 温度"。
- **右侧琴键**：全部改用 `IconButton`，按 SPEC §4.8 分组并加分隔线；**删除所有图标上的 `palette.accent` 颜色**，accent 只在 `active`（面板已打开）时出现；羁绊入口去掉特殊边框，改为 `ribbon`；置顶和小窗按钮用 `size="sm"`，并单独留出间距。
- Dock 容器用 `cs-surface cs-surface--dock cs-idle-hide`。
- **小窗模式**：两个 Dock 合并成右侧一条 `[声景][待办][计时] ┆ [⋯]`，其余功能放进 `⋯` 菜单；铭牌只保留状态点。

### T3.2 DeskObjectPlate（SPEC §3.3）
- 新建 `src/components/ui/DeskObjectPlate.tsx`，props 为 `side: 'left' | 'right'`、`orb: ReactNode`、`title`、`meta`、`progress?: number (0–1)`。
- 尺寸全部使用 CSS 变量（`--cs-plate-h`、`--cs-orb`、`--cs-gap-edge`），小窗下自动收缩为只显示圆形器物，悬停时显示 tooltip。
- 圆形器物在外侧、文字在内侧：左下放黑胶，右下放表盘（如果项目支持左右互换，跟随设置）。
- 底部 2px 进度线（左右各内缩 12px，accent 色）。
- `MiniMusicPlayer`、`CornerClock` 改用此组件；**原有的任务丝带并入 `title`/`meta`**，不再单独悬挂。
- 黑胶转速改为 6s 一圈，暂停用 `animation-play-state: paused`。
- plate 加 `cs-idle-dim`。

### T3.3 ToastHost 与空间防冲突（SPEC §3.1）
- 新建 `ToastHost`，有两个通道：
  - `notice`：位置 `top: 64px; left: 50%`，放成就、羁绊升级、版本升级 Toast，最多同时显示 2 条；
  - `reminder`：底部正中，放 `ReminderOverlay` 和计时"继续"提示。
- `AchievementToast`、`BondLevelToast`、升级 Toast 改用 `ui/Toast`，并通过 `ToastHost` 渲染；**不再出现在角落**。
- Toast 4.5s 后自动关闭，鼠标悬停时暂停计时；进入/退出动画按 SPEC 的参数实现。
- **2.5D 调参入口**：从底部正中移除，加入右侧琴键 Dock 的"设置"组（`Palette` 图标），另外加一个悬停小屿 600ms 后出现的 tonal 标签"✎ 装扮"。
  - 如果产品方要求保留底部胶囊：改用共享的 `bottomSlot` 状态做互斥，优先级为 提醒 > 调参。

### T3.4 Idle Fade 收尾
- Dock 加 `cs-idle-hide`，plate 加 `cs-idle-dim`，Toast 和打开中的面板不加。
- 有弹层或面板打开时，强制 `data-idle="false"`。
- 删除旧的 idle 淡出实现（如果和新机制重复）。

### 阶段三验收
- [ ] 主屏静置时，accent 色只出现在：当前打开面板的键、计时进度、黑胶标签（≤ 3 处）。
- [ ] 两件底部器物高度一致（标准 56 / 小窗 44），离屏幕边距离一致，左右对称。
- [ ] 触发轻提醒时，底部正中没有任何元素重叠；成就和羁绊 Toast 都出现在顶部正中。
- [ ] 6s 无操作后 Dock 淡出、器物半透明；移动鼠标后 160ms 内恢复；面板打开时不淡出。
- [ ] 小窗模式下所有功能都能找到（直接显示或在 `⋯` 菜单里），没有文字溢出。
- [ ] 截图 8 张（4 主题 × 2 窗口），加 1 张"提醒 + Toast 同时出现"的截图。

---

## 收尾 · 防回退
- 在 ESLint 配置中加 `no-restricted-syntax`，或在 `package.json` 里加一个 `lint:ui` 脚本，用 grep 拦截：
  - className 中的 `bg-black/`、`bg-white/`
  - `` `${palette. `` 的模板拼接
  - `style={{ backgroundColor: palette.accent }}`

---

## 交付报告格式（每个阶段结束都要提交）
1. 改动文件清单（新增 / 修改 / 删除）。
2. 与 SPEC 的偏差，以及原因（例如主题 key 不同、变量名不同、组件实际位置不同）。
3. 验收清单的勾选结果，未完成项说明原因。
4. 截图路径。
5. 遗留问题与建议的下一步。
