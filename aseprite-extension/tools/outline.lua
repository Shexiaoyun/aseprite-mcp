-- outline 命令处理器
-- 对当前选区应用描边效果
-- 参数: params (table) — 详见 api/command/Outline.md
--   color?: {r,g,b,a} — 描边颜色
--   bgColor?: {r,g,b,a} — 背景颜色
--   place?: "inside" | "outside" — 描边位置（默认 'inside'）
--   matrix?: "circle" | "square" | "horizontal" | "vertical" — 描边矩阵形状（默认 'circle'）
--   tiledMode?: "none" | "x" | "y" | "both" — 平铺模式（默认 'none'）
-- 返回: 响应 table

local VALID_PLACES = { "inside", "outside" }
local VALID_MATRICES = { "circle", "square", "horizontal", "vertical" }
local VALID_TILED_MODES = { "none", "x", "y", "both" }

return function(params)
  local sprite = app.sprite
  if not sprite then
    return { status = "rejected", error = { code = "NO_SPRITE", message = "No active sprite", type = "permanent", retryable = false } }
  end

  -- 构建 Outline 参数
  local args = { ui = false }

  -- place: 描边方向（inside / outside）
  if params.place then
    local valid = false
    for _, v in ipairs(VALID_PLACES) do
      if params.place == v then valid = true; break end
    end
    if not valid then
      return { status = "rejected", error = { code = "INVALID_PARAMS", message = "'place' must be 'inside' or 'outside'", type = "permanent", retryable = false } }
    end
    args.place = params.place
  end

  -- matrix: 矩阵形状
  if params.matrix then
    local valid = false
    for _, v in ipairs(VALID_MATRICES) do
      if params.matrix == v then valid = true; break end
    end
    if not valid then
      return { status = "rejected", error = { code = "INVALID_PARAMS", message = "'matrix' must be 'circle', 'square', 'horizontal', or 'vertical'", type = "permanent", retryable = false } }
    end
    args.matrix = params.matrix
  end

  -- color: 描边颜色
  if params.color then
    args.color = Color{ r = params.color.r, g = params.color.g, b = params.color.b, a = params.color.a or 255 }
  end

  -- bgColor: 背景颜色
  if params.bgColor then
    args.bgColor = Color{ r = params.bgColor.r, g = params.bgColor.g, b = params.bgColor.b, a = params.bgColor.a or 255 }
  end

  -- tiledMode: 平铺模式
  if params.tiledMode then
    local valid = false
    for _, v in ipairs(VALID_TILED_MODES) do
      if params.tiledMode == v then valid = true; break end
    end
    if not valid then
      return { status = "rejected", error = { code = "INVALID_PARAMS", message = "'tiledMode' must be 'none', 'x', 'y', or 'both'", type = "permanent", retryable = false } }
    end
    args.tiledMode = params.tiledMode
  end

  local ok, err = pcall(function()
    app.transaction("MCP Outline", function()
      app.command.Outline(args)
    end)
    app.refresh()
  end)

  if not ok then
    return { status = "failed", error = { code = "OUTLINE_FAILED", message = tostring(err), type = "permanent", retryable = false } }
  end

  return {
    status = "completed",
    result = {
      success = true,
      data = {
        place = args.place or "default",
        matrix = args.matrix or "default",
      }
    }
  }
end
