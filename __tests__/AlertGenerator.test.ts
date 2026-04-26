/**
 * AlertGenerator 单元测试
 */

import {
  generateAlertList,
  createDefaultAlertOptions
} from '../src/engine/AlertGenerator.js';
import {
  EquipmentWithStatus,
  CalibrState,
  DriftStatus,
  RiskLevel
} from '../src/types.js';

// Helper: 创建带状态的设备
function makeEquipment(
  overrides: Partial<EquipmentWithStatus> & {
    id: string;
    name: string;
    category: string;
    daysUntilExpiry: number;
    expiryStatus: CalibrState;
    driftStatus: DriftStatus;
    riskLevel: RiskLevel;
    daysAgoLastCalibration?: number;
  }
): EquipmentWithStatus {
  const now = new Date();
  const due = new Date(now.getTime() + overrides.daysUntilExpiry * 24 * 60 * 60 * 1000);
  const daysAgo = overrides.daysAgoLastCalibration ?? 90;
  const lastCal = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);

  return {
    ...overrides,
    model: 'TEST-MODEL',
    location: '测试位置',
    lastCalibrationDate: lastCal,
    calibrationIntervalDays: 90,
    nextCalibrationDue: due,
    calibrationDeviationHistory: [],
  };
}

describe('AlertGenerator', () => {
  describe('generateAlertList - 基础统计', () => {
    test('统计各风险等级设备数量', () => {
      const equipment: EquipmentWithStatus[] = [
        makeEquipment({ id: 'E1', name: '设备1', category: '监护仪', daysUntilExpiry: -5, expiryStatus: CalibrState.Expired, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Critical }),
        makeEquipment({ id: 'E2', name: '设备2', category: '监护仪', daysUntilExpiry: 3, expiryStatus: CalibrState.Critical, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.High }),
        makeEquipment({ id: 'E3', name: '设备3', category: '输液泵', daysUntilExpiry: 15, expiryStatus: CalibrState.Warning, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Medium }),
        makeEquipment({ id: 'E4', name: '设备4', category: '呼吸机', daysUntilExpiry: 60, expiryStatus: CalibrState.Ok, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Low }),
      ];

      const result = generateAlertList(equipment);

      expect(result.expiredCount).toBe(1);
      expect(result.criticalCount).toBe(1);
      expect(result.warningCount).toBe(1);
      expect(result.okCount).toBe(1);
    });

    test('空列表返回全零统计', () => {
      const result = generateAlertList([]);

      expect(result.expiredCount).toBe(0);
      expect(result.criticalCount).toBe(0);
      expect(result.warningCount).toBe(0);
      expect(result.okCount).toBe(0);
      expect(result.overdueEquipments).toEqual([]);
      expect(result.criticalEquipments).toEqual([]);
      expect(result.warningEquipments).toEqual([]);
      expect(result.driftEquipments).toEqual([]);
    });

    test('无过期设备时 overdueEquipments 为空', () => {
      const equipment: EquipmentWithStatus[] = [
        makeEquipment({ id: 'E1', name: '设备1', category: '监护仪', daysUntilExpiry: 10, expiryStatus: CalibrState.Warning, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Medium }),
      ];

      const result = generateAlertList(equipment);

      expect(result.overdueEquipments).toEqual([]);
    });
  });

  describe('generateAlertList - 过期设备排序', () => {
    test('过期设备列表按过期天数降序排列（最紧急的在前）', () => {
      const equipment: EquipmentWithStatus[] = [
        makeEquipment({ id: 'E1', name: '设备1', category: '监护仪', daysUntilExpiry: -3, expiryStatus: CalibrState.Expired, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Critical }),
        makeEquipment({ id: 'E2', name: '设备2', category: '输液泵', daysUntilExpiry: -10, expiryStatus: CalibrState.Expired, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Critical }),
        makeEquipment({ id: 'E3', name: '设备3', category: '呼吸机', daysUntilExpiry: -1, expiryStatus: CalibrState.Expired, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Critical }),
      ];

      const result = generateAlertList(equipment);

      expect(result.overdueEquipments).toHaveLength(3);
      expect(result.overdueEquipments[0].id).toBe('E3'); // -1天，最紧急
      expect(result.overdueEquipments[1].id).toBe('E1'); // -3天
      expect(result.overdueEquipments[2].id).toBe('E2'); // -10天，最不紧急
    });

    test('Critical 设备列表按剩余天数升序排列（最紧急的在前）', () => {
      const equipment: EquipmentWithStatus[] = [
        makeEquipment({ id: 'E1', name: '设备1', category: '监护仪', daysUntilExpiry: 5, expiryStatus: CalibrState.Critical, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.High }),
        makeEquipment({ id: 'E2', name: '设备2', category: '输液泵', daysUntilExpiry: 2, expiryStatus: CalibrState.Critical, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.High }),
        makeEquipment({ id: 'E3', name: '设备3', category: '呼吸机', daysUntilExpiry: 7, expiryStatus: CalibrState.Critical, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.High }),
      ];

      const result = generateAlertList(equipment);

      expect(result.criticalEquipments).toHaveLength(3);
      expect(result.criticalEquipments[0].id).toBe('E2'); // 2天，最紧急
      expect(result.criticalEquipments[1].id).toBe('E1'); // 5天
      expect(result.criticalEquipments[2].id).toBe('E3'); // 7天
    });

    test('Warning 设备列表按剩余天数升序排列', () => {
      const equipment: EquipmentWithStatus[] = [
        makeEquipment({ id: 'E1', name: '设备1', category: '监护仪', daysUntilExpiry: 25, expiryStatus: CalibrState.Warning, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Medium }),
        makeEquipment({ id: 'E2', name: '设备2', category: '输液泵', daysUntilExpiry: 10, expiryStatus: CalibrState.Warning, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Medium }),
        makeEquipment({ id: 'E3', name: '设备3', category: '呼吸机', daysUntilExpiry: 20, expiryStatus: CalibrState.Warning, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Medium }),
      ];

      const result = generateAlertList(equipment);

      expect(result.warningEquipments).toHaveLength(3);
      expect(result.warningEquipments[0].id).toBe('E2'); // 10天，最紧急
      expect(result.warningEquipments[1].id).toBe('E3'); // 20天
      expect(result.warningEquipments[2].id).toBe('E1'); // 25天
    });
  });

  describe('generateAlertList - 漂移设备', () => {
    test('返回存在统计漂移的设备列表', () => {
      const equipment: EquipmentWithStatus[] = [
        makeEquipment({ id: 'E1', name: '设备1', category: '监护仪', daysUntilExpiry: 30, expiryStatus: CalibrState.Warning, driftStatus: DriftStatus.Critical, riskLevel: RiskLevel.High }),
        makeEquipment({ id: 'E2', name: '设备2', category: '输液泵', daysUntilExpiry: 60, expiryStatus: CalibrState.Ok, driftStatus: DriftStatus.Warning, riskLevel: RiskLevel.Medium }),
        makeEquipment({ id: 'E3', name: '设备3', category: '呼吸机', daysUntilExpiry: 90, expiryStatus: CalibrState.Ok, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Low }),
      ];

      const result = generateAlertList(equipment);

      expect(result.driftEquipments).toHaveLength(2);
      // Critical 排在 Warning 之前
      expect(result.driftEquipments[0].id).toBe('E1');
      expect(result.driftEquipments[1].id).toBe('E2');
    });

    test('无漂移设备时 driftEquipments 为空', () => {
      const equipment: EquipmentWithStatus[] = [
        makeEquipment({ id: 'E1', name: '设备1', category: '监护仪', daysUntilExpiry: 30, expiryStatus: CalibrState.Warning, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Medium }),
      ];

      const result = generateAlertList(equipment);

      expect(result.driftEquipments).toEqual([]);
    });
  });

  describe('generateAlertList - 按类别聚合统计', () => {
    test('正确计算各类别的 total/expired/warning/critical', () => {
      const equipment: EquipmentWithStatus[] = [
        makeEquipment({ id: 'E1', name: '设备1', category: '监护仪', daysUntilExpiry: -5, expiryStatus: CalibrState.Expired, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Critical }),
        makeEquipment({ id: 'E2', name: '设备2', category: '监护仪', daysUntilExpiry: 5, expiryStatus: CalibrState.Critical, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.High }),
        makeEquipment({ id: 'E3', name: '设备3', category: '输液泵', daysUntilExpiry: 15, expiryStatus: CalibrState.Warning, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Medium }),
        makeEquipment({ id: 'E4', name: '设备4', category: '输液泵', daysUntilExpiry: 60, expiryStatus: CalibrState.Ok, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Low }),
        makeEquipment({ id: 'E5', name: '设备5', category: '呼吸机', daysUntilExpiry: -2, expiryStatus: CalibrState.Expired, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Critical }),
      ];

      const result = generateAlertList(equipment);

      expect(result.categorySummary['监护仪']).toEqual({
        total: 2,
        expired: 1,
        warning: 0,
        critical: 1,
      });
      expect(result.categorySummary['输液泵']).toEqual({
        total: 2,
        expired: 0,
        warning: 1,
        critical: 0,
      });
      expect(result.categorySummary['呼吸机']).toEqual({
        total: 1,
        expired: 1,
        warning: 0,
        critical: 0,
      });
    });

    test('设备 category 为空时归类到"未分类"', () => {
      const equipment: EquipmentWithStatus[] = [
        makeEquipment({ id: 'E1', name: '设备1', category: '', daysUntilExpiry: -5, expiryStatus: CalibrState.Expired, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Critical }),
      ];

      const result = generateAlertList(equipment);

      expect(result.categorySummary['未分类']).toEqual({
        total: 1,
        expired: 1,
        warning: 0,
        critical: 0,
      });
    });
  });

  describe('generateAlertList - oldestCalibration 追溯摘要', () => {
    test('正确找到上次检定日期最早的设备', () => {
      const equipment: EquipmentWithStatus[] = [
        makeEquipment({ id: 'E1', name: '设备1', category: '监护仪', daysUntilExpiry: 30, expiryStatus: CalibrState.Ok, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Low, daysAgoLastCalibration: 30 }),
        makeEquipment({ id: 'E2', name: '设备2', category: '输液泵', daysUntilExpiry: 60, expiryStatus: CalibrState.Ok, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Low, daysAgoLastCalibration: 60 }),
        makeEquipment({ id: 'E3', name: '设备3', category: '呼吸机', daysUntilExpiry: 90, expiryStatus: CalibrState.Ok, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Low, daysAgoLastCalibration: 90 }),
      ];

      const result = generateAlertList(equipment);

      expect(result.oldestCalibration).toBeDefined();
      expect(result.oldestCalibration!.equipmentId).toBe('E3');
      expect(result.oldestCalibration!.name).toBe('设备3');
      expect(result.oldestCalibration!.daysAgo).toBeGreaterThanOrEqual(89);
    });

    test('空列表返回 undefined', () => {
      const result = generateAlertList([]);

      expect(result.oldestCalibration).toBeUndefined();
    });
  });

  describe('generateAlertList - 过滤选项', () => {
    test('按风险等级过滤', () => {
      const equipment: EquipmentWithStatus[] = [
        makeEquipment({ id: 'E1', name: '设备1', category: '监护仪', daysUntilExpiry: -5, expiryStatus: CalibrState.Expired, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Critical }),
        makeEquipment({ id: 'E2', name: '设备2', category: '输液泵', daysUntilExpiry: 5, expiryStatus: CalibrState.Critical, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.High }),
        makeEquipment({ id: 'E3', name: '设备3', category: '呼吸机', daysUntilExpiry: 60, expiryStatus: CalibrState.Ok, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Low }),
      ];

      const result = generateAlertList(equipment, { riskLevels: [RiskLevel.Critical, RiskLevel.High] });

      expect(result.expiredCount).toBe(1);
      expect(result.criticalCount).toBe(1);
      expect(result.okCount).toBe(0);
    });

    test('按类别过滤', () => {
      const equipment: EquipmentWithStatus[] = [
        makeEquipment({ id: 'E1', name: '设备1', category: '监护仪', daysUntilExpiry: -5, expiryStatus: CalibrState.Expired, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Critical }),
        makeEquipment({ id: 'E2', name: '设备2', category: '输液泵', daysUntilExpiry: 5, expiryStatus: CalibrState.Critical, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.High }),
        makeEquipment({ id: 'E3', name: '设备3', category: '呼吸机', daysUntilExpiry: 60, expiryStatus: CalibrState.Ok, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Low }),
      ];

      const result = generateAlertList(equipment, { categories: ['监护仪', '输液泵'] });

      expect(result.expiredCount).toBe(1);
      expect(result.criticalCount).toBe(1);
      expect(result.okCount).toBe(0);
    });

    test('同时按风险等级和类别过滤', () => {
      const equipment: EquipmentWithStatus[] = [
        makeEquipment({ id: 'E1', name: '设备1', category: '监护仪', daysUntilExpiry: -5, expiryStatus: CalibrState.Expired, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Critical }),
        makeEquipment({ id: 'E2', name: '设备2', category: '输液泵', daysUntilExpiry: 5, expiryStatus: CalibrState.Critical, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.High }),
        makeEquipment({ id: 'E3', name: '设备3', category: '呼吸机', daysUntilExpiry: -10, expiryStatus: CalibrState.Expired, driftStatus: DriftStatus.Ok, riskLevel: RiskLevel.Critical }),
      ];

      const result = generateAlertList(equipment, {
        riskLevels: [RiskLevel.Critical],
        categories: ['监护仪'],
      });

      expect(result.expiredCount).toBe(1);
      expect(result.overdueEquipments[0].id).toBe('E1');
    });
  });

  describe('createDefaultAlertOptions', () => {
    test('返回空对象', () => {
      const options = createDefaultAlertOptions();
      expect(options).toEqual({});
    });
  });
});
