-- open_file 命令处理器
-- 在 Aseprite 中打开外部图片文件，创建为新 sprite
-- 参数: params (table) — { path: string }
--   path: string (必填) — 图片文件路径，支持 PNG/JPG/GIF 等 Aseprite 支持的格式
-- 返回: 响应 table（不含 request_id，由网关包装）
-- 
-- 使用 Sprite{ fromFile } 打开，不会影响已保存状态
-- 打开后新 sprite 成为活动 sprite，可通过 focus_sprite 切换

-- ── app.fs 检查文件是否存在 ──
local function fileExists(path)
  -- app.fs.isFile 在 Aseprite Lua API 中可用（app_fs.md）
  local ok, result = pcall(function()
    return app.fs.isFile(path)
  end)
  if not ok then
    -- 如果 isFile 不可用（旧版本），尝试直接打开
    return true -- 让 Sprite{ fromFile } 去判断
  end
  return result
end

return function(params)
  local path = params.path

  -- 参数校验
  if not path or type(path) ~= "string" or path == "" then
    return {
      status = "rejected",
      error = {
        code = "INVALID_PARAMS",
        message = "'path' is required and must be a non-empty string",
        type = "permanent",
        retryable = false
      }
    }
  end

  -- 检查文件是否存在（Windows 路径兼容）
  -- app.fs.isFile 接受正斜杠和反斜杠
  if not fileExists(path) then
    return {
      status = "rejected",
      error = {
        code = "FILE_NOT_FOUND",
        message = "File not found: " .. path,
        type = "permanent",
        retryable = false
      }
    }
  end

  -- 使用 Sprite{ fromFile } 打开图片
  -- 这会根据文件格式自动推導（PNG/JPG/GIF 等）
  local ok, sprite = pcall(function()
    return Sprite{ fromFile = path }
  end)

  if not ok then
    return {
      status = "failed",
      error = {
        code = "OPEN_FAILED",
        message = "Failed to open file: " .. tostring(sprite),
        type = "permanent",
        retryable = false
      }
    }
  end

  -- Sprite{ fromFile } 返回的是新创建的 sprite 对象
  -- 也可能在某些格式下返回 nil
  if not sprite then
    return {
      status = "failed",
      error = {
        code = "OPEN_FAILED",
        message = "File format not supported or file is corrupt: " .. path,
        type = "permanent",
        retryable = false
      }
    }
  end

  -- 强制刷新 UI
  app.refresh()

  -- 色彩模式枚举值转字符串
  local colorModeStr = "RGB"
  if sprite.colorMode == ColorMode.INDEXED then
    colorModeStr = "INDEXED"
  elseif sprite.colorMode == ColorMode.GRAYSCALE then
    colorModeStr = "GRAYSCALE"
  end

  return {
    status = "completed",
    result = {
      success = true,
      data = {
        sprite_id = sprite.id,
        filename = sprite.filename or path,
        width = sprite.width,
        height = sprite.height,
        colorMode = colorModeStr,
      }
    }
  }
end
