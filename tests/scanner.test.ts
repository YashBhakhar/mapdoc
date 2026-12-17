import { afterEach, describe, expect, it } from 'vitest';
import { isSecretFile, scanRepo } from '../src/scanner.js';
import { cleanupRepos, makeRepo } from './helpers.js';

afterEach(cleanupRepos);

describe('scanner', () => {
  it('respects root and nested .gitignore files, including negation', async () => {
    const dir = await makeRepo({
      '.gitignore': 'dist/\n*.log\n',
      'src/index.ts': '',
      'src/debug.log': '',
      'dist/index.js': '',
      'packages/a/.gitignore': 'generated/\n!keep.log\n',
      'packages/a/src/a.ts': '',
      'packages/a/generated/out.ts': '',
      'packages/a/keep.log': '',
    });
    const { files } = await scanRepo({ cwd: dir });
    expect(files).toEqual([
      '.gitignore',
      'packages/a/.gitignore',
      'packages/a/keep.log',
      'packages/a/src/a.ts',
      'src/index.ts',
    ]);
  });

  it('always skips node_modules, .git, the cache dir and the output dir', async () => {
    const dir = await makeRepo({
      'index.js': '',
      'node_modules/x/index.js': '',
      '.git/HEAD': '',
      '.mapdoc-cache/a.json': '',
      'docs/index.md': '',
    });
    const { files } = await scanRepo({ cwd: dir, outDir: 'docs' });
    expect(files).toEqual(['index.js']);
  });

  it('never lists real env or key files but keeps .env.example', async () => {
    const dir = await makeRepo({
      '.env': 'SECRET=1',
      '.env.local': 'SECRET=1',
      '.env.production': 'SECRET=1',
      '.env.example': 'SECRET=',
      'config/.env.sample': 'X=',
      'certs/server.pem': '',
      'app.ts': '',
    });
    const { files } = await scanRepo({ cwd: dir });
    expect(files).toEqual(['.env.example', 'app.ts', 'config/.env.sample']);
  });

  it('applies include and exclude globs', async () => {
    const dir = await makeRepo({
      'src/a.ts': '',
      'src/a.test.ts': '',
      'scripts/b.ts': '',
    });
    const { files } = await scanRepo({ cwd: dir, include: ['src/**'], exclude: ['**/*.test.ts'] });
    expect(files).toEqual(['src/a.ts']);
  });

  it('classifies secret file names', () => {
    expect(isSecretFile('.env')).toBe(true);
    expect(isSecretFile('apps/api/.env.development')).toBe(true);
    expect(isSecretFile('.env.example')).toBe(false);
    expect(isSecretFile('.env.template')).toBe(false);
    expect(isSecretFile('id_rsa')).toBe(true);
    expect(isSecretFile('src/env.ts')).toBe(false);
  });
});
