-- fill_area 命令处理器
-- 用前景色填充当前选区（比 paint_bucket 快，适用于大面积填色）
-- 参数: params (table) — { color?: {r,g,b,a} }
-- 返回: 响应 table

return function(params)
  local sprite = app.sprite
  if not sprite then
    return { status = "rejected", error = { code = "NO_SPRITE", message = "No active sprite", type = "permanent", retryable = false } }
  end

  -- 可选：临时设置前景色
  if params.color then
    app.fgColor = Color{ r = params.color.r, g = params.color.g, b = params.color.b, a = params.color.a or 255 }
  end

  local ok, err = pcall(function()
    app.transaction("MCP Fill Area", function()
      app.command.Fill()
    end)
    app.refresh()
  end)

  if not ok then
    return { status = "failed", error = { code = "FILL_FAILED", message = tostring(err), type = "permanent", retryable = false } }
  end

  return { status = "completed", result = { success = true } }
end
