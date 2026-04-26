/**
 * 设备台账 CSV 解析器
 * 支持从 CSV 文件加载医疗设备台账数据
 */

import { parse } from 'csv-parse';
import * as fs from 'fs';
import type { Equipment } from '../types.js';

// 字段映射：CSV表头 → Equipment属性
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
 * 解析日期字符串为 Date 对象
 * 支持格式：YYYY-MM-DD, YYYY/MM/DD, DD/MM/YYYY, MM/DD/YYYY
 */
function parseDate(dateStr: string): Date {
  const trimmed = dateStr.trim();
  if (!trimmed) {
    throw new Error('日期字符串不能为空');
  }

  let year: number, month: number, day: number;

  // YYYY-MM-DD 或 YYYY/MM/DD
  if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(trimmed)) {
    const parts = trimmed.split(/[-/]/);
    year = parseInt(parts[0], 10);
    month = parseInt(parts[1], 10);
    day = parseInt(parts[2], 10);
  }
  // DD/MM/YYYY（欧洲格式，中国医院较少用但支持）
  else if (/^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(trimmed)) {
    const parts = trimmed.split(/[-/]/);
    day = parseInt(parts[0], 10);
    month = parseInt(parts[1], 10);
    year = parseInt(parts[2], 10);
  }
  // MM/DD/YYYY（美国格式）
  else if (/^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(trimmed)) {
    const parts = trimmed.split(/[-/]/);
    month = parseInt(parts[0], 10);
    day = parseInt(parts[1], 10);
    year = parseInt(parts[2], 10);
  }
  else {
    // 尝试直接解析
    const parsed = new Date(trimmed);
    if (isNaN(parsed.getTime())) {
      throw new Error(`无法解析日期: "${trimmed}"`);
    }
    return parsed;
  }

  const date = new Date(year, month - 1, day);
  if (isNaN(date.getTime())) {
    throw new Error(`无效日期: ${year}-${month}-${day}`);
  }
  return date;
}

/**
 * 转换为整数，处理空值和无效值
 */
function parseIntOrDefault(value: string | undefined, defaultValue: number): number {
  if (value === undefined || value.trim() === '') {
    return defaultValue;
  }
  const parsed = parseInt(value.trim(), 10);
  return isNaN(parsed) ? defaultValue : parsed;
}

/**
 * 清理字符串字段
 */
function sanitizeString(value: string | undefined): string {
  return value?.trim() ?? '';
}

/**
 * 设备台账 CSV 加载器
 */
export class EquipmentCsvLoader {
  /**
   * 从 CSV 文件加载设备数据
   * @param filepath CSV 文件路径
   * @returns 设备数组
   */
  async loadFromFile(filepath: string): Promise<Equipment[]> {
    // 检查文件是否存在
    if (!fs.existsSync(filepath)) {
      throw new Error(`文件不存在: ${filepath}`);
    }

    const fileContent = await fs.promises.readFile(filepath, 'utf-8');
    return this.parseContent(fileContent);
  }

  /**
   * 解析 CSV 内容
   * @param content CSV 字符串内容
   * @returns 设备数组
   */
  parseContent(content: string): Equipment[] {
    const records: Equipment[] = [];
    const lines = content.split(/\r?\n/).filter(line => line.trim() !== '');

    if (lines.length < 2) {
      throw new Error('CSV 文件至少需要包含表头和一行数据');
    }

    // 解析表头
    const headerLine = lines[0];
    const headers = this.parseCSVLine(headerLine);

    // 建立列索引映射
    const columnIndex: Record<string, number> = {};
    for (const [chineseName, propertyName] of Object.entries(FIELD_MAPPING)) {
      const index = headers.findIndex(h => h.trim() === chineseName);
      if (index !== -1) {
        columnIndex[propertyName] = index;
      }
    }

    // 验证必填字段
    const requiredFields: (keyof Equipment)[] = ['id', 'name', 'lastCalibrationDate'];
    for (const field of requiredFields) {
      if (columnIndex[field] === undefined) {
        throw new Error(`缺少必填字段: ${field} (对应CSV列: ${Object.keys(FIELD_MAPPING).find(k => FIELD_MAPPING[k] === field)})`);
      }
    }

    // 解析数据行
    for (let i = 1; i < lines.length; i++) {
      const lineNum = i + 1;
      const line = lines[i];

      if (!line.trim()) continue;

      try {
        const values = this.parseCSVLine(line);
        const equipment = this.mapToEquipment(values, columnIndex, lineNum);
        records.push(equipment);
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        throw new Error(`第 ${lineNum} 行解析错误: ${errorMsg}`);
      }
    }

    return records;
  }

  /**
   * 解析 CSV 行（处理引号包围的字段）
   */
  private parseCSVLine(line: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      const nextChar = line[i + 1];

      if (inQuotes) {
        if (char === '"') {
          if (nextChar === '"') {
            // 转义引号
            current += '"';
            i++;
          } else {
            // 结束引号
            inQuotes = false;
          }
        } else {
          current += char;
        }
      } else {
        if (char === '"') {
          inQuotes = true;
        } else if (char === ',') {
          result.push(current.trim());
          current = '';
        } else {
          current += char;
        }
      }
    }

    result.push(current.trim());
    return result;
  }

  /**
   * 将 CSV 行数据映射为 Equipment 对象
   */
  private mapToEquipment(values: string[], columnIndex: Record<string, number>, lineNum: number): Equipment {
    const getValue = (field: keyof Equipment): string => {
      const idx = columnIndex[field];
      return idx !== undefined ? (values[idx] ?? '') : '';
    };

    const id = getValue('id');
    const name = getValue('name');

    // 验证必填字段
    if (!id) {
      throw new Error('设备编号不能为空');
    }
    if (!name) {
      throw new Error('设备名称不能为空');
    }

    // 解析上次检定日期
    const lastCalibrationDateStr = getValue('lastCalibrationDate');
    if (!lastCalibrationDateStr) {
      throw new Error('上次检定日期不能为空');
    }
    let lastCalibrationDate: Date;
    try {
      lastCalibrationDate = parseDate(lastCalibrationDateStr);
    } catch {
      throw new Error(`无法解析上次检定日期: "${lastCalibrationDateStr}"`);
    }

    // 解析检定周期
    const category = getValue('category');
    const defaultInterval = category ? (DEFAULT_INTERVALS[category] ?? 365) : 365;
    const calibrationIntervalDays = parseIntOrDefault(getValue('calibrationIntervalDays'), defaultInterval);

    // 解析下次检定到期日
    const nextCalibrationDueStr = getValue('nextCalibrationDue');
    let nextCalibrationDue: Date;
    if (nextCalibrationDueStr) {
      try {
        nextCalibrationDue = parseDate(nextCalibrationDueStr);
      } catch {
        throw new Error(`无法解析下次检定到期日: "${nextCalibrationDueStr}"`);
      }
    } else {
      // 自动计算
      nextCalibrationDue = new Date(lastCalibrationDate);
      nextCalibrationDue.setDate(nextCalibrationDue.getDate() + calibrationIntervalDays);
    }

    const equipment: Equipment = {
      id,
      name,
      model: sanitizeString(getValue('model')),
      category: sanitizeString(getValue('category')),
      location: sanitizeString(getValue('location')),
      lastCalibrationDate,
      calibrationIntervalDays,
      nextCalibrationDue,
    };

    return equipment;
  }
}

export default EquipmentCsvLoader;
