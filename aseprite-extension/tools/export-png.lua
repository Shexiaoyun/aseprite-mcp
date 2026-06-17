-- export_png 命令处理器
-- 将当前 sprite 导出为 PNG 文件
-- 参数: params (table) — { path?: string }
--    path: 可选，指定保存路径。不指定则写入系统临时目录
-- 返回: 响应 table — { path, width, height, uri }
--
-- 相关 API: api/sprite.md → Sprite:saveCopyAs()
--          api/app_fs.md → app.fs.tempPath, app.fs.joinPath()

return function(params)
  local sprite = app.sprite
  if not sprite then
    return { status = "rejected", error = { code = "NO_SPRITE", message = "No active sprite", type = "permanent", retryable = false } }
  end

  -- 确定保存路径
  local savePath = params.path
  if not savePath or savePath == "" then
    -- 使用 sprite 名称 + 时间戳 生成临时文件名
    local baseName = (sprite.filename and #sprite.filename > 0) and sprite.filename or "untitled"
    -- 提取文件名（不含路径和后缀）
    local nameOnly = baseName:match("([^/\\]+)%.%w+$") or baseName:match("([^/\\]+)$") or "sprite"
    local timestamp = os.time()
    savePath = app.fs.joinPath(app.fs.tempPath, "mcp-export-" .. nameOnly .. "-" .. timestamp .. ".png")
  end

  local ok, err = pcall(function()
    sprite:saveCopyAs(savePath)
  end)

  if not ok then
    return { status = "failed", error = { code = "EXPORT_FAILED", message = tostring(err), type = "permanent", retryable = false } }
  end

  return {
    status = "completed",
    result = {
      success = true,
      data = {
        path = savePath,
        width = sprite.width,
        height = sprite.height,
        uri = "file://" .. savePath,
      }
    }
  }
end
