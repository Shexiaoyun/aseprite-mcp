/**
 * export-cache.ts — 最新导出 PNG 缓存
 *
 * 职责：存储最近一次 export_png 导出的文件路径，供 MCP Resource 读取。
 * 每次 export_png 成功调用时更新缓存；未导出时返回 null。
 *
 * 使用场景：
 * - export_png 完成 → mapExportPngResponse 调用 set()
 * - resources/read(aseprite://export/latest) → get() 读取缓存并返回 base64
 */

/** 缓存条目 */
interface ExportCacheEntry {
  /** PNG 文件绝对路径 */
  path: string;
  /** 导出时戳（Unix 毫秒） */
  timestamp: number;
  /** 图片宽度 */
  width: number;
  /** 图片高度 */
  height: number;
}

let cached: ExportCacheEntry | null = null;

/**
 * 获取最新导出的缓存条目
 * @returns 缓存条目，无导出时返回 null
 */
export function getCachedExport(): ExportCacheEntry | null {
  return cached;
}

/**
 * 更新导出缓存
 * @param path PNG 文件绝对路径
 * @param width 图片宽度
 * @param height 图片高度
 */
export function setCachedExport(path: string, width: number, height: number): void {
  cached = {
    path,
    timestamp: Date.now(),
    width,
    height,
  };
}

/**
 * 清除导出缓存
 */
export function clearCachedExport(): void {
  cached = null;
}
