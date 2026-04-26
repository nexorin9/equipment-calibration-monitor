/**
 * EquipmentCsvLoader 单元测试
 */

import { EquipmentCsvLoader } from '../src/data/EquipmentCsvLoader.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('EquipmentCsvLoader', () => {
  let loader: EquipmentCsvLoader;

  beforeEach(() => {
    loader = new EquipmentCsvLoader();
  });

  describe('parseContent', () => {
    it('应该正确解析正常 CSV 数据', () => {
      const csv = `设备编号,设备名称,型号,类别,位置,上次检定日期,检定周期(天),下次检定到期日
EQ-MON-001,病人监护仪,PM-9000,监护仪,ICU病房,2025-04-10,365,2026-04-10
EQ-MON-002,心电监护仪,ECG-1200,监护仪,心内科,2025-04-18,365,2026-04-18`;

      const result = loader.parseContent(csv);

      expect(result).toHaveLength(2);
      expect(result[0].id).toBe('EQ-MON-001');
      expect(result[0].name).toBe('病人监护仪');
      expect(result[0].model).toBe('PM-9000');
      expect(result[0].category).toBe('监护仪');
      expect(result[0].location).toBe('ICU病房');
      expect(result[0].calibrationIntervalDays).toBe(365);
    });

    it('应该处理缺失可选字段', () => {
      const csv = `设备编号,设备名称,型号,类别,位置,上次检定日期,检定周期(天),下次检定到期日
EQ-MON-001,病人监护仪,,监护仪,,2025-04-10,365,2026-04-10`;

      const result = loader.parseContent(csv);

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('EQ-MON-001');
      expect(result[0].name).toBe('病人监护仪');
      expect(result[0].model).toBe(''); // 可选字段，缺失应为空字符串
      expect(result[0].location).toBe(''); // 可选字段，缺失应为空字符串
    });

    it('应该支持 YYYY-MM-DD 日期格式', () => {
      const csv = `设备编号,设备名称,型号,类别,位置,上次检定日期,检定周期(天),下次检定到期日
EQ-MON-001,病人监护仪,PM-9000,监护仪,ICU,2025-04-10,365,2026-04-10`;

      const result = loader.parseContent(csv);

      expect(result[0].lastCalibrationDate).toBeInstanceOf(Date);
      expect(result[0].lastCalibrationDate.getFullYear()).toBe(2025);
      expect(result[0].lastCalibrationDate.getMonth()).toBe(3); // 4月 = 索引3
      expect(result[0].lastCalibrationDate.getDate()).toBe(10);
    });

    it('应该支持 YYYY/MM/DD 日期格式', () => {
      const csv = `设备编号,设备名称,型号,类别,位置,上次检定日期,检定周期(天),下次检定到期日
EQ-MON-001,病人监护仪,PM-9000,监护仪,ICU,2025/04/10,365,2026/04/10`;

      const result = loader.parseContent(csv);

      expect(result[0].lastCalibrationDate).toBeInstanceOf(Date);
      expect(result[0].lastCalibrationDate.getFullYear()).toBe(2025);
    });

    it('应该自动计算下次检定到期日当缺失时', () => {
      const csv = `设备编号,设备名称,型号,类别,位置,上次检定日期,检定周期(天),下次检定到期日
EQ-MON-001,病人监护仪,PM-9000,监护仪,ICU,2025-04-10,365,`;

      const result = loader.parseContent(csv);

      const expected = new Date(2025, 3, 10); // 2025-04-10
      expected.setDate(expected.getDate() + 365);
      expect(result[0].nextCalibrationDue.getTime()).toBe(expected.getTime());
    });

    it('应该在缺少必填字段 id 时抛出错误含行号', () => {
      const csv = `设备编号,设备名称,型号,类别,位置,上次检定日期,检定周期(天),下次检定到期日
,病人监护仪,PM-9000,监护仪,ICU,2025-04-10,365,2026-04-10`;

      expect(() => loader.parseContent(csv)).toThrow(/第 2 行解析错误/);
      expect(() => loader.parseContent(csv)).toThrow(/设备编号不能为空/);
    });

    it('应该在缺少必填字段 name 时抛出错误含行号', () => {
      const csv = `设备编号,设备名称,型号,类别,位置,上次检定日期,检定周期(天),下次检定到期日
EQ-MON-001,,PM-9000,监护仪,ICU,2025-04-10,365,2026-04-10`;

      expect(() => loader.parseContent(csv)).toThrow(/第 2 行解析错误/);
      expect(() => loader.parseContent(csv)).toThrow(/设备名称不能为空/);
    });

    it('应该在缺少必填字段 lastCalibrationDate 时抛出错误含行号', () => {
      const csv = `设备编号,设备名称,型号,类别,位置,上次检定日期,检定周期(天),下次检定到期日
EQ-MON-001,病人监护仪,PM-9000,监护仪,ICU,,365,2026-04-10`;

      expect(() => loader.parseContent(csv)).toThrow(/第 2 行解析错误/);
      expect(() => loader.parseContent(csv)).toThrow(/上次检定日期不能为空/);
    });

    it('应该在缺少必填字段时抛出缺少字段错误', () => {
      const csv = `设备名称,型号,类别,位置,上次检定日期,检定周期(天),下次检定到期日
病人监护仪,PM-9000,监护仪,ICU,2025-04-10,365,2026-04-10`;

      expect(() => loader.parseContent(csv)).toThrow(/缺少必填字段/);
    });

    it('应该在 CSV 数据行过少时抛出错误', () => {
      const csv = `设备编号,设备名称,型号,类别,位置,上次检定日期,检定周期(天),下次检定到期日`;

      expect(() => loader.parseContent(csv)).toThrow(/CSV 文件至少需要包含表头和一行数据/);
    });

    it('应该处理引号包围的字段', () => {
      const csv = `设备编号,设备名称,型号,类别,位置,上次检定日期,检定周期(天),下次检定到期日
EQ-MON-001,"病人,监护仪",PM-9000,监护仪,"ICU,病房",2025-04-10,365,2026-04-10`;

      const result = loader.parseContent(csv);

      expect(result[0].name).toBe('病人,监护仪');
      expect(result[0].location).toBe('ICU,病房');
    });

    it('应该处理转义引号', () => {
      const csv = `设备编号,设备名称,型号,类别,位置,上次检定日期,检定周期(天),下次检定到期日
EQ-MON-001,"病人""监护仪",PM-9000,监护仪,ICU,2025-04-10,365,2026-04-10`;

      const result = loader.parseContent(csv);

      expect(result[0].name).toBe('病人"监护仪');
    });

    it('应该在日期格式无效时抛出错误含行号', () => {
      const csv = `设备编号,设备名称,型号,类别,位置,上次检定日期,检定周期(天),下次检定到期日
EQ-MON-001,病人监护仪,PM-9000,监护仪,ICU,无效日期,365,2026-04-10`;

      expect(() => loader.parseContent(csv)).toThrow(/第 2 行解析错误/);
    });

    it('应该在 calibrationIntervalDays 缺失时使用类别默认值', () => {
      const csv = `设备编号,设备名称,型号,类别,位置,上次检定日期,检定周期(天),下次检定到期日
EQ-MON-001,病人监护仪,PM-9000,监护仪,ICU,2025-04-10,,2026-04-10`;

      const result = loader.parseContent(csv);

      expect(result[0].calibrationIntervalDays).toBe(365); // 监护仪默认365天
    });

    it('应该在 calibrationIntervalDays 无效时使用类别默认值', () => {
      const csv = `设备编号,设备名称,型号,类别,位置,上次检定日期,检定周期(天),下次检定到期日
EQ-MON-001,病人监护仪,PM-9000,监护仪,ICU,2025-04-10,无效,2026-04-10`;

      const result = loader.parseContent(csv);

      expect(result[0].calibrationIntervalDays).toBe(365); // 监护仪默认365天
    });
  });

  describe('loadFromFile', () => {
    const projectRoot = path.resolve(__dirname, '..');

    it('应该成功加载 sample-equipment.csv', async () => {
      const filepath = path.join(projectRoot, 'data', 'sample-equipment.csv');
      const result = await loader.loadFromFile(filepath);

      expect(result).toHaveLength(20);
      expect(result[0].id).toBe('EQ-MON-001');
    });

    it('应该在文件不存在时抛出错误', async () => {
      const filepath = path.join(projectRoot, 'data', 'non-existent-file.csv');

      await expect(loader.loadFromFile(filepath)).rejects.toThrow(/文件不存在/);
    });
  });
});
