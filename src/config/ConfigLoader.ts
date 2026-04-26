/**
 * 配置文件加载器
 * 支持从 YAML/JSON 文件加载默认配置
 * 配置文件路径优先级：~/.eq-cal-monitor/config.yaml 或 ./config.yaml
 */

import fs from 'fs';
import path from 'path';
import os from 'os';
import yaml from 'js-yaml';

// 配置类型定义
export interface CategoryConfig {
  defaultIntervalDays?: number;
  warningThreshold?: number;
  criticalThreshold?: number;
}

export interface Config {
  defaultWarningThresholdDays: number;
  defaultCriticalThresholdDays: number;
  defaultView: 'full' | 'compact' | 'expired' | 'critical' | 'drift';
  categories: Record<string, CategoryConfig>;
}

// 默认配置
const DEFAULT_CONFIG: Config = {
  defaultWarningThresholdDays: 30,
  defaultCriticalThresholdDays: 7,
  defaultView: 'full',
  categories: {
    '监护仪': { defaultIntervalDays: 365, warningThreshold: 30, criticalThreshold: 7 },
    '输液泵': { defaultIntervalDays: 365, warningThreshold: 30, criticalThreshold: 7 },
    '呼吸机': { defaultIntervalDays: 365, warningThreshold: 30, criticalThreshold: 7 },
    '注射泵': { defaultIntervalDays: 365, warningThreshold: 30, criticalThreshold: 7 },
    '心电图机': { defaultIntervalDays: 365, warningThreshold: 30, criticalThreshold: 7 },
  },
};

/**
 * 获取用户配置目录路径
 */
function getUserConfigDir(): string {
  return path.join(os.homedir(), '.eq-cal-monitor');
}

/**
 * 获取可能的配置文件路径列表
 * 按优先级排序
 */
function getConfigPaths(configPath?: string): string[] {
  const paths: string[] = [];

  // 如果显式指定了配置文件路径，优先使用
  if (configPath) {
    paths.push(configPath);
  }

  // 用户目录下的配置文件
  paths.push(path.join(getUserConfigDir(), 'config.yaml'));
  paths.push(path.join(getUserConfigDir(), 'config.json'));

  // 当前目录下的配置文件
  paths.push('./config.yaml');
  paths.push('./config.json');

  return paths;
}

/**
 * 尝试从指定路径加载配置文件
 * @returns 解析后的配置对象，如果加载失败返回 null
 */
function tryLoadConfigFile(filePath: string): Partial<Config> | null {
  try {
    if (!fs.existsSync(filePath)) {
      return null;
    }

    const ext = path.extname(filePath).toLowerCase();
    const content = fs.readFileSync(filePath, 'utf-8');

    if (ext === '.yaml' || ext === '.yml') {
      return yaml.load(content) as Partial<Config>;
    } else if (ext === '.json') {
      return JSON.parse(content) as Partial<Config>;
    }

    return null;
  } catch (error) {
    // 文件存在但解析失败，静默忽略
    return null;
  }
}

/**
 * 深度合并配置对象
 * source 中的值会覆盖 target 中的值
 */
function mergeConfig(target: Partial<Config>, source: Partial<Config>): Partial<Config> {
  const result: Partial<Config> = { ...target };

  if (source.defaultWarningThresholdDays !== undefined) {
    result.defaultWarningThresholdDays = source.defaultWarningThresholdDays;
  }
  if (source.defaultCriticalThresholdDays !== undefined) {
    result.defaultCriticalThresholdDays = source.defaultCriticalThresholdDays;
  }
  if (source.defaultView !== undefined) {
    result.defaultView = source.defaultView;
  }
  if (source.categories) {
    result.categories = { ...(result.categories || {}), ...source.categories };
  }

  return result;
}

/**
 * 验证配置值类型
 */
function validateConfig(config: Partial<Config>): void {
  if (config.defaultWarningThresholdDays !== undefined) {
    if (typeof config.defaultWarningThresholdDays !== 'number' || config.defaultWarningThresholdDays < 0) {
      throw new Error(`配置项 defaultWarningThresholdDays 必须是正数，当前值：${config.defaultWarningThresholdDays}`);
    }
  }

  if (config.defaultCriticalThresholdDays !== undefined) {
    if (typeof config.defaultCriticalThresholdDays !== 'number' || config.defaultCriticalThresholdDays < 0) {
      throw new Error(`配置项 defaultCriticalThresholdDays 必须是正数，当前值：${config.defaultCriticalThresholdDays}`);
    }
  }

  if (config.defaultView !== undefined) {
    const validViews = ['full', 'compact', 'expired', 'critical', 'drift'];
    if (!validViews.includes(config.defaultView)) {
      throw new Error(`配置项 defaultView 必须是以下值之一：${validViews.join('/')}`);
    }
  }
}

/**
 * 加载配置文件
 * @param configPath - 可选的显式配置文件路径
 * @returns 合并后的配置对象
 *
 * 加载优先级（后面的会覆盖前面的）：
 * 1. 内置默认配置
 * 2. 用户目录配置文件（~/.eq-cal-monitor/config.yaml 或 config.json）
 * 3. 当前目录配置文件（./config.yaml 或 config.json）
 * 4. 显式指定的配置文件路径
 */
export function loadConfig(configPath?: string): Config {
  let mergedConfig: Partial<Config> = {};

  // 获取所有可能的配置文件路径
  const configPaths = getConfigPaths(configPath);

  // 按优先级从低到高加载并合并配置
  for (const configFilePath of configPaths) {
    const fileConfig = tryLoadConfigFile(configFilePath);
    if (fileConfig) {
      mergedConfig = mergeConfig(mergedConfig, fileConfig);
    }
  }

  // 验证配置值
  validateConfig(mergedConfig);

  // 合并到默认配置
  const finalConfig: Config = {
    defaultWarningThresholdDays: mergedConfig.defaultWarningThresholdDays ?? DEFAULT_CONFIG.defaultWarningThresholdDays,
    defaultCriticalThresholdDays: mergedConfig.defaultCriticalThresholdDays ?? DEFAULT_CONFIG.defaultCriticalThresholdDays,
    defaultView: mergedConfig.defaultView ?? DEFAULT_CONFIG.defaultView,
    categories: { ...DEFAULT_CONFIG.categories, ...(mergedConfig.categories || {}) },
  };

  return finalConfig;
}

/**
 * 获取配置文件的默认搜索路径说明
 */
export function getConfigSearchPaths(): string[] {
  return [
    '~/.eq-cal-monitor/config.yaml',
    '~/.eq-cal-monitor/config.json',
    './config.yaml',
    './config.json',
  ];
}
