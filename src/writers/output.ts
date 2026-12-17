import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { DocFile } from './markdown.js';

export async function writeDocs(root: string, outDir: string, docs: DocFile[]): Promise<string[]> {
  const base = path.resolve(root, outDir);
  if (base !== root && !base.startsWith(root + path.sep)) {
    throw new Error(`Output directory must be inside the repo: ${outDir}`);
  }
  const written: string[] = [];
  for (const doc of docs) {
    const target = path.resolve(base, doc.path);
    if (!target.startsWith(base + path.sep)) {
      throw new Error(`Refusing to write outside the output directory: ${doc.path}`);
    }
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, doc.content, 'utf8');
    written.push(path.relative(root, target).split(path.sep).join('/'));
  }
  return written;
}
