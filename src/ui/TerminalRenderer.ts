/**
 * 终端 UI 渲染器
 * 用 chalk 渲染彩色设备状态面板到终端，支持等宽表格布局和风险色编码
 */

import chalk from 'chalk';
import {
  AlertSummary,
  EquipmentWithStatus,
  CalibrState,
  DriftStatus,
  RiskLevel
} from '../types.js';

// Unicode 盒绘图字符
const BOX = {
  horizontal: '─',
  vertical: '│',
  topLeft: '┌',
  topRight: '┐',
  bottomLeft: '└',
  bottomRight: '┘',
  topCross: '┬',
  bottomCross: '┴',
  leftCross: '├',
  rightCross: '┤',
  cross: '┼'
};

// 终端宽度
const TERMINAL_WIDTH = 120;

// 状态图标
const STATE_ICONS: Record<CalibrState, string> = {
  [CalibrState.Expired]: '❌',
  [CalibrState.Critical]: '⚠️',
  [CalibrState.Warning]: '⚡',
  [CalibrState.Ok]: '✅'
};

// 漂移状态图标
const DRIFT_ICONS: Record<DriftStatus, string> = {
  [DriftStatus.Critical]: '📈',
  [DriftStatus.Warning]: '📉',
  [DriftStatus.Ok]: '➖'
};

// 风险等级文本
const RISK_TEXT: Record<RiskLevel, string> = {
  [RiskLevel.Low]: '低',
  [RiskLevel.Medium]: '中',
  [RiskLevel.High]: '高',
  [RiskLevel.Critical]: '危急'
};

/**
 * 终端渲染器类
 */
export class TerminalRenderer {
  private useColor: boolean;

  constructor(useColor: boolean = true) {
    this.useColor = useColor;
  }

  /**
   * 设置是否使用彩色输出
   */
  setColor(enabled: boolean): void {
    this.useColor = enabled;
  }

  /**
   * 获取带颜色的文本
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private color(text: string, colorFn: (text: string) => string): string {
    if (!this.useColor) {
      return text;
    }
    return colorFn(text);
  }

  /**
   * 获取状态图标（带颜色）
   */
  private stateIcon(status: CalibrState): string {
    const icon = STATE_ICONS[status] || '❓';
    switch (status) {
      case CalibrState.Expired:
        return this.color(icon, chalk.red.bold);
      case CalibrState.Critical:
        return this.color(icon, chalk.hex('#FF8C00').bold);
      case CalibrState.Warning:
        return this.color(icon, chalk.hex('#FFD700').bold);
      case CalibrState.Ok:
        return this.color(icon, chalk.green);
      default:
        return icon;
    }
  }

  /**
   * 获取漂移状态图标（带颜色）
   */
  private driftIcon(status: DriftStatus): string {
    const icon = DRIFT_ICONS[status] || '➖';
    switch (status) {
      case DriftStatus.Critical:
        return this.color(icon, chalk.red.bold);
      case DriftStatus.Warning:
        return this.color(icon, chalk.hex('#FFD700').bold);
      case DriftStatus.Ok:
        return this.color(icon, chalk.gray);
      default:
        return icon;
    }
  }

  /**
   * 获取距到期天数的带颜色文本
   */
  private daysText(days: number, status: CalibrState): string {
    if (days < 0) {
      return this.color(`${Math.abs(days)}天过期`, chalk.red.bold);
    } else if (days === 0) {
      return this.color('今日到期', chalk.red.bold);
    } else if (days <= 7) {
      return this.color(`${days}天`, chalk.hex('#FF8C00').bold);
    } else if (days <= 30) {
      return this.color(`${days}天`, chalk.hex('#FFD700'));
    } else {
      return this.color(`${days}天`, chalk.green);
    }
  }

  /**
   * 渲染标题栏
   */
  renderHeader(): string {
    const title = ' 医疗设备检定状态监控 ';
    const padding = Math.max(0, Math.floor((TERMINAL_WIDTH - title.length) / 2));
    const line = BOX.topLeft + BOX.horizontal.repeat(TERMINAL_WIDTH - 2) + BOX.topRight;

    const titleLine =
      BOX.vertical +
      ' '.repeat(padding) +
      this.color(title, chalk.bgBlue.white.bold) +
      ' '.repeat(Math.max(0, TERMINAL_WIDTH - padding - title.length - 2)) +
      BOX.vertical;

    return [line, titleLine, BOX.vertical + ' '.repeat(TERMINAL_WIDTH - 2) + BOX.vertical].join('\n');
  }

  /**
   * 渲染统计摘要面板
   */
  renderSummary(summary: AlertSummary): string {
    const rows: string[] = [];

    // 标题行
    rows.push(
      BOX.leftCross + BOX.horizontal.repeat(28) + BOX.topCross + BOX.horizontal.repeat(28) + BOX.topCross + BOX.horizontal.repeat(28) + BOX.topCross + BOX.horizontal.repeat(28) + BOX.rightCross
    );

    // 统计数值行
    const expiredCell = this.color(` ${summary.expiredCount} `, chalk.red.bold) + this.color(' 过期', chalk.red);
    const criticalCell = this.color(` ${summary.criticalCount} `, chalk.hex('#FF8C00').bold) + this.color(' 紧急', chalk.hex('#FF8C00'));
    const warningCell = this.color(` ${summary.warningCount} `, chalk.hex('#FFD700').bold) + this.color(' 警告', chalk.hex('#FFD700'));
    const okCell = this.color(` ${summary.okCount} `, chalk.green.bold) + this.color(' 正常', chalk.green);

    rows.push(
      BOX.vertical +
      expiredCell + ' '.repeat(Math.max(0, 28 - expiredCell.length)) +
      BOX.vertical +
      criticalCell + ' '.repeat(Math.max(0, 28 - criticalCell.length)) +
      BOX.vertical +
      warningCell + ' '.repeat(Math.max(0, 28 - warningCell.length)) +
      BOX.vertical +
      okCell + ' '.repeat(Math.max(0, 28 - okCell.length)) +
      BOX.vertical
    );

    // 标签行
    const labels = ['❌ 过期', '⚠️ 紧急(7天内)', '⚡ 警告(30天内)', '✅ 正常'];
    rows.push(
      BOX.vertical +
      labels[0] + ' '.repeat(Math.max(0, 28 - labels[0].length)) +
      BOX.vertical +
      labels[1] + ' '.repeat(Math.max(0, 28 - labels[1].length)) +
      BOX.vertical +
      labels[2] + ' '.repeat(Math.max(0, 28 - labels[2].length)) +
      BOX.vertical +
      labels[3] + ' '.repeat(Math.max(0, 28 - labels[3].length)) +
      BOX.vertical
    );

    rows.push(
      BOX.leftCross + BOX.horizontal.repeat(28) + BOX.bottomCross + BOX.horizontal.repeat(28) + BOX.bottomCross + BOX.horizontal.repeat(28) + BOX.bottomCross + BOX.horizontal.repeat(28) + BOX.rightCross
    );

    // 漂移设备行
    if (summary.driftEquipments.length > 0) {
      rows.push('');
      const driftText = `${this.color('📈 漂移告警设备', chalk.red.bold)}: ${summary.driftEquipments.length} 台`;
      rows.push(BOX.vertical + ' ' + driftText + ' '.repeat(Math.max(0, TERMINAL_WIDTH - driftText.length - 3)) + BOX.vertical);
    }

    // 最近检定追溯
    if (summary.oldestCalibration) {
      rows.push('');
      const oldest = summary.oldestCalibration;
      const oldestText = `${this.color('⏱️ 最近检定', chalk.cyan)}: ${oldest.name} (${oldest.daysAgo}天前)`;
      rows.push(BOX.vertical + ' ' + oldestText + ' '.repeat(Math.max(0, TERMINAL_WIDTH - oldestText.length - 3)) + BOX.vertical);
    }

    return rows.join('\n');
  }

  /**
   * 渲染设备列表表格
   */
  renderEquipmentTable(equipmentList: EquipmentWithStatus[], limit?: number): string {
    if (equipmentList.length === 0) {
      return '\n' + BOX.vertical + ' '.repeat(TERMINAL_WIDTH - 2) + BOX.vertical + '\n' + BOX.vertical + this.color(' 暂无设备数据 ', chalk.gray) + ' '.repeat(Math.max(0, TERMINAL_WIDTH - 14)) + BOX.vertical + '\n' + BOX.vertical + ' '.repeat(TERMINAL_WIDTH - 2) + BOX.vertical;
    }

    const displayList = limit ? equipmentList.slice(0, limit) : equipmentList;
    const rows: string[] = [];

    // 表头
    const headerCols = [
      '状态',
      '设备名称',
      '型号',
      '类别',
      '位置',
      '距到期',
      '漂移',
      '风险'
    ];

    const colWidths = [6, 22, 18, 10, 14, 10, 6, 8];
    const totalWidth = colWidths.reduce((a, b) => a + b, 0) + colWidths.length + 1;

    // 表头分隔行
    rows.push(
      BOX.topLeft +
      colWidths.map((w, i) => BOX.horizontal.repeat(w)).join(BOX.topCross) +
      BOX.topRight
    );

    // 表头
    let headerLine = BOX.vertical;
    let colIndex = 0;
    for (const col of headerCols) {
      const w = colWidths[colIndex];
      const padded = col.padEnd(w);
      headerLine += this.color(' ' + padded, chalk.bold.cyan) + BOX.vertical;
      colIndex++;
    }
    rows.push(headerLine);

    // 表头底部分隔
    rows.push(
      BOX.leftCross +
      colWidths.map((w) => BOX.horizontal.repeat(w)).join(BOX.cross) +
      BOX.rightCross
    );

    // 数据行
    for (const equipment of displayList) {
      const cols = [
        this.stateIcon(equipment.expiryStatus),
        equipment.name.substring(0, 20),
        equipment.model.substring(0, 16),
        equipment.category.substring(0, 8),
        equipment.location.substring(0, 12),
        this.daysUntilExpiryText(equipment),
        this.driftIcon(equipment.driftStatus),
        this.riskLevelText(equipment.riskLevel)
      ];

      let dataLine = BOX.vertical;
      colIndex = 0;
      for (const col of cols) {
        const w = colWidths[colIndex];
        const padded = String(col).substring(0, w - 1).padEnd(w);
        dataLine += ' ' + padded + BOX.vertical;
        colIndex++;
      }
      rows.push(dataLine);
    }

    // 表尾
    rows.push(
      BOX.bottomLeft +
      colWidths.map((w) => BOX.horizontal.repeat(w)).join(BOX.bottomCross) +
      BOX.bottomRight
    );

    // 显示数量提示
    if (limit && equipmentList.length > limit) {
      rows.push('');
      rows.push(this.color(`显示前 ${limit} 条，共 ${equipmentList.length} 条记录`, chalk.gray));
    }

    return rows.join('\n');
  }

  /**
   * 距到期天数文本
   */
  private daysUntilExpiryText(equipment: EquipmentWithStatus): string {
    return this.daysText(equipment.daysUntilExpiry, equipment.expiryStatus);
  }

  /**
   * 风险等级文本
   */
  private riskLevelText(level: RiskLevel): string {
    const text = RISK_TEXT[level] || '?';
    switch (level) {
      case RiskLevel.Critical:
        return this.color(text, chalk.red.bold);
      case RiskLevel.High:
        return this.color(text, chalk.hex('#FF8C00').bold);
      case RiskLevel.Medium:
        return this.color(text, chalk.hex('#FFD700'));
      case RiskLevel.Low:
        return this.color(text, chalk.green);
      default:
        return text;
    }
  }

  /**
   * 颜色图例说明
   */
  renderLegend(): string {
    const rows: string[] = [];
    rows.push('');
    rows.push(this.color('─'.repeat(60), chalk.cyan));
    rows.push(this.color(' 颜色图例 ', chalk.bold.cyan) + this.color('─'.repeat(47), chalk.cyan));

    const legends = [
      { text: '❌ 过期', color: chalk.red.bold, desc: '检定已过期' },
      { text: '⚠️ 紧急', color: chalk.hex('#FF8C00').bold, desc: '7天内到期' },
      { text: '⚡ 警告', color: chalk.hex('#FFD700').bold, desc: '30天内到期' },
      { text: '✅ 正常', color: chalk.green, desc: '检定状态正常' },
      { text: '📈 漂移', color: chalk.red.bold, desc: 'SPC检测异常' },
      { text: '📉 趋势', color: chalk.hex('#FFD700').bold, desc: '连续6点趋势' }
    ];

    for (const legend of legends) {
      const line = `  ${legend.text}  ${this.color(legend.desc, chalk.gray)}`;
      rows.push(this.color(line, legend.color));
    }

    rows.push(this.color('─'.repeat(60), chalk.cyan));
    return rows.join('\n');
  }

  /**
   * 渲染完整面板（整合全部渲染）
   */
  renderFullPanel(alertSummary: AlertSummary, equipmentList: EquipmentWithStatus[]): string {
    const parts: string[] = [];

    parts.push(this.renderHeader());
    parts.push('');
    parts.push(this.renderSummary(alertSummary));
    parts.push('');
    parts.push(this.color(' 设备清单 ', chalk.bold.cyan));
    parts.push(this.renderEquipmentTable(equipmentList, 50));
    parts.push(this.renderLegend());

    return parts.join('\n');
  }
}

// 导出单例方法，方便直接调用
export function renderHeader(): string {
  const renderer = new TerminalRenderer();
  return renderer.renderHeader();
}

export function renderSummary(summary: AlertSummary): string {
  const renderer = new TerminalRenderer();
  return renderer.renderSummary(summary);
}

export function renderEquipmentTable(equipmentList: EquipmentWithStatus[], limit?: number): string {
  const renderer = new TerminalRenderer();
  return renderer.renderEquipmentTable(equipmentList, limit);
}

export function renderLegend(): string {
  const renderer = new TerminalRenderer();
  return renderer.renderLegend();
}

export function renderFullPanel(alertSummary: AlertSummary, equipmentList: EquipmentWithStatus[]): string {
  const renderer = new TerminalRenderer();
  return renderer.renderFullPanel(alertSummary, equipmentList);
}
