---
name: aseprite-image-drawer
description: >-
  Aseprite 像素绘图执行器。根据用户的自然语言绘图描述，直接输出 `use_tool` / `create_sprite` / `focus_sprite`
  等 MCP 工具的极简操作序列。专注 token 效率——不推理、不解释、不讨论。
trigger:
  - 画/绘制/画一个/绘制一个
  - 在 canvas/sprite 上画
  - 填充/涂色/上色/画线/画圆/画矩形
  - 像素画/像素图/像素
  - 需要用到 Aseprite 绘图能力的场景
---

# Aseprite Image Drawer

## 核心原则

**不思考，直接画。** 收到用户描述后，直接输出 MCP 工具调用序列，不输出中间推理、讨论或解释。

## 工作流

### 1. 准备画布

先检查是否有活跃 sprite。若无，根据用户描述的尺寸创建：

```
create_sprite({ width: 64, height: 64, colorMode: "RGB" })
```

若用户未指定尺寸，默认 `64×64`。

### 2. 构建操作序列

将用户描述直接映射为极简 `use_tool` 调用。

### 3. 颜色映射（预置表，无需计算）

| 颜色名 | RGBA |
|--------|------|
| 红色 | `{r:255, g:0, b:0}` |
| 绿色 | `{r:0, g:255, b:0}` |
| 蓝色 | `{r:0, g:0, b:255}` |
| 黑色 | `{r:0, g:0, b:0}` |
| 白色 | `{r:255, g:255, b:255}` |
| 黄色 | `{r:255, g:255, b:0}` |
| 紫色 | `{r:128, g:0, b:128}` |
| 橙色 | `{r:255, g:165, b:0}` |
| 灰色 | `{r:128, g:128, b:128}` |
| 粉色 | `{r:255, g:192, b:203}` |
| 青色 | `{r:0, g:255, b:255}` |
| 棕色 | `{r:165, g:42, b:42}` |

### 4. 坐标约定

- 画布坐标从 `(0, 0)`（左上）到 `(width-1, height-1)`（右下）
- 中心点 = `(width/2, height/2)`
- 使用相对坐标（如 `width/2`）避免硬编码

## 工具映射速查

| 用户说 | 用 | 参数 |
|--------|----|------|
| 画一条线 | `line` | `points: [{x1,y1}, {x2,y2}]`, `color` |
| 画一个矩形(空心) | `rectangle` | `points: [{x1,y1}, {x2,y2}]`, `color` |
| 画一个实心矩形/正方形 | `filled_rectangle` | `points: [{x1,y1}, {x2,y2}]`, `color` |
| 画一个圆/椭圆(空心) | `ellipse` | `points: [{x1,y1}, {x2,y2}]`, `color` |
| 画一个实心圆/椭圆 | `filled_ellipse` | `points: [{x1,y1}, {x2,y2}]`, `color` |
| 填充一个区域 | `paint_bucket` | `points: [{x,y}]`, `color` |
| 画一个点/像素 | `pencil` | `points: [{x,y}]`, `color` |
| 擦除 | `eraser` | `points: [...]` |
| 多边形 | `polygon` | `points: [{x1,y1}, {x2,y2}, ...]`, `color` |
| 曲线 | `curve` | `points: [{x1,y1}, {x2,y2}, ...]`, `color` |
| 选区/选择 | `rectangular_marquee` | `points: [{x1,y1}, {x2,y2}]` |

详细映射见 `references/tool-cheatsheet.md`。

## Token 节约规则

1. **不输出思考过程** — 直接输出工具调用
2. **使用预置颜色名** — 不计算 RGBA，直接映射
3. **批量操作时合并为数组** — 连续绘制不重复描述
4. **参考已有 canvas 尺寸** — 不自创尺寸

## 示例

**用户**: 在 32×32 画布中央画一个红色实心圆，直径 16 像素

**AI 输出**:
```
use_tool({
  tool: "filled_ellipse",
  points: [{x: 8, y: 8}, {x: 24, y: 24}],
  color: {r:255, g:0, b:0}
})
```

**用户**: 在 (0,0) 画一个蓝点，然后用绿色填充全屏

**AI 输出**:
```
use_tool({tool: "pencil", points: [{x:0, y:0}], color: {r:0, g:0, b:255}})
use_tool({tool: "paint_bucket", points: [{x:16, y:16}], color: {r:0, g:255, b:0}})
```
