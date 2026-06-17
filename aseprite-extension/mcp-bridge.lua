-- mcp-bridge.lua — 纯桥接模块
-- 职责: 工具注册 + 消息分发调度
-- 不依赖 wsclient, 不包含 init/exit 生命周期
-- 由 init.lua require 并连接 wsclient

local log = require("utils/log").new("Bridge")

-- ── 状态 ──
local tools = {}
local toolCount = 0

-- ── 版本检查 ──
-- 返回：{ ok = boolean, version = number, error = string? }
local function checkApiVersion()
  local result = {
    ok = true,
    version = app.apiVersion,
    error = nil,
  }

  log.info("Aseprite API Version: " .. app.apiVersion)

  if app.apiVersion < 25 then
    local err = "Aseprite v1.3-rc5+ required (apiVersion >= 25). Current: " .. app.apiVersion
    log.error(err)
    app.alert("MCP Bridge requires Aseprite v1.3-rc5 or later.")
    result.ok = false
    result.error = err
    return result
  end

  if not json or not json.encode or not json.decode then
    local err = "json global not available. Please upgrade Aseprite."
    log.error(err)
    app.alert("MCP Bridge requires Aseprite with built-in JSON support.")
    result.ok = false
    result.error = err
    return result
  end

  log.info("Version check passed")
  return result
end

-- ── 工具注册 ──
local function loadTools()
  tools = {
    use_tool = require("tools/use-tool"),
    get_sprite_info = require("tools/get-sprite-info"),
    create_sprite = require("tools/create-sprite"),
    focus_sprite = require("tools/focus-sprite"),
    fill_area = require("tools/fill-area"),
    pixel_edit = require("tools/pixel-edit"),
    flip = require("tools/flip"),
    replace_color = require("tools/replace-color"),
    image_filter = require("tools/image-filter"),
    rotate = require("tools/rotate"),
    outline = require("tools/outline"),
    selection = require("tools/selection"),
    layer_manage = require("tools/layer-manage"),
    frame_manage = require("tools/frame-manage"),
    export_png = require("tools/export-png"),
    read_pixels = require("tools/read-pixels"),
    open_file = require("tools/open-file"),
    execute_script = require("tools/execute-script"),
    import_image = require("tools/import-image"),
  }
  toolCount = 0
  for _ in pairs(tools) do toolCount = toolCount + 1 end
  log.info("Loaded " .. toolCount .. " tool(s)")
  return tools, toolCount
end

-- ── 创建分发器 ──
-- 返回 function(command, params, requestId, traceId) → status, result?, error?
local function createDispatcher()
  return function(command, params, requestId, traceId)
    local handler = tools[command]
    if not handler then
      log.warn("Unknown command: " .. command .. " (id=" .. requestId .. ")", traceId)
      return "rejected", nil, {
        code = "UNKNOWN_COMMAND",
        message = "Unknown command: " .. command,
        type = "permanent",
        retryable = false,
      }
    end

    log.info("Executing command: " .. command, traceId)
    local execOk, handlerResult = pcall(handler, params)

    if not execOk then
      log.error("Handler execution error for " .. command .. ": " .. tostring(handlerResult), traceId)
      return "rejected", nil, {
        code = "LUA_ERROR",
        message = "Handler error: " .. tostring(handlerResult),
        type = "permanent",
        retryable = false,
      }
    end

    if type(handlerResult) ~= "table" or not handlerResult.status then
      log.error("Handler returned invalid result for " .. command, traceId)
      return "rejected", nil, {
        code = "LUA_ERROR",
        message = "Handler returned invalid result structure",
        type = "permanent",
        retryable = false,
      }
    end

    log.info("Command " .. command .. " completed with status: " .. handlerResult.status, traceId)
    return handlerResult.status, handlerResult.result, handlerResult.error
  end
end

-- ── 状态查询 ──
local function getToolCount()
  return toolCount
end

-- ── 模块导出 ──
return {
  checkApiVersion = checkApiVersion,
  loadTools = loadTools,
  createDispatcher = createDispatcher,
  getToolCount = getToolCount,
}
