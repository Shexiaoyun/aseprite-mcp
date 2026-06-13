# Aseprite MCP Server

[English](README.md) | [中文](README.zh.md)

> **Model Context Protocol (MCP) を介した Aseprite 向け AI 支援ピクセルアート作成。**

お気に入りの AI クライアント（Claude、Cursor、DeepChat など）を Aseprite に直接接続します。自然言語の指示で描画、消去、塗りつぶし、スプライトの操作が可能です。

---

## 📐 アーキテクチャ

```
┌─────────────────────┐      stdio (MCP)       ┌──────────────────────────┐
│   AI クライアント    │  ◄──────────────────►  │   MCP サーバー (Node.js) │
│   Claude / Cursor   │                        │   • ツール登録           │
│   / DeepChat / ...  │                        │   • 要求ルーティング     │
└─────────────────────┘                        │   • WebSocket ブリッジ   │
                                               └──────────┬───────────────┘
                                                          │ WebSocket
                                               ┌──────────▼───────────────┐
                                               │   Aseprite 拡張機能       │
                                               │   (Lua + WebSocket)       │
                                               │   • コマンドゲートウェイ  │
                                               │   • ツールディスパッチャ  │
                                               │   • app.useTool() API    │
                                               └──────────────────────────┘
```

**なぜこの方向性か？**  
Aseprite の `WebSocket()` API は URL に接続する**クライアント**としてのみ動作し、ポートをリッスンできません。そのため、MCP サーバーが WebSocket サーバーをホストし、Aseprite 拡張機能がそこに接続する必要があります。

### 通信フロー

1. **AI クライアント**が MCP stdio を介して **MCP サーバー**に `use_tool` 要求を送信
2. **MCP サーバー**がパラメータを検証し、`request_id` を生成し、**WebSocket** を介して `AsepriteRequest` を送信
3. **Aseprite 拡張機能**が要求を受信し、適切なツールハンドラにルーティングし、`app.useTool()` を呼び出す
4. **Aseprite 拡張機能**が同じ `request_id` で三値応答（`completed` / `failed` / `rejected`）を返す
5. **MCP サーバー**が応答を pending Promise にマッチングし、MCP `CallToolResult` にマッピング
6. **AI クライアント**が結果（成功または詳細なエラー）を受信

---

## 🛠 技術スタック

| レイヤー | 技術 | 用途 |
|---------|------|------|
| **AI ↔ MCP** | `@modelcontextprotocol/sdk` | stdio 経由の MCP プロトコル実装 |
| **MCP サーバー** | TypeScript / Node.js | ツール登録、検証、要求ルーティング |
| **WebSocket ブリッジ** | `ws` (npm) | WebSocket サーバー、ハートビート、要求-応答マッチング |
| **プロトコル** | JSON (`AsepriteRequest` / `AsepriteResponse`) | 三値応答モデル |
| **Aseprite 拡張機能** | Lua (Aseprite API v25+) | WebSocket クライアント、コマンドゲートウェイ、ツールディスパッチ |
| **ツール実装** | Lua (`app.useTool()`) | ピクセルレベルの描画操作 |

### 主要な設計決定

- **外部 JSON ライブラリなし**: Aseprite v1.3-rc5+ には `json.encode()` / `json.decode()` が組み込み
- **`uuid` パッケージなし**: Node.js 19+ は `crypto.randomUUID()` をネイティブ提供
- **モジュール型 Lua アーキテクチャ**: ゲートウェイディスパッチャは `mcp-bridge.lua`、個別ツールは `tools/*.lua` で `require()` 経由で読み込み
- **二重タイムアウト戦略**: WebSocket ping/pong ハートビート（30秒）+ 要求単位タイムアウト（30秒）
- **ゼロ例外エラー伝播**: すべてのエラーは構造化された `AsepriteResponse` として Promise resolve/reject を通じて伝播

---

## 🚀 使い方

### 前提条件

- **Aseprite**: v1.3-rc5 以降 (`app.apiVersion >= 25`)
- **Node.js**: v18 以降
- **AI クライアント**: Claude Desktop、Cursor、DeepChat、または MCP 対応クライアント

### ステップ 1: MCP サーバーのインストール

```bash
git clone https://github.com/your-org/aseprite-mcp.git
cd aseprite-mcp
npm install
npm run build
```

### ステップ 2: Aseprite 拡張機能のインストール

1. 本リポジトリの `aseprite-extension/` フォルダを見つける
2. フォルダ内容を `.zip` ファイルに圧縮
3. `.zip` を `.aseprite-extension` にリネーム
4. `.aseprite-extension` ファイルをダブルクリックするか、以下からインストール：  
   **Aseprite** → **編集** → **設定** → **拡張機能** → **拡張機能を追加**
5. **MCP Bridge** 拡張機能がチェック/有効になっていることを確認
6. Aseprite を再起動

再起動後、Aseprite コンソール（**F1**）を開き、以下が表示されることを確認：
```
[MCP Bridge] [INFO] MCP Bridge v0.1 initializing...
[MCP Bridge] [INFO] Connected to MCP Server at ws://127.0.0.1:9876
```

### ステップ 3: AI クライアントの設定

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

設定 → MCP → サーバーを追加：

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

#### 汎用（MCP stdio 互換）

```json
{
  "command": "node",
  "args": ["/path/to/aseprite-mcp/dist/index.js"],
  "env": { "ASE_MCP_PORT": "9876" }
}
```

> **ポート設定**: デフォルトの WebSocket ポートは `9876` です。`--port` CLI 引数または `ASE_MCP_PORT` 環境変数で上書き可能。

---

## 🎨 プロンプト例

接続後、AI に描画を依頼：

```
鉛筆ツールで (10, 10) に赤いピクセルを描いて。
```

```
(5, 5) から (15, 15) の領域を消して。
```

```
(20, 20) 周辺を青色で塗りつぶして。
```

```
緑色で (0, 0) から (50, 50) まで線を描いて。
```

---

## 📁 プロジェクト構造

```
aseprite-mcp/
├── src/                          # TypeScript ソース
│   ├── index.ts                  # エントリポイント（ブリッジ + MCP サーバー）
│   ├── mcp-server.ts             # MCP サーバーとツール登録
│   ├── ws-bridge.ts              # WebSocket サーバーと要求マッチング
│   ├── protocol.ts               # メッセージプロトコル型
│   ├── tools-proto.ts            # ツール型定義
│   └── tools/
│       └── use-tool.ts           # use_tool MCP 定義 + ハンドラ
├── aseprite-extension/           # Aseprite 拡張機能（Lua）
│   ├── package.json              # 拡張機能マニフェスト
│   ├── mcp-bridge.lua            # WebSocket クライアント + コマンドゲートウェイ
│   └── tools/
│       └── use-tool.lua          # use_tool コマンドプロセッサ
├── dist/                         # コンパイル済み JavaScript 出力
├── package.json                  # Node.js プロジェクト設定
└── tsconfig.json                 # TypeScript 設定
```

---

## 🧪 開発

```bash
# ビルド
npm run build

# 実行
npm start

# 開発モード（ビルド + 実行）
npm run dev

# テスト
npm test

# ウォッチモード
npm run watch
```

---

## 📄 ライセンス

MIT ライセンス。詳細は [LICENSE](LICENSE) を参照。
