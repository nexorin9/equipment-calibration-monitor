/**
 * CSV 告警清单导出器
 * 将告警清单导出为 CSV 文件，支持按风险等级和类别过滤
 */

import {
  EquipmentWithStatus,
  AlertSummary,
  ExportOptions,
  CalibrState,
  DriftStatus,
  RiskLevel
} from '../types.js';
import * as fs from 'fs';
import * as path from 'path';

/**
 * 将设备列表导出为 CSV 文件
 * @param alertSummary 告警汇总对象
 * @param outputPath 输出文件路径
 * @param options 导出选项（按风险等级、类别过滤）
 */
export async function exportToCsv(
  alertSummary: AlertSummary,
  outputPath: string,
  options?: ExportOptions
): Promise<void> {
  // 合并所有需要导出的设备（过期 + 紧急 + 警告 + 漂移）
  const allEquipments = [
    ...alertSummary.overdueEquipments,
    ...alertSummary.criticalEquipments,
    ...alertSummary.warningEquipments,
    ...alertSummary.driftEquipments
  ];

  // 应用过滤选项
  let filteredEquipments = filterEquipments(allEquipments, options);

  // 去重（同一设备可能在多个列表中）
  const seen = new Set<string>();
  filteredEquipments = filteredEquipments.filter(e => {
    if (seen.has(e.id)) return false;
    seen.add(e.id);
    return true;
  });

  // 按距到期天数升序排列（最紧急的在前）
  filteredEquipments.sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);

  // 生成 CSV 内容
  const csvLines: string[] = [];

  // CSV 表头
  csvLines.push('设备编号,设备名称,类别,位置,上次检定日期,距到期天数,过期状态,漂移状态,风险等级');

  // CSV 数据行
  for (const equipment of filteredEquipments) {
    const row = [
      escapeCsvField(equipment.id),
      escapeCsvField(equipment.name),
      escapeCsvField(equipment.category),
      escapeCsvField(equipment.location),
      formatDate(equipment.lastCalibrationDate),
      equipment.daysUntilExpiry.toString(),
      mapExpiryStatusToChinese(equipment.expiryStatus),
      mapDriftStatusToChinese(equipment.driftStatus),
      mapRiskLevelToChinese(equipment.riskLevel)
    ];
    csvLines.push(row.join(','));
  }

  // 确保输出目录存在
  const outputDir = path.dirname(outputPath);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // 写入文件
  await fs.promises.writeFile(outputPath, '\ufeff' + csvLines.join('\n'), 'utf8');

  // 控制台输出
  console.log(`已导出 ${filteredEquipments.length} 条记录到 ${outputPath}`);
}

/**
 * 根据选项过滤设备列表
 */
function filterEquipments(
  equipmentList: EquipmentWithStatus[],
  options?: ExportOptions
): EquipmentWithStatus[] {
  if (!options) {
    return equipmentList;
  }

  let result = equipmentList;

  // 按风险等级过滤
  if (options.riskLevels && options.riskLevels.length > 0) {
    result = result.filter(e => options.riskLevels!.includes(e.riskLevel));
  }

  // 按类别过滤
  if (options.categories && options.categories.length > 0) {
    result = result.filter(e => options.categories!.includes(e.category));
  }

  return result;
}

/**
 * 转义 CSV 字段（处理包含逗号、引号、空格的字段）
 */
function escapeCsvField(field: string): string {
  const str = String(field ?? '');
  // 如果字段包含逗号、引号或换行符，需要用双引号包裹
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    // 双引号转义为两个双引号
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

/**
 * 格式化日期为 YYYY-MM-DD
 */
function formatDate(date: Date): string {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * 将过期状态映射为中文
 */
function mapExpiryStatusToChinese(status: CalibrState): string {
  switch (status) {
    case CalibrState.Expired:
      return '已过期';
    case CalibrState.Critical:
      return '紧急';
    case CalibrState.Warning:
      return '警告';
    case CalibrState.Ok:
      return '正常';
    default:
      return '未知';
  }
}

/**
 * 将漂移状态映射为中文
 */
function mapDriftStatusToChinese(status: DriftStatus): string {
  switch (status) {
    case DriftStatus.Critical:
      return '严重漂移';
    case DriftStatus.Warning:
      return '趋势漂移';
    case DriftStatus.Ok:
      return '正常';
    default:
      return '未知';
  }
}

/**
 * 将风险等级映射为中文
 */
function mapRiskLevelToChinese(level: RiskLevel): string {
  switch (level) {
    case RiskLevel.Critical:
      return '危急';
    case RiskLevel.High:
      return '高';
    case RiskLevel.Medium:
      return '中';
    case RiskLevel.Low:
      return '低';
    default:
      return '未知';
  }
}