/**
 * MCP Server 主程序
 *
 * 职责：
 * - 创建 MCP Server 实例
 * - 注册 tools（通过 tools/index.ts 批量注册）
 * - 处理 ListTools / CallTool 请求
 * - 将 AsepriteResponse 映射为 MCP CallToolResult
 * - 注册 MCP Resources（sprite info, export cache 等）
 */

import { readFile } from "node:fs/promises";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { WebSocketBridge } from "./ws-bridge.js";
import { createAsepriteToolHandler } from "./tools-proto.js";
import { ALL_TOOL_REGISTRATIONS } from "./tools/index.js";
import { getCachedExport } from "./export-cache.js";

/**
 * MCP Server 配置选项
 */
export interface MCPServerOptions {
  /** WebSocket 桥接实例 */
  bridge: WebSocketBridge;
  /** 服务器名称 */
  name?: string;
  /** 服务器版本 */
  version?: string;
}

/**
 * 创建并配置 MCP Server
 *
 * @param options 配置选项
 * @returns 配置好的 McpServer 实例（尚未连接 transport）
 */
export function createMCPServer(options: MCPServerOptions): McpServer {
  const { bridge, name = "aseprite-mcp", version = "0.3.0" } = options;

  const server = new McpServer({
    name,
    version,
  });

  // 批量注册所有 Aseprite 工具（通过 tools/index.ts 统一管理）
  for (const tool of ALL_TOOL_REGISTRATIONS) {
    server.registerTool(
      tool.name,
      {
        description: tool.description,
        inputSchema: tool.inputSchema,
      },
      createAsepriteToolHandler(bridge, tool)
    );
  }

  // 注册 MCP resources/list（让 AI 能"看到"当前 Aseprite 状态）
  server.registerResource(
    "Current Sprite",
    "aseprite://sprite/info",
    {
      mimeType: "application/json",
      description: "Current Aseprite sprite basic information including dimensions, color mode, and layer count",
    },
    async (uri: URL) => {
      if (!bridge.isConnected()) {
        return {
          contents: [{
            uri: uri.href,
            mimeType: "text/plain",
            text: "Aseprite is not connected",
          }],
        };
      }

      const requestId = crypto.randomUUID();
      const traceId = crypto.randomUUID();
      const request = {
        request_id: requestId,
        trace_id: traceId,
        command: "get_sprite_info",
        params: {},
      };

      console.log(`[mcp-server] [${traceId.substring(0, 8)}] Sending get_sprite_info request`);
      const response = await bridge.send(request);

      if (response.trace_id) {
        console.log(`[mcp-server] [${response.trace_id.substring(0, 8)}] Received response with status: ${response.status}`);
      }

      if (response.status === "completed" && response.result?.success) {
        const data = response.result.data as {
          hasSprite: boolean;
          info?: {
            filename: string;
            width: number;
            height: number;
            colorMode: string;
            frameCount: number;
            layerCount: number;
          };
          layers?: unknown[];
          palette?: unknown;
        };

        if (!data.hasSprite) {
          return {
            contents: [{
              uri: uri.href,
              mimeType: "application/json",
              text: JSON.stringify({ message: "No active sprite" }),
            }],
          };
        }

        return {
          contents: [{
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify({
              info: data.info,
              layerCount: data.layers?.length ?? 0,
              hasPalette: data.palette !== null,
            }, null, 2),
          }],
        };
      }

      return {
        contents: [{
          uri: uri.href,
          mimeType: "text/plain",
          text: `Failed to get sprite info: ${response.error?.message || "Unknown error"}`,
        }],
      };
    }
  );

  // 🆕 v0.4: 注册 aseprite://export/latest Resource（导出 PNG 缓存）
  // 每次 export_png 成功调用后更新，AI Client 可通过 resources/read 获取 base64 blob
  server.registerResource(
    "Latest Export",
    "aseprite://export/latest",
    {
      mimeType: "image/png",
      description: "Most recently exported PNG image from export_png tool call",
    },
    async (uri: URL) => {
      const cached = getCachedExport();
      if (!cached) {
        return {
          contents: [{
            uri: uri.href,
            mimeType: "text/plain",
            text: "No export has been performed yet. Call export_png first.",
          }],
        };
      }

      try {
        const blob = await readFile(cached.path);
        const base64 = blob.toString("base64");
        return {
          contents: [{
            uri: uri.href,
            mimeType: "image/png",
            text: base64,
          }],
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error(`[mcp-server] Failed to read cached export: ${message}`);
        return {
          contents: [{
            uri: uri.href,
            mimeType: "text/plain",
            text: `Failed to read exported file: ${message}`,
          }],
        };
      }
    }
  );

  return server;
}

/**
 * 启动 MCP Server
 *
 * @param server McpServer 实例
 * @returns 连接好的 transport
 */
export async function startMCPServer(server: McpServer): Promise<StdioServerTransport> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.log("[mcp-server] MCP Server started on stdio");
  return transport;
}

/**
 * 停止 MCP Server
 *
 * @param server McpServer 实例
 */
export async function stopMCPServer(server: McpServer): Promise<void> {
  await server.close();
  console.log("[mcp-server] MCP Server stopped");
}
