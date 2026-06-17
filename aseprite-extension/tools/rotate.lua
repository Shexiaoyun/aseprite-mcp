-- rotate 命令处理器
-- 旋转当前 sprite 或选区
-- 参数: { angle: number, target?: "default" | "mask" }
-- 返回: 响应 table
--
-- ⚠️ Aseprite API: Rotate{ target="mask" } 仅能在交互式 UI 模式下工作
--    脚本中调用 target="mask" 后必须调用 app.command.Cancel() 应用变换
--    详见: https://github.com/aseprite/api/blob/main/api/command/Rotate.md

return function(params)
  local sprite = app.sprite
  if not sprite then
    return { status = "rejected", error = { code = "NO_SPRITE", message = "No active sprite", type = "permanent", retryable = false } }
  end

  local angle = params.angle
  if angle == nil then
    return { status = "rejected", error = { code = "INVALID_PARAMS", message = "'angle' is required (number)", type = "permanent", retryable = false } }
  end
  if type(angle) ~= "number" then
    return { status = "rejected", error = { code = "INVALID_PARAMS", message = "'angle' must be a number", type = "permanent", retryable = false } }
  end

  local target = params.target
  if target ~= nil and target ~= "default" and target ~= "mask" then
    return { status = "rejected", error = { code = "INVALID_PARAMS", message = "'target' must be 'default' or 'mask'", type = "permanent", retryable = false } }
  end

  local args = {
    angle = tostring(angle),  -- Aseprite API 要求 angle 为字符串
  }

  if target == nil or target == "mask" then
    args.target = "mask"
    -- mask 模式需要保留 ui=true（默认值），否则 Aseprite 崩溃
  else  -- target == "default"
    args.ui = false
    args.target = "default"
  end

  local ok, err = pcall(function()
    app.transaction("MCP Rotate", function()
      app.command.Rotate(args)
      if target == "mask" then
        app.command.Cancel()  -- 应用 mask 变换
      end
    end)
    app.refresh()
  end)

  if not ok then
    return { status = "failed", error = { code = "ROTATE_FAILED", message = tostring(err), type = "permanent", retryable = false } }
  end

  return { status = "completed", result = { success = true, data = { angle = angle, target = args.target } } }
end
