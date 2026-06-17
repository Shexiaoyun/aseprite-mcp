# Aseprite Tool Cheatsheet

> 工具 → 绘图任务的完整映射表。供 LLM 在需要复杂或精确绘制时查阅。

## 一、绘图工具

### 基本绘制

| 任务 | 工具 | 典型参数 | 说明 |
|------|------|----------|------|
| 单像素点 | `pencil` | `points: [{x,y}]` | 最精确，适合像素级操作 |
| 自由线条 | `pencil` | `points: [{x1,y1}, {x2,y2}, ...]` | 多点连成轨迹 |
| 直线 | `line` | `points: [{x1,y1}, {x2,y2}]` | 两点确定一条直线 |
| 曲线（贝塞尔） | `curve` | `points: [{x1,y1}, {x2,y2}, {x3,y3}, {x4,y4}]` | 四点三次贝塞尔曲线 |

### 形状绘制

| 任务 | 工具 | 典型参数 | 说明 |
|------|------|----------|------|
| 矩形边框 | `rectangle` | `points: [{x1,y1}, {x2,y2}]` | 左上→右下 |
| 实心矩形 | `filled_rectangle` | `points: [{x1,y1}, {x2,y2}]` | 填充整个区域 |
| 椭圆边框 | `ellipse` | `points: [{x1,y1}, {x2,y2}]` | 外接矩形范围 |
| 实心椭圆 | `filled_ellipse` | `points: [{x1,y1}, {x2,y2}]` | 填充椭圆区域 |
| 多边形 | `polygon` | `points: [{x1,y1}, {x2,y2}, ..., {xN,yN}]` | 自动闭合首尾 |

### 填充与擦除

| 任务 | 工具 | 典型参数 | 说明 |
|------|------|----------|------|
| 区域填充（油漆桶） | `paint_bucket` | `points: [{x,y}]`, `color`, `tolerance: 0` | 从 (x,y) 开始填充同色区域 |
| 容差填充 | `paint_bucket` | `points: [{x,y}]`, `color`, `tolerance: 32` | 容忍颜色差异 |
| 擦除 | `eraser` | `points: [...]` | 擦除像素（变为透明） |

### 效果工具

| 任务 | 工具 | 参数 | 说明 |
|------|------|------|------|
| 模糊 | `blur` | `points: [{x1,y1}, {x2,y2}]` | 选区模糊 |
| 喷涂/喷枪 | `spray` | `points: [{x,y}]` | 随机散布像素 |
| 渐变 | `gradient` | `points: [{x1,y1}, {x2,y2}]`, `color`, `bgColor` | 前景→背景渐变 |

## 二、选择工具

| 任务 | 工具 | 参数 | 说明 |
|------|------|------|------|
| 矩形选区 | `rectangular_marquee` | `points: [{x1,y1}, {x2,y2}]` | 标准矩形选择 |
| 椭圆选区 | `elliptical_marquee` | `points: [{x1,y1}, {x2,y2}]` | 椭圆选择 |
| 自由套索 | `lasso` | `points: [{x1,y1}, ..., {xN,yN}]` | 自由绘制选区 |
| 多边形套索 | `polygonal_lasso` | `points: [{x1,y1}, ..., {xN,yN}]` | 多点直线选区 |
| 魔棒 | `magic_wand` | `points: [{x,y}]`, `tolerance: 0`, `contiguous: true` | 按颜色选择 |

## 三、辅助工具

| 工具 | 用途 |
|------|------|
| `eyedropper` | 取色 |
| `zoom` | 缩放 |
| `hand` | 平移视图 |

## 四、参数参考

### Points
```json
// 单点
{ "points": [{ "x": 10, "y": 10 }] }
// 两点（线、矩形等）
{ "points": [{ "x": 0, "y": 0 }, { "x": 32, "y": 32 }] }
// 多点
{ "points": [{ "x": 0, "y": 0 }, { "x": 32, "y": 0 }, { "x": 16, "y": 32 }] }
```

### Color（RGBA）
```json
{ "r": 255, "g": 0, "b": 0, "a": 255 }
```

### Ink 模式
| 值 | 模式 | 效果 |
|----|------|------|
| `simple` | 简单 | 默认覆盖式绘制 |
| `alpha_compositing` | Alpha 合成 | 透明叠加 |
| `copy_color` | 复制颜色 | 忽略亮度 |
| `lock_alpha` | 锁定透明 | 只在已有像素上绘制 |
| `shading` | 着色 | 用前景/背景增亮或变暗 |

### Brush
```json
// 按大小（像素）
{ "brush": 1 }
{ "brush": 3 }
{ "brush": 5 }
// 按名称
{ "brush": "Circle" }
```

## 五、最佳实践

1. **先用 `pencil` 打稿** — 单像素精确控制，然后填充
2. **实心形状用 filled 系列** — 先选工具再填充，比先选区再填充快
3. **大面积填充用 paint_bucket** — 一笔完成，无需选区
4. **魔棒选区后再滤镜** — 先选区域，再应用效果
5. **小画布（≤32×32）用全像素** — sampling 1 足够
6. **大画布（≥64×64）适当采样** — 减少 token 消耗

## 六、快捷配方

### 画一个简单表情包（16×16）
```
// 脸（黄色实心圆）
filled_ellipse({points:[{x:0,y:0},{x:15,y:15}], color:{r:255,g:255,b:0}})
// 左眼
pencil({points:[{x:5,y:5}], color:{r:0,g:0,b:0}})
// 右眼
pencil({points:[{x:10,y:5}], color:{r:0,g:0,b:0}})
// 嘴（红色半圆）
filled_ellipse({points:[{x:4,y:9},{x:11,y:12}], color:{r:255,g:0,b:0}})
```

### 画一个按钮（32×16）
```
// 圆角矩形底框
filled_rectangle({points:[{x:0,y:0},{x:31,y:15}], color:{r:100,g:150,b:255}})
// 边框高亮
rectangle({points:[{x:0,y:0},{x:31,y:15}], color:{r:200,g:220,b:255}})
// 文字占位（浅色方块）
pencil({points:[{x:12,y:7}], color:{r:255,g:255,b:255}})
```
