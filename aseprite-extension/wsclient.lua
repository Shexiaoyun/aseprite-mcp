-- wsclient.lua
-- 职责: WebSocket 网络连接维护, Ping/Pong 健康检测, 消息收发
-- 被 init.lua 通过 setOnDispatch 注册消息分发回调

local log = require("utils/log").new("WS Client")

-- ── 配置 ──
local WS_URL = "ws://127.0.0.1:9876"
local MIN_RECONNECT_WAIT = 1
local MAX_RECONNECT_WAIT = 10

-- ── 状态 ──
local ws = nil
local reconnectTimer = nil
local reconnectWait = MIN_RECONNECT_WAIT
local pingTimer = nil
local lastPongTime = 0
local PING_INTERVAL = 5
local PONG_TIMEOUT = 12

-- 由 init.lua 注册的消息分发回调
-- function(command, params, requestId, traceId) → status, result?, error?
local onDispatch = nil

-- ── 发送响应 ──
-- @param response table: 完整的响应表
-- @return boolean: 是否发送成功
local function sendResponse(response)
  if not ws then
    log.warn("Cannot send response: WebSocket not available")
    return false
  end

  local ok, encoded = pcall(json.encode, response)
  if not ok then
    log.error("Failed to encode response: " .. tostring(encoded))
    return false
  end

  local sent, err = pcall(function()
    ws:sendText(encoded)
  end)

  if not sent then
    log.error("Failed to send response: " .. tostring(err))
    return false
  end

  return true
end

-- ── 错误响应快捷构造 ──
local function sendErrorResponse(requestId, code, message, errType, retryable)
  return sendResponse({
    request_id = requestId,
    status = "rejected",
    error = {
      code = code,
      message = message,
      type = errType or "permanent",
      retryable = retryable or false,
    },
  })
end

-- ── 发送版本状态通知 ──
-- 在 WebSocket 连接成功后调用，通知 MCP Server 版本信息
-- versionStatus 由调用方传入（由 mcp-bridge 在 init 时缓存）
local versionStatusPayload = nil

local function setVersionStatus(status)
  versionStatusPayload = status
end

local function notifyVersionStatus()
  if not ws or not versionStatusPayload then
    return false
  end

  local notification = {
    type = "version_status",
    api_version = versionStatusPayload.version,
    ok = versionStatusPayload.ok,
    message = versionStatusPayload.error or "Version check passed",
  }

  local ok, encoded = pcall(json.encode, notification)
  if not ok then
    log.error("Failed to encode version notification: " .. tostring(encoded))
    return false
  end

  local sent, err = pcall(function()
    ws:sendText(encoded)
  end)

  if not sent then
    log.error("Failed to send version notification: " .. tostring(err))
    return false
  end

  log.info("Version status sent to MCP Server: v" .. versionStatusPayload.version)
  return true
end

-- ── Ping/Pong 健康检测 ──

local function stopPingTimer()
  if pingTimer then
    pingTimer:stop()
    pingTimer = nil
  end
end

local function scheduleReconnect()
  if reconnectTimer then
    reconnectTimer:stop()
    reconnectTimer = nil
  end

  log.info("Reconnecting in " .. reconnectWait .. " seconds...")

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

local function sendPing()
  if not ws then
    return
  end

  local ok, err = pcall(function()
    ws:sendPing("")
  end)

  if not ok then
    log.warn("Ping send failed: " .. tostring(err))
    -- 发送失败，认为连接已死，触发重连
    stopPingTimer()
    pcall(function()
      ws:close()
    end)
    ws = nil
    scheduleReconnect()
  end
end

local function startPingTimer()
  stopPingTimer()
  lastPongTime = os.clock()

  pingTimer = Timer{
    interval = PING_INTERVAL,
    ontick = function()
      local now = os.clock()
      local elapsed = now - lastPongTime

      if elapsed >= PONG_TIMEOUT then
        log.warn("No PONG received for " .. elapsed .. "s, connection considered dead")
        -- 清理连接并重连
        stopPingTimer()
        pcall(function()
          ws:close()
        end)
        ws = nil
        scheduleReconnect()
        return
      end

      sendPing()
    end,
  }
  pingTimer:start()
end

-- ── 消息处理 ──
local function handleMessage(mt, data)
  -- OPEN 事件
  if mt == WebSocketMessageType.OPEN then
    log.info("Connected to MCP Server at " .. WS_URL)
    reconnectWait = MIN_RECONNECT_WAIT
    -- 启动 Ping/Pong 健康检测
    startPingTimer()
    -- 发送版本状态通知给 MCP Server
    notifyVersionStatus()
    return
  end

  -- PONG 事件：收到 pong，更新最后 pong 时间
  if mt == WebSocketMessageType.PONG then
    lastPongTime = os.clock()
    log.debug("PONG received, connection healthy")
    return
  end

  -- CLOSE 事件
  if mt == WebSocketMessageType.CLOSE then
    log.info("Disconnected from MCP Server")
    stopPingTimer()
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
    log.warn("Failed to parse JSON: " .. tostring(request))
    sendErrorResponse("unknown", "INVALID_JSON",
      "Failed to parse request JSON: " .. tostring(request), "transient", false)
    return
  end

  -- 提取 request_id 和 trace_id（用于链路追踪）
  local requestId = request.request_id
  local traceId = request.trace_id
  if traceId then
    log.debug("Processing request with trace_id: " .. traceId, traceId)
  end

  if not requestId then
    log.warn("Request missing request_id", traceId)
    sendErrorResponse("unknown", "INVALID_REQUEST",
      "Request missing request_id", "transient", false)
    return
  end

  -- 提取 command
  local command = request.command
  if not command then
    log.warn("Request missing command (id=" .. requestId .. ")", traceId)
    sendErrorResponse(requestId, "INVALID_REQUEST",
      "Request missing command", "transient", false)
    return
  end

  -- 通过 onDispatch 回调分发到 mcp-bridge 的工具处理器
  if not onDispatch then
    log.error("No dispatch handler registered (id=" .. requestId .. ")", traceId)
    sendErrorResponse(requestId, "NO_DISPATCHER",
      "Internal error: no dispatch handler registered", "permanent", false)
    return
  end

  log.info("Dispatching command: " .. command, traceId)
  local ok, status, result, error = pcall(onDispatch, command, request.params or {}, requestId, traceId)

  if not ok then
    -- onDispatch 本身抛出了异常
    log.error("Dispatch handler threw error for " .. command .. ": " .. tostring(status), traceId)
    sendErrorResponse(requestId, "DISPATCH_ERROR",
      "Dispatch error: " .. tostring(status), "permanent", false)
    return
  end

  -- 构造并发送响应
  local response = {
    request_id = requestId,
    trace_id = traceId,
    status = status,
  }
  if result then
    response.result = result
  end
  if error then
    response.error = error
  end

  log.info("Command " .. command .. " completed with status: " .. status, traceId)
  sendResponse(response)
end

-- ── 连接 ──
local function connect()
  if ws then
    log.warn("Already connected or connecting")
    return
  end

  log.info("Connecting to " .. WS_URL)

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
    log.error("Failed to create WebSocket: " .. tostring(conn))
    scheduleReconnect()
    return
  end

  ws = conn
  ws:connect()  -- 显式发起连接
  log.info("WebSocket client created, connecting...")
end

-- ── 断开 ──
local function disconnect()
  stopPingTimer()

  if reconnectTimer then
    reconnectTimer:stop()
    reconnectTimer = nil
  end

  if ws then
    pcall(function()
      ws:close()
    end)
    ws = nil
    log.info("WebSocket disconnected")
  end
end

-- ── 状态查询 ──
local function getStatus()
  if not ws then
    return "Disconnected"
  end

  -- 检查 pong 超时
  local now = os.clock()
  local elapsed = now - lastPongTime
  if elapsed >= PONG_TIMEOUT then
    return "Connection lost (no PONG for " .. string.format("%.1f", elapsed) .. "s)"
  end

  return "Connected to " .. WS_URL
end

-- ── 模块导出 ──
return {
  -- 连接管理
  connect = connect,
  disconnect = disconnect,
  getStatus = getStatus,

  -- 消息发送（给 mcp-bridge 等调用方用）
  sendResponse = sendResponse,
  sendErrorResponse = sendErrorResponse,

  -- 注册消息分发回调
  -- fn(command, params, requestId, traceId) → status, result?, error?
  setOnDispatch = function(fn) onDispatch = fn end,

  -- 设置版本状态信息（由 mcp-bridge 在 init 时传入）
  setVersionStatus = setVersionStatus,
}
