import path from 'node:path';
import type { StackInfo } from '../stack.js';
import { generatedNote, table, type DocFile } from './markdown.js';

interface TreeNode {
  dirs: Map<string, TreeNode>;
  files: string[];
  count: number;
}

const MAX_FILES_PER_DIR = 40;

function newNode(): TreeNode {
  return { dirs: new Map(), files: [], count: 0 };
}

export function buildTree(files: string[]): TreeNode {
  const root = newNode();
  for (const file of files) {
    const parts = file.split('/');
    const name = parts.pop() as string;
    let node = root;
    node.count++;
    for (const part of parts) {
      let next = node.dirs.get(part);
      if (!next) {
        next = newNode();
        node.dirs.set(part, next);
      }
      node = next;
      node.count++;
    }
    node.files.push(name);
  }
  return root;
}

export function renderTree(node: TreeNode, depth = 0): string[] {
  const pad = '  '.repeat(depth);
  const lines: string[] = [];
  for (const [name, child] of [...node.dirs.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    lines.push(`${pad}${name}/`);
    lines.push(...renderTree(child, depth + 1));
  }
  const files = [...node.files].sort((a, b) => a.localeCompare(b));
  for (const file of files.slice(0, MAX_FILES_PER_DIR)) lines.push(`${pad}${file}`);
  if (files.length > MAX_FILES_PER_DIR) {
    lines.push(`${pad}... ${files.length - MAX_FILES_PER_DIR} more files`);
  }
  return lines;
}

function extensionCounts(files: string[]): string[][] {
  const counts = new Map<string, number>();
  for (const file of files) {
    const ext = path.posix.extname(file) || '(none)';
    counts.set(ext, (counts.get(ext) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([ext, count]) => [ext, String(count)]);
}

export function writeStructure(files: string[], stack: StackInfo): DocFile {
  const tree = buildTree(files);
  const topLevel = [...tree.dirs.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, node]) => [`${name}/`, String(node.count)]);

  const parts = [
    '# Repository structure',
    '',
    generatedNote(),
    `Files scanned: ${files.length}`,
    '',
    `Detected stack: ${stack.stack.length ? stack.stack.join(', ') : 'plain JavaScript / unknown'}`,
    '',
    '## Top-level folders',
    '',
    table(['Folder', 'Files'], topLevel),
    '## File types',
    '',
    table(['Extension', 'Files'], extensionCounts(files)),
    '## Tree',
    '',
    '```text',
    ...renderTree(tree),
    '```',
    '',
  ];
  return { path: 'structure.md', content: parts.join('\n') };
}
