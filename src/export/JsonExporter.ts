/**
 * JSON 告警清单导出器
 * 将告警清单导出为 JSON 文件，便于程序后续处理
 */

import { AlertSummary, EquipmentWithStatus } from '../types.js';
import * as fs from 'fs';
import * as path from 'path';

/**
 * 将告警清单导出为 JSON 文件
 * @param alertSummary 告警汇总对象
 * @param outputPath 输出文件路径
 */
export async function exportToJson(
  alertSummary: AlertSummary,
  outputPath: string
): Promise<void> {
  // 合并所有设备详情（过期 + 紧急 + 警告 + 漂移）
  const allEquipments = [
    ...alertSummary.overdueEquipments,
    ...alertSummary.criticalEquipments,
    ...alertSummary.warningEquipments,
    ...alertSummary.driftEquipments
  ];

  // 去重（同一设备可能在多个列表中）
  const seen = new Set<string>();
  const uniqueEquipments = allEquipments.filter(e => {
    if (seen.has(e.id)) return false;
    seen.add(e.id);
    return true;
  });

  // 按距到期天数升序排列（最紧急的在前）
  uniqueEquipments.sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);

  // 构建输出数据
  const outputData = {
    generatedAt: new Date().toISOString(),
    summary: alertSummary,
    equipmentDetails: uniqueEquipments
  };

  // 确保输出目录存在
  const outputDir = path.dirname(outputPath);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // 写入文件（格式化 JSON）
  await fs.promises.writeFile(
    outputPath,
    JSON.stringify(outputData, null, 2),
    'utf8'
  );

  // 控制台输出
  console.log(`JSON 报告已导出到 ${outputPath}`);
}