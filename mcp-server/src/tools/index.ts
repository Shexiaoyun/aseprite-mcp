/**
 * 工具注册中心
 * 
 * 统一导出所有 MCP 工具注册配置，避免 mcp-server.ts 中的导入爆炸
 */

import { ToolRegistration } from "../tools-proto.js";
import { UseToolRegistration } from "./use-tool.js";
import { CreateSpriteRegistration } from "./create-sprite.js";
import { FocusSpriteRegistration } from "./focus-sprite.js";
import { FillAreaRegistration } from "./fill-area.js";
import { PixelEditRegistration } from "./pixel-edit.js";
import { FlipRegistration } from "./flip.js";
import { ReplaceColorRegistration } from "./replace-color.js";
import { ImageFilterRegistration } from "./image-filter.js";
import { RotateRegistration } from "./rotate.js";
import { OutlineRegistration } from "./outline.js";
import { SelectionRegistration } from "./selection.js";
import { LayerManageRegistration } from "./layer-manage.js";
import { FrameManageRegistration } from "./frame-manage.js";
import { ExportPngRegistration } from "./export-png.js";
import { ReadPixelsRegistration } from "./read-pixels.js";
import { OpenFileRegistration } from "./open-file.js";
import { ExecuteScriptRegistration } from "./execute-script.js";
import { ImportImageRegistration } from "./import-image.js";

/**
 * 所有已注册的 Aseprite MCP 工具列表
 */
export const ALL_TOOL_REGISTRATIONS: ToolRegistration<any>[] = [
  UseToolRegistration,
  CreateSpriteRegistration,
  FocusSpriteRegistration,
  FillAreaRegistration,
  PixelEditRegistration,
  FlipRegistration,
  ReplaceColorRegistration,
  ImageFilterRegistration,
  RotateRegistration,
  OutlineRegistration,
  SelectionRegistration,
  LayerManageRegistration,
  FrameManageRegistration,
  ExportPngRegistration,
  ReadPixelsRegistration,
  OpenFileRegistration,
  ExecuteScriptRegistration,  // 🆕 v0.4: Lua script execution escape hatch
  ImportImageRegistration,    // 🆕 v0.4: URL + local file image import
];
