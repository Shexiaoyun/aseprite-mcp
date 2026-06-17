-- get_sprite_info 命令处理器
-- 返回当前 sprite 的基本信息，用于 MCP resources/list
-- 参数: params (table) — 可选，可指定要查询的信息类型
-- 返回: 响应 table（不含 request_id，由网关包装）

-- 将 Layer 对象序列化为可传输的 table
local function serializeLayer(layer)
  return {
    name = layer.name,
    opacity = layer.opacity,
    blendMode = layer.blendMode,
    isVisible = layer.isVisible,
    isEditable = layer.isEditable,
    isImage = layer.isImage,
    isGroup = layer.isGroup,
    isBackground = layer.isBackground,
    isContinuous = layer.isContinuous,
    isCollapsed = layer.isCollapsed,
    isTransparent = layer.isTransparent,
    color = layer.color,
    data = layer.data,
    parent = layer.parent and layer.parent.name or nil,
  }
end

-- 将 Palette 对象序列化为可传输的 table
local function serializePalette(palette)
  local colors = {}
  for i = 0, #palette - 1 do
    local color = palette:getColor(i)
    table.insert(colors, {
      index = i,
      r = color.red,
      g = color.green,
      b = color.blue,
      a = color.alpha,
    })
  end
  return {
    count = #palette,
    colors = colors,
  }
end

return function(params)
  local sprite = app.sprite

  -- 无 sprite 时返回空结果
  if not sprite then
    return {
      status = "completed",
      result = {
        success = true,
        data = {
          hasSprite = false,
          info = nil,
          layers = {},
          palette = nil,
        }
      }
    }
  end

  -- 收集 sprite 基本信息
  local info = {
    filename = sprite.filename,
    width = sprite.width,
    height = sprite.height,
    colorMode = sprite.colorMode,
    pixelRatio = { w = sprite.pixelRatio.width, h = sprite.pixelRatio.height },
    frameCount = #sprite.frames,
    layerCount = #sprite.layers,
    currentFrame = app.frame and app.frame.frameNumber or 1,
    currentLayer = app.layer and app.layer.name or nil,
  }

  -- 收集图层信息
  local layers = {}
  for _, layer in ipairs(sprite.layers) do
    table.insert(layers, serializeLayer(layer))
  end

  -- 收集调色板信息
  local palette = nil
  if sprite.palettes and #sprite.palettes > 0 then
    palette = serializePalette(sprite.palettes[1])
  end

  return {
    status = "completed",
    result = {
      success = true,
      data = {
        hasSprite = true,
        info = info,
        layers = layers,
        palette = palette,
      }
    }
  }
end
