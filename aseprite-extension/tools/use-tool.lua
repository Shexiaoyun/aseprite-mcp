-- use_tool 命令处理器
-- 参数: params (table) — 由 JSON 解码的 UseToolParams
-- 返回: 响应 table（不含 request_id，由网关包装）

-- ── 工具白名单（与 TS 端 tools-proto.ts 中的 SUPPORTED_TOOLS 保持一致）──
-- 来源: api/app.md
-- 同步日期: 2025-01
local SUPPORTED_TOOLS = {
  -- 绘图工具
  "pencil",
  "eraser",
  "paint_bucket",
  "line",
  "rectangle",
  "filled_rectangle",
  "ellipse",
  "filled_ellipse",
  "contour",
  "polygon",
  "blur",
  "jumble",
  "spray",
  -- 选择工具
  "rectangular_marquee",
  "elliptical_marquee",
  "lasso",
  "polygonal_lasso",
  "magic_wand",
  -- 辅助工具
  "eyedropper",
  "zoom",
  "hand",
  "move",
  "slice",
  "gradient",
  "curve",
}

-- 检查工具 ID 是否在白名单中
local function isValidTool(tool)
  if not tool then
    return true  -- nil 表示使用当前工具，有效
  end
  for _, validTool in ipairs(SUPPORTED_TOOLS) do
    if tool == validTool then
      return true
    end
  end
  return false
end

return function(params)
  -- 前置检查: 工具白名单
  if not isValidTool(params.tool) then
    return {
      status = "rejected",
      error = {
        code = "INVALID_TOOL",
        message = "Unsupported tool: '" .. tostring(params.tool) .. "'. " ..
                  "Supported tools: " .. table.concat(SUPPORTED_TOOLS, ", "),
        type = "permanent",
        retryable = false
      }
    }
  end

  -- 前置检查: sprite 是否存在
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
  -- 使用 app.transaction() 包裹，让所有绘制操作合并为一个 undo 步骤
  local ok, err = pcall(function()
    app.transaction("AI Draw", function()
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
    -- 强制刷新 UI，确保绘制结果立即显示
    -- 参考: https://github.com/aseprite/api/blob/main/api/app.md#apprefresh
    app.refresh()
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
