/**
 * 数据加载器统一入口
 * 根据文件扩展名自动选择 CSV 或 Excel 解析器
 */

import * as fs from 'fs';
import { EquipmentCsvLoader } from './EquipmentCsvLoader.js';
import { EquipmentExcelLoader } from './EquipmentExcelLoader.js';
import type { Equipment } from '../types.js';

// 加载器选项
export interface LoaderOptions {
  /** Excel sheet 名称（不指定则自动搜索） */
  sheetName?: string;
  /** 文件编码（默认 utf-8） */
  encoding?: string;
}

// 数据加载器错误类
export class DataLoaderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DataLoaderError';
  }
}

/**
 * 获取文件扩展名（小写）
 */
function getFileExtension(filepath: string): string {
  const lastDot = filepath.lastIndexOf('.');
  if (lastDot === -1 || lastDot === filepath.length - 1) {
    return '';
  }
  return filepath.slice(lastDot + 1).toLowerCase();
}

/**
 * 验证文件是否存在且可读
 */
function validateFile(filepath: string): void {
  if (!fs.existsSync(filepath)) {
    throw new DataLoaderError(`文件不存在: ${filepath}`);
  }

  try {
    fs.accessSync(filepath, fs.constants.R_OK);
  } catch {
    throw new DataLoaderError(`文件不可读: ${filepath}`);
  }
}

/**
 * 根据扩展名加载设备数据
 * @param filepath 文件路径（支持 .csv, .xlsx, .xls）
 * @param options 加载选项
 * @returns 设备数组
 */
export async function loadEquipmentData(
  filepath: string,
  options?: LoaderOptions
): Promise<Equipment[]> {
  // 验证文件
  validateFile(filepath);

  // 获取扩展名
  const ext = getFileExtension(filepath);

  // 根据扩展名选择解析器
  switch (ext) {
    case 'csv':
      return loadFromCsv(filepath, options);

    case 'xlsx':
    case 'xls':
      return loadFromExcel(filepath, options);

    default:
      throw new DataLoaderError(
        `不支持的文件格式: .${ext}。支持的格式: .csv, .xlsx, .xls`
      );
  }
}

/**
 * 从 CSV 加载设备数据
 */
async function loadFromCsv(
  filepath: string,
  options?: LoaderOptions
): Promise<Equipment[]> {
  try {
    const loader = new EquipmentCsvLoader();
    const encoding = options?.encoding ?? 'utf-8';

    // EquipmentCsvLoader 目前只支持 utf-8，encoding 参数预留
    if (encoding !== 'utf-8') {
      console.warn(`警告: CSV 文件当前仅支持 utf-8 编码，忽略指定的 encoding: ${encoding}`);
    }

    return await loader.loadFromFile(filepath);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new DataLoaderError(`CSV 加载失败: ${message}`);
  }
}

/**
 * 从 Excel 加载设备数据
 */
async function loadFromExcel(
  filepath: string,
  options?: LoaderOptions
): Promise<Equipment[]> {
  try {
    const loader = new EquipmentExcelLoader();
    return await loader.loadFromFile(filepath, options?.sheetName);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new DataLoaderError(`Excel 加载失败: ${message}`);
  }
}

/**
 * 同步版本的数据加载（便利方法）
 */
export function loadEquipmentDataSync(
  filepath: string,
  options?: LoaderOptions
): Equipment[] {
  // 同步验证文件
  validateFile(filepath);

  const ext = getFileExtension(filepath);

  switch (ext) {
    case 'csv':
      // CSV loader 目前是 async，但 fs.promises.readFile 同步版本性能差异不大
      // 对于同步场景，我们使用同步文件读取 + parseContent
      return loadFromCsvSync(filepath, options);

    case 'xlsx':
    case 'xls':
      // Excel loader 的 loadFromFile 是 async，但 XLSX.readFileFile 是同步的
      return loadFromExcelSync(filepath, options);

    default:
      throw new DataLoaderError(
        `不支持的文件格式: .${ext}。支持的格式: .csv, .xlsx, .xls`
      );
  }
}

/**
 * 同步从 CSV 加载设备数据
 */
function loadFromCsvSync(
  filepath: string,
  options?: LoaderOptions
): Equipment[] {
  try {
    const loader = new EquipmentCsvLoader();
    const content = fs.readFileSync(filepath, 'utf-8');
    return loader.parseContent(content);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new DataLoaderError(`CSV 加载失败: ${message}`);
  }
}

/**
 * 同步从 Excel 加载设备数据
 */
function loadFromExcelSync(
  filepath: string,
  options?: LoaderOptions
): Equipment[] {
  try {
    const loader = new EquipmentExcelLoader();
    // 这里使用同步方法
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const XLSX = require('xlsx') as typeof import('xlsx');
    const workbook = XLSX.readFile(filepath);

    let sheet;
    if (options?.sheetName) {
      if (!workbook.SheetNames.includes(options.sheetName)) {
        throw new DataLoaderError(
          `指定的 Sheet 不存在: ${options.sheetName}，可用 Sheet: ${workbook.SheetNames.join(', ')}`
        );
      }
      sheet = workbook.Sheets[options.sheetName];
    } else {
      const targetSheet = workbook.SheetNames.find((name: string) => name.includes('设备'));
      if (!targetSheet) {
        if (workbook.SheetNames.length === 0) {
          throw new DataLoaderError('Excel 文件中没有任何 Sheet');
        }
        sheet = workbook.Sheets[workbook.SheetNames[0]];
      } else {
        sheet = workbook.Sheets[targetSheet];
      }
    }

    const jsonData = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
    return loader.parseData(jsonData);
  } catch (error) {
    if (error instanceof DataLoaderError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    throw new DataLoaderError(`Excel 加载失败: ${message}`);
  }
}

export default loadEquipmentData;