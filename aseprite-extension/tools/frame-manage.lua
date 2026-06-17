-- frame_manage 命令处理器
-- 帧管理操作（新建、删除、跳转、反转）
-- 参数: params (table) — { action: "new" | "remove" | "goto_next" | "goto_prev" | "goto_first" | "goto_last" | "reverse" }
-- 返回: 响应 table

local ACTIONS = { "new", "remove", "goto_next", "goto_prev", "goto_first", "goto_last", "reverse" }

return function(params)
  local sprite = app.sprite
  if not sprite then
    return { status = "rejected", error = { code = "NO_SPRITE", message = "No active sprite", type = "permanent", retryable = false } }
  end

  local action = params.action
  if not action then
    return { status = "rejected", error = { code = "INVALID_PARAMS", message = "'action' is required: new, remove, goto_next, goto_prev, goto_first, goto_last, reverse", type = "permanent", retryable = false } }
  end

  local valid = false
  for _, a in ipairs(ACTIONS) do
    if action == a then valid = true; break end
  end
  if not valid then
    return { status = "rejected", error = { code = "INVALID_PARAMS", message = "Invalid action: " .. action, type = "permanent", retryable = false } }
  end

  local ok, err = pcall(function()
    app.transaction("MCP Frame Manage", function()
      if action == "new" then
        app.command.NewFrame()
      elseif action == "remove" then
        app.command.RemoveFrame()
      elseif action == "goto_next" then
        app.command.GotoNextFrame()
      elseif action == "goto_prev" then
        app.command.GotoPreviousFrame()
      elseif action == "goto_first" then
        -- 跳转到第一帧
        if app.frame and #sprite.frames > 0 then
          app.frame = sprite.frames[1]
        end
      elseif action == "goto_last" then
        -- 跳转到最后一帧
        if #sprite.frames > 0 then
          app.frame = sprite.frames[#sprite.frames]
        end
      elseif action == "reverse" then
        local frames = sprite.frames
        local reversed = {}
        for i = #frames, 1, -1 do
          table.insert(reversed, frames[i])
        end
        -- 使用 ReverseFrames 命令反转帧顺序
        app.command.ReverseFrames()
      end
    end)
    app.refresh()
  end)

  if not ok then
    return { status = "failed", error = { code = "FRAME_MANAGE_FAILED", message = tostring(err), type = "permanent", retryable = false } }
  end

  -- 返回当前帧信息
  local currentFrame = app.frame
  local frameInfo = nil
  if currentFrame then
    frameInfo = { frameNumber = currentFrame.frameNumber, frameCount = #sprite.frames }
  end

  return { status = "completed", result = { success = true, data = { action = action, frame = frameInfo } } }
end
