-- create_sprite 命令处理器
-- 在 Aseprite 中创建新的 sprite
-- 参数: params (table) — { width, height, colorMode? }
-- 返回: 响应 table（不含 request_id，由网关包装）

-- 支持的色彩模式映射
local COLOR_MODES = {
  RGB = ColorMode.RGB,
  INDEXED = ColorMode.INDEXED,
  GRAYSCALE = ColorMode.GRAYSCALE,
}

return function(params)
  local width = params.width
  local height = params.height
  local modeName = params.colorMode or "RGB"

  -- 参数校验
  if not width or type(width) ~= "number" or width < 1 or width > 8192 then
    return {
      status = "rejected",
      error = {
        code = "INVALID_PARAMS",
        message = "Invalid width: must be an integer between 1 and 8192",
        type = "permanent",
        retryable = false
      }
    }
  end

  if not height or type(height) ~= "number" or height < 1 or height > 8192 then
    return {
      status = "rejected",
      error = {
        code = "INVALID_PARAMS",
        message = "Invalid height: must be an integer between 1 and 8192",
        type = "permanent",
        retryable = false
      }
    }
  end

  local colorMode = COLOR_MODES[modeName]
  if not colorMode then
    return {
      status = "rejected",
      error = {
        code = "INVALID_PARAMS",
        message = "Invalid colorMode: must be one of RGB, INDEXED, GRAYSCALE",
        type = "permanent",
        retryable = false
      }
    }
  end

  -- 执行创建（用 pcall 捕获 Aseprite API 级错误）
  -- 如果提供了 name，使用静默模式（ui=false）直接创建
  -- 如果未提供 name，使用默认模式（ui=true）等待用户确认
  local useSilentMode = params.name and params.name ~= ""
  local ok, err = pcall(function()
    if useSilentMode then
      -- 静默创建：不弹出对话框
      app.command.NewFile{
        ui = false,
        width = math.floor(width),
        height = math.floor(height),
        colorMode = colorMode,
      }
      -- 设置文件名
      local sprite = app.sprite
      if sprite then
        sprite.filename = params.name
      end
    else
      -- 用户确认创建：弹出 Aseprite 的 New File 对话框
      app.command.NewFile{
        width = math.floor(width),
        height = math.floor(height),
        colorMode = colorMode,
      }
    end
  end)

  if not ok then
    return {
      status = "failed",
      error = {
        code = "CREATE_SPRITE_ERROR",
        message = tostring(err),
        type = "permanent",
        retryable = false
      }
    }
  end

  -- 获取新创建的 sprite 信息
  local newSprite = app.sprite
  if not newSprite then
    return {
      status = "failed",
      error = {
        code = "CREATE_SPRITE_ERROR",
        message = "Sprite was not created successfully",
        type = "permanent",
        retryable = false
      }
    }
  end

  -- 强制刷新 UI，确保新 sprite 立即显示
  app.refresh()

  return {
    status = "completed",
    result = {
      success = true,
      data = {
        width = newSprite.width,
        height = newSprite.height,
        colorMode = modeName,
        filename = newSprite.filename,
        silentMode = useSilentMode,
      }
    }
  }
end
