import { afterEach, describe, expect, it } from 'vitest';
import { detectStack, detectStackFromPackage } from '../src/stack.js';
import { cleanupRepos, makeRepo } from './helpers.js';

afterEach(cleanupRepos);

const pkg = (
  dependencies: Record<string, string>,
  devDependencies: Record<string, string> = {},
) => ({
  scripts: {},
  dependencies,
  devDependencies,
});

describe('stack detection', () => {
  it('detects frameworks from dependencies', () => {
    expect(
      detectStackFromPackage(
        pkg(
          { '@nestjs/core': '^10', '@nestjs/typeorm': '^10', express: '^4' },
          { typescript: '^5' },
        ),
      ),
    ).toEqual(['typescript', 'nestjs', 'express', 'typeorm']);
    expect(detectStackFromPackage(pkg({ react: '^18', 'react-router-dom': '^6' }))).toEqual([
      'react',
      'react-router',
    ]);
    expect(detectStackFromPackage(pkg({ 'sequelize-typescript': '^2' }))).toEqual(['sequelize']);
  });

  it('infers typescript from file extensions', () => {
    expect(detectStackFromPackage(undefined, ['src/a.ts'])).toEqual(['typescript']);
    expect(detectStackFromPackage(undefined, ['src/a.js'])).toEqual([]);
  });

  it('reads package.json and tolerates a broken one', async () => {
    const ok = await makeRepo({
      'package.json': JSON.stringify({ name: 'demo', dependencies: { express: '4' } }),
    });
    const info = await detectStack(ok);
    expect(info.pkg?.name).toBe('demo');
    expect(info.stack).toEqual(['express']);

    const broken = await makeRepo({ 'package.json': '{' });
    expect((await detectStack(broken)).stack).toEqual([]);
  });
});
