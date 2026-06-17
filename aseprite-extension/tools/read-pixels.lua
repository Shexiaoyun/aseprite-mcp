-- read_pixels 命令处理器
-- 读取当前 sprite 的像素数据
-- 参数: params (table)
--   region?: { x, y, width, height } — 读取区域（可选，缺省读取整个画布）
--   sampling?: 1 | 2 | 4 — 取样间隔（可选，默认 4，1=逐像素）
--   format?: "rgba" | "hex" — 颜色格式（可选，默认 "rgba"）
--   rle?: boolean — 是否启用 RLE 压缩（可选，默认 true）
-- 返回: 响应 table — { width, height, sampling, region, format, rows }
--
-- 相关 API: api/image.md → Image:pixels()
--          api/pixelcolor.md → app.pixelColor.rgba(), rgbaR/G/B/A()

-- 格式化颜色为字符串
local function formatColor(pixelVal, format, palette, colorMode)
  if colorMode == "INDEXED" and palette then
    -- 索引色模式：像素值是调色板索引
    local color = palette:getColor(pixelVal)
    if format == "hex" then
      return string.format("#%02X%02X%02X%02X", color.red, color.green, color.blue, color.alpha)
    else
      return string.format("rgba(%d,%d,%d,%d)", color.red, color.green, color.blue, color.alpha)
    end
  else
    -- RGB 或 GRAYSCALE：直接提取 RGBA 分量
    local r = app.pixelColor.rgbaR(pixelVal)
    local g = app.pixelColor.rgbaG(pixelVal)
    local b = app.pixelColor.rgbaB(pixelVal)
    local a = app.pixelColor.rgbaA(pixelVal)
    if format == "hex" then
      return string.format("#%02X%02X%02X%02X", r, g, b, a)
    else
      return string.format("rgba(%d,%d,%d,%d)", r, g, b, a)
    end
  end
end

-- 对一行像素进行 RLE 压缩
local function rleEncode(pixels)
  if #pixels == 0 then return {} end
  local packed = {}
  local lastColor = pixels[1]
  local count = 1
  for i = 2, #pixels do
    if pixels[i] == lastColor then
      count = count + 1
    else
      table.insert(packed, { count = count, color = lastColor })
      lastColor = pixels[i]
      count = 1
    end
  end
  table.insert(packed, { count = count, color = lastColor })
  return packed
end

return function(params)
  local sprite = app.sprite
  if not sprite then
    return { status = "rejected", error = { code = "NO_SPRITE", message = "No active sprite", type = "permanent", retryable = false } }
  end

  local image = app.image
  if not image then
    return { status = "rejected", error = { code = "NO_IMAGE", message = "No active image/cel", type = "permanent", retryable = false } }
  end

  -- 参数解析
  local sampling = params.sampling or 4
  if sampling < 1 then sampling = 1 end
  if sampling > 16 then sampling = 16 end

  local format = params.format or "rgba"
  local useRle = params.rle ~= false  -- 默认启用 RLE

  -- 确定读取区域
  local region = params.region
  local rx, ry, rw, rh
  if region and region.x ~= nil and region.y ~= nil and region.width ~= nil and region.height ~= nil then
    rx = math.max(0, math.floor(region.x))
    ry = math.max(0, math.floor(region.y))
    rw = math.min(sprite.width - rx, math.floor(region.width))
    rh = math.min(sprite.height - ry, math.floor(region.height))
  else
    rx, ry, rw, rh = 0, 0, sprite.width, sprite.height
  end

  if rw <= 0 or rh <= 0 then
    return { status = "rejected", error = { code = "INVALID_PARAMS", message = "Invalid region", type = "permanent", retryable = false } }
  end

  -- 获取调色板（用于索引色模式）
  local palette = nil
  local colorMode = sprite.colorMode
  if colorMode == ColorMode.INDEXED and sprite.palettes and #sprite.palettes > 0 then
    palette = sprite.palettes[1]
  end

  -- 读取像素
  local colorModeName = "RGB"
  if colorMode == ColorMode.INDEXED then colorModeName = "INDEXED"
  elseif colorMode == ColorMode.GRAY then colorModeName = "GRAYSCALE"
  elseif colorMode == ColorMode.TILEMAP then colorModeName = "TILEMAP"
  end

  local rows = {}
  local rect = Rectangle(rx, ry, rw, rh)
  local it = image:pixels(rect)

  local rowBuffer = {}
  local lastY = nil

  for px in it do
    if lastY == nil or px.y ~= lastY then
      -- 新行开始，刷新上一行的数据
      if lastY ~= nil then
        local rowData
        if useRle then
          rowData = { row = lastY, rle = true, packed = rleEncode(rowBuffer) }
        else
          rowData = { row = lastY, pixels = rowBuffer }
        end
        table.insert(rows, rowData)
      end
      rowBuffer = {}
      lastY = px.y
    end

    -- 取样：根据 sampling 决定是否保留此像素
    if (px.x - rx) % sampling == 0 and (px.y - ry) % sampling == 0 then
      local colorStr = formatColor(px(), format, palette, colorMode)
      table.insert(rowBuffer, colorStr)
    end
  end

  -- 刷新最后一行
  if lastY ~= nil then
    local rowData
    if useRle then
      rowData = { row = lastY, rle = true, packed = rleEncode(rowBuffer) }
    else
      rowData = { row = lastY, pixels = rowBuffer }
    end
    table.insert(rows, rowData)
  end

  return {
    status = "completed",
    result = {
      success = true,
      data = {
        width = sprite.width,
        height = sprite.height,
        colorMode = colorModeName,
        sampling = sampling,
        format = format,
        region = { x = rx, y = ry, width = rw, height = rh },
        rle = useRle,
        rows = rows,
      }
    }
  }
end
