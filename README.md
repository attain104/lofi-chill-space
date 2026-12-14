# Lo-Fi Chill Space · 放松时光陪伴空间

一款融合**「窗前陪伴舞台 + Lo-Fi 声景与 AI 语音 + 轻量专注工具 + 轻叙事成长」**的沉浸式桌面 / Web 陪伴应用。

> 设计灵感源自《放松时光：与你共享 Lo-Fi 故事》（*Chill with You: Lo-Fi Story*）。  
> 屏幕中央完整留给窗外风景与书桌前的陪伴伙伴「小屿」，效率工具轻量化收束在四周边缘并在无操作时自动隐退，既适合全屏沉浸，也适合缩成角落小窗伴学。

---

## 核心特性

### 1. 窗前舞台与 2.5D 陪伴伙伴「小屿」
- **动态窗景与色温联动**：内置 6 套手绘水粉窗外风景（雨巷、远山、竹院、星湖，及随羁绊解锁的樱吹暮色、冬夜暖炉）与实时粒子特效，支持导入自定义壁纸；提供 4 套室内色温主题（晴昼暖纸 / 雨后雾竹 / 黄昏暖灯 / 深夜星窗），可手动切换，或按本地时段、Open-Meteo 实时天气自动匹配。
- **2.5D 类 Live2D 骨骼演出**：支持待机、专注执笔、休息捧茶、托腮打盹 4 种姿态与 5 套表情，具备鼠标视线追踪、自然眨眼、呼吸与发丝弹簧物理；支持经典丸子头 / 温柔披肩长发切换、金丝眼镜佩戴与点击台灯开关暖光。
- **内置装扮与调参面板**：点击顶栏画板图标、悬停小屿或按 `Ctrl+Shift+L`（Web 端亦可访问 `?rigDebug=1`）打开。

### 2. 多轨 Lo-Fi 声景与 AI 语音
- **自然环境音轨**：内置 Web Audio 实时合成白噪音（细雨、林风、壁炉、夜风），支持导入本地自定义环境音。
- **Lo-Fi 音乐轨**：内置 5 首合成 Lo-Fi 轻律动（含羁绊解锁曲目），支持批量导入本地音频组成统一歌单，提供顺序循环 / 单曲循环 / 随机播放与进度拖拽。
- **AI 语音叙事与声波口型同步**：默认开箱即用免 API Key 的微软 Edge 中文神经音（晓伊 / 晓晓 / 晓臻 / 云希），也可在设置中切换 OpenAI 兼容接口（如硅基流动 CosyVoice2 / OpenAI）、本地 REST 语音服务（GPT-SoVITS / CosyVoice / IndexTTS）或浏览器系统语音。播报时自动本地缓存、柔和压低背景伴奏（Audio Ducking），并按实时声波驱动口型同步。

### 3. 轻量生产力工具箱
- **专注计时**：支持番茄钟（专注 ↔ 小憩循环）、正计时（含休眠 / 挂机核验）与静默陪伴三种模式。
- **待办、便签与窗前日记**：右侧和纸抽屉整合待办清单（可绑定当前专注任务累计时长与番茄数）、可置顶随手便签与按日索引的窗前日记。
- **打卡日历与成就**：记录每日陪伴时长、近 14 日趋势、月度打卡热力日历（点击跳转当日日记）及常规 / 彩蛋成就。

### 4. 羁绊成长与轻故事
- 无惩罚机制：专注时长、完成番茄、勾选待办与小憩对话都会沉淀为羁绊经验（Lv.1–Lv.5）。
- 随等级逐步解锁 5 话分支交互 ADV 故事（支持 AI 语音朗读）、限定窗景与 Lo-Fi 乐曲。

### 5. Windows 桌面端支持
- 基于 Tauri v2 封装，支持系统托盘、窗口置顶双向同步以及 `480×360` 角落小窗伴学模式。

---

## 下载与使用

前往 [Releases 页面](https://github.com/attain104/lofi-chill-space/releases) 下载对应 Windows x64 构建产物（需系统自带 WebView2，Windows 10 / 11 通常已预装）：

- **`*-setup.exe`**（推荐）：NSIS 安装向导，支持当前用户免管理员权限安装
- **`*.msi`**：标准 Windows MSI 安装包
- **`lofi-chill-space.exe`**：单文件独立免安装绿色版，双击即用

---

## 隐私与数据存储

应用采用 **Local-First（本地优先）** 架构，专注记录、待办、便签、日记、羁绊进度及自定义音频 / 壁纸均保存在本机 IndexedDB 与 `localStorage` 中，支持在设置面板导出或恢复本地 JSON 备份（导出时自动脱敏自定义 TTS API Key）。仅在启用实时天气联动或在线 AI 语音时发起对应网络请求。

---

## 技术栈与目录概览

**前端**：Vite 6 · React 18 · TypeScript 5.7 (Strict) · Tailwind CSS 3 · Zustand 5 · Dexie 4  
**桌面端**：Tauri v2 · Rust（系统托盘、窗口管理与原生 TTS 代理）

```text
.
├── public/art/        # 窗外风景、2.5D 角色分层与立绘 WebP 资产
├── src/
│   ├── components/    # 舞台画布、四角 HUD、功能面板与基础 UI 组件库
│   ├── config/        # 主题色板、内置曲目、对话与故事脚本
│   ├── db/            # Dexie (IndexedDB) 仓储与本地 JSON 备份
│   ├── engines/       # 与 React 解耦的音频、AI 语音、2.5D 骨骼、统计与天气引擎
│   ├── hooks/         # 全局启动、计时、音频同步、面板与桌面窗口 Hooks
│   ├── store/         # Zustand 持久化状态管理
│   └── types/         # 领域模型定义
├── src-tauri/         # Tauri v2 桌面端外壳与 Rust 后端
└── scripts/           # 开发态 TTS 代理与 UI Token 校验脚本
```

---

## 本地开发与构建

环境要求：Node.js 18+（桌面端构建另需 Rust 工具链与 Windows WebView2）。

```bash
# 安装依赖
npm install

# 启动 Web 开发服务器（自带开发态 AI 语音代理）
npm run dev

# 类型检查与 UI 规范检查
npm run lint
npm run lint:ui

# 运行单元测试（前端 Vitest / 后端 Cargo）
npm test
cd src-tauri && cargo test && cd ..

# 构建 Web 生产产物
npm run build

# 打包 Windows 桌面应用（产物输出至 src-tauri/target/release/）
npm run build:desktop
```
