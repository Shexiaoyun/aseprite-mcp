-- use_tool 命令处理器
-- 参数: params (table) — 由 JSON 解码的 UseToolParams
-- 返回: 响应 table（不含 request_id，由网关包装）

return function(params)
  -- 前置检查
  local sprite = app.sprite
  if not sprite then
    return {
      status = "rejected",
      error = {
        code = "NO_SPRITE",
        message = "No active sprite. Open or create a sprite first.",
        type = "permanent",
        retryable = false
      }
    }
  end

  -- 构造 Color 对象
  local color = nil
  if params.color then
    color = Color{
      r = params.color.r,
      g = params.color.g,
      b = params.color.b,
      a = (params.color.a or 255)
    }
  end

  local bgColor = nil
  if params.bgColor then
    bgColor = Color{
      r = params.bgColor.r,
      g = params.bgColor.g,
      b = params.bgColor.b,
      a = (params.bgColor.a or 255)
    }
  end

  -- 构造 Point 数组
  local points = {}
  for _, pt in ipairs(params.points) do
    table.insert(points, Point(pt.x, pt.y))
  end

  -- 执行绘图（用 pcall 捕获 Aseprite API 级错误）
  local ok, err = pcall(function()
    app.useTool{
      tool       = params.tool,
      color      = color,
      bgColor    = bgColor,
      points     = points,
      brush      = params.brush,
      opacity    = params.opacity,
      tolerance  = params.tolerance,
      contiguous = params.contiguous,
      ink        = params.ink,
    }
  end)

  if not ok then
    -- Aseprite API 层错误（如无效 tool ID、内部异常）
    -- 注意：这里返回的 table 会被 mcp-bridge.lua 网关包装 request_id 后
    --       通过 ws:sendText(json.encode(...)) 发回 TS ws-bridge.ts
    return {
      status = "failed",
      error = {
        code = "TOOL_EXECUTION_ERROR",
        message = tostring(err),
        type = "permanent",
        retryable = false
      }
    }
  end

  -- 返回值同样由网关包装 request_id 后发送回 MCP Server
  return { status = "completed", result = { success = true } }
end
