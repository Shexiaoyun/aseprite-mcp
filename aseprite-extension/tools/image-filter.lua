-- image_filter 命令处理器
-- 对当前 sprite/选区应用滤镜效果
-- 参数: params (table)
--   type: "blur" | "sharpen" | "brightness" | "hue" | "invert"
--   intensity?: number (用于 blur/sharpen，默认 1)
--   brightness?: number (用于 brightness，-100~100)
--   saturation?: number (用于 hue，-100~100)
--   hue?: number (用于 hue，-180~180)
-- 返回: 响应 table

local FILTER_TYPES = { "blur", "sharpen", "brightness", "hue", "invert" }

return function(params)
  local sprite = app.sprite
  if not sprite then
    return { status = "rejected", error = { code = "NO_SPRITE", message = "No active sprite", type = "permanent", retryable = false } }
  end

  local filterType = params.type
  if not filterType then
    return { status = "rejected", error = { code = "INVALID_PARAMS", message = "'type' is required: blur, sharpen, brightness, hue, invert", type = "permanent", retryable = false } }
  end

  -- 验证 filter type
  local valid = false
  for _, ft in ipairs(FILTER_TYPES) do
    if filterType == ft then valid = true; break end
  end
  if not valid then
    return { status = "rejected", error = { code = "INVALID_PARAMS", message = "Invalid filter type: " .. filterType, type = "permanent", retryable = false } }
  end

  local ok, err = pcall(function()
    app.transaction("MCP Image Filter", function()
      if filterType == "blur" then
        local matrix = nil
        local intensity = params.intensity or 1
        if intensity <= 1 then
          -- 3x3 标准模糊
          matrix = ConvolutionMatrix{ width = 3, height = 3, data = { 1, 2, 1, 2, 4, 2, 1, 2, 1 }, divisor = 16 }
        else
          -- 5x5 强模糊
          matrix = ConvolutionMatrix{ width = 5, height = 5, data = { 1, 2, 3, 2, 1, 2, 4, 6, 4, 2, 3, 6, 9, 6, 3, 2, 4, 6, 4, 2, 1, 2, 3, 2, 1 }, divisor = 81 }
        end
        app.command.ConvolutionMatrix{ matrix = matrix }
      elseif filterType == "sharpen" then
        local matrix = ConvolutionMatrix{ width = 3, height = 3, data = { 0, -1, 0, -1, 5, -1, 0, -1, 0 }, divisor = 1 }
        app.command.ConvolutionMatrix{ matrix = matrix }
      elseif filterType == "brightness" then
        app.command.BrightnessContrast{ brightness = params.brightness or 0, contrast = params.contrast or 0 }
      elseif filterType == "hue" then
        app.command.HueSaturation{ hue = params.hue or 0, saturation = params.saturation or 0, lightness = params.lightness or 0 }
      elseif filterType == "invert" then
        app.command.InvertColor()
      end
    end)
    app.refresh()
  end)

  if not ok then
    return { status = "failed", error = { code = "FILTER_FAILED", message = tostring(err), type = "permanent", retryable = false } }
  end

  return { status = "completed", result = { success = true, data = { type = filterType } } }
end
