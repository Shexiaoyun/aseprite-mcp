# Aseprite MCP Server

[English](README.md) | [日本語](README.ja.md)

> **通过 Model Context Protocol (MCP) 实现 AI 辅助 Aseprite 像素艺术创作。**

将您喜爱的 AI 客户端（Claude、Cursor、DeepChat 等）直接连接到 Aseprite。使用自然语言指令进行绘制、擦除、填充和操作精灵。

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

1. **AI 客户端**通过 MCP stdio 向 **MCP 服务端**发送 `use_tool` 请求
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
cd aseprite-mcp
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
        "C:\\path\\to\\aseprite-mcp\\dist\\index.js"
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
      "args": ["C:\\path\\to\\aseprite-mcp\\dist\\index.js"],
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
      "args": ["C:\\path\\to\\aseprite-mcp\\dist\\index.js"]
    }
  ]
}
```

#### 通用（兼容 MCP stdio）

```json
{
  "command": "node",
  "args": ["/path/to/aseprite-mcp/dist/index.js"],
  "env": { "ASE_MCP_PORT": "9876" }
}
```

> **端口配置**：默认 WebSocket 端口为 `9876`。可通过 `--port` 命令行参数或 `ASE_MCP_PORT` 环境变量覆盖。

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

---

## 📁 项目结构

```
aseprite-mcp/
├── src/                          # TypeScript 源码
│   ├── index.ts                  # 入口（桥接 + MCP 服务端）
│   ├── mcp-server.ts             # MCP 服务端与工具注册
│   ├── ws-bridge.ts              # WebSocket 服务端与请求匹配
│   ├── protocol.ts               # 消息协议类型
│   ├── tools-proto.ts            # 工具类型定义
│   └── tools/
│       └── use-tool.ts           # use_tool MCP 定义 + 处理器
├── aseprite-extension/           # Aseprite 扩展（Lua）
│   ├── package.json              # 扩展清单
│   ├── mcp-bridge.lua            # WebSocket 客户端 + 命令网关
│   └── tools/
│       └── use-tool.lua          # use_tool 命令处理器
├── dist/                         # 编译后的 JavaScript 输出
├── package.json                  # Node.js 项目配置
└── tsconfig.json                 # TypeScript 配置
```

---

## 🧪 开发

```bash
# 构建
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
