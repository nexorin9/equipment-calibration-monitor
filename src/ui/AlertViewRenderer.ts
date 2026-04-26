/**
 * 终端告警高亮渲染器
 * 提供多种紧凑视图：仅告警视图、过期视图、紧急视图、漂移专项视图、类别分析视图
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

// 终端宽度（紧凑视图使用较窄宽度适配 80 列终端）
const TERMINAL_WIDTH_COMPACT = 80;

/**
 * 终端告警高亮渲染器类
 */
export class AlertViewRenderer {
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
  private color(text: string, colorFn: (text: string) => string): string {
    if (!this.useColor) {
      return text;
    }
    return colorFn(text);
  }

  /**
   * 渲染紧凑视图（仅显示告警数量摘要）
   */
  renderCompactView(alertSummary: AlertSummary): string {
    const rows: string[] = [];

    // 标题
    const title = this.color(' ⚠️ 设备检定告警摘要 ', chalk.bgYellow.black.bold);
    const titlePadding = Math.max(0, TERMINAL_WIDTH_COMPACT - title.length);
    rows.push(BOX.topLeft + BOX.horizontal.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.topRight);
    rows.push(BOX.vertical + ' '.repeat(Math.floor(titlePadding / 2)) + title + ' '.repeat(Math.ceil(titlePadding / 2)) + BOX.vertical);
    rows.push(BOX.leftCross + BOX.horizontal.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.rightCross);

    // 告警统计行
    const stats = [
      { label: '过期', count: alertSummary.expiredCount, color: chalk.red.bold },
      { label: '紧急', count: alertSummary.criticalCount, color: chalk.hex('#FF8C00').bold },
      { label: '警告', count: alertSummary.warningCount, color: chalk.hex('#FFD700').bold },
      { label: '漂移', count: alertSummary.driftEquipments.length, color: chalk.magenta.bold }
    ];

    const cellWidth = Math.floor((TERMINAL_WIDTH_COMPACT - 2) / stats.length);
    let statsLine = BOX.vertical;
    for (const stat of stats) {
      const cellText = `${this.color(String(stat.count), stat.color)} ${stat.label}`;
      const padded = cellText.padEnd(cellWidth);
      statsLine += this.color(padded, stat.color) + BOX.vertical;
    }
    rows.push(statsLine);

    // 底部
    rows.push(BOX.bottomLeft + BOX.horizontal.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.bottomRight);

    // 如果有需要关注的设备，给出提示
    const totalAlerts = alertSummary.expiredCount + alertSummary.criticalCount + alertSummary.warningCount + alertSummary.driftEquipments.length;
    if (totalAlerts > 0) {
      rows.push('');
      rows.push(this.color(`💡 使用 --view full 查看详细设备清单`, chalk.cyan));
    } else {
      rows.push('');
      rows.push(this.color('✅ 所有设备检定状态正常', chalk.green.bold));
    }

    return rows.join('\n');
  }

  /**
   * 渲染过期设备红色告警面板
   */
  renderExpiredView(equipmentList: EquipmentWithStatus[]): string {
    const rows: string[] = [];
    const expiredList = equipmentList.filter(e => e.expiryStatus === CalibrState.Expired);

    // 标题
    const title = this.color(' ❌ 过期设备告警 ', chalk.bgRed.white.bold);
    const titlePadding = Math.max(0, TERMINAL_WIDTH_COMPACT - title.length);
    rows.push(BOX.topLeft + BOX.horizontal.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.topRight);
    rows.push(BOX.vertical + ' '.repeat(Math.floor(titlePadding / 2)) + title + ' '.repeat(Math.ceil(titlePadding / 2)) + BOX.vertical);
    rows.push(BOX.leftCross + BOX.horizontal.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.rightCross);

    if (expiredList.length === 0) {
      rows.push(BOX.vertical + ' '.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.vertical);
      rows.push(BOX.vertical + this.color('  无过期设备 ', chalk.green) + ' '.repeat(TERMINAL_WIDTH_COMPACT - 14) + BOX.vertical);
    } else {
      // 表头
      const header = this.color(' 设备名称          类别      位置         过期天数 ', chalk.bold.cyan);
      rows.push(BOX.vertical + header + ' '.repeat(Math.max(0, TERMINAL_WIDTH_COMPACT - header.length - 2)) + BOX.vertical);
      rows.push(BOX.leftCross + BOX.horizontal.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.rightCross);

      // 过期设备列表（按过期天数降序）
      const sortedList = [...expiredList].sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);
      for (const equipment of sortedList) {
        const name = equipment.name.substring(0, 18).padEnd(18);
        const category = equipment.category.substring(0, 8).padEnd(8);
        const location = equipment.location.substring(0, 10).padEnd(10);
        const days = `${Math.abs(equipment.daysUntilExpiry)}天`;
        const daysText = this.color(days.padEnd(8), chalk.red.bold);

        const row = ` ${name} ${category} ${location} ${daysText}`;
        const padded = row.padEnd(TERMINAL_WIDTH_COMPACT - 1);
        rows.push(BOX.vertical + this.color(padded, chalk.red) + BOX.vertical);
      }
    }

    // 底部
    rows.push(BOX.bottomLeft + BOX.horizontal.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.bottomRight);

    // 统计行
    rows.push('');
    rows.push(this.color(`共 ${expiredList.length} 台设备已过期，需立即处理！`, chalk.red.bold));

    return rows.join('\n');
  }

  /**
   * 渲染紧急（7天内到期）设备橙色告警面板
   */
  renderCriticalView(equipmentList: EquipmentWithStatus[]): string {
    const rows: string[] = [];
    const criticalList = equipmentList.filter(e => e.expiryStatus === CalibrState.Critical);

    // 标题
    const title = this.color(' ⚠️ 紧急告警 (7天内到期) ', chalk.bgHex('#FF8C00').black.bold);
    const titlePadding = Math.max(0, TERMINAL_WIDTH_COMPACT - title.length);
    rows.push(BOX.topLeft + BOX.horizontal.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.topRight);
    rows.push(BOX.vertical + ' '.repeat(Math.floor(titlePadding / 2)) + title + ' '.repeat(Math.ceil(titlePadding / 2)) + BOX.vertical);
    rows.push(BOX.leftCross + BOX.horizontal.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.rightCross);

    if (criticalList.length === 0) {
      rows.push(BOX.vertical + ' '.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.vertical);
      rows.push(BOX.vertical + this.color('  无紧急到期设备 ', chalk.green) + ' '.repeat(TERMINAL_WIDTH_COMPACT - 16) + BOX.vertical);
    } else {
      // 表头
      const header = this.color(' 设备名称          类别      位置         剩余天数 ', chalk.bold.cyan);
      rows.push(BOX.vertical + header + ' '.repeat(Math.max(0, TERMINAL_WIDTH_COMPACT - header.length - 2)) + BOX.vertical);
      rows.push(BOX.leftCross + BOX.horizontal.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.rightCross);

      // 紧急设备列表（按剩余天数升序）
      const sortedList = [...criticalList].sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);
      for (const equipment of sortedList) {
        const name = equipment.name.substring(0, 18).padEnd(18);
        const category = equipment.category.substring(0, 8).padEnd(8);
        const location = equipment.location.substring(0, 10).padEnd(10);
        const days = `${equipment.daysUntilExpiry}天`;
        const daysText = this.color(days.padEnd(8), chalk.hex('#FF8C00').bold);

        const row = ` ${name} ${category} ${location} ${daysText}`;
        const padded = row.padEnd(TERMINAL_WIDTH_COMPACT - 1);
        rows.push(BOX.vertical + this.color(padded, chalk.hex('#FF8C00')) + BOX.vertical);
      }
    }

    // 底部
    rows.push(BOX.bottomLeft + BOX.horizontal.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.bottomRight);

    // 统计行
    rows.push('');
    rows.push(this.color(`共 ${criticalList.length} 台设备即将到期，请尽快安排检定！`, chalk.hex('#FF8C00').bold));

    return rows.join('\n');
  }

  /**
   * 渲染漂移设备专项告警面板
   */
  renderDriftView(driftEquipments: EquipmentWithStatus[]): string {
    const rows: string[] = [];

    // 标题
    const title = this.color(' 📈 漂移告警设备 (SPC检测异常) ', chalk.bgMagenta.white.bold);
    const titlePadding = Math.max(0, TERMINAL_WIDTH_COMPACT - title.length);
    rows.push(BOX.topLeft + BOX.horizontal.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.topRight);
    rows.push(BOX.vertical + ' '.repeat(Math.floor(titlePadding / 2)) + title + ' '.repeat(Math.ceil(titlePadding / 2)) + BOX.vertical);
    rows.push(BOX.leftCross + BOX.horizontal.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.rightCross);

    if (driftEquipments.length === 0) {
      rows.push(BOX.vertical + ' '.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.vertical);
      rows.push(BOX.vertical + this.color('  无漂移告警设备 ', chalk.green) + ' '.repeat(TERMINAL_WIDTH_COMPACT - 16) + BOX.vertical);
    } else {
      // 表头
      const header = this.color(' 设备名称          类别      漂移类型      风险等级 ', chalk.bold.cyan);
      rows.push(BOX.vertical + header + ' '.repeat(Math.max(0, TERMINAL_WIDTH_COMPACT - header.length - 2)) + BOX.vertical);
      rows.push(BOX.leftCross + BOX.horizontal.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.rightCross);

      // 漂移设备列表
      for (const equipment of driftEquipments) {
        const name = equipment.name.substring(0, 18).padEnd(18);
        const category = equipment.category.substring(0, 8).padEnd(8);
        const driftType = equipment.driftStatus === DriftStatus.Critical ? '超限' : '趋势';
        const driftText = equipment.driftStatus === DriftStatus.Critical
          ? this.color(driftType.padEnd(10), chalk.red.bold)
          : this.color(driftType.padEnd(10), chalk.hex('#FFD700').bold);

        const riskText = this.riskLevelText(equipment.riskLevel);

        const row = ` ${name} ${category} ${driftText} ${riskText}`;
        const padded = row.padEnd(TERMINAL_WIDTH_COMPACT - 1);

        const rowColor = equipment.driftStatus === DriftStatus.Critical ? chalk.red : chalk.hex('#FFD700');
        rows.push(BOX.vertical + this.color(padded, rowColor) + BOX.vertical);
      }
    }

    // 底部
    rows.push(BOX.bottomLeft + BOX.horizontal.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.bottomRight);

    // 说明
    rows.push('');
    rows.push(this.color('💡 超限: 偏差超出控制限(UCL/LCL) | 趋势: 连续6点上升/下降', chalk.cyan));

    return rows.join('\n');
  }

  /**
   * 渲染按类别分组的告警统计
   */
  renderCategoryBreakdown(categorySummary: Record<string, {
    total: number;
    expired: number;
    warning: number;
    critical: number;
  }>): string {
    const rows: string[] = [];

    // 标题
    const title = this.color(' 📊 按类别统计告警 ', chalk.bgBlue.white.bold);
    const titlePadding = Math.max(0, TERMINAL_WIDTH_COMPACT - title.length);
    rows.push(BOX.topLeft + BOX.horizontal.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.topRight);
    rows.push(BOX.vertical + ' '.repeat(Math.floor(titlePadding / 2)) + title + ' '.repeat(Math.ceil(titlePadding / 2)) + BOX.vertical);
    rows.push(BOX.leftCross + BOX.horizontal.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.rightCross);

    const categories = Object.keys(categorySummary);
    if (categories.length === 0) {
      rows.push(BOX.vertical + ' '.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.vertical);
      rows.push(BOX.vertical + this.color('  无类别统计数据 ', chalk.gray) + ' '.repeat(TERMINAL_WIDTH_COMPACT - 16) + BOX.vertical);
    } else {
      // 表头
      const header = this.color(' 类别        总数    过期    紧急    警告 ', chalk.bold.cyan);
      rows.push(BOX.vertical + header + ' '.repeat(Math.max(0, TERMINAL_WIDTH_COMPACT - header.length - 2)) + BOX.vertical);
      rows.push(BOX.leftCross + BOX.horizontal.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.rightCross);

      // 各类别统计
      for (const category of categories) {
        const stats = categorySummary[category];
        const catName = category.substring(0, 10).padEnd(10);
        const total = String(stats.total).padEnd(6);
        const expired = this.color(String(stats.expired).padEnd(6), stats.expired > 0 ? chalk.red : chalk.gray);
        const critical = this.color(String(stats.critical).padEnd(6), stats.critical > 0 ? chalk.hex('#FF8C00') : chalk.gray);
        const warning = this.color(String(stats.warning).padEnd(6), stats.warning > 0 ? chalk.hex('#FFD700') : chalk.gray);

        const row = ` ${catName} ${total} ${expired} ${critical} ${warning}`;
        const padded = row.padEnd(TERMINAL_WIDTH_COMPACT - 1);
        rows.push(BOX.vertical + this.color(padded, chalk.white) + BOX.vertical);
      }
    }

    // 底部
    rows.push(BOX.bottomLeft + BOX.horizontal.repeat(TERMINAL_WIDTH_COMPACT - 2) + BOX.bottomRight);

    // 统计汇总
    if (categories.length > 0) {
      const totals = categories.reduce(
        (acc, cat) => {
          const stats = categorySummary[cat];
          acc.total += stats.total;
          acc.expired += stats.expired;
          acc.critical += stats.critical;
          acc.warning += stats.warning;
          return acc;
        },
        { total: 0, expired: 0, critical: 0, warning: 0 }
      );

      rows.push('');
      rows.push(this.color(`汇总: 共 ${totals.total} 台 | `, chalk.white) +
        this.color(`${totals.expired} 过期`, chalk.red) +
        this.color(` | ${totals.critical} 紧急`, chalk.hex('#FF8C00')) +
        this.color(` | ${totals.warning} 警告`, chalk.hex('#FFD700')));
    }

    return rows.join('\n');
  }

  /**
   * 风险等级文本（带颜色）
   */
  private riskLevelText(level: RiskLevel): string {
    const text = this.riskLevelLabel(level);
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
   * 风险等级中文标签
   */
  private riskLevelLabel(level: RiskLevel): string {
    switch (level) {
      case RiskLevel.Critical:
        return '危急';
      case RiskLevel.High:
        return '高';
      case RiskLevel.Medium:
        return '中';
      case RiskLevel.Low:
        return '低';
      default:
        return '?';
    }
  }
}

// 导出单例方法，方便直接调用
export function renderCompactView(alertSummary: AlertSummary): string {
  const renderer = new AlertViewRenderer();
  return renderer.renderCompactView(alertSummary);
}

export function renderExpiredView(equipmentList: EquipmentWithStatus[]): string {
  const renderer = new AlertViewRenderer();
  return renderer.renderExpiredView(equipmentList);
}

export function renderCriticalView(equipmentList: EquipmentWithStatus[]): string {
  const renderer = new AlertViewRenderer();
  return renderer.renderCriticalView(equipmentList);
}

export function renderDriftView(driftEquipments: EquipmentWithStatus[]): string {
  const renderer = new AlertViewRenderer();
  return renderer.renderDriftView(driftEquipments);
}

export function renderCategoryBreakdown(categorySummary: Record<string, {
  total: number;
  expired: number;
  warning: number;
  critical: number;
}>): string {
  const renderer = new AlertViewRenderer();
  return renderer.renderCategoryBreakdown(categorySummary);
}
