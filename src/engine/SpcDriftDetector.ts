/**
 * SPC 控制图偏差漂移检测器
 * 使用 X-bar/S 控制图从历史校准偏差数据中检测统计漂移
 */

import {
  CalibrationRecord,
  ControlLimits,
  DriftStatus,
  Equipment,
  StatResult
} from '../types.js';

/**
 * 计算基本统计量
 * @param values 数值数组
 * @returns 统计结果（均值、标准差、最小值、最大值）
 */
export function calculateStats(values: number[]): StatResult {
  if (values.length === 0) {
    return { mean: 0, stdDev: 0, min: 0, max: 0 };
  }

  const n = values.length;
  const sum = values.reduce((acc, val) => acc + val, 0);
  const mean = sum / n;

  // 样本标准差（n-1 自由度）
  const squaredDiffs = values.map(val => Math.pow(val - mean, 2));
  const variance = squaredDiffs.reduce((acc, val) => acc + val, 0) / (n - 1);
  const stdDev = Math.sqrt(variance);

  const min = Math.min(...values);
  const max = Math.max(...values);

  return { mean, stdDev, min, max };
}

/**
 * 识别并排除异常值（超出 mean ± 4σ 的点）
 * @param values 数值数组
 * @param mean 均值
 * @param stdDev 标准差
 * @returns 过滤后的数值数组（排除异常值）
 */
function filterOutliers(values: number[], mean: number, stdDev: number): number[] {
  if (stdDev === 0) {
    // 标准差为0时，无异常值（所有点相同）
    return [...values];
  }
  const threshold = 4 * stdDev;
  return values.filter(val => Math.abs(val - mean) <= threshold);
}

/**
 * 从校准记录中提取偏差值数组
 * @param records 校准记录数组
 * @returns 偏差值数组（按日期升序排列）
 */
function extractDeviationValues(records: CalibrationRecord[]): number[] {
  return records
    .slice()
    .sort((a, b) => new Date(a.recordDate).getTime() - new Date(b.recordDate).getTime())
    .map(r => r.deviationValue);
}

/**
 * 构建 SPC 控制图
 * @param records 校准记录数组
 * @returns 控制图限界（UCL, LCL, CL, mean, stdDev）
 */
export function buildControlChart(records: CalibrationRecord[]): ControlLimits {
  const values = extractDeviationValues(records);
  const n = values.length;

  if (n === 0) {
    return { ucl: 0, lcl: 0, cl: 0, mean: 0, stdDev: 0 };
  }

  // 第一步：计算初始均值和标准差
  let initialStats = calculateStats(values);
  let { mean, stdDev } = initialStats;

  // 第二步：排除异常值（4σ 准则），重新计算均值和标准差
  const filteredValues = filterOutliers(values, mean, stdDev);

  // 如果过滤后还有足够的数据点，重新计算
  if (filteredValues.length >= 3) {
    const filteredStats = calculateStats(filteredValues);
    mean = filteredStats.mean;
    stdDev = filteredStats.stdDev;
  }

  // 第三步：计算控制限界（3σ 准则）
  const ucl = mean + 3 * stdDev;
  const lcl = mean - 3 * stdDev;
  const cl = mean; // 中心线 = 均值

  return { ucl, lcl, cl, mean, stdDev };
}

/**
 * 检测趋势：判断是否有连续n点单调递增/递减
 * @param values 数值数组
 * @param n 连续点数阈值（默认6）
 * @returns 趋势方向：'up' | 'down' | null
 */
function detectTrend(values: number[], n: number = 6): 'up' | 'down' | null {
  if (values.length < n) {
    return null;
  }

  let consecutiveUp = 1;
  let consecutiveDown = 1;

  for (let i = 1; i < values.length; i++) {
    if (values[i] > values[i - 1]) {
      consecutiveUp++;
      consecutiveDown = 1;
    } else if (values[i] < values[i - 1]) {
      consecutiveDown++;
      consecutiveUp = 1;
    } else {
      consecutiveUp = 1;
      consecutiveDown = 1;
    }

    if (consecutiveUp >= n) return 'up';
    if (consecutiveDown >= n) return 'down';
  }

  return null;
}

/**
 * 使用 SPC 控制图检测漂移状态
 * @param records 校准记录数组
 * @param controlLimits 可选的自定义控制限界
 * @returns 漂移状态
 */
export function detectDrift(
  records: CalibrationRecord[],
  controlLimits?: ControlLimits
): DriftStatus {
  // 数据不足：少于3条记录，无法进行统计检测
  if (!records || records.length < 3) {
    return DriftStatus.Ok;
  }

  // 按日期排序
  const sortedRecords = records.slice().sort(
    (a, b) => new Date(a.recordDate).getTime() - new Date(b.recordDate).getTime()
  );

  // 获取控制限界
  const limits = controlLimits ?? buildControlChart(sortedRecords);
  const values = sortedRecords.map(r => r.deviationValue);

  // 规则1：检查是否有任何点超出控制限界
  for (const deviation of values) {
    if (deviation > limits.ucl || deviation < limits.lcl) {
      return DriftStatus.Critical;
    }
  }

  // 规则2：检查是否有连续6点上升/下降趋势（Western Electric Rules）
  const trend = detectTrend(values, 6);
  if (trend === 'up' || trend === 'down') {
    return DriftStatus.Warning;
  }

  return DriftStatus.Ok;
}

/**
 * 计算单台设备的漂移状态
 * @param equipment 设备信息
 * @returns 漂移状态
 */
export function calculateDriftStatusForEquipment(equipment: Equipment): DriftStatus {
  const history = equipment.calibrationDeviationHistory;

  // 无历史记录或记录少于3条：数据不足，返回Ok
  if (!history || history.length < 3) {
    return DriftStatus.Ok;
  }

  return detectDrift(history);
}
