/**
 * 告警清单生成器
 * 根据设备风险等级生成待检设备告警清单，支持按类别、风险等级过滤
 */

import {
  EquipmentWithStatus,
  AlertSummary,
  AlertOptions,
  CalibrState,
  DriftStatus,
  RiskLevel
} from '../types.js';

/**
 * 生成告警清单
 * @param equipmentList 带状态的设备列表
 * @param options 过滤选项（按风险等级、类别过滤）
 * @returns 告警汇总对象
 */
export function generateAlertList(
  equipmentList: EquipmentWithStatus[],
  options?: AlertOptions
): AlertSummary {
  // 应用过滤选项
  let filteredList = filterEquipment(equipmentList, options);

  // 统计各风险等级设备数量
  const criticalCount = filteredList.filter(e => e.expiryStatus === CalibrState.Critical).length;
  const warningCount = filteredList.filter(e => e.expiryStatus === CalibrState.Warning).length;
  const expiredCount = filteredList.filter(e => e.expiryStatus === CalibrState.Expired).length;
  const okCount = filteredList.filter(e => e.expiryStatus === CalibrState.Ok).length;

  // 过期设备列表（按过期天数降序，即最紧急的在前）
  // 负数越大越紧急（如 -1 比 -10 晚过期，故更紧急）
  const overdueEquipments = filteredList
    .filter(e => e.expiryStatus === CalibrState.Expired)
    .sort((a, b) => b.daysUntilExpiry - a.daysUntilExpiry);

  // 7天内过期设备列表（Critical 状态）
  const criticalEquipments = filteredList
    .filter(e => e.expiryStatus === CalibrState.Critical)
    .sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);

  // 30天内过期设备列表（Warning 状态）
  const warningEquipments = filteredList
    .filter(e => e.expiryStatus === CalibrState.Warning)
    .sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);

  // 存在统计漂移的设备列表
  const driftEquipments = filteredList
    .filter(e => e.driftStatus !== DriftStatus.Ok)
    .sort((a, b) => {
      // Critical > Warning
      if (a.driftStatus === DriftStatus.Critical && b.driftStatus !== DriftStatus.Critical) return -1;
      if (b.driftStatus === DriftStatus.Critical && a.driftStatus !== DriftStatus.Critical) return 1;
      return 0;
    });

  // 按类别聚合统计
  const categorySummary = calculateCategorySummary(filteredList);

  // 最近一次检定追溯摘要
  const oldestCalibration = findOldestCalibration(filteredList);

  return {
    criticalCount,
    warningCount,
    expiredCount,
    okCount,
    overdueEquipments,
    criticalEquipments,
    warningEquipments,
    driftEquipments,
    categorySummary,
    oldestCalibration
  };
}

/**
 * 根据选项过滤设备列表
 */
function filterEquipment(
  equipmentList: EquipmentWithStatus[],
  options?: AlertOptions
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
 * 计算按类别聚合的统计信息
 */
function calculateCategorySummary(
  equipmentList: EquipmentWithStatus[]
): Record<string, {
  total: number;
  expired: number;
  warning: number;
  critical: number;
}> {
  const summary: Record<string, {
    total: number;
    expired: number;
    warning: number;
    critical: number;
  }> = {};

  for (const equipment of equipmentList) {
    const category = equipment.category || '未分类';

    if (!summary[category]) {
      summary[category] = {
        total: 0,
        expired: 0,
        warning: 0,
        critical: 0
      };
    }

    summary[category].total++;

    if (equipment.expiryStatus === CalibrState.Expired) {
      summary[category].expired++;
    } else if (equipment.expiryStatus === CalibrState.Warning) {
      summary[category].warning++;
    } else if (equipment.expiryStatus === CalibrState.Critical) {
      summary[category].critical++;
    }
  }

  return summary;
}

/**
 * 查找最近一次检定追溯摘要
 * 找到上次检定日期最早的设备
 */
function findOldestCalibration(
  equipmentList: EquipmentWithStatus[]
): { equipmentId: string; name: string; lastDate: Date; daysAgo: number } | undefined {
  if (equipmentList.length === 0) {
    return undefined;
  }

  let oldest: EquipmentWithStatus | undefined;
  let oldestDate: Date | undefined;

  for (const equipment of equipmentList) {
    const lastDate = new Date(equipment.lastCalibrationDate);
    if (!oldestDate || lastDate.getTime() < oldestDate.getTime()) {
      oldest = equipment;
      oldestDate = lastDate;
    }
  }

  if (!oldest || !oldestDate) {
    return undefined;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daysAgo = Math.floor(
    (today.getTime() - oldestDate.getTime()) / (1000 * 60 * 60 * 24)
  );

  return {
    equipmentId: oldest.id,
    name: oldest.name,
    lastDate: oldestDate,
    daysAgo
  };
}

/**
 * 根据告警选项创建默认选项
 */
export function createDefaultAlertOptions(): AlertOptions {
  return {};
}
