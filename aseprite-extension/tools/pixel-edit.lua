-- pixel_edit 命令处理器
-- 直接像素操作，绕过 app.useTool() 事件模拟链
-- 参数: params (table) — { operations: [{ op: "set" | "clear", x, y, color? }] }
-- 返回: 响应 table

local log = require("utils/log").new("PixelEdit")

return function(params)
  local sprite = app.sprite
  if not sprite then
    return { status = "rejected", error = { code = "NO_SPRITE", message = "No active sprite", type = "permanent", retryable = false } }
  end

  local image = app.image
  if not image then
    return { status = "rejected", error = { code = "NO_IMAGE", message = "No active image/cel", type = "permanent", retryable = false } }
  end

  local ops = params.operations
  if not ops then
    return { status = "rejected", error = { code = "INVALID_PARAMS", message = "'operations' must be a non-empty array of {op, x, y, color?}", type = "permanent", retryable = false } }
  end

  local ok, err = pcall(function()
    app.transaction("MCP Pixel Edit", function()
      for _, op in ipairs(ops) do
        local x, y = math.floor(op.x), math.floor(op.y)
        if op.op == "set" and op.color then
          local c = app.pixelColor.rgba(op.color.r, op.color.g, op.color.b, op.color.a or 255)
          image:drawPixel(x, y, c)
        elseif op.op == "clear" then
          image:drawPixel(x, y, 0)  -- 透明
        end
      end
    end)
    app.refresh()
  end)

  if not ok then
    return { status = "failed", error = { code = "PIXEL_EDIT_ERROR", message = tostring(err), type = "permanent", retryable = false } }
  end

  return { status = "completed", result = { success = true, data = { operationCount = #ops } } }
end
