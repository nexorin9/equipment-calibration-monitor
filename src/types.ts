/**
 * 医疗设备检定状态监控 - 数据类型定义
 */

// 校准状态枚举
export enum CalibrState {
  Ok = 'ok',
  Warning = 'warning',
  Critical = 'critical',
  Expired = 'expired'
}

// 漂移状态枚举
export enum DriftStatus {
  Ok = 'ok',
  Warning = 'warning',
  Critical = 'critical'
}

// 风险等级枚举
export enum RiskLevel {
  Low = 'low',
  Medium = 'medium',
  High = 'high',
  Critical = 'critical'
}

// 单条检定记录
export interface CalibrationRecord {
  equipmentId: string;
  recordDate: Date;
  deviationValue: number;
  inspector?: string;
  notes?: string;
}

// 设备基本信息
export interface Equipment {
  id: string;
  name: string;
  model: string;
  category: string;
  location: string;
  lastCalibrationDate: Date;
  calibrationIntervalDays: number;
  nextCalibrationDue: Date;
  calibrationDeviationHistory?: CalibrationRecord[];
}

// 带计算状态的设备（包含衍生字段）
export interface EquipmentWithStatus extends Equipment {
  daysUntilExpiry: number;
  expiryStatus: CalibrState;
  driftStatus: DriftStatus;
  riskLevel: RiskLevel;
}

// 控制图限界
export interface ControlLimits {
  ucl: number;  // Upper Control Limit
  lcl: number;  // Lower Control Limit
  cl: number;    // Center Line
  mean: number;
  stdDev: number;
}

// 统计结果
export interface StatResult {
  mean: number;
  stdDev: number;
  min: number;
  max: number;
}

// 告警汇总
export interface AlertSummary {
  criticalCount: number;
  warningCount: number;
  expiredCount: number;
  okCount: number;
  overdueEquipments: EquipmentWithStatus[];
  criticalEquipments: EquipmentWithStatus[];
  warningEquipments: EquipmentWithStatus[];
  driftEquipments: EquipmentWithStatus[];
  categorySummary: Record<string, {
    total: number;
    expired: number;
    warning: number;
    critical: number;
  }>;
  oldestCalibration?: {
    equipmentId: string;
    name: string;
    lastDate: Date;
    daysAgo: number;
  };
}

// 告警选项
export interface AlertOptions {
  riskLevels?: RiskLevel[];
  categories?: string[];
}

// 导出选项
export interface ExportOptions {
  riskLevels?: RiskLevel[];
  categories?: string[];
}
