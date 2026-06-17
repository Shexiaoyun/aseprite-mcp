# Aseprite MCP Server

[English](README.md) | [日本語](README.ja.md)

> **通过 Model Context Protocol (MCP) 实现 AI 辅助 Aseprite 像素艺术创作。**

将您喜爱的 AI 客户端（Claude、Cursor、DeepChat 等）直接连接到 Aseprite。使用自然语言指令进行绘制、擦除、填充和操作精灵。

---

## 📋 系统要求

### Aseprite 版本
- **最低要求**：Aseprite v1.3-rc5 或更高版本（`app.apiVersion >= 25`）
- **必需功能**：内置 JSON 支持（`json.encode` / `json.decode`）

扩展会在初始化时自动检查版本，并通过 WebSocket 将当前版本状态通知 MCP 服务端。

### Node.js
- **版本**：v18 或更高版本

---

## 📐 整体架构

```
┌─────────────────────┐      stdio (MCP)       ┌──────────────────────────┐
│   AI 客户端          │  ◄──────────────────►  │   MCP 服务端 (Node.js)    │
│   Claude / Cursor   │                        │   • 工具注册              │
│   / DeepChat / ...  │                        │   • 请求路由              │
└─────────────────────┘                        │   • WebSocket 桥接        │
                                               └──────────┬───────────────┘
                                                          │ WebSocket
                                               ┌──────────▼───────────────┐
                                               │   Aseprite 扩展           │
                                               │   (Lua + WebSocket)       │
                                               │   • 命令网关              │
                                               │   • 工具分发              │
                                               │   • app.useTool() API    │
                                               └──────────────────────────┘
```

**为什么采用这个方向？**  
Aseprite 的 `WebSocket()` API 只能作为**客户端**连接到 URL，无法监听端口。因此，MCP 服务端必须启动 WebSocket 服务器，由 Aseprite 扩展主动连接。

### 通信流程

1. **AI 客户端**通过 MCP stdio 向 **MCP 服务端**发送工具调用请求
2. **MCP 服务端**验证参数，生成 `request_id`，通过 **WebSocket** 发送 `AsepriteRequest`
3. **Aseprite 扩展**接收请求，路由到对应的工具处理器，调用 `app.useTool()`
4. **Aseprite 扩展**返回三态响应（`completed` / `failed` / `rejected`），并回显 `request_id`
5. **MCP 服务端**按 `request_id` 匹配 pending Promise，映射为 MCP `CallToolResult`
6. **AI 客户端**收到结果（成功或详细的错误信息）

---

## 🛠 技术栈

| 层级 | 技术 | 用途 |
|------|------|------|
| **AI ↔ MCP** | `@modelcontextprotocol/sdk` | 基于 stdio 的 MCP 协议实现 |
| **MCP 服务端** | TypeScript / Node.js | 工具注册、验证、请求路由 |
| **WebSocket 桥接** | `ws` (npm) | WebSocket 服务器、心跳、请求-响应匹配 |
| **协议** | JSON (`AsepriteRequest` / `AsepriteResponse`) | 三态响应模型 |
| **Aseprite 扩展** | Lua (Aseprite API v25+) | WebSocket 客户端、命令网关、工具分发 |
| **工具实现** | Lua (`app.useTool()`) | 像素级绘制操作 |
| **技能** | DeepChat skill 格式 | AI-agent 指导工作流文件 |

### 关键设计决策

- **无外部 JSON 库**：Aseprite v1.3-rc5+ 内置 `json.encode()` / `json.decode()`
- **无 `uuid` 包**：Node.js 19+ 原生提供 `crypto.randomUUID()`
- **模块化 Lua 架构**：网关分发器在 `mcp-bridge.lua`，独立工具在 `tools/*.lua`，通过 `require()` 加载
- **双重超时策略**：WebSocket ping/pong 心跳（30秒）+ 独立请求超时（30秒）
- **零异常错误传播**：所有错误通过 Promise resolve/reject 以结构化 `AsepriteResponse` 传播

---

## 🚀 使用方法

### 前置要求

- **Aseprite**: v1.3-rc5 或更高版本（`app.apiVersion >= 25`）
- **Node.js**: v18 或更高版本
- **AI 客户端**: Claude Desktop、Cursor、DeepChat 或任何兼容 MCP 的客户端

### 第一步：安装 MCP 服务端

```bash
git clone https://github.com/your-org/aseprite-mcp.git
cd aseprite-mcp/mcp-server
npm install
npm run build
```

### 第二步：安装 Aseprite 扩展

1. 找到本仓库中的 `aseprite-extension/` 文件夹
2. 将文件夹内容压缩为 `.zip` 文件
3. 将 `.zip` 重命名为 `.aseprite-extension`
4. 双击 `.aseprite-extension` 文件安装，或通过以下路径安装：  
   **Aseprite** → **编辑** → **首选项** → **扩展** → **添加扩展**
5. 确保 **MCP Bridge** 扩展已勾选/启用
6. 重启 Aseprite

重启后，打开 Aseprite 控制台（**F1**）并确认出现：
```
[MCP Bridge] [INFO] MCP Bridge v0.1 initializing...
[MCP Bridge] [INFO] Connected to MCP Server at ws://127.0.0.1:9876
```

### 第三步：配置您的 AI 客户端

#### DeepChat

```json
{
  "mcpServers": {
    "aseprite": {
      "name": "aseprite-mcp",
      "transport": "stdio",
      "command": "node",
      "args": [
        "C:\\path\\to\\aseprite-mcp\\mcp-server\\dist\\index.js"
      ],
      "env": {
        "ASE_MCP_PORT": "9876"
      }
    }
  }
}
```

#### Claude Desktop

`%APPDATA%\Claude\settings.json`：

```json
{
  "mcpServers": {
    "aseprite": {
      "command": "node",
      "args": ["C:\\path\\to\\aseprite-mcp\\mcp-server\\dist\\index.js"],
      "env": { "ASE_MCP_PORT": "9876" }
    }
  }
}
```

#### Cursor

设置 → MCP → 添加服务器：

```json
{
  "mcpServers": [
    {
      "name": "aseprite",
      "type": "stdio",
      "command": "node",
      "args": ["C:\\path\\to\\aseprite-mcp\\mcp-server\\dist\\index.js"]
    }
  ]
}
```

#### 通用（兼容 MCP stdio）

```json
{
  "command": "node",
  "args": ["/path/to/aseprite-mcp/mcp-server/dist/index.js"],
  "env": { "ASE_MCP_PORT": "9876" }
}
```

> **端口配置**：默认 WebSocket 端口为 `9876`。可通过 `--port` 命令行参数或 `ASE_MCP_PORT` 环境变量覆盖。

---

## 🧰 可用工具

MCP 服务端注册了 **19 个工具**，覆盖所有核心 Aseprite 操作：

| 工具 | 描述 |
|------|------|
| `use_tool` | 在指定坐标执行任意 Aseprite 工具（铅笔、橡皮、油漆桶、线条、矩形、椭圆、选择工具等） |
| `create_sprite` | 创建指定尺寸和颜色模式的新精灵 |
| `focus_sprite` | 按 ID、文件名或索引切换活动精灵 |
| `pixel_edit` | 直接像素操作 — 最省 token 的绘制方式 |
| `fill_area` | 用前景色填充当前选区 |
| `flip` | 水平或垂直翻转（镜像）当前精灵或选区 |
| `replace_color` | 在整个精灵中将一种颜色替换为另一种 |
| `image_filter` | 应用滤镜：模糊、锐化、亮度/对比度、色相/饱和度、反色 |
| `rotate` | 按任意角度旋转当前精灵或选区 |
| `outline` | 用颜色描边（勾勒）当前选区 |
| `selection` | 全选、反选、取消选择、边框、扩展或收缩选区 |
| `layer_manage` | 创建、删除、复制、合并、重命名或重新排序图层 |
| `frame_manage` | 创建、删除、导航或反转动画帧 |
| `export_png` | 将当前精灵导出为 PNG 文件 |
| `read_pixels` | 读取活动精灵的像素数据（支持可选的 RLE 压缩） |
| `open_file` | 在 Aseprite 中打开外部图片文件 |
| `import_image` | 从 URL 或本地文件路径导入图片到当前精灵 |
| `execute_script` | 在 Aseprite 中执行任意 Lua 脚本（高级操作的逃生舱口） |
| `get_sprite_info` | 查询当前精灵元数据（尺寸、图层、帧、调色板） |

### MCP 资源

| 资源 URI | 描述 |
|---|---|
| `aseprite://sprite/info` | 当前精灵元数据（尺寸、颜色模式、图层/帧数） |
| `aseprite://export/latest` | 最近导出的 PNG 图片（base64，在 `export_png` 调用后可用） |

---

## 🧠 技能（DeepChat）

仓库包含两个 **DeepChat 技能**，为 AI 辅助像素艺术提供引导式结构化工作流：

| 技能 | 描述 |
|------|------|
| **aseprite-image-drawer** | 极简省 token 的像素绘制 — 将自然语言描述直接转换为 MCP 工具操作序列（无推理、无解释） |
| **image-to-aseprite** | 将外部图片转换为 Aseprite 分层精灵，优化动画制作。多模态分析 → 智能分层 → 逐层重绘 → 导出验证 |

技能位于 `skills/` 目录，可通过 DeepChat **设置 → 技能 → 安装** 来安装。

---

## 📁 项目结构

```
aseprite-mcp/
├── mcp-server/                    # TypeScript MCP 服务端
│   ├── src/
│   │   ├── index.ts               # 入口（桥接 + MCP 服务端）
│   │   ├── mcp-server.ts          # MCP 服务端与工具注册
│   │   ├── ws-bridge.ts           # WebSocket 服务端与请求匹配
│   │   ├── protocol.ts            # 消息协议类型
│   │   ├── tools-proto.ts         # 工具类型定义
│   │   ├── export-cache.ts        # 最新导出 PNG 缓存（供资源读取）
│   │   └── tools/
│   │       ├── index.ts           # 工具注册中心
│   │       ├── use-tool.ts
│   │       ├── create-sprite.ts
│   │       ├── focus-sprite.ts
│   │       ├── pixel-edit.ts
│   │       ├── fill-area.ts
│   │       ├── flip.ts
│   │       ├── replace-color.ts
│   │       ├── image-filter.ts
│   │       ├── rotate.ts
│   │       ├── outline.ts
│   │       ├── selection.ts
│   │       ├── layer-manage.ts
│   │       ├── frame-manage.ts
│   │       ├── export-png.ts
│   │       ├── read-pixels.ts
│   │       ├── open-file.ts
│   │       ├── import-image.ts
│   │       └── execute-script.ts
│   ├── dist/                      # 编译后的 JavaScript 输出
│   ├── package.json               # Node.js 项目配置
│   └── tsconfig.json              # TypeScript 配置
├── aseprite-extension/            # Aseprite 扩展（Lua）
│   ├── package.json               # 扩展清单
│   ├── init.lua                   # 插件入口与菜单注册
│   ├── mcp-bridge.lua             # 命令网关与工具分发器
│   ├── wsclient.lua               # WebSocket 客户端模块
│   ├── utils/
│   │   └── log.lua                # 日志工具
│   └── tools/                     # 独立工具处理器
│       ├── use-tool.lua
│       ├── create-sprite.lua
│       ├── focus-sprite.lua
│       ├── pixel-edit.lua
│       ├── fill-area.lua
│       ├── flip.lua
│       ├── replace-color.lua
│       ├── image-filter.lua
│       ├── rotate.lua
│       ├── outline.lua
│       ├── selection.lua
│       ├── layer-manage.lua
│       ├── frame-manage.lua
│       ├── export-png.lua
│       ├── read-pixels.lua
│       ├── open-file.lua
│       ├── import-image.lua
│       ├── execute-script.lua
│       └── get-sprite-info.lua
├── skills/                        # DeepChat AI 技能
│   ├── aseprite-image-drawer/     # 极简像素绘制技能
│   │   ├── SKILL.md
│   │   └── references/
│   │       └── tool-cheatsheet.md
│   └── image-to-aseprite/         # 图片→分层精灵转换技能
│       ├── SKILL.md
│       └── references/
│           ├── layer-cheatsheet.md
│           └── layer-decomposition.md
└── package.json                   # 根项目配置
```

---

## 🎨 示例指令

连接成功后，让 AI 为您绘制：

```
用铅笔工具在 (10, 10) 画一个红色像素。
```

```
擦除从 (5, 5) 到 (15, 15) 的区域。
```

```
用蓝色填充 (20, 20) 周围的区域。
```

```
用绿色画一条从 (0, 0) 到 (50, 50) 的线。
```

```
创建一个新的 32x32 RGB 颜色模式的精灵。
```

```
从 https://example.com/sprite.png 导入图片到当前精灵。
```

---

## 🧪 开发

```bash
# 构建（在 mcp-server/ 目录下）
cd mcp-server
npm run build

# 运行
npm start

# 开发模式（构建 + 运行）
npm run dev

# 测试
npm test

# 监视模式
npm run watch
```

---

## 📄 许可证

MIT 许可证。详见 [LICENSE](LICENSE)。
