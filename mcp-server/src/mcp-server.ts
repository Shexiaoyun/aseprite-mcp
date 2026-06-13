/**
 * MCP Server 主程序
 *
 * 职责：
 * - 创建 MCP Server 实例
 * - 注册 tools（v0.1 仅 use_tool）
 * - 处理 ListTools / CallTool 请求
 * - 将 AsepriteResponse 映射为 MCP CallToolResult
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { WebSocketBridge } from "./ws-bridge.js";
import {
  UseToolDefinition,
  validateUseToolParams,
  mapResponseToMcpResult,
  buildAsepriteRequest,
} from "./tools/use-tool.js";
import { SUPPORTED_TOOLS, INK_MODES } from "./tools-proto.js";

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
  const { bridge, name = "aseprite-mcp", version = "0.1.0" } = options;

  const server = new McpServer({
    name,
    version,
  });

  // 定义 use_tool 的 Zod schema（用于运行时验证）
  const PointSchema = z.object({
    x: z.number(),
    y: z.number(),
  });

  const ColorSchema = z.object({
    r: z.number().min(0).max(255),
    g: z.number().min(0).max(255),
    b: z.number().min(0).max(255),
    a: z.number().min(0).max(255).optional(),
  });

  const UseToolParamsSchema = z.object({
    tool: z.enum(SUPPORTED_TOOLS).optional(),
    points: z.array(PointSchema).min(1),
    color: ColorSchema.optional(),
    bgColor: ColorSchema.optional(),
    brush: z.union([z.string(), z.number()]).optional(),
    opacity: z.number().min(0).max(255).optional(),
    tolerance: z.number().min(0).max(255).optional(),
    contiguous: z.boolean().optional(),
    ink: z.enum(INK_MODES).optional(),
  });

  // 注册 use_tool
  server.registerTool(
    UseToolDefinition.name,
    {
      description: UseToolDefinition.description,
      inputSchema: UseToolParamsSchema.shape,
    },
    async (params) => {
      // 生成请求 ID
      const requestId = crypto.randomUUID();

      // 参数验证（虽然 Zod 已验证，但保留业务层验证以获取更清晰的错误信息）
      const validation = validateUseToolParams(params);
      if (!validation.valid) {
        return {
          content: [
            {
              type: "text" as const,
              text: `Parameter validation failed: ${validation.error}`,
            },
          ],
          isError: true,
        };
      }

      // 检查 Aseprite 连接状态
      if (!bridge.isConnected()) {
        return {
          content: [
            {
              type: "text" as const,
              text: "Aseprite is not connected. Please ensure the Aseprite MCP extension is installed and running.",
            },
          ],
          isError: true,
        };
      }

      // 构造请求并发送
      const request = buildAsepriteRequest(requestId, validation.params!);
      const response = await bridge.send(request);

      // 映射响应为 MCP 格式
      return mapResponseToMcpResult(response);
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
