/**
 * 医疗设备检定效期计算引擎
 * 计算每台设备的距检定到期天数、过期状态、风险等级
 */

import {
  Equipment,
  EquipmentWithStatus,
  CalibrState,
  DriftStatus,
  RiskLevel
} from '../types.js';

/**
 * 计算单台设备的检定效期状态
 * @param equipment 设备信息
 * @param warningThresholdDays 警告阈值（默认30天）
 * @param criticalThresholdDays 紧急阈值（默认7天）
 * @returns 带计算状态的设备对象
 */
export function calculateExpiryStatus(
  equipment: Equipment,
  warningThresholdDays: number = 30,
  criticalThresholdDays: number = 7
): EquipmentWithStatus {
  // 计算距到期天数（使用本地时区，以"天"为单位）
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dueDate = new Date(equipment.nextCalibrationDue);
  dueDate.setHours(0, 0, 0, 0);
  const daysUntilExpiry = Math.floor(
    (dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );

  // 判断过期状态
  let expiryStatus: CalibrState;
  if (daysUntilExpiry < 0) {
    expiryStatus = CalibrState.Expired;
  } else if (daysUntilExpiry < criticalThresholdDays) {
    expiryStatus = CalibrState.Critical;
  } else if (daysUntilExpiry < warningThresholdDays) {
    expiryStatus = CalibrState.Warning;
  } else {
    expiryStatus = CalibrState.Ok;
  }

  // 计算漂移状态（若设备有历史校准数据则待SPC检测器填充，此处默认Ok）
  const driftStatus: DriftStatus = DriftStatus.Ok;

  // 综合风险等级：取过期状态和漂移状态中的较高者
  const riskLevel = calculateRiskLevel(expiryStatus, driftStatus);

  return {
    ...equipment,
    daysUntilExpiry,
    expiryStatus,
    driftStatus,
    riskLevel
  };
}

/**
 * 计算综合风险等级
 * 规则：取 expiryStatus 和 driftStatus 中较高的风险等级
 */
function calculateRiskLevel(
  expiryStatus: CalibrState,
  driftStatus: DriftStatus
): RiskLevel {
  // 状态严重程度映射：数值越大越严重
  const stateSeverity: Record<CalibrState, number> = {
    [CalibrState.Ok]: 0,
    [CalibrState.Warning]: 1,
    [CalibrState.Critical]: 2,
    [CalibrState.Expired]: 3
  };

  const driftSeverity: Record<DriftStatus, number> = {
    [DriftStatus.Ok]: 0,
    [DriftStatus.Warning]: 1,
    [DriftStatus.Critical]: 2
  };

  const expiryLevel = stateSeverity[expiryStatus];
  const driftLevel = driftSeverity[driftStatus];
  const maxLevel = Math.max(expiryLevel, driftLevel);

  // 风险等级映射
  if (maxLevel >= 3) return RiskLevel.Critical;
  if (maxLevel === 2) return RiskLevel.Critical;
  if (maxLevel === 1) return RiskLevel.High;
  return RiskLevel.Low;
}

/**
 * 计算所有设备的检定效期状态
 * @param equipmentList 设备列表
 * @param warningThresholdDays 警告阈值（默认30天）
 * @param criticalThresholdDays 紧急阈值（默认7天）
 * @returns 带计算状态的设备列表
 */
export function calculateAllStatuses(
  equipmentList: Equipment[],
  warningThresholdDays: number = 30,
  criticalThresholdDays: number = 7
): EquipmentWithStatus[] {
  return equipmentList.map(equipment =>
    calculateExpiryStatus(equipment, warningThresholdDays, criticalThresholdDays)
  );
}
