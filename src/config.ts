import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CONFIG_FILE, DEFAULT_OUT_DIR } from './constants.js';

export type ProviderName = 'anthropic' | 'openai' | 'ollama';

export interface LlmConfig {
  enabled: boolean;
  provider: ProviderName;
  model?: string;
  apiKeyEnv?: string;
  baseUrl?: string;
}

export interface MapdocConfig {
  include: string[];
  exclude: string[];
  outDir: string;
  llm: LlmConfig;
}

export interface LoadedConfig {
  config: MapdocConfig;
  path?: string;
  warnings: string[];
}

export class ConfigError extends Error {
  override name = 'ConfigError';
}

const PROVIDERS: readonly ProviderName[] = ['anthropic', 'openai', 'ollama'];
const TOP_KEYS = ['$schema', 'include', 'exclude', 'outDir', 'llm'];
const LLM_KEYS = ['enabled', 'provider', 'model', 'apiKeyEnv', 'baseUrl'];
const SECRET_KEY = /^(api[-_]?key|key|token|secret|password)$/i;

export function defaultConfig(): MapdocConfig {
  return {
    include: ['**/*'],
    exclude: [],
    outDir: DEFAULT_OUT_DIR,
    llm: { enabled: false, provider: 'anthropic' },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.some((v) => typeof v !== 'string' || v.trim() === '')) {
    throw new ConfigError(`"${field}" must be an array of non-empty strings`);
  }
  return value as string[];
}

function optionalString(value: unknown, field: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ConfigError(`"${field}" must be a non-empty string`);
  }
  return value;
}

function parseLlm(raw: unknown, warnings: string[]): LlmConfig {
  const base = defaultConfig().llm;
  if (raw === undefined) return base;
  if (!isRecord(raw)) throw new ConfigError('"llm" must be an object');

  for (const key of Object.keys(raw)) {
    if (SECRET_KEY.test(key)) {
      throw new ConfigError(
        `"llm.${key}" looks like a secret. Do not put keys in the config file: set "llm.apiKeyEnv" to the name of an environment variable instead`,
      );
    }
    if (!LLM_KEYS.includes(key)) warnings.push(`Unknown config key "llm.${key}" was ignored`);
  }

  const enabled = raw.enabled ?? base.enabled;
  if (typeof enabled !== 'boolean') throw new ConfigError('"llm.enabled" must be true or false');

  const provider = raw.provider ?? base.provider;
  if (typeof provider !== 'string' || !PROVIDERS.includes(provider as ProviderName)) {
    throw new ConfigError(`"llm.provider" must be one of: ${PROVIDERS.join(', ')}`);
  }

  const apiKeyEnv = optionalString(raw.apiKeyEnv, 'llm.apiKeyEnv');
  if (apiKeyEnv !== undefined && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(apiKeyEnv)) {
    throw new ConfigError('"llm.apiKeyEnv" must be an environment variable name, not a key value');
  }

  return {
    enabled,
    provider: provider as ProviderName,
    model: optionalString(raw.model, 'llm.model'),
    apiKeyEnv,
    baseUrl: optionalString(raw.baseUrl, 'llm.baseUrl'),
  };
}

export function parseConfig(raw: unknown): { config: MapdocConfig; warnings: string[] } {
  if (!isRecord(raw)) throw new ConfigError('Config must be a JSON object');
  const warnings: string[] = [];
  for (const key of Object.keys(raw)) {
    if (!TOP_KEYS.includes(key)) warnings.push(`Unknown config key "${key}" was ignored`);
  }

  const defaults = defaultConfig();
  const outDir = optionalString(raw.outDir, 'outDir') ?? defaults.outDir;
  if (path.isAbsolute(outDir) || outDir.split(/[\\/]/).includes('..')) {
    throw new ConfigError('"outDir" must be a relative path inside the repo');
  }

  return {
    config: {
      include: raw.include === undefined ? defaults.include : stringArray(raw.include, 'include'),
      exclude: raw.exclude === undefined ? defaults.exclude : stringArray(raw.exclude, 'exclude'),
      outDir: outDir.replace(/\\/g, '/').replace(/\/+$/, ''),
      llm: parseLlm(raw.llm, warnings),
    },
    warnings,
  };
}

export async function loadConfig(cwd: string, explicitPath?: string): Promise<LoadedConfig> {
  const file = explicitPath ? path.resolve(cwd, explicitPath) : path.join(cwd, CONFIG_FILE);
  if (!existsSync(file)) {
    if (explicitPath) throw new ConfigError(`Config file not found: ${file}`);
    return { config: defaultConfig(), warnings: [] };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(file, 'utf8'));
  } catch (err) {
    throw new ConfigError(`Could not parse ${path.basename(file)}: ${(err as Error).message}`);
  }
  try {
    return { ...parseConfig(raw), path: file };
  } catch (err) {
    if (err instanceof ConfigError) {
      throw new ConfigError(`${path.basename(file)}: ${err.message}`);
    }
    throw err;
  }
}

export async function writeInitConfig(cwd: string, force = false): Promise<string> {
  const file = path.join(cwd, CONFIG_FILE);
  if (existsSync(file) && !force) {
    throw new ConfigError(`${CONFIG_FILE} already exists. Use --force to overwrite it`);
  }
  const config = defaultConfig();
  const body = {
    include: config.include,
    exclude: ['**/*.test.*', '**/*.spec.*', 'coverage/**'],
    outDir: config.outDir,
    llm: { ...config.llm, model: undefined, apiKeyEnv: 'ANTHROPIC_API_KEY' },
  };
  await writeFile(file, JSON.stringify(body, null, 2) + '\n', 'utf8');
  return file;
}
