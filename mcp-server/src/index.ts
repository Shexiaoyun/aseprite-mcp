/**
 * Aseprite MCP Server - 入口文件
 *
 * 职责：
 * - 解析 CLI 参数
 * - 创建并启动 WebSocketBridge
 * - 创建并启动 MCP Server
 * - 处理优雅退出
 */

import { WebSocketBridge } from "./ws-bridge.js";
import {
  createMCPServer,
  startMCPServer,
  stopMCPServer,
} from "./mcp-server.js";

/**
 * 解析命令行参数
 */
function parseArgs(): { port: number } {
  const args = process.argv.slice(2);
  let port = 9876;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--port" || args[i] === "-p") {
      const portArg = args[i + 1];
      if (portArg) {
        const parsed = parseInt(portArg, 10);
        if (!isNaN(parsed) && parsed > 0 && parsed < 65536) {
          port = parsed;
        } else {
          console.error(`[index] Invalid port: ${portArg}`);
          process.exit(1);
        }
        i++; // 跳过下一个参数
      }
    }
  }

  // 环境变量覆盖
  if (process.env.ASE_MCP_PORT) {
    const envPort = parseInt(process.env.ASE_MCP_PORT, 10);
    if (!isNaN(envPort) && envPort > 0 && envPort < 65536) {
      port = envPort;
    }
  }

  return { port };
}

/**
 * 主函数
 */
async function main(): Promise<void> {
  const { port } = parseArgs();

  console.log("[index] Aseprite MCP Server starting...");
  console.log(`[index] WebSocket port: ${port}`);

  // 创建 WebSocket 桥接
  const bridge = new WebSocketBridge({ port });

  // 创建 MCP Server
  const mcpServer = createMCPServer({ bridge });

  // 启动 WebSocket 服务器
  await bridge.start();

  // 监听连接事件
  bridge.on("connection", () => {
    console.log("[index] Aseprite connected");
  });

  bridge.on("disconnect", () => {
    console.log("[index] Aseprite disconnected");
  });

  // 启动 MCP Server（stdio transport）
  await startMCPServer(mcpServer);

  console.log("[index] Server is ready. Waiting for MCP client...");

  // 优雅退出处理
  const shutdown = async (signal: string) => {
    console.log(`\n[index] Received ${signal}, shutting down...`);
    try {
      await stopMCPServer(mcpServer);
      await bridge.stop();
      console.log("[index] Shutdown complete");
      process.exit(0);
    } catch (err) {
      console.error("[index] Error during shutdown:", err);
      process.exit(1);
    }
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  // 处理未捕获的异常
  process.on("uncaughtException", (err) => {
    console.error("[index] Uncaught exception:", err);
    shutdown("uncaughtException");
  });

  process.on("unhandledRejection", (reason) => {
    console.error("[index] Unhandled rejection:", reason);
  });
}

// 启动
main().catch((err) => {
  console.error("[index] Fatal error:", err);
  process.exit(1);
});
