# Medical Equipment Calibration Status Edge Monitoring CLI Tool

A lightweight edge CLI program that monitors the calibration status and expiration dates of medical equipment (monitors, infusion pumps, ventilators, etc.) across the hospital, providing advance warnings before equipment department recall inspections, with terminal color-coded status panel output and CSV inventory list of equipment due for inspection.

## Features

- Import equipment ledgers in CSV/Excel format
- Automatic calculation of calibration expiration status (Ok/Warning/Critical/Expired)
- SPC control chart drift detection
- Terminal color-coded status panel output
- CSV/JSON alert list export
- Configurable threshold settings

## Supported Equipment Types

- Patient Monitors
- Infusion Pumps
- Ventilators
- Syringe Pumps
- Electrocardiographs

## Tech Stack

- Node.js / TypeScript
- No external database dependency, pure file-driven

## Installation

```bash
npm install
npm run build
npm link  # Create global command
```

## Usage

### Basic Usage

```bash
eq-cal-monitor -f ./data/sample-equipment.csv
```

### With Historical Calibration Data (SPC Drift Detection)

```bash
eq-cal-monitor -f ./data/sample-equipment.csv --history ./data/sample-calibration-history.csv
```

### Custom Thresholds

```bash
eq-cal-monitor -f ./data/sample-equipment.csv --warning-threshold 30 --critical-threshold 7
```

### Export Alert List

```bash
# Export CSV
eq-cal-monitor -f ./data/sample-equipment.csv -o alerts.csv

# Export JSON
eq-cal-monitor -f ./data/sample-equipment.csv --json-output report.json
```

### View Modes

```bash
# Show alert summary only (compact view)
eq-cal-monitor -f ./data/sample-equipment.csv --view compact

# Show expired equipment only
eq-cal-monitor -f ./data/sample-equipment.csv --view expired

# Show critical equipment only
eq-cal-monitor -f ./data/sample-equipment.csv --view critical

# Show drift equipment only
eq-cal-monitor -f ./data/sample-equipment.csv --view drift
```

## Data Format

### Equipment Ledger CSV

| Field | Description | Required |
|-------|-------------|----------|
| Equipment ID | Unique identifier | Yes |
| Equipment Name | Equipment name | Yes |
| Model | Equipment model | No |
| Category | Equipment category | No |
| Location | Installation location | No |
| Last Calibration Date | YYYY-MM-DD | Yes |
| Calibration Interval (days) | Calibration interval | No |
| Next Calibration Due Date | YYYY-MM-DD | No |

### Historical Calibration Records CSV

| Field | Description | Required |
|-------|-------------|----------|
| Equipment ID | Associated equipment | Yes |
| Calibration Date | YYYY-MM-DD | Yes |
| Deviation Value | Calibration deviation | Yes |

## Output Description

### Status Icons and Colors

| Icon | Color | Status | Meaning |
|------|-------|--------|---------|
| ✅ | Green | Ok | Calibration normal, >30 days until expiration |
| ⚡ | Yellow | Warning | ≤30 days until expiration, attention needed |
| ⚠️ | Orange | Critical | ≤7 days until expiration, urgent action required |
| ❌ | Red | Expired | Past calibration expiration date |

### Drift Status Icons

| Icon | Color | Status | Meaning |
|------|-------|--------|---------|
| ➖ | Gray | Ok | Deviation within control limits |
| 📈 | Red | Critical | Deviation exceeds control limits (out of tolerance) |
| 📉 | Yellow | Warning | 6 consecutive points trending drift |

### Risk Level Description

| Risk Level | Color | Criteria |
|------------|-------|----------|
| Low | Green | >30 days until expiration, no SPC drift |
| Medium | Gold | 7-30 days until expiration |
| High | Orange | <7 days until expiration, or drift detected |
| Critical | Red | Expired |

### Terminal Table Field Description

| Column | Description |
|--------|-------------|
| Status | Equipment calibration status icon |
| Equipment Name | Name from equipment ledger |
| Model | Equipment model (optional) |
| Category | Equipment category: monitor/infusion pump/ventilator etc. |
| Location | Installation location (e.g., ICU-01 bed) |
| Days Until Due | Days until next calibration (negative if expired) |
| Drift | SPC control chart drift status |
| Risk | Overall risk level |

## FAQ

### Q1: Excel file reading fails?
**A:** Ensure the Excel file is in `.xlsx` or `.xls` format, and the first row (header row) contains equipment-related fields. The program automatically searches for worksheets containing the "equipment" keyword, or you can use the `--sheet` parameter to specify a worksheet name.

```bash
eq-cal-monitor -f ./EquipmentLedger.xlsx --sheet "2024 Equipment List"
```

### Q2: Date format not recognized?
**A:** Supported date formats:
- `YYYY-MM-DD` (recommended, e.g., 2024-01-15)
- `YYYY/MM/DD` (e.g., 2024/01/15)
- `DD/MM/YYYY` (e.g., 15/01/2024)
- Excel serial number (e.g., 45319 represents 2024-01-15)

Using other formats may cause date parsing errors. Please convert to `YYYY-MM-DD` format.

### Q3: What threshold settings are recommended?
**A:** Adjust according to your hospital's actual situation:
- `--warning-threshold 30`: Suitable for routine inspections, 30-day advance warning
- `--warning-threshold 14`: Suitable for high-frequency inspection departments (e.g., ICU, operating rooms)
- `--critical-threshold 7`: Default critical threshold for most hospitals
- `--critical-threshold 3`: High-turnover departments or new equipment can shorten to 3 days

Config file example (`~/.eq-cal-monitor/config.yaml`):
```yaml
defaultWarningThresholdDays: 30
defaultCriticalThresholdDays: 7
categories:
  Monitors:
    defaultIntervalDays: 180
    warningThreshold: 30
    criticalThreshold: 7
  Infusion Pumps:
    defaultIntervalDays: 365
    warningThreshold: 14
    criticalThreshold: 3
```

### Q4: Insufficient SPC drift detection data?
**A:** SPC control charts require at least 3 historical calibration records for effective detection. If a device has fewer than 3 historical records, the drift status defaults to "Ok". It is recommended to calibrate key equipment quarterly and record deviation values.

### Q5: Exported CSV shows garbled characters in Excel?
**A:** The program has built-in UTF-8 BOM markers, which Excel usually recognizes correctly. If garbling persists, try:
1. When opening CSV in Excel, select "Import" and specify UTF-8 encoding
2. Or open directly in WPS, which has better compatibility

### Q6: How to automate in scripts?
**A:** Combine with cron (Linux/macOS) or Task Scheduler (Windows) for scheduled execution:

```bash
# Linux/macOS: Run every Monday at 8 AM
0 8 * * 1 /usr/local/bin/eq-cal-monitor -f /path/to/equipment.csv --json-output /path/to/weekly-report.json

# Windows: Run every Monday at 8 AM (create batch file)
schtasks /create /tn "EquipmentCalCheck" /tr "eq-cal-monitor -f C:\equipment.csv --json-output C:\report.json" /sc weekly /d MON /st 08:00
```

## Troubleshooting

### Symptom: "DataLoaderError: File not found" when running
**Solution:** Check if the file path is correct. Note the use of backslashes or escaping on Windows:
```bash
# Correct Windows写法
eq-cal-monitor -f "C:\Users\Admin\equipment.csv"

# Or use forward slashes
eq-cal-monitor -f C:/Users/Admin/equipment.csv
```

### Symptom: "Calibration interval missing" prompt
**Solution:** Ensure the equipment ledger contains the "Calibration Interval (days)" field, or set default values for corresponding categories in the config file.

### Symptom: Garbled text or abnormal colors in terminal
**Solution:** Ensure the terminal supports UTF-8 encoding. On Windows, use Windows Terminal or PowerShell 7+. Use the `--no-color` parameter to disable color output:
```bash
eq-cal-monitor -f ./equipment.csv --no-color
```

### Symptom: All SPC drifts show as normal
**Solution:** Check if the historical calibration records CSV correctly associates equipment IDs (equipmentId), and has ≥3 records per equipment.

## Hospital Equipment Department Daily Inspection Integration Examples

### Scenario: Information Center Operator Daily Inspection

**Goal:** Automatically check hospital-wide equipment status every morning at 8 AM, output brief report to equipment department

**Step 1:** Prepare data file path (assuming equipment department shared directory)
```
S:\EquipmentDept\Ledger\HospitalEquipmentList_2024.csv
```

**Step 2:** Create inspection script `daily-check.bat`
```batch
@echo off
echo [%date% %time%] Starting equipment calibration inspection...
eq-cal-monitor -f "S:\EquipmentDept\Ledger\HospitalEquipmentList_2024.csv" ^
  --history "S:\EquipmentDept\Calibration\DeviationHistory.csv" ^
  --json-output "S:\EquipmentDept\InspectionReports\Daily_%date:~0,4%%date:~5,2%%date:~8,2%.json" ^
  --view compact
echo [%date% %time%] Inspection completed
```

**Step 3:** Set up scheduled task (Windows Task Scheduler)
```
Task Name: Equipment Dept Daily Inspection
Trigger: Daily at 08:00
Action: Start program → cmd.exe
Arguments: /c "D:\Scripts\daily-check.bat"
```

### Scenario: Equipment Department Pre-Inspection Preparation (Hospital Accreditation / Unannounced Inspection)

**Goal:** Generate equipment due for inspection list, categorized for department heads

```bash
# Generate complete alert report (all views)
eq-cal-monitor -f ./Ledger/HospitalEquipment.csv --history ./Calibration/DeviationRecords.csv --json-output PreInspectionReport.json

# Generate expired equipment special list (for Equipment Department Director)
eq-cal-monitor -f ./Ledger/HospitalEquipment.csv --view expired --output ExpiredEquipmentList.csv

# Generate critical equipment list (for department head nurses)
eq-cal-monitor -f ./Ledger/HospitalEquipment.csv --view critical --limit 100 --output CriticalEquipmentList.csv

# Category statistics (for accreditation experts)
eq-cal-monitor -f ./Ledger/HospitalEquipment.csv --view compact
```

### Scenario: New Equipment Inventory Batch Import Verification

**Goal:** Verify ledger format after batch importing new equipment data

```bash
# Verify ledger loads correctly (no output display)
eq-cal-monitor -f ./NewEquipmentLedger.csv --view compact && echo "Format verification passed"

# If historical calibration data exists, verify together
eq-cal-monitor -f ./NewEquipmentLedger.csv --history ./CalibrationDeviation.csv --view drift
```

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
