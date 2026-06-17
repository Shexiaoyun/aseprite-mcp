-- utils/log.lua — 统一日志模块
-- 使用方式:
--   local log = require("utils/log").new("模块名")
--   log.info("msg")
--   log.info("msg", traceId)
--   log.debug("msg")
--   log.warn("msg")
--   log.error("msg")
--   log.setLevel(level)  -- 运行时动态调整

-- ── 日志级别 (数值越高输出越多) ──
local LOG_LEVELS = {
  error = 0,
  warn  = 1,
  info  = 2,
  debug = 3,
}

-- 当前生效的最低级别，默认 error(0)，即只打印 error
local currentLevel = LOG_LEVELS.error

-- ── 级别名列表（用于菜单循环） ──
local LEVEL_NAMES = { "error", "warn", "info", "debug" }

-- ── 设置日志级别 ──
-- @param levelStr  "error" | "warn" | "info" | "debug"
local function setLevel(levelStr)
  local lvl = LOG_LEVELS[levelStr]
  if lvl ~= nil then
    currentLevel = lvl
    -- 使用原始 print 避免递归
    print("[Log] [info] Log level set to: " .. levelStr .. " (" .. lvl .. ")")
  else
    print("[Log] [warn] Unknown log level: " .. tostring(levelStr))
  end
end

-- ── 获取当前级别名 ──
local function getLevel()
  for name, val in pairs(LOG_LEVELS) do
    if val == currentLevel then
      return name
    end
  end
  return "error"
end

-- ── 工厂：创建带模块名的日志实例 ──
-- @param moduleName 模块标识，例如 "WS Client", "Bridge", "Init"
function new(moduleName)
  local modName = moduleName or "Unknown"

  local instance = {}

  -- 底层打印函数
  local function printLog(lvlName, lvlVal, msg, traceId)
    if currentLevel < lvlVal then
      return  -- 级别不足，不打印
    end

    local prefix = "[" .. modName .. "] [" .. lvlName .. "]"
    if traceId and traceId ~= "" then
      prefix = prefix .. " [" .. string.sub(traceId, 1, 8) .. "]"
    end
    print(prefix .. " " .. tostring(msg))
  end

  function instance.debug(msg, traceId)
    printLog("debug", LOG_LEVELS.debug, msg, traceId)
  end

  function instance.info(msg, traceId)
    printLog("info", LOG_LEVELS.info, msg, traceId)
  end

  function instance.warn(msg, traceId)
    printLog("warn", LOG_LEVELS.warn, msg, traceId)
  end

  function instance.error(msg, traceId)
    printLog("error", LOG_LEVELS.error, msg, traceId)
  end

  function instance.setLevel(lvl)
    setLevel(lvl)
  end

  function instance.getLevel()
    return getLevel()
  end

  function instance.getLevels()
    return LEVEL_NAMES
  end

  return instance
end

-- 模块导出
return {
  new = new,
  setLevel = setLevel,
  getLevel = getLevel,
  LEVEL_NAMES = LEVEL_NAMES,
  LOG_LEVELS = LOG_LEVELS,
}
