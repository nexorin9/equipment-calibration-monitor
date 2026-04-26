/**
 * 设备检定效期计算引擎 - 单元测试
 */

import {
  calculateExpiryStatus,
  calculateAllStatuses
} from '../src/engine/CalibrationEngine.js';
import {
  Equipment,
  CalibrState,
  DriftStatus,
  RiskLevel
} from '../src/types.js';

/**
 * 创建测试用设备对象的工厂函数
 */
function createTestEquipment(overrides: Partial<Equipment> = {}): Equipment {
  const defaultEquipment: Equipment = {
    id: 'TEST-001',
    name: '测试设备',
    model: 'TEST-MODEL',
    category: '监护仪',
    location: 'ICU-101',
    lastCalibrationDate: new Date('2024-01-01'),
    calibrationIntervalDays: 90,
    nextCalibrationDue: new Date('2024-04-01'),
    calibrationDeviationHistory: []
  };
  return { ...defaultEquipment, ...overrides };
}

/**
 * 计算相对于今天的偏移日期
 */
function daysFromToday(days: number): Date {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date;
}

describe('CalibrationEngine', () => {
  describe('calculateExpiryStatus', () => {
    describe('过期状态判断', () => {
      it('应将已过期设备标记为 Expired（过期天数 < 0）', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(-10) // 10天前过期
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.expiryStatus).toBe(CalibrState.Expired);
        expect(result.daysUntilExpiry).toBeLessThan(0);
      });

      it('应将刚过期设备标记为 Expired（昨天过期）', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(-1) // 1天前过期
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.expiryStatus).toBe(CalibrState.Expired);
        expect(result.daysUntilExpiry).toBe(-1);
      });

      it('应将今天过期设备标记为 Critical', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(0) // 今天到期
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.expiryStatus).toBe(CalibrState.Critical);
        expect(result.daysUntilExpiry).toBe(0);
      });
    });

    describe('Critical 状态判断（< 7天）', () => {
      it('应将 0 天后到期设备标记为 Critical', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(0)
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.expiryStatus).toBe(CalibrState.Critical);
      });

      it('应将 1 天后到期设备标记为 Critical', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(1)
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.expiryStatus).toBe(CalibrState.Critical);
      });

      it('应将 6 天后到期设备标记为 Critical', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(6)
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.expiryStatus).toBe(CalibrState.Critical);
      });

      it('应将 7 天后到期设备降为 Warning', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(7)
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.expiryStatus).toBe(CalibrState.Warning);
      });
    });

    describe('Warning 状态判断（< 30天）', () => {
      it('应将 7 天后到期设备标记为 Warning', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(7)
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.expiryStatus).toBe(CalibrState.Warning);
      });

      it('应将 15 天后到期设备标记为 Warning', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(15)
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.expiryStatus).toBe(CalibrState.Warning);
      });

      it('应将 29 天后到期设备标记为 Warning', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(29)
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.expiryStatus).toBe(CalibrState.Warning);
      });

      it('应将 30 天后到期设备降为 Ok', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(30)
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.expiryStatus).toBe(CalibrState.Ok);
      });
    });

    describe('Ok 状态判断', () => {
      it('应将 30 天后到期设备标记为 Ok', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(30)
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.expiryStatus).toBe(CalibrState.Ok);
      });

      it('应将 60 天后到期设备标记为 Ok', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(60)
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.expiryStatus).toBe(CalibrState.Ok);
      });

      it('应将 365 天后到期设备标记为 Ok', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(365)
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.expiryStatus).toBe(CalibrState.Ok);
      });
    });

    describe('自定义阈值覆盖', () => {
      it('应使用自定义 critical 阈值（3天）', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(2)
        });
        const result = calculateExpiryStatus(equipment, 30, 3);
        expect(result.expiryStatus).toBe(CalibrState.Critical);
      });

      it('应使用自定义 warning 阈值（10天）', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(5)
        });
        const result = calculateExpiryStatus(equipment, 10, 3);
        expect(result.expiryStatus).toBe(CalibrState.Warning);
      });

      it('应使用自定义 warning 阈值（10天）且 12 天后到期应为 Ok', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(12)
        });
        const result = calculateExpiryStatus(equipment, 10, 3);
        expect(result.expiryStatus).toBe(CalibrState.Ok);
      });

      it('应允许 warningThreshold > criticalThreshold（反向阈值）', () => {
        // 某些场景下用户可能想交换阈值含义
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(5)
        });
        // critical=15, warning=10: 5 < 15 → Critical（先命中critical分支）
        const result = calculateExpiryStatus(equipment, 10, 15);
        expect(result.expiryStatus).toBe(CalibrState.Critical);
      });
    });

    describe('漂移状态处理', () => {
      it('默认 driftStatus 应为 Ok', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(60)
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.driftStatus).toBe(DriftStatus.Ok);
      });
    });

    describe('风险等级计算', () => {
      it('Expired 状态应产生 Critical 风险等级', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(-10)
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.riskLevel).toBe(RiskLevel.Critical);
      });

      it('Critical 状态应产生 Critical 风险等级', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(3)
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.riskLevel).toBe(RiskLevel.Critical);
      });

      it('Warning 状态应产生 High 风险等级', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(15)
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.riskLevel).toBe(RiskLevel.High);
      });

      it('Ok 状态应产生 Low 风险等级', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(60)
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.riskLevel).toBe(RiskLevel.Low);
      });
    });

    describe('daysUntilExpiry 计算', () => {
      it('应正确计算距到期天数（正数）', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(25)
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.daysUntilExpiry).toBe(25);
      });

      it('应正确计算距到期天数（负数）', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(-5)
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.daysUntilExpiry).toBe(-5);
      });

      it('应正确计算距到期天数（零）', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(0)
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.daysUntilExpiry).toBe(0);
      });
    });

    describe('返回值完整性', () => {
      it('应返回包含所有原始设备字段的完整对象', () => {
        const equipment = createTestEquipment({
          id: 'EQ-123',
          name: '呼吸机-A1',
          model: 'Hamilton-G5',
          category: '呼吸机',
          location: 'ICU-重症监护室'
        });
        const result = calculateExpiryStatus(equipment);
        expect(result.id).toBe('EQ-123');
        expect(result.name).toBe('呼吸机-A1');
        expect(result.model).toBe('Hamilton-G5');
        expect(result.category).toBe('呼吸机');
        expect(result.location).toBe('ICU-重症监护室');
      });

      it('应返回新增的计算字段', () => {
        const equipment = createTestEquipment({
          nextCalibrationDue: daysFromToday(20)
        });
        const result = calculateExpiryStatus(equipment);
        expect(result).toHaveProperty('daysUntilExpiry');
        expect(result).toHaveProperty('expiryStatus');
        expect(result).toHaveProperty('driftStatus');
        expect(result).toHaveProperty('riskLevel');
      });
    });
  });

  describe('calculateAllStatuses', () => {
    it('应处理空设备列表', () => {
      const result = calculateAllStatuses([]);
      expect(result).toEqual([]);
    });

    it('应正确处理单台设备', () => {
      const equipment = createTestEquipment({
        nextCalibrationDue: daysFromToday(15)
      });
      const result = calculateAllStatuses([equipment]);
      expect(result).toHaveLength(1);
      expect(result[0].expiryStatus).toBe(CalibrState.Warning);
    });

    it('应正确处理多台不同状态的设备', () => {
      const equipment1 = createTestEquipment({
        id: 'EQ-001',
        nextCalibrationDue: daysFromToday(-5) // Expired
      });
      const equipment2 = createTestEquipment({
        id: 'EQ-002',
        nextCalibrationDue: daysFromToday(5) // Critical
      });
      const equipment3 = createTestEquipment({
        id: 'EQ-003',
        nextCalibrationDue: daysFromToday(20) // Warning
      });
      const equipment4 = createTestEquipment({
        id: 'EQ-004',
        nextCalibrationDue: daysFromToday(60) // Ok
      });

      const result = calculateAllStatuses([equipment1, equipment2, equipment3, equipment4]);

      expect(result).toHaveLength(4);
      expect(result[0].expiryStatus).toBe(CalibrState.Expired);
      expect(result[1].expiryStatus).toBe(CalibrState.Critical);
      expect(result[2].expiryStatus).toBe(CalibrState.Warning);
      expect(result[3].expiryStatus).toBe(CalibrState.Ok);
    });

    it('应使用统一的阈值处理所有设备', () => {
      const equipment1 = createTestEquipment({
        id: 'EQ-001',
        nextCalibrationDue: daysFromToday(8) // Warning with default 30
      });
      const equipment2 = createTestEquipment({
        id: 'EQ-002',
        nextCalibrationDue: daysFromToday(8) // Warning with custom 10, 5 (8 < 10 but 8 > 5)
      });

      const resultDefault = calculateAllStatuses([equipment1], 30, 7);
      const resultCustom = calculateAllStatuses([equipment2], 10, 5);

      expect(resultDefault[0].expiryStatus).toBe(CalibrState.Warning);
      expect(resultCustom[0].expiryStatus).toBe(CalibrState.Warning); // 8 < 10 → Warning
    });

    it('应保留设备原始字段', () => {
      const equipment = createTestEquipment({
        id: 'UNIQUE-ID',
        name: '特殊设备',
        calibrationIntervalDays: 180
      });
      const result = calculateAllStatuses([equipment]);
      expect(result[0].id).toBe('UNIQUE-ID');
      expect(result[0].name).toBe('特殊设备');
      expect(result[0].calibrationIntervalDays).toBe(180);
    });
  });
});