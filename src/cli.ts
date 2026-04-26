/**
 * 医疗设备检定状态边缘监控 CLI 入口
 * 使用 commander.js 解析命令行参数
 */

import { Command } from 'commander';
import { loadEquipmentData, DataLoaderError } from './data/DataLoaderFactory.js';
import { calculateAllStatuses } from './engine/CalibrationEngine.js';
import { calculateDriftStatusForEquipment } from './engine/SpcDriftDetector.js';
import { generateAlertList } from './engine/AlertGenerator.js';
import { TerminalRenderer } from './ui/TerminalRenderer.js';
import { AlertViewRenderer } from './ui/AlertViewRenderer.js';
import { exportToCsv } from './export/AlertExporter.js';
import { exportToJson } from './export/JsonExporter.js';
import { Equipment, EquipmentWithStatus, RiskLevel, CalibrState, DriftStatus } from './types.js';
import { loadConfig } from './config/ConfigLoader.js';
import fs from 'fs';
import path from 'path';

const program = new Command();

// View type enum
type ViewType = 'full' | 'compact' | 'expired' | 'critical' | 'drift';

// CLI program configuration
program
  .name('eq-cal-monitor')
  .description('医疗设备检定状态边缘监控 CLI - 监控全院医疗设备（监护仪、输液泵、呼吸机等）的检定状态和效期，在设备科追检前提前预警')
  .version('1.0.0');

// Main command with options
program
  .option('-f, --file <path>', '设备台账文件路径（必填，支持 CSV/Excel）')
  .option('--history <path>', '历史校准偏差文件路径（可选）')
  .option('--config <path>', '配置文件路径（可选，支持 YAML/JSON）')
  .option('--warning-threshold <days>', '警告阈值天数（默认 30 天）')
  .option('--critical-threshold <days>', '紧急阈值天数（默认 7 天）')
  .option('-o, --output <path>', 'CSV 告警清单输出路径（可选）')
  .option('--json-output <path>', 'JSON 报告输出路径（可选）')
  .option('--view <type>', '视图类型：full/compact/expired/critical/drift（默认 full）')
  .option('--limit <number>', '表格显示条数（默认 50）')
  .option('--no-color', '禁用彩色输出');

// Parse command line arguments
program.parse(process.argv);

interface CliOptions {
  file: string;
  history?: string;
  config?: string;
  warningThreshold?: string;
  criticalThreshold?: string;
  output?: string;
  jsonOutput?: string;
  view?: string;
  limit?: string;
  color: boolean;
}

async function main() {
  const opts = program.opts<CliOptions>();

  // Load configuration from file (if exists)
  const config = loadConfig(opts.config);

  // Validate required --file option
  if (!opts.file) {
    console.error('错误：缺少必填参数 --file（设备台账文件路径）');
    console.error('使用 --help 查看帮助信息');
    process.exit(1);
  }

  const filePath = opts.file;
  const historyPath = opts.history;
  // CLI args override config file settings, which override defaults
  const warningThreshold = opts.warningThreshold !== undefined
    ? parseInt(opts.warningThreshold, 10)
    : config.defaultWarningThresholdDays;
  const criticalThreshold = opts.criticalThreshold !== undefined
    ? parseInt(opts.criticalThreshold, 10)
    : config.defaultCriticalThresholdDays;
  const viewType = (opts.view !== undefined ? opts.view : config.defaultView) as ViewType;
  const limit = opts.limit !== undefined ? parseInt(opts.limit, 10) : 50;
  const useColor = opts.color;

  // Validate threshold values
  if (isNaN(warningThreshold) || warningThreshold < 0) {
    console.error('错误：--warning-threshold 必须为正整数');
    process.exit(1);
  }
  if (isNaN(criticalThreshold) || criticalThreshold < 0) {
    console.error('错误：--critical-threshold 必须为正整数');
    process.exit(1);
  }
  if (criticalThreshold > warningThreshold) {
    console.error('警告：--critical-threshold 大于 --warning-threshold，紧急阈值应该小于警告阈值');
  }

  // Validate view type
  const validViews: ViewType[] = ['full', 'compact', 'expired', 'critical', 'drift'];
  if (!validViews.includes(viewType)) {
    console.error(`错误：--view 必须为以下值之一：${validViews.join('/')}`);
    process.exit(1);
  }

  // Validate limit
  if (isNaN(limit) || limit < 1) {
    console.error('错误：--limit 必须为正整数');
    process.exit(1);
  }

  try {
    // Step 1: Load equipment data
    console.log('正在加载设备台账数据...');
    let equipmentList: Equipment[];

    try {
      equipmentList = await loadEquipmentData(filePath);
    } catch (error) {
      if (error instanceof DataLoaderError) {
        console.error(`错误：无法加载设备台账文件 - ${error.message}`);
      } else {
        console.error(`错误：无法加载设备台账文件 - ${(error as Error).message}`);
      }
      process.exit(1);
    }

    if (equipmentList.length === 0) {
      console.error('错误：设备台账文件中没有找到任何设备记录');
      process.exit(1);
    }

    console.log(`已加载 ${equipmentList.length} 条设备记录`);

    // Step 1b: Load historical calibration data if provided
    if (historyPath) {
      console.log('正在加载历史校准数据...');
      try {
        const historyData = await loadEquipmentData(historyPath);
        // Merge historical calibration data into equipment list
        const historyMap = new Map<string, Equipment>();
        for (const eq of historyData) {
          historyMap.set(eq.id, eq);
        }
        // Attach calibration deviation history to matching equipment
        for (const eq of equipmentList) {
          const historyEq = historyMap.get(eq.id);
          if (historyEq && historyEq.calibrationDeviationHistory) {
            (eq as Equipment & { calibrationDeviationHistory?: typeof eq.calibrationDeviationHistory }).calibrationDeviationHistory =
              historyEq.calibrationDeviationHistory;
          }
        }
        console.log('历史校准数据已合并');
      } catch (error) {
        console.warn(`警告：无法加载历史校准文件 - ${(error as Error).message}，将继续但不检测漂移`);
      }
    }

    // Step 2: Calculate expiry status
    console.log('正在计算检定状态...');
    let equipmentWithStatus: EquipmentWithStatus[] = calculateAllStatuses(
      equipmentList,
      warningThreshold,
      criticalThreshold
    );

    // Step 2b: Calculate drift status for each equipment
    console.log('正在检测统计漂移...');
    for (const eq of equipmentWithStatus) {
      const driftStatus = calculateDriftStatusForEquipment(eq);
      eq.driftStatus = driftStatus;
      // Recalculate risk level based on combined expiry and drift status
      if (driftStatus === DriftStatus.Critical || eq.expiryStatus === CalibrState.Expired) {
        eq.riskLevel = RiskLevel.Critical;
      } else if (driftStatus === DriftStatus.Warning || eq.expiryStatus === CalibrState.Critical) {
        eq.riskLevel = RiskLevel.High;
      } else if (eq.expiryStatus === CalibrState.Warning) {
        eq.riskLevel = RiskLevel.Medium;
      } else {
        eq.riskLevel = RiskLevel.Low;
      }
    }

    // Step 3: Generate alert summary
    console.log('正在生成告警清单...');
    const alertSummary = generateAlertList(equipmentWithStatus);

    // Step 4: Render output
    console.log('正在渲染输出...');

    const terminalRenderer = new TerminalRenderer(useColor);
    const alertViewRenderer = new AlertViewRenderer(useColor);

    let output: string;

    switch (viewType) {
      case 'compact':
        output = alertViewRenderer.renderCompactView(alertSummary);
        break;
      case 'expired':
        output = alertViewRenderer.renderExpiredView(alertSummary.overdueEquipments);
        break;
      case 'critical':
        output = alertViewRenderer.renderCriticalView(alertSummary.criticalEquipments);
        break;
      case 'drift':
        output = alertViewRenderer.renderDriftView(alertSummary.driftEquipments);
        break;
      case 'full':
      default:
        output = terminalRenderer.renderFullPanel(alertSummary, equipmentWithStatus);
        break;
    }

    console.log('\n' + output);

    // Step 5: Export if requested
    if (opts.output) {
      try {
        await exportToCsv(alertSummary, opts.output);
      } catch (error) {
        console.error(`错误：无法导出 CSV - ${(error as Error).message}`);
        process.exit(1);
      }
    }

    if (opts.jsonOutput) {
      try {
        await exportToJson(alertSummary, opts.jsonOutput);
      } catch (error) {
        console.error(`错误：无法导出 JSON - ${(error as Error).message}`);
        process.exit(1);
      }
    }

    // Step 6: Display final status message
    const hasCritical = alertSummary.expiredCount > 0 || alertSummary.criticalCount > 0;
    const hasWarnings = alertSummary.warningCount > 0 || alertSummary.driftEquipments.length > 0;

    if (!hasCritical && !hasWarnings) {
      // All equipment is in good status
      const green = useColor ? '\x1b[32m' : '';
      const reset = useColor ? '\x1b[0m' : '';
      console.log(`\n${green}✅ 所有设备检定状态正常${reset}`);
      process.exit(0);
    } else if (!hasCritical) {
      // Has warnings but no critical issues
      process.exit(0);
    } else {
      // Has critical issues
      process.exit(1);
    }

  } catch (error) {
    console.error(`错误：${(error as Error).message}`);
    console.error((error as Error).stack);
    process.exit(1);
  }
}

// Run main function
main().catch((error) => {
  console.error(`未捕获的错误：${error.message}`);
  process.exit(1);
});
