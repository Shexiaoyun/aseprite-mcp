# Aseprite MCP Server

[中文](README.zh.md) | [日本語](README.ja.md)

> **AI-assisted pixel art creation for Aseprite via the Model Context Protocol (MCP).**

Connect your favorite AI client (Claude, Cursor, DeepChat, etc.) directly to Aseprite. Draw, erase, fill, and manipulate your sprites using natural language instructions.

---

## 📋 System Requirements

### Aseprite Version
- **Minimum**: Aseprite v1.3-rc5 or later (`app.apiVersion >= 25`)
- **Required Features**: Built-in JSON support (`json.encode` / `json.decode`)

The extension automatically checks the version on initialization and notifies the MCP Server of the current version status via WebSocket.

### Node.js
- **Version**: v18 or later

---

## 📐 Architecture

```
┌─────────────────────┐      stdio (MCP)       ┌──────────────────────────┐
│   AI Client         │  ◄──────────────────►  │   MCP Server (Node.js)   │
│   Claude / Cursor   │                        │   • Tool Registration    │
│   / DeepChat / ...  │                        │   • Request Routing      │
└─────────────────────┘                        │   • WebSocket Bridge     │
                                               └──────────┬───────────────┘
                                                          │ WebSocket
                                               ┌──────────▼───────────────┐
                                               │   Aseprite Extension     │
                                               │   (Lua + WebSocket)      │
                                               │   • Command Gateway      │
                                               │   • Tool Dispatcher      │
                                               │   • app.useTool() API    │
                                               └──────────────────────────┘
```

**Why this direction?**  
Aseprite's `WebSocket()` API can only act as a **client** connecting to a URL. It cannot listen on a port. Therefore, the MCP Server must host the WebSocket Server, and the Aseprite extension connects to it.

### Communication Flow

1. **AI Client** sends a tool call request via MCP stdio to the **MCP Server**
2. **MCP Server** validates parameters, generates a `request_id`, and sends an `AsepriteRequest` over **WebSocket**
3. **Aseprite Extension** receives the request, routes to the appropriate tool handler, and calls `app.useTool()`
4. **Aseprite Extension** returns a tri-state response (`completed` / `failed` / `rejected`) with the same `request_id`
5. **MCP Server** matches the response to the pending Promise and maps it to an MCP `CallToolResult`
6. **AI Client** receives the result (success or detailed error)

---

## 🛠 Technology Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **AI ↔ MCP** | `@modelcontextprotocol/sdk` | MCP protocol implementation over stdio |
| **MCP Server** | TypeScript / Node.js | Tool registration, validation, request routing |
| **WebSocket Bridge** | `ws` (npm) | WebSocket Server, heartbeat, request-timeout matching |
| **Protocol** | JSON (`AsepriteRequest` / `AsepriteResponse`) | Tri-state response model |
| **Aseprite Extension** | Lua (Aseprite API v25+) | WebSocket client, command gateway, tool dispatch |
| **Tool Implementation** | Lua (`app.useTool()`) | Pixel-level drawing operations |
| **Skills** | DeepChat skill format | AI-agent skill files for guided pixel art workflows |

### Key Design Decisions

- **No external JSON library**: Aseprite v1.3-rc5+ has built-in `json.encode()` / `json.decode()`
- **No `uuid` package**: Node.js 19+ provides `crypto.randomUUID()` natively
- **Modular Lua architecture**: Gateway dispatcher in `mcp-bridge.lua`, individual tools in `tools/*.lua` loaded via `require()`
- **Dual timeout strategy**: WebSocket ping/pong heartbeat (30s) + per-request timeout (30s)
- **Zero-throw error propagation**: All errors flow through Promise resolve/reject as structured `AsepriteResponse`

---

## 🚀 Getting Started

### Prerequisites

- **Aseprite**: v1.3-rc5 or later (`app.apiVersion >= 25`)
- **Node.js**: v18 or later
- **AI Client**: Claude Desktop, Cursor, DeepChat, or any MCP-compatible client

### Step 1: Install the MCP Server

```bash
git clone https://github.com/your-org/aseprite-mcp.git
cd aseprite-mcp/mcp-server
npm install
npm run build
```

### Step 2: Install the Aseprite Extension

1. Locate the `aseprite-extension/` folder in this repository
2. Compress the folder contents into a `.zip` file
3. Rename the `.zip` to `.aseprite-extension`
4. Double-click the `.aseprite-extension` file, or install via:  
   **Aseprite** → **Edit** → **Preferences** → **Extensions** → **Add Extension**
5. Ensure the **MCP Bridge** extension is checked/enabled
6. Restart Aseprite

After restarting, open the Aseprite console (**F1**) and confirm:
```
[MCP Bridge] [INFO] MCP Bridge v0.1 initializing...
[MCP Bridge] [INFO] Connected to MCP Server at ws://127.0.0.1:9876
```

### Step 3: Configure Your AI Client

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

`%APPDATA%\Claude\settings.json`:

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

Settings → MCP → Add Server:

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

#### Generic (MCP stdio-compatible)

```json
{
  "command": "node",
  "args": ["/path/to/aseprite-mcp/mcp-server/dist/index.js"],
  "env": { "ASE_MCP_PORT": "9876" }
}
```

> **Port Configuration**: Default WebSocket port is `9876`. Override with `--port` CLI argument or `ASE_MCP_PORT` environment variable.

---

## 🧰 Available Tools

The MCP Server registers **19 tools** covering all core Aseprite operations:

| Tool | Description |
|------|-------------|
| `use_tool` | Execute any Aseprite tool (pencil, eraser, paint_bucket, line, rectangle, ellipse, selection tools, etc.) at specified coordinates |
| `create_sprite` | Create a new sprite with specified dimensions and color mode |
| `focus_sprite` | Switch the active sprite by ID, filename, or index |
| `pixel_edit` | Direct pixel manipulation — the most token-efficient drawing method |
| `fill_area` | Fill the current selection with the foreground color |
| `flip` | Flip (mirror) the current sprite or selection horizontally/vertically |
| `replace_color` | Replace one color with another across the entire sprite |
| `image_filter` | Apply filters: blur, sharpen, brightness/contrast, hue/saturation, invert |
| `rotate` | Rotate the current sprite or selection by any angle |
| `outline` | Outline (stroke) the current selection with a color |
| `selection` | Select all, invert, deselect, border, expand, or contract selections |
| `layer_manage` | Create, remove, duplicate, merge, rename, or reorder layers |
| `frame_manage` | Create, remove, navigate, or reverse animation frames |
| `export_png` | Export the current sprite as a PNG file |
| `read_pixels` | Read pixel data from the active sprite (with optional RLE compression) |
| `open_file` | Open an external image file in Aseprite |
| `import_image` | Import an image from a URL or local file path into the current sprite |
| `execute_script` | Execute arbitrary Lua script in Aseprite (escape hatch for advanced operations) |
| `get_sprite_info` | Query current sprite metadata (dimensions, layers, frames, palette) |

### MCP Resources

| Resource URI | Description |
|---|---|
| `aseprite://sprite/info` | Current sprite metadata (dimensions, color mode, layer/frame count) |
| `aseprite://export/latest` | Most recently exported PNG image (base64, available after `export_png` call) |

---

## 🧠 Skills (DeepChat)

The repository includes two **DeepChat skills** that provide guided, structured workflows for AI-assisted pixel art:

| Skill | Description |
|-------|-------------|
| **aseprite-image-drawer** | Minimal token-efficient pixel drawing — translates natural language descriptions into direct MCP tool sequences (no reasoning, no explanations) |
| **image-to-aseprite** | Converts external images into Aseprite layered sprites optimized for animation. Multi-modal analysis → smart layer decomposition → layer-by-layer redraw → export verification |

Skills are located in the `skills/` directory and can be installed in DeepChat via **Settings → Skills → Install**.

---

## 📁 Project Structure

```
aseprite-mcp/
├── mcp-server/                    # TypeScript MCP Server
│   ├── src/
│   │   ├── index.ts               # Entry point (bridge + MCP server)
│   │   ├── mcp-server.ts          # MCP Server & tool registration
│   │   ├── ws-bridge.ts           # WebSocket Server & request matching
│   │   ├── protocol.ts            # Message protocol types
│   │   ├── tools-proto.ts         # Tool type definitions
│   │   ├── export-cache.ts        # Latest export PNG cache (for Resource)
│   │   └── tools/
│   │       ├── index.ts           # Tool registration hub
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
│   ├── dist/                      # Compiled JavaScript output
│   ├── package.json               # Node.js project config
│   └── tsconfig.json              # TypeScript config
├── aseprite-extension/            # Aseprite Extension (Lua)
│   ├── package.json               # Extension manifest
│   ├── init.lua                   # Plugin entry point & menu registration
│   ├── mcp-bridge.lua             # Command gateway & tool dispatcher
│   ├── wsclient.lua               # WebSocket client module
│   ├── utils/
│   │   └── log.lua                # Logging utility
│   └── tools/                     # Individual tool processors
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
├── skills/                        # DeepChat AI-agent skills
│   ├── aseprite-image-drawer/     # Minimal pixel drawing skill
│   │   ├── SKILL.md
│   │   └── references/
│   │       └── tool-cheatsheet.md
│   └── image-to-aseprite/         # Image → layered sprite conversion skill
│       ├── SKILL.md
│       └── references/
│           ├── layer-cheatsheet.md
│           └── layer-decomposition.md
└── package.json                   # Root project config
```

---

## 🎨 Example Prompts

Once connected, ask your AI to draw:

```
Draw a red pixel at (10, 10) using the pencil tool.
```

```
Erase the area from (5, 5) to (15, 15).
```

```
Fill the region around (20, 20) with blue color.
```

```
Draw a line from (0, 0) to (50, 50) in green.
```

```
Create a new 32x32 sprite with RGB color mode.
```

```
Import an image from https://example.com/sprite.png into the current sprite.
```

---

## 🧪 Development

```bash
# Build (from mcp-server/)
cd mcp-server
npm run build

# Run
npm start

# Dev mode (build + run)
npm run dev

# Tests
npm test

# Watch mode
npm run watch
```

---

## 📄 License

MIT License. See [LICENSE](LICENSE) for details.
