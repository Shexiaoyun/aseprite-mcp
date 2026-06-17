-- replace_color 命令处理器
-- 替换 sprite 中的指定颜色为另一种颜色
-- 参数: params (table) — { from: {r,g,b}, to: {r,g,b}, tolerance?: number }
-- 返回: 响应 table

return function(params)
  local sprite = app.sprite
  if not sprite then
    return { status = "rejected", error = { code = "NO_SPRITE", message = "No active sprite", type = "permanent", retryable = false } }
  end

  if not params.from or not params.to then
    return { status = "rejected", error = { code = "INVALID_PARAMS", message = "'from' and 'to' color objects are required", type = "permanent", retryable = false } }
  end

  local fromColor = Color{ r = params.from.r, g = params.from.g, b = params.from.b }
  local toColor = Color{ r = params.to.r, g = params.to.g, b = params.to.b }

  local ok, err = pcall(function()
    app.transaction("MCP Replace Color", function()
      app.command.ReplaceColor{ fromColor = fromColor, toColor = toColor }
    end)
    app.refresh()
  end)

  if not ok then
    return { status = "failed", error = { code = "REPLACE_COLOR_FAILED", message = tostring(err), type = "permanent", retryable = false } }
  end

  return {
    status = "completed",
    result = {
      success = true,
      data = {
        from = { r = params.from.r, g = params.from.g, b = params.from.b },
        to = { r = params.to.r, g = params.to.g, b = params.to.b },
      }
    }
  }
end
