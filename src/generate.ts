import path from 'node:path';
import { loadConfig, type MapdocConfig } from './config.js';
import { scanRepo } from './scanner.js';
import { detectStack, type StackId } from './stack.js';
import type { DocFile } from './writers/markdown.js';
import { writeDocs } from './writers/output.js';
import { writeStructure } from './writers/structure.js';

export interface GenerateOptions {
  cwd?: string;
  configPath?: string;
  outDir?: string;
  dryRun?: boolean;
}

export interface GenerateResult {
  root: string;
  config: MapdocConfig;
  configPath?: string;
  warnings: string[];
  stack: StackId[];
  fileCount: number;
  docs: DocFile[];
  written: string[];
}

export async function generate(options: GenerateOptions = {}): Promise<GenerateResult> {
  const root = path.resolve(options.cwd ?? process.cwd());
  const loaded = await loadConfig(root, options.configPath);
  const config: MapdocConfig = {
    ...loaded.config,
    outDir: options.outDir ?? loaded.config.outDir,
  };

  const scan = await scanRepo({
    cwd: root,
    include: config.include,
    exclude: config.exclude,
    outDir: config.outDir,
  });
  const stack = await detectStack(root, scan.files);

  const docs: DocFile[] = [writeStructure(scan.files, stack)];
  const written = options.dryRun ? [] : await writeDocs(root, config.outDir, docs);

  return {
    root,
    config,
    configPath: loaded.path,
    warnings: loaded.warnings,
    stack: stack.stack,
    fileCount: scan.files.length,
    docs,
    written,
  };
}
