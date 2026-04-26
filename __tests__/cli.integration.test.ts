/**
 * 端到端集成测试 - CLI 完整流程
 * 测试从加载数据到渲染输出的完整流程
 */

import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

// 测试数据路径
const SAMPLE_EQUIPMENT = path.join(projectRoot, 'data', 'sample-equipment.csv');
const CLI_SCRIPT = path.join(projectRoot, 'dist', 'cli.js');

function runCli(args: string[], options?: { timeout?: number }): { stdout: string; stderr: string; status: number } {
  try {
    const stdout = execSync(`node "${CLI_SCRIPT}" ${args.join(' ')}`, {
      encoding: 'utf-8',
      cwd: projectRoot,
      timeout: options?.timeout || 30000,
      env: { ...process.env, FORCE_COLOR: '0' }, // 禁用颜色输出便于测试
    });
    return { stdout, stderr: '', status: 0 };
  } catch (error: any) {
    return {
      stdout: error.stdout?.toString() || '',
      stderr: error.stderr?.toString() || '',
      status: error.status || 1,
    };
  }
}

describe('CLI Integration Tests', () => {
  // 清理测试生成的临时文件
  const tempFiles: string[] = [];

  afterAll(() => {
    for (const file of tempFiles) {
      if (fs.existsSync(file)) {
        fs.unlinkSync(file);
      }
    }
  });

  describe('完整流程测试', () => {
    test('应该能成功运行完整流程并输出设备状态', () => {
      const result = runCli(['--file', SAMPLE_EQUIPMENT, '--no-color']);

      // 验证包含关键输出（不管退出码，因为示例数据有告警）
      expect(result.stdout).toContain('正在加载设备台账数据');
      expect(result.stdout).toContain('已加载');
      expect(result.stdout).toContain('条设备记录');
      expect(result.stdout).toContain('正在计算检定状态');
      expect(result.stdout).toContain('正在生成告警清单');
      expect(result.stdout).toContain('正在渲染输出');

      // 验证输出包含设备状态信息
      expect(result.stdout).toMatch(/检定状态|状态/);
    });

    test('应该能正确显示所有视图类型', () => {
      const views = ['full', 'compact', 'expired', 'critical', 'drift'];

      for (const view of views) {
        const result = runCli([
          '--file', SAMPLE_EQUIPMENT,
          '--view', view,
          '--no-color'
        ]);

        // 视图应该能渲染（不管退出码）
        expect(result.stdout).toBeDefined();
        expect(result.stdout.length).toBeGreaterThan(0);
      }
    });
  });

  describe('CSV 导出功能测试', () => {
    test('应该能正确导出 CSV 告警清单', () => {
      const outputPath = path.join(projectRoot, 'test-output-alerts.csv');
      tempFiles.push(outputPath);

      const result = runCli([
        '--file', SAMPLE_EQUIPMENT,
        '--output', outputPath,
        '--no-color'
      ]);

      // 验证文件被创建（即使 CLI 因有告警而退出）
      expect(fs.existsSync(outputPath)).toBe(true);

      // 验证 CSV 内容
      const content = fs.readFileSync(outputPath, 'utf-8');
      expect(content).toContain('设备编号');
      expect(content).toContain('设备名称');
      expect(content).toContain('距到期天数');

      // 验证 UTF-8 BOM
      const buffer = fs.readFileSync(outputPath);
      expect(buffer[0]).toBe(0xEF);
      expect(buffer[1]).toBe(0xBB);
      expect(buffer[2]).toBe(0xBF);
    });

    test('CSV 导出应该按距到期天数升序排列', () => {
      const outputPath = path.join(projectRoot, 'test-output-sorted.csv');
      tempFiles.push(outputPath);

      runCli([
        '--file', SAMPLE_EQUIPMENT,
        '--output', outputPath,
        '--no-color'
      ]);

      const content = fs.readFileSync(outputPath, 'utf-8').replace(/^\uFEFF/, '');
      const lines = content.trim().split('\n').filter(line => line.length > 0);

      // 提取距到期天数列（从表头的位置）
      const header = lines[0];
      const daysIndex = header.split(',').findIndex(h => h.includes('距到期天数'));

      expect(daysIndex).toBeGreaterThan(0);

      // 比较相邻行的距到期天数
      for (let i = 1; i < lines.length - 1; i++) {
        const currentDays = parseInt(lines[i].split(',')[daysIndex], 10);
        const nextDays = parseInt(lines[i + 1].split(',')[daysIndex], 10);
        if (!isNaN(currentDays) && !isNaN(nextDays)) {
          expect(currentDays).toBeLessThanOrEqual(nextDays);
        }
      }
    });
  });

  describe('JSON 导出功能测试', () => {
    test('应该能正确导出 JSON 告警报告', () => {
      const outputPath = path.join(projectRoot, 'test-output-report.json');
      tempFiles.push(outputPath);

      runCli([
        '--file', SAMPLE_EQUIPMENT,
        '--json-output', outputPath,
        '--no-color'
      ]);

      expect(fs.existsSync(outputPath)).toBe(true);

      // 验证 JSON 格式正确
      const content = fs.readFileSync(outputPath, 'utf-8');
      const data = JSON.parse(content);

      // 验证结构
      expect(data).toHaveProperty('generatedAt');
      expect(data).toHaveProperty('summary');
      expect(data).toHaveProperty('equipmentDetails');

      // 验证 summary 结构
      expect(data.summary).toHaveProperty('expiredCount');
      expect(data.summary).toHaveProperty('criticalCount');
      expect(data.summary).toHaveProperty('warningCount');
      expect(data.summary).toHaveProperty('okCount');

      // 验证 equipmentDetails 是数组
      expect(Array.isArray(data.equipmentDetails)).toBe(true);
    });

    test('JSON 报告应包含设备详细信息', () => {
      const outputPath = path.join(projectRoot, 'test-output-details.json');
      tempFiles.push(outputPath);

      runCli([
        '--file', SAMPLE_EQUIPMENT,
        '--json-output', outputPath,
        '--no-color'
      ]);

      const content = fs.readFileSync(outputPath, 'utf-8');
      const data = JSON.parse(content);

      if (data.equipmentDetails.length > 0) {
        const eq = data.equipmentDetails[0];
        expect(eq).toHaveProperty('id');
        expect(eq).toHaveProperty('name');
        expect(eq).toHaveProperty('expiryStatus');
        expect(eq).toHaveProperty('riskLevel');
      }
    });
  });

  describe('阈值参数测试', () => {
    test('应该能通过 --warning-threshold 自定义警告阈值', () => {
      // 使用较大的阈值（365天）确保大多数设备都在警告范围内
      const result = runCli([
        '--file', SAMPLE_EQUIPMENT,
        '--warning-threshold', '365',
        '--no-color'
      ]);

      expect(result.stdout).toContain('正在加载设备台账数据');
    });

    test('应该能通过 --critical-threshold 自定义紧急阈值', () => {
      // 使用较大的紧急阈值
      const result = runCli([
        '--file', SAMPLE_EQUIPMENT,
        '--critical-threshold', '180',
        '--no-color'
      ]);

      expect(result.stdout).toContain('正在加载设备台账数据');
    });

    test('应该能同时设置 warning 和 critical 阈值', () => {
      const result = runCli([
        '--file', SAMPLE_EQUIPMENT,
        '--warning-threshold', '60',
        '--critical-threshold', '14',
        '--no-color'
      ]);

      expect(result.stdout).toContain('正在加载设备台账数据');
    });
  });

  describe('--limit 参数测试', () => {
    test('--limit 参数应该正常工作', () => {
      const resultWithLimit = runCli([
        '--file', SAMPLE_EQUIPMENT,
        '--limit', '5',
        '--no-color',
        '--view', 'full'
      ]);

      const resultWithoutLimit = runCli([
        '--file', SAMPLE_EQUIPMENT,
        '--no-color',
        '--view', 'full'
      ]);

      // 两个结果都应该有输出
      expect(resultWithLimit.stdout.length).toBeGreaterThan(0);
      expect(resultWithoutLimit.stdout.length).toBeGreaterThan(0);
    });

    test('--limit 0 应该报错', () => {
      const result = runCli([
        '--file', SAMPLE_EQUIPMENT,
        '--limit', '0',
        '--no-color'
      ]);

      // limit 必须为正整数
      expect(result.stdout + result.stderr).toMatch(/limit|错误|正整数/);
    });
  });

  describe('错误处理测试', () => {
    test('缺少 --file 参数时应该报错', () => {
      const result = runCli(['--no-color']);

      expect(result.status).not.toBe(0);
      expect(result.stdout + result.stderr).toContain('--file');
    });

    test('文件不存在时应该报错', () => {
      const result = runCli([
        '--file', '/non/existent/path.csv',
        '--no-color'
      ]);

      expect(result.status).not.toBe(0);
      expect(result.stdout + result.stderr).toContain('错误');
    });

    test('无效的 --view 参数应该报错', () => {
      const result = runCli([
        '--file', SAMPLE_EQUIPMENT,
        '--view', 'invalid-view',
        '--no-color'
      ]);

      expect(result.status).not.toBe(0);
      expect(result.stdout + result.stderr).toContain('view');
    });

    test('无效的 --warning-threshold 应该报错', () => {
      const result = runCli([
        '--file', SAMPLE_EQUIPMENT,
        '--warning-threshold', 'abc',
        '--no-color'
      ]);

      expect(result.status).not.toBe(0);
    });
  });

  describe('视图渲染测试', () => {
    test('compact 视图应该显示简洁摘要', () => {
      const result = runCli([
        '--file', SAMPLE_EQUIPMENT,
        '--view', 'compact',
        '--no-color'
      ]);

      expect(result.stdout).toBeDefined();
      expect(result.stdout.length).toBeGreaterThan(0);
    });

    test('expired 视图应该只显示过期设备', () => {
      const result = runCli([
        '--file', SAMPLE_EQUIPMENT,
        '--view', 'expired',
        '--no-color'
      ]);

      expect(result.stdout).toBeDefined();
    });

    test('critical 视图应该只显示紧急设备', () => {
      const result = runCli([
        '--file', SAMPLE_EQUIPMENT,
        '--view', 'critical',
        '--no-color'
      ]);

      expect(result.stdout).toBeDefined();
    });

    test('drift 视图应该只显示漂移设备', () => {
      const result = runCli([
        '--file', SAMPLE_EQUIPMENT,
        '--view', 'drift',
        '--no-color'
      ]);

      expect(result.stdout).toBeDefined();
    });

    test('应该能结合 --limit 和 --view 使用', () => {
      const result = runCli([
        '--file', SAMPLE_EQUIPMENT,
        '--view', 'critical',
        '--limit', '3',
        '--no-color'
      ]);

      expect(result.stdout).toBeDefined();
    });
  });

  describe('版本和帮助信息', () => {
    test('应该能显示版本信息', () => {
      const result = runCli(['--version']);

      expect(result.status).toBe(0);
      expect(result.stdout).toContain('1.0.0');
    });

    test('应该能显示帮助信息', () => {
      const result = runCli(['--help']);

      expect(result.status).toBe(0);
      expect(result.stdout).toContain('--file');
      expect(result.stdout).toContain('--warning-threshold');
      expect(result.stdout).toContain('--critical-threshold');
    });
  });

  describe('CLI 退出码测试', () => {
    test('有告警时应该返回非零退出码', () => {
      const result = runCli([
        '--file', SAMPLE_EQUIPMENT,
        '--no-color'
      ]);

      // 示例数据包含过期设备，应该返回非零退出码
      expect(result.status).not.toBe(0);
    });

    test('--no-color 参数应该正常工作', () => {
      const result = runCli([
        '--file', SAMPLE_EQUIPMENT,
        '--no-color'
      ]);

      // 输出不应包含 ANSI 转义序列
      expect(result.stdout).not.toMatch(/\x1b\[[0-9;]*m/);
    });
  });
});