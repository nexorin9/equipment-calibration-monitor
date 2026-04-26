# 医疗设备检定状态边缘监控 CLI 工具

轻量边缘 CLI 程序，监控全院医疗设备（监护仪、输液泵、呼吸机等）的检定状态和效期，在设备科追检前提前预警，输出终端彩色状态面板 + 待检设备 CSV 清单。

## 功能特性

- 支持 CSV/Excel 格式设备台账导入
- 自动计算检定到期状态（正常/预警/危急/过期）
- SPC 控制图偏差漂移检测
- 终端彩色状态面板输出
- CSV/JSON 告警清单导出
- 支持配置化阈值设置

## 支持的设备类型

- 监护仪
- 输液泵
- 呼吸机
- 注射泵
- 心电图机

## 技术栈

- Node.js / TypeScript
- 无外部数据库依赖，纯文件驱动

## 安装

```bash
npm install
npm run build
npm link  # 建立全局命令
```

## 使用方法

### 基本用法

```bash
eq-cal-monitor -f ./data/sample-equipment.csv
```

### 带历史校准数据（SPC 漂移检测）

```bash
eq-cal-monitor -f ./data/sample-equipment.csv --history ./data/sample-calibration-history.csv
```

### 自定义阈值

```bash
eq-cal-monitor -f ./data/sample-equipment.csv --warning-threshold 30 --critical-threshold 7
```

### 导出告警清单

```bash
# 导出 CSV
eq-cal-monitor -f ./data/sample-equipment.csv -o alerts.csv

# 导出 JSON
eq-cal-monitor -f ./data/sample-equipment.csv --json-output report.json
```

### 选择视图模式

```bash
# 仅显示告警摘要（紧凑视图）
eq-cal-monitor -f ./data/sample-equipment.csv --view compact

# 仅显示过期设备
eq-cal-monitor -f ./data/sample-equipment.csv --view expired

# 仅显示临界设备
eq-cal-monitor -f ./data/sample-equipment.csv --view critical

# 仅显示漂移设备
eq-cal-monitor -f ./data/sample-equipment.csv --view drift
```

## 数据格式

### 设备台账 CSV

| 字段 | 说明 | 必填 |
|------|------|------|
| 设备编号 | 唯一标识 | 是 |
| 设备名称 | 设备名称 | 是 |
| 型号 | 设备型号 | 否 |
| 类别 | 设备类别 | 否 |
| 位置 | 安装位置 | 否 |
| 上次检定日期 | YYYY-MM-DD | 是 |
| 检定周期(天) | 检定周期 | 否 |
| 下次检定到期日 | YYYY-MM-DD | 否 |

### 历史校准记录 CSV

| 字段 | 说明 | 必填 |
|------|------|------|
| 设备编号 | 关联设备 | 是 |
| 检定日期 | YYYY-MM-DD | 是 |
| 偏差值 | 校准偏差 | 是 |

## 输出说明

### 状态图标与颜色

| 图标 | 颜色 | 状态 | 含义 |
|------|------|------|------|
| ✅ | 绿色 | Ok | 检定正常，距到期 >30 天 |
| ⚡ | 黄色 | Warning | 距到期 ≤30 天，需关注 |
| ⚠️ | 橙色 | Critical | 距到期 ≤7 天，紧急需处理 |
| ❌ | 红色 | Expired | 已超过检定到期日 |

### 漂移状态图标

| 图标 | 颜色 | 状态 | 含义 |
|------|------|------|------|
| ➖ | 灰色 | Ok | 偏差在控制限内 |
| 📈 | 红色 | Critical | 偏差超出控制限（超差） |
| 📉 | 黄色 | Warning | 连续 6 点趋势性漂移 |

### 风险等级说明

| 风险等级 | 颜色 | 判断条件 |
|----------|------|----------|
| 低风险 (Low) | 绿色 | 距到期 >30 天，且无 SPC 漂移 |
| 中风险 (Medium) | 金色 | 距到期 7-30 天 |
| 高风险 (High) | 橙色 | 距到期 <7 天，或存在漂移 |
| 危急 (Critical) | 红色 | 已过期 |

### 终端表格字段说明

| 列名 | 说明 |
|------|------|
| 状态 | 设备检定状态图标 |
| 设备名称 | 设备台账中的名称 |
| 型号 | 设备型号（可选） |
| 类别 | 设备类别：监护仪/输液泵/呼吸机等 |
| 位置 | 安装位置（如：ICU-01 床） |
| 距到期 | 距下次检定到期天数（负数表示已过期） |
| 漂移 | SPC 控制图漂移状态 |
| 风险 | 综合风险等级 |

## 常见问题（FAQ）

### Q1: Excel 文件读取失败？
**A:** 确保 Excel 文件格式为 `.xlsx` 或 `.xls`，且第一行（表头行）包含设备相关字段。程序会自动搜索包含"设备"关键字的工作表，也可用 `--sheet` 参数指定具体工作表名。

```bash
eq-cal-monitor -f ./设备台账.xlsx --sheet "2024年设备清单"
```

### Q2: 日期格式不识别？
**A:** 支持以下日期格式：
- `YYYY-MM-DD`（推荐，如：2024-01-15）
- `YYYY/MM/DD`（如：2024/01/15）
- `DD/MM/YYYY`（如：15/01/2024）
- Excel 序列号（如：45319 表示 2024-01-15）

若使用其他格式，可能导致日期解析错误。请优先转换为 `YYYY-MM-DD` 格式。

### Q3: 阈值设置多少合适？
**A:** 建议根据医院实际情况调整：
- `--warning-threshold 30`：适合常规巡检，30 天提前预警
- `--warning-threshold 14`：适合高频巡检科室（如 ICU、手术室）
- `--critical-threshold 7`：绝大多数医院的默认危急阈值
- `--critical-threshold 3`：高周转科室或新设备可缩短至 3 天

配置文件示例（`~/.eq-cal-monitor/config.yaml`）：
```yaml
defaultWarningThresholdDays: 30
defaultCriticalThresholdDays: 7
categories:
  监护仪:
    defaultIntervalDays: 180
    warningThreshold: 30
    criticalThreshold: 7
  输液泵:
    defaultIntervalDays: 365
    warningThreshold: 14
    criticalThreshold: 3
```

### Q4: SPC 漂移检测数据不足？
**A:** SPC 控制图需要至少 3 条历史校准记录才能进行有效检测。若设备历史记录不足 3 条，漂移状态默认显示为"正常（Ok）"。建议每季度对关键设备进行校准并记录偏差值。

### Q5: 导出 CSV 在 Excel 中乱码？
**A:** 程序已内置 UTF-8 BOM 标记，Excel 通常能正确识别。若仍有乱码，可尝试：
1. 用 Excel 打开 CSV 时选择"导入"并指定编码为 UTF-8
2. 或在 WPS 中直接打开，兼容性更好

### Q6: 如何在脚本中自动化运行？
**A:** 可结合 cron（Linux/macOS）或 Task Scheduler（Windows）实现定时执行：

```bash
# Linux/macOS: 每周一早上 8 点执行
0 8 * * 1 /usr/local/bin/eq-cal-monitor -f /path/to/equipment.csv --json-output /path/to/weekly-report.json

# Windows: 每周一早上 8 点执行（创建批处理文件）
schtasks /create /tn "EquipmentCalCheck" /tr "eq-cal-monitor -f C:\equipment.csv --json-output C:\report.json" /sc weekly /d MON /st 08:00
```

## 故障排除

### 症状：运行时报 "DataLoaderError: File not found"
**解决：** 检查文件路径是否正确，注意 Windows 下使用反斜杠或转义：
```bash
# Windows 正确写法
eq-cal-monitor -f "C:\Users\Admin\equipment.csv"

# 或使用正斜杠
eq-cal-monitor -f C:/Users/Admin/equipment.csv
```

### 症状：提示 "Calibration interval missing"
**解决：** 确保设备台账中包含"检定周期(天)"字段，或在配置文件中为对应类别设置默认值。

### 症状：终端显示乱码或颜色异常
**解决：** 确保终端支持 UTF-8 编码，Windows 下可使用 Windows Terminal 或 PowerShell 7+。使用 `--no-color` 参数可禁用彩色输出：
```bash
eq-cal-monitor -f ./equipment.csv --no-color
```

### 症状：SPC 漂移全部显示正常
**解决：** 检查历史校准记录 CSV 是否正确关联设备编号（equipmentId），且记录数 ≥3 条/设备。

## 医院设备科日常巡检集成示例

### 场景：信息科值班员每日巡检

**目标：** 每日早上 8 点自动检查全院设备状态，输出简报发给设备科

**步骤 1：** 准备数据文件路径（假设设备科共享目录）
```
S:\设备科\台账\全院设备清单_2024.csv
```

**步骤 2：** 创建巡检脚本 `daily-check.bat`
```batch
@echo off
echo [%date% %time%] 开始设备检定巡检...
eq-cal-monitor -f "S:\设备科\台账\全院设备清单_2024.csv" ^
  --history "S:\设备科\校准记录\偏差历史.csv" ^
  --json-output "S:\设备科\巡检报告\日报_%date:~0,4%%date:~5,2%%date:~8,2%.json" ^
  --view compact
echo [%date% %time%] 巡检完成
```

**步骤 3：** 设置定时任务（Windows Task Scheduler）
```
任务名：设备科每日巡检
触发器：每天 08:00
操作：启动程序 → cmd.exe
参数：/c "D:\Scripts\daily-check.bat"
```

### 场景：设备科迎检准备（等级评审/飞检）

**目标：** 生成待检设备清单，分类整理给科室负责人

```bash
# 生成完整告警报告（含所有视图）
eq-cal-monitor -f ./台账/全院设备.csv --history ./校准/偏差记录.csv --json-output 迎检报告.json

# 生成过期设备专项清单（给设备科科长）
eq-cal-monitor -f ./台账/全院设备.csv --view expired --output 过期设备清单.csv

# 生成临界设备清单（给各科室护士长）
eq-cal-monitor -f ./台账/全院设备.csv --view critical --limit 100 --output 临界设备清单.csv

# 按类别统计（给评审专家看）
eq-cal-monitor -f ./台账/全院设备.csv --view compact
```

### 场景：新设备入库批量导入验证

**目标：** 批量导入新设备数据后，验证台账格式正确

```bash
# 验证台账可正常加载（不显示输出）
eq-cal-monitor -f ./新设备台账.csv --view compact && echo "格式验证通过"

# 若有历史校准数据，一并验证
eq-cal-monitor -f ./新设备台账.csv --history ./校准偏差.csv --view drift
```

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
