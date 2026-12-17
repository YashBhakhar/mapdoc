import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export type StackId =
  'typescript' | 'nestjs' | 'express' | 'react' | 'react-router' | 'next' | 'sequelize' | 'typeorm';

export interface PackageInfo {
  name?: string;
  version?: string;
  description?: string;
  scripts: Record<string, string>;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
}

export interface StackInfo {
  pkg?: PackageInfo;
  stack: StackId[];
}

const MARKERS: Record<StackId, string[]> = {
  typescript: ['typescript'],
  nestjs: ['@nestjs/core', '@nestjs/common'],
  express: ['express'],
  react: ['react'],
  'react-router': ['react-router', 'react-router-dom'],
  next: ['next'],
  sequelize: ['sequelize', 'sequelize-typescript'],
  typeorm: ['typeorm', '@nestjs/typeorm'],
};

function record(value: unknown): Record<string, string> {
  if (typeof value !== 'object' || value === null) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );
}

export async function readPackageInfo(root: string): Promise<PackageInfo | undefined> {
  const file = path.join(root, 'package.json');
  if (!existsSync(file)) return undefined;
  try {
    const raw = JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>;
    return {
      name: typeof raw.name === 'string' ? raw.name : undefined,
      version: typeof raw.version === 'string' ? raw.version : undefined,
      description: typeof raw.description === 'string' ? raw.description : undefined,
      scripts: record(raw.scripts),
      dependencies: record(raw.dependencies),
      devDependencies: record(raw.devDependencies),
    };
  } catch {
    return undefined;
  }
}

export function detectStackFromPackage(
  pkg: PackageInfo | undefined,
  files: string[] = [],
): StackId[] {
  const deps = new Set([
    ...Object.keys(pkg?.dependencies ?? {}),
    ...Object.keys(pkg?.devDependencies ?? {}),
  ]);
  const found = (Object.keys(MARKERS) as StackId[]).filter((id) =>
    MARKERS[id].some((dep) => deps.has(dep)),
  );
  if (!found.includes('typescript') && files.some((f) => /\.(ts|tsx|mts|cts)$/.test(f))) {
    found.unshift('typescript');
  }
  return found;
}

export async function detectStack(root: string, files: string[] = []): Promise<StackInfo> {
  const pkg = await readPackageInfo(root);
  return { pkg, stack: detectStackFromPackage(pkg, files) };
}
