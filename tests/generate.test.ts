import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { generate } from '../src/generate.js';
import { buildTree, renderTree } from '../src/writers/structure.js';
import { cleanupRepos, makeRepo } from './helpers.js';

afterEach(cleanupRepos);

describe('generate', () => {
  it('writes structure.md into the output dir', async () => {
    const dir = await makeRepo({
      'package.json': JSON.stringify({ dependencies: { express: '4' } }),
      'src/app.ts': '',
      'src/routes/users.ts': '',
      '.env': 'TOKEN=abc',
    });
    const result = await generate({ cwd: dir });
    expect(result.written).toEqual(['docs/structure.md']);
    const md = await readFile(path.join(dir, 'docs/structure.md'), 'utf8');
    expect(md).toContain('# Repository structure');
    expect(md).toContain('express');
    expect(md).toContain('    users.ts');
    expect(md).not.toContain('.env');
    expect(md).not.toContain('abc');
  });

  it('honours --out and --dry-run', async () => {
    const dir = await makeRepo({ 'a.js': '' });
    const result = await generate({ cwd: dir, outDir: 'out', dryRun: true });
    expect(result.written).toEqual([]);
    expect(result.docs.map((d) => d.path)).toEqual(['structure.md']);
    expect(existsSync(path.join(dir, 'out'))).toBe(false);
  });

  it('does not rescan its own output on a second run', async () => {
    const dir = await makeRepo({ 'a.js': '' });
    await generate({ cwd: dir });
    const second = await generate({ cwd: dir });
    expect(second.fileCount).toBe(1);
  });

  it('renders nested trees with folders first', () => {
    const lines = renderTree(buildTree(['b.ts', 'src/z.ts', 'src/lib/a.ts']));
    expect(lines).toEqual(['src/', '  lib/', '    a.ts', '  z.ts', 'b.ts']);
  });
});
