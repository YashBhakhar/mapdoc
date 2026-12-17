import path from 'node:path';
import { Command } from 'commander';
import { ConfigError, writeInitConfig } from './config.js';
import { CONFIG_FILE, TOOL_NAME } from './constants.js';
import { generate } from './generate.js';

declare const __MAPDOC_VERSION__: string;

interface GenerateFlags {
  config?: string;
  out?: string;
  cwd?: string;
  dryRun?: boolean;
}

async function runGenerate(flags: GenerateFlags): Promise<void> {
  const started = Date.now();
  const result = await generate({
    cwd: flags.cwd,
    configPath: flags.config,
    outDir: flags.out,
    dryRun: flags.dryRun,
  });
  for (const warning of result.warnings) console.warn(`warning: ${warning}`);
  console.log(`${TOOL_NAME}: scanned ${result.fileCount} files in ${result.root}`);
  console.log(`stack: ${result.stack.length ? result.stack.join(', ') : 'none detected'}`);
  if (flags.dryRun) {
    console.log(`dry run - would write ${result.docs.length} file(s) to ${result.config.outDir}/`);
    for (const doc of result.docs) console.log(`  ${result.config.outDir}/${doc.path}`);
  } else {
    console.log(`wrote ${result.written.length} file(s):`);
    for (const file of result.written) console.log(`  ${file}`);
  }
  console.log(`done in ${Date.now() - started} ms`);
}

export function buildProgram(): Command {
  const program = new Command();
  program
    .name(TOOL_NAME)
    .description('Generate Markdown documentation for a Node or TypeScript repo')
    .version(__MAPDOC_VERSION__, '-v, --version');

  program
    .command('generate', { isDefault: true })
    .description('scan the repo and write Markdown docs (default command)')
    .option('-c, --config <file>', `path to a config file (default: ${CONFIG_FILE})`)
    .option('-o, --out <dir>', 'output directory (default: docs)')
    .option('--cwd <dir>', 'repo root to document (default: current directory)')
    .option('--dry-run', 'show what would be written without writing files')
    .action(runGenerate);

  program
    .command('init')
    .description(`write a starter ${CONFIG_FILE}`)
    .option('--cwd <dir>', 'repo root (default: current directory)')
    .option('-f, --force', 'overwrite an existing config file')
    .action(async (flags: { cwd?: string; force?: boolean }) => {
      const file = await writeInitConfig(path.resolve(flags.cwd ?? process.cwd()), flags.force);
      console.log(`created ${file}`);
    });

  return program;
}

export async function main(argv: string[] = process.argv): Promise<void> {
  try {
    await buildProgram().parseAsync(argv);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`${TOOL_NAME}: ${message}`);
    if (!(err instanceof ConfigError) && process.env.MAPDOC_DEBUG && err instanceof Error) {
      console.error(err.stack);
    }
    process.exitCode = 1;
  }
}
