---
name: image-to-aseprite
description: >-
  将外部图片转换为 Aseprite 分层 Sprite，专为后续动画设计。
  通过 open_file 加载图片 → LLM 多模态分析构图 → 智能分层规划 →
  MCP 工具逐层重绘。核心价值：动画友好的分层结构——每层独立、
  按运动部件划分，可直接在 Aseprite 中制作逐帧动画。
trigger:
  - 打开图片/导入图片/加载图片/读取图片
  - 把这张图/图片/PNG 画到 Aseprite 里
  - 图片转 sprite/图转像素画/图片分层
  - 分析图片/重构图片/重绘图片
  - image to sprite/image to aseprite
  - 从图片创建动画分层
  - 需要将外部图片导入 Aseprite 并分层的场景
---

# Image-to-Aseprite Skill

> 将任意图片转换为 Aseprite 中**动画友好**的分层 Sprite。
> 核心流程：**open_file 加载 → 多模态分析 → 智能分层 → 逐层精绘 → 导出验收**

## 依赖工具

| 工具 | 用途 | 必需 |
|------|------|------|
| `open_file` | 加载外部图片到 Aseprite | ✅ |
| `read_pixels` | 读取参考像素（颜色、位置） | ✅ |
| `create_sprite` | 创建新画布 | ✅ |
| `layer_manage` | 创建/命名各层 | ✅ |
| `pixel_edit` | **主要绘制引擎** — 精确像素操作 | ✅ |
| `use_tool` | 辅助绘制（直线、椭圆、填充等） | ⬜ 按需 |
| `fill_area` | 选区填充 | ⬜ 按需 |
| `replace_color` | 全局颜色替换 | ⬜ 按需 |
| `focus_sprite` | 在多个 sprite 间切换 | ⬜ 按需 |
| `export_png` | 导出预览/闭环修正 | ✅ |

## 工作流

### Step 0 — 确认用户意图

开始前先确认：
1. **用户是否提供了图片路径？** 若无 → 请用户提供
2. **是否需要分层？** 有些用户只需要简单导入而非分层重绘
3. **目标分辨率？** 如用户未指定，默认 64×64

> 💬 示例询问：
> 「请提供图片路径，并告诉我是否需要自动分层重绘？
> 分层重绘会将图片拆解为背景、身体、四肢、面部等独立层，方便后续做动画。
> 如果只需要简单导入，我可以直接用 open_file 打开。」

### Step 1 — 加载并分析图片

```
open_file({ path: "用户提供的路径" })
```

加载成功后，使用 `read_pixels` 读取像素数据做参考。同时用多模态视觉分析图片结构。

**LLM 分析要点**：
- 整体构图：背景 / 主体 / 前景
- 主体分解：躯干、四肢、头部、面部特征
- 主要颜色：主色、辅色、点缀色
- 元素关系：重叠/遮挡/相邻

### Step 2 — 输出图元描述（不输出像素坐标！）

> **关键原则**：LLM 不输出绝对像素坐标，而是输出**语义化的图元描述**。
> 使用 **8×8 或 16×16 粗网格** 描述布局，避免定位误差。

```json
{
  "canvas": { "width": 64, "height": 64, "colorMode": "RGB" },
  "grid": { "cols": 8, "rows": 8 },
  "layers": [
    { "name": "bg",    "order": 1, "type": "background", "desc": "天空渐变背景" },
    { "name": "body",  "order": 2, "type": "character",  "desc": "角色躯干" },
    { "name": "limb_R","order": 3, "type": "character",  "desc": "右臂/右手" },
    { "name": "limb_L","order": 4, "type": "character",  "desc": "左臂/左手" },
    { "name": "head",  "order": 5, "type": "character",  "desc": "头部" },
    { "name": "face",  "order": 6, "type": "detail",     "desc": "面部表情" },
    { "name": "detail_f","order": 7,"type": "detail",    "desc": "手持道具" }
  ],
  "primitives": [
    { "id": "bg_sky",   "layer": "bg",    "type": "fill",      "color": "#87CEEB",
      "bounds": { "grid_x": 0, "grid_y": 0, "grid_w": 8, "grid_h": 8 } },
    { "id": "body",     "layer": "body",  "type": "rectangle", "color": "#CC3333",
      "bounds": { "grid_x": 2, "grid_y": 3, "grid_w": 4, "grid_h": 5 } },
    { "id": "head",     "layer": "head",  "type": "ellipse",   "color": "#FFD5B0",
      "bounds": { "grid_x": 3, "grid_y": 1, "grid_w": 3, "grid_h": 3 } },
    { "id": "eye_L",    "layer": "face",  "type": "pixel",     "color": "#000000",
      "pos": { "ref": "head", "rel_x": 0.35, "rel_y": 0.4 } },
    { "id": "eye_R",    "layer": "face",  "type": "pixel",     "color": "#000000",
      "pos": { "ref": "head", "rel_x": 0.65, "rel_y": 0.4 } }
  ]
}
```

**图元类型的 `type` 字段说明**：

| type | 含义 | 绘制方式 |
|------|------|---------|
| `fill` | 填充整个区域 | `pixel_edit` 批量填充 |
| `rectangle` | 矩形 | `pixel_edit` 循环绘制或 `use_tool(filled_rectangle)` |
| `ellipse` | 椭圆 | `use_tool(filled_ellipse)` |
| `circle` | 正圆 | `use_tool(filled_ellipse)` 正方形 bounds |
| `line` | 直线 | `use_tool(line)` |
| `pixel` | 单像素点 | `pixel_edit` 单像素操作 |
| `polygon` | 多边形 | `use_tool(polygon)` 或像素级逐点绘制 |

### Step 3 — 网格式量化

将粗网格（8×8 或 16×16）坐标映射到最终分辨率：

```
pixel_x = (grid_x / grid_cols) * canvas_width
pixel_y = (grid_y / grid_rows) * canvas_height
pixel_w = (grid_w / grid_cols) * canvas_width
pixel_h = (grid_h / grid_rows) * canvas_height
```

### Step 4 — 创建画布与分层

```
1. create_sprite({ width: 64, height: 64, colorMode: "RGB", name: "重绘-xxx" })
2. 从底层到顶层创建各层：
   layer_manage({ action: "new", name: "bg" })
   layer_manage({ action: "new", name: "body" })
   ...
```

### Step 5 — 逐层渲染

从底到顶，每层绘制完后**切换到下一层**再继续：

```
聚焦到底层 bg → pixel_edit 绘制背景
切换到 body 层 → pixel_edit 绘制身体
切换到 limb_R 层 → pixel_edit 绘制右臂
...
```

**渲染顺序**:
1. 背景层 (bg) — `fill` 填充或渐变
2. 主体躯干 (body) — `rectangle` / `polygon` + 颜色填充
3. 四肢 (limb_L / limb_R) — 注意位置参考
4. 头部 (head) — `ellipse` / 形状
5. 面部细节 (face) — 像素点绘制眼睛/眉毛/嘴巴
6. 前景细节 (detail_f) — 道具、装饰等

**绘制技巧**（详见 `references/layer-cheatsheet.md`）:
- 大面积同色 → `use_tool(filled_rectangle)` 一笔完成
- 复杂形状 → `pixel_edit` 逐像素精确控制
- 颜色微调 → `replace_color({ from, to })` 批量替换

### Step 6 — 导出预览

```
export_png()
```

### Step 7 — 闭环修正（⚠️ 必须先询问用户）

```
⚠️ 在执行任何修正前，必须先用人类语言询问用户：
「第一版重绘已完成。需要我对比原图进行细节修正吗？
（可能需要额外花费）[Y/N]」

用户同意后：
1. export_png 导出当前结果
2. LLM 多模态对比原图和重绘结果
3. 输出局部修正指令（如：「左眼偏右 2 像素」「手臂颜色偏暗」）
4. pixel_edit 精确执行修正
5. 最多 2-3 轮迭代
```

## 分层策略速览

详见 `references/layer-decomposition.md`。

| 层级 | 动画用途 | 说明 |
|------|---------|------|
| `bg` | 背景过渡 | 通常静态，可单独替换场景 |
| `body` | 呼吸/站立 | 躯干主体，小幅晃动 |
| `limb_L/R` | 走路/挥手 | 左右独立，方便交替运动 |
| `head` | 转头/点头 | 颈部为轴心旋转 |
| `face` | 表情/眨眼 | 眼嘴独立，表情切换 |
| `detail_f` | 道具动画 | 手中物品/飘带/粒子 |
| `fx` | 特效 | 光晕/阴影/粒子 |

**分层的核心哲学**：**按运动频率分，而非按颜色分**。
如果两只手臂在动画中需要独立运动，它们必须在不同层。

## 示例对话

### 示例 1：用户提供一个简单的角色图片路径

**用户**: 把这个路径的图片转为分层 sprite：C:\sprites\character.png
**AI**:
好的，我先加载并分析这张图片。

```
open_file({ path: "C:\\sprites\\character.png" })
```

（加载后 read_pixels 分析颜色和结构）

根据分析，这是一个 32×32 的站立角色。我建议按以下分层重绘到 64×64：

```
图层方案：bg → body → limb_L → limb_R → head → face
```

需要我执行分层重绘吗？完成后可导出预览供你检查。

### 示例 2：用户要求修正

**用户**: 左眼位置偏高，往下移 2 像素
**AI**: （切换到 face 层 → pixel_edit 删除原左眼像素 → 在新位置绘制 → 导出预览确认）

## Token 优化建议

1. **批量操作尽量用 pixel_edit** — 一次调用可设置多个像素，避免多次 use_tool 调用
2. **大面积填充用 filled_rectangle** — 比逐像素绘制节省 90%+ token
3. **颜色用预置色表** — RGB 值直接使用（参考 aseprite-image-drawer 的色表）
4. **粗网格描述** — 在 8×8 网格上描述，避免 LLM 输出错误坐标
5. **复用已有工具的 palette** — 颜色优先从图片主色调中采样
