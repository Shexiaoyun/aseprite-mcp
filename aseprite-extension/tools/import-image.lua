-- import_image 命令处理器
-- 从本地文件路径导入图片到 Aseprite 作为新 sprite
-- 使用 app.open() API，支持更多格式自动推导
-- 参数: params (table) — { path: string }
--   path: string (必填) — 本地图片文件路径（URL 下载在 TS 侧完成）
-- 返回: 响应 table（不含 request_id，由网关包装）
--
-- 与 open_file 的区别:
--   open_file 使用 Sprite{ fromFile } — 不影响已保存状态，纯内存操作
--   import_image 使用 app.open() — 添加到最近文件列表，支持更多格式
--   TS 侧会处理 URL 下载，传入的 path 始终是本地文件路径
--
-- 相关 API: https://github.com/aseprite/api/blob/main/api/app.md#appopen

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
        retryable = false,
      },
    }
  end

  -- 检查文件是否存在
  local fileOk, fileExists = pcall(function()
    return app.fs.isFile(path)
  end)
  if fileOk and not fileExists then
    return {
      status = "rejected",
      error = {
        code = "FILE_NOT_FOUND",
        message = "File not found: " .. path,
        type = "permanent",
        retryable = false,
      },
    }
  end

  -- 使用 app.open(path) 打开文件
  -- 返回新创建的 sprite 对象
  local ok, sprite = pcall(function()
    return app.open(path)
  end)

  if not ok then
    return {
      status = "failed",
      error = {
        code = "OPEN_FAILED",
        message = "Failed to open file: " .. tostring(sprite),
        type = "permanent",
        retryable = false,
      },
    }
  end

  -- app.open 可能返回 nil（格式不支持）
  if not sprite then
    return {
      status = "failed",
      error = {
        code = "UNSUPPORTED_FORMAT",
        message = "File format not supported or file is corrupt: " .. path,
        type = "permanent",
        retryable = false,
      },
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
      },
    },
  }
end
