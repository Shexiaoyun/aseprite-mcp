-- selection 命令处理器
-- 执行选区操作（全选、反选、取消选择、边界、扩展、收缩）
-- 参数: params (table) — { action: "all" | "invert" | "deselect" | "border" | "expand" | "contract", quantity?: number }
-- 返回: 响应 table

local ACTIONS = { "all", "invert", "deselect", "border", "expand", "contract" }

return function(params)
  local sprite = app.sprite
  if not sprite then
    return { status = "rejected", error = { code = "NO_SPRITE", message = "No active sprite", type = "permanent", retryable = false } }
  end

  local action = params.action
  if not action then
    return { status = "rejected", error = { code = "INVALID_PARAMS", message = "'action' is required", type = "permanent", retryable = false } }
  end

  -- 验证 action
  local valid = false
  for _, a in ipairs(ACTIONS) do
    if action == a then valid = true; break end
  end
  if not valid then
    return { status = "rejected", error = { code = "INVALID_PARAMS", message = "Invalid action: " .. action, type = "permanent", retryable = false } }
  end

  local ok, err = pcall(function()
    -- 🔧 v0.4 修复: Aseprite 的选择区命令(MaskAll/ModifySelection 等)执行后
    -- 需要 app.command.Cancel() 来提交操作,等效于按 Esc 键确认选择区变化。
    app.transaction("MCP Selection", function()
      if action == "all" then
        app.command.MaskAll()
      elseif action == "invert" then
        app.command.InvertMask()
      elseif action == "deselect" then
        app.command.DeselectMask()
      elseif action == "border" then
        app.command.ModifySelection{ modifier = "border", quantity = params.quantity or 1 }
      elseif action == "expand" then
        app.command.ModifySelection{ modifier = "expand", quantity = params.quantity or 1 }
      elseif action == "contract" then
        app.command.ModifySelection{ modifier = "contract", quantity = params.quantity or 1 }
      end
    end)
    -- 提交选区变化: Cancel() 在 transaction 之外调用
    app.command.Cancel()
    app.refresh()
  end)

  if not ok then
    return { status = "failed", error = { code = "SELECTION_FAILED", message = tostring(err), type = "permanent", retryable = false } }
  end

  return { status = "completed", result = { success = true, data = { action = action } } }
end
