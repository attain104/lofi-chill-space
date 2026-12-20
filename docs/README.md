# Lo-Fi Chill Space 文档导航

本目录集中存放项目的**当前活跃交接文档**、**长期生效设计/制作规范**与**已完成阶段的历史归档**。

---

## 1. 当前活跃交接（Next Up）

新开发会话或协作者接手项目时，请优先阅读此处：

| 文档 | 状态 | 说明 |
| :--- | :---: | :--- |
| [ART_HANDOFF.md](./art-pipeline/ART_HANDOFF.md) | 🟢 穿模清查 + 双轨模型引擎已落库 · 下一步：发丝与人物模型深度重修 | 已完成 2.5D 穿模 7 项清查、方案 A（Canvas 精修）/ 方案 B（WebGL2 曲面网格）实时 A/B/C 切换与「去假发感」首轮精修（218 单测全绿）；下次优先推进**发丝逐缕重拆与人物模型深度重修** |
| [PACK2_ERI_SCENES_PROMPTS.md](./art-pipeline/PACK2_ERI_SCENES_PROMPTS.md) | ✅ 已入库 | 绘里（Eri）4 套现代都市电影感窗外风景的生图规范与 Prompt 手册（已完成入库，保留作三层视差扩展参考） |

---

## 2. 长期生效规范（Living Specs）

日常迭代 UI、美术资产与核心架构时需持续遵循的规范文档：

| 文档 | 适用范围 | 说明 |
| :--- | :--- | :--- |
| [DESIGN_SPEC.md](./ui-rebuild/DESIGN_SPEC.md) | 前端 UI 与样式系统 | 「和纸文具 × 雕塑黄铜」Token 体系、基础组件规范与圆角/强调色预算（由 `npm run lint:ui` 持续守护） |
| [ART_PRODUCTION_SPEC.md](./art-pipeline/ART_PRODUCTION_SPEC.md) | 2.5D 角色与窗景资产 | 1344×756 分层画布、0px 对齐硬规范、网页端出图 SOP 与 `scripts/art_pipeline.py` 流水线命令速查 |

---

## 3. 历史归档（Completed Archives）

以下文档对应的重构与重建阶段均已落地合入 `master`，仅作设计脉络与红线不变量参考（文档内早期的文件行数与勾选框保留历史原貌）：

| 文档 | 完成提交区间 | 说明 |
| :--- | :--- | :--- |
| [REFACTOR_HANDOFF.md](./archive/REFACTOR_HANDOFF.md) | `5e3f2c4..e39b22a` | 架构拆分与性能优化交接基线（已消除 `App.tsx` 秒级重渲染、拆出 7 个 Hooks、完成分包与懒加载） |
| [REFACTOR_EXECUTION_GUIDE.md](./archive/REFACTOR_EXECUTION_GUIDE.md) | `5e3f2c4..e39b22a` | 6 层单向依赖契约（Strict 6-Layer DAG）、持久化红线与分阶段重构手册 |
| [UI_REBUILD_HANDOFF.md](./archive/UI_REBUILD_HANDOFF.md) | `c2bc4ef..d4a3eb8` | UI Token 层、基础组件库与主屏门面重排的阶段执行任务书 |

---

## 4. 相关仓库入口

- AI Agent 自动加载项目规则（最高优先级）：[AGENTS.md](../AGENTS.md)
- 项目简介与本地开发指南：[README.md](../README.md)
- 版本变更记录：[CHANGELOG.md](../CHANGELOG.md)
- 本地美术工作台说明（`.gitignore` 忽略目录）：`art-workbench/README.md`
