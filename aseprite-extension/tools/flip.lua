-- flip 命令处理器
-- 翻转/镜像当前 sprite 或选区
-- 参数: params (table) — { direction: "horizontal" | "vertical" }
-- 返回: 响应 table

return function(params)
  local sprite = app.sprite
  if not sprite then
    return { status = "rejected", error = { code = "NO_SPRITE", message = "No active sprite", type = "permanent", retryable = false } }
  end

  local direction = params.direction
  if direction ~= "horizontal" and direction ~= "vertical" then
    return { status = "rejected", error = { code = "INVALID_PARAMS", message = "'direction' must be 'horizontal' or 'vertical'", type = "permanent", retryable = false } }
  end

  local ok, err = pcall(function()
    app.transaction("MCP Flip", function()
      if direction == "horizontal" then
        app.command.Flip{ horizontal = true }
      else
        app.command.Flip{ vertical = true }
      end
    end)
    app.refresh()
  end)

  if not ok then
    return { status = "failed", error = { code = "FLIP_FAILED", message = tostring(err), type = "permanent", retryable = false } }
  end

  return { status = "completed", result = { success = true, data = { direction = direction } } }
end
