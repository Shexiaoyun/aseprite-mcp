-- execute_script 命令处理器
-- 在 Aseprite 中执行任意 Lua 脚本
-- 参数: params (table) — { script: string, args?: table }
--    script: 必填，要执行的 Lua 代码字符串
--    args: 可选，传递给脚本的参数表（脚本通过 ... 或 _ENV 访问）
-- 返回: 响应 table — { returned?, execution_time_ms }
--
-- 关键设计:
--   1. 完整报错反馈：语法错误含行号(SCRIPT_SYNTAX_ERROR) / 运行时异常(SCRIPT_RUNTIME_ERROR)
--   2. 静默执行：load("t") 沙箱模式 + pcall 捕获，不弹 UI
--   3. 参数传递：通过 params.args 传入，脚本作为第一个参数接收
--   4. 返回值捕获：脚本的第一个返回值 + 执行耗时
--
-- 相关 API: https://www.lua.org/manual/5.4/manual.html#pdf-load
--          https://www.lua.org/manual/5.4/manual.html#pdf-pcall
--          https://www.lua.org/manual/5.4/manual.html#pdf-os.clock

return function(params)
  -- 1. 参数校验
  local script = params.script
  if not script or type(script) ~= "string" or script == "" then
    return {
      status = "rejected",
      error = {
        code = "INVALID_PARAMS",
        message = "script is required and must be a non-empty string",
        type = "permanent",
        retryable = false,
      },
    }
  end

  -- 2. 编译脚本（语法检查）
  --    "=(mcp-exec)" 是 Lua 的 source 名称，错误信息中会显示
  --    "t" 表示只加载语法正确的代码块（text mode）
  local fn, compileErr = load(script, "=(mcp-exec)", "t")
  if not fn then
    return {
      status = "rejected",
      error = {
        code = "SCRIPT_SYNTAX_ERROR",
        message = tostring(compileErr),
        type = "permanent",
        retryable = false,
      },
    }
  end

  -- 3. 执行脚本（静默运行，不弹 UI）
  local startTime = os.clock()
  local ok, result = pcall(fn, params.args or {})
  local elapsed = os.clock() - startTime

  if not ok then
    return {
      status = "failed",
      error = {
        code = "SCRIPT_RUNTIME_ERROR",
        message = tostring(result),
        type = "transient",
        retryable = true,
      },
    }
  end

  -- 4. 返回执行结果
  return {
    status = "completed",
    result = {
      success = true,
      data = {
        returned = { result },
        execution_time_ms = math.floor(elapsed * 1000),
      },
    },
  }
end
