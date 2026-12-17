import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ConfigError,
  defaultConfig,
  loadConfig,
  parseConfig,
  writeInitConfig,
} from '../src/config.js';
import { cleanupRepos, makeRepo } from './helpers.js';

afterEach(cleanupRepos);

describe('config', () => {
  it('returns defaults when no config file exists', async () => {
    const dir = await makeRepo({});
    const loaded = await loadConfig(dir);
    expect(loaded.config).toEqual(defaultConfig());
    expect(loaded.path).toBeUndefined();
    expect(loaded.config.llm.enabled).toBe(false);
  });

  it('merges a config file over the defaults', async () => {
    const dir = await makeRepo({
      'mapdoc.config.json': JSON.stringify({ outDir: 'documentation/', exclude: ['scripts/**'] }),
    });
    const loaded = await loadConfig(dir);
    expect(loaded.config.outDir).toBe('documentation');
    expect(loaded.config.exclude).toEqual(['scripts/**']);
    expect(loaded.config.include).toEqual(['**/*']);
  });

  it('warns about unknown keys', () => {
    const { warnings } = parseConfig({ outdir: 'x', llm: { temperature: 1 } });
    expect(warnings).toHaveLength(2);
  });

  it('rejects invalid values', () => {
    expect(() => parseConfig({ include: 'src' })).toThrow(ConfigError);
    expect(() => parseConfig({ outDir: '../elsewhere' })).toThrow(/inside the repo/);
    expect(() => parseConfig({ llm: { provider: 'gemini' } })).toThrow(/provider/);
    expect(() => parseConfig([])).toThrow(ConfigError);
  });

  it('refuses secrets in the config file', () => {
    expect(() => parseConfig({ llm: { apiKey: 'sk-123' } })).toThrow(/apiKeyEnv/);
    expect(() => parseConfig({ llm: { apiKeyEnv: 'sk-ant-abc-123' } })).toThrow(/variable name/);
    expect(parseConfig({ llm: { apiKeyEnv: 'MY_KEY' } }).config.llm.apiKeyEnv).toBe('MY_KEY');
  });

  it('reports JSON parse errors with the file name', async () => {
    const dir = await makeRepo({ 'mapdoc.config.json': '{ nope' });
    await expect(loadConfig(dir)).rejects.toThrow(/mapdoc\.config\.json/);
  });

  it('fails when an explicit config path is missing', async () => {
    const dir = await makeRepo({});
    await expect(loadConfig(dir, 'custom.json')).rejects.toThrow(/not found/);
  });

  it('init writes a loadable config and refuses to overwrite', async () => {
    const dir = await makeRepo({});
    const file = await writeInitConfig(dir);
    expect(path.basename(file)).toBe('mapdoc.config.json');
    const loaded = await loadConfig(dir);
    expect(loaded.warnings).toEqual([]);
    expect(loaded.config.llm.enabled).toBe(false);
    await expect(writeInitConfig(dir)).rejects.toThrow(/already exists/);
    await writeInitConfig(dir, true);
    expect(JSON.parse(await readFile(file, 'utf8')).outDir).toBe('docs');
  });
});
