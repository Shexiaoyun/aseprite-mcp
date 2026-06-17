-- layer_manage 命令处理器
-- 图层管理操作（新建、复制、删除、合并、可见性切换、属性设置等）
-- 参数: params (table) — { action, name?, opacity?, blendMode?, color?, group?, top?, before? }
-- 返回: 响应 table

local ACTIONS = {
  "new", "new_group", "duplicate", "remove", "merge",
  "toggle_visibility", "lock_toggle",
  "set_name", "set_opacity", "set_blend_mode",
  "flatten", "layer_from_bg",
}

-- BlendMode 枚举映射表（Aseprite BlendMode API）
local BLEND_MODES = {
  NORMAL = BlendMode.NORMAL,
  MULTIPLY = BlendMode.MULTIPLY,
  SCREEN = BlendMode.SCREEN,
  OVERLAY = BlendMode.OVERLAY,
  DARKEN = BlendMode.DARKEN,
  LIGHTEN = BlendMode.LIGHTEN,
  COLOR_DODGE = BlendMode.COLOR_DODGE,
  COLOR_BURN = BlendMode.COLOR_BURN,
  HARD_LIGHT = BlendMode.HARD_LIGHT,
  SOFT_LIGHT = BlendMode.SOFT_LIGHT,
  DIFFERENCE = BlendMode.DIFFERENCE,
  EXCLUSION = BlendMode.EXCLUSION,
  HSL_HUE = BlendMode.HSL_HUE,
  HSL_SATURATION = BlendMode.HSL_SATURATION,
  HSL_COLOR = BlendMode.HSL_COLOR,
  HSL_LUMINOSITY = BlendMode.HSL_LUMINOSITY,
  ADDITION = BlendMode.ADDITION,
  SUBTRACT = BlendMode.SUBTRACT,
  DIVIDE = BlendMode.DIVIDE,
}

return function(params)
  local sprite = app.sprite
  if not sprite then
    return { status = "rejected", error = { code = "NO_SPRITE", message = "No active sprite", type = "permanent", retryable = false } }
  end

  local action = params.action
  if not action then
    return { status = "rejected", error = { code = "INVALID_PARAMS", message = "'action' is required", type = "permanent", retryable = false } }
  end

  -- 验证 action
  local valid = false
  for _, a in ipairs(ACTIONS) do
    if action == a then valid = true; break end
  end
  if not valid then
    return { status = "rejected", error = { code = "INVALID_PARAMS", message = "Invalid action: " .. action, type = "permanent", retryable = false } }
  end

  local ok, err = pcall(function()
    app.transaction("MCP Layer Manage", function()

      if action == "new" then
        -- app.command.NewLayer 支持丰富的参数
        -- 详见: https://github.com/aseprite/api/blob/main/api/command/NewLayer.md
        local args = { ask = false }  -- 禁止弹名称对话框
        if params.name then args.name = params.name end
        if params.group == true then args.group = true end
        if params.reference == true then args.reference = true end
        if params.tilemap == true then args.tilemap = true end
        if params.top == true then args.top = true end
        if params.before ~= nil then args.before = params.before end
        app.command.NewLayer(args)

      elseif action == "new_group" then
        -- 创组图层
        sprite:newGroup()

      elseif action == "duplicate" then
        app.command.DuplicateLayer()

      elseif action == "remove" then
        app.command.RemoveLayer()

      elseif action == "merge" then
        app.command.MergeDownLayer()

      elseif action == "toggle_visibility" then
        local layer = app.layer
        if layer then
          layer.isVisible = not layer.isVisible
        end

      elseif action == "lock_toggle" then
        app.command.LayerLock()

      elseif action == "set_name" then
        local layer = app.layer
        if layer and params.name then
          layer.name = params.name
        end

      elseif action == "set_opacity" then
        local layer = app.layer
        if layer and params.opacity ~= nil then
          local opacity = math.floor(math.max(0, math.min(255, params.opacity)))
          layer.opacity = opacity
        end

      elseif action == "set_blend_mode" then
        local layer = app.layer
        if layer and params.blendMode then
          local bm = BLEND_MODES[params.blendMode]
          if bm then
            layer.blendMode = bm
          end
        end

      elseif action == "flatten" then
        app.command.FlattenLayers()

      elseif action == "layer_from_bg" then
        app.command.LayerFromBackground()

      end
    end)
    app.refresh()
  end)

  if not ok then
    return { status = "failed", error = { code = "LAYER_MANAGE_FAILED", message = tostring(err), type = "permanent", retryable = false } }
  end

  -- 返回当前图层信息
  local currentLayer = app.layer
  local layerInfo = nil
  if currentLayer then
    layerInfo = {
      name = currentLayer.name,
      opacity = currentLayer.opacity,
      blendMode = currentLayer.blendMode,
      isVisible = currentLayer.isVisible,
      isEditable = currentLayer.isEditable,
      isBackground = currentLayer.isBackground,
      isGroup = currentLayer.isGroup,
      isImage = currentLayer.isImage,
    }
  end

  return { status = "completed", result = { success = true, data = { action = action, currentLayer = layerInfo } } }
end
