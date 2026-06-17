-- init.lua — Aseprite 插件入口
-- 职责: 插件生命周期 (init/exit), 菜单注册, 模块编排
-- 将 wsclient(网络) + mcp-bridge(桥接/分发) 连接起来

-- ── 配置 ──
local WS_URL = "ws://127.0.0.1:9876"

-- ── 模块 ──
local wsclient = require("wsclient")
local bridge = require("mcp-bridge")
local log = require("utils/log").new("Init")

-- ── 状态 ──
local versionStatus = nil

-- ── 状态查询 ──
local function getStatus()
  local wsStatus = wsclient.getStatus()
  return wsStatus .. " | Tools: " .. bridge.getToolCount()
end

-- ── 插件生命周期 ──
function init(plugin)
  log.info("MCP Bridge v0.1 initializing...")

  -- 1. 版本检查（软检查：版本不足时仍加载，仅在 JSON 缺失时阻止）
  versionStatus = bridge.checkApiVersion()
  if not versionStatus.ok and not json then
    log.error("Critical: JSON support missing. MCP Bridge cannot function.")
    return
  end

  -- 2. 加载工具模块
  bridge.loadTools()

  -- 3. 创建分发器并注册到 wsclient
  local dispatcher = bridge.createDispatcher()
  wsclient.setOnDispatch(dispatcher)

  -- 4. 传入版本状态，供 wsclient 在 WebSocket 连接后自动通知
  wsclient.setVersionStatus(versionStatus)

  -- 5. 注册 Help 菜单 > MCP Server 子菜单
  plugin:newMenuGroup{
    id    = "mcp_server_group",
    title = "MCP Server",
    group = "help_about",
  }

  plugin:newCommand{
    id      = "mcp_connect",
    title   = "Connect",
    group   = "mcp_server_group",
    onclick = function()
      wsclient.connect()
      app.tip("MCP Server: Connecting to " .. WS_URL .. " ...")
    end,
  }

  plugin:newCommand{
    id      = "mcp_disconnect",
    title   = "Disconnect",
    group   = "mcp_server_group",
    onclick = function()
      wsclient.disconnect()
      app.tip("MCP Server: Disconnected")
    end,
  }

  plugin:newCommand{
    id      = "mcp_status",
    title   = "Status",
    group   = "mcp_server_group",
    onclick = function()
      app.tip("MCP Server: " .. getStatus())
    end,
  }

  -- 5b. Log 级别子菜单
  plugin:newMenuGroup{
    id    = "mcp_log_group",
    title = "Log Level",
    group = "help_about",
  }

  -- 获取日志级别列表，为每个级别创建菜单项
  local logLevels = { "error", "warn", "info", "debug" }
  for _, lvl in ipairs(logLevels) do
    plugin:newCommand{
      id      = "mcp_log_" .. lvl,
      title   = lvl:sub(1,1):upper() .. lvl:sub(2),
      group   = "mcp_log_group",
      onclick = function()
        log.setLevel(lvl)
        app.tip("Log level set to: " .. lvl)
      end,
    }
  end

  -- 6. 自动连接
  wsclient.connect()

  log.info("MCP Bridge initialized")
  log.info("  • Help > MCP Server > Connect    — Connect to MCP Server")
  log.info("  • Help > MCP Server > Disconnect — Disconnect from MCP Server")
  log.info("  • Help > MCP Server > Status     — Show connection status")
  log.info("  • Help > Log Level > Error/Warn/Info/Debug — Set log verbosity")
end

function exit(plugin)
  log.info("MCP Bridge shutting down...")
  wsclient.disconnect()
  log.info("MCP Bridge stopped")
end
