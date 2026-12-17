import { readFile } from 'node:fs/promises';
import path from 'node:path';
import fg from 'fast-glob';
import ignore, { type Ignore } from 'ignore';
import { ALWAYS_IGNORED } from './constants.js';

export interface ScanOptions {
  cwd: string;
  include?: string[];
  exclude?: string[];
  outDir?: string;
}

export interface ScanResult {
  root: string;
  files: string[];
}

const SAFE_ENV_SUFFIX = /\.(example|sample|template|defaults?)$/i;
const SECRET_NAMES = /^(id_rsa|id_dsa|id_ecdsa|id_ed25519|\.npmrc|\.netrc|\.pgpass)$/i;
const SECRET_EXT = /\.(pem|key|p12|pfx|keystore|jks)$/i;

export function isSecretFile(file: string): boolean {
  const base = path.posix.basename(file.replace(/\\/g, '/'));
  if (/^\.env(\..+)?$/i.test(base)) return !SAFE_ENV_SUFFIX.test(base);
  return SECRET_NAMES.test(base) || SECRET_EXT.test(base);
}

interface GitignoreRule {
  dir: string;
  matcher: Ignore;
}

async function loadGitignores(root: string): Promise<GitignoreRule[]> {
  const files = await fg('**/.gitignore', {
    cwd: root,
    dot: true,
    ignore: ALWAYS_IGNORED,
    followSymbolicLinks: false,
  });
  const rules: GitignoreRule[] = [];
  for (const file of files) {
    const content = await readFile(path.join(root, file), 'utf8');
    const dir = path.posix.dirname(file);
    rules.push({ dir: dir === '.' ? '' : dir, matcher: ignore().add(content) });
  }
  return rules.sort((a, b) => a.dir.split('/').length - b.dir.split('/').length);
}

export function isGitignored(file: string, rules: GitignoreRule[]): boolean {
  let ignored = false;
  for (const rule of rules) {
    if (rule.dir && !file.startsWith(rule.dir + '/')) continue;
    const rel = rule.dir ? file.slice(rule.dir.length + 1) : file;
    const result = rule.matcher.test(rel);
    if (result.ignored) ignored = true;
    else if (result.unignored) ignored = false;
  }
  return ignored;
}

export async function scanRepo(options: ScanOptions): Promise<ScanResult> {
  const root = path.resolve(options.cwd);
  const ignoreGlobs = [...ALWAYS_IGNORED, ...(options.exclude ?? [])];
  if (options.outDir) ignoreGlobs.push(`${options.outDir.replace(/\/+$/, '')}/**`);

  const [entries, rules] = await Promise.all([
    fg(options.include ?? ['**/*'], {
      cwd: root,
      dot: true,
      onlyFiles: true,
      followSymbolicLinks: false,
      ignore: ignoreGlobs,
    }),
    loadGitignores(root),
  ]);

  const files = entries
    .filter((file) => !isSecretFile(file) && !isGitignored(file, rules))
    .sort((a, b) => a.localeCompare(b));

  return { root, files };
}
