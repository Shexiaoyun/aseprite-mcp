-- MCP Bridge for Aseprite
-- 职责: WebSocket 客户端 + 命令网关/分发器
-- 最低版本要求: Aseprite v1.3-rc5 (app.apiVersion >= 25)

-- ── 配置 ──
local WS_URL = "ws://127.0.0.1:9876"
local MIN_RECONNECT_WAIT = 1
local MAX_RECONNECT_WAIT = 10

-- ── 状态 ──
local ws = nil
local reconnectTimer = nil
local reconnectWait = MIN_RECONNECT_WAIT
local tools = {}

local connect

-- ── 日志辅助 ──
local function log(level, msg)
  print("[MCP Bridge] [" .. level .. "] " .. msg)
end

-- ── 版本检查 ──
local function checkApiVersion()
  if app.apiVersion < 25 then
    log("ERROR", "Aseprite v1.3-rc5+ required (apiVersion >= 25). Current: " .. app.apiVersion)
    app.alert("MCP Bridge requires Aseprite v1.3-rc5 or later.")
    return false
  end

  -- 检查 json 全局对象
  if not json or not json.encode or not json.decode then
    log("ERROR", "json global not available. Please upgrade Aseprite.")
    app.alert("MCP Bridge requires Aseprite with built-in JSON support.")
    return false
  end

  return true
end

-- ── 工具注册 ──
local function loadTools()
  tools = {
    use_tool = require("tools/use-tool"),
  }
  log("INFO", "Loaded " .. tostring(#tools) .. " tool(s)")
end

-- ── 响应构造 ──
local function buildResponse(requestId, traceId, handlerResult)
  local response = {
    request_id = requestId,
    trace_id = traceId,
    status = handlerResult.status,
  }

  if handlerResult.result then
    response.result = handlerResult.result
  end

  if handlerResult.error then
    response.error = handlerResult.error
  end

  return response
end

-- ── 错误响应构造 ──
local function buildErrorResponse(requestId, code, message, errType, retryable)
  return {
    request_id = requestId,
    status = "rejected",
    error = {
      code = code,
      message = message,
      type = errType or "permanent",
      retryable = retryable or false,
    },
  }
end

-- ── 发送响应 ──
local function sendResponse(response)
  if not ws then
    log("WARN", "Cannot send response: WebSocket not available")
    return false
  end

  local ok, encoded = pcall(json.encode, response)
  if not ok then
    log("ERROR", "Failed to encode response: " .. tostring(encoded))
    return false
  end

  local sent, err = pcall(function()
    ws:sendText(encoded)
  end)

  if not sent then
    log("ERROR", "Failed to send response: " .. tostring(err))
    return false
  end

  return true
end

-- ── 消息处理 ──
local function handleMessage(mt, data)
  -- OPEN 事件
  if mt == WebSocketMessageType.OPEN then
    log("INFO", "Connected to MCP Server at " .. WS_URL)
    reconnectWait = MIN_RECONNECT_WAIT
    return
  end

  -- CLOSE 事件
  if mt == WebSocketMessageType.CLOSE then
    log("INFO", "Disconnected from MCP Server")
    ws = nil
    scheduleReconnect()
    return
  end

  -- 只处理 TEXT 消息
  if mt ~= WebSocketMessageType.TEXT then
    return
  end

  -- 解析 JSON
  local parseOk, request = pcall(json.decode, data)
  if not parseOk then
    log("WARN", "Failed to parse JSON: " .. tostring(request))
    sendResponse(buildErrorResponse("unknown", "INVALID_JSON",
      "Failed to parse request JSON: " .. tostring(request), "transient", false))
    return
  end

  -- 提取 request_id
  local requestId = request.request_id
  if not requestId then
    log("WARN", "Request missing request_id")
    sendResponse(buildErrorResponse("unknown", "INVALID_REQUEST",
      "Request missing request_id", "transient", false))
    return
  end

  -- 提取 command
  local command = request.command
  if not command then
    log("WARN", "Request missing command (id=" .. requestId .. ")")
    sendResponse(buildErrorResponse(requestId, "INVALID_REQUEST",
      "Request missing command", "transient", false))
    return
  end

  -- 查找工具处理器
  local handler = tools[command]
  if not handler then
    log("WARN", "Unknown command: " .. command .. " (id=" .. requestId .. ")")
    sendResponse(buildErrorResponse(requestId, "UNKNOWN_COMMAND",
      "Unknown command: " .. command, "permanent", false))
    return
  end

  -- 执行工具处理器（外层 pcall：捕获处理器函数本身的 Lua 异常）
  local execOk, handlerResult = pcall(handler, request.params or {})

  if not execOk then
    -- 处理器函数本身抛出了异常（如 nil 访问、语法错误等）
    log("ERROR", "Handler execution error for " .. command .. ": " .. tostring(handlerResult))
    sendResponse(buildErrorResponse(requestId, "LUA_ERROR",
      "Handler error: " .. tostring(handlerResult), "permanent", false))
    return
  end

  -- 验证处理器返回值
  if type(handlerResult) ~= "table" or not handlerResult.status then
    log("ERROR", "Handler returned invalid result for " .. command)
    sendResponse(buildErrorResponse(requestId, "LUA_ERROR",
      "Handler returned invalid result structure", "permanent", false))
    return
  end

  -- 构造并发送响应
  local traceId = request.trace_id
  local response = buildResponse(requestId, traceId, handlerResult)
  sendResponse(response)
end

-- ── 重连逻辑 ──
local function scheduleReconnect()
  if reconnectTimer then
    reconnectTimer:stop()
    reconnectTimer = nil
  end

  log("INFO", "Reconnecting in " .. reconnectWait .. " seconds...")

  reconnectTimer = Timer{
    interval = reconnectWait,
    ontick = function()
      if reconnectTimer then
        reconnectTimer:stop()
        reconnectTimer = nil
      end
      connect()
    end
  }
  reconnectTimer:start()

  -- 指数退避
  reconnectWait = math.min(reconnectWait * 2, MAX_RECONNECT_WAIT)
end

-- ── 连接 ──
local function connect()
  if ws then
    log("WARN", "Already connected or connecting")
    return
  end

  log("INFO", "Connecting to " .. WS_URL)

  local ok, conn = pcall(function()
    return WebSocket{
      url = WS_URL,
      onreceive = handleMessage,
      deflate = false,
      minreconnectwait = MIN_RECONNECT_WAIT,
      maxreconnectwait = MAX_RECONNECT_WAIT,
    }
  end)

  if not ok then
    log("ERROR", "Failed to create WebSocket: " .. tostring(conn))
    scheduleReconnect()
    return
  end

  ws = conn
  ws:connect()  -- 显式发起连接
  log("INFO", "WebSocket client created, connecting...")
end

-- ── 断开 ──
local function disconnect()
  if reconnectTimer then
    reconnectTimer:stop()
    reconnectTimer = nil
  end

  if ws then
    pcall(function()
      ws:close()
    end)
    ws = nil
    log("INFO", "WebSocket disconnected")
  end
end

-- ── 插件生命周期 ──
function init(plugin)
  log("INFO", "MCP Bridge v0.1 initializing...")

  if not checkApiVersion() then
    return
  end

  loadTools()
  connect()

  -- 注册菜单命令（Help 菜单）
  plugin:newCommand{
    id = "McpBridgeReconnect",
    title = "MCP Bridge: Reconnect",
    group = "help",
    onclick = function()
      disconnect()
      reconnectWait = MIN_RECONNECT_WAIT
      connect()
    end
  }

  plugin:newCommand{
    id = "McpBridgeDisconnect",
    title = "MCP Bridge: Disconnect",
    group = "help",
    onclick = function()
      disconnect()
    end
  }

  log("INFO", "MCP Bridge initialized")
end

function exit(plugin)
  log("INFO", "MCP Bridge shutting down...")
  disconnect()
  log("INFO", "MCP Bridge stopped")
end
