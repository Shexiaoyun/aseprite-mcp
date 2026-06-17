-- focus_sprite 命令处理器
-- 切换当前活动的 sprite 到另一个已打开的 sprite
-- 参数: params (table) — 三选一：
--   sprite_id: number — 目标 sprite 的 app.sprite.id
--   filename: string — 目标 sprite 的文件名（完整路径或尾部匹配）
--   index: number — 在 app.sprites 中的 1-based 索引
-- 返回: 响应 table（不含 request_id，由网关包装）

-- ── 查找策略 ──

-- 通过 sprite_id 查找
local function findById(targetId)
  for _, s in ipairs(app.sprites) do
    if s.id == targetId then
      return s
    end
  end
  return nil
end

-- 通过文件名查找（支持完整路径或尾部匹配）
local function findByFilename(targetFilename)
  local normalized = targetFilename:gsub("\\", "/"):lower()
  for _, s in ipairs(app.sprites) do
    local sf = (s.filename or ""):gsub("\\", "/"):lower()
    -- 完整路径匹配
    if sf == normalized then
      return s
    end
    -- 尾部匹配（例如 "my-sprite.aseprite" 匹配 "/path/to/my-sprite.aseprite"）
    if normalized:find("/") == nil then
      -- 只传了文件名，匹配尾部
      local tail = sf:match("([^/]+)$")
      if tail == normalized then
        return s
      end
    end
  end
  return nil
end

-- 通过 1-based index 查找
local function findByIndex(targetIndex)
  local sprites = app.sprites
  if targetIndex < 1 or targetIndex > #sprites then
    return nil
  end
  return sprites[targetIndex]
end

-- ── 切换到指定 sprite（通过 GotoNextTab 循环）──
-- 返回: true + 消息 / false + 错误
local function switchToSprite(targetSprite)
  local sprites = app.sprites
  local currentSprite = app.sprite

  -- 如果已经是目标 sprite，无需切换
  if currentSprite and currentSprite.id == targetSprite.id then
    return true, "already_active"
  end

  -- 找到当前 sprite 和目标 sprite 在 app.sprites 中的索引
  local currentIdx = -1
  local targetIdx = -1
  for i, s in ipairs(sprites) do
    if currentSprite and s.id == currentSprite.id then
      currentIdx = i
    end
    if s.id == targetSprite.id then
      targetIdx = i
    end
  end

  if currentIdx == -1 then
    -- 当前 sprite 不在列表中（理论上不应发生）
    -- 尝试使用目标 sprite
    currentIdx = targetIdx  -- 从 target 位置开始尝试
  end
  if targetIdx == -1 then
    return false, { code = "SPRITE_NOT_FOUND", message = "Target sprite not found in sprite list" }
  end

  -- 计算需要调用 GotoNextTab 的次数
  -- 正向循环：从 currentIdx 到 targetIdx（取模）
  local tabCount = #sprites
  local steps = (targetIdx - currentIdx) % tabCount
  -- 如果 steps == 0，就是同一个 sprite（已在上面的 already_active 处理）
  if steps <= 0 then
    steps = steps + tabCount
  end

  -- 执行 tab 切换
  local ok, err = pcall(function()
    for _ = 1, steps do
      app.command.GotoNextTab()
    end
  end)

  if not ok then
    return false, { code = "FOCUS_FAILED", message = tostring(err) }
  end

  return true, "switched"
end

-- ── 主处理函数 ──

return function(params)
  -- 检查是否有任何 sprite 打开
  local sprites = app.sprites
  if not sprites or #sprites == 0 then
    return {
      status = "rejected",
      error = {
        code = "NO_SPRITES",
        message = "No sprites are open. Please create or open a sprite first.",
        type = "permanent",
        retryable = false
      }
    }
  end

  -- 三选一参数校验：必须且只能提供一种查找方式
  local provided = 0
  if params.sprite_id ~= nil then provided = provided + 1 end
  if params.filename ~= nil then provided = provided + 1 end
  if params.index ~= nil then provided = provided + 1 end

  if provided ~= 1 then
    return {
      status = "rejected",
      error = {
        code = "INVALID_PARAMS",
        message = "Exactly one of 'sprite_id', 'filename', or 'index' must be provided",
        type = "permanent",
        retryable = false
      }
    }
  end

  -- 查找目标 sprite
  local targetSprite = nil
  local lookupMethod = ""

  if params.sprite_id ~= nil then
    if type(params.sprite_id) ~= "number" then
      return {
        status = "rejected",
        error = {
          code = "INVALID_PARAMS",
          message = "'sprite_id' must be a number",
          type = "permanent",
          retryable = false
        }
      }
    end
    targetSprite = findById(params.sprite_id)
    lookupMethod = "sprite_id"
  elseif params.filename ~= nil then
    if type(params.filename) ~= "string" or params.filename == "" then
      return {
        status = "rejected",
        error = {
          code = "INVALID_PARAMS",
          message = "'filename' must be a non-empty string",
          type = "permanent",
          retryable = false
        }
      }
    end
    targetSprite = findByFilename(params.filename)
    lookupMethod = "filename"
  elseif params.index ~= nil then
    if type(params.index) ~= "number" or params.index < 1 or params.index ~= math.floor(params.index) then
      return {
        status = "rejected",
        error = {
          code = "INVALID_PARAMS",
          message = "'index' must be a positive integer",
          type = "permanent",
          retryable = false
        }
      }
    end
    targetSprite = findByIndex(params.index)
    lookupMethod = "index"
  end

  if not targetSprite then
    return {
      status = "rejected",
      error = {
        code = "SPRITE_NOT_FOUND",
        message = "Sprite not found by " .. lookupMethod .. ": " .. tostring(params.sprite_id or params.filename or params.index),
        type = "permanent",
        retryable = false
      }
    }
  end

  -- 执行切换
  local switchOk, switchResult = switchToSprite(targetSprite)

  if not switchOk then
    -- switchResult 是错误 table
    return {
      status = "failed",
      error = switchResult
    }
  end

  -- 获取切换后的 sprite 信息
  local currentSprite = app.sprite
  local spriteInfo = nil
  if currentSprite then
    spriteInfo = {
      id = currentSprite.id,
      filename = currentSprite.filename,
      width = currentSprite.width,
      height = currentSprite.height,
      colorMode = currentSprite.colorMode,
    }
  end

  return {
    status = "completed",
    result = {
      success = true,
      data = {
        switched = (switchResult == "switched"),
        already_active = (switchResult == "already_active"),
        sprite = spriteInfo,
      }
    }
  }
end
