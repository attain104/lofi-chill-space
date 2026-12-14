# 第二套「绘里（Eri）」现代都市窗外风景 — 网页端 Nano Banana 3 提示词手册

> **定位**：与第一套吉卜力田园/古镇水粉风彻底拉开视觉代差，走 **「现代都市电影感 × 新海诚式空气透视 × 细腻 35mm 胶片质感」**，并在每张窗景中埋入克制、耐看的电影/都市小巧思（呼应《再见绘梨》的银幕与天台氛围）。

---

## 一、网页端生成铁律（4 张通用）

1. **比例与分辨率**：统一 **16:9 宽屏**（Nano Banana 3 建议 2K，最后由本地脚本统一缩至 `1344×756` 并转为高质 `.webp`）。
2. **绝不画室内元素**：窗景图是放在 `AmbienceLayer` 最底层的纯窗外实景，**不能出现窗框、玻璃反光条、窗帘、桌面或人影**（窗框由室内的 `room-desk.webp` 负责）。
3. **构图黄金视野区**：由于画布底部约 `15%` 会被室内书桌遮挡、正中偏下有绘里的剪影，**最出彩的城市天际线、电车光轨、天台电影幕布等小巧思建议分布在画面中上部及左右两侧（`y = 15%..72%`）**。
4. **收图位置**：下载后放进 `art-workbench/inbox/pack2-scenes/`，命名对应下方的文件 ID，我帮您一键缩图转 WebP 并注册到场景切换菜单（还可联动新主题自动切换默认窗景！）。

---

## 二、4 套现代都市窗外风景 Prompt（可直接复制到 Gemini App / Google Flow）

### 场景 1：`urban-neon-rain` — 都市霓虹雨夜高架（绘里默认推荐 · 适配雨声/深夜主题）
- **视觉基调**：高层公寓俯瞰微雨中的现代东亚都会夜街，深钴蓝与湿润柏油路上的暖琥珀/洋红微光倒影，克制高级（不过度赛博花哨）。
- **隐藏小巧思**：右侧中景一栋复古低层大楼楼顶立着一块微亮的独立电影院小灯牌，旁边的窄窗透出一束正在放映的暖白胶片光束。
- **英文 Prompt（直接复制）**：
  ```text
  16:9 widescreen modern Japanese urban anime background illustration, pure outdoor view from a high-rise apartment window overlooking a rainy Tokyo-style city nightscape (NO indoor window frame, NO curtains, NO desk, NO people inside). Semi-painterly cinematic Makoto Shinkai / 35mm anime film aesthetic with crisp atmospheric depth, soft cool indigo rain clouds, wet shimmering asphalt streets below, a glowing elevated commuter train gliding past in the mid-distance leaving warm amber window light trails, and modern glass buildings dotted with warm late-night office windows. Subtle poetic Easter egg on the right mid-ground: a small nostalgic rooftop indie cinema marquee softly glowing in warm amber beside a tiny projection-booth window casting a faint pale beam into the misty night air. Keep key visual details in the upper two-thirds and left/right flanks so the center foreground remains calm and unobstructed. Fine filmic color harmony, painterly gouache brushwork, ultra-clean 2K quality.
  ```
- **保存文件名**：`art-workbench/inbox/pack2-scenes/urban-neon-rain.png`

---

### 场景 2：`cinema-dusk-rooftop` — 落日天台与露天放映幕（适配黄昏暖灯主题 · 致敬电影感）
- **视觉基调**：粉紫、桃橘与暮蓝交织的绝美现代都市晚霞，近景偏侧可见相邻公寓楼的水泥天台水塔、护栏与轻晃的电线，远处是金光闪烁的城市天际线。
- **隐藏小巧思**：左前方相邻楼顶的天台上支起了一块被夕阳染成淡金粉色的**露天复古白色电影银幕**，旁边摆着一台极小巧的放映机轮廓与几串刚点亮的暖黄小灯珠。
- **英文 Prompt（直接复制）**：
  ```text
  16:9 widescreen modern Japanese cinematic anime background illustration, pure outdoor view from an upper-floor city apartment at golden-hour dusk (NO indoor window frame, NO glass reflections, NO curtains, NO desk, NO characters). Semi-painterly 35mm anime film aesthetic with breathtaking twilight clouds shifting from deep violet-blue at the top to warm peach-amber and rose-gold along the distant metropolis skyline and river bridge. Subtle nostalgic Easter egg on an adjacent concrete apartment rooftop in the left-midground: a wind-rippled white outdoor movie projection screen bathed in warm sunset glow with a tiny silhouette of a vintage film projector and delicate warm string lights along the rooftop railing, accompanied by distant power lines and water towers. Calm, spacious sky composition in the upper center, rich painterly light and subtle filmic atmosphere, 2K quality.
  ```
- **保存文件名**：`art-workbench/inbox/pack2-scenes/cinema-dusk-rooftop.png`

---

### 场景 3：`dawn-metro-bay` — 清晨海湾都市与薄雾轻轨（适配晴昼暖纸 / 雨后雾竹主题）
- **视觉基调**：通透清冽的清晨现代海滨都市（类似台场/横滨港清晨），淡天蓝、薄荷银雾与晨曦浅金光，清爽提神，最适合白天写代码/自习。
- **隐藏小巧思**：清透的高空划过一道细长笔直的**银白色飞机拉烟**，远方跨海大桥上一列银白色晨间轻轨正迎着朝阳驶过，海面闪烁细碎银光。
- **英文 Prompt（直接复制）**：
  ```text
  16:9 widescreen modern Japanese cinematic anime background illustration, pure outdoor view from a high-rise coastal apartment window on a crisp clear early morning (NO indoor window frame, NO curtains, NO desk, NO people). Semi-painterly Makoto Shinkai / contemporary Lo-Fi illustration aesthetic with luminous pale cerulean sky, soft pastel morning mist over a calm shimmering harbor bay, a sleek modern suspension bridge carrying a silver commuter monorail catching the first warm golden sunrise rays on the right, and clean minimalist white-and-glass seaside towers on the left. Subtle poetic Easter egg: a crisp slender white airplane contrail slicing diagonally across the upper-left morning sky with two tiny distant seabirds gliding in the breeze. Airy, refreshing, clean 2K quality.
  ```
- **保存文件名**：`art-workbench/inbox/pack2-scenes/dawn-metro-bay.png`

---

### 场景 4：`midnight-snow-tower` — 深夜雪夜都会与便利店微光（适配深夜星窗 / 冬夜主题）
- **视觉基调**：极静谧的深靛蓝飘雪城市深夜，现代玻璃塔楼零星亮着陪你熬夜的暖窗灯火，远处高耸的红白都会电波塔亮着温柔微红航空灯。
- **隐藏小巧思**：左下角安静的积雪街角有一家仍在营业的**24 小时街角便利店**，温暖的奶油白玻璃橱窗与微亮自动贩卖机在雪地上投出温柔光晕，宛如深夜独自专注时的无声陪伴。
- **英文 Prompt（直接复制）**：
  ```text
  16:9 widescreen modern Japanese cinematic anime background illustration, pure outdoor view from a quiet high-rise apartment window on a peaceful snowy midnight (NO indoor window frame, NO glass panes, NO curtains, NO desk, NO people). Semi-painterly 35mm anime film aesthetic with deep tranquil midnight-indigo sky, gentle softly falling snowflakes catching distant city light, sleek modern skyscrapers with scattered warm late-night study windows, and a graceful Tokyo-style illuminated observation tower glowing softly with tiny red beacons in the right-center distance. Subtle cozy Easter egg in the lower-left snow-dusted street below: a tiny glowing 24-hour neighborhood convenience store storefront and a softly lit vending machine casting a warm cream pool of light onto fresh snow. Serene, atmospheric, ultra-clean 2K quality.
  ```
- **保存文件名**：`art-workbench/inbox/pack2-scenes/midnight-snow-tower.png`

---

## 三、进阶玩法（可选 · 利用 Nano Banana 3 图层拆分做真 2.5D 窗景视差！）

如果您在 **Google Flow** 里有图层拆分（Layer Decomposition）入口，可以任选最喜欢的 **1–2 张都市窗景**（最推荐 `urban-neon-rain` 或 `cinema-dusk-rooftop`），一键拆成 3 层并导出：
- `*-far.png`（远景天空 + 晚霞/雨云 + 远处塔楼）
- `*-mid.png`（中景城市建筑群 + 高架电车 / 露天银幕）
- `*-near.png`（近景楼顶护栏/电线/前景霓虹边缘）

您把拆出来的 3 层扔进 `art-workbench/inbox/pack2-scenes/`，我可以直接把 [AmbienceLayer.tsx](file:///d:/lofi-chill-space/src/components/AmbienceLayer.tsx) 升级为**支持多速远中近 3 层鼠标视差**——移动鼠标时窗外城市会有真 3D 景深错位感！
