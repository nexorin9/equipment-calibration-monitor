/**
 * 设备台账 Excel 解析器
 * 支持从 Excel 文件(.xlsx/.xls)加载医疗设备台账数据
 */

import * as fs from 'fs';
import * as XLSX from 'xlsx';
import type { Equipment } from '../types.js';

// 字段映射：Excel表头 → Equipment属性（与CSV Loader一致）
const FIELD_MAPPING: Record<string, keyof Equipment> = {
  '设备编号': 'id',
  '设备名称': 'name',
  '型号': 'model',
  '类别': 'category',
  '位置': 'location',
  '上次检定日期': 'lastCalibrationDate',
  '检定周期(天)': 'calibrationIntervalDays',
  '下次检定到期日': 'nextCalibrationDue',
};

// 类别默认检定周期（天）
const DEFAULT_INTERVALS: Record<string, number> = {
  '监护仪': 365,
  '输液泵': 365,
  '呼吸机': 365,
  '注射泵': 365,
  '心电图机': 365,
  '除颤仪': 365,
  '麻醉机': 365,
  '血液透析机': 365,
  '婴儿培养箱': 365,
  '血糖仪': 180,
  '血压计': 365,
  '体温计': 365,
  '心电监护仪': 365,
  '移动护理': 365,
};

/**
 * Excel日期序列号转换为Date
 * Excel日期序列号：1900年1月1日 = 1
 * 注意：Excel有一个bug，1900年2月29日被算作有效日期，所以我们需要处理这个边界情况
 */
function excelSerialToDate(serial: number): Date {
  // Excel的bug：1900年被错误地当作闰年
  // 如果序列号 >= 60，需要减1来修正这个bug
  const adjustedSerial = serial >= 60 ? serial - 1 : serial;
  // 使用JS日期计算：1900-01-01 + (serial - 1) 天
  const excelEpoch = new Date(1900, 0, 1); // 1900-01-01
  excelEpoch.setDate(excelEpoch.getDate() + adjustedSerial - 1);
  return excelEpoch;
}

/**
 * 解析日期值（支持多种格式）
 */
function parseDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  // 如果已经是Date对象
  if (value instanceof Date) {
    return isNaN(value.getTime()) ? null : value;
  }

  // 如果是数字（Excel日期序列号）
  if (typeof value === 'number') {
    // Excel日期序列号通常在 1-50000 范围内
    if (value > 0 && value < 100000) {
      return excelSerialToDate(value);
    }
  }

  // 如果是字符串，尝试解析
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;

    // 尝试 YYYY-MM-DD 或 YYYY/MM/DD 格式
    if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(trimmed)) {
      const parts = trimmed.split(/[-/]/);
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10);
      const day = parseInt(parts[2], 10);
      const date = new Date(year, month - 1, day);
      return isNaN(date.getTime()) ? null : date;
    }

    // 尝试 DD/MM/YYYY 格式
    if (/^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(trimmed)) {
      const parts = trimmed.split(/[-/]/);
      const day = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10);
      const year = parseInt(parts[2], 10);
      const date = new Date(year, month - 1, day);
      return isNaN(date.getTime()) ? null : date;
    }

    // 尝试直接解析
    const parsed = new Date(trimmed);
    return isNaN(parsed.getTime()) ? null : parsed;
  }

  return null;
}

/**
 * 转换为整数，处理空值和无效值
 */
function parseIntOrDefault(value: unknown, defaultValue: number): number {
  if (value === null || value === undefined || value === '') {
    return defaultValue;
  }
  if (typeof value === 'number') {
    return Math.round(value) || defaultValue;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return defaultValue;
    const parsed = parseInt(trimmed, 10);
    return isNaN(parsed) ? defaultValue : parsed;
  }
  return defaultValue;
}

/**
 * 清理字符串字段
 */
function sanitizeString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  return String(value).trim();
}

/**
 * 设备台账 Excel 加载器
 */
export class EquipmentExcelLoader {
  /**
   * 从 Excel 文件加载设备数据
   * @param filepath Excel 文件路径
   * @param sheetName 可选的 sheet 名称，不指定则自动搜索包含'设备'的 sheet
   * @returns 设备数组
   */
  async loadFromFile(filepath: string, sheetName?: string): Promise<Equipment[]> {
    // 检查文件是否存在
    if (!fs.existsSync(filepath)) {
      throw new Error(`文件不存在: ${filepath}`);
    }

    // 读取 Excel 文件
    const workbook = XLSX.readFile(filepath);

    // 确定使用哪个 sheet
    let sheet: XLSX.WorkSheet;
    if (sheetName) {
      if (!workbook.SheetNames.includes(sheetName)) {
        throw new Error(`指定的 Sheet 不存在: ${sheetName}，可用 Sheet: ${workbook.SheetNames.join(', ')}`);
      }
      sheet = workbook.Sheets[sheetName];
    } else {
      // 自动搜索包含'设备'的 sheet
      const targetSheet = workbook.SheetNames.find(name => name.includes('设备'));
      if (!targetSheet) {
        // 如果没有包含'设备'的 sheet，使用第一个
        if (workbook.SheetNames.length === 0) {
          throw new Error('Excel 文件中没有任何 Sheet');
        }
        sheet = workbook.Sheets[workbook.SheetNames[0]];
      } else {
        sheet = workbook.Sheets[targetSheet];
      }
    }

    // 转换为 JSON
    const jsonData = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

    if (jsonData.length === 0) {
      throw new Error('Excel Sheet 中没有数据');
    }

    return this.parseData(jsonData);
  }

  /**
   * 解析 Excel 数据
   * @param data Sheet 转换的 JSON 数组
   * @returns 设备数组
   */
  parseData(data: Record<string, unknown>[]): Equipment[] {
    if (data.length === 0) {
      throw new Error('数据为空');
    }

    // 从第一行获取表头
    const firstRow = data[0];
    const headers = Object.keys(firstRow);

    // 建立列索引映射
    const columnIndex: Record<string, number> = {};
    headers.forEach((header, index) => {
      // 尝试精确匹配
      if (FIELD_MAPPING[header]) {
        columnIndex[FIELD_MAPPING[header]] = index;
      }
    });

    // 验证必填字段
    const requiredFields: (keyof Equipment)[] = ['id', 'name', 'lastCalibrationDate'];
    for (const field of requiredFields) {
      if (columnIndex[field] === undefined) {
        throw new Error(`缺少必填字段: ${field} (对应Excel列: ${Object.keys(FIELD_MAPPING).find(k => FIELD_MAPPING[k] === field)})`);
      }
    }

    const records: Equipment[] = [];

    // 解析每一行数据
    for (let i = 0; i < data.length; i++) {
      const rowNum = i + 2; // Excel 行号从 1 开始，1 是表头，所以数据从 2 开始
      const row = data[i];

      try {
        const equipment = this.mapToEquipment(row, columnIndex, headers, rowNum);
        if (equipment) {
          records.push(equipment);
        }
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        throw new Error(`第 ${rowNum} 行解析错误: ${errorMsg}`);
      }
    }

    return records;
  }

  /**
   * 将 Excel 行数据映射为 Equipment 对象
   */
  private mapToEquipment(
    row: Record<string, unknown>,
    columnIndex: Record<string, number>,
    headers: string[],
    lineNum: number
  ): Equipment | null {
    const getValue = (field: keyof Equipment): unknown => {
      const idx = columnIndex[field];
      if (idx === undefined) return undefined;
      const header = headers[idx];
      return row[header];
    };

    const id = sanitizeString(getValue('id'));
    const name = sanitizeString(getValue('name'));

    // 验证必填字段
    if (!id) {
      throw new Error('设备编号不能为空');
    }
    if (!name) {
      throw new Error('设备名称不能为空');
    }

    // 解析上次检定日期
    const lastCalibrationDateRaw = getValue('lastCalibrationDate');
    let lastCalibrationDate: Date;
    const parsedDate = parseDate(lastCalibrationDateRaw);
    if (!parsedDate) {
      throw new Error(`无法解析上次检定日期: "${lastCalibrationDateRaw}"`);
    }
    lastCalibrationDate = parsedDate;

    // 解析检定周期
    const category = sanitizeString(getValue('category'));
    const defaultInterval = category ? (DEFAULT_INTERVALS[category] ?? 365) : 365;
    const calibrationIntervalDays = parseIntOrDefault(getValue('calibrationIntervalDays'), defaultInterval);

    // 解析下次检定到期日
    const nextCalibrationDueRaw = getValue('nextCalibrationDue');
    let nextCalibrationDue: Date;
    const parsedNextDate = parseDate(nextCalibrationDueRaw);
    if (parsedNextDate) {
      nextCalibrationDue = parsedNextDate;
    } else {
      // 自动计算
      nextCalibrationDue = new Date(lastCalibrationDate);
      nextCalibrationDue.setDate(nextCalibrationDue.getDate() + calibrationIntervalDays);
    }

    const equipment: Equipment = {
      id,
      name,
      model: sanitizeString(getValue('model')),
      category,
      location: sanitizeString(getValue('location')),
      lastCalibrationDate,
      calibrationIntervalDays,
      nextCalibrationDue,
    };

    return equipment;
  }
}

export default EquipmentExcelLoader;