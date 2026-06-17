# Aseprite MCP Server

[English](README.md) | [中文](README.zh.md)

> **Model Context Protocol (MCP) を介した Aseprite 向け AI 支援ピクセルアート作成。**

お気に入りの AI クライアント（Claude、Cursor、DeepChat など）を Aseprite に直接接続します。自然言語の指示で描画、消去、塗りつぶし、スプライトの操作が可能です。

---

## 📋 システム要件

### Aseprite バージョン
- **最低要件**: Aseprite v1.3-rc5 以降（`app.apiVersion >= 25`）
- **必要な機能**: 組み込み JSON サポート（`json.encode` / `json.decode`）

拡張機能は初期化時に自動的にバージョンを確認し、WebSocket 経由で現在のバージョンステータスを MCP サーバーに通知します。

### Node.js
- **バージョン**: v18 以降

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

1. **AI クライアント**が MCP stdio を介して **MCP サーバー**にツール呼び出し要求を送信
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
| **スキル** | DeepChat skill 形式 | AI エージェントのガイド付きワークフローファイル |

### 主要な設計決定

- **外部 JSON ライブラリなし**: Aseprite v1.3-rc5+ には `json.encode()` / `json.decode()` が組み込み
- **`uuid` パッケージなし**: Node.js 19+ は `crypto.randomUUID()` をネイティブ提供
- **モジュール型 Lua アーキテクチャ**: ゲートウェイディスパッチャは `mcp-bridge.lua`、個別ツールは `tools/*.lua` で `require()` 経由で読み込み
- **二重タイムアウト戦略**: WebSocket ping/pong ハートビート（30秒）+ 要求単位タイムアウト（30秒）
- **ゼロ例外エラー伝播**: すべてのエラーは構造化された `AsepriteResponse` として Promise resolve/reject を通じて伝播

---

## 🚀 使い方

### 前提条件

- **Aseprite**: v1.3-rc5 以降（`app.apiVersion >= 25`）
- **Node.js**: v18 以降
- **AI クライアント**: Claude Desktop、Cursor、DeepChat、または MCP 対応クライアント

### ステップ 1: MCP サーバーのインストール

```bash
git clone https://github.com/your-org/aseprite-mcp.git
cd aseprite-mcp/mcp-server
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

設定 → MCP → サーバーを追加：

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

#### 汎用（MCP stdio 互換）

```json
{
  "command": "node",
  "args": ["/path/to/aseprite-mcp/mcp-server/dist/index.js"],
  "env": { "ASE_MCP_PORT": "9876" }
}
```

> **ポート設定**: デフォルトの WebSocket ポートは `9876` です。`--port` CLI 引数または `ASE_MCP_PORT` 環境変数で上書き可能。

---

## 🧰 利用可能なツール

MCP サーバーは **19 のツール** を登録し、すべてのコア Aseprite 操作をカバーしています：

| ツール | 説明 |
|--------|------|
| `use_tool` | 指定座標で任意の Aseprite ツールを実行（鉛筆、消しゴム、塗りつぶし、線、矩形、楕円、選択ツールなど） |
| `create_sprite` | 指定された寸法とカラーモードで新しいスプライトを作成 |
| `focus_sprite` | ID、ファイル名、またはインデックスでアクティブスプライトを切り替え |
| `pixel_edit` | 直接ピクセル操作 — 最もトークン効率の良い描画方法 |
| `fill_area` | 現在の選択範囲を前景色で塗りつぶし |
| `flip` | 現在のスプライトまたは選択範囲を水平/垂直に反転（ミラーリング） |
| `replace_color` | スプライト全体で色を別の色に置換 |
| `image_filter` | フィルタを適用：ぼかし、シャープ、明るさ/コントラスト、色相/彩度、反転 |
| `rotate` | 現在のスプライトまたは選択範囲を任意の角度で回転 |
| `outline` | 現在の選択範囲を色で縁取り |
| `selection` | 全選択、反転、選択解除、枠線、拡張、または縮小 |
| `layer_manage` | レイヤーの作成、削除、複製、結合、名前変更、並び替え |
| `frame_manage` | アニメーションフレームの作成、削除、移動、反転 |
| `export_png` | 現在のスプライトを PNG ファイルとしてエクスポート |
| `read_pixels` | アクティブスプライトからピクセルデータを読み取り（オプションの RLE 圧縮対応） |
| `open_file` | 外部画像ファイルを Aseprite で開く |
| `import_image` | URL またはローカルファイルパスから画像を現在のスプライトにインポート |
| `execute_script` | Aseprite で任意の Lua スクリプトを実行（高度な操作のための脱出ハッチ） |
| `get_sprite_info` | 現在のスプライトのメタデータを取得（寸法、レイヤー、フレーム、パレット） |

### MCP リソース

| リソース URI | 説明 |
|---|---|
| `aseprite://sprite/info` | 現在のスプライトメタデータ（寸法、カラーモード、レイヤー/フレーム数） |
| `aseprite://export/latest` | 最新のエクスポート PNG 画像（base64、`export_png` 呼び出し後に利用可能） |

---

## 🧠 スキル（DeepChat）

このリポジトリには、AI 支援ピクセルアートのためのガイド付き構造化ワークフローを提供する **2 つの DeepChat スキル** が含まれています：

| スキル | 説明 |
|--------|------|
| **aseprite-image-drawer** | 最小限のトークンで効率的なピクセル描画 — 自然言語の説明を直接 MCP ツール操作シーケンスに変換（推論なし、説明なし） |
| **image-to-aseprite** | 外部画像をアニメーション用に最適化された Aseprite レイヤースプライトに変換。マルチモーダル分析 → スマートレイヤー分解 → レイヤーごとの再描画 → エクスポート検証 |

スキルは `skills/` ディレクトリにあり、DeepChat の **設定 → スキル → インストール** からインストールできます。

---

## 📁 プロジェクト構造

```
aseprite-mcp/
├── mcp-server/                    # TypeScript MCP サーバー
│   ├── src/
│   │   ├── index.ts               # エントリポイント（ブリッジ + MCP サーバー）
│   │   ├── mcp-server.ts          # MCP サーバーとツール登録
│   │   ├── ws-bridge.ts           # WebSocket サーバーと要求マッチング
│   │   ├── protocol.ts            # メッセージプロトコル型
│   │   ├── tools-proto.ts         # ツール型定義
│   │   ├── export-cache.ts        # 最新エクスポート PNG キャッシュ（リソース用）
│   │   └── tools/
│   │       ├── index.ts           # ツール登録ハブ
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
│   ├── dist/                      # コンパイル済み JavaScript 出力
│   ├── package.json               # Node.js プロジェクト設定
│   └── tsconfig.json              # TypeScript 設定
├── aseprite-extension/            # Aseprite 拡張機能（Lua）
│   ├── package.json               # 拡張機能マニフェスト
│   ├── init.lua                   # プラグインエントリポイントとメニュー登録
│   ├── mcp-bridge.lua             # コマンドゲートウェイとツールディスパッチャ
│   ├── wsclient.lua               # WebSocket クライアントモジュール
│   ├── utils/
│   │   └── log.lua                # ログユーティリティ
│   └── tools/                     # 個別ツールプロセッサ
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
├── skills/                        # DeepChat AI スキル
│   ├── aseprite-image-drawer/     # 最小トークン描画スキル
│   │   ├── SKILL.md
│   │   └── references/
│   │       └── tool-cheatsheet.md
│   └── image-to-aseprite/         # 画像→レイヤースプライト変換スキル
│       ├── SKILL.md
│       └── references/
│           ├── layer-cheatsheet.md
│           └── layer-decomposition.md
└── package.json                   # ルートプロジェクト設定
```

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

```
新しい 32x32 RGB カラーモードのスプライトを作成して。
```

```
https://example.com/sprite.png から現在のスプライトに画像をインポートして。
```

---

## 🧪 開発

```bash
# ビルド（mcp-server/ ディレクトリ内）
cd mcp-server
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
