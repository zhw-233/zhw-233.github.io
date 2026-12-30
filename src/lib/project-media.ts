import { lstatSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import type { CollectionEntry } from 'astro:content';
import { isSafePublicAssetPath } from './content-rules.ts';

type Project = CollectionEntry<'projects'>['data'];
type Comparison = NonNullable<Project['comparison']>;

export function projectCover({ cover, comparison }: Project) {
  if (cover || !comparison) return cover;
  return { path: comparison.compressed, alt: comparison.alt };
}

function resolvePublicFile(path: string, publicRoot = resolve(process.cwd(), 'public')) {
  if (!isSafePublicAssetPath(path)) {
    throw new Error(`非法公开资源路径：${path}`);
  }
  const realRoot = realpathSync.native(publicRoot);
  let current = publicRoot;
  const segments = path.split('/');
  for (let i = 0; i < segments.length; i++) {
    current = join(current, segments[i]);
    const stat = lstatSync(current);
    if (stat.isSymbolicLink()) {
      throw new Error(`公开资源路径不允许包含符号链接：${path}`);
    }
    if (i < segments.length - 1 && !stat.isDirectory()) {
      throw new Error(`公开资源父路径不是目录：${path}`);
    }
    if (i === segments.length - 1) {
      if (!stat.isFile()) {
        throw new Error(`公开资源必须是普通文件：${path}`);
      }
      const realTarget = realpathSync.native(current);
      const rel = relative(realRoot, realTarget);
      if (!rel || rel.startsWith('..') || isAbsolute(rel)) {
        throw new Error(`资源路径越出 public/ 目录：${path}`);
      }
      return stat;
    }
  }
  throw new Error(`非法公开资源路径：${path}`);
}

export function comparisonSizes(comparison: Comparison) {
  function size(path: string) {
    const bytes = resolvePublicFile(path).size;
    return (bytes / 1024).toFixed(1) + ' KiB';
  }
  return { original: size(comparison.original), compressed: size(comparison.compressed) };
}
