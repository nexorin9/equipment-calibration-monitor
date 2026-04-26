# 示例数据说明

本目录包含用于演示和测试的示例医疗设备台账数据。

## 文件说明

| 文件 | 说明 |
|------|------|
| `sample-equipment.csv` | 设备台账示例数据 |
| `sample-calibration-history.csv` | 历史校准偏差记录示例数据 |
| `test-equipment.xlsx` | Excel 格式测试数据（供内部测试用）|

## sample-equipment.csv 字段说明

| CSV 列名 | 对应属性 | 说明 | 必填 |
|----------|----------|------|------|
| 设备编号 | id | 设备唯一标识 | 是 |
| 设备名称 | name | 设备名称 | 是 |
| 型号 | model | 设备型号 | 否 |
| 类别 | category | 设备类别（监护仪/输液泵/呼吸机/注射泵/心电图机等） | 否 |
| 位置 | location | 设备所在位置 | 否 |
| 上次检定日期 | lastCalibrationDate | 最近一次检定日期（YYYY-MM-DD） | 是 |
| 检定周期(天) | calibrationIntervalDays | 检定周期天数，默认 365 | 否 |
| 下次检定到期日 | nextCalibrationDue | 下次检定到期日期（YYYY-MM-DD），不填则自动计算 | 否 |

### 类别默认值

| 类别 | 默认检定周期（天） |
|------|-------------------|
| 监护仪 | 365 |
| 输液泵 | 365 |
| 呼吸机 | 365 |
| 注射泵 | 365 |
| 心电图机 | 365 |
| 除颤仪 | 365 |
| 麻醉机 | 365 |
| 血液透析机 | 365 |
| 婴儿培养箱 | 365 |
| 血糖仪 | 180 |
| 血压计 | 365 |
| 体温计 | 365 |
| 心电监护仪 | 365 |
| 移动护理 | 365 |

### 示例数据状态分布（基于 2026-04-18）

- **已过期**：3 台（下次检定到期日 < 2026-04-18）
- **紧急临界**：2 台（距到期 ≤7 天）
- **一般警告**：6 台（距到期 ≤30 天）
- **正常**：9 台（距到期 >30 天）

## sample-calibration-history.csv 字段说明

| CSV 列名 | 说明 | 必填 |
|----------|------|------|
| equipmentId | 设备编号（对应设备台账中的 id） | 是 |
| recordDate | 校准记录日期（YYYY-MM-DD） | 是 |
| deviationValue | 校准偏差值（数值） | 是 |
| inspector | 检定员姓名 | 否 |
| notes | 备注说明 | 否 |

### 漂移检测说明

SPC 控制图漂移检测规则：
- **Critical**：任一偏差超出 UCL（均值+3σ）或 LCL（均值-3σ）
- **Warning**：连续 6 点上升或下降趋势
- **Ok**：偏差在控制限内且无明显趋势

### 示例数据漂移分布

- **正常漂移**：大部分设备偏差在 ±0.05 范围内
- **需关注**：EQ-MON-003、EQ-INJ-001、EQ-VEN-001、EQ-ECG-002 显示轻微上升趋势
- **异常漂移**：EQ-ECG-002 最新记录偏差达 0.14，可能触发 Critical 告警

## 使用示例

```bash
# 使用示例数据运行
node dist/cli.js -f data/sample-equipment.csv -h data/sample-calibration-history.csv

# 仅查看设备状态
node dist/cli.js -f data/sample-equipment.csv

# 导出告警清单
node dist/cli.js -f data/sample-equipment.csv -o alerts.csv
```
